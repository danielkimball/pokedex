/**
 * HOME: Pokémon stored in the app instead of in a game. Moves in and out go
 * through state/actions/transfer.ts. The whole of HOME can be saved to, and
 * restored from, a single .phome file.
 */

import { getDB, type HomePokemonRecord } from './schema';
import {
  parseHomeFile,
  buildHomeFile,
  serializeHomeFile,
  HOME_FILE_EXT,
} from './home-file';

function generateId(): string {
  return crypto.randomUUID();
}

export async function getAllHomePokemon(): Promise<HomePokemonRecord[]> {
  const db = await getDB();
  return db.getAllFromIndex('home', 'by-deposited');
}

/**
 * Export the entire Home storage to a single file (Blob).
 * Save to Google Drive, USB, etc. — then use Import to restore.
 */
export async function exportHomeToFile(): Promise<{ blob: Blob; filename: string }> {
  const pokemon = await getAllHomePokemon();
  const file = buildHomeFile(pokemon);
  const bytes = serializeHomeFile(file);
  const blob = new Blob([bytes], { type: 'application/json' });
  const date = new Date().toISOString().slice(0, 10);
  const filename = `pokemon-home-${date}${HOME_FILE_EXT}`;
  return { blob, filename };
}

/**
 * Validate and normalize a record from a file into HomePokemonRecord.
 */
function normalizeHomeRecord(r: unknown): HomePokemonRecord | null {
  if (!r || typeof r !== 'object') return null;
  const o = r as Record<string, unknown>;
  if (
    typeof o.species !== 'number' ||
    typeof o.pid !== 'number' ||
    typeof o.otId !== 'number' ||
    typeof o.otSid !== 'number' ||
    !Array.isArray(o.moves) ||
    o.moves.length !== 4
  ) {
    return null;
  }
  const moves = o.moves as number[];
  const ivs = (o.ivs && typeof o.ivs === 'object') ? o.ivs as HomePokemonRecord['ivs'] : { hp: 0, atk: 0, def: 0, spe: 0, spa: 0, spd: 0 };
  const evs = (o.evs && typeof o.evs === 'object') ? o.evs as HomePokemonRecord['evs'] : { hp: 0, atk: 0, def: 0, spe: 0, spa: 0, spd: 0 };
  return {
    id: generateId(),
    identityKey: typeof o.identityKey === 'string' ? o.identityKey : `${o.pid}-${o.otId}-${o.otSid}`,
    species: o.species,
    nickname: typeof o.nickname === 'string' ? o.nickname : '',
    level: typeof o.level === 'number' ? o.level : 1,
    pid: o.pid,
    otId: o.otId,
    otSid: o.otSid,
    otName: typeof o.otName === 'string' ? o.otName : '',
    isShiny: o.isShiny === true,
    isEgg: o.isEgg === true,
    nature: typeof o.nature === 'number' ? o.nature : 0,
    ability: typeof o.ability === 'number' ? o.ability : 0,
    heldItem: typeof o.heldItem === 'number' ? o.heldItem : 0,
    form: typeof o.form === 'number' ? o.form : undefined,
    gender: typeof o.gender === 'number' ? o.gender : undefined,
    moves: [moves[0] ?? 0, moves[1] ?? 0, moves[2] ?? 0, moves[3] ?? 0],
    ivs,
    evs,
    originGame: typeof o.originGame === 'number' ? o.originGame : undefined,
    game: typeof o.game === 'string' ? o.game : undefined,
    generation: typeof o.generation === 'number' ? o.generation : undefined,
    sourceSaveId: typeof o.sourceSaveId === 'string' ? o.sourceSaveId : '',
    sourceGameVersion: typeof o.sourceGameVersion === 'string' ? o.sourceGameVersion : 'Unknown',
    depositedAt: typeof o.depositedAt === 'number' ? o.depositedAt : Date.now(),
    raw: typeof o.raw === 'string' ? o.raw : undefined,
  };
}

/** The same Pokémon has the same key in HOME and in any copy of it. IVs tell Gen 1 and 2 ones apart. */
const sameMon = (r: HomePokemonRecord) => `${r.identityKey} ${JSON.stringify(Object.entries(r.ivs).sort())}`;

/** Records of `incoming` that `here` doesn't have. Counts, so real clones survive. */
export function notYetHere(here: HomePokemonRecord[], incoming: HomePokemonRecord[]): HomePokemonRecord[] {
  const have = new Map<string, number>();
  for (const r of here) have.set(sameMon(r), (have.get(sameMon(r)) ?? 0) + 1);
  return incoming.filter(r => {
    const left = have.get(sameMon(r)) ?? 0;
    if (left) have.set(sameMon(r), left - 1);
    return !left;
  });
}

/** Adds what a HOME copy has and HOME doesn't. Never removes anything. Returns how many were added. */
export async function importHomeFromFile(buffer: ArrayBuffer): Promise<number> {
  const { pokemon: raw } = parseHomeFile(buffer);
  const records = raw.map(normalizeHomeRecord).filter((r): r is HomePokemonRecord => r !== null);
  const db = await getDB();
  const tx = db.transaction('home', 'readwrite');
  const fresh = notYetHere(await tx.store.getAll(), records);
  for (const record of fresh) await tx.store.put(record);
  await tx.done;
  return fresh.length;
}
