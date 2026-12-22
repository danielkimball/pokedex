/** Pure save edits behind every move, with a check that nothing else changed. */

import { openSaveEditor, firstEmptySlot, SLOTS_PER_BOX, type SaveEditor, type SlotRef } from '../writer/save-editor';

export interface TakeResult {
  raw: ArrayBuffer;
  taken: Uint8Array[];
}

const hex = (bytes: Uint8Array) => Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');

/** Every Pokémon in the save, as sorted raw bytes. */
function census(editor: SaveEditor): string[] {
  const all: string[] = [];
  for (let slot = 0; slot < editor.partyCount; slot++) {
    const mon = editor.read({ location: 'party', box: 0, slot });
    if (mon) all.push(hex(mon));
  }
  for (let box = 0; box < editor.boxCount; box++) {
    for (let slot = 0; slot < SLOTS_PER_BOX; slot++) {
      const mon = editor.read({ location: 'box', box, slot });
      if (mon) all.push(hex(mon));
    }
  }
  return all.sort();
}

/** Re-open the edited file and prove it holds exactly what it should. */
function assertExact(before: string[], after: ArrayBuffer, removed: Uint8Array[], added: Uint8Array[]): void {
  const expected = [...before];
  for (const mon of removed) {
    const at = expected.indexOf(hex(mon));
    if (at < 0) throw new Error('Safety check failed, so nothing was changed.');
    expected.splice(at, 1);
  }
  expected.push(...added.map(hex));
  expected.sort();
  const actual = census(openSaveEditor(after));
  if (actual.length !== expected.length || actual.some((mon, i) => mon !== expected[i])) {
    throw new Error('Safety check failed, so nothing was changed.');
  }
}

/** Take Pokémon out of a save. */
export function takeFromSave(raw: ArrayBuffer, refs: SlotRef[], isEgg: (stored: Uint8Array) => boolean): TakeResult {
  const editor = openSaveEditor(raw);
  const before = census(editor);
  const taken = refs.map(ref => {
    const stored = editor.read(ref);
    if (!stored) throw new Error('That Pokémon isn’t where it was. Reload the save and try again.');
    return stored;
  });
  // Highest party slot first: removing one shifts the ones behind it.
  for (const ref of [...refs].sort((a, b) => b.slot - a.slot)) editor.remove(ref);
  if (refs.some(r => r.location === 'party')) {
    const left = Array.from({ length: editor.partyCount }, (_, slot) => editor.read({ location: 'party', box: 0, slot }));
    if (!left.some(mon => mon && !isEgg(mon))) throw new Error('Keep at least one Pokémon in your party.');
  }
  const out = editor.finish();
  assertExact(before, out, taken, []);
  return { raw: out, taken };
}

/** Put Pokémon into the first free box slots, starting at `startBox`. */
export function addToSave(raw: ArrayBuffer, mons: Uint8Array[], startBox = 0): ArrayBuffer {
  const editor = openSaveEditor(raw);
  const before = census(editor);
  for (const mon of mons) {
    const free = firstEmptySlot(editor, startBox);
    if (!free) throw new Error('The boxes in that game are full.');
    editor.put(free.box, free.slot, mon);
    editor.register(mon);
  }
  const out = editor.finish();
  assertExact(before, out, [], mons);
  return out;
}

/** Rewrite the boxes in a new order, packed from Box 1. */
export function rearrangeBoxes(raw: ArrayBuffer, order: (a: Uint8Array, b: Uint8Array) => number): ArrayBuffer {
  const editor = openSaveEditor(raw);
  const before = census(editor);
  const mons: Uint8Array[] = [];
  for (let box = 0; box < editor.boxCount; box++) {
    for (let slot = 0; slot < SLOTS_PER_BOX; slot++) {
      const ref: SlotRef = { location: 'box', box, slot };
      const mon = editor.read(ref);
      if (!mon) continue;
      mons.push(mon);
      editor.remove(ref);
    }
  }
  mons.sort(order).forEach((mon, i) => editor.put(Math.floor(i / SLOTS_PER_BOX), i % SLOTS_PER_BOX, mon));
  const out = editor.finish();
  assertExact(before, out, [], []);
  return out;
}
