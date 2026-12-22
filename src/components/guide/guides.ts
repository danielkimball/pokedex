import type { Game } from '../../core/constants/games';

/** Games with a written story guide. The others only have the hunt list. */
const WITH_GUIDE: readonly Game[] = ['Yellow', 'Diamond', 'Pearl', 'Platinum', 'HeartGold', 'SoulSilver'];
export const gameHasGuide = (game: string): boolean => (WITH_GUIDE as readonly string[]).includes(game);
export const GUIDE_GAMES = WITH_GUIDE;
