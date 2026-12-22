/** Questions the screens ask about the collection. */

import { useMemo } from 'react';
import type { Game } from '../core/constants/games';
import { GAMES, dexLimit } from '../core/dex/encounters';
import type { HomePokemonRecord, PokemonRecord, SaveRecord } from '../db/schema';
import { useAppStore, type DexScope } from './store';

export type OwnedMon = PokemonRecord | HomePokemonRecord;
export const isHomeMon = (mon: OwnedMon): mon is HomePokemonRecord => 'depositedAt' in mon;

/** The save the player means when they pick a game: the fullest one, if there are several. */
export function saveFor(saves: SaveRecord[], game: Game): SaveRecord | null {
  return saves.filter(s => s.game === game).sort((a, b) => (b.caught?.length ?? 0) - (a.caught?.length ?? 0))[0] ?? null;
}

export function limitOf(scope: DexScope): number {
  return scope === 'all' ? 493 : dexLimit(scope);
}

export interface DexProgress {
  scope: DexScope;
  save: SaveRecord | null;
  limit: number;
  caught: Set<number>;
  seen: Set<number>;
}

export function useDexProgress(scope: DexScope): DexProgress {
  const saves = useAppStore(s => s.saves);
  const registry = useAppStore(s => s.registry);
  const home = useAppStore(s => s.home);
  return useMemo(() => {
    const limit = limitOf(scope);
    const within = (list: Iterable<number>) => new Set([...list].filter(n => n >= 1 && n <= limit));
    if (scope === 'all') {
      const caught = [...registry.filter(e => e.caught).map(e => e.species), ...saves.flatMap(s => s.caught ?? []), ...home.map(m => m.species)];
      return { scope, save: null, limit, caught: within(caught), seen: within(saves.flatMap(s => s.seen ?? [])) };
    }
    const save = saveFor(saves, scope);
    return { scope, save, limit, caught: within(save?.caught ?? []), seen: within(save?.seen ?? []) };
  }, [scope, saves, registry, home]);
}

/** Every Pokémon owned right now, wherever it is: saves in game order, then HOME. */
export function useOwned(): OwnedMon[] {
  const saves = useAppStore(s => s.saves);
  const mons = useAppStore(s => s.mons);
  const home = useAppStore(s => s.home);
  return useMemo(() => {
    const order = new Map([...saves].sort(byNewestGame).map((s, i) => [s.id, i]));
    const place = { party: 0, box: 1, daycare: 2 };
    const inSaves = mons.filter(m => order.has(m.saveId)).sort((a, b) =>
      order.get(a.saveId)! - order.get(b.saveId)! || place[a.location] - place[b.location] ||
      a.containerIndex - b.containerIndex || a.slotIndex - b.slotIndex);
    return [...inSaves, ...home];
  }, [saves, mons, home]);
}

/** Owned Pokémon by species, Eggs left out. */
export function useOwnedBySpecies(): Map<number, OwnedMon[]> {
  const owned = useOwned();
  return useMemo(() => {
    const map = new Map<number, OwnedMon[]>();
    for (const mon of owned) {
      if (mon.isEgg) continue;
      const list = map.get(mon.species);
      if (list) list.push(mon);
      else map.set(mon.species, [mon]);
    }
    return map;
  }, [owned]);
}

export const byNewestGame = (a: SaveRecord, b: SaveRecord) =>
  GAMES.indexOf(b.game as Game) - GAMES.indexOf(a.game as Game) || b.totalPokemon - a.totalPokemon;

/** "HeartGold · Party" / "HOME". Within one game's own screens its name is left out. */
export function whereIs(mon: OwnedMon, inside?: string): string {
  if (isHomeMon(mon)) return 'HOME';
  const spot = mon.location === 'party' ? 'Party' : mon.location === 'daycare' ? 'Day Care' : `Box ${mon.containerIndex + 1}`;
  return mon.game && mon.game === inside ? spot : `${mon.game ?? 'Save'} · ${spot}`;
}
