import { describe, expect, it } from 'vitest';
import { GAMES, dexLimit, loadEncounters } from '../core/dex/encounters';
import { howToGet } from '../core/dex/how-to-get';
import { conditionLabels, howToSummary, methodLabel } from '../core/dex/spot-labels';
import { SPECIES } from '../core/constants/species';

describe('where to catch, every game', () => {
  it.each(GAMES)('%s explains every species in its dex', async game => {
    const data = await loadEncounters(game);
    const kinds: Record<string, string[]> = {};
    for (let n = 1; n <= dexLimit(game); n++) {
      const how = howToGet(n, data);
      (kinds[how.kind] ??= []).push(SPECIES[n]);
      expect(how.kind).not.toBe('absent');
      expect(howToSummary(how)).not.toMatch(/undefined|NaN|Infinity/);
    }
    if (process.env.AUDIT) {
      console.log(game, Object.entries(kinds).map(([k, v]) => `${k} ${v.length}`).join(', '),
        '\n  transfer:', kinds.transfer?.join(' '), '\n  event:', kinds.event?.join(' '));
    }
    // Only true event Pokémon may have no other route.
    expect(kinds.event ?? []).toEqual((kinds.event ?? []).filter(n =>
      ['Mew', 'Celebi', 'Jirachi', 'Deoxys', 'Phione', 'Manaphy', 'Darkrai', 'Shaymin', 'Arceus'].includes(n)));
  });

  it('uses readable labels for every method and condition', async () => {
    for (const game of GAMES) {
      for (const spot of (await loadEncounters(game)).spots) {
        expect(methodLabel(spot.method)).toMatch(/^[A-Z]/);
        for (const label of conditionLabels(spot)) expect(label).not.toMatch(/-(yes|no|min)|undefined/);
      }
    }
  });
});

describe('HeartGold answers', () => {
  const text = async (n: number) => howToSummary(howToGet(n, await loadEncounters('HeartGold')));

  it('names the easiest place for a wild Pokémon', async () => {
    expect(await text(16)).toContain('Route');
    expect(await text(250)).toBe('Bell Tower · One-time battle');
  });
  it('explains evolutions, babies and version exclusives', async () => {
    expect(await text(154)).toBe('Evolve Bayleef at Lv 32');
    expect(await text(172)).toBe('Breed Pikachu');
    expect((howToGet(231, await loadEncounters('HeartGold'))).kind).toBe('catch'); // Phanpy is HeartGold's
    expect((howToGet(216, await loadEncounters('HeartGold'))).kind).toBe('transfer'); // Teddiursa is SoulSilver's
  });
  it('does not claim Mt. Coronet evolutions work in Johto', async () => {
    expect((howToGet(462, await loadEncounters('HeartGold'))).kind).toBe('transfer');
    expect((howToGet(462, await loadEncounters('Platinum'))).kind).toBe('evolve');
  });
});
