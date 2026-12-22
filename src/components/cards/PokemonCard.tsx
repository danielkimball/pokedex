/**
 * One of your Pokémon on a real trading card from its game's era. Frame, art,
 * stage and evolution picture are the card's own; name, HP, attacks and the
 * stat table are printed from the save.
 */

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { scanUrl, type Card } from '../../core/cards/card-index';
import { CARD_H, CARD_W, LAYOUT, lightInk } from '../../core/cards/layout';
import { paintCard } from '../../core/cards/paint';
import { tcgEnergyUrlForGen } from '../../core/constants/energies';
import {
  abilityName, computeStat, displayName, heldItemName, monMoves, natureFactor, natureName, shownStats, STAT_LABEL,
} from '../../core/dex/mon-facts';
import type { OwnedMon } from '../../state/collection';
import { MonSprite } from '../kit/kit';
import { useCard } from './use-card';
import './cards.css';

/** `small` keeps thumbnails light: a third of the pixels, same card. */
export function PokemonCard({ mon, small = false }: { mon: OwnedMon; small?: boolean }) {
  const card = useCard(mon);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [status, setStatus] = useState<{ id: string; state: 'ready' | 'failed' } | null>(null);

  useEffect(() => {
    if (!card) return;
    let live = true;
    paintCard(card).then(
      done => {
        if (!live) return;
        const ctx = canvasRef.current?.getContext('2d');
        if (ctx) {
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(done, 0, 0, ctx.canvas.width, ctx.canvas.height);
        }
        setStatus({ id: card.id, state: 'ready' });
      },
      () => { if (live) setStatus({ id: card.id, state: 'failed' }); },
    );
    return () => { live = false; };
  }, [card]);

  const state = card && status?.id === card.id ? status.state : 'loading';
  if (!card || state === 'failed') return <SpriteCard mon={mon} waiting={!mon.isEgg && state !== 'failed'} />;

  return (
    <div className={`tcg tcg--${card.era}${card.stage > 0 ? ' tcg--evolved' : ''}`} data-state={state}>
      <img className="tcg__scan" src={scanUrl(card, 'low')} alt="" draggable={false} />
      <canvas ref={canvasRef} className="tcg__scan tcg__paint" width={small ? CARD_W * 0.6 : CARD_W} height={small ? CARD_H * 0.6 : CARD_H} aria-hidden />
      <CardInk mon={mon} card={card} />
    </div>
  );
}

const vars = (values: Record<string, number>) => values as CSSProperties;

function CardInk({ mon, card }: { mon: OwnedMon; card: Card }) {
  const layout = LAYOUT[card.era];
  const generation = mon.generation ?? 4;
  const old = generation < 3;
  const moves = monMoves(mon);
  const stats = shownStats(mon);
  const nature = natureName(mon);
  const ability = abilityName(mon);
  const item = heldItemName(mon);
  const note = [
    nature, ability,
    item && `Holding ${item}`,
    `OT ${mon.otName || '?'} ${String(mon.otId & 0xffff).padStart(5, '0')}`,
  ].filter(Boolean).join(' · ');
  const hp = computeStat(mon, 'hp');

  const table = (
    <div className="tcg__stats" style={vars({ '--cols': stats.length })}>
      <span />
      {stats.map(s => (
        <b key={s} className={natureFactor(mon, s) > 1 ? 'is-up' : natureFactor(mon, s) < 1 ? 'is-down' : undefined}>
          {generation === 1 && s === 'spa' ? 'Spc' : STAT_LABEL[s]}
        </b>
      ))}
      <i>{old ? 'DV' : 'IV'}</i>
      {stats.map(s => <em key={s} className={mon.ivs[s] === (old ? 15 : 31) ? 'is-perfect' : undefined}>{mon.ivs[s]}</em>)}
      <i>{old ? 'Exp' : 'EV'}</i>
      {stats.map(s => <em key={s}>{mon.evs[s]}</em>)}
    </div>
  );

  return (
    <div className={['tcg__ink', ...lightInk(card).map(part => `is-white-${part}`)].join(' ')} style={vars({ '--dx': card.dx, '--dy': card.dy })}>
      <div className="tcg__name"><span>{displayName(mon)}</span><small>LV.{mon.level}</small></div>
      <div className="tcg__hp" aria-label={`${hp} HP`}><small>HP</small><span>{hp}</span></div>
      {mon.isShiny && <div className="tcg__shiny" aria-label="Shiny">★</div>}
      <div className="tcg__body" style={vars({ '--top': card.stage > 0 && layout.bubble ? layout.bubble.y + layout.bubble.r : layout.body.y0, '--bottom': CARD_H - layout.textBottom })}>
        <ul className="tcg__moves" style={vars({ '--rows': Math.max(3, moves.length) })}>
          {moves.map(move => (
            <li key={move.id}>
              <img src={tcgEnergyUrlForGen(TCG_TYPE[move.type] ?? move.type, generation)} alt={move.type} draggable={false} />
              <div>
                <b>{move.name}</b>
                <small>{move.type} · {move.kind}{move.accuracy ? ` · ${move.accuracy}%` : ''} · {move.pp} PP</small>
              </div>
              <strong>{move.power || (move.kind === 'Status' ? '' : '—')}</strong>
            </li>
          ))}
        </ul>
        {!layout.foot && table}
        <p className="tcg__note">{note}</p>
      </div>
      {layout.foot && <div className="tcg__foot">{table}</div>}
    </div>
  );
}

/** Steel and Dark have their own energies on the cards from Neo Genesis on. */
const TCG_TYPE: Record<string, string> = { Steel: 'Metal', Dark: 'Darkness' };

/** Stand-in for Eggs, and for cards that can't be downloaded right now. */
function SpriteCard({ mon, waiting }: { mon: OwnedMon; waiting: boolean }) {
  return (
    <div className="tcg tcg--sprite" data-state={waiting ? 'loading' : 'ready'}>
      <div className="tcg__sprite-head">
        <span>{displayName(mon)}</span>
        {!mon.isEgg && <span>HP {computeStat(mon, 'hp')}</span>}
      </div>
      <div className="tcg__sprite-art">
        <MonSprite mon={mon} size={96} />
      </div>
      <ul className="tcg__sprite-moves">
        {mon.isEgg
          ? <li>It will take some time to hatch.</li>
          : monMoves(mon).map(m => <li key={m.id}><b>{m.name}</b><span>{m.power || ''}</span></li>)}
      </ul>
    </div>
  );
}
