/** "Where should it go?" for one or more Pokémon that are in the same place. */

import { useState } from 'react';
import { gameLabel } from '../../core/constants/games';
import { displayName } from '../../core/dex/mon-facts';
import { arrivalNotes, arriveIssue, canEditFamily, leaveIssue } from '../../core/transfer/move-rules';
import { byNewestGame, isHomeMon, type OwnedMon } from '../../state/collection';
import { HOME, moveMons } from '../../state/actions/transfer';
import { useAppStore } from '../../state/store';
import { Ball, CheckIcon } from '../kit/icons';
import { Button, MonSprite, Sheet } from '../kit/kit';
import { gameColor } from '../shell/game-colors';
import './boxes.css';

const LOCKED = 'View-only: moves aren’t tested on this game’s saves yet.';

export function MoveSheet({ mons, onClose, onMoved }: { mons: OwnedMon[]; onClose: () => void; onMoved?: () => void }) {
  const saves = useAppStore(s => s.saves);
  const say = useAppStore(s => s.say);
  const [to, setTo] = useState<string | null>(null);
  const [moving, setMoving] = useState(false);

  const from = isHomeMon(mons[0]) ? HOME : mons[0].saveId;
  const source = saves.find(s => s.id === from);
  const what = mons.length === 1 ? displayName(mons[0]) : `${mons.length} Pokémon`;
  const first = (check: (m: OwnedMon) => string | null) => {
    for (const m of mons) {
      const issue = check(m);
      if (issue) return mons.length === 1 ? issue : `${displayName(m)}: ${issue}`;
    }
    return null;
  };
  const stuck = source && !canEditFamily(source.gameVersion) ? LOCKED : first(leaveIssue);

  const places = [
    ...(from === HOME ? [] : [{ id: HOME, name: 'HOME', note: 'Storage in this app', issue: null as string | null, color: '#c9142d' }]),
    ...[...saves].sort(byNewestGame).filter(s => s.id !== from).map(s => ({
      id: s.id,
      name: gameLabel(s),
      note: `${s.trainerName} · ${s.totalPokemon} Pokémon`,
      issue: canEditFamily(s.gameVersion) ? first(m => arriveIssue(m, s.gameVersion)) : LOCKED,
      color: gameColor(s.game),
    })),
  ];
  const target = saves.find(s => s.id === to);
  const notes = target ? [...new Set(mons.flatMap(m => arrivalNotes(m, target.gameVersion)))] : [];

  const move = async () => {
    if (!to) return;
    setMoving(true);
    try {
      await moveMons(mons.map(m => m.id), from, to);
      say(`${what} moved to ${target ? gameLabel(target) : 'HOME'}`);
      onMoved?.();
      onClose();
    } catch (error) {
      say(error instanceof Error ? error.message : 'That move didn’t work. Nothing was changed.', true);
      setMoving(false);
    }
  };

  return (
    <Sheet title={`Move ${what}`} onClose={onClose}>
      <div className="move__mons">{mons.slice(0, 12).map(m => <MonSprite key={m.id} mon={m} size={48} />)}{mons.length > 12 && <b>+{mons.length - 12}</b>}</div>
      {stuck ? <p className="move__stuck">{stuck}</p> : (
        <>
          <div className="picker">
            {places.map(p => (
              <button key={p.id} type="button" className="picker__game" disabled={p.issue !== null} aria-pressed={to === p.id} onClick={() => setTo(p.id)}>
                {p.id === HOME ? <Ball size={24} /> : <i style={{ background: p.color }} />}
                <span>{p.name}<small>{p.issue ?? p.note}</small></span>
                {to === p.id && <CheckIcon size={18} />}
              </button>
            ))}
          </div>
          {notes.length > 0 && <ul className="move__notes">{notes.map(n => <li key={n}>{n}</li>)}</ul>}
          <Button kind="solid" className="btn--wide" disabled={!to || moving} onClick={move}>
            {moving ? 'Moving…' : to ? `Move to ${target ? gameLabel(target) : 'HOME'}` : 'Pick a place'}
          </Button>
          <p className="note move__after">A backup is kept. Then put the changed save back in your emulator from the game’s page.</p>
        </>
      )}
    </Sheet>
  );
}
