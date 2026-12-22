/** App state. IndexedDB is the source of truth; `hydrate` mirrors it here after every write. */

import { create } from 'zustand';
import type { Game } from '../core/constants/games';
import type { DiffResult } from '../core/diff/diff-types';
import type { HomePokemonRecord, PokemonRecord, RegistryEntry, SaveRecord } from '../db/schema';

/** A game, or everything ever caught in any of them. */
export type DexScope = Game | 'all';
export type DexShow = 'all' | 'missing' | 'caught';

interface Collection {
  saves: SaveRecord[];
  mons: PokemonRecord[];
  home: HomePokemonRecord[];
  registry: RegistryEntry[];
}

interface AppState extends Collection {
  /** False until the first read of IndexedDB finishes. */
  ready: boolean;
  hydrate: (data: Collection) => void;

  /** The game the dex, hunt list and home screen are about. */
  scope: DexScope;
  setScope: (scope: DexScope) => void;

  dexQuery: string;
  dexShow: DexShow;
  dexGrid: boolean;
  setDex: (change: Partial<Pick<AppState, 'dexQuery' | 'dexShow' | 'dexGrid'>>) => void;

  /** Something is being read or written; the lens pulses. */
  busy: boolean;
  setBusy: (busy: boolean) => void;
  toast: { text: string; bad?: boolean; at: number } | null;
  say: (text: string, bad?: boolean) => void;
  clearToast: () => void;

  lastDiff: DiffResult | null;
  setLastDiff: (diff: DiffResult | null) => void;

  connectedDirectory: string | null;
  lastSyncTime: number | null;
  setSync: (change: Partial<Pick<AppState, 'connectedDirectory' | 'lastSyncTime'>>) => void;
}

const SCOPE_KEY = 'pokedex-game';
const GRID_KEY = 'pokedex-dex-grid';

export const useAppStore = create<AppState>(set => ({
  saves: [],
  mons: [],
  home: [],
  registry: [],
  ready: false,
  hydrate: data => set(state => ({ ...data, ready: true, scope: savedScope() ?? firstGame(data.saves) ?? state.scope })),

  scope: 'HeartGold',
  setScope: scope => {
    localStorage.setItem(SCOPE_KEY, scope);
    set({ scope });
  },

  dexQuery: '',
  dexShow: 'all',
  dexGrid: localStorage.getItem(GRID_KEY) === '1',
  setDex: change => {
    if (change.dexGrid !== undefined) localStorage.setItem(GRID_KEY, change.dexGrid ? '1' : '0');
    set(change);
  },

  busy: false,
  setBusy: busy => set({ busy }),
  toast: null,
  say: (text, bad) => set({ toast: { text, bad, at: Date.now() } }),
  clearToast: () => set({ toast: null }),

  lastDiff: null,
  setLastDiff: lastDiff => set({ lastDiff }),

  connectedDirectory: null,
  lastSyncTime: null,
  setSync: change => set(change),
}));

function savedScope(): DexScope | null {
  return localStorage.getItem(SCOPE_KEY) as DexScope | null;
}

/** Before anything is picked: the newest game there is a save for. */
function firstGame(saves: SaveRecord[]): Game | null {
  const newest = [...saves].sort((a, b) => (b.generation ?? 4) - (a.generation ?? 4) || b.totalPokemon - a.totalPokemon)[0];
  return (newest?.game as Game | undefined) ?? null;
}
