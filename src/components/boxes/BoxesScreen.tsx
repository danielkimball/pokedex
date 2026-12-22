/** Every box of every game, and HOME. */

import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { gameLabel } from '../../core/constants/games';
import { SPECIES } from '../../core/constants/species';
import { typesOf } from '../../core/constants/type-colors';
import { displayName, heldItemName, natureName } from '../../core/dex/mon-facts';
import { canEditFamily } from '../../core/transfer/move-rules';
import { byNewestGame, whereIs, type OwnedMon } from '../../state/collection';
import { HOME, sortBoxes, type BoxSort } from '../../state/actions/transfer';
import { useAppStore } from '../../state/store';
import { CardsIcon, CloseIcon, DexIcon, MoveIcon, SortIcon } from '../kit/icons';
import { dexNo } from '../kit/dex-no';
import { Button, Empty, MonSprite, Sheet, TypePill } from '../kit/kit';
import { useScreenElement } from '../shell/scroll';
import { MoveSheet } from './MoveSheet';
import './boxes.css';

const BOXES = { 1: 12, 2: 14, 3: 14, 4: 18 } as const;

export function BoxesScreen() {
  const saves = useAppStore(s => s.saves);
  const mons = useAppStore(s => s.mons);
  const home = useAppStore(s => s.home);
  const scope = useAppStore(s => s.scope);
  const say = useAppStore(s => s.say);
  const screen = useScreenElement();
  const [params, setParams] = useSearchParams();
  const shelf = useMemo(() => [...saves].sort(byNewestGame), [saves]);
  const place = params.get('in') ?? shelf.find(s => s.game === scope)?.id ?? shelf[0]?.id ?? HOME;
  const save = saves.find(s => s.id === place);

  const [open, setOpen] = useState<OwnedMon | null>(null);
  const [picked, setPicked] = useState<Set<string> | null>(null);
  const [moving, setMoving] = useState<OwnedMon[] | null>(null);
  const [sorting, setSorting] = useState(false);

  const here: OwnedMon[] = useMemo(() => (save ? mons.filter(m => m.saveId === save.id) : home), [save, mons, home]);
  const editable = !save || canEditFamily(save.gameVersion);

  const go = (id: string) => {
    setPicked(null);
    setParams({ in: id }, { replace: true, state: { tab: true } });
    screen?.scrollTo({ top: 0 });
  };
  const tap = (mon: OwnedMon) => {
    if (!picked) return setOpen(mon);
    const next = new Set(picked);
    if (!next.delete(mon.id)) next.add(mon.id);
    setPicked(next);
  };
  const sort = async (by: BoxSort) => {
    setSorting(false);
    try {
      await sortBoxes(place, by);
      say('Boxes sorted');
    } catch (error) {
      say(error instanceof Error ? error.message : 'Sorting didn’t work. Nothing was changed.', true);
    }
  };

  const slots = (list: (OwnedMon | undefined)[]) => (
    <div className="slots">
      {list.map((mon, i) => mon ? (
        <button key={mon.id} type="button" className="slot-mon" aria-pressed={picked ? picked.has(mon.id) : undefined} aria-label={`${displayName(mon)}, level ${mon.level}`} onClick={() => tap(mon)}>
          <MonSprite mon={mon} size={52} />
          {mon.isShiny && <em>★</em>}
        </button>
      ) : <i key={i} />)}
    </div>
  );

  const section = (title: string, list: (OwnedMon | undefined)[], size: number) => {
    const count = list.filter(Boolean).length;
    return (
      <section key={title} className="box card" data-empty={count === 0}>
        <h2>{title}<small>{count ? `${count}/${size}` : 'Empty'}</small></h2>
        {count > 0 && slots(list)}
      </section>
    );
  };

  const inPlace = (location: 'party' | 'box' | 'daycare', container: number, size: number) => {
    const list: (OwnedMon | undefined)[] = Array(size).fill(undefined);
    for (const m of mons) if (save && m.saveId === save.id && m.location === location && (location !== 'box' || m.containerIndex === container)) list[m.slotIndex] = m;
    return Array.from(list);
  };
  const generation = (save?.generation ?? 4) as 1 | 2 | 3 | 4;
  const boxSize = generation < 3 ? 20 : 30;
  const daycare = save ? inPlace('daycare', 0, 2) : [];

  return (
    <div className="boxes">
      <div className="boxes__places">
        <div className="chips">
          <button type="button" aria-pressed={place === HOME} onClick={() => go(HOME)}>HOME · {home.length}</button>
          {shelf.map(s => <button key={s.id} type="button" aria-pressed={place === s.id} onClick={() => go(s.id)}>{gameLabel(s)}</button>)}
        </div>
      </div>

      {(here.length > 0 || save) && (
        <div className="boxes__bar">
          <p>{save ? <><b>{save.trainerName}</b> · {here.length} Pokémon</> : <><b>HOME</b> · {home.length} Pokémon</>}</p>
          {editable && here.length > 0 && <Button onClick={() => setPicked(picked ? null : new Set())}>{picked ? 'Cancel' : 'Select'}</Button>}
          {editable && save && !picked && <Button aria-label="Sort boxes" onClick={() => setSorting(true)}><SortIcon size={18} /></Button>}
        </div>
      )}
      {save && !editable && <p className="boxes__locked">View-only. Moving Pokémon in and out is off for {gameLabel(save)} until it’s been tested on a real save.</p>}

      {save ? (
        <>
          {section('Party', inPlace('party', 0, 6), 6)}
          {daycare.some(Boolean) && section('Day Care', daycare, 2)}
          {Array.from({ length: BOXES[generation] }, (_, b) => section(`Box ${b + 1}`, inPlace('box', b, boxSize), boxSize))}
        </>
      ) : home.length === 0 ? (
        <Empty title="HOME is empty">
          <p>Pokémon you store here stay in the app, out of any game, until you move them into one.</p>
          {shelf[0] && <Button onClick={() => go(shelf[0].id)}>Pick some from {gameLabel(shelf[0])}</Button>}
        </Empty>
      ) : <section className="box card">{slots(home)}</section>}

      {picked && (
        <div className="boxes__picked">
          <button type="button" className="icon-btn" aria-label="Cancel" onClick={() => setPicked(null)}><CloseIcon size={20} /></button>
          <b>{picked.size ? `${picked.size} selected` : 'Tap Pokémon to select'}</b>
          <Button kind="solid" disabled={!picked.size} onClick={() => setMoving(here.filter(m => picked.has(m.id)))}>Move…</Button>
        </div>
      )}
      {open && <MonSheet mon={open} list={here} onClose={() => setOpen(null)} onMove={() => { setMoving([open]); setOpen(null); }} />}
      {moving && <MoveSheet mons={moving} onClose={() => setMoving(null)} onMoved={() => setPicked(null)} />}
      {sorting && (
        <Sheet title="Sort boxes" onClose={() => setSorting(false)}>
          <p className="note">Packs every boxed Pokémon together from Box 1. Your party stays as it is, and a backup is kept.</p>
          <div className="stack">
            <Button className="btn--wide" onClick={() => sort('number')}>By Dex number</Button>
            <Button className="btn--wide" onClick={() => sort('name')}>By name</Button>
            <Button className="btn--wide" onClick={() => sort('level')}>By level</Button>
          </div>
        </Sheet>
      )}
    </div>
  );
}

function MonSheet({ mon, list, onClose, onMove }: { mon: OwnedMon; list: OwnedMon[]; onClose: () => void; onMove: () => void }) {
  const navigate = useNavigate();
  const item = heldItemName(mon);
  const facts = [natureName(mon), item && `holding ${item}`, whereIs(mon)].filter(Boolean).join(' · ');
  return (
    <Sheet title={displayName(mon)} onClose={onClose}>
      <div className="mon-head">
        <MonSprite mon={mon} size={84} />
        <div>
          <p><b>#{dexNo(mon.species)} {mon.isEgg ? 'Egg' : SPECIES[mon.species]}</b> · Lv {mon.level}{mon.isShiny && ' · ★ Shiny'}</p>
          <p>{typesOf(mon.species).map(t => <TypePill key={t} type={t} />)}</p>
          <p className="note">{facts}</p>
        </div>
      </div>
      <div className="stack">
        <Button kind="solid" className="btn--wide" onClick={() => navigate(`/cards/${mon.id}`, { state: { ids: list.map(m => m.id) } })}><CardsIcon size={20} />Show card</Button>
        <Button className="btn--wide" onClick={onMove}><MoveIcon size={20} />Move to…</Button>
        {!mon.isEgg && <Link className="btn btn--soft btn--wide" to={`/dex/${mon.species}`}><DexIcon size={20} />Dex entry</Link>}
      </div>
    </Sheet>
  );
}
