/** The full list: what you've caught, what you haven't, and where to get it. */

import { useDeferredValue, useEffect, useMemo } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { FOUND_IN } from '../../core/constants/species-info.generated';
import { SPECIES } from '../../core/constants/species';
import { typesOf } from '../../core/constants/type-colors';
import type { Game } from '../../core/constants/games';
import { GAMES, type GameEncounters } from '../../core/dex/encounters';
import { howToGet } from '../../core/dex/how-to-get';
import { howToSummary } from '../../core/dex/spot-labels';
import { isHomeMon, useDexProgress, useOwnedBySpecies, whereIs, type OwnedMon } from '../../state/collection';
import { useAppStore, type DexShow } from '../../state/store';
import { useEncounters } from '../../hooks/useEncounters';
import { Ball, GridIcon, ListIcon, SearchIcon } from '../kit/icons';
import { dexNo } from '../kit/dex-no';
import { Button, Empty, Segments, Sprite, TypePill } from '../kit/kit';
import { useRows } from '../shell/scroll';
import './dex.css';

const REGIONS = [['Kanto', 1], ['Johto', 152], ['Hoenn', 252], ['Sinnoh', 387]] as const;
const GRID = 4;
const ROW = 66;
const CELL = 98;

export function DexScreen() {
  const scope = useAppStore(s => s.scope);
  const query = useAppStore(s => s.dexQuery);
  const show = useAppStore(s => s.dexShow);
  const grid = useAppStore(s => s.dexGrid);
  const setDex = useAppStore(s => s.setDex);
  const progress = useDexProgress(scope);
  const { limit, caught, seen } = progress;
  const owned = useOwnedBySpecies();
  const data = useEncounters(scope);
  const words = useDeferredValue(query.trim().toLowerCase());

  const list = useMemo(() => {
    const out: number[] = [];
    for (let n = 1; n <= limit; n++) {
      if (show !== 'all' && caught.has(n) !== (show === 'caught')) continue;
      if (words && !SPECIES[n].toLowerCase().includes(words) && !dexNo(n).includes(words)
        && !typesOf(n).some(t => t.toLowerCase() === words) && !(data && placeMatches(data, n, words))) continue;
      out.push(n);
    }
    return out;
  }, [limit, show, caught, words, data]);

  const { ref, height, rows, scrollToRow } = useRows(grid ? Math.ceil(list.length / GRID) : list.length, grid ? CELL : ROW);
  const jump = (first: number) => {
    const index = list.findIndex(n => n >= first);
    if (index >= 0) scrollToRow(grid ? Math.floor(index / GRID) : index, 150);
  };

  // Home's map opens the dex at a region.
  const { state } = useLocation();
  const target = (state as { jump?: number } | null)?.jump;
  useEffect(() => {
    if (!target || !height) return;
    window.history.replaceState({ ...window.history.state, usr: null }, '');
    jump(target);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target, height > 0]);

  return (
    <div className="dex">
      <div className="dex__tools">
        <div className="dex__find">
          <label className="search">
            <SearchIcon size={18} />
            <input type="search" placeholder="Name, number, type or place" value={query} onChange={e => setDex({ dexQuery: e.target.value })} />
          </label>
          <button type="button" className="dex__view" aria-label={grid ? 'Show as list' : 'Show as grid'} onClick={() => setDex({ dexGrid: !grid })}>
            {grid ? <ListIcon size={21} /> : <GridIcon size={21} />}
          </button>
        </div>
        <Segments<DexShow>
          label="Show"
          value={show}
          onChange={dexShow => setDex({ dexShow })}
          options={[
            { id: 'all', label: 'All' },
            { id: 'missing', label: `Missing ${limit - caught.size}` },
            { id: 'caught', label: `Caught ${caught.size}` },
          ]}
        />
        <div className="dex__regions">
          {REGIONS.filter(([, first]) => first <= limit).map(([name, first]) => (
            <button key={name} type="button" onClick={() => jump(first)}>{name}</button>
          ))}
        </div>
      </div>

      {list.length === 0 && (
        <Empty title={show === 'missing' && !words ? 'You caught them all!' : 'Nothing found'}>
          {words && <Button onClick={() => setDex({ dexQuery: '', dexShow: 'all' })}>Clear search</Button>}
        </Empty>
      )}
      <div ref={ref} className="dex__list" style={{ height }}>
        {rows.map(({ index, y }) => {
          const style = { transform: `translateY(${y}px)`, height: grid ? CELL : ROW };
          if (!grid) {
            const n = list[index];
            return (
              <Link key={n} to={`/dex/${n}`} className="dex__row" data-caught={caught.has(n)} style={style}>
                <Ball caught={caught.has(n)} size={17} />
                <Sprite species={n} game={scope === 'all' ? null : scope} shadow={!caught.has(n) && !seen.has(n)} size={54} />
                <span className="dex__text">
                  <b><small>{dexNo(n)}</small> {SPECIES[n]}</b>
                  <span>{caught.has(n) ? ownedLine(owned.get(n), scope) : missingLine(n, data, owned.get(n), scope === 'all')}</span>
                </span>
                <span className="dex__types">{typesOf(n).map(t => <TypePill key={t} type={t} />)}</span>
              </Link>
            );
          }
          return (
            <div key={index} className="dex__cells" style={style}>
              {list.slice(index * GRID, index * GRID + GRID).map(n => (
                <Link key={n} to={`/dex/${n}`} className="dex__cell" data-caught={caught.has(n)}>
                  <Sprite species={n} game={scope === 'all' ? null : scope} shadow={!caught.has(n) && !seen.has(n)} size={60} />
                  <small>{dexNo(n)}</small>
                  {caught.has(n) && <Ball size={13} />}
                </Link>
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function placeMatches(data: GameEncounters, species: number, words: string): boolean {
  return data.bySpecies.get(species)?.some(s => s.place.toLowerCase().includes(words)) ?? false;
}

function ownedLine(mons: OwnedMon[] | undefined, scope: string): string {
  if (!mons?.length) return 'Caught';
  const here = [...mons].sort((a, b) => Number(b.game === scope) - Number(a.game === scope));
  return `${whereIs(here[0], scope)}${mons.length > 1 ? ` +${mons.length - 1}` : ''}`;
}

function missingLine(species: number, data: GameEncounters | null, mons: OwnedMon[] | undefined, anywhere: boolean) {
  if (mons?.length) return <em>You have one in {isHomeMon(mons[0]) ? 'HOME' : mons[0].game}</em>;
  if (anywhere) {
    const games = foundIn(species);
    return games.length ? `Found in ${games.slice(0, 2).join(', ')}${games.length > 2 ? ` +${games.length - 2}` : ''}` : 'Evolve, breed or event';
  }
  return data ? howToSummary(howToGet(species, data)) : '';
}

const foundIn = (species: number): Game[] => GAMES.filter((_, i) => (FOUND_IN[species] >> i) & 1).reverse();
