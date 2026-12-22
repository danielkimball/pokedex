/** The binder: every Pokémon you own, as its card. */

import { useCallback, useMemo, useState, type MouseEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { gameLabel } from '../../core/constants/games';
import { SPECIES } from '../../core/constants/species';
import { displayName, ivPercent } from '../../core/dex/mon-facts';
import { isHomeMon, useOwned } from '../../state/collection';
import { useAppStore } from '../../state/store';
import { SearchIcon } from '../kit/icons';
import { Button, Empty } from '../kit/kit';
import { useRows, useScreenElement } from '../shell/scroll';
import { BinderCard } from './BinderCard';
import { cardState } from './card-state';

const SORTS = { place: 'By box', number: 'By number', level: 'By level', ivs: 'By IVs' } as const;
type Sort = keyof typeof SORTS;

/** Kept while the app is open, so closing a card finds the binder as it was. */
const view = { from: 'all', sort: 'place' as Sort, shiny: false, query: '' };

export function CardsScreen() {
  const navigate = useNavigate();
  const screen = useScreenElement();
  const owned = useOwned();
  const saves = useAppStore(s => s.saves);
  const [, redraw] = useState(0);
  const change = (next: Partial<typeof view>) => { Object.assign(view, next); redraw(n => n + 1); };
  const { from, sort, shiny, query } = view;

  const mons = useMemo(() => {
    const words = query.trim().toLowerCase();
    const list = owned.filter(m =>
      (from === 'all' || (from === 'home' ? isHomeMon(m) : !isHomeMon(m) && m.saveId === from)) &&
      (!shiny || m.isShiny) &&
      (!words || displayName(m).toLowerCase().includes(words) || (!m.isEgg && SPECIES[m.species].toLowerCase().includes(words))));
    if (sort === 'number') list.sort((a, b) => a.species - b.species || b.level - a.level);
    if (sort === 'level') list.sort((a, b) => b.level - a.level || a.species - b.species);
    if (sort === 'ivs') list.sort((a, b) => ivPercent(b) - ivPercent(a) || a.species - b.species);
    return list;
  }, [owned, from, sort, shiny, query]);

  const shinies = useMemo(() => owned.filter(m => m.isShiny).length, [owned]);
  const width = screen?.clientWidth ?? 360;
  const card = (width - 2 * 12 - 2 * 10) / 3;
  const rowHeight = Math.round(card * 1.375 + 46);
  const { ref, height, rows } = useRows(Math.ceil(mons.length / 3), rowHeight, 2);

  const open = useCallback((e: MouseEvent, id: string) => {
    navigate(`/cards/${id}`, { state: cardState(e, mons) });
  }, [navigate, mons]);

  if (owned.length === 0) {
    return (
      <Empty title="Your binder is empty">
        <p>Add a save and every Pokémon in it becomes a card.</p>
        <Button kind="solid" onClick={() => navigate('/')}>Add a save</Button>
      </Empty>
    );
  }
  const homes = owned.some(isHomeMon);
  return (
    <div className="binder">
      <div className="binder__tools">
        <label className="search">
          <SearchIcon size={18} />
          <input type="search" placeholder={`Search ${owned.length} cards`} value={query} onChange={e => change({ query: e.target.value })} />
        </label>
        <div className="chips">
          <select aria-label="From" value={from} onChange={e => change({ from: e.target.value })}>
            <option value="all">All games</option>
            {saves.map(s => <option key={s.id} value={s.id}>{gameLabel(s)} · {s.trainerName}</option>)}
            {homes && <option value="home">HOME</option>}
          </select>
          <select aria-label="Sort by" value={sort} onChange={e => change({ sort: e.target.value as Sort })}>
            {Object.entries(SORTS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
          {shinies > 0 && <button type="button" aria-pressed={shiny} onClick={() => change({ shiny: !shiny })}>★ {shinies}</button>}
        </div>
      </div>
      {mons.length === 0 && <Empty title="No cards match"><Button onClick={() => change({ query: '', shiny: false, from: 'all' })}>Show all cards</Button></Empty>}
      <div ref={ref} className="binder__pages" style={{ height }}>
        {rows.map(({ index, y }) => (
          <div key={index} className="binder__row" style={{ transform: `translateY(${y}px)`, height: rowHeight }}>
            {mons.slice(index * 3, index * 3 + 3).map(m => <BinderCard key={m.id} mon={m} onOpen={open} />)}
          </div>
        ))}
      </div>
    </div>
  );
}
