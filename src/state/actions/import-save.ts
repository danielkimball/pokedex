/**
 * Save file import action.
 * Reads a .sav/.dsv from any generation, stores it, and refreshes the app.
 * Gen 4 saves are also compared with the last import.
 */

import type { PokemonLocation } from '../../core/parser/save-file';
import type { Pokemon } from '../../core/parser/pokemon-parser';
import { diffSnapshots } from '../../core/diff/diff-engine';
import { backupOf, pruneBackups } from '../../db/backup-store';
import { indexSave } from '../../db/save-records';
import { commit, getAllSaves } from '../../db/save-store';
import { getLatestSnapshot } from '../../db/snapshot-store';
import type { PokemonRecord } from '../../db/schema';
import type { DiffResult } from '../../core/diff/diff-types';
import { useAppStore } from '../store';
import { exclusive, refreshStore } from './persist';

/** The save here has moves the emulator hasn't got yet; importing over it would undo them. */
export class UnsavedEditsError extends Error {
  readonly game: string;
  constructor(game: string) {
    super(`You moved Pokémon in ${game} but haven’t put that save back in your emulator yet.`);
    this.game = game;
  }
}

export interface ImportOptions {
  /** Replace the save even if it holds edits that were never exported. */
  discardEdits?: boolean;
}

export interface ImportResult {
  saveId: string;
  diff: DiffResult | null;
}

export async function importSaveFile(file: File, options?: ImportOptions): Promise<ImportResult> {
  return importSaveBuffer(await file.arrayBuffer(), file.name, options);
}

/** Import a save from raw bytes. Shared by manual import and every sync source. */
export function importSaveBuffer(buffer: ArrayBuffer, filename: string, options: ImportOptions = {}): Promise<ImportResult> {
  return exclusive(async () => {
    const store = useAppStore.getState();
    store.setBusy(true);
    try {
      const result = await runImport(buffer, filename, options);
      if (result.diff) store.setLastDiff(result.diff);
      await refreshStore();
      return result;
    } finally {
      store.setBusy(false);
    }
  });
}

function sameBytes(a: ArrayBuffer, b: ArrayBuffer): boolean {
  if (a.byteLength !== b.byteLength) return false;
  const x = new Uint8Array(a);
  const y = new Uint8Array(b);
  return x.every((byte, i) => byte === y[i]);
}

async function runImport(buffer: ArrayBuffer, filename: string, { discardEdits }: ImportOptions): Promise<ImportResult> {
  const first = indexSave(buffer, filename, { id: crypto.randomUUID() });
  // Same trainer and game = same save. Read IndexedDB rather than the store,
  // which may not be filled yet when a sync runs at start-up.
  const existing = (await getAllSaves()).find(s =>
    s.trainerId === first.save.trainerId && s.secretId === first.save.secretId && s.gameVersion === first.save.gameVersion &&
    // Red and Blue share a layout, so two saves with the same ID could be either.
    (first.save.generation === 4 || s.game === first.save.game));
  if (!existing) {
    await commit({ saves: [{ save: first.save, mons: first.mons }] });
    return { saveId: first.save.id, diff: null };
  }
  if (sameBytes(existing.rawData, buffer)) return { saveId: existing.id, diff: null };
  if (existing.editedAt && !discardEdits) throw new UnsavedEditsError(existing.game ?? existing.gameVersion);

  const { save, mons, parsed } = indexSave(buffer, filename, { id: existing.id });
  let diff: DiffResult | null = null;
  const previous = parsed && (await getLatestSnapshot(existing.id));
  if (parsed && previous) {
    diff = diffSnapshots(previous.pokemonData.map(snapshotLocation), parsed.allPokemon, save.trainerId, save.secretId);
  }
  await commit({ saves: [{ save, mons, basedOn: existing }], backups: [backupOf(existing, existing.editedAt ? 'Edited here, before reading a file' : 'Before reading a newer save')] });
  await pruneBackups(save.id);
  return { saveId: save.id, diff };
}

/** Rebuild just enough of a parsed Pokémon from a stored row for the diff engine. */
function snapshotLocation(pr: PokemonRecord): PokemonLocation {
  const pokemon = {
    pid: pr.pid,
    otId: pr.otId,
    otSid: pr.otSid,
    otIdPublic: pr.otId & 0xFFFF,
    species: pr.species,
    nickname: pr.nickname,
    isShiny: pr.isShiny,
    isEgg: pr.isEgg,
    nature: pr.nature,
    ability: pr.ability,
    heldItem: pr.heldItem,
    form: pr.form ?? 0,
    gender: pr.gender ?? 2,
    battleStats: pr.level
      ? { level: pr.level, status: 0, capsule: 0, currentHp: 0, maxHp: 0, atk: 0, def: 0, spe: 0, spa: 0, spd: 0 }
      : undefined,
  } as Partial<Pokemon> as Pokemon;
  return { pokemon, location: pr.location, containerIndex: pr.containerIndex, slotIndex: pr.slotIndex };
}
