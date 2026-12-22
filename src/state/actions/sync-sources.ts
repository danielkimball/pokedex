/**
 * Local sync sources (Chromium File System Access API): a watched folder of
 * saves and one linked emulator file. Used by app start-up, tab focus, and the
 * Home screen buttons so each flow exists once.
 */

import { getDirectoryRecord, getFileRecord, markScanned } from '../../db/directory-store';
import { getAllSaves } from '../../db/save-store';
import { scanForSaveFiles, getChangedFiles } from '../../core/sync/directory-scanner';
import type { DiffResult } from '../../core/diff/diff-types';
import { importSaveBuffer } from './import-save';

export interface SyncResult {
  scanned: number;
  imported: number;
  errors: string[];
}

/**
 * Import every new or modified save in the watched folder.
 * `interactive` may show a permission prompt (needs a user gesture).
 */
export async function syncWatchedFolder(interactive: boolean): Promise<SyncResult | null> {
  const record = await getDirectoryRecord();
  if (!record) return null;
  const mode = { mode: 'read' as const };
  const perm = interactive
    ? await record.handle.requestPermission(mode)
    : await record.handle.queryPermission(mode);
  if (perm !== 'granted') return null;

  const files = await scanForSaveFiles(record.handle);
  const changed = getChangedFiles(files, await getAllSaves());
  const result: SyncResult = { scanned: files.length, imported: 0, errors: [] };
  for (const info of changed) {
    try {
      const file = await info.handle.getFile();
      await importSaveBuffer(await file.arrayBuffer(), info.name);
      result.imported++;
    } catch (err) {
      result.errors.push(`${info.name}: ${err instanceof Error ? err.message : 'Unknown error'}`);
    }
  }
  await markScanned('watched-dir');
  return result;
}

export type LinkedFileSync =
  | { status: 'none' | 'denied' | 'unchanged' }
  | { status: 'imported'; diff: DiffResult | null };

/**
 * Re-import the linked emulator file. Skips when the file hasn't been modified
 * since the last import, so focusing the tab never re-imports stale bytes over
 * in-app edits (transfers, box sorts) that haven't been written back yet.
 */
export async function syncLinkedFile(opts: { interactive: boolean; force?: boolean }): Promise<LinkedFileSync> {
  const record = await getFileRecord();
  if (!record) return { status: 'none' };
  const mode = { mode: 'read' as const };
  const perm = opts.interactive
    ? await record.handle.requestPermission(mode)
    : await record.handle.queryPermission(mode);
  if (perm !== 'granted') return { status: 'denied' };

  const file = await record.handle.getFile();
  if (!opts.force && file.lastModified <= record.lastScanTime) return { status: 'unchanged' };
  const { diff } = await importSaveBuffer(await file.arrayBuffer(), file.name);
  await markScanned('watched-file');
  return { status: 'imported', diff };
}
