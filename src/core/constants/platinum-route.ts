/**
 * Pokémon Platinum story route, hand-mapped onto the PokeAPI encounter areas.
 *
 * Every area in platinum-data.generated.ts is assigned the stage at which a
 * normal playthrough can first walk into it, and every requirement (field move,
 * rod, key item, post-game unlock) is assigned the stage at which it is usable.
 * The guide engine (platinum-guide.ts) combines those into "the earliest stage
 * you can get each species" — so fixing a fact here fixes the whole guide.
 *
 * Facts were checked against Serebii's Platinum pages and a full Platinum
 * walkthrough (Nov 2026). Platinum differs from Diamond/Pearl in ways that matter
 * here: Fantina is the 3rd gym (Relic Badge), Surf needs the Fen Badge, Defog's HM
 * is in Solaceon Ruins, Strength comes from Riley on Iron Island, Eevee and Rotom
 * need no National Dex, and Sendoff Spring opens after the Distortion World.
 *
 * Semantics: an acquisition belongs to the stage in which you can first do it.
 * A requirement's stage is the first stage in which it is usable (a badge earned
 * at the end of stage N enables its field move from stage N+1).
 */

export interface PtBadge {
  /** Bit in the save's badge byte (badge-case order: Coal, Forest, Cobble, Fen, Relic, Mine, Icicle, Beacon). */
  bit: number;
  name: string;
  leader: string;
}

export interface PtStage {
  id: string;
  title: string;
  /** Where you walk in this stage, in order. */
  path: string;
  /** Gym badge that ends the stage. */
  badge?: PtBadge;
  /**
   * Level a typical team reaches by the end of the stage (≈ the leader's ace).
   * Level-up evolutions are placed at the first stage that reaches their level.
   */
  level: number;
  /** New tools / access this stage gives, shown as chips. */
  unlocks?: string[];
  postgame?: boolean;
}

export const PT_STAGES: PtStage[] = [
  {
    id: 'twinleaf',
    title: 'Twinleaf Town → Jubilife City',
    path: 'Twinleaf Town · Route 201 · Lake Verity · Sandgem Town · Route 202 · Jubilife City',
    level: 9,
    unlocks: ['Starter (Route 201)', 'Poké Balls', 'Old Rod (Jubilife west gate)'],
  },
  {
    id: 'oreburgh',
    title: 'Oreburgh City',
    path: 'Route 203 · Oreburgh Gate · Oreburgh City · Oreburgh Mine',
    badge: { bit: 0, name: 'Coal Badge', leader: 'Roark' },
    level: 14,
    unlocks: ['HM06 Rock Smash (Oreburgh Gate)'],
  },
  {
    id: 'eterna',
    title: 'Floaroma Town → Eterna City',
    path: 'Route 204 · Ravaged Path · Floaroma Town & Meadow · Valley Windworks · Route 205 · Eterna Forest · Eterna City · Route 211 (west)',
    badge: { bit: 1, name: 'Forest Badge', leader: 'Gardenia' },
    level: 22,
    unlocks: ['Honey (Floaroma Meadow)', 'Explorer Kit (Eterna)', 'HM01 Cut (Cynthia)'],
  },
  {
    id: 'hearthome',
    title: 'Cycling Road → Hearthome City',
    path: 'Eterna Galactic Building · Old Chateau · Route 206 · Wayward Cave · Route 207 · Mt. Coronet 1F · Route 208 · Hearthome City',
    badge: { bit: 4, name: 'Relic Badge', leader: 'Fantina' },
    level: 26,
    unlocks: ['Bicycle', 'Togepi Egg (Cynthia)', 'Eevee (Bebe)', 'Odd Keystone (Route 208)', 'Poffins'],
  },
  {
    id: 'veilstone',
    title: 'Solaceon Town → Veilstone City',
    path: 'Route 209 · Lost Tower · Solaceon Town · Solaceon Ruins · Route 210 (south) · Route 215 · Veilstone City',
    badge: { bit: 2, name: 'Cobble Badge', leader: 'Maylene' },
    level: 32,
    unlocks: ['Good Rod (Route 209)', 'Day Care (Solaceon)', 'HM05 Defog (Solaceon Ruins)', 'Porygon (Veilstone)'],
  },
  {
    id: 'pastoria',
    title: 'Pastoria City & the Great Marsh',
    path: 'Route 214 · Ruin Maniac Cave · Valor Lakefront · Route 213 · Pastoria City · Great Marsh · Route 212 · Trophy Garden',
    badge: { bit: 3, name: 'Fen Badge', leader: 'Crasher Wake' },
    level: 37,
    unlocks: ['HM02 Fly (Veilstone warehouse)'],
  },
  {
    id: 'celestic',
    title: 'Celestic Town',
    path: 'Route 210 (north, past the Psyduck) · Route 211 (east) · Celestic Town',
    level: 38,
    unlocks: ['HM03 Surf (Cynthia’s grandmother)'],
  },
  {
    id: 'canalave',
    title: 'Surfing → Canalave City & Iron Island',
    path: 'Surf everywhere · Fuego Ironworks · Floaroma Meadow (east) · Routes 219–221 · Route 218 · Canalave City · Iron Island',
    badge: { bit: 5, name: 'Mine Badge', leader: 'Byron' },
    level: 41,
    unlocks: ['Surf', 'HM04 Strength (Riley)', 'Riolu Egg (Riley)'],
  },
  {
    id: 'snowpoint',
    title: 'Lake Verity → Mt. Coronet → Snowpoint City',
    path: 'Lake Verity · Route 211 tunnel · Mt. Coronet (north) · Route 216 · Route 217 · Acuity Lakefront · Snowpoint City',
    badge: { bit: 6, name: 'Icicle Badge', leader: 'Candice' },
    level: 44,
    unlocks: ['Strength', 'HM08 Rock Climb (Route 217)'],
  },
  {
    id: 'spear-pillar',
    title: 'Galactic HQ → Spear Pillar → Distortion World',
    path: 'Lake Acuity · Veilstone Galactic HQ · Mt. Coronet summit · Spear Pillar · Distortion World · Sendoff Spring · the three lakes',
    level: 47,
    unlocks: ['Rock Climb', 'Giratina', 'Uxie & Azelf', 'Mesprit roams'],
  },
  {
    id: 'sunyshore',
    title: 'Sunyshore City',
    path: 'Route 222 · Sunyshore City',
    badge: { bit: 7, name: 'Beacon Badge', leader: 'Volkner' },
    level: 50,
    unlocks: ['HM07 Waterfall (Jasmine)'],
  },
  {
    id: 'league',
    title: 'Victory Road → Pokémon League',
    path: 'Route 223 · Pokémon League · Victory Road · Elite Four · Champion Cynthia',
    level: 58,
    unlocks: ['Waterfall'],
  },
  {
    id: 'hall-of-fame',
    title: 'After the Hall of Fame',
    path: 'Ferry from Snowpoint to the Fight Area · Turnback Cave (via Sendoff Spring)',
    level: 60,
    unlocks: ['Super Rod (Fight Area)', 'Giratina returns if missed'],
    postgame: true,
  },
  {
    id: 'national-dex',
    title: 'National Pokédex',
    path: 'See all 210 Sinnoh Pokémon, then visit Prof. Rowan · Pal Park (Route 221) · Prof. Oak in Eterna · Trophy Garden · Great Marsh',
    level: 62,
    unlocks: ['Poké Radar', 'Swarms', 'Dual-slot (GBA) encounters', 'Pal Park', 'Roaming Kanto birds', 'More fossils'],
    postgame: true,
  },
  {
    id: 'battle-zone',
    title: 'Battle Zone & Stark Mountain',
    path: 'Routes 225–230 · Survival Area · Resort Area · Stark Mountain · Victory Road (back) · Route 224 · Snowpoint Temple',
    level: 65,
    postgame: true,
  },
];

export type PtStageId = typeof PT_STAGES[number]['id'];

export const PT_STAGE_INDEX: Record<string, number> = Object.fromEntries(PT_STAGES.map((s, i) => [s.id, i]));

/**
 * Requirements an acquisition can need, and the stage each becomes usable.
 * 'event' and 'trade' never unlock inside a single Platinum cartridge.
 */
export const PT_REQUIREMENTS = {
  // Field moves: HM in hand + the badge that allows it outside battle.
  'rock-smash': { stage: 'eterna', label: 'Rock Smash' },
  cut: { stage: 'hearthome', label: 'Cut' },
  defog: { stage: 'veilstone', label: 'Defog' },
  fly: { stage: 'pastoria', label: 'Fly' },
  surf: { stage: 'canalave', label: 'Surf' },
  strength: { stage: 'snowpoint', label: 'Strength' },
  'rock-climb': { stage: 'spear-pillar', label: 'Rock Climb' },
  waterfall: { stage: 'league', label: 'Waterfall' },
  // Rods & key items.
  'old-rod': { stage: 'twinleaf', label: 'Old Rod' },
  'good-rod': { stage: 'veilstone', label: 'Good Rod' },
  'super-rod': { stage: 'hall-of-fame', label: 'Super Rod' },
  bicycle: { stage: 'hearthome', label: 'Bicycle' },
  honey: { stage: 'eterna', label: 'Honey' },
  poffins: { stage: 'hearthome', label: 'Poffins' },
  'day-care': { stage: 'veilstone', label: 'Day Care' },
  'odd-keystone': { stage: 'veilstone', label: 'Odd Keystone + 32 Underground chats' },
  // Evolution items: earliest dependable (non-random) source.
  'fire-stone': { stage: 'veilstone', label: 'Fire Stone (Solaceon Ruins)' },
  'water-stone': { stage: 'veilstone', label: 'Water Stone (Solaceon Ruins)' },
  'thunder-stone': { stage: 'veilstone', label: 'Thunder Stone (Solaceon Ruins)' },
  'leaf-stone': { stage: 'canalave', label: 'Leaf Stone (Floaroma Meadow, by Surf)' },
  'moon-stone': { stage: 'eterna', label: 'Moon Stone (Eterna City / Underground)' },
  'sun-stone': { stage: 'pastoria', label: 'Sun Stone (Hotel Grand Lake)' },
  'shiny-stone': { stage: 'celestic', label: 'Shiny Stone (Route 210 north)' },
  'dusk-stone': { stage: 'spear-pillar', label: 'Dusk Stone (Galactic Warehouse)' },
  'dawn-stone': { stage: 'pastoria', label: 'Dawn Stone (Route 212)' },
  'oval-stone': { stage: 'veilstone', label: 'Oval Stone (Lost Tower)' },
  'razor-claw': { stage: 'spear-pillar', label: 'Razor Claw (Galactic HQ)' },
  'razor-fang': { stage: 'pastoria', label: 'Razor Fang (Route 214)' },
  // Incenses (one of each, field items) — needed to breed some babies.
  'sea-incense': { stage: 'eterna', label: 'Sea Incense (Route 204)' },
  'luck-incense': { stage: 'eterna', label: 'Luck Incense (Ravaged Path)' },
  'odd-incense': { stage: 'veilstone', label: 'Odd Incense (Solaceon Ruins)' },
  'full-incense': { stage: 'veilstone', label: 'Full Incense (Veilstone City)' },
  'rose-incense': { stage: 'pastoria', label: 'Rose Incense (Route 212)' },
  'wave-incense': { stage: 'celestic', label: 'Wave Incense (Route 210 north)' },
  'rock-incense': { stage: 'canalave', label: 'Rock Incense (Fuego Ironworks)' },
  'pure-incense': { stage: 'canalave', label: 'Pure Incense (Route 221)' },
  'lax-incense': { stage: 'battle-zone', label: 'Lax Incense (Route 225)' },
  // Fossils revived at the Oreburgh Mining Museum (dug with the Explorer Kit).
  'fossil-sinnoh': { stage: 'eterna', label: 'Skull or Armor Fossil (Underground)' },
  'fossil-other': { stage: 'national-dex', label: 'Underground fossil (after National Dex)' },
  // Story events.
  'beat-mars-windworks': { stage: 'eterna', label: 'Clear Valley Windworks' },
  'beat-jupiter-eterna': { stage: 'hearthome', label: 'Clear the Eterna Galactic Building' },
  'beat-galactic-iron-island': { stage: 'canalave', label: 'Help Riley on Iron Island' },
  'beat-cyrus-spear-pillar': { stage: 'spear-pillar', label: 'Finish the Distortion World' },
  'hall-of-fame': { stage: 'hall-of-fame', label: 'Hall of Fame' },
  // Post-game.
  'national-dex': { stage: 'national-dex', label: 'National Pokédex' },
  'poke-radar': { stage: 'national-dex', label: 'Poké Radar' },
  swarm: { stage: 'national-dex', label: 'Swarm (ask the girl in Sandgem)' },
  'dual-slot': { stage: 'national-dex', label: 'GBA game in slot 2' },
  'trophy-garden': { stage: 'national-dex', label: 'Trophy Garden (Mr. Backlot)' },
  'pal-park': { stage: 'national-dex', label: 'Pal Park' },
} as const satisfies Record<string, { stage: string; label: string }>;

export type PtRequirement = keyof typeof PT_REQUIREMENTS;

/**
 * Stage each encounter area first opens. Areas that also need a field move
 * list it in AREA_NEEDS so the guide can say why.
 */
export const PT_AREA_STAGE: Record<string, string> = {
  'twinleaf-town': 'twinleaf',
  'sinnoh-route-201': 'twinleaf',
  'lake-verity/before-galactic-intervention': 'twinleaf',
  'sinnoh-route-202': 'twinleaf',

  'sinnoh-route-203': 'oreburgh',
  'oreburgh-gate/1f': 'oreburgh',
  'oreburgh-gate/b1f': 'eterna',
  'oreburgh-mine/1f': 'oreburgh',
  'oreburgh-mine/b1f': 'oreburgh',
  'oreburgh-city/north-west-house': 'oreburgh',
  'oreburgh-city/oreburgh-mining-museum': 'oreburgh',

  'sinnoh-route-204/south-towards-jubilife-city': 'eterna',
  'ravaged-path': 'eterna',
  'sinnoh-route-204/north-towards-floaroma-town': 'eterna',
  'floaroma-meadow': 'eterna',
  'valley-windworks': 'eterna',
  'sinnoh-route-205/south-towards-floaroma-town': 'eterna',
  'eterna-forest': 'eterna',
  'sinnoh-route-205/east-towards-eterna-city': 'eterna',
  'eterna-city': 'eterna',
  'eterna-city/west-gate': 'eterna',
  'eterna-city/eterna-condominiums': 'eterna',
  'sinnoh-route-211/west-towards-eterna-city': 'eterna',
  'mt-coronet/1f-route-211': 'eterna',

  'old-chateau/entrance': 'hearthome',
  'old-chateau/dining-room': 'hearthome',
  'old-chateau/2f': 'hearthome',
  'old-chateau/2f-private-room': 'hearthome',
  'old-chateau/2f-leftmost-room': 'hearthome',
  'old-chateau/2f-left-room': 'hearthome',
  'old-chateau/2f-middle-room': 'hearthome',
  'old-chateau/2f-right-room': 'hearthome',
  'old-chateau/2f-rightmost-room': 'hearthome',
  'sinnoh-route-206': 'hearthome',
  'wayward-cave/1f': 'hearthome',
  'wayward-cave/b1f': 'hearthome',
  'sinnoh-route-207': 'hearthome',
  'mt-coronet/1f-route-207': 'hearthome',
  'sinnoh-route-208': 'hearthome',
  'hearthome-city': 'hearthome',
  'sinnoh-route-212/north-towards-hearthome-city': 'pastoria',

  'sinnoh-route-209': 'veilstone',
  'lost-tower/1f': 'veilstone',
  'lost-tower/2f': 'veilstone',
  'lost-tower/3f': 'veilstone',
  'lost-tower/4f': 'veilstone',
  'lost-tower/5f': 'veilstone',
  'solaceon-ruins/1f': 'veilstone',
  'solaceon-ruins/2f': 'veilstone',
  'solaceon-ruins/b1f-a': 'veilstone',
  'solaceon-ruins/b1f-b': 'veilstone',
  'solaceon-ruins/b1f-c': 'veilstone',
  'solaceon-ruins/b2f-a': 'veilstone',
  'solaceon-ruins/b2f-b': 'veilstone',
  'solaceon-ruins/b2f-c': 'veilstone',
  'solaceon-ruins/b3f-a': 'veilstone',
  'solaceon-ruins/b3f-b': 'veilstone',
  'solaceon-ruins/b3f-c': 'veilstone',
  'solaceon-ruins/b3f-d': 'veilstone',
  'solaceon-ruins/b3f-e': 'veilstone',
  'solaceon-ruins/b4f-a': 'veilstone',
  'solaceon-ruins/b4f-b': 'veilstone',
  'solaceon-ruins/b4f-c': 'veilstone',
  'solaceon-ruins/b4f-d': 'veilstone',
  'solaceon-ruins/b5f': 'veilstone',
  'sinnoh-route-210/south-towards-solaceon-town': 'veilstone',
  'sinnoh-route-215': 'veilstone',
  'veilstone-city': 'veilstone',

  'sinnoh-route-214': 'pastoria',
  'ruin-maniac-cave/0-9-different-unown-caught': 'pastoria',
  'ruin-maniac-cave/10-25-different-unown-caught': 'pastoria',
  'maniac-tunnel/26-plus-different-unown-caught': 'pastoria',
  'valor-lakefront': 'pastoria',
  'sinnoh-route-213': 'pastoria',
  'pastoria-city': 'pastoria',
  'great-marsh/area-1': 'pastoria',
  'great-marsh/area-2': 'pastoria',
  'great-marsh/area-3': 'pastoria',
  'great-marsh/area-4': 'pastoria',
  'great-marsh/area-5': 'pastoria',
  'great-marsh/area-6': 'pastoria',
  'sinnoh-route-212/east-towards-pastoria-city': 'pastoria',

  'sinnoh-route-210/west-towards-celestic-town': 'celestic',
  'sinnoh-route-211/east-towards-celestic-town': 'celestic',
  'celestic-town': 'celestic',

  'fuego-ironworks': 'canalave',
  'sinnoh-route-218': 'canalave',
  'sinnoh-route-219': 'canalave',
  'sinnoh-sea-route-220': 'canalave',
  'sinnoh-route-221': 'canalave',
  'canalave-city': 'canalave',
  'iron-island': 'canalave',
  'iron-island/1f': 'canalave',
  'iron-island/b1f-left': 'canalave',
  'iron-island/b1f-right': 'canalave',
  'iron-island/b2f-left': 'canalave',
  'iron-island/b2f-right': 'canalave',
  'iron-island/b3f': 'canalave',

  'lake-valor': 'spear-pillar',
  'lake-verity/after-galactic-intervention': 'snowpoint',
  'mt-coronet/1f-route-216': 'snowpoint',
  'mt-coronet/b1f': 'snowpoint',
  'sinnoh-route-216': 'snowpoint',
  'sinnoh-route-217': 'snowpoint',
  'acuity-lakefront': 'snowpoint',
  'lake-acuity': 'spear-pillar',
  'snowpoint-city/north-west-house': 'snowpoint',

  'mt-coronet/1f-from-exterior': 'spear-pillar',
  'mt-coronet/2f': 'spear-pillar',
  'mt-coronet/3f': 'spear-pillar',
  'mt-coronet/4f': 'spear-pillar',
  'mt-coronet/4f-small-room': 'spear-pillar',
  'mt-coronet/5f': 'spear-pillar',
  'mt-coronet/6f': 'spear-pillar',
  'mt-coronet/exterior-snowfall': 'spear-pillar',
  'mt-coronet/exterior-blizzard': 'spear-pillar',
  'distortion-world': 'spear-pillar',
  'spear-pillar/area': 'spear-pillar',
  'lake-acuity/cavern': 'spear-pillar',
  'lake-valor/cavern': 'spear-pillar',
  'roaming-sinnoh/area': 'spear-pillar',

  'sinnoh-route-222': 'sunyshore',
  'sunyshore-city': 'sunyshore',

  'sinnoh-sea-route-223': 'league',
  'sinnoh-pokemon-league': 'league',
  'sinnoh-victory-road/1f': 'league',
  'sinnoh-victory-road/2f': 'league',
  'sinnoh-victory-road/b1f': 'league',

  'trophy-garden': 'pastoria',

  'sinnoh-victory-road/inside': 'battle-zone',
  'sinnoh-victory-road/inside-b1f': 'battle-zone',
  'sinnoh-victory-road/inside-exit': 'battle-zone',
  'sinnoh-route-224': 'battle-zone',
  'sinnoh-route-225': 'battle-zone',
  'sinnoh-sea-route-226': 'battle-zone',
  'sinnoh-sea-route-226/island-house': 'battle-zone',
  'sinnoh-route-227': 'battle-zone',
  'sinnoh-route-228': 'battle-zone',
  'sinnoh-route-229': 'battle-zone',
  'sinnoh-sea-route-230': 'battle-zone',
  'resort-area': 'battle-zone',
  'stark-mountain': 'battle-zone',
  'stark-mountain/entrance': 'battle-zone',
  'stark-mountain/inside': 'battle-zone',
  'stark-mountain/heatran-chamber': 'battle-zone',
  'sendoff-spring': 'spear-pillar',
  'turnback-cave/before-pillar-1': 'hall-of-fame',
  'turnback-cave/pillar-1': 'hall-of-fame',
  'turnback-cave/between-pillars-1-and-2': 'hall-of-fame',
  'turnback-cave/pillar-2': 'hall-of-fame',
  'turnback-cave/between-pillars-2-and-3': 'hall-of-fame',
  'turnback-cave/pillar-3': 'hall-of-fame',
  'turnback-cave/after-pillar-3': 'hall-of-fame',
  'snowpoint-temple/1f': 'battle-zone',
  'snowpoint-temple/b1f': 'battle-zone',
  'snowpoint-temple/b2f': 'battle-zone',
  'snowpoint-temple/b3f': 'battle-zone',
  'snowpoint-temple/b4f': 'battle-zone',
  'snowpoint-temple/b5f': 'battle-zone',
};

/** Field moves an area needs on top of reaching it (e.g. a cave behind a boulder). */
export const PT_AREA_NEEDS: Record<string, PtRequirement[]> = {
  'oreburgh-gate/b1f': ['rock-smash'],
  'ravaged-path': ['rock-smash'],
  'sinnoh-route-206': ['bicycle'],
  'wayward-cave/1f': ['strength'],
  'mt-coronet/b1f': ['surf'],
  'fuego-ironworks': ['surf'],
  'sinnoh-route-218': ['surf'],
  'sinnoh-route-219': ['surf'],
  'sinnoh-sea-route-220': ['surf'],
  'sinnoh-route-221': ['surf'],
  'lake-acuity': ['rock-climb'],
  'sinnoh-sea-route-223': ['waterfall'],
  'sinnoh-victory-road/b1f': ['rock-climb'],
  ...Object.fromEntries([
    'entrance', 'dining-room', '2f', '2f-private-room', '2f-leftmost-room',
    '2f-left-room', '2f-middle-room', '2f-right-room', '2f-rightmost-room',
  ].map(room => [`old-chateau/${room}`, ['cut'] as PtRequirement[]])),
  ...Object.fromEntries(
    ['1f', 'b1f', 'b2f', 'b3f', 'b4f', 'b5f'].map(f => [`snowpoint-temple/${f}`, ['national-dex'] as PtRequirement[]]),
  ),
  ...Object.fromEntries([
    'sinnoh-route-224', 'sinnoh-route-225', 'sinnoh-sea-route-226', 'sinnoh-sea-route-226/island-house',
    'sinnoh-route-227', 'sinnoh-route-228', 'sinnoh-route-229', 'sinnoh-sea-route-230', 'resort-area',
    'stark-mountain', 'stark-mountain/entrance', 'stark-mountain/inside', 'stark-mountain/heatran-chamber',
  ].map(area => [area, ['national-dex'] as PtRequirement[]])),
};

/** Areas that hold one-off event Pokémon (Member Card, Oak's Letter, Azure Flute, Pokémon Ranger). */
export const PT_EVENT_AREAS = new Set([
  'newmoon-island',
  'flower-paradise',
  'sinnoh-hall-of-origin-1',
  'sinnoh-pokemart',
]);

/** Readable names for areas whose PokeAPI label is awkward. */
export const PT_AREA_LABELS: Record<string, string> = {
  'sinnoh-route-204/south-towards-jubilife-city': 'Route 204 (south)',
  'sinnoh-route-204/north-towards-floaroma-town': 'Route 204 (north)',
  'sinnoh-route-205/south-towards-floaroma-town': 'Route 205 (south)',
  'sinnoh-route-205/east-towards-eterna-city': 'Route 205 (north)',
  'sinnoh-route-210/south-towards-solaceon-town': 'Route 210 (south)',
  'sinnoh-route-210/west-towards-celestic-town': 'Route 210 (north)',
  'sinnoh-route-211/west-towards-eterna-city': 'Route 211 (west)',
  'sinnoh-route-211/east-towards-celestic-town': 'Route 211 (east)',
  'sinnoh-route-212/north-towards-hearthome-city': 'Route 212 (north)',
  'sinnoh-route-212/east-towards-pastoria-city': 'Route 212 (east)',
  'mt-coronet/1f-route-207': 'Mt. Coronet 1F (Route 207 side)',
  'mt-coronet/1f-route-211': 'Mt. Coronet 1F (Route 211 side)',
  'mt-coronet/1f-route-216': 'Mt. Coronet 1F (Route 216 side)',
  'mt-coronet/1f-from-exterior': 'Mt. Coronet 1F (summit path)',
  'mt-coronet/2f': 'Mt. Coronet 2F',
  'mt-coronet/3f': 'Mt. Coronet 3F',
  'mt-coronet/4f': 'Mt. Coronet 4F',
  'mt-coronet/4f-small-room': 'Mt. Coronet 4F (small room)',
  'mt-coronet/5f': 'Mt. Coronet 5F',
  'mt-coronet/6f': 'Mt. Coronet 6F',
  'mt-coronet/b1f': 'Mt. Coronet B1F',
  'mt-coronet/exterior-snowfall': 'Mt. Coronet summit (snowfall)',
  'mt-coronet/exterior-blizzard': 'Mt. Coronet summit (blizzard)',
  'oreburgh-mine/1f': 'Oreburgh Mine 1F',
  'oreburgh-mine/b1f': 'Oreburgh Mine B1F',
  'oreburgh-city/north-west-house': 'Oreburgh City (trade house)',
  'oreburgh-city/oreburgh-mining-museum': 'Oreburgh Mining Museum',
  'eterna-city/west-gate': 'Eterna City',
  'eterna-city/eterna-condominiums': 'Eterna Condominiums',
  'snowpoint-city/north-west-house': 'Snowpoint City (trade house)',
  'sinnoh-sea-route-226/island-house': 'Route 226 (island house)',
  'roaming-sinnoh/area': 'Roaming Sinnoh',
  'spear-pillar/area': 'Spear Pillar',
  'lake-verity/before-galactic-intervention': 'Lake Verity',
  'lake-verity/after-galactic-intervention': 'Lake Verity (after Galactic)',
  'ruin-maniac-cave/0-9-different-unown-caught': 'Ruin Maniac Cave',
  'ruin-maniac-cave/10-25-different-unown-caught': 'Ruin Maniac Cave (10+ Unown)',
  'maniac-tunnel/26-plus-different-unown-caught': 'Maniac Tunnel (all 26 Unown)',
  'sinnoh-pokemon-league': 'Pokémon League',
  'sinnoh-victory-road/inside': 'Victory Road (back cave)',
  'sinnoh-victory-road/inside-b1f': 'Victory Road (back cave B1F)',
  'sinnoh-victory-road/inside-exit': 'Victory Road (back cave exit)',
};
