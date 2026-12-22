/** Where you are in the dex, what's worth catching right now, and your games. */

import { useMemo, useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { SPECIES } from '../../core/constants/species';
import { gameLabel } from '../../core/constants/games';
import { gameGeneration } from '../../core/dex/encounters';
import { isEventSpecies } from '../../core/dex/how-to-get';
import { methodLabel, timeLabel } from '../../core/dex/spot-labels';
import type { Spot } from '../../core/dex/encounters';
import { partOfDay, PART_NAME, useEncounters } from '../../hooks/useEncounters';
import { byNewestGame, useDexProgress, type DexProgress } from '../../state/collection';
import { useAppStore } from '../../state/store';
import { AddSave } from '../games/AddSave';
import { Cartridge } from '../games/Cartridge';
import { NextIcon, PlusIcon } from '../kit/icons';
import { Progress, Sprite } from '../kit/kit';
import './home.css';

export function HomeScreen() {
  const { search } = useLocation();
  const saves = useAppStore(s => s.saves);
  const home = useAppStore(s => s.home);
  const scope = useAppStore(s => s.scope);
  const diff = useAppStore(s => s.lastDiff);
  const progress = useDexProgress(scope);
  const shelf = useMemo(() => [...saves].sort(byNewestGame), [saves]);
  // Dropbox sends people back to "/" after signing in.
  if (new URLSearchParams(search).has('code')) return <Navigate to={`/connections${search}`} replace />;
  if (saves.length === 0 && home.length === 0) return <Welcome />;

  const waiting = saves.filter(s => s.editedAt);
  const news = diff ? diff.newCatches.length + diff.tradedIn.length + diff.evolved.length + diff.leveledUp.length : 0;
  return (
    <div className="home">
      {waiting.map(s => (
        <Link key={s.id} to={`/games/${s.id}`} className="home__alert">
          <span><b>{gameLabel(s)} has changes to put back</b>Send the save to your emulator before you play.</span><NextIcon size={20} />
        </Link>
      ))}
      <DexMap progress={progress} />

      {news > 0 && (
        <Link to="/changes" className="home__alert home__alert--news">
          <span><b>Since your last save</b>{newsLine(diff!)}</span><NextIcon size={20} />
        </Link>
      )}

      <RightNow progress={progress} />

      <h2 className="section-title">Your games</h2>
      <div className="shelf">
        {shelf.map(s => (
          <Link key={s.id} to={`/games/${s.id}`}>
            <span className="shelf__slot"><Cartridge save={s} /></span>
            <b>{s.trainerName}</b>
            <small>{s.caught?.length ?? 0} caught</small>
          </Link>
        ))}
        <div>
          <span className="shelf__slot"><AddSave kind="soft" className="shelf__add"><PlusIcon size={26} /></AddSave></span>
          <b>Add a save</b>
          <small>or update one</small>
        </div>
      </div>

      <h2 className="section-title">More</h2>
      <nav className="card home__links">
        <Link to="/guide">Story guide<small>What to catch as you play</small></Link>
        <Link to="/items">Items and TMs<small>Where to get every one</small></Link>
        <Link to="/connections">Sync and storage<small>Dropbox, Drive, HOME file</small></Link>
      </nav>
    </div>
  );
}

function newsLine(diff: NonNullable<ReturnType<typeof useAppStore.getState>['lastDiff']>): string {
  const parts = [
    [diff.newCatches.length, 'caught'], [diff.tradedIn.length, 'traded in'], [diff.evolved.length, 'evolved'], [diff.leveledUp.length, 'leveled up'],
  ] as const;
  return parts.filter(([n]) => n).map(([n, what]) => `${n} ${what}`).join(' · ');
}

const REGIONS = [['Kanto', 1, 151], ['Johto', 152, 251], ['Hoenn', 252, 386], ['Sinnoh', 387, 493]] as const;
const COLUMNS = 27;
const STEP = 12;

/** Every Pokémon as one light, by region. Fills in as you catch them. */
function DexMap({ progress }: { progress: DexProgress }) {
  const { caught, seen, limit, scope } = progress;
  return (
    <section className="dexmap">
      <header>
        <p><b>{caught.size}</b> of {limit} caught</p>
        <span>{caught.size >= limit ? 'Complete!' : `${limit - caught.size} to go`}</span>
      </header>
      <Progress value={caught.size} max={limit} />
      <div className="dexmap__regions">
        {REGIONS.filter(([, first]) => first <= limit).map(([name, first, last]) => {
          const size = last - first + 1;
          let have = 0;
          let on = '', half = '', off = '';
          for (let i = 0; i < size; i++) {
            const n = first + i;
            const dot = `M${(i % COLUMNS) * STEP + 1.4} ${Math.floor(i / COLUMNS) * STEP + 1.4}h9.2v9.2h-9.2z`;
            if (caught.has(n)) { on += dot; have++; } else if (seen.has(n)) half += dot; else off += dot;
          }
          return (
            <Link key={name} to="/dex" state={{ jump: first }} aria-label={`${name}: ${have} of ${size} caught${scope === 'all' ? '' : ` in ${scope}`}`}>
              <span>{name}<small>{have}/{size}</small></span>
              <svg viewBox={`0 0 ${COLUMNS * STEP} ${Math.ceil(size / COLUMNS) * STEP}`} aria-hidden>
                <path d={off} fill="#21433d" /><path d={half} fill="#4e8a72" /><path d={on} fill="#a6f2c6" />
              </svg>
            </Link>
          );
        })}
      </div>
    </section>
  );
}

/** Missing Pokémon that are out at this time of day, best odds and hardest hours first. */
function RightNow({ progress }: { progress: DexProgress }) {
  const { scope, caught, save } = progress;
  const data = useEncounters(scope);
  const [now] = useState(() => new Date());
  const part = scope === 'all' ? 7 : partOfDay(scope, now);
  const targets = useMemo(() => {
    if (!data || scope === 'all' || !save) return [];
    const best = new Map<number, Spot>();
    for (const s of data.spots) {
      if (caught.has(s.species) || !(s.times & part) || s.rate < 5 || s.conditions.length || isEventSpecies(s.species, scope)) continue;
      const known = best.get(s.species);
      if (!known || s.rate > known.rate) best.set(s.species, s);
    }
    const timed = (s: Spot) => (s.times === 7 ? 0 : 1);
    return [...best.values()].sort((a, b) => timed(b) - timed(a) || b.rate - a.rate).slice(0, 14);
  }, [data, scope, save, caught, part]);
  if (scope === 'all' || targets.length === 0) return null;
  const clock = [2, 4].includes(gameGeneration(scope));
  return (
    <>
      <h2 className="section-title">Out right now<small>{clock ? `It’s ${PART_NAME[part as 1 | 2 | 4]} in ${scope}` : scope}</small></h2>
      <div className="now">
        {targets.map(s => (
          <Link key={s.species} to={`/dex/${s.species}`}>
            <Sprite species={s.species} game={scope} size={64} />
            <b>{SPECIES[s.species]}</b>
            <span>{s.place}</span>
            <small>{methodLabel(s.method)} {s.rate}%{s.times !== 7 && ` · ${timeLabel(s)}`}</small>
          </Link>
        ))}
      </div>
    </>
  );
}

function Welcome() {
  return (
    <div className="welcome">
      <div className="welcome__art">{[158, 155, 152].map(n => <Sprite key={n} species={n} game="HeartGold" size={96} />)}</div>
      <h1>Bring in your Pokémon</h1>
      <p>Pick a save file from your emulator. Your catches fill the dex, and every one becomes a card.</p>
      <AddSave className="btn--wide">Choose save files</AddSave>
      <p className="note">Any main game from Red to SoulSilver, .sav or .dsv. Your saves stay on this phone.</p>
      <Link className="btn btn--plain btn--wide" to="/connections">Sync with Dropbox instead</Link>
      <Link className="btn btn--plain btn--wide" to="/dex">Just look around the dex</Link>
    </div>
  );
}
