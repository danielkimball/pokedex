/**
 * App start-up: hydrate the store from IndexedDB, then pull from every linked
 * sync source, and again whenever the tab regains focus.
 */

import { useEffect } from 'react';
import { useAppStore } from '../state/store';
import { getDirectoryRecord } from '../db/directory-store';
import { refreshStore, reindexOldSaves } from '../state/actions/persist';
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
      store().setSync({ connectedDirectory: record.handle.name, lastSyncTime: record.lastScanTime });
      try {
        if (await syncWatchedFolder(false)) store().setSync({ lastSyncTime: Date.now() });
      } catch {
        // Silent: it can be run by hand from the Sync screen.
      }
    }

    async function syncFile() {
      try {
        await syncLinkedFile({ interactive: false });
      } catch {
        // Silent: it can be run by hand from the Sync screen.
      }
    }

    async function init() {
      await refreshStore();
      await reindexOldSaves();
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
