/** Turn the raw bytes of any supported save into the rows the app stores. */

import { inferGameFromFilename } from '../core/constants/games';
import { getPokemonIdentity } from '../core/diff/pokemon-identity';
import { growthRate, levelFromExp } from '../core/dex/species-facts';
import { detectGeneration, parseLegacySave } from '../core/parser/detect-any';
import { readDexFlags, readLegacyBadges } from '../core/parser/dex-flags';
import { detectSpecificGame } from '../core/parser/save-detector';
import { parseSaveFile, type ParsedSave } from '../core/parser/save-file';
import type { PokemonRecord, SaveRecord } from './schema';

/** Raise this when the rows below change shape or meaning; older saves are re-read on start-up. */
export const INDEX_VERSION = 1;

export interface IndexedSave {
  save: SaveRecord;
  mons: PokemonRecord[];
  /** Present for Gen 4, whose imports are diffed. */
  parsed?: ParsedSave;
}

type Identity = Pick<SaveRecord, 'id'> & Partial<Pick<SaveRecord, 'game' | 'importDate' | 'editedAt'>>;

export function indexSave(raw: ArrayBuffer, filename: string, identity: Identity): IndexedSave {
  const generation = detectGeneration(new Uint8Array(raw));
  if (!generation) throw new Error('This doesn’t look like a Gen 1–4 Pokémon save.');
  const built = generation === 4 ? indexGen4(raw, filename, identity) : indexLegacy(raw, filename, identity);
  const { mons } = built;

  const flags = readDexFlags(raw, generation, built.save.gameVersion);
  const owned = new Set(mons.filter(m => !m.isEgg).map(m => m.species));
  return {
    ...built,
    save: {
      ...built.save,
      ...identity,
      game: identity.game ?? built.save.game,
      importDate: identity.importDate ?? Date.now(),
      filename,
      rawData: raw,
      generation,
      totalPokemon: mons.length,
      uniqueSpecies: new Set(mons.map(m => m.species)).size,
      caught: [...new Set([...(flags?.caught ?? []), ...owned])].sort((a, b) => a - b),
      seen: [...new Set([...(flags?.seen ?? []), ...(flags?.caught ?? []), ...owned])].sort((a, b) => a - b),
      indexVersion: INDEX_VERSION,
    },
  };
}

type Built = { save: Omit<SaveRecord, 'id' | 'importDate' | 'filename' | 'rawData' | 'totalPokemon' | 'uniqueSpecies'>; mons: PokemonRecord[]; parsed?: ParsedSave };

function indexGen4(raw: ArrayBuffer, filename: string, { id, game: known }: Identity): Built {
  const parsed = parseSaveFile(raw);
  const { trainer } = parsed;
  // The save itself doesn't say HeartGold or SoulSilver; go by the file name, then by what was caught in it.
  const game = known ?? detectSpecificGame(
    parsed.version,
    trainer.trainerId,
    trainer.secretId,
    parsed.allPokemon.map(l => ({ originGame: l.pokemon.originGame, otId: l.pokemon.otId, otSid: l.pokemon.otSid })),
    inferGameFromFilename(filename),
  );
  const mons = parsed.allPokemon.map(({ pokemon: p, location, containerIndex, slotIndex }): PokemonRecord => ({
    id: `${id}:${location}:${containerIndex}:${slotIndex}`,
    saveId: id,
    identityKey: getPokemonIdentity(p).key,
    species: p.species,
    nickname: p.nickname,
    level: p.battleStats?.level ?? levelFromExp(p.experience, growthRate(p.species)),
    pid: p.pid,
    otId: p.otId,
    otSid: p.otSid,
    otName: p.otName,
    isShiny: p.isShiny,
    isEgg: p.isEgg,
    location,
    containerIndex,
    slotIndex,
    nature: p.nature,
    ability: p.ability,
    heldItem: p.heldItem,
    form: p.form ?? 0,
    gender: p.gender,
    moves: [p.move1, p.move2, p.move3, p.move4],
    ivs: { hp: p.ivHp, atk: p.ivAtk, def: p.ivDef, spe: p.ivSpe, spa: p.ivSpa, spd: p.ivSpd },
    evs: { hp: p.evHp, atk: p.evAtk, def: p.evDef, spe: p.evSpe, spa: p.evSpa, spd: p.evSpd },
    originGame: p.originGame,
    game,
    generation: 4,
  }));
  return {
    save: {
      gameVersion: parsed.version,
      game,
      trainerName: trainer.name,
      trainerId: trainer.trainerId,
      secretId: trainer.secretId,
      badges: trainer.badges,
    },
    mons,
    parsed,
  };
}

function indexLegacy(raw: ArrayBuffer, filename: string, { id, game: known }: Identity): Built {
  const parsed = parseLegacySave(raw, filename);
  if (!parsed) throw new Error('This save couldn’t be read.');
  const { trainer, family, generation } = parsed;
  const game = known ?? parsed.game;
  return {
    save: {
      gameVersion: family,
      game,
      trainerName: trainer.name,
      trainerId: trainer.trainerId,
      secretId: trainer.secretId,
      badges: trainer.badges ?? readLegacyBadges(raw, generation, family),
    },
    mons: parsed.mons.map((m): PokemonRecord => ({
      ...m,
      id: `${id}:${m.location}:${m.containerIndex}:${m.slotIndex}`,
      saveId: id,
      identityKey: `${m.pid}-${m.otId}-${m.species}`,
      game,
      generation,
    })),
  };
}
