/**
 * Save persistence. `persistSave` is the single write path for both imports and
 * in-app edits (transfer, box sort, backup restore): one transaction replaces the
 * save record, its Pokémon rows, the registry additions, and its diff snapshot.
 */

import { getDB, type SaveRecord, type PokemonRecord } from './schema';
import type { ParsedSave } from '../core/parser/save-file';
import { getPokemonIdentity } from '../core/diff/pokemon-identity';

export async function getSave(id: string): Promise<SaveRecord | undefined> {
  const db = await getDB();
  return db.get('saves', id);
}

export async function getAllSaves(): Promise<SaveRecord[]> {
  const db = await getDB();
  return db.getAllFromIndex('saves', 'by-date');
}

/** Remove a save with its Pokémon rows, diff snapshot, and backups. */
export async function deleteSave(id: string): Promise<void> {
  const db = await getDB();
  const tx = db.transaction(['saves', 'pokemon', 'snapshots', 'backups'], 'readwrite');
  await Promise.all([
    tx.objectStore('saves').delete(id),
    deleteAllByIndex(tx.objectStore('pokemon').index('by-save'), id),
    deleteAllByIndex(tx.objectStore('snapshots').index('by-save'), id),
    deleteAllByIndex(tx.objectStore('backups').index('by-save'), id),
  ]);
  await tx.done;
}

async function deleteAllByIndex(
  index: { openCursor(key: string): Promise<{ delete(): Promise<void>; continue(): Promise<unknown> } | null> },
  key: string,
): Promise<void> {
  let cursor = await index.openCursor(key);
  while (cursor) {
    await cursor.delete();
    cursor = (await cursor.continue()) as typeof cursor;
  }
}

/** Stored Pokémon rows for a parsed Gen 4 save. */
export function gen4PokemonRecords(parsed: ParsedSave, saveId: string, game: string | undefined): PokemonRecord[] {
  return parsed.allPokemon.map(loc => {
    const p = loc.pokemon;
    return {
      id: crypto.randomUUID(),
      saveId,
      identityKey: getPokemonIdentity(p).key,
      species: p.species,
      nickname: p.nickname,
      level: p.battleStats?.level ?? p.metLevel,
      pid: p.pid,
      otId: p.otId,
      otSid: p.otSid,
      otName: p.otName,
      isShiny: p.isShiny,
      isEgg: p.isEgg,
      location: loc.location,
      containerIndex: loc.containerIndex,
      slotIndex: loc.slotIndex,
      nature: p.nature,
      ability: p.ability,
      heldItem: p.heldItem,
      form: p.form ?? 0,
      gender: p.gender,
      moves: [p.move1, p.move2, p.move3, p.move4],
      ivs: { hp: p.ivHp, atk: p.ivAtk, def: p.ivDef, spe: p.ivSpe, spa: p.ivSpa, spd: p.ivSpd },
      evs: { hp: p.evHp, atk: p.evAtk, def: p.evDef, spe: p.evSpe, spa: p.evSpa, spd: p.evSpd },
      originGame: p.originGame,
      game,
      generation: 4,
    };
  });
}

/**
 * Write a save and everything derived from it in one transaction:
 *   - the save record (raw bytes included)
 *   - its Pokémon rows (old rows for this save are removed first)
 *   - registry entries for species seen for the first time
 *   - the diff snapshot (one per save; older snapshots are dropped)
 */
export async function persistSave(save: SaveRecord, records: PokemonRecord[]): Promise<void> {
  const db = await getDB();
  const tx = db.transaction(['saves', 'pokemon', 'registry', 'snapshots'], 'readwrite');
  const pokemon = tx.objectStore('pokemon');
  const registry = tx.objectStore('registry');
  const snapshots = tx.objectStore('snapshots');
  const now = Date.now();

  await Promise.all([
    deleteAllByIndex(pokemon.index('by-save'), save.id),
    deleteAllByIndex(snapshots.index('by-save'), save.id),
  ]);

  const species = [...new Set(records.map(r => r.species))];
  const existing = await Promise.all(species.map(sp => registry.getKey(sp)));

  await Promise.all([
    tx.objectStore('saves').put(save),
    ...records.map(r => pokemon.put(r)),
    ...species
      .filter((_, i) => existing[i] === undefined)
      .map(sp => registry.put({ species: sp, caught: true, firstCaughtDate: now })),
    snapshots.put({ id: save.id, saveId: save.id, timestamp: now, pokemonData: records }),
    tx.done,
  ]);
}
