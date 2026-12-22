/**
 * In-place save editing for Gen 3 and Gen 4.
 *
 * Pokémon are moved as their original raw bytes, so nothing about them changes.
 * Only the active copy of each block is touched: the other copy stays as the
 * game's own fallback, and save counters are left alone (as PKHeX does).
 */

import { crc16 } from '../crypto/crc16';
import { encryptBattleStats, encryptData } from '../crypto/encrypt';
import { generalBlockInfo, storageBlockInfo } from '../parser/block-reader';
import { GEN4_LAYOUT } from '../parser/gen4-layout';
import { detectGameVersion } from '../parser/save-detector';
import { parsePokemon, PARTY_SIZE as PK4_PARTY, STORED_SIZE as PK4_STORED } from '../parser/pokemon-parser';
import { BOX_MON_SIZE as PK3_STORED, PARTY_MON_SIZE as PK3_PARTY, activeSlot, gen3Family, readPk3 } from '../parser/gen3-parser';
import { readU16, readU32, toDataView, writeU16, writeU32 } from '../../utils/binary';
import { registerInGen4Dex } from './gen4-dex-writer';

export type PkmFormat = 'pk3' | 'pk4';

export interface SlotRef {
  location: 'party' | 'box';
  /** Box index (0 for party). */
  box: number;
  slot: number;
}

export interface SaveEditor {
  readonly format: PkmFormat;
  /** Game family: DP, Pt, HGSS, RS, E, FRLG. */
  readonly family: string;
  readonly boxCount: number;
  readonly partyCount: number;
  /** Stored-format bytes of an occupied slot, or null when empty. */
  read(ref: SlotRef): Uint8Array | null;
  /** Empty a slot. Party members behind it move up, as in the game. */
  remove(ref: SlotRef): void;
  /** Write stored-format bytes to a box slot. */
  put(box: number, slot: number, stored: Uint8Array): void;
  /** Mark the species as seen and caught in the game's own Pokédex. */
  register(stored: Uint8Array): void;
  /** Recompute checksums and return the edited file. */
  finish(): ArrayBuffer;
}

export const SLOTS_PER_BOX = 30;

export function openSaveEditor(raw: ArrayBuffer): SaveEditor {
  const data = new Uint8Array(raw.slice(0));
  return detectGameVersion(data) ? new Gen4Editor(data) : new Gen3Editor(data);
}

export function firstEmptySlot(editor: SaveEditor, startBox = 0): { box: number; slot: number } | null {
  for (let i = 0; i < editor.boxCount; i++) {
    const box = (startBox + i) % editor.boxCount;
    for (let slot = 0; slot < SLOTS_PER_BOX; slot++) {
      if (!editor.read({ location: 'box', box, slot })) return { box, slot };
    }
  }
  return null;
}

function checkSlot(editor: SaveEditor, ref: SlotRef): void {
  const ok = ref.location === 'party'
    ? ref.slot >= 0 && ref.slot < 6
    : ref.box >= 0 && ref.box < editor.boxCount && ref.slot >= 0 && ref.slot < SLOTS_PER_BOX;
  if (!ok) throw new Error('That slot does not exist in this save.');
}

/** Shift later party members up over `slot` and blank the last one. */
function closePartyGap(data: Uint8Array, start: number, blank: Uint8Array, count: number, slot: number): void {
  const size = blank.length;
  data.copyWithin(start + slot * size, start + (slot + 1) * size, start + count * size);
  data.set(blank, start + (count - 1) * size);
}

// ── Gen 4 ─────────────────────────────────────────────────────────────────────

/**
 * An empty Gen 4 slot is an *encrypted* all-zero Pokémon (ZeroMonData in the
 * decompilations). Plain zeros fail the checksum, and the game shows a Bad Egg.
 */
const EMPTY_PK4 = new Uint8Array(PK4_PARTY);
EMPTY_PK4.set(encryptData(new Uint8Array(PK4_STORED - 8), 0), 8);
EMPTY_PK4.set(encryptBattleStats(new Uint8Array(PK4_PARTY - PK4_STORED), 0), PK4_STORED);

class Gen4Editor implements SaveEditor {
  readonly format = 'pk4';
  readonly boxCount = 18;
  readonly family;
  private readonly layout;
  private readonly general: number;
  private readonly storage: number;
  private readonly data: Uint8Array;

  constructor(data: Uint8Array) {
    this.data = data;
    this.family = detectGameVersion(data)!;
    this.layout = GEN4_LAYOUT[this.family];
    const general = generalBlockInfo(data, this.family);
    const storage = storageBlockInfo(data, this.family);
    if (!general.valid || !storage.valid) throw new Error('This save has a damaged block, so it can’t be edited safely.');
    this.general = general.offset;
    this.storage = storage.offset;
  }

  get partyCount() {
    return Math.min(this.data[this.general + this.layout.party - 4], 6);
  }

  private at(ref: SlotRef): number {
    checkSlot(this, ref);
    return ref.location === 'party'
      ? this.general + this.layout.party + ref.slot * PK4_PARTY
      : this.storage + this.layout.boxStart + ref.box * this.layout.boxStride + ref.slot * PK4_STORED;
  }

  read(ref: SlotRef) {
    if (ref.location === 'party' && ref.slot >= this.partyCount) return null;
    const at = this.at(ref);
    const stored = this.data.slice(at, at + PK4_STORED);
    return parsePokemon(stored) ? stored : null;
  }

  remove(ref: SlotRef) {
    const at = this.at(ref);
    if (ref.location === 'party') {
      const count = this.partyCount;
      closePartyGap(this.data, this.general + this.layout.party, EMPTY_PK4, count, ref.slot);
      this.data[this.general + this.layout.party - 4] = count - 1;
    } else {
      this.data.set(EMPTY_PK4.subarray(0, PK4_STORED), at);
      this.markBoxesChanged();
    }
  }

  put(box: number, slot: number, stored: Uint8Array) {
    if (stored.length !== PK4_STORED) throw new Error('Wrong Pokémon format for this game.');
    this.data.set(stored, this.at({ location: 'box', box, slot }));
    this.markBoxesChanged();
  }

  register(stored: Uint8Array) {
    const mon = parsePokemon(stored);
    if (!mon || mon.isEgg) return;
    registerInGen4Dex(this.data.subarray(this.general + this.layout.pokedex), this.family, mon);
  }

  /** Slots blanked with plain zeros (older versions of this app did that) load as Bad Eggs. */
  private repairBlankSlots() {
    for (let box = 0; box < this.boxCount; box++) {
      for (let slot = 0; slot < SLOTS_PER_BOX; slot++) {
        const at = this.at({ location: 'box', box, slot });
        if (this.data.subarray(at, at + PK4_STORED).some(byte => byte !== 0)) continue;
        this.data.set(EMPTY_PK4.subarray(0, PK4_STORED), at);
        this.markBoxesChanged();
      }
    }
  }

  /** HGSS only writes boxes flagged as changed; without this it would drop our edit on its next save. */
  private markBoxesChanged() {
    const { boxChangedFlags } = this.layout;
    if (boxChangedFlags !== null) writeU32(toDataView(this.data), this.storage + boxChangedFlags, 0x3ffff);
  }

  finish() {
    this.repairBlankSlots();
    const view = toDataView(this.data);
    const { generalSize, storageSize, footerSize } = this.layout;
    for (const [offset, size] of [[this.general, generalSize], [this.storage, storageSize]]) {
      writeU16(view, offset + size - 2, crc16(this.data, offset, size - footerSize));
    }
    return this.data.buffer as ArrayBuffer;
  }
}

// ── Gen 3 ─────────────────────────────────────────────────────────────────────

const SECTION_DATA = 0xf80;
const SECTION_CHECKSUM = 0xff6;
/** Copies of the "seen" flags, as offsets into sections 1-4. The game wipes a dex whose copies disagree. */
const GEN3_SEEN_COPIES: Record<string, [number, number]> = {
  RS: [0x938, 0x3a8c], E: [0x988, 0x3b24], FRLG: [0x5f8, 0x3a18],
};
const GEN3_DEX = 0x18;

function sectionChecksum(data: Uint8Array, offset: number): number {
  const view = toDataView(data);
  let sum = 0;
  for (let i = 0; i < SECTION_DATA; i += 4) sum = (sum + readU32(view, offset + i)) >>> 0;
  return ((sum >>> 16) + (sum & 0xffff)) & 0xffff;
}

class Gen3Editor implements SaveEditor {
  readonly format = 'pk3';
  readonly boxCount = 14;
  readonly family: string;
  private readonly sections: Map<number, number>;
  private readonly party: number;
  private readonly data: Uint8Array;

  constructor(data: Uint8Array) {
    this.data = data;
    const slot = activeSlot(data);
    if (!slot || slot.sections.size !== 14) throw new Error('This save can’t be edited safely.');
    this.sections = slot.sections;
    const view = toDataView(data);
    for (const offset of this.sections.values()) {
      if (sectionChecksum(data, offset) !== readU16(view, offset + SECTION_CHECKSUM)) {
        throw new Error('This save has a damaged section, so it can’t be edited safely.');
      }
    }
    this.family = gen3Family(data, this.sections.get(0)!);
    this.party = this.sections.get(1)! + (this.family === 'FRLG' ? 0x38 : 0x238);
  }

  get partyCount() {
    return Math.min(this.data[this.party - 4], 6);
  }

  /** PC storage is one long run split across sections 5-13, so a Pokémon can straddle two. */
  private pcByte(offset: number): number {
    return this.sections.get(5 + Math.floor(offset / SECTION_DATA))! + (offset % SECTION_DATA);
  }

  /** Sections 1-4 read as one block. */
  private largeByte(offset: number): number {
    return this.sections.get(1 + Math.floor(offset / SECTION_DATA))! + (offset % SECTION_DATA);
  }

  private pcOffset(ref: SlotRef): number {
    return 4 + (ref.box * SLOTS_PER_BOX + ref.slot) * PK3_STORED;
  }

  read(ref: SlotRef) {
    checkSlot(this, ref);
    let stored: Uint8Array;
    if (ref.location === 'party') {
      if (ref.slot >= this.partyCount) return null;
      const at = this.party + ref.slot * PK3_PARTY;
      stored = this.data.slice(at, at + PK3_STORED);
    } else {
      const from = this.pcOffset(ref);
      stored = Uint8Array.from({ length: PK3_STORED }, (_, i) => this.data[this.pcByte(from + i)]);
    }
    return readPk3(stored) ? stored : null;
  }

  private writeBox(ref: SlotRef, stored: Uint8Array) {
    checkSlot(this, ref);
    const from = this.pcOffset(ref);
    stored.forEach((byte, i) => { this.data[this.pcByte(from + i)] = byte; });
  }

  remove(ref: SlotRef) {
    if (ref.location === 'party') {
      checkSlot(this, ref);
      const count = this.partyCount;
      closePartyGap(this.data, this.party, new Uint8Array(PK3_PARTY), count, ref.slot);
      this.data[this.party - 4] = count - 1;
    } else {
      this.writeBox(ref, new Uint8Array(PK3_STORED));
    }
  }

  put(box: number, slot: number, stored: Uint8Array) {
    if (stored.length !== PK3_STORED) throw new Error('Wrong Pokémon format for this game.');
    this.writeBox({ location: 'box', box, slot }, stored);
  }

  register(stored: Uint8Array) {
    const mon = readPk3(stored);
    // Unown and Spinda also record which one was seen first; leave those to the game.
    if (!mon || mon.isEgg || mon.species === 201 || mon.species === 327) return;
    const byte = (mon.species - 1) >> 3;
    const bit = 1 << ((mon.species - 1) & 7);
    const small = this.sections.get(0)! + GEN3_DEX;
    this.data[small + 0x10 + byte] |= bit;
    this.data[small + 0x44 + byte] |= bit;
    for (const copy of GEN3_SEEN_COPIES[this.family]) this.data[this.largeByte(copy + byte)] |= bit;
  }

  finish() {
    const view = toDataView(this.data);
    for (const offset of this.sections.values()) {
      writeU16(view, offset + SECTION_CHECKSUM, sectionChecksum(this.data, offset));
    }
    return this.data.buffer as ArrayBuffer;
  }
}
