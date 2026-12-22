/**
 * Real save files are personal and never in the repo. Put them in game_saves/ (ignored
 * by Git) or point POKEDEX_SAVES at a folder; tests that need one skip when it's absent.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const DIR = process.env.POKEDEX_SAVES ?? resolve('game_saves');

export function realSave(name: RegExp): ArrayBuffer | null {
  const file = existsSync(DIR) ? readdirSync(DIR).find(f => name.test(f) && /\.(sav|dsv)$/i.test(f)) : undefined;
  if (!file) return null;
  const { buffer, byteOffset, byteLength } = readFileSync(resolve(DIR, file));
  return buffer.slice(byteOffset, byteOffset + byteLength) as ArrayBuffer;
}
