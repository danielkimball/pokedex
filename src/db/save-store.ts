/** Save persistence. `commit` is the one write path for imports, moves, sorts and restores. */

import { getDB, type BackupRecord, type HomePokemonRecord, type SaveRecord, type PokemonRecord } from './schema';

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

export interface SaveChange {
  save: SaveRecord;
  mons: PokemonRecord[];
  /** What the save looked like when the edit began; the commit fails if it has changed since. */
  basedOn?: SaveRecord;
}

export interface Commit {
  saves?: SaveChange[];
  homeAdd?: HomePokemonRecord[];
  homeRemove?: string[];
  backups?: BackupRecord[];
}

/**
 * Write saves, everything derived from them, and any HOME change in a single
 * transaction. Either all of it lands or none does, so a move can never leave a
 * Pokémon in two places or in neither.
 */
export async function commit({ saves = [], homeAdd = [], homeRemove = [], backups = [] }: Commit): Promise<void> {
  const db = await getDB();
  const tx = db.transaction(['saves', 'pokemon', 'registry', 'snapshots', 'home', 'backups'], 'readwrite');
  const done = tx.done;
  // The abort below rejects `done` too; it is awaited at the end when all is well.
  done.catch(() => undefined);
  try {
    const store = tx.objectStore('saves');
    const pokemon = tx.objectStore('pokemon');
    const registry = tx.objectStore('registry');
    const snapshots = tx.objectStore('snapshots');
    const home = tx.objectStore('home');
    const now = Date.now();

    for (const id of homeRemove) {
      if (!(await home.getKey(id))) throw new Error('That Pokémon is no longer in HOME.');
      await home.delete(id);
    }
    for (const mon of homeAdd) await home.put(mon);
    for (const backup of backups) await tx.objectStore('backups').put(backup);

    for (const { save, mons, basedOn } of saves) {
      if (basedOn) {
        const current = await store.get(save.id);
        if (!current || current.importDate !== basedOn.importDate) {
          throw new Error('This save was updated while you were moving Pokémon. Try again.');
        }
      }
      await store.put(save);
      await deleteAllByIndex(pokemon.index('by-save'), save.id);
      await deleteAllByIndex(snapshots.index('by-save'), save.id);
      for (const mon of mons) await pokemon.put(mon);
      for (const species of save.caught ?? []) {
        if (!(await registry.getKey(species))) await registry.put({ species, caught: true, firstCaughtDate: now });
      }
      await snapshots.put({ id: save.id, saveId: save.id, timestamp: now, pokemonData: mons });
    }
  } catch (err) {
    try { tx.abort(); } catch { /* already aborted */ }
    throw err;
  }
  await done;
}

/** The emulator has the edited file now, so importing from it is safe again. */
export async function markExported(id: string): Promise<void> {
  const db = await getDB();
  const tx = db.transaction('saves', 'readwrite');
  const save = await tx.store.get(id);
  if (save) await tx.store.put({ ...save, editedAt: undefined });
  await tx.done;
}
