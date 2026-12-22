import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { SPECIES } from '../../core/constants/species';
import type { Game } from '../../core/constants/games';
import {
  areaUnlocked, encounterAvailable, getGuide, hasBadgeBit, speciesAvailableNow, type GameGuide, type PlayerProgress,
} from '../../core/constants/progression-registry';
import { readGen1Badges, readGen1KeyTools } from '../../core/parser/gen1-parser';
import type { SaveRecord } from '../../db/schema';
import { useDexProgress } from '../../state/collection';
import { Ball } from '../kit/icons';
import { Button, Empty, Progress, Segments, Sprite } from '../kit/kit';
import { AddSave } from '../games/AddSave';

const METHOD: Record<string, string> = {
  wild: 'Wild', gift: 'Gift', static: 'One-time battle', fish: 'Fishing', fossil: 'Fossil', prize: 'Prize', trade: 'Trade',
  'trade-evo': 'Trade to evolve', evolve: 'Evolve', breed: 'Breed', unavailable: 'Not in this game',
};

/** Badges and tools, as far as the save tells. */
function progressOf(guide: GameGuide, save: SaveRecord | null): PlayerProgress {
  if (!save) return { badges: 0, tools: guide.inferTools(0) };
  const badges = guide.generation === 1 ? readGen1Badges(save.rawData) : save.badges ?? 0;
  const tools = guide.inferTools(badges);
  if (guide.generation === 1) {
    const bag = readGen1KeyTools(save.rawData);
    if (bag.oldRod) tools.add('old-rod');
    if (bag.goodRod) tools.add('good-rod');
    if (bag.superRod) tools.add('super-rod');
    if (bag.pokeFlute) tools.add('poke-flute');
    if (bag.silphScope) tools.add('silph-scope');
  }
  return { badges, tools };
}

export function StoryGuide({ game }: { game: Game }) {
  const guide = getGuide(game)!;
  const { save, caught } = useDexProgress(game);
  const [mode, setMode] = useState<'now' | 'all'>(save ? 'now' : 'all');
  const [hideCaught, setHideCaught] = useState(true);
  const progress = useMemo(() => progressOf(guide, save), [guide, save]);
  const open = useMemo(() => speciesAvailableNow(guide, progress), [guide, progress]);
  const have = [...open].filter(n => caught.has(n)).length;

  const stops = useMemo(() => guide.areas.flatMap(area => {
    if (mode === 'now' && (guide.metaAreaIds.has(area.id) || !areaUnlocked(guide, area, progress))) return [];
    const seen = new Set<number>();
    const mons = area.encounters.filter(e => {
      if (seen.has(e.species) || (hideCaught && caught.has(e.species))) return false;
      if (mode === 'now' ? !e.firstHere || !encounterAvailable(guide, area, e, progress) : e.method === 'unavailable') return false;
      seen.add(e.species);
      return true;
    });
    const gym = area.gymBadge === null ? null : guide.badges.find(b => b.index === area.gymBadge) ?? null;
    return mons.length || (mode === 'all' && gym) ? [{ area, mons, gym }] : [];
  }), [guide, mode, hideCaught, caught, progress]);

  return (
    <>
      <section className="card guide__top">
        {save ? (
          <>
            <Badges guide={guide} badges={progress.badges} />
            <p><b>{have}</b> of the {open.size} you can get so far</p>
            <Progress value={have} max={open.size} />
          </>
        ) : (
          <>
            <p>Add your {game} save to see where you are and what you can catch today.</p>
            <AddSave kind="soft">Add {game}</AddSave>
          </>
        )}
      </section>
      <Segments label="Show" value={mode} onChange={setMode} options={[{ id: 'now', label: 'Open to me now' }, { id: 'all', label: 'Whole story' }]} />
      <label className="guide__check"><input type="checkbox" checked={hideCaught} onChange={e => setHideCaught(e.target.checked)} />Hide the ones I’ve caught</label>
      {stops.length === 0 && (
        <Empty title="You’re all caught up">
          <p>Nothing new until you go further in the story.</p>
          <Button onClick={() => setMode('all')}>See what’s ahead</Button>
        </Empty>
      )}
      {stops.map(({ area, mons, gym }) => (
        <section key={area.id} className="card stop">
          <h2><span>{area.name}</span><b>{mons.length || ''}</b></h2>
          {gym && <p className="guide__gym" data-won={hasBadgeBit(progress.badges, gym.index)}>{gym.name} · {gym.leader}{gym.unlocks && ` · ${gym.unlocks}`}</p>}
          <div className="stop__mons">
            {mons.map(e => (
              <Link key={e.species} to={`/dex/${e.species}`}>
                <Sprite species={e.species} game={game} size={46} />
                <span><b>{SPECIES[e.species]}</b><small>{[METHOD[e.method], e.note, ...(mode === 'all' ? e.requires ?? [] : []).map(r => guide.toolLabels[r] ?? r)].filter(Boolean).join(' · ')}</small></span>
                {!hideCaught && <Ball caught={caught.has(e.species)} size={17} />}
              </Link>
            ))}
          </div>
        </section>
      ))}
    </>
  );
}

export function Badges({ guide, badges }: { guide: Pick<GameGuide, 'badges'>; badges: number }) {
  return (
    <div className="badges">
      {guide.badges.map(b => (
        <i key={b.index} role="img" aria-label={`${b.name}: ${hasBadgeBit(badges, b.index) ? 'earned' : 'not yet'}`} data-won={hasBadgeBit(badges, b.index)} style={{ '--badge': BADGE[b.emblem] ?? '#8a9aa0' } as React.CSSProperties} />
      ))}
    </div>
  );
}

const BADGE: Record<string, string> = {
  boulder: '#8b7355', cascade: '#4a90d9', thunder: '#e2b72d', rainbow: '#6cb53f', soul: '#c060c0', marsh: '#a050d0', volcano: '#e05030', earth: '#5d6b52',
  zephyr: '#72b9e0', hive: '#c79a2c', plain: '#dd8bb0', fog: '#7b68a6', storm: '#c87642', mineral: '#93a0ab', glacier: '#5db5da', rising: '#4d5ec4',
  coal: '#6b5b4f', forest: '#4f9641', cobble: '#96649a', fen: '#c07090', relic: '#4a90c0', mine: '#80848f', icicle: '#86cbe0', beacon: '#ddb02f',
};
