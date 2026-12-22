/**
 * The game's own Pokédex: which species it has marked caught and seen.
 * A species stays caught after it evolves, is traded away or released, so these
 * flags (not what is in the boxes today) are what "catch them all" means.
 */

import { activeSlot } from './gen3-parser';
import { readGen4Progress } from './pokedex-reader';
import { toDataView } from '../../utils/binary';

export interface DexFlags {
  caught: Set<number>;
  seen: Set<number>;
}

function bitfield(data: Uint8Array, at: number, species: number): Set<number> {
  const out = new Set<number>();
  for (let n = 0; n < species; n++) if ((data[at + (n >> 3)] >> (n & 7)) & 1) out.add(n + 1);
  return out;
}

const flags = (data: Uint8Array, caught: number, seen: number, species: number): DexFlags => ({
  caught: bitfield(data, caught, species),
  seen: bitfield(data, seen, species),
});

export function readDexFlags(raw: ArrayBuffer, generation: number, family: string): DexFlags | null {
  const data = new Uint8Array(raw);
  if (generation === 1) return flags(data, 0x25a3, 0x25b6, 151);
  if (generation === 2) return family === 'C' ? flags(data, 0x2a27, 0x2a47, 251) : flags(data, 0x2a4c, 0x2a6c, 251);
  if (generation === 3) {
    const trainer = activeSlot(data)?.sections.get(0);
    return trainer === undefined ? null : flags(data, trainer + 0x28, trainer + 0x5c, 386);
  }
  return readGen4Progress(raw)?.pokedex ?? null;
}

/** Badge bits (bit 0 = first gym; Johto is 0-7 and Kanto 8-15 in Gold, Silver and Crystal). */
export function readLegacyBadges(raw: ArrayBuffer, generation: number, family: string): number | undefined {
  const data = new Uint8Array(raw);
  if (generation === 2) {
    const at = family === 'C' ? 0x23e5 : 0x23e4;
    return data[at] | (data[at + 1] << 8);
  }
  if (generation === 3) {
    const section = activeSlot(data)?.sections.get(2);
    if (section === undefined) return undefined;
    if (family === 'FRLG') return data[section + 0x64];
    return (toDataView(data).getUint16(section + (family === 'E' ? 0x3fc : 0x3a0), true) >> 7) & 0xff;
  }
  return undefined;
}
