/** Find the active (newest valid) copy of each Gen 4 save block. */

import { crc16 } from '../crypto/crc16';
import { readU16, readU32, toDataView } from '../../utils/binary';
import { GEN4_LAYOUT, PARTITION_SIZE, type Gen4Layout } from './gen4-layout';
import type { GameVersion } from './save-detector';

export interface BlockInfo {
  /** Offset of the active copy within the save file. */
  offset: number;
  /** Bytes of block data, footer excluded. */
  dataSize: number;
  /** Whether its CRC checks out. */
  valid: boolean;
}

/** True when the block at `offset` carries a matching CRC. An all-blank block never counts. */
export function isBlockValid(data: Uint8Array, offset: number, size: number, footerSize: number): boolean {
  if (offset + size > data.length) return false;
  const view = toDataView(data);
  // Every footer stores the block's own size 0xC bytes from the end; blank flash does not.
  if (readU32(view, offset + size - 0xc) !== size) return false;
  return crc16(data, offset, size - footerSize) === readU16(view, offset + size - 2);
}

/** Newer of two save counters; 0xFFFFFFFF means "never written". */
function isNewer(a: number, b: number): boolean {
  if (a === 0xffffffff) return b === 0xfffffffe;
  if (b === 0xffffffff) return a !== 0xfffffffe;
  return a > b;
}

function activeBlock(data: Uint8Array, primary: number, size: number, layout: Gen4Layout): BlockInfo {
  const backup = primary + PARTITION_SIZE;
  const dataSize = size - layout.footerSize;
  const okPrimary = isBlockValid(data, primary, size, layout.footerSize);
  const okBackup = isBlockValid(data, backup, size, layout.footerSize);

  let offset = primary;
  if (okBackup && !okPrimary) offset = backup;
  else if (okBackup && okPrimary) {
    const view = toDataView(data);
    // DP/Pt keep two counters (whole save, then this block); HGSS keeps one.
    for (let at = size - layout.footerSize; at < size - 0xc; at += 4) {
      const a = readU32(view, primary + at);
      const b = readU32(view, backup + at);
      if (a === b) continue;
      if (isNewer(b, a)) offset = backup;
      break;
    }
  }
  return { offset, dataSize, valid: okPrimary || okBackup };
}

export function generalBlockInfo(data: Uint8Array, version: GameVersion): BlockInfo {
  const layout = GEN4_LAYOUT[version];
  return activeBlock(data, layout.generalOffset, layout.generalSize, layout);
}

export function storageBlockInfo(data: Uint8Array, version: GameVersion): BlockInfo {
  const layout = GEN4_LAYOUT[version];
  return activeBlock(data, layout.storageOffset, layout.storageSize, layout);
}

export function readGeneralBlock(data: Uint8Array, version: GameVersion): { data: Uint8Array; info: BlockInfo } {
  const info = generalBlockInfo(data, version);
  return { data: data.slice(info.offset, info.offset + info.dataSize), info };
}

export function readStorageBlock(data: Uint8Array, version: GameVersion): { data: Uint8Array; info: BlockInfo } {
  const info = storageBlockInfo(data, version);
  return { data: data.slice(info.offset, info.offset + info.dataSize), info };
}
