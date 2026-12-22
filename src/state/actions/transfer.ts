/** Move Pokémon between saves and HOME. */

import { pk3ToPk4 } from '../../core/converter/pk3-to-pk4';
import { recordToPokemon } from '../../core/converter/record-to-pokemon';
import { readPk3 } from '../../core/parser/gen3-parser';
import { parsePokemon } from '../../core/parser/pokemon-parser';
import { SPECIES } from '../../core/constants/species';
import { addToSave, rearrangeBoxes, takeFromSave } from '../../core/transfer/move-in-save';
import { arriveIssue, canEditFamily, formatOf, leaveIssue } from '../../core/transfer/move-rules';
import { serializePokemonStored } from '../../core/writer/pokemon-writer';
import { backupOf, pruneBackups } from '../../db/backup-store';
import { getAllHomePokemon } from '../../db/home-store';
import { getAllPokemon } from '../../db/pokemon-store';
import { commit, getSave, type SaveChange } from '../../db/save-store';
import type { BackupRecord, HomePokemonRecord, PokemonRecord, SaveRecord } from '../../db/schema';
import { editedSave, exclusive, refreshStore } from './persist';

export const HOME = 'home';
/** `'home'` or a save id. */
export type Place = string;

/** Facts the rules and box sorting need, read from stored bytes of either format. */
function read(stored: Uint8Array): { species: number; isEgg: boolean; form?: number } {
  const mon = stored.length === 136 ? parsePokemon(stored) : readPk3(stored);
  if (!mon) throw new Error('That Pokémon’s data couldn’t be read.');
  return mon;
}
const isEgg = (stored: Uint8Array) => read(stored).isEgg;

const toBase64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const fromBase64 = (text: string) => Uint8Array.from(atob(text), c => c.charCodeAt(0));

function homeBytes(record: HomePokemonRecord): Uint8Array {
  if (record.raw) return fromBase64(record.raw);
  // Deposited by an older version of this app, which kept no raw bytes.
  return serializePokemonStored(recordToPokemon(record, { includeBattleStats: false }));
}

function toHome(mon: PokemonRecord, stored: Uint8Array, save: SaveRecord): HomePokemonRecord {
  const { saveId, location, containerIndex, slotIndex, ...rest } = mon;
  void location; void containerIndex; void slotIndex;
  return {
    ...rest,
    id: crypto.randomUUID(),
    sourceSaveId: saveId,
    sourceGameVersion: save.gameVersion,
    depositedAt: Date.now(),
    raw: toBase64(stored),
  };
}

async function editableSave(id: string): Promise<SaveRecord> {
  const save = await getSave(id);
  if (!save) throw new Error('That save is no longer here.');
  if (!canEditFamily(save.gameVersion)) {
    throw new Error(`Moving Pokémon isn’t available for ${save.game ?? save.gameVersion} yet.`);
  }
  return save;
}

/**
 * Move Pokémon from one place to another. Everything is worked out in memory and
 * checked, then written in one transaction together with a backup of each save.
 */
export function moveMons(ids: string[], from: Place, to: Place, startBox = 0): Promise<void> {
  return exclusive(async () => {
    if (from === to || ids.length === 0) return;
    const source = from === HOME ? null : await editableSave(from);
    const target = to === HOME ? null : await editableSave(to);

    const all: (HomePokemonRecord | PokemonRecord)[] = source ? await getAllPokemon() : await getAllHomePokemon();
    const mons = ids.map(id => {
      const mon = all.find(m => m.id === id);
      if (!mon) throw new Error('That Pokémon has moved. Try again.');
      const issue = leaveIssue(mon) ?? (target && arriveIssue(mon, target.gameVersion));
      if (issue) throw new Error(`${mon.nickname || SPECIES[mon.species]}: ${issue}`);
      return mon;
    });

    const saves: SaveChange[] = [];
    const backups: BackupRecord[] = [];
    let bytes: Uint8Array[];
    if (source) {
      const refs = (mons as PokemonRecord[]).map(m => ({
        location: m.location === 'party' ? ('party' as const) : ('box' as const),
        box: m.containerIndex,
        slot: m.slotIndex,
      }));
      const result = takeFromSave(source.rawData, refs, isEgg);
      bytes = result.taken;
      bytes.forEach((stored, i) => {
        if (read(stored).species !== mons[i].species) throw new Error('That Pokémon has moved. Try again.');
      });
      saves.push(editedSave(source, result.raw));
      backups.push(backupOf(source, `Before moving ${describe(mons)} out`));
    } else {
      bytes = (mons as HomePokemonRecord[]).map(homeBytes);
    }

    if (target) {
      const targetFormat = formatOf(target.generation);
      const arriving = bytes.map(stored =>
        stored.length === 80 && targetFormat === 'pk4' ? pk3ToPk4(stored, target.gameVersion) : stored);
      saves.push(editedSave(target, addToSave(target.rawData, arriving, startBox)));
      backups.push(backupOf(target, `Before moving ${describe(mons)} in`));
    }

    await commit({
      saves,
      backups,
      homeRemove: source ? [] : ids,
      homeAdd: target ? [] : (mons as PokemonRecord[]).map((m, i) => toHome(m, bytes[i], source!)),
    });
    for (const { save } of saves) await pruneBackups(save.id);
    await refreshStore();
  });
}

function describe(mons: { species: number }[]): string {
  return mons.length === 1 ? SPECIES[mons[0].species] : `${mons.length} Pokémon`;
}

export type BoxSort = 'number' | 'name' | 'level';

/** Sort a save's boxes, packed from Box 1. The party is left alone. */
export function sortBoxes(saveId: string, by: BoxSort): Promise<void> {
  return exclusive(async () => {
    const save = await editableSave(saveId);
    const facts = new Map<string, { species: number; level: number }>();
    for (const m of await getAllPokemon()) if (m.saveId === saveId) facts.set(key(m.species, m.pid), m);
    const lookup = (stored: Uint8Array) => {
      const { species } = read(stored);
      const pid = new DataView(stored.buffer, stored.byteOffset).getUint32(0, true);
      return { species, level: facts.get(key(species, pid))?.level ?? 0 };
    };
    const raw = rearrangeBoxes(save.rawData, (a, b) => {
      const x = lookup(a), y = lookup(b);
      if (by === 'level' && x.level !== y.level) return y.level - x.level;
      if (by === 'name' && x.species !== y.species) return SPECIES[x.species].localeCompare(SPECIES[y.species]);
      return x.species - y.species;
    });
    await commit({ saves: [editedSave(save, raw)], backups: [backupOf(save, 'Before sorting boxes')] });
    await pruneBackups(saveId);
    await refreshStore();
  });
}
const key = (species: number, pid: number) => `${species}:${pid}`;
