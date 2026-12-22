import { SPECIES_TYPES, TYPES } from './types';

export const TYPE_COLOR: Record<string, string> = {
  Normal: '#8f98a0', Fighting: '#cf3f6a', Flying: '#87a3dc', Poison: '#a766c4', Ground: '#d2744a', Rock: '#b9a878',
  Bug: '#86b52c', Ghost: '#5269ad', Steel: '#5a8fa3', Fire: '#f58a3c', Water: '#4590d8', Grass: '#57b357',
  Electric: '#e8bf1f', Psychic: '#f26b74', Ice: '#5fc4b8', Dragon: '#0b6dc3', Dark: '#5b5468',
};

export function typesOf(species: number): string[] {
  return (SPECIES_TYPES[species] ?? []).filter(t => t >= 0).map(t => TYPES[t]);
}

/** Attack type -> [types it hits hard, types that resist it, types it can't touch], Gen 2-4 rules. */
const CHART: Record<string, [string, string, string]> = {
  Normal: ['', 'Rock Steel', 'Ghost'],
  Fire: ['Grass Ice Bug Steel', 'Fire Water Rock Dragon', ''],
  Water: ['Fire Ground Rock', 'Water Grass Dragon', ''],
  Electric: ['Water Flying', 'Electric Grass Dragon', 'Ground'],
  Grass: ['Water Ground Rock', 'Fire Grass Poison Flying Bug Dragon Steel', ''],
  Ice: ['Grass Ground Flying Dragon', 'Fire Water Ice Steel', ''],
  Fighting: ['Normal Ice Rock Dark Steel', 'Poison Flying Psychic Bug', 'Ghost'],
  Poison: ['Grass', 'Poison Ground Rock Ghost', 'Steel'],
  Ground: ['Fire Electric Poison Rock Steel', 'Grass Bug', 'Flying'],
  Flying: ['Grass Fighting Bug', 'Electric Rock Steel', ''],
  Psychic: ['Fighting Poison', 'Psychic Steel', 'Dark'],
  Bug: ['Grass Psychic Dark', 'Fire Fighting Poison Flying Ghost Steel', ''],
  Rock: ['Fire Ice Flying Bug', 'Fighting Ground Steel', ''],
  Ghost: ['Psychic Ghost', 'Dark Steel', 'Normal'],
  Dragon: ['Dragon', 'Steel', ''],
  Dark: ['Psychic Ghost', 'Fighting Dark Steel', ''],
  Steel: ['Ice Rock', 'Fire Water Electric Steel', ''],
};

/** Damage multipliers other than 1, by attacking type. */
export function matchups(species: number): { type: string; factor: number }[] {
  const defending = typesOf(species);
  return Object.entries(CHART).flatMap(([type, [strong, weak, none]]) => {
    const factor = defending.reduce((f, d) =>
      f * (strong.split(' ').includes(d) ? 2 : weak.split(' ').includes(d) ? 0.5 : none.split(' ').includes(d) ? 0 : 1), 1);
    return factor === 1 ? [] : [{ type, factor }];
  }).sort((a, b) => b.factor - a.factor);
}
