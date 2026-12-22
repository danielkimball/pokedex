/**
 * Energy icons for the cards: which TCG energy a game type was printed as, and
 * the icon for it in /cards/gen1/energies/.
 */

/**
 * The 1999 Base Set fold. Correct for Gen 1 cards; later eras re-typed a few
 * of these (see `tcgEnergyForGen`), so prefer that helper anywhere a card is
 * being rendered for a specific generation.
 */
export const TYPE_TO_TCG_ENERGY: Record<string, string> = {
  Electric: 'lightning',
  Fire: 'fire',
  Water: 'water', Ice: 'water',
  Grass: 'grass', Bug: 'grass', Poison: 'grass',
  Psychic: 'psychic', Ghost: 'psychic',
  Fighting: 'fighting', Rock: 'fighting', Ground: 'fighting',
  Normal: 'colorless', Flying: 'colorless', Dragon: 'colorless',
  // Steel and Dark had no Base Set counterpart. From Neo Genesis on, cards ask
  // for Metal and Darkness by their TCG names instead.
  Steel: 'colorless', Dark: 'colorless',
  // Accept TCG names directly for code that already speaks TCG.
  Lightning: 'lightning', Colorless: 'colorless',
  Metal: 'metal', Darkness: 'darkness',
};

/**
 * Era corrections to the Base Set fold.
 *
 * EX Ruby & Sapphire (2003) moved every Poison-type Pokemon out of Grass and
 * into Psychic, and that is still how they were printed through the Gen 4
 * D&P / Platinum / HGSS blocks — so an HGSS Ekans is a Psychic card, not a
 * Grass one. Gen 1 and Gen 2 cards keep the original Grass fold.
 */
const ERA_TYPE_OVERRIDES: Record<number, Record<string, string>> = {
  3: { Poison: 'psychic' },
};

/** TCG energy for a game type, as that type was printed in `generation`'s era. */
export function tcgEnergyForGen(type: string, generation: number): string {
  if (generation >= 3) {
    const era = ERA_TYPE_OVERRIDES[3][type];
    if (era) return era;
  }
  return TYPE_TO_TCG_ENERGY[type] ?? 'colorless';
}

/** Bump when energy icons are replaced so clients fetch the new asset. */
const ENERGY_CACHE_VER = '4';

/** Era-correct energy icon for a game type, or for a TCG energy by name. */
export function tcgEnergyUrlForGen(type: string, generation: number): string {
  return `/cards/gen1/energies/${tcgEnergyForGen(type, generation)}.webp?v=${ENERGY_CACHE_VER}`;
}
