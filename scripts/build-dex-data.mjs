#!/usr/bin/env node

/**
 * Build the per-game "where to catch it" tables and the species fact sheet.
 *
 * Source: PokeAPI's ROM-derived CSV dump. Encounter rows are per slot; this folds
 * them into one row per species x area x method x condition, with the level range,
 * the best odds, and the times of day it appears.
 *
 *   npm run data:dex
 *
 * Writes:
 *   src/data/encounters/<game>.json              one lazy chunk per game
 *   src/core/constants/species-info.generated.ts species facts as of Gen 4
 */

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const CSV_BASE = 'https://raw.githubusercontent.com/PokeAPI/pokeapi/master/data/v2/csv';
const CACHE = path.resolve('node_modules/.cache/pokeapi-csv');
const ENCOUNTER_DIR = path.resolve('src/data/encounters');
const INFO_OUT = path.resolve('src/core/constants/species-info.generated.ts');
const MOVES_OUT = path.resolve('src/core/constants/moves-info.generated.ts');

const MAX_SPECIES = 493;
const GAMES = {
  1: ['Red', 151], 2: ['Blue', 151], 3: ['Yellow', 151],
  4: ['Gold', 251], 5: ['Silver', 251], 6: ['Crystal', 251],
  7: ['Ruby', 386], 8: ['Sapphire', 386], 9: ['Emerald', 386], 10: ['FireRed', 386], 11: ['LeafGreen', 386],
  12: ['Diamond', 493], 13: ['Pearl', 493], 14: ['Platinum', 493], 15: ['HeartGold', 493], 16: ['SoulSilver', 493],
};

const TIMES = { 'time-morning': 1, 'time-day': 2, 'time-night': 4 };
/** Condition values that just mean "the normal case". */
const NORMAL = new Set([
  'swarm-no', 'radar-off', 'slot2-none', 'radio-off', 'story-progress-none', 'other-none', 'item-none',
  'great-marsh-daily-slot-none', 'backlot-not-mentioned', 'bug-catching-contest-no',
  'johto-safari-blocks-inactive', 'tv-option-blue', 'story-progress-before-hall-of-fame',
]);
/** One-off encounters: odds are meaningless. */
const FIXED = new Set([
  'gift', 'gift-egg', 'static', 'npc-trade', 'pokeflute', 'squirt-bottle', 'wailmer-pail', 'devon-scope',
  'roaming-grass', 'roaming-water', 'pokemon-ranger', 'colosseum-bonus-disc-us', 'colosseum-bonus-disc-jpn',
  'pokemon-channel-pal', 'new-york-pokecenter-wish-eggs', 'pokemon-battle-revolution',
]);

function parseCsv(text) {
  const rows = [];
  let row = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else if (ch !== '\r') cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const [keys, ...body] = rows;
  return body.filter(r => r.length === keys.length).map(r => Object.fromEntries(keys.map((k, i) => [k, r[i].trim()])));
}

async function csv(name) {
  const file = path.join(CACHE, `${name}.csv`);
  let text;
  try {
    text = await readFile(file, 'utf8');
  } catch {
    const response = await fetch(`${CSV_BASE}/${name}.csv`, { headers: { 'user-agent': 'pokedex-data-builder/1.0' } });
    if (!response.ok) throw new Error(`${name}.csv: HTTP ${response.status}`);
    text = await response.text();
    await mkdir(CACHE, { recursive: true });
    await writeFile(file, text);
  }
  return parseCsv(text);
}

const titleCase = slug => slug.split('-').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');

// ── Encounters ────────────────────────────────────────────────────────────────

const [encounters, slots, methods, conditionMap, conditionValues, areas, locations, locationNames] = await Promise.all([
  csv('encounters'), csv('encounter_slots'), csv('encounter_methods'), csv('encounter_condition_value_map'),
  csv('encounter_condition_values'), csv('location_areas'), csv('locations'), csv('location_names'),
]);

const slotById = new Map(slots.map(s => [s.id, s]));
const methodById = new Map(methods.map(m => [m.id, m.identifier]));
const conditionById = new Map(conditionValues.map(c => [c.id, c.identifier]));
const areaById = new Map(areas.map(a => [a.id, a]));
const locationById = new Map(locations.map(l => [l.id, l]));
const englishLocation = new Map(locationNames.filter(n => n.local_language_id === '9').map(n => [n.location_id, n.name]));

const conditionsOf = new Map();
for (const row of conditionMap) {
  const list = conditionsOf.get(row.encounter_id) ?? [];
  list.push(conditionById.get(row.encounter_condition_value_id));
  conditionsOf.set(row.encounter_id, list);
}

/** "Union Cave" + "1F"; route numbers lose their region prefix. */
function areaName(areaId) {
  const area = areaById.get(areaId);
  const slug = locationById.get(area.location_id).identifier;
  const raw = englishLocation.get(area.location_id) ?? titleCase(slug);
  const place = raw.replace(/^(Kanto|Johto|Hoenn|Sinnoh) (?=(Sea )?Route|Victory Road)/, '');
  let part = area.identifier ? titleCase(area.identifier).replace(/\b(B?\d+)f\b/gi, m => m.toUpperCase()) : '';
  if (/^(area|unknown)/i.test(part)) part = titleCase(area.identifier);
  return { place, part, region: Number(locationById.get(area.location_id).region_id) || 0 };
}

await mkdir(ENCOUNTER_DIR, { recursive: true });
const summary = {};
/** Bit n set = species has a direct encounter in version n + 1. */
const foundIn = new Array(MAX_SPECIES + 1).fill(0);
/** Placeholder tables left in the HGSS ROM that no map uses. */
const isPlaceholder = areaId => /^unknown-all-/.test(locationById.get(areaById.get(areaId).location_id).identifier);

for (const [versionId, [game, dexLimit]] of Object.entries(GAMES)) {
  const groups = new Map();
  for (const e of encounters) {
    if (e.version_id !== versionId || Number(e.pokemon_id) > dexLimit || isPlaceholder(e.location_area_id)) continue;
    foundIn[Number(e.pokemon_id)] |= 1 << (Number(versionId) - 1);
    const slot = slotById.get(e.encounter_slot_id);
    const method = methodById.get(slot.encounter_method_id);
    const all = conditionsOf.get(e.id) ?? [];
    const times = all.filter(c => c in TIMES);
    const special = all.filter(c => !(c in TIMES) && !NORMAL.has(c)).sort();
    const key = [e.pokemon_id, e.location_area_id, method, special.join('+')].join('|');
    const g = groups.get(key) ?? {
      species: Number(e.pokemon_id), area: e.location_area_id, method, special,
      min: Infinity, max: 0, rate: [0, 0, 0],
    };
    g.min = Math.min(g.min, Number(e.min_level));
    g.max = Math.max(g.max, Number(e.max_level));
    const rarity = Number(slot.rarity) || 0;
    [1, 2, 4].forEach((bit, i) => {
      if (!times.length || times.some(t => TIMES[t] === bit)) g.rate[i] += rarity;
    });
    groups.set(key, g);
  }

  // Missing from the dump: Giratina waits in Turnback Cave in Diamond and Pearl too.
  if (game === 'Diamond' || game === 'Pearl') {
    const cave = areas.find(a => locationById.get(a.location_id).identifier === 'turnback-cave');
    groups.set('giratina', { species: 487, area: cave.id, method: 'static', special: ['story-progress-national-dex'], min: 70, max: 70, rate: [0, 0, 0] });
    foundIn[487] |= 1 << (Number(versionId) - 1);
  }

  const areaIndex = new Map();
  const areaList = [];
  const rows = [...groups.values()]
    .sort((a, b) => a.species - b.species || Math.max(...b.rate) - Math.max(...a.rate))
    .map(g => {
      if (!areaIndex.has(g.area)) {
        const { place, part, region } = areaName(g.area);
        areaIndex.set(g.area, areaList.length);
        areaList.push(part ? [place, region, part] : [place, region]);
      }
      const mask = g.rate.reduce((m, r, i) => (r > 0 ? m | (1 << i) : m), 0);
      const rate = FIXED.has(g.method) ? 0 : Math.min(100, Math.max(...g.rate));
      // [species, area, method, minLevel, maxLevel, rate%, timeMask, conditions?]
      const row = [g.species, areaIndex.get(g.area), g.method, g.min, g.max, rate, mask || 7];
      if (g.special.length) row.push(g.special);
      return row;
    });

  await writeFile(
    path.join(ENCOUNTER_DIR, `${game.toLowerCase()}.json`),
    `{"game":${JSON.stringify(game)},"areas":[\n${areaList.map(a => JSON.stringify(a)).join(',\n')}\n],"rows":[\n${rows.map(r => JSON.stringify(r)).join(',\n')}\n]}\n`,
  );
  summary[game] = { rows: rows.length, areas: areaList.length, species: new Set(rows.map(r => r[0])).size };
}

// ── Species facts (as they were in Gen 4) ─────────────────────────────────────

const [species, speciesNames, pokemon, stats, statsPast, abilities, abilitiesPast] = await Promise.all([
  csv('pokemon_species'), csv('pokemon_species_names'), csv('pokemon'), csv('pokemon_stats'),
  csv('pokemon_stats_past'), csv('pokemon_abilities'), csv('pokemon_abilities_past'),
]);

/** Later games rebalanced some species. A "past" row holds up to and including its generation. */
function asOfGen4(past, match) {
  return past.filter(p => match(p) && Number(p.generation_id) >= 4)
    .sort((a, b) => Number(a.generation_id) - Number(b.generation_id))[0];
}

const genusById = new Map(speciesNames.filter(n => n.local_language_id === '9').map(n => [n.pokemon_species_id, n.genus]));
const info = [null];
for (let id = 1; id <= MAX_SPECIES; id++) {
  const key = String(id);
  const sp = species.find(s => s.id === key);
  const mon = pokemon.find(p => p.species_id === key && p.is_default === '1');
  const base = [1, 2, 3, 4, 5, 6].map(statId => {
    const sid = String(statId);
    const past = asOfGen4(statsPast, p => p.pokemon_id === mon.id && p.stat_id === sid);
    return Number((past ?? stats.find(s => s.pokemon_id === mon.id && s.stat_id === sid)).base_stat);
  });
  const ability = slot => {
    const past = asOfGen4(abilitiesPast, p => p.pokemon_id === mon.id && p.slot === String(slot));
    if (past) return Number(past.ability_id) || 0;
    return Number(abilities.find(a => a.pokemon_id === mon.id && a.slot === String(slot))?.ability_id) || 0;
  };
  // Abilities numbered above 123 arrived after Gen 4.
  const gen4Ability = n => (n > 123 ? 0 : n);
  info.push([
    (genusById.get(key) ?? '').replace(/ Pokémon$/, ''),
    Number(mon.height), Number(mon.weight), Number(sp.capture_rate), Number(sp.growth_rate_id), Number(sp.gender_rate),
    base, [gen4Ability(ability(1)), gen4Ability(ability(2))],
  ]);
}

await writeFile(INFO_OUT, `// Generated by scripts/build-dex-data.mjs — do not edit by hand.
// Source: PokeAPI CSV dump (${CSV_BASE}).

/**
 * [genus, height dm, weight hg, catch rate, growth rate, gender rate (eighths female, -1 none),
 *  base stats [HP, Atk, Def, SpA, SpD, Spe], ability ids [slot 1, slot 2 or 0]]
 */
export type SpeciesInfoRow = readonly [string, number, number, number, number, number, readonly number[], readonly number[]];

export const SPECIES_INFO: readonly (SpeciesInfoRow | null)[] = [
${info.map(r => `  ${JSON.stringify(r)},`).join('\n')}
];

/** Games with a direct encounter, one bit per game: Red = 1, Blue = 2 ... SoulSilver = 32768. */
export const FOUND_IN: readonly number[] = ${JSON.stringify(foundIn)};
`);

// ── Moves and held items, as each generation had them ─────────────────────────

const [moves, moveChanges, itemIndices, itemNames] = await Promise.all([
  csv('moves'), csv('move_changelog'), csv('item_game_indices'), csv('item_names'),
]);

/** Last version group of generations 1-4. A changelog row holds the value from *before* its version group. */
const LAST_VERSION_GROUP = { 1: 2, 2: 4, 3: 7, 4: 10 };
function moveValue(move, field, generation) {
  const change = moveChanges
    .filter(c => c.move_id === move.id && c[field] !== '' && Number(c.changed_in_version_group_id) > LAST_VERSION_GROUP[generation])
    .sort((a, b) => Number(a.changed_in_version_group_id) - Number(b.changed_in_version_group_id))[0];
  return Number((change ?? move)[field]) || 0;
}
const MOVE_TYPES = [
  'Normal', 'Fighting', 'Flying', 'Poison', 'Ground', 'Rock', 'Bug', 'Ghost', 'Steel',
  'Fire', 'Water', 'Grass', 'Electric', 'Psychic', 'Ice', 'Dragon', 'Dark',
];
/** Curse was typeless until Gen 5; it reads as Ghost, which is what the app shows. */
const moveType = (move, gen) => MOVE_TYPES[moveValue(move, 'type_id', gen) - 1] ?? MOVE_TYPES[Number(move.type_id) - 1];
const moveInfo = [null];
const olderMoves = { 1: {}, 2: {}, 3: {} };
const LAST_MOVE = { 1: 165, 2: 251, 3: 354, 4: 467 };
for (let id = 1; id <= LAST_MOVE[4]; id++) {
  const move = moves.find(m => m.id === String(id));
  const values = gen => [moveValue(move, 'power', gen), moveValue(move, 'accuracy', gen), moveValue(move, 'pp', gen), moveType(move, gen)];
  const now = values(4);
  moveInfo.push([...now, Number(move.damage_class_id)]);
  for (const gen of [1, 2, 3]) {
    if (id > LAST_MOVE[gen]) continue;
    const then = values(gen);
    if (then.some((v, i) => v !== now[i])) olderMoves[gen][id] = then;
  }
}
const itemName = new Map(itemNames.filter(n => n.local_language_id === '9').map(n => [n.item_id, n.name]));
const heldItems = gen => Object.fromEntries(itemIndices
  .filter(i => i.generation_id === String(gen) && itemName.has(i.item_id))
  .map(i => [Number(i.game_index), itemName.get(i.item_id)]));

await writeFile(MOVES_OUT, `// Generated by scripts/build-dex-data.mjs — do not edit by hand.
// Source: PokeAPI CSV dump (${CSV_BASE}).

/** [power (0 none or varies), accuracy % (0 never misses), base PP, type] */
type MoveValues = readonly [number, number, number, string];

/** As in Gen 4, plus 1 status / 2 physical / 3 special. */
export const MOVE_INFO: readonly (readonly [...MoveValues, number] | null)[] = ${JSON.stringify(moveInfo)};

/** Where an older generation differed. */
export const MOVE_INFO_BEFORE: Record<number, Record<number, MoveValues>> = ${JSON.stringify(olderMoves)};

/** Item names by the index each generation stores (Gen 4 is in items.generated.ts). */
export const OLDER_ITEM_NAMES: Record<number, Record<number, string>> = ${JSON.stringify({ 2: heldItems(2), 3: heldItems(3) })};
`);

console.table(summary);
