/**
 * Diff snapshots. Written by `persistSave` (save-store.ts).
 */

import { getDB, type SnapshotRecord } from './schema';

export async function getLatestSnapshot(saveId: string): Promise<SnapshotRecord | undefined> {
  const db = await getDB();
  const all = await db.getAllFromIndex('snapshots', 'by-save', saveId);
  return all.reduce<SnapshotRecord | undefined>((latest, s) => (!latest || s.timestamp > latest.timestamp ? s : latest), undefined);
}
