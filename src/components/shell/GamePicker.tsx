import { GAMES, gameGeneration } from '../../core/dex/encounters';
import { genLabel, type Game } from '../../core/constants/games';
import { saveFor } from '../../state/collection';
import { useAppStore, type DexScope } from '../../state/store';
import { CheckIcon } from '../kit/icons';
import { Sheet } from '../kit/kit';
import { GAME_COLOR } from './game-colors';

/** Choose which game the dex, hunt list and home screen are about. */
export function GamePicker({ onClose }: { onClose: () => void }) {
  const scope = useAppStore(s => s.scope);
  const setScope = useAppStore(s => s.setScope);
  const saves = useAppStore(s => s.saves);
  const option = (id: DexScope, name: string, note: string, color: string) => (
    <button key={id} type="button" className="picker__game" aria-pressed={scope === id} onClick={() => { setScope(id); onClose(); }}>
      <i style={{ background: color }} />
      <span>{name}<small>{note}</small></span>
      {scope === id && <CheckIcon size={18} />}
    </button>
  );
  const note = (game: Game) => {
    const save = saveFor(saves, game);
    return save ? `${save.trainerName} · ${save.caught?.length ?? 0} caught` : 'No save yet';
  };
  const owned = GAMES.filter(g => saveFor(saves, g)).reverse();
  return (
    <Sheet title="Which game?" onClose={onClose}>
      <div className="picker">
        {owned.map(g => option(g, g, note(g), GAME_COLOR[g]))}
        {option('all', 'All my games', 'Caught anywhere, ever', '#14242b')}
        {[4, 3, 2, 1].map(gen => {
          const rest = GAMES.filter(g => gameGeneration(g) === gen && !owned.includes(g));
          return rest.length > 0 && (
            <section key={gen}>
              <h3>{genLabel(gen)}</h3>
              <div className="picker__chips">
                {rest.map(g => (
                  <button key={g} type="button" aria-pressed={scope === g} onClick={() => { setScope(g); onClose(); }}>
                    <i style={{ background: GAME_COLOR[g] }} />{g}
                  </button>
                ))}
              </div>
            </section>
          );
        })}
      </div>
    </Sheet>
  );
}
