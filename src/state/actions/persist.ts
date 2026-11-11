/**
 * Glue between IndexedDB writes and the in-memory store.
 */

import { parseSaveFile } from '../../core/parser/save-file';
import { getAllSaves, gen4PokemonRecords, persistSave } from '../../db/save-store';
import { getAllRegistryEntries } from '../../db/registry-store';
import type { SaveRecord } from '../../db/schema';
import { useAppStore } from '../store';

/** Reload saves + registry into the store after any write. */
export async function refreshStore(): Promise<void> {
  const [saves, entries] = await Promise.all([getAllSaves(), getAllRegistryEntries()]);
  const store = useAppStore.getState();
  store.setSaves(saves);
  store.setRegistry(entries);
}

/** Only Gen 4 saves have a writer; refuse edits before any backup is taken. */
export function assertWritable(save: SaveRecord): void {
  if ((save.generation ?? 4) !== 4) {
    throw new Error('Editing is only supported for Generation IV saves.');
  }
}

/**
 * Persist an in-app edit (transfer, box sort, backup restore): re-parse the new
 * bytes, replace the save's rows, and refresh the store.
 */
export async function applySaveEdit(save: SaveRecord, newRawData: ArrayBuffer): Promise<void> {
  const parsed = parseSaveFile(newRawData);
  await persistSave(
    {
      ...save,
      // Bump the stamp: parse caches key on it, and folder sync won't re-import an older file over this edit.
      importDate: Date.now(),
      rawData: newRawData,
      badges: parsed.trainer.badges,
      totalPokemon: parsed.totalPokemon,
      uniqueSpecies: parsed.uniqueSpecies.size,
    },
    gen4PokemonRecords(parsed, save.id, save.game),
  );
  await refreshStore();
}
