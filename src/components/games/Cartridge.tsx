import type { SaveRecord } from '../../db/schema';
import { gameLabel } from '../../core/constants/games';
import { gameColor } from '../shell/game-colors';
import './games.css';

/** A save as the cartridge it came from. Each generation keeps its own shape. */
export function Cartridge({ save }: { save: SaveRecord }) {
  return (
    <span className="cart" data-gen={save.generation ?? 4} style={{ '--cart': gameColor(save.game) } as React.CSSProperties}>
      <span className="cart__label"><b>{gameLabel(save).replace(/([a-z])([A-Z])/, '$1\u200b$2')}</b></span>
      {save.editedAt && <em aria-label="Has changes for your emulator" />}
    </span>
  );
}
