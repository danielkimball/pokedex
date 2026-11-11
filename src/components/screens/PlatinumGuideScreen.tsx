/**
 * Platinum "catch them all as you go" guide.
 *
 * Walks the story stage by stage and lists exactly which Pokémon become
 * obtainable at each one (catch, gift, trade, evolve, breed), checked off from
 * the linked Platinum save's in-game Pokédex. Anything you can tap off by hand
 * is remembered on this device for when no save is synced.
 */

import { useMemo, useState, type CSSProperties } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAppStore } from '../../state/store';
import type { SaveRecord } from '../../db/schema';
import { SPECIES } from '../../core/constants/species';
import { spriteUrl, defaultSpriteUrl, gameLabel } from '../../core/constants/games';
import { PT_STAGES, PT_STAGE_INDEX } from '../../core/constants/platinum-route';
import { PT_SINNOH_DEX } from '../../core/constants/platinum-data.generated';
import { buildPlatinumPlan, stageFromBadges, PT_STARTERS, type PtPlanEntry, type PtWay } from '../../core/constants/platinum-guide';
import { readGen4Progress, type Gen4Progress } from '../../core/parser/pokedex-reader';
import { ownedSpeciesFromSave } from '../../utils/owned-species';

const SINNOH = new Set(PT_SINNOH_DEX);
const MARKS_KEY = 'pokedex.platinum.marked';
const STAGE_KEY = 'pokedex.platinum.stage';

function readLocal<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeLocal(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Private mode / storage full: marks just won't persist.
  }
}

const isPlatinum = (s: SaveRecord) => s.game === 'Platinum' || s.gameVersion === 'Pt';

/** Save-derived progress, parsed once per import. */
const progressCache = new Map<string, Gen4Progress | null>();
function saveProgress(save: SaveRecord): Gen4Progress | null {
  const key = `${save.id}:${save.importDate}`;
  if (!progressCache.has(key)) {
    let progress: Gen4Progress | null = null;
    try { progress = readGen4Progress(save.rawData); } catch { /* unreadable save */ }
    progressCache.set(key, progress);
  }
  return progressCache.get(key)!;
}

type Show = 'missing' | 'all';

export function PlatinumGuideScreen() {
  const navigate = useNavigate();
  const saves = useAppStore(s => s.saves);
  const platinumSaves = useMemo(() => saves.filter(isPlatinum), [saves]);
  const [saveId, setSaveId] = useState<string | null>(null);
  const save = platinumSaves.find(s => s.id === saveId) ?? platinumSaves[0] ?? null;

  const [marks, setMarks] = useState<number[]>(() => readLocal<number[]>(MARKS_KEY, []));
  const [stageChoice, setStageChoice] = useState<number | 'auto'>(() => readLocal<number | 'auto'>(STAGE_KEY, 'auto'));
  const [show, setShow] = useState<Show>('missing');
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState<Record<string, boolean>>({});

  const progress = save ? saveProgress(save) : null;

  // In-game Pokédex "caught" flags are the truth: they survive evolving and trading away.
  const fromSave = useMemo(() => {
    if (!save) return new Set<number>();
    return progress?.pokedex?.caught ?? ownedSpeciesFromSave(save);
  }, [save, progress]);
  // The starter line you own tells us which starter you picked.
  const starter = PT_STARTERS.find(sp => [sp, sp + 1, sp + 2].some(s => fromSave.has(s)));
  const plan = useMemo(() => buildPlatinumPlan({ trainerId: save?.trainerId, starter }), [save?.trainerId, starter]);
  const caught = useMemo(() => new Set([...fromSave, ...marks]), [fromSave, marks]);

  const autoStage = useMemo(() => {
    if (!progress) return 0;
    const seen = progress.pokedex?.seen;
    const nationalDex = !!seen && (PT_SINNOH_DEX.every(s => seen.has(s)) || [...seen].some(s => !SINNOH.has(s)));
    return nationalDex ? PT_STAGE_INDEX['national-dex'] : stageFromBadges(progress.badges);
  }, [progress]);
  const current = stageChoice === 'auto' ? autoStage : stageChoice;

  const matches = (entry: PtPlanEntry) => {
    if (show === 'missing' && caught.has(entry.species)) return false;
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (SPECIES[entry.species] ?? '').toLowerCase().includes(q) || String(entry.species).padStart(3, '0').includes(q);
  };

  const byStage = useMemo(() => {
    const groups = PT_STAGES.map(() => [] as PtPlanEntry[]);
    for (const entry of plan) if (entry.stage !== null) groups[entry.stage].push(entry);
    return groups;
  }, [plan]);
  const outside = useMemo(() => plan.filter(e => e.stage === null), [plan]);

  const sinnohCaught = PT_SINNOH_DEX.filter(s => caught.has(s)).length;
  const missedEarlier = byStage.slice(0, current).flat().filter(e => !caught.has(e.species));

  const toggleMark = (species: number) => {
    if (fromSave.has(species)) return;
    const next = marks.includes(species) ? marks.filter(s => s !== species) : [...marks, species];
    setMarks(next);
    writeLocal(MARKS_KEY, next);
  };

  const chooseStage = (value: string) => {
    const choice = value === 'auto' ? 'auto' : Number(value);
    setStageChoice(choice);
    writeLocal(STAGE_KEY, choice);
  };

  const isOpen = (id: string, fallback: boolean) => open[id] ?? fallback;
  const toggle = (id: string, fallback: boolean) => setOpen(o => ({ ...o, [id]: !isOpen(id, fallback) }));

  const row = (entry: PtPlanEntry) => (
    <SpeciesRow
      key={entry.species}
      entry={entry}
      caught={caught.has(entry.species)}
      lockedBySave={fromSave.has(entry.species)}
      currentStage={current}
      onToggle={() => toggleMark(entry.species)}
      onOpen={() => navigate(`/dex/${entry.species}`)}
    />
  );

  return (
    <div style={s.container}>
      <div style={s.masthead}>
        <button type="button" style={s.backBtn} onClick={() => navigate(-1)}>{'‹'} Back</button>
        <div style={s.mastTitle}>Platinum · Catch ’em all</div>
        <span style={s.mastCount}>{sinnohCaught}/210</span>
      </div>

      <section style={s.summary}>
        <div style={s.summaryRow}>
          {platinumSaves.length > 1 ? (
            <select style={s.select} value={save?.id ?? ''} onChange={e => setSaveId(e.target.value)} aria-label="Platinum save">
              {platinumSaves.map(sv => <option key={sv.id} value={sv.id}>{gameLabel(sv)} — {sv.trainerName}</option>)}
            </select>
          ) : (
            <span style={s.saveName}>
              {save ? `${save.trainerName} · ID ${String(save.trainerId).padStart(5, '0')}` : 'No Platinum save linked — tap circles to check off by hand'}
            </span>
          )}
        </div>
        <Badges badges={progress?.badges ?? 0} />
        <div style={s.meters}>
          <Meter label="Sinnoh Dex" value={sinnohCaught} total={210} />
          <Meter label="National Dex" value={caught.size} total={493} />
        </div>
        <label style={s.stagePick}>
          <span style={s.label}>You’re at</span>
          <select style={s.select} value={String(stageChoice)} onChange={e => chooseStage(e.target.value)}>
            <option value="auto">Auto — {PT_STAGES[autoStage].title}{save ? '' : ' (no save)'}</option>
            {PT_STAGES.map((st, i) => <option key={st.id} value={i}>{i + 1}. {st.title}</option>)}
          </select>
        </label>
        <div style={s.controls}>
          <div style={s.seg}>
            {(['missing', 'all'] as Show[]).map(v => (
              <button key={v} type="button" style={show === v ? s.segOn : s.segOff} onClick={() => setShow(v)}>
                {v === 'missing' ? 'To catch' : 'Everything'}
              </button>
            ))}
          </div>
          <input
            style={s.search}
            placeholder="Find a Pokémon…"
            value={query}
            onChange={e => setQuery(e.target.value)}
            aria-label="Search Pokémon"
          />
        </div>
      </section>

      {missedEarlier.length > 0 && show === 'missing' && !query && (
        <section style={{ ...s.stage, ...s.catchUp }}>
          <button type="button" style={s.stageHead} onClick={() => toggle('catch-up', true)}>
            <span style={s.stageTitle}>Catch up: {missedEarlier.length} still missing from earlier stages</span>
            <span style={s.chev}>{isOpen('catch-up', true) ? '▴' : '▾'}</span>
          </button>
          {isOpen('catch-up', true) && <div>{missedEarlier.map(row)}</div>}
        </section>
      )}

      {PT_STAGES.map((stage, i) => {
        const entries = byStage[i].filter(matches);
        const remaining = byStage[i].filter(e => !caught.has(e.species)).length;
        const here = i === current;
        const defaultOpen = here || (!!query && entries.length > 0);
        if (query && entries.length === 0) return null;
        return (
          <section key={stage.id} style={{ ...s.stage, ...(here ? s.stageHere : null), ...(i < current ? s.stageDone : null) }}>
            <button type="button" style={s.stageHead} onClick={() => toggle(stage.id, defaultOpen)}>
              <span style={s.stageNum}>{i + 1}</span>
              <span style={s.stageText}>
                <span style={s.stageTitle}>
                  {stage.title}
                  {here && <span style={s.hereChip}>YOU ARE HERE</span>}
                  {stage.postgame && <span style={s.postChip}>Post-game</span>}
                </span>
                <span style={s.stageMeta}>
                  {stage.badge ? `${stage.badge.leader} · ${stage.badge.name} · ` : ''}
                  {remaining === 0 ? 'all caught' : `${remaining} to catch`} of {byStage[i].length}
                </span>
              </span>
              <span style={s.chev}>{isOpen(stage.id, defaultOpen) ? '▴' : '▾'}</span>
            </button>
            {isOpen(stage.id, defaultOpen) && (
              <div>
                <p style={s.path}>{stage.path}</p>
                {stage.unlocks && (
                  <div style={s.chips}>{stage.unlocks.map(u => <span key={u} style={s.unlock}>{u}</span>)}</div>
                )}
                {entries.length === 0
                  ? <p style={s.empty}>{show === 'missing' ? 'Nothing left to catch here.' : 'No new Pokémon at this stage.'}</p>
                  : entries.map(row)}
              </div>
            )}
          </section>
        );
      })}

      <OutsideList
        entries={outside.filter(matches)}
        caught={caught}
        open={isOpen('outside', !!query)}
        onToggle={() => toggle('outside', !!query)}
        onOpen={n => navigate(`/dex/${n}`)}
      />

      <p style={s.footnote}>
        Earliest stage = the first point in a normal Platinum run where you can register the Pokémon, from
        PokeAPI encounter data and Platinum’s story gates. Check-offs come from your save’s in-game Pokédex.
      </p>
    </div>
  );
}

function SpeciesRow({ entry, caught, lockedBySave, currentStage, onToggle, onOpen }: {
  entry: PtPlanEntry;
  caught: boolean;
  lockedBySave: boolean;
  currentStage: number;
  onToggle: () => void;
  onOpen: () => void;
}) {
  const [more, setMore] = useState(false);
  const name = SPECIES[entry.species] ?? `#${entry.species}`;
  const [first, ...rest] = entry.ways;
  const later = rest.slice(0, more ? 12 : 0);
  const ahead = entry.stage !== null && entry.stage > currentStage;
  return (
    <div style={{ ...s.row, ...(caught ? s.rowCaught : null) }}>
      <button
        type="button"
        style={{ ...s.check, ...(caught ? s.checkOn : null), cursor: lockedBySave ? 'default' : 'pointer' }}
        onClick={onToggle}
        title={lockedBySave ? 'Caught (from your save)' : caught ? 'Unmark' : 'Mark as caught'}
        aria-label={`${name}: ${caught ? 'caught' : 'not caught'}`}
      >
        {caught ? '✓' : ''}
      </button>
      <img
        src={spriteUrl(entry.species, 'Platinum')}
        onError={e => { e.currentTarget.src = defaultSpriteUrl(entry.species); }}
        alt=""
        style={s.sprite}
        loading="lazy"
      />
      <div style={s.rowBody}>
        <button type="button" style={s.nameBtn} onClick={onOpen}>
          <span style={s.dexNo}>#{String(entry.species).padStart(3, '0')}</span> {name}
          {entry.copies && <span style={s.copies} title={entry.copies.why}>×{entry.copies.count}</span>}
          {!SINNOH.has(entry.species) && <span style={s.natChip}>National</span>}
        </button>
        {first && <WayLine way={first} />}
        {entry.copies && <span style={s.note}>Catch {entry.copies.count}: {entry.copies.why}</span>}
        {ahead && <span style={s.note}>Opens at stage {entry.stage! + 1}</span>}
        {later.map((w, i) => <WayLine key={i} way={w} muted />)}
        {rest.length > 0 && (
          <button type="button" style={s.moreBtn} onClick={() => setMore(m => !m)}>
            {more ? 'Hide other spots' : `+${rest.length} other spot${rest.length > 1 ? 's' : ''}`}
          </button>
        )}
      </div>
    </div>
  );
}

function WayLine({ way, muted }: { way: PtWay; muted?: boolean }) {
  return (
    <span style={{ ...s.way, ...(muted ? s.wayMuted : null) }}>
      {muted && <span style={s.wayStage}>{way.stage + 1}</span>}
      <strong style={s.wayPlace}>{way.place}</strong> · {way.detail}
      {way.needs.map(n => <span key={n} style={s.need}>{n}</span>)}
    </span>
  );
}

function OutsideList({ entries, caught, open, onToggle, onOpen }: {
  entries: PtPlanEntry[];
  caught: Set<number>;
  open: boolean;
  onToggle: () => void;
  onOpen: (species: number) => void;
}) {
  const groups = useMemo(() => {
    const map = new Map<string, PtPlanEntry[]>();
    for (const e of entries) {
      const key = e.outside!.startsWith('Trade evolution') ? 'Trade evolutions (need a link trade)'
        : e.outside!.startsWith('Event') ? 'Event distributions'
        : e.outside!.startsWith('Your Trainer ID') || e.outside!.startsWith('Only one starter') ? 'One per game — trade for the others'
        : 'From another game (trade or Pal Park)';
      map.set(key, [...(map.get(key) ?? []), e]);
    }
    return [...map];
  }, [entries]);
  if (!entries.length) return null;
  const missing = entries.filter(e => !caught.has(e.species)).length;
  return (
    <section style={s.stage}>
      <button type="button" style={s.stageHead} onClick={onToggle}>
        <span style={s.stageNum}>★</span>
        <span style={s.stageText}>
          <span style={s.stageTitle}>Not possible on Platinum alone</span>
          <span style={s.stageMeta}>{missing} to get from trades, other games or events</span>
        </span>
        <span style={s.chev}>{open ? '▴' : '▾'}</span>
      </button>
      {open && groups.map(([label, list]) => (
        <div key={label}>
          <div style={s.groupLabel}>{label}</div>
          {list.map(e => (
            <div key={e.species} style={{ ...s.row, ...(caught.has(e.species) ? s.rowCaught : null) }}>
              <span style={{ ...s.check, ...(caught.has(e.species) ? s.checkOn : null) }}>{caught.has(e.species) ? '✓' : ''}</span>
              <img src={defaultSpriteUrl(e.species)} alt="" style={s.sprite} loading="lazy" />
              <div style={s.rowBody}>
                <button type="button" style={s.nameBtn} onClick={() => onOpen(e.species)}>
                  <span style={s.dexNo}>#{String(e.species).padStart(3, '0')}</span> {SPECIES[e.species]}
                </button>
                <span style={s.way}>{e.outside}</span>
              </div>
            </div>
          ))}
        </div>
      ))}
    </section>
  );
}

/** Badge case in the order Platinum earns them. */
function Badges({ badges }: { badges: number }) {
  const earned = PT_STAGES.filter(st => st.badge);
  return (
    <div style={s.badges}>
      {earned.map(st => {
        const has = (badges >> st.badge!.bit) & 1;
        return (
          <span key={st.id} title={`${st.badge!.name} — ${st.badge!.leader}`} style={{ ...s.badge, ...(has ? s.badgeOn : null) }}>
            {st.badge!.name.split(' ')[0]}
          </span>
        );
      })}
    </div>
  );
}

function Meter({ label, value, total }: { label: string; value: number; total: number }) {
  return (
    <div style={s.meter}>
      <div style={s.meterTop}><span style={s.label}>{label}</span><span>{value}/{total}</span></div>
      <div style={s.meterTrack}><div style={{ ...s.meterFill, width: `${(value / total) * 100}%` }} /></div>
    </div>
  );
}

const ink = '#1a1510';
const muted = '#6b5f4f';
const line = 'rgba(0,0,0,0.08)';

const s: Record<string, CSSProperties> = {
  container: { minHeight: '100%', background: 'linear-gradient(180deg, #f7f3ea 0%, #f0ebe0 100%)', color: ink, paddingBottom: 16 },
  masthead: {
    position: 'sticky', top: 0, zIndex: 3, display: 'flex', alignItems: 'center', gap: 8, padding: '8px 10px',
    background: 'linear-gradient(180deg, #cc001c 0%, #a00016 100%)', boxShadow: '0 2px 8px rgba(0,0,0,0.18)',
  },
  backBtn: {
    background: 'rgba(255,255,255,0.12)', border: '1px solid rgba(255,255,255,0.25)', borderRadius: 6,
    color: '#fff8e8', fontSize: 11, fontWeight: 'bold', padding: '5px 10px',
  },
  mastTitle: { flex: 1, color: '#fff8e8', fontWeight: 'bold', fontSize: 13, letterSpacing: '0.02em' },
  mastCount: { color: '#fff8e8', fontWeight: 'bold', fontSize: 11 },
  summary: { margin: '8px 10px', padding: 10, background: '#fffcf5', border: `1px solid ${line}`, borderRadius: 8, display: 'flex', flexDirection: 'column', gap: 8 },
  summaryRow: { display: 'flex', alignItems: 'center', gap: 8 },
  saveName: { fontSize: 12, color: muted },
  label: { fontSize: 9, fontWeight: 'bold', letterSpacing: '0.06em', textTransform: 'uppercase', color: muted },
  select: {
    width: '100%', padding: '6px 8px', background: '#fff', border: '1px solid rgba(0,0,0,0.12)', borderRadius: 6,
    color: ink, fontSize: 12, fontFamily: 'inherit',
  },
  stagePick: { display: 'flex', flexDirection: 'column', gap: 3 },
  badges: { display: 'flex', flexWrap: 'wrap', gap: 4 },
  badge: { fontSize: 9, padding: '2px 6px', borderRadius: 999, border: '1px solid rgba(0,0,0,0.15)', color: '#a49884', background: '#f3eee3' },
  badgeOn: { color: '#5a3d00', background: '#f6d66b', borderColor: '#b48a12', fontWeight: 'bold' },
  meters: { display: 'flex', gap: 10 },
  meter: { flex: 1, display: 'flex', flexDirection: 'column', gap: 3, fontSize: 11 },
  meterTop: { display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' },
  meterTrack: { height: 6, borderRadius: 3, background: '#ece5d6', overflow: 'hidden' },
  meterFill: { height: '100%', background: 'linear-gradient(90deg, #cc001c, #e2533f)' },
  controls: { display: 'flex', gap: 8, flexWrap: 'wrap' },
  seg: { display: 'flex', background: 'rgba(0,0,0,0.06)', borderRadius: 7, padding: 2, gap: 2 },
  segOn: { padding: '5px 10px', borderRadius: 5, background: '#fff', color: '#a00016', fontWeight: 'bold', fontSize: 11, boxShadow: '0 1px 2px rgba(0,0,0,0.12)' },
  segOff: { padding: '5px 10px', borderRadius: 5, color: muted, fontSize: 11 },
  search: {
    flex: '1 1 120px', minWidth: 0, padding: '6px 8px', border: '1px solid rgba(0,0,0,0.12)', borderRadius: 6,
    background: '#fff', color: ink, fontSize: 12, fontFamily: 'inherit',
  },
  stage: { margin: '0 10px 8px', background: '#fffcf5', border: `1px solid ${line}`, borderRadius: 8, overflow: 'hidden' },
  stageHere: { border: '2px solid #cc001c', boxShadow: '0 2px 10px rgba(204,0,28,0.12)' },
  stageDone: { opacity: 0.92 },
  catchUp: { background: '#fff6e0', borderColor: '#e7c56b' },
  stageHead: { width: '100%', display: 'flex', alignItems: 'center', gap: 8, padding: '9px 10px', textAlign: 'left' },
  stageNum: {
    width: 22, height: 22, borderRadius: '50%', background: '#1a1510', color: '#fff8e8', fontSize: 11,
    fontWeight: 'bold', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
  },
  stageText: { flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 },
  stageTitle: { fontSize: 13, fontWeight: 'bold', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  stageMeta: { fontSize: 11, color: muted },
  hereChip: { fontSize: 9, padding: '1px 6px', borderRadius: 999, background: '#cc001c', color: '#fff', letterSpacing: '0.05em' },
  postChip: { fontSize: 9, padding: '1px 6px', borderRadius: 999, background: '#3d3a6b', color: '#fff' },
  chev: { fontSize: 10, color: muted },
  path: { margin: '0 10px 6px', fontSize: 11, color: muted, lineHeight: 1.45 },
  chips: { display: 'flex', flexWrap: 'wrap', gap: 4, margin: '0 10px 8px' },
  unlock: { fontSize: 10, padding: '2px 7px', borderRadius: 999, background: '#e8f1e3', color: '#2e5a1f', border: '1px solid #c5dcb9' },
  empty: { margin: '0 10px 10px', fontSize: 11, color: muted },
  row: { display: 'flex', alignItems: 'flex-start', gap: 8, padding: '7px 10px', borderTop: `1px solid ${line}` },
  rowCaught: { background: 'rgba(40,120,64,0.06)' },
  check: {
    width: 22, height: 22, marginTop: 5, borderRadius: '50%', border: '2px solid #b9ae9a', flexShrink: 0,
    display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, color: '#fff', fontWeight: 'bold',
  },
  checkOn: { background: '#1a7a3a', borderColor: '#1a7a3a' },
  sprite: { width: 40, height: 40, imageRendering: 'pixelated', flexShrink: 0 },
  rowBody: { flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 3 },
  nameBtn: { textAlign: 'left', fontSize: 13, fontWeight: 'bold', color: ink, display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' },
  dexNo: { fontSize: 10, color: muted, fontWeight: 'normal' },
  copies: { fontSize: 10, padding: '0 6px', borderRadius: 999, background: '#fde3b0', color: '#7a4a00' },
  natChip: { fontSize: 9, padding: '0 5px', borderRadius: 999, background: '#e4e1f3', color: '#3d3a6b', fontWeight: 'normal' },
  way: { fontSize: 11, color: '#3a3226', lineHeight: 1.4 },
  wayMuted: { color: muted },
  wayPlace: { fontWeight: 600 },
  wayStage: {
    display: 'inline-block', minWidth: 14, marginRight: 4, padding: '0 3px', borderRadius: 3, background: '#ece5d6',
    textAlign: 'center', fontSize: 9, color: muted,
  },
  need: { marginLeft: 4, fontSize: 9, padding: '0 5px', borderRadius: 4, background: 'rgba(0,0,0,0.06)', color: muted, whiteSpace: 'nowrap' },
  note: { fontSize: 10, color: '#8a5a00' },
  moreBtn: { alignSelf: 'flex-start', fontSize: 10, color: '#a00016', padding: '1px 0' },
  groupLabel: { padding: '6px 10px 4px', fontSize: 10, fontWeight: 'bold', textTransform: 'uppercase', letterSpacing: '0.05em', color: muted, borderTop: `1px solid ${line}` },
  footnote: { margin: '4px 14px 0', fontSize: 10, color: muted, lineHeight: 1.45 },
};
