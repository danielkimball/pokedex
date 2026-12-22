/**
 * Write modified save data back to the linked emulator (Delta) file.
 * Uses the File System Access API (createWritable) on Chrome/Edge; elsewhere, or
 * when the linked file belongs to a different save, hands the bytes over as a
 * share/download instead.
 */

import { getSave, markExported } from '../../db/save-store';
import { refreshStore } from './persist';
import { getFileRecord } from '../../db/directory-store';
import { shareOrDownload } from '../../utils/share-file';

export function supportsWriteback(): boolean {
  return typeof FileSystemFileHandle !== 'undefined' &&
    'createWritable' in FileSystemFileHandle.prototype;
}

/**
 * @returns 'written' if the linked file was overwritten, 'downloaded' if the bytes
 *          were shared/downloaded instead, 'cancelled' if the share sheet was closed, 'no-data' if the save no longer exists.
 */
export async function writeBackToLinkedFile(saveId: string): Promise<'written' | 'downloaded' | 'cancelled' | 'no-data'> {
  const save = await getSave(saveId);
  if (!save) return 'no-data';

  if (supportsWriteback()) {
    const linked = await getFileRecord();
    // Only ever overwrite the file this save was imported from — there is one
    // linked file, and the button appears on every save card.
    if (linked && linked.handle.name === save.filename) {
      const permission = (await linked.handle.queryPermission({ mode: 'readwrite' })) === 'granted'
        || (await linked.handle.requestPermission({ mode: 'readwrite' })) === 'granted';
      if (permission) {
        const writable = await linked.handle.createWritable();
        await writable.write(save.rawData);
        await writable.close();
        await markExported(saveId);
        await refreshStore();
        return 'written';
      }
    }
  }

  if (!(await shareOrDownload(save.rawData, save.filename || 'pokemon.sav', 'Save File'))) return 'cancelled';
  await markExported(saveId);
  await refreshStore();
  return 'downloaded';
}
