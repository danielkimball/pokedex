/**
 * Bring a Gen 3 Pokémon into the Gen 4 format, as Pal Park does.
 * Follows PKHeX's PK3.ConvertToPK4: same PID, IVs, EVs, experience, trainer and
 * ribbons; friendship resets to 70; HM moves and the held item stay behind.
 */

import { MOVE_INFO } from '../constants/moves-info.generated';
import { SPECIES } from '../constants/species';
import { genderRate, growthRate, expAtLevel, levelFromExp, speciesAbilities } from '../dex/species-facts';
import { decodePk3 } from '../parser/gen3-parser';
import { serializePokemonStored } from '../writer/pokemon-writer';

/** Cut, Fly, Surf, Strength, Waterfall, Flash, Rock Smash, Dive. */
export const GEN3_HM_MOVES: ReadonlySet<number> = new Set([15, 19, 57, 70, 127, 148, 249, 291]);
const PAL_PARK = 55;
const ENGLISH = 2;

/** Gen 3 counts contest ribbons per category (0-4); Gen 4 stores one bit per rank. */
function convertRibbons(word: number): number {
  let out = 0;
  for (let category = 0; category < 5; category++) {
    const rank = Math.min((word >>> (category * 3)) & 7, 4);
    out |= ((1 << rank) - 1) << (category * 4);
  }
  // Champion, Winning, Victory, Artist, Effort, then the seven special ribbons keep their order.
  return (out | (((word >>> 15) & 0xfff) << 20)) >>> 0;
}

export function pk3ToPk4(stored: Uint8Array, family: string, metDate = new Date()): Uint8Array {
  const src = decodePk3(stored);
  const { mon, origins, ribbons, contest } = src;
  const kept = mon.moves
    .map((move, i) => ({ move, ups: (src.ppBonuses >> (i * 2)) & 3 }))
    .filter(m => m.move !== 0 && !GEN3_HM_MOVES.has(m.move));
  if (kept.length === 0) throw new Error(`${SPECIES[mon.species]} only knows HM moves. Teach it something else first.`);

  const at = (i: number) => kept[i] ?? { move: 0, ups: 0 };
  const pp = (i: number) => {
    const base = MOVE_INFO[at(i).move]?.[2] ?? 0;
    return base + Math.floor(base / 5) * at(i).ups;
  };
  const rate = growthRate(mon.species);
  const experience = mon.isEgg ? expAtLevel(5, rate) : src.experience;
  const name = SPECIES[mon.species].toUpperCase().replace(/[’']/g, '’');
  const nickname = mon.isEgg ? name : mon.nickname;
  const [first, second] = speciesAbilities(mon.species);

  return serializePokemonStored({
    pid: mon.pid,
    checksum: 0,
    species: mon.species,
    heldItem: 0,
    otId: ((mon.otSid << 16) | mon.otId) >>> 0,
    otIdPublic: mon.otId,
    otSid: mon.otSid,
    experience,
    friendship: 70,
    ability: mon.ability === 1 && second ? second : first,
    markings: src.markings & 0xf,
    language: src.language || ENGLISH,
    evHp: mon.evs.hp, evAtk: mon.evs.atk, evDef: mon.evs.def,
    evSpe: mon.evs.spe, evSpa: mon.evs.spa, evSpd: mon.evs.spd,
    contestCool: contest[0], contestBeauty: contest[1], contestCute: contest[2],
    contestSmart: contest[3], contestTough: contest[4], contestSheen: contest[5],
    move1: at(0).move, move2: at(1).move, move3: at(2).move, move4: at(3).move,
    pp1: pp(0), pp2: pp(1), pp3: pp(2), pp4: pp(3),
    ppUp1: at(0).ups, ppUp2: at(1).ups, ppUp3: at(2).ups, ppUp4: at(3).ups,
    ivHp: mon.ivs.hp, ivAtk: mon.ivs.atk, ivDef: mon.ivs.def,
    ivSpe: mon.ivs.spe, ivSpa: mon.ivs.spa, ivSpd: mon.ivs.spd,
    isEgg: false,
    isNicknamed: !mon.isEgg && nickname.toUpperCase().replace(/[’']/g, '’') !== name,
    form: mon.form ?? 0,
    fatefulEncounter: ribbons >>> 31 === 1,
    ribbons: [0, convertRibbons(ribbons), 0],
    nickname,
    originGame: (origins >> 7) & 0xf,
    otName: mon.otName,
    dateEggReceived: null,
    dateMet: [metDate.getFullYear(), metDate.getMonth() + 1, metDate.getDate()],
    eggLocationDP: 0, metLocationDP: PAL_PARK, eggLocationPt: 0,
    metLocationPt: family === 'DP' ? 0 : PAL_PARK,
    pokerus: src.pokerus,
    pokeball: (origins >> 11) & 0xf || 4,
    metLevel: levelFromExp(experience, rate),
    otGender: origins >>> 15,
    encounterType: 0,
    nature: mon.pid % 25,
    isShiny: mon.isShiny,
    gender: genderRate(mon.species) < 0 ? 2 : mon.gender,
  });
}
