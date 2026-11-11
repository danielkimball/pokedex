/**
 * The "active" Dropbox-linked Delta save and pulling it into the app.
 *
 * Goal: the user saves in Delta on their phone (Delta syncs to Dropbox), then
 * opens/returns to the Pokédex PWA and it silently pulls the latest save — no
 * manual scan, re-upload, or app restart. `refreshActiveDropboxGame` is wired
 * into the app's focus handler; the Home screen's buttons use the same code.
 */

import { isDropboxConnected, findDeltaSaves, downloadFile, type DeltaGameSave } from '../../services/dropbox';
import { importSaveBuffer } from './import-save';

const HASH_KEY = 'pokedex-active-dropbox-game-hash';
const NAME_KEY = 'pokedex-active-dropbox-game-name';
const LAST_MODIFIED_KEY = 'pokedex-active-dropbox-last-modified';

export function getActiveDropboxGame(): { hash: string | null; name: string } {
  return { hash: localStorage.getItem(HASH_KEY), name: localStorage.getItem(NAME_KEY) ?? '' };
}

export function clearActiveDropboxGame(): void {
  for (const key of [HASH_KEY, NAME_KEY, LAST_MODIFIED_KEY]) localStorage.removeItem(key);
}

/**
 * Download + import one Delta save and make it the active game. Records the
 * Dropbox modified time so the next focus refresh can skip an unchanged file.
 */
export async function importDropboxGame(game: DeltaGameSave): Promise<void> {
  const active = getActiveDropboxGame();
  const name = game.gameName ?? (active.hash === game.gameHash && active.name ? active.name : game.file.name);
  await importSaveBuffer(await downloadFile(game.file), name);
  localStorage.setItem(HASH_KEY, game.gameHash);
  localStorage.setItem(NAME_KEY, name);
  if (game.file.modified) localStorage.setItem(LAST_MODIFIED_KEY, game.file.modified);
}

let inFlight = false;
let lastAttempt = 0;

/**
 * Pull the latest version of the active Dropbox save.
 * Automatic (focus) calls are debounced and skip the download when Dropbox
 * reports the same modified time as the last import; `force` does neither.
 */
export async function refreshActiveDropboxGame(opts: { force?: boolean } = {}): Promise<'skipped' | 'unchanged' | 'updated'> {
  if (!isDropboxConnected()) return 'skipped';
  const { hash } = getActiveDropboxGame();
  if (!hash) return 'skipped';

  const now = Date.now();
  if (inFlight || (!opts.force && now - lastAttempt < 15000)) return 'skipped';
  inFlight = true;
  lastAttempt = now;

  try {
    const game = (await findDeltaSaves()).find(g => g.gameHash === hash);
    if (!game) throw new Error('The active game is no longer in Dropbox. Try re-scanning.');
    if (!opts.force && game.file.modified && game.file.modified === localStorage.getItem(LAST_MODIFIED_KEY)) {
      return 'unchanged';
    }
    await importDropboxGame(game);
    return 'updated';
  } catch (err) {
    if (opts.force) throw err;
    return 'skipped';
  } finally {
    inFlight = false;
  }
}
