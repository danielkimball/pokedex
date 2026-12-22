/**
 * Read party Pokemon from the general block.
 *
 * Party data layout:
 * - Party count 4 bytes before the first slot
 * - 6 party slots of 236 bytes each
 */

import { parsePokemon, PARTY_SIZE, type Pokemon } from './pokemon-parser';
import { GEN4_LAYOUT } from './gen4-layout';
import type { GameVersion } from './save-detector';

export interface PartyData {
  count: number;
  pokemon: (Pokemon | null)[];
}

/**
 * Parse party Pokemon from the general block.
 * @param generalBlock - The decrypted general block data
 * @param version - Game version
 * @returns Party data with count and up to 6 Pokemon
 */
export function readParty(generalBlock: Uint8Array, version: GameVersion): PartyData {
  const { party } = GEN4_LAYOUT[version];

  // Party count is a 32-bit value but only lower byte matters
  const count = Math.min(generalBlock[party - 4], 6);

  const pokemon: (Pokemon | null)[] = [];

  for (let i = 0; i < 6; i++) {
    // Slots past the count hold leftovers from Pokémon that have moved out.
    if (i >= count) {
      pokemon.push(null);
      continue;
    }
    const offset = party + i * PARTY_SIZE;
    if (offset + PARTY_SIZE > generalBlock.length) {
      pokemon.push(null);
      continue;
    }

    const raw = generalBlock.slice(offset, offset + PARTY_SIZE);
    try {
      const parsed = parsePokemon(raw);
      pokemon.push(parsed);
    } catch {
      pokemon.push(null);
    }
  }

  return { count, pokemon };
}
