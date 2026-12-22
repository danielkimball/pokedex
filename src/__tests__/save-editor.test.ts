/** Save editing, checked against real saves (see real-saves.ts). */
import { describe, expect, it } from 'vitest';
import { crc16 } from '../core/crypto/crc16';
import { pk3ToPk4 } from '../core/converter/pk3-to-pk4';
import type { Game } from '../core/constants/games';
import { generalBlockInfo, isBlockValid, storageBlockInfo } from '../core/parser/block-reader';
import { decodePk3 } from '../core/parser/gen3-parser';
import { parseLegacySave } from '../core/parser/detect-any';
import { GEN4_LAYOUT, PARTITION_SIZE } from '../core/parser/gen4-layout';
import { readGen4Progress } from '../core/parser/pokedex-reader';
import { computeChecksum, parsePokemon } from '../core/parser/pokemon-parser';
import { parseSaveFile } from '../core/parser/save-file';
import { decryptData } from '../core/crypto/decrypt';
import type { GameVersion } from '../core/parser/save-detector';
import { addToSave, rearrangeBoxes, takeFromSave } from '../core/transfer/move-in-save';
import { openSaveEditor, type SlotRef } from '../core/writer/save-editor';
import { realSave } from './real-saves';

const FILES: Partial<Record<Game, RegExp>> = { HeartGold: /heart ?gold/i, FireRed: /fire ?red/i, LeafGreen: /leaf ?green/i };
const saveOf = (game: Game) => realSave(FILES[game]!);

const isEgg = (stored: Uint8Array) => (stored.length === 136 ? parsePokemon(stored)!.isEgg : decodePk3(stored).mon.isEgg);
const box = (b: number, slot: number): SlotRef => ({ location: 'box', box: b, slot });
/** Offsets that differ between two buffers. */
function changed(a: ArrayBuffer, b: ArrayBuffer): number[] {
  const x = new Uint8Array(a), y = new Uint8Array(b);
  expect(y.length).toBe(x.length);
  const out: number[] = [];
  for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) out.push(i);
  return out;
}
function firstMon(raw: ArrayBuffer): SlotRef {
  const editor = openSaveEditor(raw);
  for (let b = 0; b < editor.boxCount; b++) for (let s = 0; s < 30; s++) if (editor.read(box(b, s))) return box(b, s);
  throw new Error('no boxed Pokémon');
}

const heartGold = saveOf('HeartGold');
const fireRed = saveOf('FireRed');
const leafGreen = saveOf('LeafGreen');

describe.skipIf(!heartGold)('real HeartGold save', () => {
  const raw = heartGold!;

  it('is byte-identical after opening and closing without edits', () => {
    expect(changed(raw, openSaveEditor(raw).finish())).toEqual([]);
  });

  it('empties a slot exactly the way the game does', () => {
    const editor = openSaveEditor(raw);
    const storage = storageBlockInfo(new Uint8Array(raw), 'HGSS').offset;
    const bytes = (buf: ArrayBuffer, b: number, s: number) =>
      new Uint8Array(buf).slice(storage + b * 0x1000 + s * 136, storage + b * 0x1000 + (s + 1) * 136);
    let empty: Uint8Array | null = null;
    for (let b = 0; b < 18 && !empty; b++) for (let s = 0; s < 30; s++) if (!editor.read(box(b, s))) { empty = bytes(raw, b, s); break; }
    const from = firstMon(raw);
    const { raw: after } = takeFromSave(raw, [from], isEgg);
    expect(bytes(after, from.box, from.slot)).toEqual(empty);
  });

  it('touches only that slot, the changed-box flags and the checksum', () => {
    const from = firstMon(raw);
    const { raw: after, taken } = takeFromSave(raw, [from], isEgg);
    const storage = storageBlockInfo(new Uint8Array(raw), 'HGSS').offset;
    const slot = storage + from.box * 0x1000 + from.slot * 136;
    for (const at of changed(raw, after)) {
      const inSlot = at >= slot && at < slot + 136;
      const inFlags = at >= storage + 0x12004 && at < storage + 0x12008;
      const inCrc = at >= storage + 0x12310 - 2 && at < storage + 0x12310;
      expect(inSlot || inFlags || inCrc).toBe(true);
    }
    expect(parsePokemon(taken[0])).not.toBeNull();
    expect(parseSaveFile(after).totalPokemon).toBe(parseSaveFile(raw).totalPokemon - 1);
  });

  it('gets the same Pokémon back, byte for byte', () => {
    const from = firstMon(raw);
    const { raw: without, taken } = takeFromSave(raw, [from], isEgg);
    const back = addToSave(without, taken);
    const editor = openSaveEditor(back);
    const slots = Array.from({ length: 540 }, (_, i) => editor.read(box(Math.floor(i / 30), i % 30)));
    expect(slots.some(s => s && Buffer.from(s).equals(Buffer.from(taken[0])))).toBe(true);
    expect(parseSaveFile(back).totalPokemon).toBe(parseSaveFile(raw).totalPokemon);
  });

  it('closes the gap when a party member leaves, and never empties the party', () => {
    const party = parseSaveFile(raw).party.pokemon.filter(p => p !== null);
    const { raw: after } = takeFromSave(raw, [{ location: 'party', box: 0, slot: 0 }], isEgg);
    const left = parseSaveFile(after).party;
    expect(left.count).toBe(party.length - 1);
    expect(left.pokemon[0]!.pid).toBe(party[1].pid);
    expect(left.pokemon[0]!.battleStats).toEqual(party[1].battleStats);
    const everyone = party.map((_, slot): SlotRef => ({ location: 'party', box: 0, slot }));
    expect(() => takeFromSave(raw, everyone, isEgg)).toThrow(/at least one/);
  });

  it('sorts boxes without losing or changing anyone', () => {
    const species = (s: Uint8Array) => parsePokemon(s)!.species;
    const after = rearrangeBoxes(raw, (a, b) => species(a) - species(b));
    const order = parseSaveFile(after).boxes.flatMap(b => b.pokemon).filter(p => p !== null).map(p => p.species);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(parseSaveFile(after).totalPokemon).toBe(parseSaveFile(raw).totalPokemon);
  });
});

describe.skipIf(!fireRed || !leafGreen)('real FireRed and LeafGreen saves', () => {
  it('are byte-identical after opening and closing without edits', () => {
    expect(changed(fireRed!, openSaveEditor(fireRed!).finish())).toEqual([]);
    expect(changed(leafGreen!, openSaveEditor(leafGreen!).finish())).toEqual([]);
  });

  it('trade a Pokémon across with nothing altered', () => {
    const { raw: from, taken } = takeFromSave(fireRed!, [firstMon(fireRed!)], isEgg);
    const to = addToSave(leafGreen!, taken);
    const count = (raw: ArrayBuffer, name: string) => parseLegacySave(raw, name)!.mons.length;
    expect(count(from, 'FireRed.sav')).toBe(count(fireRed!, 'FireRed.sav') - 1);
    expect(count(to, 'LeafGreen.sav')).toBe(count(leafGreen!, 'LeafGreen.sav') + 1);
    const pid = decodePk3(taken[0]).mon.pid;
    expect(parseLegacySave(to, 'LeafGreen.sav')!.mons.some(m => m.pid === pid)).toBe(true);
  });

  it('take a party member and close the gap', () => {
    const before = parseLegacySave(fireRed!, 'FireRed.sav')!.mons.filter(m => m.location === 'party');
    const { raw } = takeFromSave(fireRed!, [{ location: 'party', box: 0, slot: 0 }], isEgg);
    const after = parseLegacySave(raw, 'FireRed.sav')!.mons.filter(m => m.location === 'party');
    expect(after.map(m => m.pid)).toEqual(before.slice(1).map(m => m.pid));
  });
});

describe.skipIf(!fireRed || !heartGold)('FireRed to HeartGold, the Pal Park way', () => {
  it('keeps what makes it that Pokémon and registers it in the dex', () => {
    const editor = openSaveEditor(fireRed!);
    const caught = readGen4Progress(heartGold!)!.pokedex!.caught;
    let tried = 0, registered = 0;
    for (let b = 0; b < 14; b++) for (let s = 0; s < 30; s++) {
      const stored = editor.read(box(b, s));
      if (!stored) continue;
      const { mon } = decodePk3(stored);
      let converted: Uint8Array;
      try { converted = pk3ToPk4(stored, 'HGSS', new Date(2026, 0, 2)); } catch (e) { expect(String(e)).toMatch(/HM moves/); continue; }
      const next = parsePokemon(converted)!;
      expect([next.pid, next.species, next.otIdPublic, next.otSid, next.otName, next.isShiny, next.nature])
        .toEqual([mon.pid, mon.species, mon.otId, mon.otSid, mon.otName, mon.isShiny, mon.nature]);
      expect([next.ivHp, next.ivAtk, next.ivDef, next.ivSpe, next.ivSpa, next.ivSpd]).toEqual([mon.ivs.hp, mon.ivs.atk, mon.ivs.def, mon.ivs.spe, mon.ivs.spa, mon.ivs.spd]);
      expect(next.nickname).toBe(mon.nickname);
      expect(next.metLevel).toBe(mon.level);
      expect(next.metLocationPt).toBe(55);
      expect(new DataView(converted.buffer).getUint16(6, true)).toBe(computeChecksum(decryptData(converted.slice(8), new DataView(converted.buffer).getUint16(6, true))));
      const after = addToSave(heartGold!, [converted]);
      const dex = readGen4Progress(after)!.pokedex!;
      expect(dex.caught.has(mon.species)).toBe(true);
      expect(dex.seen.has(mon.species)).toBe(true);
      if (!caught.has(mon.species)) registered++;
      expect(dex.caught.size).toBe(caught.size + (caught.has(mon.species) ? 0 : 1));
      tried++;
    }
    expect(tried).toBeGreaterThan(40);
    if (process.env.AUDIT) console.log({ tried, registered });
  });
});

/** A blank but valid save for the families we have no real file for. */
function blankGen4(version: GameVersion): ArrayBuffer {
  const layout = GEN4_LAYOUT[version];
  const data = new Uint8Array(0x80000).fill(0xff);
  const view = new DataView(data.buffer);
  for (const partition of [0, PARTITION_SIZE]) {
    for (const [offset, size] of [[layout.generalOffset, layout.generalSize], [layout.storageOffset, layout.storageSize]]) {
      const at = partition + offset;
      data.fill(0, at, at + size);
      view.setUint32(at + size - 0xc, size, true);
      if (partition === 0) view.setUint32(at + size - layout.footerSize, 1, true);
      if (offset === layout.generalOffset) view.setUint32(at + layout.pokedex, 0xbeefcafe, true);
      view.setUint16(at + size - 2, crc16(data, at, size - layout.footerSize), true);
    }
  }
  return data.buffer;
}

describe.each(['DP', 'Pt', 'HGSS'] as const)('blank %s save', version => {
  it('is detected, and the newest copy of each block is used', () => {
    const raw = blankGen4(version);
    expect(parseSaveFile(raw).version).toBe(version);
    const { storageOffset, storageSize, footerSize } = GEN4_LAYOUT[version];
    new DataView(raw).setUint32(PARTITION_SIZE + storageOffset + storageSize - footerSize, 9, true);
    const data = new Uint8Array(raw);
    expect(storageBlockInfo(data, version).offset).toBe(PARTITION_SIZE + storageOffset);
    expect(generalBlockInfo(data, version).offset).toBe(0);
  });

  it('turns plain-zero slots into proper empty ones', () => {
    const raw = blankGen4(version);
    const after = new Uint8Array(openSaveEditor(raw).finish());
    const { storageOffset, storageSize, footerSize, boxStart } = GEN4_LAYOUT[version];
    expect(after.slice(storageOffset + boxStart + 8, storageOffset + boxStart + 14)).toEqual(new Uint8Array([0, 0, 0x7e, 0xe9, 0x71, 0x52]));
    expect(isBlockValid(after, storageOffset, storageSize, footerSize)).toBe(true);
    expect(parseSaveFile(after.buffer).totalPokemon).toBe(0);
  });
});
