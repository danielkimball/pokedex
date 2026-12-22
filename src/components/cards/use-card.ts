import { useEffect, useState } from 'react';
import { cardFor, cardsFor, type Card } from '../../core/cards/card-index';
import { chooseCard } from '../../core/cards/choice';
import type { OwnedMon } from '../../state/collection';

/** Bumped when the player picks other artwork, so every place showing that card follows. */
const watchers = new Set<() => void>();

/** Every card a Pokémon could be on. Empty while loading, and for Eggs. */
export function useCards(mon: OwnedMon | null): { cards: Card[]; card: Card | null; pick: (card: Card) => void } {
  const [found, setFound] = useState<{ key: string; cards: Card[] }>({ key: '', cards: [] });
  const [, redraw] = useState(0);
  const key = mon && !mon.isEgg ? `${mon.species}:${mon.game}:${mon.generation}` : '';

  useEffect(() => {
    const watcher = () => redraw(n => n + 1);
    watchers.add(watcher);
    return () => { watchers.delete(watcher); };
  }, []);

  useEffect(() => {
    if (!key) return;
    let live = true;
    const [species, game, generation] = key.split(':');
    cardsFor(Number(species), game, Number(generation) || 4).then(cards => {
      if (live) setFound({ key, cards });
    }, () => undefined);
    return () => { live = false; };
  }, [key]);

  const cards = key && found.key === key ? found.cards : [];
  return {
    cards,
    card: mon ? cardFor(cards, mon) : null,
    pick: card => {
      if (!mon) return;
      chooseCard(mon, card.id);
      watchers.forEach(w => w());
    },
  };
}

export const useCard = (mon: OwnedMon | null) => useCards(mon).card;
