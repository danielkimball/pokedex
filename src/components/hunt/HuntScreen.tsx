/** What's left to get in one game, and the shortest way to get it. */

import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { SPECIES } from '../../core/constants/species';
import type { Game } from '../../core/constants/games';
import { dexLimit, gameGeneration, type GameEncounters, type Spot } from '../../core/dex/encounters';
import { howToGet, isEventSpecies, type HowToGet } from '../../core/dex/how-to-get';
import { conditionLabels, howToSummary, methodLabel, timeLabel } from '../../core/dex/spot-labels';
import { partOfDay, useEncounters } from '../../hooks/useEncounters';
import { saveFor, useDexProgress, useOwnedBySpecies, whereIs, type OwnedMon } from '../../state/collection';
import { useAppStore } from '../../state/store';
import { dexNo } from '../kit/dex-no';
import { Button, Empty, Segments, Sprite } from '../kit/kit';
import { gameHasGuide } from '../guide/guides';
import { GamePicker } from '../shell/GamePicker';
import './hunt.css';

type Tab = 'wild' | 'raise' | 'bring';
type Hours = 'any' | 1 | 2 | 4;
/** Kept while the app is open, so coming back from a dex entry finds the list as it was. */
const view: { tab: Tab; every: boolean; hours: Hours } = { tab: 'wild', every: false, hours: 'any' };

export function HuntScreen() {
  const scope = useAppStore(s => s.scope);
  const [picking, setPicking] = useState(false);
  if (scope !== 'all') return <Hunt key={scope} game={scope} />;
  return (
    <Empty title="Which game are you hunting in?">
      <Button kind="solid" onClick={() => setPicking(true)}>Pick a game</Button>
      {picking && <GamePicker onClose={() => setPicking(false)} />}
    </Empty>
  );
}

function Hunt({ game }: { game: Game }) {
  const { caught, limit } = useDexProgress(game);
  const data = useEncounters(game);
  const owned = useOwnedBySpecies();
  const [, redraw] = useState(0);
  const change = (next: Partial<typeof view>) => { Object.assign(view, next); redraw(n => n + 1); };
  const { tab, every, hours } = view;

  const missing = useMemo(() => {
    if (!data) return null;
    const groups = { wild: [] as number[], raise: [] as [number, HowToGet][], bring: [] as [number, HowToGet][] };
    for (let n = 1; n <= dexLimit(game); n++) {
      if (caught.has(n)) continue;
      const how = howToGet(n, data);
      if (how.kind === 'evolve' || how.kind === 'breed') groups.raise.push([n, how]);
      else if (how.kind === 'catch' && !isEventSpecies(n, game)) groups.wild.push(n);
      else groups.bring.push([n, how.kind === 'catch' ? { kind: 'event' } : how]);
    }
    return groups;
  }, [data, caught, game]);

  if (!data || !missing) return null;
  if (caught.size >= limit) return <Empty title="Nothing left to hunt"><p>You caught all {limit} in {game}.</p></Empty>;
  return (
    <div className="hunt">
      <div className="hunt__tools">
        <Segments<Tab>
          label="How to get them"
          value={tab}
          onChange={t => change({ tab: t })}
          options={[
            { id: 'wild', label: `Catch ${missing.wild.length}` },
            { id: 'raise', label: `Evolve ${missing.raise.length}` },
            { id: 'bring', label: `Bring in ${missing.bring.length}` },
          ]}
        />
        {tab === 'wild' && (
          <div className="chips">
            <button type="button" aria-pressed={!every} onClick={() => change({ every: false })}>Fewest stops</button>
            <button type="button" aria-pressed={every} onClick={() => change({ every: true })}>Every place</button>
            {[2, 4].includes(gameGeneration(game)) && (
              <select aria-label="Time of day" value={hours} onChange={e => change({ hours: e.target.value === 'any' ? 'any' : Number(e.target.value) as Hours })}>
                <option value="any">Any time</option>
                {([[1, 'Morning'], [2, 'Day'], [4, 'Night']] as const).map(([id, label]) => <option key={id} value={id}>{label}{partOfDay(game) === id ? ' (now)' : ''}</option>)}
              </select>
            )}
          </div>
        )}
      </div>
      {gameHasGuide(game) && tab === 'wild' && <Link className="hunt__guide" to="/guide">Playing through {game}? Follow the story guide</Link>}
      {tab === 'wild' && <Wild data={data} missing={missing.wild} every={every} hours={hours} />}
      {tab === 'raise' && <Raise game={game} list={missing.raise} owned={owned} />}
      {tab === 'bring' && <Bring game={game} list={missing.bring} owned={owned} />}
    </div>
  );
}

interface Stop { place: string; region: number; spots: Map<number, Spot>; fresh: number }

/** Places by how many missing Pokémon they have. */
function placesFor(data: GameEncounters, missing: number[], hours: Hours): Stop[] {
  const wanted = new Set(missing);
  // Swarms, radar chains and Safari blocks only count for Pokémon that have no plain spot.
  const plain = new Set(data.spots.filter(s => !s.conditions.length && (hours === 'any' || s.times & hours)).map(s => s.species));
  const places = new Map<string, Stop>();
  for (const s of data.spots) {
    if (!wanted.has(s.species) || (hours !== 'any' && !(s.times & hours)) || (s.conditions.length && plain.has(s.species))) continue;
    const key = `${s.region}|${s.place}`;
    let stop = places.get(key);
    if (!stop) places.set(key, (stop = { place: s.place, region: s.region, spots: new Map(), fresh: 0 }));
    const known = stop.spots.get(s.species);
    if (!known || easier(s, known)) stop.spots.set(s.species, s);
  }
  return [...places.values()].sort((a, b) => b.spots.size - a.spots.size || a.place.localeCompare(b.place));
}

const easier = (a: Spot, b: Spot) => (a.conditions.length - b.conditions.length || b.rate - a.rate) < 0;

/** Repeatedly go where the most still-missing Pokémon are. */
function fewestStops(places: Stop[]): Stop[] {
  const left = new Set(places.flatMap(p => [...p.spots.keys()]));
  const route: Stop[] = [];
  const pool = [...places];
  while (left.size) {
    let best = -1, count = 0;
    pool.forEach((p, i) => {
      let n = 0;
      for (const s of p.spots.keys()) if (left.has(s)) n++;
      if (n > count) { best = i; count = n; }
    });
    const [stop] = pool.splice(best, 1);
    const spots = new Map([...stop.spots].filter(([s]) => left.has(s)));
    for (const s of spots.keys()) left.delete(s);
    route.push({ ...stop, spots, fresh: count });
  }
  return route;
}

/** Longer stops than this start folded. */
const FOLD = 8;
const REGION = ['', 'Kanto', 'Johto', 'Hoenn', 'Sinnoh'];

function Wild({ data, missing, every, hours }: { data: GameEncounters; missing: number[]; every: boolean; hours: Hours }) {
  const places = useMemo(() => placesFor(data, missing, hours), [data, missing, hours]);
  const stops = useMemo(() => (every ? places : fewestStops(places)), [every, places]);
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const total = useMemo(() => new Set(places.flatMap(p => [...p.spots.keys()])).size, [places]);
  if (!stops.length) return <Empty title={missing.length ? 'Nothing new at this hour' : 'No wild ones left'}><p>{missing.length ? 'Try another time of day.' : 'The rest evolve or come from other games.'}</p></Empty>;
  return (
    <>
      <p className="note hunt__sum">{every ? `${places.length} places have something you’re missing.` : `${stops.length} stops get you all ${total}.`}</p>
      {stops.map((stop, i) => (
        <section key={stop.region + stop.place} className="card stop">
          <h2>{!every && <i>{i + 1}</i>}<span>{stop.place}<small>{REGION[stop.region]}</small></span><b>{stop.spots.size}</b></h2>
          <div className="stop__mons">
            {[...stop.spots.values()].sort((a, b) => a.conditions.length - b.conditions.length || b.rate - a.rate).slice(0, open.has(stop.place) ? undefined : FOLD).map(s => (
              <Link key={s.species} to={`/dex/${s.species}`}>
                <Sprite species={s.species} game={data.game} size={46} />
                <span><b>{SPECIES[s.species]}</b><small>{[`${methodLabel(s.method)}${s.rate ? ` ${s.rate}%` : ''}`, hours === 'any' && timeLabel(s), s.part, ...conditionLabels(s)].filter(Boolean).join(' · ')}</small></span>
              </Link>
            ))}
          </div>
          {stop.spots.size > FOLD && !open.has(stop.place) && (
            <button type="button" className="stop__more" onClick={() => setOpen(new Set(open).add(stop.place))}>Show all {stop.spots.size}</button>
          )}
        </section>
      ))}
    </>
  );
}

/** Pokémon you could evolve or breed, the ones you can do today first. */
function Raise({ game, list, owned }: { game: Game; list: [number, HowToGet][]; owned: Map<number, OwnedMon[]> }) {
  const rows = list.map(([n, how]) => {
    const from = 'from' in how ? how.from : 0;
    const parents = (owned.get(from) ?? []).filter(m => m.game === game).sort((a, b) => b.level - a.level);
    const level = how.kind === 'evolve' ? Number(/^Level (\d+)/.exec(how.method)?.[1] ?? 0) : 0;
    const best = parents[0];
    const rank = !best ? 2 : level && best.level < level - 5 ? 1 : 0;
    return { n, how, best, rank, short: best && level > best.level ? level - best.level : 0 };
  }).sort((a, b) => a.rank - b.rank || a.short - b.short || a.n - b.n);
  if (!rows.length) return <Empty title="Nothing left to evolve" />;
  const group = (title: string, part: typeof rows) => part.length > 0 && (
    <>
      <h2 className="section-title">{title}<small>{part.length}</small></h2>
      <ul className="card rows">
        {part.map(({ n, how, best, short }) => (
          <li key={n}><Link to={`/dex/${n}`}>
            <Sprite species={n} game={game} size={50} />
            <span><b><small>{dexNo(n)}</small> {SPECIES[n]}</b><small>{howToSummary(how)}</small>
              {best && <em>{whereIs(best, game)} · Lv {best.level}{short > 0 && `, ${short} to go`}</em>}</span>
          </Link></li>
        ))}
      </ul>
    </>
  );
  const trade = (r: typeof rows[number]) => r.how.kind === 'evolve' && r.how.method.startsWith('Trade');
  return (
    <>
      {group('You have what it takes', rows.filter(r => r.best && !trade(r)))}
      {group('Evolve by trading', rows.filter(r => r.best && trade(r)))}
      {group('Get the first stage first', rows.filter(r => !r.best))}
    </>
  );
}

/** Not in this game at all. Yours in other games come first. */
function Bring({ game, list, owned }: { game: Game; list: [number, HowToGet][]; owned: Map<number, OwnedMon[]> }) {
  const saves = useAppStore(s => s.saves);
  const mine = list.filter(([n]) => owned.has(n));
  const rest = list.filter(([n, how]) => !owned.has(n) && how.kind === 'transfer');
  const events = list.filter(([n, how]) => !owned.has(n) && how.kind !== 'transfer');
  const group = (title: string, part: typeof list, line: (n: number, how: HowToGet) => string) => part.length > 0 && (
    <>
      <h2 className="section-title">{title}<small>{part.length}</small></h2>
      <ul className="card rows">
        {part.map(([n, how]) => (
          <li key={n}><Link to={`/dex/${n}`}>
            <Sprite species={n} game={game} size={50} />
            <span><b><small>{dexNo(n)}</small> {SPECIES[n]}</b><small>{line(n, how)}</small></span>
          </Link></li>
        ))}
      </ul>
    </>
  );
  const yoursFirst = (how: HowToGet): HowToGet => how.kind !== 'transfer' ? how
    : { ...how, games: [...how.games].sort((a, b) => Number(!!saveFor(saves, b)) - Number(!!saveFor(saves, a))) };
  if (!list.length) return <Empty title={`${game} has them all`} />;
  return (
    <>
      {group('You own these elsewhere', mine, n => whereIs(owned.get(n)![0]))}
      {group('Catch in another game', rest, (_, how) => howToSummary(yoursFirst(how)).replace('Bring over from ', ''))}
      {group('Events only', events, () => 'Was given out at events')}
    </>
  );
}
