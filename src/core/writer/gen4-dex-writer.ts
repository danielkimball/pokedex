/**
 * Register a received Pokémon in a Gen 4 Pokédex, the way a trade does: caught,
 * seen, genders, forms and language. Follows Pokedex_SetMonCaughtFlag in the
 * HeartGold decompilation, with field offsets from PKHeX's Zukan4.
 */

import type { GameVersion } from '../parser/save-detector';
import type { Pokemon } from '../parser/pokemon-parser';

const REGION = 0x40;
const CAUGHT = 4;
const SEEN = CAUGHT + REGION;
const GENDER_FIRST = SEEN + REGION;
const GENDER_SECOND = GENDER_FIRST + REGION;
const SPINDA_PID = GENDER_SECOND + REGION;
const FORMS = SPINDA_PID + 4;
const MAGIC = 0xbeefcafe;

/** DP only tracks foreign-language entries for these. */
const DP_LANGUAGE_SPECIES = [23, 25, 54, 77, 120, 129, 202, 214, 215, 216, 228, 278, 287, 315];

/** Forms seen, packed as `bits`-wide values; all ones means "empty". */
interface FormField { at: number; bits: number; count: number }

function formField(species: number, version: GameVersion): FormField | null {
  if (species === 422) return { at: FORMS, bits: 1, count: 2 };
  if (species === 423) return { at: FORMS + 1, bits: 1, count: 2 };
  if (species === 412) return { at: FORMS + 2, bits: 2, count: 3 };
  if (species === 413) return { at: FORMS + 3, bits: 2, count: 3 };
  if (version === 'DP') return null;
  const late = FORMS + (version === 'HGSS' ? 0x3c : 0x20) + 0x1f4;
  if (species === 479) return { at: late, bits: 3, count: 6 };
  if (species === 492) return { at: late + 4, bits: 1, count: 2 };
  if (species === 487) return { at: late + 5, bits: 1, count: 2 };
  if (species === 172 && version === 'HGSS') return { at: late + 6, bits: 2, count: 3 };
  return null;
}

function setBit(dex: Uint8Array, region: number, species: number, on = true): void {
  const at = region + ((species - 1) >> 3);
  const bit = 1 << ((species - 1) & 7);
  if (on) dex[at] |= bit;
  else dex[at] &= ~bit;
}

function hasBit(dex: Uint8Array, region: number, species: number): boolean {
  return ((dex[region + ((species - 1) >> 3)] >> ((species - 1) & 7)) & 1) === 1;
}

/** Forms are stored in the order they were first seen. */
function insertForm(dex: Uint8Array, { at, bits, count }: FormField, form: number, firstSighting: boolean): void {
  const bytes = Math.ceil((bits * count) / 8);
  const empty = (1 << bits) - 1;
  let packed = 0;
  for (let i = 0; i < bytes; i++) packed |= dex[at + i] << (8 * i);
  const forms = Array.from({ length: count }, (_, i) => (packed >> (i * bits)) & empty);
  if (bits === 1) {
    // No room for an "empty" value: two equal bits mean only one form has been seen.
    if (firstSighting) forms[0] = forms[1] = form;
    else if (forms[0] === forms[1] && forms[0] !== form) forms[1] = form;
    else return;
  } else {
    const free = forms.indexOf(empty);
    if (forms.includes(form) || free < 0) return;
    forms[free] = form;
  }
  const mask = (1 << (bits * count)) - 1;
  const next = (packed & ~mask) | forms.reduce((v, f, i) => v | (f << (i * bits)), 0);
  for (let i = 0; i < bytes; i++) dex[at + i] = (next >> (8 * i)) & 0xff;
}

/** Unown letters: a 28-byte list ending at the first 0xFF. */
function insertUnown(dex: Uint8Array, list: number, letter: number): void {
  for (let at = list; at < list + 0x1c; at++) {
    if (dex[at] === letter) return;
    if (dex[at] === 0xff) { dex[at] = letter; return; }
  }
}

/** Deoxys squeezes four 4-bit forms into the unused last byte of the caught and seen flags. */
function insertDeoxys(dex: Uint8Array, form: number): void {
  const nibbles = [CAUGHT, SEEN].flatMap(region => [0, 4].map(shift => ({ at: region + REGION - 1, shift })));
  for (const { at, shift } of nibbles) {
    const value = (dex[at] >> shift) & 0xf;
    if (value === form) return;
    if (value === 0xf) {
      dex[at] = (dex[at] & ~(0xf << shift)) | (form << shift);
      return;
    }
  }
}

export function registerInGen4Dex(
  dex: Uint8Array,
  version: GameVersion,
  mon: Pick<Pokemon, 'species' | 'pid' | 'gender' | 'form' | 'language'>,
): void {
  const magic = (dex[0] | (dex[1] << 8) | (dex[2] << 16) | (dex[3] << 24)) >>> 0;
  if (magic !== MAGIC) throw new Error('Couldn’t find the Pokédex in this save.');
  const { species } = mon;
  const female = mon.gender === 1;
  const firstSighting = !hasBit(dex, SEEN, species);
  if (firstSighting) {
    if (species === 327) for (let i = 0; i < 4; i++) dex[SPINDA_PID + i] = (mon.pid >>> (8 * i)) & 0xff;
    setBit(dex, GENDER_FIRST, species, female);
    setBit(dex, GENDER_SECOND, species, female);
  } else if (hasBit(dex, GENDER_FIRST, species) === hasBit(dex, GENDER_SECOND, species)) {
    setBit(dex, GENDER_SECOND, species, female);
  }
  setBit(dex, SEEN, species);
  setBit(dex, CAUGHT, species);

  const form = mon.form ?? 0;
  if (species === 386) insertDeoxys(dex, form);
  if (species === 201) {
    insertUnown(dex, FORMS + 4, form);
    // HeartGold and SoulSilver keep a second list for letters caught.
    if (version === 'HGSS') insertUnown(dex, FORMS + 0x20, form);
  }
  const field = formField(species, version);
  if (field) insertForm(dex, field, species === 172 ? (form === 1 ? 2 : mon.gender) : form, firstSighting);

  const language = { 1: 0, 2: 1, 3: 2, 4: 4, 5: 3, 7: 5 }[mon.language];
  if (language === undefined) return;
  const index = version === 'DP' ? 1 + DP_LANGUAGE_SPECIES.indexOf(species) : species;
  if (index > 0) dex[FORMS + (version === 'HGSS' ? 0x3c : 0x20) + index] |= 1 << language;
}
