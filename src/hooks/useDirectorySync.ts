/**
 * Watched-folder sync via the File System Access API (Chrome/Edge only).
 */

import { useCallback } from 'react';
import { useAppStore } from '../state/store';
import { saveDirectoryHandle, clearDirectoryHandle } from '../db/directory-store';
import { syncWatchedFolder, type SyncResult } from '../state/actions/sync-sources';

export type { SyncResult };

export function useDirectorySync() {
  const isSupported = useAppStore(s => s.syncSupported);
  const connectedDirectory = useAppStore(s => s.connectedDirectory);
  const syncing = useAppStore(s => s.syncing);
  const lastSyncTime = useAppStore(s => s.lastSyncTime);

  /** Open a directory picker and remember the folder. */
  const pickDirectory = useCallback(async (): Promise<boolean> => {
    if (!isSupported) return false;
    try {
      const dirHandle = await window.showDirectoryPicker({ mode: 'read' });
      await saveDirectoryHandle(dirHandle);
      useAppStore.getState().setConnectedDirectory(dirHandle.name);
      return true;
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return false;
      throw err;
    }
  }, [isSupported]);

  /** Re-request permission (needed after reload), then import changed files. */
  const syncNow = useCallback(async (): Promise<SyncResult> => {
    const state = useAppStore.getState();
    state.setSyncing(true);
    state.setImportError(null);
    try {
      const result = await syncWatchedFolder(true);
      if (!result) {
        state.setConnectedDirectory(null);
        return { scanned: 0, imported: 0, errors: ['Directory access denied. Please re-link the folder.'] };
      }
      state.setLastSyncTime(Date.now());
      return result;
    } catch (err) {
      return { scanned: 0, imported: 0, errors: [err instanceof Error ? err.message : 'Sync failed'] };
    } finally {
      state.setSyncing(false);
    }
  }, []);

  const disconnectDirectory = useCallback(async () => {
    await clearDirectoryHandle();
    useAppStore.getState().setConnectedDirectory(null);
    useAppStore.getState().setLastSyncTime(null);
  }, []);

  return { isSupported, connectedDirectory, syncing, lastSyncTime, pickDirectory, syncNow, disconnectDirectory };
}
