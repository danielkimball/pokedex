/**
 * Global application state using Zustand.
 */

import { create } from 'zustand';
import type { SaveRecord, RegistryEntry } from '../db/schema';
import type { DiffResult } from '../core/diff/diff-types';

export type DexVersion = 'all' | 'heartgold' | 'soulsilver' | 'diamond' | 'pearl' | 'platinum';
export type DexSort = 'number' | 'name' | 'level-desc' | 'level-asc' | 'type';
export type DexShow = 'all' | 'caught' | 'uncaught';
export type DexView = 'list' | 'card';

interface AppState {
  saves: SaveRecord[];

  // Pokedex registry (species ever seen in any imported save)
  registryMap: Map<number, RegistryEntry>;
  caughtCount: number;

  // Import state
  importing: boolean;
  importError: string | null;
  lastDiffResult: DiffResult | null;

  // Dex list UI
  searchQuery: string;
  dexSort: DexSort;
  dexShow: DexShow;
  dexVersion: DexVersion;
  dexView: DexView;           // list (rows) vs card (3-col TCG grid)
  dexGen: number | null;      // National Dex generation slice (1-4), null = all
  dexSaveId: string | null;   // focus on a single imported save, null = all
  /** Story-guide id from progression-registry (e.g. "Platinum"); null = National Dex list. */
  dexProgression: string | null;

  // Directory sync state
  syncSupported: boolean;
  connectedDirectory: string | null;
  syncing: boolean;
  lastSyncTime: number | null;

  setSaves: (saves: SaveRecord[]) => void;
  setRegistry: (entries: RegistryEntry[]) => void;
  setImporting: (importing: boolean) => void;
  setImportError: (error: string | null) => void;
  setLastDiffResult: (result: DiffResult | null) => void;
  setSearchQuery: (query: string) => void;
  setDexSort: (sort: DexSort) => void;
  setDexShow: (show: DexShow) => void;
  setDexVersion: (version: DexVersion) => void;
  setDexView: (view: DexView) => void;
  setDexGen: (gen: number | null) => void;
  setDexSaveId: (id: string | null) => void;
  setDexProgression: (progression: string | null) => void;
  setConnectedDirectory: (name: string | null) => void;
  setSyncing: (syncing: boolean) => void;
  setLastSyncTime: (time: number | null) => void;
}

export const useAppStore = create<AppState>((set) => ({
  saves: [],
  registryMap: new Map(),
  caughtCount: 0,
  importing: false,
  importError: null,
  lastDiffResult: null,
  searchQuery: '',
  dexSort: 'number',
  dexShow: 'all',
  dexVersion: 'all',
  dexView: 'list',
  dexGen: null,
  dexSaveId: null,
  dexProgression: null,
  syncSupported: typeof window !== 'undefined' && 'showDirectoryPicker' in window,
  connectedDirectory: null,
  syncing: false,
  lastSyncTime: null,

  setSaves: (saves) => set({ saves }),
  setRegistry: (entries) => {
    const registryMap = new Map(entries.map(e => [e.species, e]));
    let caughtCount = 0;
    for (const e of entries) if (e.caught) caughtCount++;
    set({ registryMap, caughtCount });
  },
  setImporting: (importing) => set({ importing }),
  setImportError: (importError) => set({ importError }),
  setLastDiffResult: (lastDiffResult) => set({ lastDiffResult }),
  setSearchQuery: (searchQuery) => set({ searchQuery }),
  setDexSort: (dexSort) => set({ dexSort }),
  setDexShow: (dexShow) => set({ dexShow }),
  setDexVersion: (dexVersion) => set({ dexVersion }),
  setDexView: (dexView) => set({ dexView }),
  setDexGen: (dexGen) => set({ dexGen }),
  setDexSaveId: (dexSaveId) => set({ dexSaveId }),
  setDexProgression: (dexProgression) => set({ dexProgression }),
  setConnectedDirectory: (connectedDirectory) => set({ connectedDirectory }),
  setSyncing: (syncing) => set({ syncing }),
  setLastSyncTime: (lastSyncTime) => set({ lastSyncTime }),
}));
