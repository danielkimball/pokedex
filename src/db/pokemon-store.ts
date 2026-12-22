/** Pokémon rows. Written only by `commit` in save-store.ts. */

import { getDB, type PokemonRecord } from './schema';

export async function getAllPokemon(): Promise<PokemonRecord[]> {
  return (await getDB()).getAll('pokemon');
}
