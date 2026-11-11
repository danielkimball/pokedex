/**
 * Pokedex registry — one row per species ever seen in an imported save.
 * Written by `persistSave` (save-store.ts).
 */

import { getDB, type RegistryEntry } from './schema';

export async function getAllRegistryEntries(): Promise<RegistryEntry[]> {
  const db = await getDB();
  return db.getAll('registry');
}
