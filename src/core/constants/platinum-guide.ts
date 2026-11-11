/**
 * "Catch them all as you go" planner for Pokémon Platinum.
 *
 * For every National Dex species it works out the earliest story stage at which
 * a single Platinum cartridge can register it — by catching, a gift or trade, an
 * evolution, or breeding — and every other way to get it later. Species that a
 * lone Platinum can't produce are labelled with where they come from instead.
 *
 * Inputs: PokeAPI encounters (platinum-data.generated.ts), the hand-checked
 * story map (platinum-route.ts), and the app's Gen 4 evolution table.
 */

import { PT_ENCOUNTERS, PT_ELSEWHERE, PT_AREA_NAMES, type PtEncounter } from './platinum-data.generated';
import {
  PT_STAGES,
  PT_STAGE_INDEX,
  PT_REQUIREMENTS,
  PT_AREA_STAGE,
  PT_AREA_NEEDS,
  PT_AREA_LABELS,
  PT_EVENT_AREAS,
  type PtRequirement,
} from './platinum-route';
import { EVOLUTIONS } from './evolutions';
import { SPECIES } from './species';

export type PtWayKind =
  | 'grass' | 'surf' | 'fish' | 'honey' | 'gift' | 'egg' | 'static' | 'roaming'
  | 'trade' | 'evolve' | 'breed' | 'fossil';

export interface PtWay {
  kind: PtWayKind;
  /** Index into PT_STAGES. */
  stage: number;
  /** Where: "Route 203", or for evolutions/breeding the species involved. */
  place: string;
  /** How: "Grass · Lv 4–7 · 30% · Night". */
  detail: string;
  /** Requirement labels beyond walking there, e.g. "Good Rod", "Poké Radar". */
  needs: string[];
  /** Species evolved from, bred from, or given away in a trade. */
  from?: number;
}

export interface PtPlanEntry {
  species: number;
  /** Earliest stage index, or null when a lone Platinum can't register it. */
  stage: number | null;
  /** Every way, earliest (and easiest) first. */
  ways: PtWay[];
  /** When stage is null: where it has to come from. */
  outside?: string;
  /** For branching families: how many of this base species to catch. */
  copies?: { count: number; why: string };
}

export interface PtPlanOptions {
  /** Trainer ID decides Skull vs Armor Fossil (odd → Skull, even → Armor). */
  trainerId?: number;
  /** The starter you picked (387 Turtwig, 390 Chimchar, 393 Piplup); the other two need a trade. */
  starter?: number;
}

export const PT_STARTERS = [387, 390, 393] as const;

// ── Labels ───────────────────────────────────────────────────────────────────

const METHOD_KIND: Record<PtEncounter['m'], PtWayKind> = {
  grass: 'grass', surf: 'surf', 'old-rod': 'fish', 'good-rod': 'fish', 'super-rod': 'fish',
  honey: 'honey', feebas: 'fish', gift: 'gift', egg: 'egg', static: 'static',
  roaming: 'roaming', trade: 'trade', ranger: 'gift',
};

const METHOD_LABEL: Record<PtEncounter['m'], string> = {
  grass: 'Tall grass', surf: 'Surfing', 'old-rod': 'Old Rod', 'good-rod': 'Good Rod',
  'super-rod': 'Super Rod', honey: 'Honey tree', feebas: 'Fishing (Feebas tiles)', gift: 'Gift',
  egg: 'Egg gift', static: 'One chance — save first', roaming: 'Roams Sinnoh', trade: 'In-game trade',
  ranger: 'Pokémon Ranger egg',
};

const METHOD_NEEDS: Partial<Record<PtEncounter['m'], PtRequirement[]>> = {
  surf: ['surf'],
  'old-rod': ['old-rod'],
  'good-rod': ['good-rod'],
  'super-rod': ['super-rod'],
  honey: ['honey'],
  feebas: ['old-rod', 'surf'],
};

const TIME_LABEL: Record<number, string> = {
  1: 'Morning', 2: 'Day', 3: 'Morning/Day', 4: 'Night', 5: 'Morning/Night', 6: 'Day/Night',
};

const SLOT2_GAME: Record<string, string> = {
  'slot2-ruby': 'Ruby', 'slot2-sapphire': 'Sapphire', 'slot2-emerald': 'Emerald',
  'slot2-firered': 'FireRed', 'slot2-leafgreen': 'LeafGreen',
};

/** PokeAPI condition → requirement (gates the stage) and/or a note (shown only). */
function readCondition(c: string): { needs?: PtRequirement[]; note?: string; impossible?: string } {
  if (SLOT2_GAME[c]) return { needs: ['dual-slot'], note: `${SLOT2_GAME[c]} in slot 2` };
  if (c.startsWith('great-marsh-daily-slot-')) return { note: 'Great Marsh daily rotation' };
  if (c.startsWith('trade-')) return {};
  switch (c) {
    case 'radar-on': return { needs: ['poke-radar'], note: 'Poké Radar' };
    case 'swarm-yes': return { needs: ['swarm'], note: 'Swarm' };
    case 'backlot-mentioned': return { needs: ['trophy-garden'], note: 'Mr. Backlot’s daily Pokémon' };
    case 'honey-tree-group-a':
    case 'honey-tree-group-b': return {};
    case 'honey-tree-group-c': return { note: 'Rare — only on 4 Munchlax trees (set by Trainer ID)' };
    case 'story-progress-national-dex': return { needs: ['national-dex'] };
    case 'story-progress-before-national-dex': return { note: 'Before the National Dex only' };
    case 'story-progress-hall-of-fame': return { needs: ['hall-of-fame'] };
    case 'story-progress-defeat-mars': return { needs: ['beat-mars-windworks'], note: 'Fridays' };
    case 'story-progress-defeat-jupiter': return { needs: ['beat-jupiter-eterna'] };
    case 'story-progress-beat-team-galactic-iron-island': return { needs: ['beat-galactic-iron-island'] };
    case 'story-progress-beat-galactic-coronet': return { needs: ['beat-cyrus-spear-pillar'] };
    case 'story-progress-oak-eterna-city': return { needs: ['national-dex'], note: 'After meeting Prof. Oak in Eterna' };
    case 'story-progress-cure-eldritch-nightmares': return { needs: ['national-dex'], note: 'Cure the Canalave sailor’s son, then Fullmoon Island' };
    case 'other-talk-to-cynthias-grandmother': return { note: 'Talk to Cynthia’s grandmother in Celestic' };
    case 'item-adamant-orb':
    case 'item-lustrous-orb': return { needs: ['national-dex'], note: 'Orb from the Mt. Coronet summit cave' };
    case 'item-odd-keystone': return { needs: ['odd-keystone'], note: 'Hallowed Tower' };
    case 'other-talked-to-32-people-underground': return {};
    case 'other-giratina-not-caught-in-distortion-world': return { note: 'Only if you didn’t catch it in the Distortion World' };
    case 'other-regirock-regice-registeel-in-party': return {
      needs: ['pal-park'], note: 'Regirock, Regice and Registeel in your party',
    };
    case 'item-skull-fossil':
    case 'item-armor-fossil': return { needs: ['fossil-sinnoh'] };
    case 'item-helix-fossil':
    case 'item-dome-fossil':
    case 'item-old-amber':
    case 'item-root-fossil':
    case 'item-claw-fossil': return { needs: ['fossil-other'] };
    default: return { note: c };
  }
}

const INDOORS = /cave|mine|tunnel|ruins|mt-coronet|iron-island|gate|victory-road|stark-mountain|temple|tower|chateau|spring|distortion/;

function areaName(key: string): string {
  return PT_AREA_LABELS[key] ?? PT_AREA_NAMES[key] ?? key;
}

const stageOf = (req: PtRequirement) => PT_STAGE_INDEX[PT_REQUIREMENTS[req].stage];
const labelOf = (req: PtRequirement) => PT_REQUIREMENTS[req].label;
const name = (sp: number) => SPECIES[sp] ?? `#${sp}`;

function levelText(lv: PtEncounter['lv']): string {
  return lv.length === 1 || lv[0] === lv[1] ? `Lv ${lv[0]}` : `Lv ${lv[0]}–${lv[1]}`;
}

// ── Evolution methods (Gen 4 strings from evolutions.ts) ─────────────────────

/** Level at which the pre-evolution learns the move a move-evolution needs (Gen 4 level-up). */
const MOVE_EVOLUTION_LEVEL: Record<number, number> = {
  108: 33, // Lickitung — Rollout
  114: 33, // Tangela — AncientPower
  193: 33, // Yanma — AncientPower
  190: 32, // Aipom — Double Hit
  439: 18, // Mime Jr. — Mimic
  438: 17, // Bonsly — Mimic
};

const STONES: Record<string, PtRequirement> = {
  'Fire Stone': 'fire-stone', 'Water Stone': 'water-stone', 'Thunder Stone': 'thunder-stone',
  'Leaf Stone': 'leaf-stone', 'Moon Stone': 'moon-stone', 'Sun Stone': 'sun-stone',
  'Shiny Stone': 'shiny-stone', 'Dusk Stone': 'dusk-stone', 'Dawn Stone': 'dawn-stone',
};

interface EvoGate {
  /** Fixed stage floor (requirements, locations, levels). */
  stage: number;
  needs: string[];
  /** Another species that must be available (Mantyke needs Remoraid). */
  partner?: number;
  /** Trade evolution: impossible on one cartridge. */
  trade?: boolean;
}

function stageForLevel(level: number): number {
  const i = PT_STAGES.findIndex(s => s.level >= level);
  return i === -1 ? PT_STAGES.length - 1 : i;
}

function evolutionGate(pre: number, method: string): EvoGate {
  if (method.startsWith('Trade')) return { stage: 0, needs: [], trade: true };
  const level = /^Level (\d+)/.exec(method);
  if (level) return { stage: stageForLevel(Number(level[1])), needs: [] };
  const stone = Object.keys(STONES).find(s => method.startsWith(s));
  if (stone) return { stage: stageOf(STONES[stone]), needs: [labelOf(STONES[stone])] };
  if (method.startsWith('Friendship')) return { stage: 0, needs: [] };
  if (method.startsWith('Oval Stone')) return { stage: stageOf('oval-stone'), needs: [labelOf('oval-stone')] };
  if (method.includes('Razor Claw')) return { stage: stageOf('razor-claw'), needs: [labelOf('razor-claw')] };
  if (method.includes('Razor Fang')) return { stage: stageOf('razor-fang'), needs: [labelOf('razor-fang')] };
  if (method.includes('Mt. Coronet')) return { stage: PT_STAGE_INDEX.hearthome, needs: ['Mt. Coronet'] };
  if (method.includes('Moss Rock')) return { stage: PT_STAGE_INDEX.eterna, needs: ['Moss Rock (Eterna Forest)'] };
  if (method.includes('Ice Rock')) return { stage: PT_STAGE_INDEX.snowpoint, needs: ['Ice Rock (Route 217)'] };
  if (method.includes('Max Beauty')) return { stage: stageOf('poffins'), needs: ['Poffins'] };
  if (method.includes('Remoraid')) return { stage: 0, needs: [], partner: 223 };
  if (method.includes('knowing')) {
    // Piloswine only gets AncientPower from the Move Relearner (Pastoria, Heart Scale).
    if (pre === 221) return { stage: PT_STAGE_INDEX.pastoria, needs: ['Move Relearner (Pastoria)'] };
    return { stage: stageForLevel(MOVE_EVOLUTION_LEVEL[pre] ?? 40), needs: [] };
  }
  return { stage: 0, needs: [] };
}

// ── Breeding ─────────────────────────────────────────────────────────────────

/** Babies that only hatch when a parent holds an incense; without it the egg is `fallback`. */
const INCENSE_BABIES: Record<number, { incense: PtRequirement; fallback: number }> = {
  298: { incense: 'sea-incense', fallback: 183 },   // Azurill / Marill
  360: { incense: 'lax-incense', fallback: 202 },   // Wynaut / Wobbuffet
  406: { incense: 'rose-incense', fallback: 315 },  // Budew / Roselia
  433: { incense: 'pure-incense', fallback: 358 },  // Chingling / Chimecho
  438: { incense: 'rock-incense', fallback: 185 },  // Bonsly / Sudowoodo
  439: { incense: 'odd-incense', fallback: 122 },   // Mime Jr. / Mr. Mime
  440: { incense: 'luck-incense', fallback: 113 },  // Happiny / Chansey
  446: { incense: 'full-incense', fallback: 143 },  // Munchlax / Snorlax
  458: { incense: 'wave-incense', fallback: 226 },  // Mantyke / Mantine
};

/** Species in the "Undiscovered" egg group that never produce eggs. */
const CANNOT_BREED = new Set([
  30, 31, 144, 145, 146, 150, 151, 172, 173, 174, 175, 201, 236, 238, 239, 240, 243, 244, 245,
  249, 250, 251, 298, 360, 377, 378, 379, 380, 381, 382, 383, 384, 385, 386, 406, 433, 438, 439,
  440, 446, 447, 458, 480, 481, 482, 483, 484, 485, 486, 487, 488, 489, 490, 491, 492, 493,
]);

/** Phione hatches from Manaphy + Ditto; Manaphy itself is an event. */
const EVENT_ONLY_PARENTS = new Set([489, 490]);

// ── Branching families ───────────────────────────────────────────────────────

function leaves(species: number): number[] {
  const next = (EVOLUTIONS[species]?.evolvesTo ?? []).map(e => e.species).filter(s => s <= 493 && s !== 292);
  return next.length ? next.flatMap(leaves) : [species];
}

function copiesFor(species: number, ways: PtWay[]): PtPlanEntry['copies'] {
  if (EVOLUTIONS[species]?.method) return undefined; // only the family root
  const ends = leaves(species);
  if (ends.length < 2) return undefined;
  const names = ends.map(name);
  const tail = names.length > 2 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names.join(' and ');
  const oneOff = ways.length > 0 && ways.every(w => ['gift', 'egg', 'static', 'fossil'].includes(w.kind) || w.stage > ways[0].stage);
  return {
    count: ends.length,
    why: `one for each of ${tail}${oneOff ? ' — breed extras at the Day Care' : ''}`,
  };
}

// ── Plan ─────────────────────────────────────────────────────────────────────

/** At the same stage, prefer catching it outright over evolving or breeding. */
const PREFERENCE: Record<PtWayKind, number> = {
  gift: 0, egg: 0, static: 1, grass: 2, fossil: 2, surf: 3, fish: 4, honey: 5, roaming: 6,
  trade: 7, evolve: 8, breed: 9,
};

function sortWays(ways: PtWay[]): PtWay[] {
  return ways.sort((a, b) =>
    a.stage - b.stage ||
    PREFERENCE[a.kind] - PREFERENCE[b.kind] ||
    a.needs.length - b.needs.length ||
    a.place.localeCompare(b.place));
}

interface DirectWay extends PtWay {
  /** In-game trades: species you give away. */
  gives?: number;
}

const FOSSIL_ITEMS = new Set([
  'item-skull-fossil', 'item-armor-fossil', 'item-helix-fossil', 'item-dome-fossil',
  'item-old-amber', 'item-root-fossil', 'item-claw-fossil',
]);

function directWays({ trainerId, starter }: PtPlanOptions) {
  const ways = new Map<number, DirectWay[]>();
  const events = new Set<number>();
  const blocked = new Map<number, string>();

  for (const e of PT_ENCOUNTERS) {
    if (PT_EVENT_AREAS.has(e.a)) { events.add(e.s); continue; }
    const areaStage = PT_AREA_STAGE[e.a];
    if (areaStage === undefined) throw new Error(`platinum-route.ts: no stage for area "${e.a}"`);

    const reqs: PtRequirement[] = [...(PT_AREA_NEEDS[e.a] ?? []), ...(METHOD_NEEDS[e.m] ?? [])];
    const notes: string[] = [];
    for (const c of e.c ?? []) {
      const read = readCondition(c);
      reqs.push(...(read.needs ?? []));
      if (read.note) notes.push(read.note);
    }

    if ((PT_STARTERS as readonly number[]).includes(e.s) && e.m === 'gift') {
      if (starter !== undefined && starter !== e.s) {
        blocked.set(e.s, 'Only one starter per game — trade for this one');
        continue;
      }
      if (starter === undefined) notes.push('Pick one of the three');
    }

    const fossil = e.c?.find(c => FOSSIL_ITEMS.has(c));
    // Platinum digs up only one of Skull/Armor, by Trainer ID parity.
    if ((fossil === 'item-skull-fossil' || fossil === 'item-armor-fossil') && trainerId !== undefined) {
      const odd = trainerId % 2 === 1;
      if ((fossil === 'item-skull-fossil') !== odd) {
        blocked.set(e.s, `Your Trainer ID only digs up the ${odd ? 'Skull' : 'Armor'} Fossil — trade for this one`);
        continue;
      }
    }

    const kind: PtWayKind = fossil ? 'fossil' : METHOD_KIND[e.m];
    const gives = e.m === 'trade' ? tradeFor(e.c) : undefined;
    const parts = [
      fossil ? 'Revive at the Mining Museum'
        : e.m === 'grass' && INDOORS.test(e.a) ? 'Walking'
        : METHOD_LABEL[e.m],
      ['gift', 'egg', 'trade', 'fossil'].includes(kind) && e.lv[0] <= 1 ? null : levelText(e.lv),
      e.r !== undefined && !e.c?.includes('honey-tree-group-c') ? `${e.r}%` : null,
      e.t ? TIME_LABEL[e.t] : null,
      ...notes,
      trainerId === undefined && (fossil === 'item-skull-fossil' || fossil === 'item-armor-fossil')
        ? 'Only one of Skull/Armor: odd Trainer ID digs Skull, even digs Armor'
        : null,
    ].filter(Boolean);

    const list = ways.get(e.s) ?? [];
    list.push({
      kind,
      stage: Math.max(PT_STAGE_INDEX[areaStage], ...reqs.map(stageOf)),
      place: areaName(e.a),
      detail: gives ? `Trade your ${name(gives)}` : parts.join(' · '),
      needs: [...new Set(reqs.map(labelOf))],
      gives,
      from: gives,
    });
    ways.set(e.s, list);
  }
  return { ways, events, blocked };
}

function tradeFor(conditions: string[] | undefined): number | undefined {
  const slug = conditions?.find(c => c.startsWith('trade-'))?.slice(6);
  if (!slug) return undefined;
  const index = SPECIES.findIndex(n => n?.toLowerCase() === slug);
  return index > 0 ? index : undefined;
}

/** child → { parent, method } from the evolution table's forward links. */
const PRE_EVOLUTION = (() => {
  const map = new Map<number, { pre: number; method: string }>();
  for (let sp = 1; sp <= 493; sp++) {
    for (const next of EVOLUTIONS[sp]?.evolvesTo ?? []) map.set(next.species, { pre: sp, method: next.method });
  }
  // Shedinja appears alongside Ninjask rather than as Nincada's listed evolution.
  if (!map.has(292)) map.set(292, { pre: 290, method: EVOLUTIONS[292]?.method ?? 'Level 20' });
  return map;
})();

/**
 * Stage at which each other family member is obtainable WITHOUT the family root
 * — breeding the root from a parent you could only get by evolving the root
 * would be circular (Feebas from Milotic, Magby from Magmar…).
 */
function familyWithoutRoot(root: number, best: Map<number, number>, directBest: Map<number, number>): Map<number, number> {
  const chain = EVOLUTIONS[root]?.chain ?? [];
  const out = new Map<number, number>();
  for (const m of chain) if (m !== root && directBest.has(m)) out.set(m, directBest.get(m)!);
  for (let pass = 0; pass < chain.length; pass++) {
    for (const m of chain) {
      const link = PRE_EVOLUTION.get(m);
      if (m === root || !link || link.pre === root) continue;
      const preStage = out.get(link.pre);
      const gate = evolutionGate(link.pre, link.method);
      const partner = gate.partner ? best.get(gate.partner) : 0;
      if (preStage === undefined || gate.trade || partner === undefined) continue;
      const stage = Math.max(preStage, gate.stage, partner);
      if (stage < (out.get(m) ?? Infinity)) out.set(m, stage);
    }
  }
  return out;
}

/** Ways that depend on another species already being obtainable. */
function derivedWays(
  best: Map<number, number>,
  direct: Map<number, DirectWay[]>,
  directBest: Map<number, number>,
): Map<number, PtWay[]> {
  const out = new Map<number, PtWay[]>();
  const add = (species: number, way: PtWay) => {
    const list = out.get(species) ?? [];
    list.push(way);
    out.set(species, list);
  };

  // In-game trades need the species you hand over.
  for (const [species, list] of direct) {
    for (const w of list) {
      if (w.gives === undefined) continue;
      const need = best.get(w.gives);
      if (need !== undefined) add(species, { ...w, stage: Math.max(w.stage, need) });
    }
  }

  for (const [species, { pre, method }] of PRE_EVOLUTION) {
    const preStage = best.get(pre);
    if (preStage === undefined || species > 493) continue;
    const gate = evolutionGate(pre, method);
    if (gate.trade) continue;
    const partner = gate.partner ? best.get(gate.partner) : 0;
    if (partner === undefined) continue;
    add(species, {
      kind: 'evolve',
      stage: Math.max(preStage, gate.stage, partner),
      place: `Evolve ${name(pre)}`,
      detail: method,
      needs: gate.needs,
      from: pre,
    });
  }

  // Breeding produces the family root (or the non-incense fallback).
  for (let species = 1; species <= 493; species++) {
    const info = EVOLUTIONS[species];
    if (!info || PRE_EVOLUTION.has(species)) continue;
    const available = familyWithoutRoot(species, best, directBest);
    const parents = [...available.keys()].filter(p => !CANNOT_BREED.has(p));
    if (!parents.length) continue;
    const parent = parents.reduce((a, b) => (available.get(a)! <= available.get(b)! ? a : b));
    const incense = INCENSE_BABIES[species];
    const reqs: PtRequirement[] = ['day-care', ...(incense ? [incense.incense] : [])];
    add(species, {
      kind: 'breed',
      stage: Math.max(available.get(parent)!, ...reqs.map(stageOf)),
      place: `Breed ${name(parent)}`,
      detail: incense
        ? `Day Care — a parent holds the ${labelOf(incense.incense).split(' (')[0]}`
        : 'Day Care (Solaceon Town)',
      needs: reqs.map(labelOf),
      from: parent,
    });
  }
  return out;
}

let cache: { key: string; plan: PtPlanEntry[] } | null = null;

export function buildPlatinumPlan(opts: PtPlanOptions = {}): PtPlanEntry[] {
  const key = `${opts.trainerId ?? ''}:${opts.starter ?? ''}`;
  if (cache?.key === key) return cache.plan;

  const { ways: direct, events, blocked } = directWays(opts);
  const minStage = (ways: Iterable<PtWay>) => Math.min(...[...ways].map(w => w.stage));

  const directBest = new Map<number, number>();
  for (const [species, list] of direct) {
    const own = list.filter(w => w.gives === undefined);
    if (own.length) directBest.set(species, minStage(own));
  }

  // Evolutions, breeding and trades feed each other; iterate until nothing improves.
  let best = new Map(directBest);
  let derived = new Map<number, PtWay[]>();
  for (let pass = 0; pass < 25; pass++) {
    derived = derivedWays(best, direct, directBest);
    const next = new Map(directBest);
    for (const [species, list] of derived) {
      next.set(species, Math.min(next.get(species) ?? Infinity, minStage(list)));
    }
    const stable = next.size === best.size && [...next].every(([k, v]) => best.get(k) === v);
    best = next;
    if (stable) break;
  }

  const plan: PtPlanEntry[] = [];
  for (let species = 1; species <= 493; species++) {
    const ways = sortWays([
      ...(direct.get(species) ?? []).filter(w => w.gives === undefined),
      ...(derived.get(species) ?? []),
    ]);
    const entry: PtPlanEntry = { species, stage: ways.length ? ways[0].stage : null, ways };
    const copies = copiesFor(species, ways);
    if (copies) entry.copies = copies;
    if (!ways.length) entry.outside = outsideSource(species, events, blocked);
    plan.push(entry);
  }

  cache = { key, plan };
  return plan;
}

const GROUPS: [string, string[]][] = [
  ['Trade from Diamond/Pearl', ['Diamond', 'Pearl']],
  ['Trade from HeartGold/SoulSilver', ['HeartGold', 'SoulSilver']],
  ['Pal Park from', ['Ruby', 'Sapphire', 'Emerald', 'FireRed', 'LeafGreen']],
];

function outsideSource(species: number, events: Set<number>, blocked: Map<number, string>): string {
  const family = EVOLUTIONS[species]?.chain ?? [species];
  const blocker = [species, ...family].find(s => blocked.has(s));
  if (blocker !== undefined) return blocked.get(blocker)!;
  if (events.has(species) || EVENT_ONLY_PARENTS.has(species)) return 'Event distribution only';
  const method = PRE_EVOLUTION.get(species)?.method;
  if (method?.startsWith('Trade')) return `Trade evolution: ${method.replace(/^Trade/, 'trade').replace(/^trade$/, 'trade it')}`;

  const sources = new Set(family.flatMap(s => PT_ELSEWHERE[s] ?? []));
  const options = GROUPS.flatMap(([label, games]) => {
    const have = games.filter(g => sources.has(g));
    if (!have.length) return [];
    return [label.endsWith('from') ? `${label} ${have.join('/')}` : label];
  });
  return options.length ? options.join(' · or ') : 'Event distribution only';
}

/** Current story stage from the save's badge byte (Platinum earns them out of bit order). */
export function stageFromBadges(badges: number): number {
  let reached = 0;
  PT_STAGES.forEach((stage, i) => {
    if (stage.badge && (badges >> stage.badge.bit) & 1) reached = Math.max(reached, i + 1);
  });
  return Math.min(reached, PT_STAGE_INDEX.league);
}
