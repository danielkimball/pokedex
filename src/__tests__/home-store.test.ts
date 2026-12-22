import { describe, expect, it } from 'vitest';
import { notYetHere } from '../db/home-store';
import type { HomePokemonRecord } from '../db/schema';

const ivs = (n: number) => ({ hp: n, atk: n, def: n, spe: n, spa: n, spd: n });
const mon = (id: string, identityKey: string, iv = 1) => ({ id, identityKey, ivs: ivs(iv) }) as HomePokemonRecord;
const ids = (list: HomePokemonRecord[]) => list.map(r => r.id);

describe('adding a copy of HOME', () => {
  it('skips Pokémon that are already here, though a copy gives them new ids', () => {
    expect(ids(notYetHere([mon('a', 'x'), mon('b', 'y')], [mon('1', 'x'), mon('2', 'z')]))).toEqual(['2']);
  });
  it('keeps clones that really are in the copy', () => {
    expect(ids(notYetHere([mon('a', 'x')], [mon('1', 'x'), mon('2', 'x')]))).toEqual(['2']);
    expect(ids(notYetHere([], [mon('1', 'x'), mon('2', 'x')]))).toEqual(['1', '2']);
  });
  it('tells Gen 1 and 2 Pokémon with the same trainer apart by their DVs', () => {
    expect(ids(notYetHere([mon('a', '0-5-0', 3)], [mon('1', '0-5-0', 9)]))).toEqual(['1']);
  });
});
