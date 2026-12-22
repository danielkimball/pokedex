/** Small building blocks shared by every screen. */

import { useEffect, useRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { defaultSpriteUrl, monSpriteUrl, spriteUrl } from '../../core/constants/games';
import { SPECIES } from '../../core/constants/species';
import { TYPE_COLOR } from '../../core/constants/type-colors';
import type { OwnedMon } from '../../state/collection';
import { CloseIcon } from './icons';
import './kit.css';

export const EGG_SPRITE = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/egg.png';

function onSpriteError(species: number) {
  return (e: { currentTarget: HTMLImageElement }) => {
    const fallback = defaultSpriteUrl(species);
    if (e.currentTarget.src !== fallback) e.currentTarget.src = fallback;
  };
}

/** A species' sprite from the given game. `shadow` shows only its outline. */
export function Sprite({ species, game, shadow, size = 56 }: { species: number; game?: string | null; shadow?: boolean; size?: number }) {
  return (
    <img
      key={species}
      className={`sprite${shadow ? ' sprite--shadow' : ''}`}
      src={spriteUrl(species, game)}
      alt={SPECIES[species]}
      width={size}
      height={size}
      loading="lazy"
      decoding="async"
      draggable={false}
      onError={onSpriteError(species)}
    />
  );
}

/** One particular Pokémon: right form, shiny or not, or an Egg. */
export function MonSprite({ mon, size = 56 }: { mon: OwnedMon; size?: number }) {
  return (
    <img
      key={mon.id}
      className="sprite"
      src={mon.isEgg ? EGG_SPRITE : monSpriteUrl(mon)}
      alt=""
      width={size}
      height={size}
      loading="lazy"
      decoding="async"
      draggable={false}
      onError={onSpriteError(mon.species)}
    />
  );
}

export function TypePill({ type }: { type: string }) {
  return <span className="type-pill" style={{ background: TYPE_COLOR[type] ?? '#8f98a0' }}>{type}</span>;
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { kind?: 'solid' | 'soft' | 'plain' | 'danger' };
export function Button({ kind = 'soft', className = '', ...rest }: ButtonProps) {
  return <button type="button" className={`btn btn--${kind} ${className}`} {...rest} />;
}

export function Segments<T extends string>({ value, options, onChange, label }: {
  value: T;
  options: readonly { id: T; label: ReactNode }[];
  onChange: (value: T) => void;
  label: string;
}) {
  return (
    <div className="segments" role="group" aria-label={label}>
      {options.map(o => (
        <button key={o.id} type="button" aria-pressed={o.id === value} onClick={() => onChange(o.id)}>{o.label}</button>
      ))}
    </div>
  );
}

export function Progress({ value, max }: { value: number; max: number }) {
  return <div className="progress" aria-hidden><i style={{ width: `${max ? (value / max) * 100 : 0}%` }} /></div>;
}

/** Bottom sheet. Tap outside, swipe down or Escape closes it. */
export function Sheet({ title, onClose, children }: { title: ReactNode; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const drag = useRef<{ y: number; dy: number } | null>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => dialog?.close();
  }, []);

  return createPortal(
    <dialog
      ref={ref}
      className="sheet"
      onCancel={e => { e.preventDefault(); onClose(); }}
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="sheet__panel">
        <header
          className="sheet__head"
          onPointerDown={e => {
            if ((e.target as Element).closest('button')) return;
            drag.current = { y: e.clientY, dy: 0 };
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={e => {
            if (!drag.current) return;
            drag.current.dy = Math.max(0, e.clientY - drag.current.y);
            e.currentTarget.parentElement!.style.transform = `translateY(${drag.current.dy}px)`;
          }}
          onPointerUp={e => {
            const dy = drag.current?.dy ?? 0;
            drag.current = null;
            if (dy > 90) onClose();
            else e.currentTarget.parentElement!.style.transform = '';
          }}
        >
          <h2>{title}</h2>
          <button type="button" className="icon-btn" aria-label="Close" onClick={onClose}><CloseIcon size={20} /></button>
        </header>
        <div className="sheet__body">{children}</div>
      </div>
    </dialog>,
    document.body,
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <svg width="54" height="54" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.3" aria-hidden>
        <circle cx="12" cy="12" r="10.2" /><path d="M1.8 12h6.8M15.4 12h6.8" /><circle cx="12" cy="12" r="3.4" />
      </svg>
      <h3>{title}</h3>
      {children}
    </div>
  );
}
