/**
 * Persisted File System Access handles: the watched save folder and the single
 * linked emulator file. Both live in the `directories` store under fixed ids.
 */

import { getDB, type DirectoryRecord, type FileRecord } from './schema';

const DIR_ID = 'watched-dir';
const FILE_ID = 'watched-file';

export async function saveDirectoryHandle(handle: FileSystemDirectoryHandle): Promise<void> {
  const db = await getDB();
  await db.put('directories', { id: DIR_ID, handle, lastScanTime: Date.now() });
}

export async function getDirectoryRecord(): Promise<DirectoryRecord | null> {
  const db = await getDB();
  return ((await db.get('directories', DIR_ID)) as DirectoryRecord | undefined) ?? null;
}

export async function clearDirectoryHandle(): Promise<void> {
  const db = await getDB();
  await db.delete('directories', DIR_ID);
}

/** Linking stamps `lastScanTime` 0 so the first sync always imports. */
export async function saveFileHandle(handle: FileSystemFileHandle): Promise<void> {
  const db = await getDB();
  await db.put('directories', { id: FILE_ID, handle, lastScanTime: 0 });
}

export async function getFileRecord(): Promise<FileRecord | null> {
  const db = await getDB();
  return ((await db.get('directories', FILE_ID)) as FileRecord | undefined) ?? null;
}

export async function clearFileHandle(): Promise<void> {
  const db = await getDB();
  await db.delete('directories', FILE_ID);
}

/** Stamp a record as scanned now. */
export async function markScanned(id: typeof DIR_ID | typeof FILE_ID): Promise<void> {
  const db = await getDB();
  const record = await db.get('directories', id);
  if (record) await db.put('directories', { ...record, lastScanTime: Date.now() });
}
