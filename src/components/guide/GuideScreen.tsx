/** Catch them as you play: the story in order, with what's new at each stop. */

import { useState } from 'react';
import type { Game } from '../../core/constants/games';
import { saveFor } from '../../state/collection';
import { useAppStore } from '../../state/store';
import { TitleBar } from '../shell/TitleBar';
import { GUIDE_GAMES, gameHasGuide } from './guides';
import { PlatinumGuide } from './PlatinumGuide';
import { StoryGuide } from './StoryGuide';
import './guide.css';

export function GuideScreen() {
  const scope = useAppStore(s => s.scope);
  const saves = useAppStore(s => s.saves);
  const [game, setGame] = useState<Game>(() =>
    (gameHasGuide(scope) ? scope as Game : [...GUIDE_GAMES].reverse().find(g => saveFor(saves, g)) ?? 'HeartGold'));
  return (
    <div className="guide">
      <TitleBar title="Story guide">
        <select className="game-select" aria-label="Game" value={game} onChange={e => setGame(e.target.value as Game)}>
          {[...GUIDE_GAMES].reverse().map(g => <option key={g} value={g}>{g}</option>)}
        </select>
      </TitleBar>
      {game === 'Platinum' ? <PlatinumGuide /> : <StoryGuide key={game} game={game} />}
    </div>
  );
}
