/** Readable facts about one owned Pokémon, whichever generation stored it. */

import { ABILITIES } from '../constants/abilities';
import { getItemName } from '../constants/items';
import { MOVES } from '../constants/moves';
import { MOVE_INFO, MOVE_INFO_BEFORE, OLDER_ITEM_NAMES } from '../constants/moves-info.generated';
import { NATURE_EFFECTS, NATURES } from '../constants/natures';
import { SPECIES } from '../constants/species';
import { speciesAbilities, speciesFacts } from './species-facts';

export type StatKey = 'hp' | 'atk' | 'def' | 'spa' | 'spd' | 'spe';
export const STAT_KEYS: readonly StatKey[] = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];
export const STAT_LABEL: Record<StatKey, string> = {
  hp: 'HP', atk: 'Atk', def: 'Def', spa: 'SpA', spd: 'SpD', spe: 'Spe',
};
type Stats = Record<StatKey, number>;

export interface MonLike {
  species: number;
  nickname: string;
  level: number;
  generation?: number;
  nature: number;
  ability: number;
  heldItem: number;
  isEgg: boolean;
  moves: readonly number[];
  ivs: Stats;
  evs: Stats;
}

const generationOf = (mon: MonLike) => mon.generation ?? 4;

/** The name shown in game: the nickname, or the species when there is none. */
export function displayName(mon: MonLike): string {
  if (mon.isEgg) return 'Egg';
  return hasNickname(mon) ? mon.nickname : SPECIES[mon.species];
}

const plain = (name: string) => name.toLowerCase().replace(/[^a-z0-9♀♂]/g, '');
/** "PIKACHU" on a Pikachu is not a nickname. */
export const isNickname = (name: string, species: number) => plain(name) !== '' && plain(name) !== plain(SPECIES[species]);
export const hasNickname = (mon: MonLike) => !mon.isEgg && isNickname(mon.nickname, mon.species);

/** Nature multiplier for a stat: 1.1, 0.9 or 1. */
export function natureFactor(mon: MonLike, stat: StatKey): number {
  if (generationOf(mon) < 3) return 1;
  const { increased, decreased } = NATURE_EFFECTS[mon.nature] ?? {};
  const label = STAT_LABEL[stat].toUpperCase();
  return increased === label ? 1.1 : decreased === label ? 0.9 : 1;
}

/** A stat as the game's summary screen shows it. */
export function computeStat(mon: MonLike, stat: StatKey): number {
  const base = speciesFacts(mon.species)?.stats[stat] ?? 0;
  if (mon.species === 292 && stat === 'hp') return 1; // Shedinja
  const { level } = mon;
  let inner: number;
  if (generationOf(mon) < 3) {
    const bonus = Math.floor(Math.min(255, Math.ceil(Math.sqrt(mon.evs[stat]))) / 4);
    inner = Math.floor((((base + mon.ivs[stat]) * 2 + bonus) * level) / 100);
  } else {
    inner = Math.floor(((2 * base + mon.ivs[stat] + Math.floor(mon.evs[stat] / 4)) * level) / 100);
  }
  return stat === 'hp' ? inner + level + 10 : Math.floor((inner + 5) * natureFactor(mon, stat) + 1e-9);
}

/** Gen 1 has a single Special stat, whose base value isn't in our tables. */
export function shownStats(mon: MonLike): StatKey[] {
  return generationOf(mon) === 1 ? ['hp', 'atk', 'def', 'spe', 'spa'] : [...STAT_KEYS];
}

const SPECIAL_TYPES = new Set(['Fire', 'Water', 'Grass', 'Electric', 'Ice', 'Psychic', 'Dragon', 'Dark']);

export interface MoveFacts {
  id: number;
  name: string;
  type: string;
  /** 0 when the move does no direct damage or its power varies. */
  power: number;
  /** 0 when it never misses. */
  accuracy: number;
  pp: number;
  kind: 'Physical' | 'Special' | 'Status';
}

export function moveFacts(id: number, generation: number): MoveFacts {
  const info = MOVE_INFO[id];
  const [power, accuracy, pp, type] = MOVE_INFO_BEFORE[generation]?.[id] ?? info ?? [0, 0, 0, 'Normal'];
  const damageClass = info?.[4] ?? 1;
  // Until Gen 4 a move's type decided whether it was physical or special.
  const kind = damageClass === 1 ? 'Status'
    : (generation < 4 ? SPECIAL_TYPES.has(type) : damageClass === 3) ? 'Special' : 'Physical';
  return { id, name: MOVES[id] ?? `Move ${id}`, type, kind, power, accuracy, pp };
}

/** Damage that ignores stats: Sonic Boom and Dragon Rage; Seismic Toss and Night Shade use the level. */
const FIXED_DAMAGE: Record<number, number | 'level'> = { 49: 20, 82: 40, 69: 'level', 101: 'level' };

export function monMoves(mon: MonLike): MoveFacts[] {
  return mon.moves.filter(id => id > 0).map(id => {
    const move = moveFacts(id, generationOf(mon));
    const fixed = FIXED_DAMAGE[id];
    return fixed ? { ...move, power: fixed === 'level' ? mon.level : fixed } : move;
  });
}

export function natureName(mon: MonLike): string | null {
  return generationOf(mon) >= 3 ? NATURES[mon.nature] ?? null : null;
}

export function abilityName(mon: MonLike): string | null {
  const generation = generationOf(mon);
  if (generation < 3) return null;
  // Gen 3 stores which of the species' abilities it has, not the ability itself.
  const [first, second] = speciesAbilities(mon.species);
  const id = generation === 3 ? (mon.ability === 1 && second ? second : first) : mon.ability;
  return id ? ABILITIES[id] ?? null : null;
}

export function heldItemName(mon: MonLike): string | null {
  if (!mon.heldItem) return null;
  const generation = generationOf(mon);
  if (generation >= 4) return getItemName(mon.heldItem);
  return OLDER_ITEM_NAMES[generation]?.[mon.heldItem] ?? null;
}

const HIDDEN_TYPES = ['Fighting', 'Flying', 'Poison', 'Ground', 'Rock', 'Bug', 'Ghost', 'Steel', 'Fire', 'Water', 'Grass', 'Electric', 'Psychic', 'Ice', 'Dragon', 'Dark'];

/** What Hidden Power would be for this Pokémon. Gen 1 has no such move. */
export function hiddenPower(mon: MonLike): { type: string; power: number } | null {
  const generation = generationOf(mon);
  const { hp, atk, def, spa, spd, spe } = mon.ivs;
  if (generation < 2 || mon.isEgg) return null;
  if (generation === 2) {
    const high = (dv: number) => (dv >= 8 ? 1 : 0);
    const bits = high(spa) + 2 * high(spe) + 4 * high(def) + 8 * high(atk);
    return { type: HIDDEN_TYPES[4 * (atk % 4) + (def % 4)], power: Math.floor((5 * bits + (spa % 4)) / 2) + 31 };
  }
  const order = [hp, atk, def, spe, spa, spd];
  const sum = (bit: number) => order.reduce((n, iv, i) => n + (((iv >> bit) & 1) << i), 0);
  return { type: HIDDEN_TYPES[Math.floor((sum(0) * 15) / 63)], power: Math.floor((sum(1) * 40) / 63) + 30 };
}

/** How close its IVs are to perfect, in percent. */
export function ivPercent(mon: MonLike): number {
  const keys = generationOf(mon) < 3 ? (['atk', 'def', 'spe', 'spa'] as const) : STAT_KEYS;
  const best = generationOf(mon) < 3 ? 15 : 31;
  return Math.round((keys.reduce((n, k) => n + mon.ivs[k], 0) / (keys.length * best)) * 100);
}
