/**
 * Backup CRUD operations.
 * Auto-backups are created before any save file modification (box sort, transfers).
 * Keeps the last 10 backups per save to prevent unbounded storage growth.
 */

import { getDB, type BackupRecord, type SaveRecord } from './schema';
import { shareOrDownload } from '../utils/share-file';

const MAX_BACKUPS_PER_SAVE = 10;

/** Build a backup of a save as it is now; `commit` stores it with the edit it protects. */
export function backupOf(save: SaveRecord, reason: string): BackupRecord {
  return {
    id: crypto.randomUUID(),
    saveId: save.id,
    timestamp: Date.now(),
    reason,
    trainerName: save.trainerName,
    gameVersion: save.game ?? save.gameVersion,
    rawData: save.rawData,
  };
}

/**
 * List all backups for a save, newest first.
 */
export async function listBackups(saveId: string): Promise<Omit<BackupRecord, 'rawData'>[]> {
  const db = await getDB();
  const all = await db.getAllFromIndex('backups', 'by-save', saveId);
  // Sort newest first, return without rawData to save memory
  return all
    .sort((a, b) => b.timestamp - a.timestamp)
    .map(({ rawData, ...rest }) => (void rawData, rest));
}

/**
 * Get a single backup including its raw data.
 */
export async function getBackup(backupId: string): Promise<BackupRecord | undefined> {
  const db = await getDB();
  return db.get('backups', backupId);
}

/**
 * Delete a single backup.
 */
export async function deleteBackup(backupId: string): Promise<void> {
  const db = await getDB();
  await db.delete('backups', backupId);
}

/**
 * Keep only the newest MAX_BACKUPS_PER_SAVE backups for a save.
 */
export async function pruneBackups(saveId: string): Promise<void> {
  const db = await getDB();
  const all = await db.getAllFromIndex('backups', 'by-save', saveId);
  if (all.length <= MAX_BACKUPS_PER_SAVE) return;

  // Sort newest first, delete the rest
  all.sort((a, b) => b.timestamp - a.timestamp);
  const toDelete = all.slice(MAX_BACKUPS_PER_SAVE);

  if (toDelete.length === 0) return;
  const tx = db.transaction('backups', 'readwrite');
  await Promise.all([...toDelete.map(b => tx.store.delete(b.id)), tx.done]);
}

/**
 * Download a backup as a .sav file.
 */
export async function downloadBackup(backupId: string): Promise<void> {
  const backup = await getBackup(backupId);
  if (!backup) throw new Error('Backup not found');
  const stamp = new Date(backup.timestamp).toISOString().slice(0, 19).replace(/[:-]/g, '');
  await shareOrDownload(backup.rawData, `backup_${backup.trainerName}_${stamp}.sav`, 'Pokemon Save Backup');
}
