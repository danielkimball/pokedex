import { describe, expect, it } from 'vitest';
import { computeStat, hiddenPower, ivPercent, shownStats, type MonLike } from '../core/dex/mon-facts';

const all = (n: number) => ({ hp: n, atk: n, def: n, spa: n, spd: n, spe: n });
const mon = (over: Partial<MonLike>): MonLike => ({
  species: 445, level: 78, nickname: '', nature: 3, ability: 8, heldItem: 0, moves: [], ivs: all(31), evs: all(0), isEgg: false, generation: 4, ...over,
} as MonLike);

describe('stats worked out from a save', () => {
  it('matches the well-known Garchomp example', () => {
    const garchomp = mon({ ivs: { hp: 24, atk: 12, def: 30, spa: 16, spd: 23, spe: 5 }, evs: { hp: 74, atk: 190, def: 91, spa: 48, spd: 84, spe: 23 } });
    expect((['hp', 'atk', 'def', 'spa', 'spd', 'spe'] as const).map(s => computeStat(garchomp, s))).toEqual([289, 278, 193, 135, 171, 171]);
  });
  it('uses the old formula for Gen 1 and shows one Special', () => {
    const pikachu = mon({ species: 25, level: 81, generation: 1, ivs: { hp: 7, atk: 8, def: 13, spa: 9, spd: 9, spe: 5 }, evs: { hp: 22850, atk: 23140, def: 17280, spa: 19625, spd: 19625, spe: 24795 } });
    expect(computeStat(pikachu, 'hp')).toBe(189);
    expect(computeStat(pikachu, 'atk')).toBe(137);
    expect(shownStats(pikachu)).toHaveLength(5);
  });
});

describe('Hidden Power', () => {
  it('follows the Gen 3 and 4 formula', () => {
    expect(hiddenPower(mon({}))).toEqual({ type: 'Dark', power: 70 });
    // The spread every competitive guide lists for a 70-power Hidden Power Ice.
    expect(hiddenPower(mon({ ivs: { ...all(31), atk: 2, def: 30 } }))).toEqual({ type: 'Ice', power: 70 });
    expect(hiddenPower(mon({ ivs: all(0) }))).toEqual({ type: 'Fighting', power: 30 });
  });
  it('follows the Gen 2 formula, and does not exist in Gen 1', () => {
    expect(hiddenPower(mon({ generation: 2, ivs: all(15) }))).toEqual({ type: 'Dark', power: 70 });
    expect(hiddenPower(mon({ generation: 1, ivs: all(15) }))).toBeNull();
  });
});

it('rates IVs and DVs against their own maximum', () => {
  expect(ivPercent(mon({}))).toBe(100);
  expect(ivPercent(mon({ generation: 2, ivs: all(15) }))).toBe(100);
  expect(ivPercent(mon({ ivs: all(0) }))).toBe(0);
});
