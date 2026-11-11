/**
 * App start-up: hydrate the store from IndexedDB, then pull from every linked
 * sync source, and again whenever the tab regains focus.
 */

import { useEffect } from 'react';
import { useAppStore } from '../state/store';
import { getDirectoryRecord } from '../db/directory-store';
import { refreshStore } from '../state/actions/persist';
import { syncLinkedFile, syncWatchedFolder } from '../state/actions/sync-sources';
import { refreshActiveDropboxGame } from '../state/actions/dropbox-refresh';

const FOCUS_DEBOUNCE_MS = 5000;

export function useInitializeApp() {
  useEffect(() => {
    const store = useAppStore.getState;
    let lastFocusSync = 0;

    async function syncFolder() {
      const record = await getDirectoryRecord();
      if (!record) return;
      store().setConnectedDirectory(record.handle.name);
      store().setLastSyncTime(record.lastScanTime);
      store().setSyncing(true);
      try {
        if (await syncWatchedFolder(false)) store().setLastSyncTime(Date.now());
      } catch {
        // Silent — the user can sync manually from Home.
      } finally {
        store().setSyncing(false);
      }
    }

    async function syncFile() {
      try {
        await syncLinkedFile({ interactive: false });
      } catch {
        // Silent — the user can refresh manually from Home.
      }
    }

    async function init() {
      await refreshStore();
      await syncFolder();
      await syncFile();
    }

    function onVisibility() {
      if (document.visibilityState !== 'visible') return;
      // "Save in Delta → open the Pokédex and it's current."
      refreshActiveDropboxGame();
      const now = Date.now();
      if (now - lastFocusSync < FOCUS_DEBOUNCE_MS) return;
      lastFocusSync = now;
      syncFile();
    }

    init();
    refreshActiveDropboxGame();
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);
}
