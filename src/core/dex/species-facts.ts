/** Typed access to the generated species table, plus experience maths. */

import { SPECIES_INFO } from '../constants/species-info.generated';

export interface SpeciesFacts {
  genus: string;
  /** Metres. */
  height: number;
  /** Kilograms. */
  weight: number;
  catchRate: number;
  stats: { hp: number; atk: number; def: number; spa: number; spd: number; spe: number };
}

export function speciesFacts(species: number): SpeciesFacts | null {
  const row = SPECIES_INFO[species];
  if (!row) return null;
  const [genus, height, weight, catchRate, , , [hp, atk, def, spa, spd, spe]] = row;
  return { genus, height: height / 10, weight: weight / 10, catchRate, stats: { hp, atk, def, spa, spd, spe } };
}

/** 1 slow, 2 medium-fast, 3 fast, 4 medium-slow, 5 erratic, 6 fluctuating. */
export function growthRate(species: number): number {
  return SPECIES_INFO[species]?.[4] ?? 2;
}

/** Eighths female: 0 always male, 8 always female, -1 genderless. */
export function genderRate(species: number): number {
  return SPECIES_INFO[species]?.[5] ?? -1;
}

/** Ability ids by slot; the second is 0 when the species has only one. */
export function speciesAbilities(species: number): readonly number[] {
  return SPECIES_INFO[species]?.[7] ?? [0, 0];
}

/** Experience needed to reach `level`. */
export function expAtLevel(level: number, growth: number): number {
  const n = level;
  if (n <= 1) return 0;
  switch (growth) {
    case 1: return Math.floor((5 * n ** 3) / 4);
    case 3: return Math.floor((4 * n ** 3) / 5);
    case 4: return Math.floor((6 * n ** 3) / 5 - 15 * n ** 2 + 100 * n - 140);
    case 5:
      if (n <= 50) return Math.floor((n ** 3 * (100 - n)) / 50);
      if (n <= 68) return Math.floor((n ** 3 * (150 - n)) / 100);
      if (n <= 98) return Math.floor((n ** 3 * Math.floor((1911 - 10 * n) / 3)) / 500);
      return Math.floor((n ** 3 * (160 - n)) / 100);
    case 6:
      if (n <= 15) return Math.floor((n ** 3 * (Math.floor((n + 1) / 3) + 24)) / 50);
      if (n <= 35) return Math.floor((n ** 3 * (n + 14)) / 50);
      return Math.floor((n ** 3 * (Math.floor(n / 2) + 32)) / 50);
    default: return n ** 3;
  }
}

export function levelFromExp(exp: number, growth: number): number {
  let level = 1;
  while (level < 100 && exp >= expAtLevel(level + 1, growth)) level++;
  return level;
}
