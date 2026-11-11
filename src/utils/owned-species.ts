/**
 * Live "owned species" set from a save's raw bytes (party + PC + Day Care), so
 * catch status stays right even for records imported by an older build.
 * Parsing a 512 KB save isn't free, so results are cached per import.
 */

import type { SaveRecord } from '../db/schema';
import { parseSaveFile } from '../core/parser/save-file';
import { detectGeneration, parseLegacySave } from '../core/parser/detect-any';

const cache = new Map<string, Set<number>>();

export function ownedSpeciesFromSave(save: SaveRecord): Set<number> {
  const key = `${save.id}:${save.importDate}`;
  const hit = cache.get(key);
  if (hit) return hit;

  let owned = new Set<number>();
  try {
    const gen = save.generation ?? detectGeneration(new Uint8Array(save.rawData));
    if (gen === 4) {
      owned = parseSaveFile(save.rawData).uniqueSpecies;
    } else {
      const legacy = parseLegacySave(save.rawData, save.filename);
      if (legacy) owned = new Set(legacy.mons.map(m => m.species));
    }
  } catch {
    // Unreadable save — callers fall back to the IndexedDB rows.
  }
  cache.set(key, owned);
  return owned;
}
