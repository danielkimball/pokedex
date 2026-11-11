/**
 * Save file import action.
 * Reads a .sav/.dsv, parses it, persists it to IndexedDB, and refreshes the store.
 *
 * Gen 4 (DP/Pt/HGSS) uses the dedicated parser and is diffed against the last
 * import. Gen 1/2/3 saves are parsed into a generation-agnostic `UniversalSave`
 * and persisted into the same stores so every screen treats them uniformly.
 */

import { parseSaveFile, type PokemonLocation } from '../../core/parser/save-file';
import type { Pokemon } from '../../core/parser/pokemon-parser';
import { detectSpecificGame } from '../../core/parser/save-detector';
import { detectGeneration, parseLegacySave } from '../../core/parser/detect-any';
import type { UniversalSave } from '../../core/parser/universal';
import { diffSnapshots } from '../../core/diff/diff-engine';
import { getAllSaves, gen4PokemonRecords, persistSave } from '../../db/save-store';
import { getLatestSnapshot } from '../../db/snapshot-store';
import type { SaveRecord, PokemonRecord } from '../../db/schema';
import type { DiffResult } from '../../core/diff/diff-types';
import { useAppStore } from '../store';
import { refreshStore } from './persist';

/**
 * Imports run one at a time. Focus-triggered syncs (linked file, Dropbox, folder)
 * can fire together; two concurrent imports of the same save would otherwise both
 * miss each other's save record and write duplicate rows.
 */
let queue: Promise<unknown> = Promise.resolve();

export async function importSaveFile(file: File): Promise<DiffResult | null> {
  return importSaveBuffer(await file.arrayBuffer(), file.name);
}

/** Import a save from raw bytes. Shared by manual import and every sync source. */
export function importSaveBuffer(buffer: ArrayBuffer, filename: string): Promise<DiffResult | null> {
  const run = queue.then(() => runImport(buffer, filename));
  queue = run.catch(() => undefined);
  return run;
}

async function runImport(buffer: ArrayBuffer, filename: string): Promise<DiffResult | null> {
  const store = useAppStore.getState();
  store.setImporting(true);
  store.setImportError(null);

  try {
    const generation = detectGeneration(new Uint8Array(buffer));
    const diff = generation === 1 || generation === 2 || generation === 3
      ? await importLegacy(buffer, filename)
      : await importGen4(buffer, filename);
    store.setLastDiffResult(diff);
    await refreshStore();
    return diff;
  } catch (err) {
    store.setImportError(err instanceof Error ? err.message : 'Failed to import save file');
    throw err;
  } finally {
    store.setImporting(false);
  }
}

function sameBytes(a: ArrayBuffer, b: ArrayBuffer): boolean {
  if (a.byteLength !== b.byteLength) return false;
  const x = new Uint8Array(a);
  const y = new Uint8Array(b);
  for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return false;
  return true;
}

async function importGen4(buffer: ArrayBuffer, filename: string): Promise<DiffResult | null> {
  const parsed = parseSaveFile(buffer);
  const { trainer } = parsed;

  // Same trainer + game family = same save. Read IndexedDB rather than the store:
  // the store may not be hydrated yet when a cold-start sync fires.
  const existing = (await getAllSaves()).find(
    s => s.trainerId === trainer.trainerId && s.secretId === trainer.secretId && s.gameVersion === parsed.version,
  );
  if (existing && sameBytes(existing.rawData, buffer)) return null;

  const saveId = existing?.id ?? crypto.randomUUID();
  // HeartGold vs SoulSilver etc. — the family code alone can't tell them apart.
  const game = detectSpecificGame(
    parsed.version,
    trainer.trainerId,
    trainer.secretId,
    parsed.allPokemon.map(l => ({ originGame: l.pokemon.originGame, otId: l.pokemon.otId, otSid: l.pokemon.otSid })),
  );

  let diff: DiffResult | null = null;
  const prev = existing ? await getLatestSnapshot(saveId) : undefined;
  if (prev) {
    diff = diffSnapshots(prev.pokemonData.map(snapshotLocation), parsed.allPokemon, trainer.trainerId, trainer.secretId);
  }

  await persistSave(
    {
      id: saveId,
      filename,
      gameVersion: parsed.version,
      game,
      generation: 4,
      trainerName: trainer.name,
      trainerId: trainer.trainerId,
      secretId: trainer.secretId,
      badges: trainer.badges,
      importDate: Date.now(),
      totalPokemon: parsed.totalPokemon,
      uniqueSpecies: parsed.uniqueSpecies.size,
      rawData: buffer,
    },
    gen4PokemonRecords(parsed, saveId, game),
  );
  return diff;
}

/** Rebuild just enough of a parsed Pokémon from a stored row for the diff engine. */
function snapshotLocation(pr: PokemonRecord): PokemonLocation {
  const pokemon = {
    pid: pr.pid,
    otId: pr.otId,
    otSid: pr.otSid,
    otIdPublic: pr.otId & 0xFFFF,
    species: pr.species,
    nickname: pr.nickname,
    isShiny: pr.isShiny,
    isEgg: pr.isEgg,
    nature: pr.nature,
    ability: pr.ability,
    heldItem: pr.heldItem,
    form: pr.form ?? 0,
    gender: pr.gender ?? 2,
    battleStats: pr.level
      ? { level: pr.level, status: 0, capsule: 0, currentHp: 0, maxHp: 0, atk: 0, def: 0, spe: 0, spa: 0, spd: 0 }
      : undefined,
  } as Partial<Pokemon> as Pokemon;
  return { pokemon, location: pr.location, containerIndex: pr.containerIndex, slotIndex: pr.slotIndex };
}

/**
 * Gen 1/2/3: read-only (no diff, no writer), but rows land in the same stores so
 * the Pokédex, PC and dex-entry screens render them like Gen 4.
 */
async function importLegacy(buffer: ArrayBuffer, filename: string): Promise<null> {
  const save: UniversalSave | null = parseLegacySave(buffer, filename);
  if (!save) throw new Error('Failed to parse save file.');

  const existing = (await getAllSaves()).find(
    s => s.trainerId === save.trainer.trainerId && s.secretId === save.trainer.secretId && s.game === save.game,
  );
  if (existing && sameBytes(existing.rawData, buffer)) return null;
  const saveId = existing?.id ?? crypto.randomUUID();

  const record: SaveRecord = {
    id: saveId,
    filename,
    gameVersion: save.family,
    game: save.game,
    generation: save.generation,
    trainerName: save.trainer.name,
    trainerId: save.trainer.trainerId,
    secretId: save.trainer.secretId,
    badges: save.trainer.badges,
    importDate: Date.now(),
    totalPokemon: save.mons.length,
    uniqueSpecies: new Set(save.mons.map(m => m.species)).size,
    rawData: buffer,
  };

  const rows: PokemonRecord[] = save.mons.map(m => ({
    id: crypto.randomUUID(),
    saveId,
    identityKey: `${m.pid}-${m.otId}-${m.species}`,
    species: m.species,
    nickname: m.nickname,
    level: m.level,
    pid: m.pid,
    otId: m.otId,
    otSid: m.otSid,
    otName: m.otName,
    isShiny: m.isShiny,
    isEgg: m.isEgg,
    location: m.location,
    containerIndex: m.containerIndex,
    slotIndex: m.slotIndex,
    nature: m.nature,
    ability: m.ability,
    heldItem: m.heldItem,
    form: m.form,
    gender: m.gender,
    moves: m.moves,
    ivs: m.ivs,
    evs: m.evs,
    originGame: m.originGame,
    game: save.game,
    generation: save.generation,
  }));

  await persistSave(record, rows);
  return null;
}
