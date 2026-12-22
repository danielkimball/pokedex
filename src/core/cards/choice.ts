/** Which artwork the player picked for a Pokémon, when its era printed more than one. */

const KEY = 'pokedex-card-art';

function load(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}');
  } catch {
    return {};
  }
}

const choices = load();
/** Survives moves between games, box slots and HOME. */
const keyOf = (mon: { species: number; pid: number; otId: number }) => `${mon.species}-${mon.pid}-${mon.otId}`;

export function chosenCard(mon: { species: number; pid: number; otId: number }): string | undefined {
  return choices[keyOf(mon)];
}

export function chooseCard(mon: { species: number; pid: number; otId: number }, cardId: string): void {
  choices[keyOf(mon)] = cardId;
  localStorage.setItem(KEY, JSON.stringify(choices));
}
