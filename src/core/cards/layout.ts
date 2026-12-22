/**
 * Where things are printed on each era's cards, on a 600 x 825 scan.
 * The boxes are the ones scripts/build-cards.py makes blank stock for.
 */

import type { CardEra } from './card-index';

export const CARD_W = 600;
export const CARD_H = 825;

export interface Box { x0: number; y0: number; x1: number; y1: number }
const box = (x0: number, y0: number, x1: number, y1: number): Box => ({ x0, y0, x1, y1 });

export interface EraLayout {
  /** Header strip on the plate: once as on Basic cards, once as on evolved ones. */
  head: Box;
  /** The picture. */
  art: Box;
  body: Box;
  /** Parts of the body to cover, where the illustrator credit has to stay visible. */
  bodyParts?: Box[];
  /** Evolved cards have their own body stock, next on the plate, and an evolution picture that hangs into it. */
  bubble?: { x: number; y: number; r: number };
  /** Flavor-text box, on the older cards. */
  foot?: Box;
  /** Where the name and HP are printed; only the ink in here is lifted off. */
  name: Box;
  /** "Basic Pokémon" is printed above the name, which starts somewhere before this. The gap varies by print. */
  labelAbove?: number;
  /** From here down, a row that is mostly dark is the top of the picture, not lettering. */
  pictureFrom?: number;
  /** Evolved cards start the name after the evolution picture. */
  evolvedNameX?: number;
  /** ...and some lose the "Basic Pokémon" line above it. */
  evolvedNameY?: number;
  hp: Box;
  /** Weakness bar and illustrator credit start here; our text ends above it. */
  textBottom: number;
}

export const LAYOUT: Record<CardEra, EraLayout> = {
  base: {
    head: box(36, 40, 510, 98), art: box(61, 87, 541, 429), body: box(22, 474, 578, 678), foot: box(58, 738, 545, 781),
    name: box(44, 40, 368, 95), labelAbove: 60, pictureFrom: 88, evolvedNameX: 146, evolvedNameY: 44, hp: box(368, 48, 508, 90), textBottom: 677,
  },
  neo: {
    head: box(36, 40, 512, 94), art: box(68, 100, 540, 423), body: box(22, 472, 580, 678), foot: box(56, 738, 545, 781),
    name: box(44, 48, 392, 94), evolvedNameX: 142, hp: box(392, 48, 509, 80), textBottom: 677,
  },
  ex: {
    head: box(24, 20, 536, 74), art: box(46, 79, 561, 389), body: box(22, 421, 578, 735), bubble: { x: 57, y: 397, r: 50 },
    name: box(28, 26, 400, 71), hp: box(400, 26, 533, 68), textBottom: 732,
  },
  dp: {
    head: box(30, 16, 530, 67), art: box(40, 78, 564, 413), body: box(20, 438, 580, 722),
    name: box(36, 20, 400, 67), hp: box(400, 22, 527, 63), textBottom: 721,
  },
  pl: {
    head: box(30, 16, 530, 67), art: box(40, 78, 564, 413), body: box(20, 438, 580, 722),
    name: box(36, 20, 400, 67), hp: box(400, 22, 527, 63), textBottom: 721,
  },
  hgss: {
    head: box(26, 12, 526, 64), art: box(30, 82, 571, 433), body: box(18, 456, 584, 742), bodyParts: [box(18, 456, 584, 727), box(18, 714, 372, 742)],
    name: box(32, 17, 420, 61), evolvedNameX: 96, hp: box(420, 18, 523, 60), textBottom: 724,
  },
};

/** Darkness cards print some parts in white. Mirrors LIGHT_INK in scripts/build-cards.py. */
const LIGHT_INK: Record<CardEra, readonly ('name' | 'hp' | 'body')[]> = {
  base: [], neo: ['name', 'hp', 'body'], ex: ['hp'], dp: ['name', 'hp', 'body'], pl: ['name', 'hp', 'body'], hgss: ['name', 'body'],
};
export const lightInk = (card: { era: CardEra; type: string }) => (card.type === 'darkness' ? LIGHT_INK[card.era] : []);
