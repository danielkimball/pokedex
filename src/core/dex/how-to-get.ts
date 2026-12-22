/**
 * "How do I get this one in this game?" for any species and any Gen 1-4 game:
 * catch it, evolve it, breed it, bring it over from another game, or event-only.
 */

import { EVOLUTIONS } from '../constants/evolutions';
import { FOUND_IN } from '../constants/species-info.generated';
import type { Game } from '../constants/games';
import { GAMES, dexLimit, gameGeneration, type GameEncounters, type Spot } from './encounters';

export type HowToGet =
  | { kind: 'catch'; spots: Spot[] }
  | { kind: 'evolve'; from: number; method: string }
  | { kind: 'breed'; from: number }
  | { kind: 'transfer'; games: Game[] }
  | { kind: 'event' }
  /** The species does not exist in this game's generation. */
  | { kind: 'absent' };

/** Given out at events, or locked behind an event item. */
const EVENT_ONLY = new Set([151, 251, 385, 386, 489, 490, 491, 492, 493]);
/** Navel Rock needs an event ticket in Gen 3. */
const NAVEL_ROCK = new Set([249, 250]);

export function isEventSpecies(species: number, game: Game): boolean {
  return EVENT_ONLY.has(species) || (gameGeneration(game) === 3 && NAVEL_ROCK.has(species));
}

function previousStage(species: number): number | null {
  for (const candidate of EVOLUTIONS[species]?.chain ?? []) {
    if (EVOLUTIONS[candidate]?.evolvesTo?.some(e => e.species === species)) return candidate;
  }
  return null;
}

/** Every species that `species` can eventually become. */
function descendants(species: number): number[] {
  const next = EVOLUTIONS[species]?.evolvesTo?.map(e => e.species) ?? [];
  return next.flatMap(s => [s, ...descendants(s)]);
}

/** Some evolutions need a place or clock the cartridge does not have. */
function canEvolveIn(game: Game, method: string): boolean {
  if (/Mt\. Coronet|Moss Rock|Ice Rock/.test(method)) return ['Diamond', 'Pearl', 'Platinum'].includes(game);
  if (/\((Day|Night)\)/.test(method)) return game !== 'FireRed' && game !== 'LeafGreen';
  if (/Beauty/.test(method)) return !['FireRed', 'LeafGreen', 'HeartGold', 'SoulSilver'].includes(game);
  return true;
}

/** Games whose Pokémon can legitimately reach `game`. */
export function sourceGames(game: Game): Game[] {
  const gen = gameGeneration(game);
  return GAMES.filter(g => {
    if (g === game) return false;
    const other = gameGeneration(g);
    if (gen <= 2) return other <= 2;
    return gen === 3 ? other === 3 : other >= 3;
  });
}

const cache = new WeakMap<GameEncounters, Map<number, HowToGet>>();

export function howToGet(species: number, data: GameEncounters): HowToGet {
  let known = cache.get(data);
  if (!known) cache.set(data, (known = new Map()));
  const hit = known.get(species);
  if (hit) return hit;
  const result = resolve(species, data);
  known.set(species, result);
  return result;
}

function resolve(species: number, data: GameEncounters): HowToGet {
  const { game } = data;
  if (species > dexLimit(game)) return { kind: 'absent' };

  const spots = data.bySpecies.get(species);
  if (spots?.length) return { kind: 'catch', spots };

  const from = previousStage(species);
  if (from !== null && from <= dexLimit(game)) {
    const method = EVOLUTIONS[from]!.evolvesTo!.find(e => e.species === species)!.method;
    const prior = howToGet(from, data);
    if (canEvolveIn(game, method) && ['catch', 'evolve', 'breed'].includes(prior.kind)) {
      return { kind: 'evolve', from, method };
    }
  }

  if (gameGeneration(game) >= 2) {
    const parent = descendants(species).find(s => s <= dexLimit(game) && data.bySpecies.has(s));
    if (parent !== undefined) return { kind: 'breed', from: parent };
  }

  // A family member found elsewhere counts: bring over whichever stage exists and evolve or breed it.
  const family = EVOLUTIONS[species]?.chain ?? [species];
  const games = sourceGames(game).filter(g => family.some(s => (FOUND_IN[s] >> GAMES.indexOf(g)) & 1));
  if (games.length && !EVENT_ONLY.has(species)) return { kind: 'transfer', games };
  return { kind: 'event' };
}
