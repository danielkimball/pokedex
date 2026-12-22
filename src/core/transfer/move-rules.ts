/** Which Pokémon can go to which game, and what to tell the player about it. */

import { GEN3_HM_MOVES } from '../converter/pk3-to-pk4';
import type { PkmFormat } from '../writer/save-editor';

/**
 * Game families whose saves this app may edit. A family goes on this list only
 * after an edit has been checked against a real save from that game; until then
 * its Pokémon are shown but not moved. See src/__tests__/save-editor.test.ts.
 */
const EDITABLE_FAMILIES: ReadonlySet<string> = new Set(['FRLG', 'HGSS']);

export function canEditFamily(family: string): boolean {
  return EDITABLE_FAMILIES.has(family);
}

/** The parts of a Pokémon the rules look at. */
export interface Movable {
  species: number;
  form?: number;
  heldItem: number;
  isEgg: boolean;
  moves: readonly number[];
  location?: 'party' | 'box' | 'daycare';
  generation?: number;
}

export function formatOf(generation: number | undefined): PkmFormat | null {
  return generation === 3 ? 'pk3' : (generation ?? 4) === 4 ? 'pk4' : null;
}

const isMail = (item: number, format: PkmFormat) =>
  format === 'pk4' ? item >= 137 && item <= 148 : item >= 121 && item <= 132;

/** Last held item each Gen 4 family knows about. */
const MAX_ITEM: Record<string, number> = { DP: 464, Pt: 467, HGSS: 536 };

/** Why this Pokémon can't leave where it is, or null if it can. */
export function leaveIssue(mon: Movable): string | null {
  const format = formatOf(mon.generation);
  if (!format) return 'Gen 1 and 2 saves are view-only.';
  if (mon.location === 'daycare') return 'Pick it up from the Day Care in the game first.';
  if (isMail(mon.heldItem, format)) return 'It’s holding Mail. Take that off in the game first.';
  return null;
}

/** Why this Pokémon can't go into a save of `family`, or null if it can. */
export function arriveIssue(mon: Movable, family: string): string | null {
  const format = formatOf(mon.generation);
  if (!format) return 'Gen 1 and 2 Pokémon can’t be moved into later games.';
  const destination: PkmFormat | null =
    family in MAX_ITEM ? 'pk4' : ['RS', 'E', 'FRLG'].includes(family) ? 'pk3' : null;
  if (!destination) return 'Gen 1 and 2 saves are view-only.';
  if (format === 'pk4' && destination === 'pk3') return 'Gen 4 Pokémon can’t go back to Gen 3.';
  if (format === 'pk3' && destination === 'pk4') {
    const moves = mon.moves.filter(m => m > 0);
    if (!mon.isEgg && moves.every(m => GEN3_HM_MOVES.has(m))) return 'It only knows HM moves. Teach it another move first.';
    return null;
  }
  if (destination === 'pk4') {
    if (mon.heldItem > MAX_ITEM[family]) return 'That game doesn’t have its held item. Take the item off first.';
    const form = mon.form ?? 0;
    if (form > 0 && family === 'DP' && [479, 487, 492].includes(mon.species)) return 'That game doesn’t have this form.';
    if (form > 0 && family !== 'HGSS' && mon.species === 172) return 'Spiky-eared Pichu can’t leave HeartGold or SoulSilver.';
  }
  return null;
}

/** Changes worth knowing about before moving into `family`. */
export function arrivalNotes(mon: Movable, family: string): string[] {
  if (formatOf(mon.generation) !== 'pk3' || !(family in MAX_ITEM)) return [];
  const notes = ['One-way: it can’t return to Gen 3.'];
  if (mon.heldItem) notes.push('Its held item stays behind.');
  if (mon.moves.some(m => GEN3_HM_MOVES.has(m))) notes.push('It forgets its HM moves.');
  if (mon.isEgg) notes.push('The Egg hatches on arrival.');
  return notes;
}
