/**
 * Backup CRUD operations.
 * Auto-backups are created before any save file modification (box sort, transfers).
 * Keeps the last 10 backups per save to prevent unbounded storage growth.
 */

import { getDB, type BackupRecord } from './schema';
import { shareOrDownload } from '../utils/share-file';

const MAX_BACKUPS_PER_SAVE = 10;

function generateId(): string {
  return crypto.randomUUID();
}

/**
 * Create a backup of a save file's raw data before modification.
 */
export async function createBackup(
  saveId: string,
  rawData: ArrayBuffer,
  reason: string,
  trainerName: string,
  gameVersion: string,
): Promise<BackupRecord> {
  const db = await getDB();
  const record: BackupRecord = {
    id: generateId(),
    saveId,
    timestamp: Date.now(),
    reason,
    trainerName,
    gameVersion,
    rawData,
  };
  await db.put('backups', record);

  // Prune old backups beyond the limit
  await pruneBackups(saveId);

  return record;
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
async function getBackup(backupId: string): Promise<BackupRecord | undefined> {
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
async function pruneBackups(saveId: string): Promise<void> {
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

/**
 * Restore a backup: replaces the save's raw data with the backup's data and re-parses everything.
 */
export async function restoreBackup(backupId: string): Promise<void> {
  const backup = await getBackup(backupId);
  if (!backup) throw new Error('Backup not found');

  const { getSave } = await import('./save-store');
  const { applySaveEdit } = await import('../state/actions/persist');
  const current = await getSave(backup.saveId);
  if (!current) throw new Error('The save this backup belongs to no longer exists');

  // Back up the current state first so a restore can itself be undone.
  await createBackup(backup.saveId, current.rawData, 'pre-restore', current.trainerName, current.gameVersion);
  await applySaveEdit(current, backup.rawData);
}
