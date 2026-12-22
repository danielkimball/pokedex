/** A card as it sits in the binder, with a caption. */

import { memo, type MouseEvent } from 'react';
import { displayName } from '../../core/dex/mon-facts';
import type { OwnedMon } from '../../state/collection';
import { PokemonCard } from './PokemonCard';
import { useCard } from './use-card';
import './binder.css';

export const BinderCard = memo(function BinderCard({ mon, onOpen }: { mon: OwnedMon; onOpen: (e: MouseEvent, id: string) => void }) {
  const card = useCard(mon);
  return (
    <button type="button" className="binder__slot" onClick={e => onOpen(e, mon.id)}>
      <span className="binder__card" data-holo={card?.holo || mon.isShiny || undefined}>
        <PokemonCard mon={mon} small />
      </span>
      <span className="binder__name">{displayName(mon)}{mon.isShiny && <em aria-label="Shiny"> ★</em>}</span>
      {!mon.isEgg && <small>Lv {mon.level}</small>}
    </button>
  );
});
