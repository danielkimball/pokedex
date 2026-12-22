/** Glue between IndexedDB writes and the in-memory store. */

import { backupOf, getBackup, pruneBackups } from '../../db/backup-store';
import { getAllHomePokemon } from '../../db/home-store';
import { getAllPokemon } from '../../db/pokemon-store';
import { getAllRegistryEntries } from '../../db/registry-store';
import { INDEX_VERSION, indexSave } from '../../db/save-records';
import { commit, getAllSaves, getSave, type SaveChange } from '../../db/save-store';
import type { SaveRecord } from '../../db/schema';
import { useAppStore } from '../store';

/**
 * Writes run one at a time. Focus-triggered syncs can fire together, or land in
 * the middle of a move, and each must see the other's result.
 */
let queue: Promise<unknown> = Promise.resolve();
export function exclusive<T>(task: () => Promise<T>): Promise<T> {
  const run = queue.then(task);
  queue = run.catch(() => undefined);
  return run;
}

/** Reload everything into the store after any write. */
export async function refreshStore(): Promise<void> {
  const [saves, mons, home, registry] = await Promise.all([
    getAllSaves(), getAllPokemon(), getAllHomePokemon(), getAllRegistryEntries(),
  ]);
  useAppStore.getState().hydrate({ saves, mons, home, registry });
}

/** Re-read saves stored by an older version of the app, so fixes reach them without a re-import. */
export function reindexOldSaves(): Promise<void> {
  return exclusive(async () => {
    const old = (await getAllSaves()).filter(s => s.indexVersion !== INDEX_VERSION);
    for (const save of old) {
      try {
        const { save: next, mons } = indexSave(save.rawData, save.filename, save);
        await commit({ saves: [{ save: next, mons, basedOn: save }] });
      } catch {
        // Unreadable now: keep what the older version stored.
      }
    }
    if (old.length) await refreshStore();
  });
}

/** Rows for a save after its bytes were edited here. */
export function editedSave(save: SaveRecord, raw: ArrayBuffer): SaveChange {
  const now = Date.now();
  const { save: next, mons } = indexSave(raw, save.filename, {
    id: save.id,
    game: save.game,
    // Always newer than before: caches and `basedOn` key on it.
    importDate: Math.max(now, save.importDate + 1),
    editedAt: now,
  });
  return { save: next, mons, basedOn: save };
}

/** Put a backup back in place. The current state is backed up first, so this can be undone. */
export function restoreBackup(backupId: string): Promise<void> {
  return exclusive(async () => {
    const backup = await getBackup(backupId);
    if (!backup) throw new Error('That backup no longer exists.');
    const save = await getSave(backup.saveId);
    if (!save) throw new Error('The save this backup belongs to no longer exists.');
    await commit({ saves: [editedSave(save, backup.rawData)], backups: [backupOf(save, 'Before restoring')] });
    await pruneBackups(save.id);
    await refreshStore();
  });
}
