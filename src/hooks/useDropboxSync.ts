import { useState, useCallback, useEffect } from 'react';
import {
  getDropboxAppKey,
  setDropboxAppKey as storeAppKey,
  clearDropboxAppKey,
  isDropboxConnected,
  startDropboxAuth,
  handleDropboxRedirect,
  disconnectDropbox,
  findDeltaSaves,
  downloadFile,
  type DeltaGameSave,
} from '../services/dropbox';
import { detectSpecificGame } from '../core/parser/save-detector';
import { parseSaveFile } from '../core/parser/save-file';
import { detectGeneration, parseLegacySave } from '../core/parser/detect-any';
import { importDropboxGame, refreshActiveDropboxGame } from '../state/actions/dropbox-refresh';

interface DropboxSyncState {
  appKey: string | null;
  connected: boolean;
  games: DeltaGameSave[];
  scanning: boolean;
  /** True while identifying game versions (downloading + parsing) */
  identifying: boolean;
  importing: boolean;
  importingHash: string | null;
  lastScanTime: number | null;
  error: string | null;
}

const IDLE = {
  games: [],
  scanning: false,
  identifying: false,
  importing: false,
  importingHash: null,
  lastScanTime: null,
  error: null,
} satisfies Partial<DropboxSyncState>;

/** Name the game inside a downloaded save, using the same parsers as import. */
function identify(buffer: ArrayBuffer): Pick<DeltaGameSave, 'gameVersion' | 'gameName' | 'debugInfo'> {
  const data = new Uint8Array(buffer);
  const kb = `${(data.length / 1024).toFixed(0)} KB`;
  try {
    const gen = detectGeneration(data);
    if (gen === 4) {
      const parsed = parseSaveFile(buffer);
      const game = detectSpecificGame(
        parsed.version,
        parsed.trainer.trainerId,
        parsed.trainer.secretId,
        parsed.allPokemon.map(l => ({ originGame: l.pokemon.originGame, otId: l.pokemon.otId, otSid: l.pokemon.otSid })),
      );
      return { gameVersion: parsed.version, gameName: game, debugInfo: `${kb}, ${game}, ${parsed.totalPokemon} Pokémon` };
    }
    if (gen) {
      const legacy = parseLegacySave(buffer, '');
      if (legacy) return { gameVersion: legacy.family, gameName: legacy.game, debugInfo: `${kb}, ${legacy.game}, ${legacy.mons.length} Pokémon` };
    }
  } catch (err) {
    return { gameVersion: 'unknown', gameName: null, debugInfo: `${kb}, parse failed: ${err instanceof Error ? err.message : err}` };
  }
  const header = Array.from(data.slice(0, 16), b => b.toString(16).padStart(2, '0')).join(' ');
  return { gameVersion: 'unknown', gameName: null, debugInfo: `${kb}, header: ${header}` };
}

export function useDropboxSync() {
  const [state, setState] = useState<DropboxSyncState>(() => ({
    appKey: getDropboxAppKey(),
    connected: isDropboxConnected(),
    ...IDLE,
  }));

  const fail = (fallback: string) => (err: unknown) =>
    setState(s => ({ ...s, scanning: false, importing: false, importingHash: null, error: err instanceof Error ? err.message : fallback }));

  /** Download each save to name the game. Runs in the background after a scan. */
  const identifyGames = useCallback(async (games: DeltaGameSave[]) => {
    setState(s => ({ ...s, identifying: true }));
    for (const game of games) {
      let update: Partial<DeltaGameSave>;
      try {
        const buffer = await downloadFile(game.file);
        update = { ...identify(buffer), fileSize: buffer.byteLength };
      } catch (err) {
        update = { gameVersion: 'error', gameName: null, fileSize: null, debugInfo: err instanceof Error ? err.message : 'download failed' };
      }
      setState(s => ({ ...s, games: s.games.map(g => (g.gameHash === game.gameHash ? { ...g, ...update } : g)) }));
    }
    setState(s => ({ ...s, identifying: false }));
  }, []);

  const scan = useCallback(async () => {
    setState(s => ({ ...s, scanning: true, error: null }));
    try {
      const games = await findDeltaSaves();
      setState(s => ({ ...s, games, scanning: false, lastScanTime: Date.now() }));
      identifyGames(games);
    } catch (err) {
      fail('Failed to scan Dropbox')(err);
    }
  }, [identifyGames]);

  // Returning from the OAuth redirect: finish the token exchange, then scan.
  useEffect(() => {
    handleDropboxRedirect().then(wasRedirect => {
      if (!wasRedirect || !isDropboxConnected()) return;
      setState(s => ({ ...s, connected: true }));
      scan();
    }, fail('Dropbox sign-in failed'));
  }, [scan]);

  const setAppKey = useCallback((key: string) => {
    storeAppKey(key);
    setState(s => ({ ...s, appKey: key, error: null }));
  }, []);

  const removeAppKey = useCallback(() => {
    clearDropboxAppKey();
    setState({ appKey: null, connected: false, ...IDLE });
  }, []);

  const connect = useCallback(async () => {
    setState(s => ({ ...s, error: null }));
    await startDropboxAuth().catch(fail('Connection failed'));
  }, []);

  const disconnect = useCallback(() => {
    disconnectDropbox();
    setState(s => ({ ...s, connected: false, games: [], lastScanTime: null, error: null }));
  }, []);

  /** Import a save and make it the active (auto-refreshed) game. */
  const importGame = useCallback(async (game: DeltaGameSave): Promise<boolean> => {
    setState(s => ({ ...s, importing: true, importingHash: game.gameHash, error: null }));
    try {
      await importDropboxGame(game);
      setState(s => ({ ...s, importing: false, importingHash: null }));
      return true;
    } catch (err) {
      fail('Failed to import save')(err);
      return false;
    }
  }, []);

  /** Re-download the active game now, even if Dropbox reports no change. */
  const refreshGame = useCallback(async (gameHash: string): Promise<boolean> => {
    setState(s => ({ ...s, importing: true, importingHash: gameHash, error: null }));
    try {
      await refreshActiveDropboxGame({ force: true });
      setState(s => ({ ...s, importing: false, importingHash: null, lastScanTime: Date.now() }));
      return true;
    } catch (err) {
      fail('Failed to refresh save')(err);
      return false;
    }
  }, []);

  return { ...state, setAppKey, removeAppKey, connect, disconnect, scan, importGame, refreshGame };
}
