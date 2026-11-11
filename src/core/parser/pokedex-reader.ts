/**
 * Gen 4 in-game Pokédex flags (caught / seen) from the general block.
 *
 * Layout (PKHeX Zukan4): u32 magic 0xBEEFCAFE, then 0x40-byte bitfields for
 * caught and seen, one bit per National Dex number (bit n-1). The block offset
 * differs per game. These flags are what "catch them all" really means: a
 * species stays caught after it is evolved, traded away, or released.
 */

import { readGeneralBlock } from './block-reader';
import { detectGameVersion, type GameVersion } from './save-detector';
import { parseTrainerInfo } from './trainer-reader';

const POKEDEX_OFFSET: Record<GameVersion, number> = { DP: 0x12DC, Pt: 0x1328, HGSS: 0x12B8 };
const MAGIC = 0xBEEFCAFE;
const BITFIELD = 0x40;

export interface Gen4Pokedex {
  caught: Set<number>;
  seen: Set<number>;
}

function readFlags(block: Uint8Array, start: number): Set<number> {
  const out = new Set<number>();
  for (let species = 1; species <= 493; species++) {
    const bit = species - 1;
    if ((block[start + (bit >> 3)] >> (bit & 7)) & 1) out.add(species);
  }
  return out;
}

function magicAt(block: Uint8Array, at: number): boolean {
  return at >= 0 && at + 4 <= block.length &&
    ((block[at] | (block[at + 1] << 8) | (block[at + 2] << 16) | (block[at + 3] << 24)) >>> 0) === MAGIC;
}

/** Pokédex flags from an active general block, or null if the dex isn't where expected. */
export function readGen4Pokedex(general: Uint8Array, version: GameVersion): Gen4Pokedex | null {
  const at = POKEDEX_OFFSET[version];
  if (!magicAt(general, at) || at + 4 + BITFIELD * 2 > general.length) return null;
  return { caught: readFlags(general, at + 4), seen: readFlags(general, at + 4 + BITFIELD) };
}

export interface Gen4Progress {
  version: GameVersion;
  badges: number;
  pokedex: Gen4Pokedex | null;
}

/** Badges + Pokédex from a raw Gen 4 save, using the newest valid block. */
export function readGen4Progress(raw: ArrayBuffer): Gen4Progress | null {
  const data = new Uint8Array(raw);
  const version = detectGameVersion(data);
  if (!version) return null;
  const general = readGeneralBlock(data, version).data;
  return {
    version,
    badges: parseTrainerInfo(general, version).badges,
    pokedex: readGen4Pokedex(general, version),
  };
}
