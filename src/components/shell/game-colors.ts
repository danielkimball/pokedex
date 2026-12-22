import type { Game } from '../../core/constants/games';

/** The colour of each cartridge. */
export const GAME_COLOR: Record<Game, string> = {
  Red: '#d8342b', Blue: '#2f63c9', Yellow: '#e2b400',
  Gold: '#c39a2e', Silver: '#8f9cab', Crystal: '#3fa7c4',
  Ruby: '#b3202c', Sapphire: '#2356b5', Emerald: '#1c9153', FireRed: '#e4572a', LeafGreen: '#4f9f35',
  Diamond: '#5a8fc7', Pearl: '#c98aa8', Platinum: '#6f7787', HeartGold: '#d19a22', SoulSilver: '#7f93ad',
};
export const gameColor = (game: string | null | undefined) => GAME_COLOR[game as Game] ?? '#5a7079';
