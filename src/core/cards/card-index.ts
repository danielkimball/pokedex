/** Which real trading cards show a species, by era. Data from scripts/build-cards.py. */

import { chosenCard } from './choice';

export type CardEra = 'base' | 'neo' | 'ex' | 'dp' | 'pl' | 'hgss';
export type CardType = 'colorless' | 'fire' | 'water' | 'grass' | 'lightning' | 'psychic' | 'fighting' | 'darkness' | 'metal';
const TYPES: readonly CardType[] = ['colorless', 'fire', 'water', 'grass', 'lightning', 'psychic', 'fighting', 'darkness', 'metal'];

export interface Card {
  id: string;
  era: CardEra;
  set: string;
  number: string;
  type: CardType;
  /** 0 Basic, 1 Stage 1, 2 Stage 2, as printed. */
  stage: 0 | 1 | 2;
  holo: boolean;
  /** How far this scan sits from the era's common frame, in 600x825 pixels. */
  dx: number;
  dy: number;
}

type Row = [set: string, number: string, type: number, stage: 0 | 1 | 2, holo: 0 | 1, dx: number, dy: number];
type CardIndex = Record<CardEra, Record<string, Row[]>>;

let index: Promise<CardIndex> | null = null;
function loadIndex(): Promise<CardIndex> {
  if (!index) {
    index = import('../../data/cards.json').then(m => m.default as unknown as CardIndex);
    // A failed download (offline, new deploy) must stay retryable.
    index.catch(() => { index = null; });
  }
  return index;
}

/** The era printed while a game was current comes first; the rest fill its gaps. */
function eraOrder(game: string | undefined, generation: number): CardEra[] {
  if (generation === 1) return ['base', 'neo', 'ex', 'dp', 'pl', 'hgss'];
  if (generation === 2) return ['neo', 'base', 'ex', 'hgss', 'dp', 'pl'];
  if (generation === 3) return ['ex', 'base', 'neo', 'dp', 'pl', 'hgss'];
  if (game === 'Diamond' || game === 'Pearl') return ['dp', 'pl', 'hgss', 'ex', 'base', 'neo'];
  if (game === 'Platinum') return ['pl', 'dp', 'hgss', 'ex', 'base', 'neo'];
  return ['hgss', 'pl', 'dp', 'ex', 'base', 'neo'];
}

const NAMES: Record<string, string> = {
  base1: 'Base Set', base2: 'Jungle', base3: 'Fossil', base5: 'Team Rocket', basep: 'Wizards Promo',
  neo1: 'Neo Genesis', neo2: 'Neo Discovery', neo3: 'Neo Revelation', neo4: 'Neo Destiny',
  ex5: 'Hidden Legends',
  ex6: 'FireRed & LeafGreen', ex7: 'Rocket Returns', ex8: 'Deoxys', ex9: 'Emerald', ex10: 'Unseen Forces',
  ex11: 'Delta Species', ex12: 'Legend Maker', ex13: 'Holon Phantoms', ex14: 'Crystal Guardians',
  ex15: 'Dragon Frontiers', ex16: 'Power Keepers',
  dp1: 'Diamond & Pearl', dp2: 'Mysterious Treasures', dp3: 'Secret Wonders', dp4: 'Great Encounters',
  dp5: 'Majestic Dawn', dp6: 'Legends Awakened', dp7: 'Stormfront',
  pl1: 'Platinum', pl2: 'Rising Rivals', pl3: 'Supreme Victors', pl4: 'Arceus',
  hgss1: 'HeartGold & SoulSilver', hgss2: 'Unleashed', hgss3: 'Undaunted', hgss4: 'Triumphant', col1: 'Call of Legends',
};
export const cardSetName = (card: Card) => NAMES[card.set] ?? card.set;

/** Every card of a species. The ones from the era of `game` come first. */
export async function cardsFor(species: number, game?: string, generation = 4): Promise<Card[]> {
  const byEra = await loadIndex();
  return eraOrder(game, generation).flatMap(era =>
    (byEra[era][species] ?? []).map(([set, number, type, stage, holo, dx, dy]) => ({
      id: `${set}-${number}`, era, set, number, type: TYPES[type], stage, holo: holo === 1, dx, dy,
    })));
}

/**
 * The card for one Pokémon: the player's pick, or one from the game's own era. Two
 * Pidgey get different artwork where that era has more than one Pidgey card.
 */
export function cardFor(cards: Card[], mon: { species: number; pid: number; otId: number }): Card | null {
  const chosen = chosenCard(mon);
  const era = cards.filter(c => c.era === cards[0].era);
  return cards.find(c => c.id === chosen) ?? (era.length ? era[(mon.pid >>> 0) % era.length] : null);
}

const SERIES: Partial<Record<string, string>> = { basep: 'base', col1: 'col' };
export function scanUrl(card: Pick<Card, 'set' | 'number'>, quality: 'high' | 'low'): string {
  const series = SERIES[card.set] ?? card.set.replace(/\d+$/, '');
  return `https://assets.tcgdex.net/en/${series}/${card.set}/${card.number}/${quality}.webp`;
}
