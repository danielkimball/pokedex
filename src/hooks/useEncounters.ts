import { useEffect, useState } from 'react';
import type { Game } from '../core/constants/games';
import { gameGeneration, loadEncounters, type GameEncounters } from '../core/dex/encounters';

/** Where everything lives in a game. Null while it loads, and for "all games". */
export function useEncounters(game: Game | 'all'): GameEncounters | null {
  const [data, setData] = useState<GameEncounters | null>(null);
  useEffect(() => {
    if (game === 'all') return;
    let live = true;
    loadEncounters(game).then(d => { if (live) setData(d); }, () => undefined);
    return () => { live = false; };
  }, [game]);
  return data?.game === game ? data : null;
}

/** The part of the day by this phone's clock, as the games divide it: 1 morning, 2 day, 4 night. */
export function partOfDay(game: Game, date = new Date()): 1 | 2 | 4 {
  const hour = date.getHours();
  if (hour >= 4 && hour < 10) return 1;
  return hour >= 10 && hour < (gameGeneration(game) === 2 ? 18 : 20) ? 2 : 4;
}
export const PART_NAME = { 1: 'morning', 2: 'day', 4: 'night' } as const;
