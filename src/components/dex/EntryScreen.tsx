/** One species: where to find it, what it's like, and the ones you own. */

import { useCallback, useEffect, useMemo, useState, type CSSProperties, type MouseEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ABILITIES } from '../../core/constants/abilities';
import { EVOLUTIONS } from '../../core/constants/evolutions';
import { FOUND_IN } from '../../core/constants/species-info.generated';
import { SPECIES } from '../../core/constants/species';
import { matchups, TYPE_COLOR, typesOf } from '../../core/constants/type-colors';
import type { Game } from '../../core/constants/games';
import { dexLimit, gameGeneration, GAMES, type Spot } from '../../core/dex/encounters';
import { howToGet } from '../../core/dex/how-to-get';
import { moveFacts, STAT_KEYS, STAT_LABEL } from '../../core/dex/mon-facts';
import { genderRate, speciesAbilities, speciesFacts } from '../../core/dex/species-facts';
import { conditionLabels, howToSummary, levelLabel, methodLabel, placeLabel, timeLabel } from '../../core/dex/spot-labels';
import { useEncounters } from '../../hooks/useEncounters';
import { limitOf, saveFor, useDexProgress, useOwnedBySpecies, type OwnedMon } from '../../state/collection';
import { useAppStore } from '../../state/store';
import { canPlayCries, playCry } from '../../utils/voice';
import { BinderCard } from '../cards/BinderCard';
import { cardState } from '../cards/card-state';
import { BackIcon, Ball, NextIcon, SoundIcon } from '../kit/icons';
import { dexNo } from '../kit/dex-no';
import { Button, Empty, Segments, Sprite, TypePill } from '../kit/kit';
import { useLensLine } from '../shell/lens';
import './dex.css';

const ART = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork';

export function EntryScreen() {
  const species = Number(useParams().number);
  return SPECIES[species] && species >= 1 && species <= 493
    ? <Entry key={species} species={species} />
    : <Empty title="No such Pokémon"><Link className="btn btn--soft" to="/dex">Open the dex</Link></Empty>;
}

const NONE: OwnedMon[] = [];

function Entry({ species }: { species: number }) {
  const navigate = useNavigate();
  const scope = useAppStore(s => s.scope);
  const { caught, seen } = useDexProgress(scope);
  const mine = useOwnedBySpecies().get(species) ?? NONE;
  const facts = speciesFacts(species)!;
  const types = typesOf(species);
  const name = SPECIES[species];
  const limit = Math.max(limitOf(scope), species);

  const line = useCallback(() => {
    const evolution = EVOLUTIONS[species];
    const best = STAT_KEYS.reduce((a, b) => (facts.stats[b] > facts.stats[a] ? b : a));
    const bestName = { hp: 'stamina', atk: 'attack', def: 'defense', spa: 'special attack', spd: 'special defense', spe: 'speed' }[best];
    const next = evolution?.evolvesTo?.map(e => SPECIES[e.species]) ?? [];
    return [
      `${name}. The ${facts.genus} Pokémon.`,
      `${/^[AEIOU]/.test(types[0]) ? 'An' : 'A'} ${types.join(' and ')} type, known for its ${bestName}.`,
      `It stands ${facts.height} meters tall and weighs ${facts.weight} kilograms.`,
      next.length === 1 ? `It evolves into ${next[0]}.` : next.length > 1 ? `It can evolve in ${next.length} different ways.` : '',
      mine.length ? `You have ${mine.length === 1 ? 'one' : mine.length}.` : caught.has(species) ? 'You have caught this Pokémon.' : 'You have not caught this Pokémon yet.',
    ].join(' ');
  }, [species, name, facts, types, mine.length, caught]);
  useLensLine(line);

  const openCard = useCallback((e: MouseEvent, id: string) => {
    navigate(`/cards/${id}`, { state: cardState(e, mine) });
  }, [navigate, mine]);

  // The neighbours' pictures are ready before you turn the page.
  useEffect(() => {
    for (const n of [species + 1, species - 1]) if (n >= 1 && n <= limit) new Image().src = `${ART}/${n}.png`;
  }, [species, limit]);

  const color = TYPE_COLOR[types[0]];
  const second = TYPE_COLOR[types[1]] ?? color;
  const isCaught = caught.has(species);
  const turn = (n: number) => navigate(`/dex/${n}`, { replace: true });

  return (
    <article className="entry" style={{ '--a': `color-mix(in srgb, ${color}, #000 6%)`, '--b': `color-mix(in srgb, ${second}, #000 24%)` } as CSSProperties}>
      <header className="entry__hero">
        <div className="entry__bar">
          <button type="button" className="icon-btn" aria-label="Back" onClick={() => (window.history.state?.idx ? navigate(-1) : navigate('/dex'))}><BackIcon size={24} /></button>
          <span />
          {canPlayCries && <button type="button" className="icon-btn" aria-label={`Hear ${name}`} onClick={() => playCry(species)}><SoundIcon size={24} /></button>}
          <button type="button" className="icon-btn entry__prev" aria-label="Previous Pokémon" disabled={species <= 1} onClick={() => turn(species - 1)}><BackIcon size={22} /></button>
          <button type="button" className="icon-btn" aria-label="Next Pokémon" disabled={species >= limit} onClick={() => turn(species + 1)}><NextIcon size={22} /></button>
        </div>
        <img
          className="entry__art"
          src={`${ART}/${species}.png`}
          alt=""
          onError={e => { e.currentTarget.onerror = null; e.currentTarget.src = ART.replace('/other/official-artwork', '') + `/${species}.png`; e.currentTarget.classList.add('is-sprite'); }}
        />
        <div className="entry__name">
          <div><p>#{dexNo(species)} · {facts.genus} Pokémon</p><h1>{name}</h1></div>
          <div>{types.map(t => <TypePill key={t} type={t} />)}</div>
        </div>
      </header>

      <div className="entry__status">
        <Ball caught={isCaught} size={30} />
        <span>
          <b>{isCaught ? 'Caught' : seen.has(species) ? 'Seen, not caught' : 'Not caught yet'}</b>
          <small>{scope === 'all' ? 'in any of your games' : `in ${scope}`}</small>
        </span>
      </div>

      <div className="entry__body">
        {mine.length > 0 && (
          <>
            <h2 className="section-title">Yours<small>{mine.length}</small></h2>
            <div className="mine">{mine.slice(0, 40).map(m => <BinderCard key={m.id} mon={m} onOpen={openCard} />)}</div>
          </>
        )}
        <WhereToFind species={species} />
        <Family species={species} caught={caught} scope={scope} />

        <h2 className="section-title">Base stats<small>Total {STAT_KEYS.reduce((n, k) => n + facts.stats[k], 0)}</small></h2>
        <dl className="card bars">
          {STAT_KEYS.map(k => (
            <div key={k}>
              <dt>{STAT_LABEL[k]}</dt><dd>{facts.stats[k]}</dd>
              <i style={{ width: `${Math.min(100, (facts.stats[k] / 180) * 100)}%`, background: `hsl(${Math.min(150, facts.stats[k])} 62% 44%)` }} />
            </div>
          ))}
        </dl>
        <Matchups species={species} />

        <h2 className="section-title">About</h2>
        <dl className="card facts">
          <div><dt>Height</dt><dd>{facts.height} m</dd></div>
          <div><dt>Weight</dt><dd>{facts.weight} kg</dd></div>
          <div><dt>Gender</dt><dd>{genderText(species)}</dd></div>
          <div><dt>Catch rate</dt><dd>{facts.catchRate} <span className="note">of 255</span></dd></div>
          <div className="is-wide"><dt>Abilities</dt><dd>{speciesAbilities(species).filter(Boolean).map(a => ABILITIES[a]).join(' or ')}</dd></div>
        </dl>
        <Moves species={species} />

        <nav className="turnpage" aria-label="Neighbouring Pokémon">
          {species > 1 && <Link to={`/dex/${species - 1}`} replace><Sprite species={species - 1} size={44} /><span><small>#{dexNo(species - 1)}</small>{SPECIES[species - 1]}</span></Link>}
          {species < limit && <Link to={`/dex/${species + 1}`} replace><span><small>#{dexNo(species + 1)}</small>{SPECIES[species + 1]}</span><Sprite species={species + 1} size={44} /></Link>}
        </nav>
      </div>
    </article>
  );
}

function genderText(species: number): string {
  const rate = genderRate(species);
  if (rate < 0) return 'None';
  if (rate === 0) return 'Always ♂';
  if (rate === 8) return 'Always ♀';
  return `${100 - rate * 12.5}% ♂  ${rate * 12.5}% ♀`;
}

const FIRST_SPOTS = 6;

function WhereToFind({ species }: { species: number }) {
  const scope = useAppStore(s => s.scope);
  const saves = useAppStore(s => s.saves);
  const games = GAMES.filter(g => species <= dexLimit(g));
  const fallback = games.filter(g => saveFor(saves, g)).at(-1) ?? 'HeartGold';
  const [game, setGame] = useState<Game>(scope !== 'all' && games.includes(scope) ? scope : fallback);
  const [all, setAll] = useState(false);
  const data = useEncounters(game);
  const how = data && howToGet(species, data);
  const spots = useMemo(() => (how?.kind === 'catch' ? merge(how.spots) : []), [how]);
  const shown = all ? spots : spots.slice(0, FIRST_SPOTS);
  const found = (g: Game) => ((FOUND_IN[species] >> GAMES.indexOf(g)) & 1) === 1;
  const newest = [...games].reverse();
  const group = (label: string, list: Game[]) => list.length > 0 && (
    <optgroup label={label}>{list.map(g => <option key={g} value={g}>{g}</option>)}</optgroup>
  );

  return (
    <>
      <h2 className="section-title">
        Where to find
        <select className="game-select" aria-label="Game" value={game} onChange={e => { setGame(e.target.value as Game); setAll(false); }}>
          {group('Found in', newest.filter(found))}
          {group('Not found in', newest.filter(g => !found(g)))}
        </select>
      </h2>
      <div className="card">
        {!how && <p className="how">&nbsp;</p>}
        {how && how.kind !== 'catch' && (
          <p className="how">
            {'from' in how && <Link to={`/dex/${how.from}`} aria-label={SPECIES[how.from]}><Sprite species={how.from} game={game} size={52} /></Link>}
            <span>{howToSummary(how)}{how.kind === 'transfer' && how.games.length > 2 && <><br /><span className="note">{how.games.join(', ')}</span></>}</span>
          </p>
        )}
        {spots.length > 0 && (
          <ul className="spots">
            {shown.map((s, i) => (
              <li key={i}>
                <span>
                  <b>{placeLabel(s)}</b>
                  <small>{[methodLabel(s.method), timeLabel(s), ...conditionLabels(s)].filter(Boolean).join(' · ')}</small>
                </span>
                <strong>{s.rate > 0 ? `${s.rate}%` : '1×'}<small>{levelLabel(s)}</small></strong>
              </li>
            ))}
          </ul>
        )}
        {spots.length > FIRST_SPOTS && <button type="button" className="spots__more" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${spots.length} spots`}</button>}
      </div>
    </>
  );
}

/** The same place, method and time at several levels is one spot to a player. */
function merge(spots: Spot[]): Spot[] {
  const seen = new Map<string, Spot>();
  for (const s of spots) {
    const key = [s.areaId, s.method, s.times, ...s.conditions].join('|');
    const known = seen.get(key);
    if (!known) seen.set(key, s);
    else seen.set(key, { ...known, min: Math.min(known.min, s.min), max: Math.max(known.max, s.max), rate: Math.max(known.rate, s.rate) });
  }
  return [...seen.values()];
}

function Family({ species, caught, scope }: { species: number; caught: Set<number>; scope: string }) {
  const chain = (EVOLUTIONS[species]?.chain ?? []).filter(n => n <= 493);
  if (chain.length < 2) return null;
  return (
    <>
      <h2 className="section-title">Evolutions</h2>
      <div className="card family">
        {chain.map(n => (
          <Link key={n} to={`/dex/${n}`} replace={n === species} aria-current={n === species ? 'page' : undefined}>
            <Sprite species={n} game={scope === 'all' ? null : scope} size={50} />
            <span>{SPECIES[n]}<small>{EVOLUTIONS[n]?.method ?? 'First stage'}</small></span>
            <Ball caught={caught.has(n)} size={18} />
          </Link>
        ))}
      </div>
    </>
  );
}

function Matchups({ species }: { species: number }) {
  const all = matchups(species);
  const group = (test: (f: number) => boolean) => all.filter(m => test(m.factor));
  const rows: [string, { type: string; factor: number }[]][] = [
    ['Weak to', group(f => f > 1)], ['Resists', group(f => f < 1 && f > 0)], ['Immune to', group(f => f === 0)],
  ];
  return (
    <>
      <h2 className="section-title">When it’s attacked</h2>
      <dl className="card matchups">
        {rows.map(([label, list]) => list.length > 0 && (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{list.map(m => (
              <span key={m.type} className="type-pill" style={{ background: TYPE_COLOR[m.type] }}>
                {m.type}{m.factor === 4 && <sup>4×</sup>}{m.factor === 0.25 && <sup>¼</sup>}
              </span>
            ))}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}

type Learnset = import('../../core/constants/learnsets-gen4').Gen4Learnset;
type MoveTab = 'levelup' | 'machine' | 'egg' | 'tutor';

/** The learnsets on file are HeartGold and SoulSilver's, so other games don't show any. */
function Moves({ species }: { species: number }) {
  const scope = useAppStore(s => s.scope);
  const [open, setOpen] = useState(false);
  const [set, setSet] = useState<Learnset | null>(null);
  const [tab, setTab] = useState<MoveTab>('levelup');
  useEffect(() => {
    if (!open) return;
    let live = true;
    import('../../core/constants/learnsets-gen4').then(m => { if (live) setSet(m.LEARNSETS_HGSS[species] ?? null); }, () => undefined);
    return () => { live = false; };
  }, [open, species]);
  if (scope !== 'all' && gameGeneration(scope) !== 4) return null;

  const rows: [string, number][] = !set ? []
    : tab === 'levelup' ? set.levelup.map(([lv, id]) => [String(lv), id])
    : tab === 'machine' ? set.machine.map(([n, id]) => [n <= 92 ? `T${n}` : `H${n - 92}`, id])
    : set[tab].map(id => ['', id]);
  const tabs = ([['levelup', 'Level'], ['machine', 'TM/HM'], ['egg', 'Egg'], ['tutor', 'Tutor']] as const).filter(([id]) => set?.[id].length);
  return (
    <>
      <h2 className="section-title">Moves<small>HeartGold &amp; SoulSilver</small></h2>
      {!open ? <Button className="btn--wide" onClick={() => setOpen(true)}>Show the moves it learns</Button> : set && (
        <>
          <Segments label="Learned by" value={tab} onChange={setTab} options={tabs.map(([id, label]) => ({ id, label }))} />
          <ul className="card learn">
            {rows.map(([when, id], i) => {
              const m = moveFacts(id, 4);
              return <li key={i}><span>{when}</span><TypePill type={m.type} /><b>{m.name}</b><small>{m.power ? `${m.power} pow` : m.kind}</small></li>;
            })}
          </ul>
        </>
      )}
    </>
  );
}
