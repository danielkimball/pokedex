import { describe, it, expect } from 'vitest';
import { buildPlatinumPlan, stageFromBadges } from '../core/constants/platinum-guide';
import { PT_STAGE_INDEX, PT_AREA_STAGE, PT_REQUIREMENTS, PT_STAGES } from '../core/constants/platinum-route';
import { PT_ENCOUNTERS, PT_SINNOH_DEX } from '../core/constants/platinum-data.generated';
import { readGen4Pokedex } from '../core/parser/pokedex-reader';

const plan = buildPlatinumPlan();
const at = (species: number) => plan[species - 1];
const stage = (id: string) => PT_STAGE_INDEX[id];

describe('Platinum route map', () => {
  it('assigns every encounter area and requirement to a real stage', () => {
    for (const e of PT_ENCOUNTERS) {
      if (['newmoon-island', 'flower-paradise', 'sinnoh-hall-of-origin-1', 'sinnoh-pokemart'].includes(e.a)) continue;
      expect(PT_AREA_STAGE[e.a], e.a).toBeDefined();
    }
    for (const id of [...Object.values(PT_AREA_STAGE), ...Object.values(PT_REQUIREMENTS).map(r => r.stage)]) {
      expect(PT_STAGE_INDEX[id], id).toBeDefined();
    }
  });

  it('has the 210-entry Platinum Sinnoh dex', () => {
    expect(PT_SINNOH_DEX).toHaveLength(210);
    expect(PT_SINNOH_DEX[0]).toBe(387);
    expect(PT_SINNOH_DEX.at(-1)).toBe(487);
  });
});

describe('Platinum catch plan', () => {
  it('places story Pokémon at the right stage', () => {
    expect(at(387).stage).toBe(stage('twinleaf'));      // Turtwig, Route 201
    expect(at(129).stage).toBe(stage('twinleaf'));      // Magikarp, Old Rod from Jubilife
    expect(at(441).stage).toBe(stage('eterna'));        // Chatot, trade a Buizel in Eterna
    expect(at(446).stage).toBe(stage('eterna'));        // Munchlax, honey trees
    expect(at(443).stage).toBe(stage('hearthome'));     // Gible, Wayward Cave hidden entrance
    expect(at(133).stage).toBe(stage('hearthome'));     // Eevee from Bebe — no National Dex in Pt
    expect(at(479).stage).toBe(stage('hearthome'));     // Rotom — Old Chateau needs Cut
    expect(at(175).stage).toBe(stage('hearthome'));     // Togepi Egg after the Galactic Building
    expect(at(447).stage).toBe(stage('canalave'));      // Riolu Egg, Iron Island
    expect(at(487).stage).toBe(stage('spear-pillar'));  // Giratina, Distortion World
    expect(at(473).stage).toBe(stage('snowpoint'));     // Mamoswine via the Move Relearner
    expect(at(147).stage).toBe(stage('hall-of-fame'));  // Dratini needs the Super Rod
  });

  it('gates post-game unlocks behind the National Dex', () => {
    for (const species of [29, 84, 144, 324, 485]) {      // Radar, swarm, roamer, Battle Zone, Heatran
      expect(at(species).stage, String(species)).toBeGreaterThanOrEqual(stage('national-dex'));
    }
  });

  it('can register 191 Sinnoh dex entries by the National Dex without trading', () => {
    const reachable = PT_SINNOH_DEX.filter(s => at(s).stage !== null && at(s).stage! <= stage('national-dex'));
    expect(reachable.length).toBe(191);
    const outside = PT_SINNOH_DEX.filter(s => at(s).stage === null);
    // Murkrow/Misdreavus lines, Glameow/Stunky lines, and trade evolutions.
    expect(outside).toEqual(expect.arrayContaining([198, 200, 429, 430, 431, 434, 65, 68, 76, 464, 466, 467, 477]));
  });

  it('labels what one Platinum cannot produce', () => {
    expect(at(198).outside).toMatch(/Diamond\/Pearl/);
    expect(at(65).outside).toMatch(/^Trade evolution/);
    expect(at(1).outside).toMatch(/HeartGold\/SoulSilver.*Pal Park from FireRed\/LeafGreen/);
    expect(at(491).outside).toBe('Event distribution only');
  });

  it('never breeds a baby from a parent that only exists by evolving that baby', () => {
    for (const entry of plan) {
      for (const way of entry.ways.filter(w => w.kind === 'breed')) {
        const parent = at(way.from!);
        const independent = parent.ways.some(w => w.kind !== 'evolve' || w.from !== entry.species);
        expect(independent, `${entry.species} bred from ${way.from}`).toBe(true);
      }
    }
    // Magby only via Magmar caught at Fuego Ironworks (Surf), not before.
    expect(at(240).stage).toBe(stage('canalave'));
  });

  it('asks for several of a base Pokémon when its family branches', () => {
    expect(at(133).copies?.count).toBe(7);  // Eevee
    expect(at(280).copies?.count).toBe(2);  // Ralts → Gardevoir / Gallade
    expect(at(290).copies).toBeUndefined(); // one Nincada gives Ninjask + Shedinja
  });

  it('uses Trainer ID parity for Skull vs Armor Fossil', () => {
    const odd = buildPlatinumPlan({ trainerId: 12345 });
    expect(odd[408 - 1].stage).toBe(stage('eterna'));   // Cranidos
    expect(odd[410 - 1].stage).toBeNull();              // Shieldon
    expect(odd[410 - 1].outside).toMatch(/Skull Fossil/);
    const even = buildPlatinumPlan({ trainerId: 12344 });
    expect(even[410 - 1].stage).toBe(stage('eterna'));
    expect(even[408 - 1].stage).toBeNull();
  });
});

describe('starter choice', () => {
  it('moves the two starters you did not pick (and their lines) to trades', () => {
    const turtwig = buildPlatinumPlan({ starter: 387 });
    expect(turtwig[387 - 1].stage).toBe(stage('twinleaf'));
    expect(turtwig[390 - 1].stage).toBeNull();
    expect(turtwig[390 - 1].outside).toMatch(/one starter/);
    expect(turtwig[392 - 1].stage).toBeNull();          // Infernape
    expect(at(390).ways[0].detail).toMatch(/Pick one/);  // no save: all three, flagged
  });
});

describe('stageFromBadges', () => {
  it('follows Platinum gym order, not badge-case bit order', () => {
    expect(stageFromBadges(0)).toBe(0);
    expect(stageFromBadges(0b1)).toBe(stage('eterna'));                    // Coal
    expect(stageFromBadges(0b1_0011)).toBe(stage('veilstone'));            // Coal, Forest, Relic
    expect(stageFromBadges(0b1_0111)).toBe(stage('pastoria'));             // + Cobble
    expect(stageFromBadges(0xff)).toBe(stage('league'));
    expect(PT_STAGES[stage('hearthome')].badge?.name).toBe('Relic Badge');
  });
});

describe('readGen4Pokedex', () => {
  it('reads caught/seen bits after the 0xBEEFCAFE magic', () => {
    const general = new Uint8Array(0xCF2C);
    const at = 0x1328;
    general.set([0xFE, 0xCA, 0xEF, 0xBE], at);
    const setBit = (base: number, species: number) => { general[base + ((species - 1) >> 3)] |= 1 << ((species - 1) & 7); };
    setBit(at + 4, 387);          // caught Turtwig
    setBit(at + 4 + 0x40, 387);   // seen Turtwig
    setBit(at + 4 + 0x40, 493);   // seen Arceus
    const dex = readGen4Pokedex(general, 'Pt')!;
    expect([...dex.caught]).toEqual([387]);
    expect([...dex.seen]).toEqual([387, 493]);
  });

  it('returns null without the magic', () => {
    expect(readGen4Pokedex(new Uint8Array(0xCF2C), 'Pt')).toBeNull();
  });
});
