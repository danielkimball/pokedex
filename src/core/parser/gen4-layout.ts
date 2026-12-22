/**
 * Where everything lives in a Gen 4 save, in one place so the readers and the
 * writer can never disagree.
 *
 * A save holds two partitions 0x40000 apart. Each has a general block (trainer,
 * party, Pokédex) and a storage block (PC boxes), and the newest valid copy of
 * each block wins, independently of the other.
 *
 * Block footers (from the game decompilations):
 *   DP/Pt, 0x14 bytes: u32 save count, u32 block count, u32 size, u32 magic, u16 id, u16 crc
 *   HGSS,  0x10 bytes: u32 count, u32 size, u32 magic, u16 slot, u16 crc
 * The CRC covers everything before the footer. Offsets match PKHeX's SAV4*.
 */

import type { GameVersion } from './save-detector';

export const PARTITION_SIZE = 0x40000;

export interface Gen4Layout {
  generalOffset: number;
  generalSize: number;
  storageOffset: number;
  storageSize: number;
  footerSize: number;
  /** Party Pokémon; the count byte sits 4 bytes before. */
  party: number;
  /** First box slot inside the storage block. */
  boxStart: number;
  /** Distance between boxes (HGSS pads each to 0x1000). */
  boxStride: number;
  /** "Boxes changed" bitmask the game uses to skip unchanged boxes when saving. */
  boxChangedFlags: number | null;
  daycare: number;
  pokedex: number;
}

export const GEN4_LAYOUT: Record<GameVersion, Gen4Layout> = {
  DP: {
    generalOffset: 0, generalSize: 0xc100, storageOffset: 0xc100, storageSize: 0x121e0, footerSize: 0x14,
    party: 0x98, boxStart: 4, boxStride: 0xff0, boxChangedFlags: null, daycare: 0x141c, pokedex: 0x12dc,
  },
  Pt: {
    generalOffset: 0, generalSize: 0xcf2c, storageOffset: 0xcf2c, storageSize: 0x121e4, footerSize: 0x14,
    party: 0xa0, boxStart: 4, boxStride: 0xff0, boxChangedFlags: null, daycare: 0x1654, pokedex: 0x1328,
  },
  HGSS: {
    generalOffset: 0, generalSize: 0xf628, storageOffset: 0xf700, storageSize: 0x12310, footerSize: 0x10,
    party: 0x98, boxStart: 0, boxStride: 0x1000, boxChangedFlags: 0x12004, daycare: 0x15fc, pokedex: 0x12b8,
  },
};
