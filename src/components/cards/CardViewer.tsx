/** Full-screen cards: swipe between them, tilt them, tap to turn them over. */

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { cardSetName, scanUrl, type Card } from '../../core/cards/card-index';
import { LAYOUT } from '../../core/cards/layout';
import { SPECIES } from '../../core/constants/species';
import { TYPE_COLOR, typesOf } from '../../core/constants/type-colors';
import { displayName } from '../../core/dex/mon-facts';
import { useOwned, whereIs, type OwnedMon } from '../../state/collection';
import { useAppStore } from '../../state/store';
import { canPlayCries, playCry } from '../../utils/voice';
import { ArtIcon, CloseIcon, DexIcon, FlipIcon, MoveIcon, SoundIcon } from '../kit/icons';
import { Sheet } from '../kit/kit';
import { MoveSheet } from '../boxes/MoveSheet';
import { CardBack } from './CardBack';
import { canFeelTilt, Carousel, followPhone, type Tilt } from './motion';
import { PokemonCard } from './PokemonCard';
import { useCards } from './use-card';
import './viewer.css';

export interface ViewerState {
  /** The cards to swipe through, in order. */
  ids?: string[];
  /** Where the tapped card was on screen, so it can grow from there. */
  from?: { left: number; top: number; width: number };
}

const ROOM: Record<string, string> = {
  grass: '#3f9a4a', fire: '#d9502e', water: '#3a86d0', lightning: '#d9a520', psychic: '#8d55ad', fighting: '#b0603a',
  darkness: '#3c4a58', metal: '#7f8d98', colorless: '#9a9486',
};

const GYRO_KEY = 'pokedex-card-tilt';

export function CardViewer() {
  const { id } = useParams();
  const { state, key } = useLocation() as { state: ViewerState | null; key: string };
  const navigate = useNavigate();
  const owned = useOwned();
  const ready = useAppStore(s => s.ready);

  const ids = state?.ids;
  const mons = useMemo(() => {
    if (!ids) return owned;
    const byId = new Map(owned.map(m => [m.id, m]));
    return ids.flatMap(i => byId.get(i) ?? []);
  }, [owned, ids]);
  const start = Math.max(0, mons.findIndex(m => m.id === id));

  const close = useCallback(() => {
    if (key === 'default') navigate('/cards', { replace: true });
    else navigate(-1);
  }, [key, navigate]);

  useEffect(() => {
    if (ready && mons.length === 0) navigate('/cards', { replace: true });
  }, [ready, mons.length, navigate]);

  if (!ready || mons.length === 0) return <div className="viewer" />;
  return <Viewer mons={mons} start={start} from={state?.from} onClose={close} />;
}

function Viewer({ mons, start, from, onClose }: { mons: OwnedMon[]; start: number; from?: ViewerState['from']; onClose: () => void }) {
  const navigate = useNavigate();
  const [index, setIndex] = useState(start);
  const [flipped, setFlipped] = useState(false);
  const [sheet, setSheet] = useState<'art' | 'move' | null>(null);
  const [gyro, setGyro] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const slots = useRef(new Map<number, HTMLElement>());
  const last = mons.length - 1;
  const at = Math.min(index, last);
  const mon = mons[at];

  /** Put every mounted card where it belongs. Runs per frame, so it writes styles directly. */
  const [carousel] = useState(() => new Carousel(start, (position, tilt) => {
    for (const [i, slot] of slots.current) {
      const off = i - position;
      const away = Math.min(2, Math.abs(off));
      slot.style.transform = `translate3d(${off * 101}%, 0, ${-away * 120}px) rotateY(${Math.max(-1.6, Math.min(1.6, off)) * -34}deg)`;
      slot.style.zIndex = String(10 - Math.round(away * 4));
      slot.style.setProperty('--shade', String(Math.min(0.5, away * 0.5)));
      const mine = Math.abs(off) < 0.5 ? tilt : { x: 0, y: 0 };
      // Swiping past the light also moves the shine.
      slot.style.setProperty('--rx', `${mine.x}deg`);
      slot.style.setProperty('--ry', `${mine.y}deg`);
      slot.style.setProperty('--lx', String(0.5 + mine.y / 34 - off * 0.9));
      slot.style.setProperty('--ly', String(0.42 - mine.x / 34));
    }
  }));
  useEffect(() => () => carousel.stop(), [carousel]);
  useLayoutEffect(() => carousel.redraw());

  const go = useCallback((to: number, speed = 0) => {
    const next = Math.max(0, Math.min(last, to));
    carousel.settle(next, speed);
    setIndex(next);
    if (next !== at) setFlipped(false);
  }, [carousel, last, at]);

  // The card grows out of the one that was tapped.
  useLayoutEffect(() => {
    const el = stage.current;
    if (!el || !from || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const box = el.getBoundingClientRect();
    const scale = from.width / box.width;
    el.animate(
      [{ transform: `translate(${from.left - box.left}px, ${from.top - box.top}px) scale(${scale})` }, { transform: 'none' }],
      { duration: 420, easing: 'cubic-bezier(0.2, 0.9, 0.25, 1)' },
    );
    // Only on the way in.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (sheet) return;
      if (e.key === 'ArrowRight') go(at + 1);
      else if (e.key === 'ArrowLeft') go(at - 1);
      else if (e.key === 'Escape') onClose();
      else if (e.key === ' ') setFlipped(f => !f);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [go, at, onClose, sheet]);

  // ---- the phone's own tilt ----
  const unfollow = useRef<(() => void) | null>(null);
  const wantsGyro = useRef(canFeelTilt && localStorage.getItem(GYRO_KEY) !== 'off');
  const startGyro = useCallback(async () => {
    if (unfollow.current || !wantsGyro.current) return;
    wantsGyro.current = false; // ask once per visit
    unfollow.current = await followPhone(tilt => carousel.lean(tilt));
    setGyro(unfollow.current !== null);
  }, [carousel]);
  useEffect(() => () => unfollow.current?.(), []);
  const toggleGyro = () => {
    if (unfollow.current) {
      unfollow.current();
      unfollow.current = null;
      setGyro(false);
      localStorage.setItem(GYRO_KEY, 'off');
    } else {
      localStorage.setItem(GYRO_KEY, 'on');
      wantsGyro.current = true;
      void startGyro();
    }
  };

  // ---- fingers ----
  const press = useRef<{ x: number; y: number; at: number; mode: 'wait' | 'swipe' | 'tilt' | 'pull'; from: number; trail: [number, number][]; timer: number } | null>(null);
  const lean = (e: PointerEvent): Tilt => {
    const box = stage.current!.getBoundingClientRect();
    return {
      x: Math.max(-1, Math.min(1, 1 - ((e.clientY - box.top) / box.height) * 2)) * 17,
      y: Math.max(-1, Math.min(1, ((e.clientX - box.left) / box.width) * 2 - 1)) * 20,
    };
  };
  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    if (!e.isPrimary || (e.target as Element).closest('button')) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const first = lean(e);
    press.current = {
      x: e.clientX, y: e.clientY, at: e.timeStamp, mode: 'wait', from: carousel.position, trail: [[e.timeStamp, e.clientX]],
      // Hold still for a moment to pick the card up and turn it in the light.
      timer: window.setTimeout(() => {
        if (press.current?.mode !== 'wait') return;
        press.current.mode = 'tilt';
        carousel.lean(first);
      }, 190),
    };
  };
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const p = press.current;
    if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    if (p.mode === 'wait' && Math.hypot(dx, dy) > 9) {
      const inSheet = flipped && (e.target as Element).closest('.card-back');
      p.mode = Math.abs(dx) > Math.abs(dy) ? 'swipe' : dy > 0 && !inSheet ? 'pull' : 'wait';
      if (p.mode === 'wait') return;
      clearTimeout(p.timer);
    }
    if (p.mode === 'swipe') {
      const width = stage.current!.offsetWidth;
      let to = p.from - dx / width;
      if (to < 0) to *= 0.3;
      if (to > last) to = last + (to - last) * 0.3;
      carousel.drag(to);
      p.trail.push([e.timeStamp, e.clientX]);
      if (p.trail.length > 6) p.trail.shift();
    } else if (p.mode === 'tilt') {
      carousel.lean(lean(e));
    } else if (p.mode === 'pull') {
      stage.current!.style.transform = `translateY(${Math.max(0, dy)}px) scale(${1 - Math.min(0.25, Math.max(0, dy) / 1400)})`;
    }
  };
  const onUp = (e: PointerEvent<HTMLDivElement>) => {
    const p = press.current;
    press.current = null;
    if (!p) return;
    clearTimeout(p.timer);
    if (p.mode === 'swipe') {
      const [t0, x0] = p.trail[0];
      const speed = -(e.clientX - x0) / Math.max(1, e.timeStamp - t0) / stage.current!.offsetWidth * 1000;
      const from = Math.round(p.from);
      const moved = carousel.position - from;
      go(from + (moved > 0.32 || speed > 0.9 ? 1 : moved < -0.32 || speed < -0.9 ? -1 : 0), speed);
    } else if (p.mode === 'tilt') {
      carousel.lean({ x: 0, y: 0 });
    } else if (p.mode === 'pull') {
      if (e.clientY - p.y > 110) onClose();
      else stage.current!.style.transform = '';
    } else if (e.type === 'pointerup' && Math.hypot(e.clientX - p.x, e.clientY - p.y) < 9) {
      setFlipped(f => !f);
    }
    void startGyro();
  };

  const { card } = useCards(mon);
  // The room takes the colour of the card.
  const tint = (card && ROOM[card.type]) ?? TYPE_COLOR[typesOf(mon.species)[0]];
  const near = [at - 2, at - 1, at, at + 1, at + 2].filter(i => i >= 0 && i <= last);

  return (
    <div className="viewer" style={{ '--tint': tint } as CSSProperties}>
      <header className="viewer__top">
        <button type="button" className="viewer__round" aria-label="Close" onClick={onClose}><CloseIcon size={22} /></button>
        <p aria-live="polite"><b>{at + 1}</b> of {mons.length}</p>
        {canFeelTilt
          ? <button type="button" className="viewer__round" aria-pressed={gyro} aria-label="Tilt cards by moving the phone" onClick={toggleGyro}><TiltIcon /></button>
          : <span className="viewer__round" />}
      </header>

      <div className="viewer__space" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
        <div className="viewer__stage" ref={stage}>
          {near.map(i => (
            <div
              key={mons[i].id}
              className="slot"
              aria-hidden={i !== at}
              ref={el => { if (el) slots.current.set(i, el); else slots.current.delete(i); }}
            >
              <TurningCard mon={mons[i]} flipped={flipped && i === at} active={i === at} />
            </div>
          ))}
        </div>
      </div>

      <footer className="viewer__foot">
        <h1>{displayName(mon)}{mon.isShiny && <em aria-label="Shiny"> ★</em>}</h1>
        <p>{whereIs(mon)} · Lv {mon.level}</p>
        <div className="viewer__tools">
          <Tool label={flipped ? 'Card' : 'Stats'} onClick={() => setFlipped(f => !f)}><FlipIcon size={22} /></Tool>
          {!mon.isEgg && <Tool label="Artwork" onClick={() => setSheet('art')}><ArtIcon size={22} /></Tool>}
          {!mon.isEgg && canPlayCries && <Tool label="Cry" onClick={() => playCry(mon.species)}><SoundIcon size={22} /></Tool>}
          {!mon.isEgg && <Tool label="Dex entry" onClick={() => navigate(`/dex/${mon.species}`)}><DexIcon size={22} /></Tool>}
          <Tool label="Move" onClick={() => setSheet('move')}><MoveIcon size={22} /></Tool>
        </div>
      </footer>

      {sheet === 'art' && <ArtworkSheet mon={mon} onClose={() => setSheet(null)} />}
      {sheet === 'move' && <MoveSheet mons={[mon]} onClose={() => setSheet(null)} />}
    </div>
  );
}

function Tool({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return <button type="button" className="tool" onClick={onClick}><span>{children}</span>{label}</button>;
}

const TiltIcon = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <rect x="8" y="4" width="8" height="16" rx="1.8" transform="rotate(14 12 12)" /><path d="M4.2 8.6a9 9 0 0 0 0 6.8M19.8 8.6a9 9 0 0 1 0 6.8" />
  </svg>
);

/** One card with both of its sides, its foil and the light on it. */
function TurningCard({ mon, flipped, active }: { mon: OwnedMon; flipped: boolean; active: boolean }) {
  const { card } = useCards(mon);
  // The back is built only once it's needed, then kept so it can turn away again.
  const [turned, setTurned] = useState(false);
  if (flipped && !turned) setTurned(true);
  const art = card && LAYOUT[card.era].art;
  return (
    <div className="turn" data-flipped={flipped}>
      <div className="side side--front" inert={flipped}>
        <PokemonCard mon={mon} />
        {card?.holo && art && (
          <i className="foil" style={{
            left: `${((art.x0 + card.dx) / 600) * 100}%`, top: `${((art.y0 + card.dy) / 825) * 100}%`,
            width: `${((art.x1 - art.x0) / 600) * 100}%`, height: `${((art.y1 - art.y0) / 825) * 100}%`,
          }} />
        )}
        {mon.isShiny && <i className="foil foil--shiny" />}
        {mon.isShiny && active && <Sparkles />}
        <i className="glare" />
        {active && <i className="sweep" />}
        <i className="shade" />
      </div>
      <div className="side side--back" inert={!flipped}>
        {turned && <CardBack mon={mon} />}
        <i className="shade" />
      </div>
    </div>
  );
}

const SPARKS = [[16, 14, 0], [80, 11, 0.35], [52, 29, 0.7], [27, 41, 1.0], [86, 37, 0.5], [68, 20, 1.25]];
const Sparkles = () => (
  <div className="sparkles" aria-hidden>
    {SPARKS.map(([x, y, wait]) => <i key={x} style={{ left: `${x}%`, top: `${y}%`, animationDelay: `${0.35 + wait}s` }} />)}
  </div>
);

function ArtworkSheet({ mon, onClose }: { mon: OwnedMon; onClose: () => void }) {
  const { cards, card, pick } = useCards(mon);
  const choose = (next: Card) => { pick(next); onClose(); };
  return (
    <Sheet title={`${SPECIES[mon.species]} artwork`} onClose={onClose}>
      <div className="artworks">
        {cards.map(c => (
          <button key={c.id} type="button" aria-pressed={c.id === card?.id} onClick={() => choose(c)}>
            <img src={scanUrl(c, 'low')} alt="" loading="lazy" />
            {cardSetName(c)}{c.holo && <small>Holo</small>}
          </button>
        ))}
      </div>
    </Sheet>
  );
}
