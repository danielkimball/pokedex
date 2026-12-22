/** Plain-English wording for encounter methods, conditions and "how to get" answers. */

import { SPECIES } from '../constants/species';
import type { HowToGet } from './how-to-get';
import type { Spot } from './encounters';

const METHOD: Record<string, string> = {
  walk: 'Wild', surf: 'Surfing', 'old-rod': 'Old Rod', 'good-rod': 'Good Rod', 'super-rod': 'Super Rod',
  'rock-smash': 'Rock Smash', headbutt: 'Headbutt', 'headbutt-low': 'Headbutt', 'headbutt-normal': 'Headbutt',
  'headbutt-high': 'Headbutt', gift: 'Gift', 'gift-egg': 'Egg gift', static: 'One-time battle',
  pokeflute: 'Poké Flute', 'squirt-bottle': 'SquirtBottle', 'wailmer-pail': 'Wailmer Pail',
  'devon-scope': 'Devon Scope', seaweed: 'Diving in seaweed', 'roaming-grass': 'Roaming', 'roaming-water': 'Roaming',
  'honey-tree': 'Honey Tree', 'feebas-tile-fishing': 'Fishing on its secret tiles', 'npc-trade': 'In-game trade',
  'pokemon-ranger': 'Pokémon Ranger gift', 'colosseum-bonus-disc-us': 'Colosseum bonus disc',
  'colosseum-bonus-disc-jpn': 'Colosseum bonus disc', 'pokemon-channel-pal': 'Pokémon Channel gift',
};

export function methodLabel(method: string): string {
  return METHOD[method] ?? method.replace(/-/g, ' ');
}

const CONDITION: Record<string, string> = {
  'swarm-yes': 'during a swarm',
  'radar-on': 'with the Poké Radar',
  'radio-hoenn': 'with Hoenn Sound on the radio',
  'radio-sinnoh': 'with Sinnoh Sound on the radio',
  'tv-option-red': 'if you picked red on TV',
  'item-odd-keystone': 'with the Odd Keystone',
  'item-adamant-orb': 'with the Adamant Orb',
  'item-lustrous-orb': 'with the Lustrous Orb',
  'headbutt-tree-common': 'common trees',
  'headbutt-tree-rare': 'rare trees',
  'headbutt-tree-secret': 'secret trees',
  'bug-catching-contest-yes': 'Bug-Catching Contest',
  'first-party-pokemon-high-friendship': 'with a friendly lead Pokémon',
  'backlot-mentioned': "after Mr. Backlot mentions it",
  'honey-tree-group-a': 'common honey trees',
  'honey-tree-group-b': 'uncommon honey trees',
  'honey-tree-group-c': 'Munchlax honey trees',
  'other-virtual-console': 'event only',
  'other-correct-password': 'with the right password',
  'other-event-arceus-in-party': 'with an event Arceus',
  'other-regirock-regice-registeel-in-party': 'with all three Regis in your party',
  'other-received-kanto-starter': 'after getting a Kanto starter',
  'other-talk-to-cynthias-grandmother': "after talking to Cynthia's grandmother",
  'other-talked-to-32-people-underground': 'after greeting 32 people Underground',
  'other-snorlax-11-beat-league': 'after the League, if you missed Snorlax',
  'other-giratina-not-caught-in-distortion-world': 'if you skipped it in the Distortion World',
  'story-progress-national-dex': 'after the National Dex',
  'story-progress-before-national-dex': 'before the National Dex',
  'story-progress-hall-of-fame': 'after the Hall of Fame',
  'story-progress-beat-red': 'after beating Red',
  'story-progress-beat-elite-four-round-two': 'after the Elite Four rematch',
  'story-progress-awakened-beasts': 'after waking the beasts in Burned Tower',
  'story-progress-zephyr-badge': 'after the Zephyr Badge',
  'story-progress-receive-tm-from-claire': "after Clair's TM",
  'story-progress-returned-machine-part': 'after returning the Machine Part',
  'story-progress-vermilion-copycat': 'after the Copycat side quest',
  'story-progress-oak-eterna-city': 'after meeting Oak in Eterna City',
  'story-progress-beat-galactic-coronet': 'after Mt. Coronet',
  'story-progress-beat-team-galactic-iron-island': 'after Iron Island',
  'story-progress-cure-eldritch-nightmares': "after curing the sailor's son",
  'story-progress-defeat-mars': 'after beating Mars',
  'story-progress-defeat-jupiter': 'after beating Jupiter',
};

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function conditionLabel(slug: string): string {
  if (CONDITION[slug]) return CONDITION[slug];
  let m = /^weekday-(\w+)$/.exec(slug);
  if (m) return `${cap(m[1])}s`;
  m = /^coins-(\d+)$/.exec(slug);
  if (m) return `${Number(m[1]).toLocaleString('en-US')} coins`;
  m = /^starter-(\w+)$/.exec(slug);
  if (m) return `if you started with ${cap(m[1])}`;
  m = /^slot2-(\w+)$/.exec(slug);
  if (m) return `with ${{ firered: 'FireRed', leafgreen: 'LeafGreen' }[m[1]] ?? cap(m[1])} in the GBA slot`;
  m = /^trade-(.+)$/.exec(slug);
  if (m) return `for ${cap(m[1]).replace('-m', '♂').replace('-f', '♀')}`;
  m = /^item-(.+)$/.exec(slug);
  if (m) return `from the ${m[1].split('-').map(cap).join(' ')}`;
  m = /^great-marsh-daily-slot/.exec(slug);
  if (m) return 'daily binocular Pokémon';
  m = /^johto-safari-blocks-(\w+)-min-(\d+)$/.exec(slug);
  if (m) return `${m[2]}+ ${m[1]} block points`;
  return slug.replace(/^(story-progress|other|item)-/, '').replace(/-/g, ' ');
}

export function conditionLabels(spot: Spot): string[] {
  return spot.conditions.map(conditionLabel);
}

export function placeLabel(spot: Spot): string {
  if (spot.method.startsWith('roaming')) return spot.place;
  return spot.part ? `${spot.place} · ${spot.part}` : spot.place;
}

export function levelLabel(spot: Spot): string {
  return spot.min === spot.max ? `Lv ${spot.min}` : `Lv ${spot.min}–${spot.max}`;
}

const TIME_LABEL: Record<number, string> = {
  1: 'Morning', 2: 'Day', 3: 'Morning & day', 4: 'Night', 5: 'Morning & night', 6: 'Day & night',
};
/** Empty when it appears at any hour. */
export function timeLabel(spot: Spot): string {
  return TIME_LABEL[spot.times] ?? '';
}

function evolveText(method: string, from: string): string {
  const level = /^Level (\d+)(.*)$/.exec(method);
  if (level) return `Evolve ${from} at Lv ${level[1]}${level[2]}`;
  if (method.startsWith('Level up')) return `Evolve ${from}: ${method.charAt(0).toLowerCase()}${method.slice(1)}`;
  if (/^Friendship/.test(method)) return `Evolve ${from} with high friendship${method.slice('Friendship'.length).toLowerCase()}`;
  if (method === 'Trade') return `Trade ${from} to evolve it`;
  if (method.startsWith('Trade')) return `Trade ${from}${method.slice('Trade'.length)}`;
  if (/Stone/.test(method)) return `Use a ${method} on ${from}`;
  return `Evolve ${from}: ${method}`;
}

/** One line for list rows: the single easiest way to get it. */
export function howToSummary(how: HowToGet): string {
  switch (how.kind) {
    case 'catch': {
      const s = how.spots[0];
      const odds = s.rate > 0 ? ` ${s.rate}%` : '';
      return `${s.place} · ${methodLabel(s.method)}${odds}`;
    }
    case 'evolve': return evolveText(how.method, SPECIES[how.from]);
    case 'breed': return `Breed ${SPECIES[how.from]}`;
    case 'transfer': return `Bring over from ${listGames(how.games)}`;
    case 'event': return 'Event only';
    case 'absent': return 'Not in this generation';
  }
}

function listGames(games: readonly string[]): string {
  if (games.length <= 2) return games.join(' or ');
  return `${games.slice(0, 2).join(', ')} +${games.length - 2}`;
}
