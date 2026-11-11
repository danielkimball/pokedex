#!/usr/bin/env node

/**
 * Build the Platinum encounter table behind the "catch them all as you go" guide.
 *
 * Source: PokeAPI's ROM-derived CSV dump (encounters, slots, conditions). Rows are
 * per encounter slot; this script folds them into one row per species × area ×
 * method × special condition, with the level range, the slot odds, and which
 * times of day it appears. Story gating (which area opens when) is NOT here — it
 * lives in src/core/constants/platinum-route.ts so it can be reviewed by hand.
 *
 * Also records, for species with no Platinum encounter, which other games have
 * one, so the guide can say "trade from Diamond" vs "Pal Park from Emerald".
 *
 *   npm run data:platinum
 */

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const CSV_BASE = 'https://raw.githubusercontent.com/PokeAPI/pokeapi/master/data/v2/csv';
const CACHE = path.resolve('node_modules/.cache/pokeapi-csv');
const OUT = path.resolve('src/core/constants/platinum-data.generated.ts');

const PLATINUM = 14;
const OTHER_VERSIONS = {
  7: 'Ruby', 8: 'Sapphire', 9: 'Emerald', 10: 'FireRed', 11: 'LeafGreen',
  12: 'Diamond', 13: 'Pearl', 15: 'HeartGold', 16: 'SoulSilver',
};

/** Methods the guide understands, keyed by PokeAPI encounter_method identifier. */
const METHODS = {
  walk: 'grass',
  surf: 'surf',
  'old-rod': 'old-rod',
  'good-rod': 'good-rod',
  'super-rod': 'super-rod',
  'honey-tree': 'honey',
  'feebas-tile-fishing': 'feebas',
  gift: 'gift',
  'gift-egg': 'egg',
  static: 'static',
  'roaming-grass': 'roaming',
  'roaming-water': 'roaming',
  'npc-trade': 'trade',
  'pokemon-ranger': 'ranger',
};

/** Condition values that are just "the normal case". */
const DEFAULT_CONDITIONS = new Set([
  'swarm-no', 'radar-off', 'slot2-none', 'great-marsh-daily-slot-none',
  'backlot-not-mentioned', 'radio-off',
]);
const TIMES = ['time-morning', 'time-day', 'time-night'];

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
  const [header, ...lines] = text.trim().split('\n');
  const keys = header.split(',').map(k => k.trim());
  return lines.map(line => {
    const values = line.split(',');
    return Object.fromEntries(keys.map((k, i) => [k, (values[i] ?? '').trim()]));
  });
}

const byId = rows => new Map(rows.map(r => [r.id, r]));

const [encounters, slots, methods, conditionMap, conditionValues, areas, locations, locationNames, dexNumbers] =
  await Promise.all([
    csv('encounters'), csv('encounter_slots'), csv('encounter_methods'),
    csv('encounter_condition_value_map'), csv('encounter_condition_values'),
    csv('location_areas'), csv('locations'), csv('location_names'),
    csv('pokemon_dex_numbers'),
  ]);

/** PokeAPI pokedex 6 = "extended-sinnoh", Platinum's 210-entry regional dex. */
const SINNOH_DEX = dexNumbers
  .filter(d => d.pokedex_id === '6')
  .sort((a, b) => Number(a.pokedex_number) - Number(b.pokedex_number))
  .map(d => Number(d.species_id));
if (SINNOH_DEX.length !== 210) throw new Error(`Expected 210 Sinnoh dex entries, got ${SINNOH_DEX.length}`);

const slotById = byId(slots);
const methodById = new Map(methods.map(m => [m.id, m.identifier]));
const conditionById = new Map(conditionValues.map(c => [c.id, c.identifier]));
const areaById = byId(areas);
const locationById = byId(locations);
const englishLocation = new Map(locationNames.filter(n => n.local_language_id === '9').map(n => [n.location_id, n.name]));

const conditionsByEncounter = new Map();
for (const row of conditionMap) {
  const list = conditionsByEncounter.get(row.encounter_id) ?? [];
  list.push(conditionById.get(row.encounter_condition_value_id));
  conditionsByEncounter.set(row.encounter_id, list);
}

function areaKey(areaId) {
  const area = areaById.get(areaId);
  const location = locationById.get(area.location_id);
  return area.identifier ? `${location.identifier}/${area.identifier}` : location.identifier;
}

const titleCase = slug => slug.split('-').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');

/** Fallback label; platinum-route.ts overrides the awkward ones. */
function areaLabel(areaId) {
  const area = areaById.get(areaId);
  const location = englishLocation.get(area.location_id) ?? titleCase(locationById.get(area.location_id).identifier);
  return area.identifier ? `${location} (${titleCase(area.identifier)})` : location;
}

// ── Platinum: fold slots into guide rows ──────────────────────────────────────

const groups = new Map();
const areaLabels = {};
const unknownMethods = new Set();

for (const e of encounters) {
  if (Number(e.version_id) !== PLATINUM) continue;
  const methodSlug = methodById.get(slotById.get(e.encounter_slot_id).encounter_method_id);
  const method = METHODS[methodSlug];
  if (!method) { unknownMethods.add(methodSlug); continue; }

  const all = conditionsByEncounter.get(e.id) ?? [];
  const times = all.filter(c => TIMES.includes(c));
  const special = all.filter(c => !TIMES.includes(c) && !DEFAULT_CONDITIONS.has(c)).sort();
  const area = areaKey(e.location_area_id);
  areaLabels[area] = areaLabel(e.location_area_id);

  const key = [e.pokemon_id, area, method, special.join('+')].join('|');
  const group = groups.get(key) ?? {
    species: Number(e.pokemon_id), area, method, special,
    min: Infinity, max: 0, rateByTime: { 'time-morning': 0, 'time-day': 0, 'time-night': 0 },
  };
  group.min = Math.min(group.min, Number(e.min_level));
  group.max = Math.max(group.max, Number(e.max_level));
  const rarity = Number(slotById.get(e.encounter_slot_id).rarity) || 0;
  for (const t of times.length ? times : TIMES) group.rateByTime[t] += rarity;
  groups.set(key, group);
}

if (unknownMethods.size) console.warn('Skipped unknown Platinum methods:', [...unknownMethods].join(', '));

const TIME_BITS = { 'time-morning': 1, 'time-day': 2, 'time-night': 4 };
const rows = [...groups.values()].map(g => {
  const rates = Object.values(g.rateByTime);
  let mask = 0;
  for (const [t, r] of Object.entries(g.rateByTime)) if (r > 0) mask |= TIME_BITS[t];
  const row = { s: g.species, a: g.area, m: g.method, lv: g.min === g.max ? [g.min] : [g.min, g.max] };
  const rate = Math.max(...rates);
  if (rate > 0 && !['gift', 'egg', 'static', 'roaming', 'trade', 'ranger'].includes(g.method)) row.r = rate;
  if (mask && mask !== 7) row.t = mask;
  if (g.special.length) row.c = g.special;
  return row;
}).sort((x, y) => x.s - y.s || x.a.localeCompare(y.a) || x.m.localeCompare(y.m));

// ── Other games: where species without a Platinum encounter can come from ─────

const platinumSpecies = new Set(rows.map(r => r.s));
const elsewhere = {};
for (const e of encounters) {
  const game = OTHER_VERSIONS[e.version_id];
  const species = Number(e.pokemon_id);
  if (!game || species > 493 || platinumSpecies.has(species)) continue;
  (elsewhere[species] ??= new Set()).add(game);
}
const order = Object.values(OTHER_VERSIONS);
const elsewhereSorted = Object.fromEntries(
  Object.entries(elsewhere).map(([s, set]) => [s, order.filter(g => set.has(g))]),
);

// ── Emit ──────────────────────────────────────────────────────────────────────

const usedAreas = Object.fromEntries(Object.keys(areaLabels).sort().map(k => [k, areaLabels[k]]));
const body = `// Generated by scripts/build-platinum-data.mjs — do not edit by hand.
// Source: PokeAPI CSV dump (${CSV_BASE}), retrieved ${new Date().toISOString().slice(0, 10)}.

export type PtMethod = ${[...new Set(Object.values(METHODS))].map(m => `'${m}'`).join(' | ')};

/**
 * One way to meet a species in Platinum.
 *  s  species (National Dex)    a  area key (see PT_AREA_NAMES)    m  method
 *  lv [min, max] level (or [level])
 *  r  slot odds in % for wild methods (best time of day)
 *  t  time-of-day bitmask when not all day: 1 morning, 2 day, 4 night
 *  c  special conditions (PokeAPI condition slugs), e.g. radar-on, swarm-yes, slot2-ruby
 */
export interface PtEncounter {
  s: number;
  a: string;
  m: PtMethod;
  lv: [number] | [number, number];
  r?: number;
  t?: number;
  c?: string[];
}

export const PT_AREA_NAMES: Record<string, string> = ${JSON.stringify(usedAreas, null, 2)};

export const PT_ENCOUNTERS: PtEncounter[] = [
${rows.map(r => `  ${JSON.stringify(r)},`).join('\n')}
];

/** Species with no Platinum encounter → other Gen 3/4 games that have one. */
export const PT_ELSEWHERE: Record<number, string[]> = ${JSON.stringify(elsewhereSorted)};

/** Platinum's Sinnoh Pokédex (210) in regional order, as National Dex numbers. */
export const PT_SINNOH_DEX: number[] = ${JSON.stringify(SINNOH_DEX)};
`;

await writeFile(OUT, body);
console.log(`Wrote ${rows.length} rows across ${Object.keys(usedAreas).length} areas → ${path.relative(process.cwd(), OUT)}`);
