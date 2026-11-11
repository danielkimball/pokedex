/**
 * Era-correct TCG illustration lookup. Kept apart from games.ts so screens that
 * only need game labels or sprites don't pull the card-art tables into their chunk.
 */

import { GEN1_CARD_ART } from './gen1-card-art';
import { gen2CardArt } from './gen2-card-art';
import { gen4CardArt } from './gen4-card-art';

/**
 * Branches on the record's generation; per-game art selection inside Gen 4 lives
 * in gen4-card-art. Returns null when no era illustration is on hand (caller
 * falls back to the sprite).
 */
export function monCardArt(rec: { species: number; game?: string | null; generation?: number | null }): string | null {
  const gen = rec.generation ?? 0;
  if (gen === 1) return GEN1_CARD_ART[rec.species] ?? null;
  if (gen === 2) return gen2CardArt(rec.species);
  if (gen === 4) return gen4CardArt(rec.species, rec.game ?? null);
  return null; // Gen 3 art not yet on disk
}
