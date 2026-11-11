/**
 * Pokemon record persistence operations.
 */

import { getDB, type PokemonRecord } from './schema';

export async function getPokemonById(id: string): Promise<PokemonRecord | undefined> {
  const db = await getDB();
  return db.get('pokemon', id);
}

export async function getPokemonBySave(saveId: string): Promise<PokemonRecord[]> {
  const db = await getDB();
  return db.getAllFromIndex('pokemon', 'by-save', saveId);
}

export async function getPokemonBySpecies(species: number): Promise<PokemonRecord[]> {
  const db = await getDB();
  return db.getAllFromIndex('pokemon', 'by-species', species);
}

export async function getAllPokemon(): Promise<PokemonRecord[]> {
  const db = await getDB();
  return db.getAll('pokemon');
}

