/** Platinum has its own plan: every species at the first stage it can be had, and who has to come from elsewhere. */

import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { SPECIES } from '../../core/constants/species';
import { PT_SINNOH_DEX } from '../../core/constants/platinum-data.generated';
import { buildPlatinumPlan, PT_STARTERS, stageFromBadges, type PtPlanEntry } from '../../core/constants/platinum-guide';
import { PT_STAGE_INDEX, PT_STAGES } from '../../core/constants/platinum-route';
import { useDexProgress } from '../../state/collection';
import { Ball, DownIcon } from '../kit/icons';
import { Progress, Segments, Sprite } from '../kit/kit';
import { AddSave } from '../games/AddSave';

const SINNOH = new Set(PT_SINNOH_DEX);
const MARKS_KEY = 'pokedex.platinum.marked';
const STAGE_KEY = 'pokedex.platinum.stage';

function readLocal<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null') ?? fallback;
  } catch {
    return fallback;
  }
}

export function PlatinumGuide() {
  const { save, caught: fromSave, seen } = useDexProgress('Platinum');
  const [marks, setMarks] = useState<number[]>(() => readLocal(MARKS_KEY, []));
  const [choice, setChoice] = useState<number | 'auto'>(() => readLocal(STAGE_KEY, 'auto'));
  const [show, setShow] = useState<'missing' | 'all'>('missing');
  const [open, setOpen] = useState<Record<string, boolean>>({});

  // The starter family you own tells which one you picked.
  const starter = PT_STARTERS.find(n => [n, n + 1, n + 2].some(s => fromSave.has(s)));
  const plan = useMemo(() => buildPlatinumPlan({ trainerId: save?.trainerId, starter }), [save?.trainerId, starter]);
  const caught = useMemo(() => new Set([...fromSave, ...marks]), [fromSave, marks]);
  const auto = !save ? 0
    : PT_SINNOH_DEX.every(s => seen.has(s)) || [...seen].some(s => !SINNOH.has(s)) ? PT_STAGE_INDEX['national-dex']
    : stageFromBadges(save.badges ?? 0);
  const current = choice === 'auto' ? auto : choice;
  const sinnoh = PT_SINNOH_DEX.filter(s => caught.has(s)).length;

  const byStage = useMemo(() => {
    const groups = PT_STAGES.map(() => [] as PtPlanEntry[]);
    for (const e of plan) if (e.stage !== null) groups[e.stage].push(e);
    return groups;
  }, [plan]);
  const missed = byStage.slice(0, current).flat().filter(e => !caught.has(e.species));
  const outside = plan.filter(e => e.stage === null && (show === 'all' || !caught.has(e.species)));

  const mark = (n: number) => {
    const next = marks.includes(n) ? marks.filter(m => m !== n) : [...marks, n];
    setMarks(next);
    localStorage.setItem(MARKS_KEY, JSON.stringify(next));
  };
  const setStage = (value: string) => {
    const next = value === 'auto' ? 'auto' : Number(value);
    setChoice(next);
    localStorage.setItem(STAGE_KEY, JSON.stringify(next));
  };

  const row = (e: PtPlanEntry) => {
    const [way, ...more] = e.ways;
    return (
      <div key={e.species} className="plan__row">
        <button type="button" aria-pressed={caught.has(e.species)} aria-label={`${SPECIES[e.species]} caught`} disabled={fromSave.has(e.species)} onClick={() => mark(e.species)}><Ball caught={caught.has(e.species)} size={22} /></button>
        <Link to={`/dex/${e.species}`}>
          <Sprite species={e.species} game="Platinum" size={48} />
          <span>
            <b>{SPECIES[e.species]}{e.copies && ` ×${e.copies.count}`}</b>
            <small>{way ? [`${way.place} · ${way.detail}`, ...way.needs].join(' · ') : e.outside}</small>
            {e.copies && <small>{e.copies.why}</small>}
            {more.length > 0 && <small>{more.length} other {more.length === 1 ? 'way' : 'ways'}</small>}
          </span>
        </Link>
      </div>
    );
  };
  const section = (id: string, title: string, note: string, isOpen: boolean, body: React.ReactNode, here = false) => (
    <section key={id} className={`card plan${here ? ' plan--here' : ''}`}>
      <button type="button" className="plan__head" aria-expanded={open[id] ?? isOpen} onClick={() => setOpen({ ...open, [id]: !(open[id] ?? isOpen) })}>
        <span>{title}<small>{note}</small></span><DownIcon size={20} />
      </button>
      {(open[id] ?? isOpen) && body}
    </section>
  );

  return (
    <>
      <section className="card guide__top">
        {!save && <><p>Add your Platinum save to fill this in, or tap the balls to check them off by hand.</p><AddSave kind="soft">Add Platinum</AddSave></>}
        <p><b>{sinnoh}</b> of 210 in the Sinnoh dex</p>
        <Progress value={sinnoh} max={210} />
        <label className="guide__stage">You’re at
          <select className="game-select" value={String(choice)} onChange={e => setStage(e.target.value)}>
            <option value="auto">{PT_STAGES[auto].title}{save ? ' (from save)' : ''}</option>
            {PT_STAGES.map((s, i) => <option key={s.id} value={i}>{i + 1}. {s.title}</option>)}
          </select>
        </label>
      </section>
      <Segments label="Show" value={show} onChange={setShow} options={[{ id: 'missing', label: 'Still to catch' }, { id: 'all', label: 'Everything' }]} />
      <div className="guide__plan">
        {missed.length > 0 && show === 'missing' && section('missed', `${missed.length} from earlier on`, 'You could already have these', true, missed.map(row))}
        {PT_STAGES.map((stage, i) => {
          const list = byStage[i].filter(e => show === 'all' || !caught.has(e.species));
          const left = byStage[i].filter(e => !caught.has(e.species)).length;
          return section(stage.id, `${i + 1}. ${stage.title}`,
            [i === current && 'You are here', stage.badge?.name, left ? `${left} to catch` : 'All caught'].filter(Boolean).join(' · '),
            i === current,
            <>
              <p className="note plan__path">{stage.path}</p>
              {stage.unlocks && <p className="note plan__path">Opens up: {stage.unlocks.join(', ')}</p>}
              {list.map(row)}
            </>, i === current);
        })}
        {outside.length > 0 && section('outside', 'Not in Platinum alone', `${outside.length} from trades, other games or events`, false, outside.map(row))}
      </div>
    </>
  );
}
