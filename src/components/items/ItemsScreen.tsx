/** Where to get every item, TM and HM in each game. */

import { useDeferredValue, useMemo, useState } from 'react';
import { GEN1_4_ITEM_LOCATIONS, ITEM_GAME_LABELS, type ItemGame, type ItemLocationEntry } from '../../core/constants/item-locations';
import { GAMES } from '../../core/dex/encounters';
import type { Game } from '../../core/constants/games';
import { useAppStore } from '../../state/store';
import { SearchIcon } from '../kit/icons';
import { Button, Empty, Sheet } from '../kit/kit';
import { useRows } from '../shell/scroll';
import { TitleBar } from '../shell/TitleBar';
import './items.css';

const CATEGORIES = [...new Set(GEN1_4_ITEM_LOCATIONS.map(i => i.category))].sort();
const key = (game: Game) => game.toLowerCase() as ItemGame;

export function ItemsScreen() {
  const scope = useAppStore(s => s.scope);
  const [game, setGame] = useState<Game>(scope === 'all' ? 'HeartGold' : scope);
  const [category, setCategory] = useState('');
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState<ItemLocationEntry | null>(null);
  const words = useDeferredValue(query.trim().toLowerCase());

  const list = useMemo(() => GEN1_4_ITEM_LOCATIONS.filter(item => {
    const sources = item.games[key(game)];
    if (!sources?.length || (category && item.category !== category)) return false;
    return !words || `${item.name} ${item.machineMoves?.[key(game)] ?? ''} ${sources.map(s => s.text).join(' ')}`.toLowerCase().includes(words);
  }).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })), [game, category, words]);
  const { ref, height, rows } = useRows(list.length, 62);

  return (
    <div className="items">
      <TitleBar title="Items and TMs">
        <select className="game-select" aria-label="Game" value={game} onChange={e => setGame(e.target.value as Game)}>
          {[...GAMES].reverse().map(g => <option key={g} value={g}>{g}</option>)}
        </select>
      </TitleBar>
      <div className="items__tools">
        <label className="search"><SearchIcon size={18} /><input type="search" placeholder="Item, move or place" value={query} onChange={e => setQuery(e.target.value)} /></label>
        <div className="chips">
          <button type="button" aria-pressed={!category} onClick={() => setCategory('')}>All</button>
          {CATEGORIES.map(c => <button key={c} type="button" aria-pressed={category === c} onClick={() => setCategory(c)}>{c}</button>)}
        </div>
      </div>
      {list.length === 0 && <Empty title="Nothing found"><Button onClick={() => { setQuery(''); setCategory(''); }}>Show all items</Button></Empty>}
      <div ref={ref} className="items__list" style={{ height }}>
        {rows.map(({ index, y }) => {
          const item = list[index];
          const sources = item.games[key(game)]!;
          const move = item.machineMoves?.[key(game)];
          return (
            <button key={item.slug} type="button" style={{ transform: `translateY(${y}px)` }} onClick={() => setOpen(item)}>
              <b>{item.name}{move && <small> {move}</small>}</b>
              <span>{sources[0].text}</span>
            </button>
          );
        })}
      </div>
      {open && (
        <Sheet title={open.name} onClose={() => setOpen(null)}>
          {GAMES.map(key).filter(g => open.games[g]?.length).sort((a, b) => Number(b === key(game)) - Number(a === key(game))).map(g => (
            <section key={g} className="item-game">
              <h3>{ITEM_GAME_LABELS[g]}{open.machineMoves?.[g] && <small>{open.machineMoves[g]}</small>}</h3>
              {open.games[g]!.map((s, i) => <p key={i}><small>{s.kind}</small>{s.text}</p>)}
            </section>
          ))}
        </Sheet>
      )}
    </div>
  );
}
