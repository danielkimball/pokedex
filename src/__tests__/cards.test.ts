import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cardFor, cardsFor, scanUrl, type Card } from '../core/cards/card-index';
import { chooseCard } from '../core/cards/choice';
import { CARD_H, CARD_W, LAYOUT, lightInk } from '../core/cards/layout';
import { tcgEnergyForGen, tcgEnergyUrlForGen } from '../core/constants/energies';
import { SPECIES } from '../core/constants/species';
import { dexLimit, GAMES, gameGeneration } from '../core/dex/encounters';

const onDisk = (url: string) => existsSync(resolve(__dirname, '../../public', url.replace(/^\//, '').split('?')[0]));
const mon = (species: number, pid = 0) => ({ species, pid, otId: 1 });

beforeEach(() => {
  const kept = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => kept.set(k, v), removeItem: (k: string) => kept.delete(k) });
});

describe('trading cards', () => {
  it('has a card for every species that can be in each game', async () => {
    const missing: string[] = [];
    for (const game of GAMES) {
      for (let n = 1; n <= dexLimit(game); n++) {
        if (!(await cardsFor(n, game, gameGeneration(game))).length) missing.push(`${game} ${SPECIES[n]}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it('ships blank card stock and energies for every card it can show', async () => {
    const seen = new Set<string>();
    for (let n = 1; n <= 493; n++) for (const c of await cardsFor(n)) seen.add(`${c.era}-${c.type}`);
    for (const plate of seen) expect(onDisk(`/cards/plates/${plate}.webp`), plate).toBe(true);
    for (const type of ['Fire', 'Water', 'Grass', 'Electric', 'Psychic', 'Fighting', 'Normal', 'Metal', 'Darkness']) {
      expect(onDisk(tcgEnergyUrlForGen(type, 4)), type).toBe(true);
    }
  });

  it('prints from the era of the game first', async () => {
    const era = async (game: string, generation: number) => (await cardsFor(25, game, generation))[0].era;
    expect(await era('Yellow', 1)).toBe('base');
    expect(await era('Silver', 2)).toBe('neo');
    expect(await era('FireRed', 3)).toBe('ex');
    expect(await era('Diamond', 4)).toBe('dp');
    expect(await era('HeartGold', 4)).toBe('hgss');
  });

  it('knows the printed stage, which decides the evolution picture', async () => {
    const stage = async (n: number) => new Set((await cardsFor(n)).map(c => c.stage));
    expect(await stage(4)).toEqual(new Set([0]));
    expect(await stage(5)).toEqual(new Set([1]));
    expect(await stage(6)).toEqual(new Set([2]));
    expect(await stage(249)).toEqual(new Set([0]));
  });

  it('gives a Pokémon the same card every time, until another is picked', async () => {
    const cards = await cardsFor(16, 'FireRed', 3);
    const pidgey = mon(16, 12345);
    const first = cardFor(cards, pidgey);
    expect(first).toEqual(cardFor(cards, pidgey));
    expect(first?.era).toBe(cards[0].era);
    const other = cards.find(c => c.id !== first!.id)!;
    chooseCard(pidgey, other.id);
    expect(cardFor(cards, pidgey)?.id).toBe(other.id);
    expect(cardFor([], pidgey)).toBeNull();
  });

  it('keeps every printed area inside the card', () => {
    for (const [era, layout] of Object.entries(LAYOUT)) {
      for (const area of [layout.head, layout.art, layout.body, layout.foot].filter(a => !!a)) {
        expect(area.x0 >= 0 && area.y0 >= 0 && area.x1 <= CARD_W && area.y1 <= CARD_H && area.x0 < area.x1 && area.y0 < area.y1, era).toBe(true);
      }
    }
    expect(lightInk({ era: 'hgss', type: 'darkness' })).toContain('body');
    expect(lightInk({ era: 'hgss', type: 'fire' })).toEqual([]);
  });

  it('builds scan addresses the card database understands', () => {
    const url = (set: string, number: string) => scanUrl({ set, number } as Card, 'high');
    expect(url('base1', '4')).toBe('https://assets.tcgdex.net/en/base/base1/4/high.webp');
    expect(url('col1', '15')).toBe('https://assets.tcgdex.net/en/col/col1/15/high.webp');
    expect(url('hgss1', '32')).toBe('https://assets.tcgdex.net/en/hgss/hgss1/32/high.webp');
  });
});

describe('energies', () => {
  it('moves Poison from Grass to Psychic from Gen 3 on, and nothing else', () => {
    expect([1, 2, 3, 4].map(g => tcgEnergyForGen('Poison', g))).toEqual(['grass', 'grass', 'psychic', 'psychic']);
    for (const gen of [1, 2, 3, 4]) {
      expect(['Bug', 'Ghost', 'Ice', 'Rock', 'Ground', 'Electric', 'Flying', 'Dragon'].map(t => tcgEnergyForGen(t, gen)))
        .toEqual(['grass', 'psychic', 'water', 'fighting', 'fighting', 'lightning', 'colorless', 'colorless']);
    }
  });
});
