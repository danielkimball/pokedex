/**
 * React hooks for IndexedDB data access.
 */

import { useEffect, useState } from 'react';
import { useAppStore } from '../state/store';
import { getPokemonBySave } from './pokemon-store';
import type { PokemonRecord, SaveRecord } from './schema';

/**
 * Pokémon rows for one save. Keyed on the save record from the store, which is
 * replaced after every import or in-app edit — so the rows reload on their own.
 */
export function useSavePokemon(saveId: string | null) {
  const save = useAppStore(s => (saveId ? s.saves.find(x => x.id === saveId) : undefined));
  const [loaded, setLoaded] = useState<{ save: SaveRecord; pokemon: PokemonRecord[] } | null>(null);

  useEffect(() => {
    if (!save) return;
    let live = true;
    getPokemonBySave(save.id).then(pokemon => {
      if (live) setLoaded({ save, pokemon });
    });
    return () => { live = false; };
  }, [save]);

  const current = loaded && save && loaded.save.id === save.id ? loaded : null;
  return { pokemon: current?.pokemon ?? [], loading: !!save && loaded?.save !== save };
}
