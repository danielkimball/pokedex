/** One save: who plays it, keep it up to date, put it back, and its backups. */

import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { gameLabel, type Game } from '../../core/constants/games';
import { canEditFamily } from '../../core/transfer/move-rules';
import { deleteBackup, downloadBackup, listBackups } from '../../db/backup-store';
import { deleteSave } from '../../db/save-store';
import { restoreBackup, refreshStore } from '../../state/actions/persist';
import { writeBackToLinkedFile } from '../../state/actions/save-to-file';
import { limitOf } from '../../state/collection';
import { useAppStore } from '../../state/store';
import { BoxIcon, CardsIcon, DexIcon } from '../kit/icons';
import { Button, Empty, Progress, Sheet } from '../kit/kit';
import { TitleBar } from '../shell/TitleBar';
import { AddSave } from './AddSave';
import { Cartridge } from './Cartridge';

const when = (time: number) => new Date(time).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
type Backup = Awaited<ReturnType<typeof listBackups>>[number];

export function GameScreen() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const save = useAppStore(s => s.saves.find(x => x.id === id));
  const mons = useAppStore(s => s.mons);
  const say = useAppStore(s => s.say);
  const setScope = useAppStore(s => s.setScope);
  const [backups, setBackups] = useState<Backup[]>([]);
  const [open, setOpen] = useState<Backup | 'remove' | null>(null);

  const reload = useCallback(() => listBackups(id).then(setBackups), [id]);
  useEffect(() => { void reload(); }, [reload, save?.importDate]);

  if (!save) {
    return <><TitleBar title="Game" /><Empty title="This save isn’t here any more"><Link className="btn btn--soft" to="/">Home</Link></Empty></>;
  }
  const game = save.game as Game | undefined;
  const name = gameLabel(save);
  const limit = limitOf(game ?? 'all');
  const caught = save.caught?.length ?? 0;
  const first = mons.filter(m => m.saveId === save.id);
  const badges = countBits(save.badges ?? 0);

  const attempt = async (task: () => Promise<string | void>) => {
    try {
      const done = await task();
      if (done) say(done);
    } catch (error) {
      say(error instanceof Error ? error.message : 'That didn’t work.', true);
    }
  };
  const putBack = () => attempt(async () => {
    const result = await writeBackToLinkedFile(save.id);
    if (result === 'written') return `${name} written to its file`;
    if (result === 'downloaded') return 'Now import that file in your emulator';
  });
  const openWith = (to: string) => {
    if (game) setScope(game);
    navigate(to);
  };

  return (
    <div className="game">
      <TitleBar title={name} />
      <section className="game__top">
        <Cartridge save={save} />
        <dl>
          <div><dt>Trainer</dt><dd>{save.trainerName}</dd></div>
          <div><dt>ID No.</dt><dd>{String(save.trainerId).padStart(5, '0')}</dd></div>
          {badges > 0 && <div><dt>Badges</dt><dd>{badges}</dd></div>}
          <div><dt>Pokémon</dt><dd>{save.totalPokemon}</dd></div>
        </dl>
      </section>
      <section className="game__dex">
        <p><b>{caught}</b> of {limit} caught</p>
        <Progress value={caught} max={limit} />
      </section>
      <div className="game__keys">
        <button type="button" onClick={() => openWith('/dex')}><DexIcon size={22} />Dex</button>
        <button type="button" onClick={() => navigate(`/cards/${first[0]?.id}`, { state: { ids: first.map(m => m.id) } })} disabled={!first.length}><CardsIcon size={22} />Cards</button>
        <button type="button" onClick={() => navigate(`/boxes?in=${save.id}`)}><BoxIcon size={22} />Boxes</button>
      </div>

      <section className={`card game__file${save.editedAt ? ' is-waiting' : ''}`}>
        <h2>{save.editedAt ? 'Changes to put back' : 'Save file'}</h2>
        <p className="note">
          {save.editedAt
            ? `You moved or sorted Pokémon on ${when(save.editedAt)}. Send the new save to your emulator before you play again.`
            : `Read ${when(save.importDate)} from ${save.filename}.`}
        </p>
        <div className="stack">
          <Button kind={save.editedAt ? 'solid' : 'soft'} className="btn--wide" onClick={putBack}>Send to emulator</Button>
          <AddSave kind={save.editedAt ? 'soft' : 'solid'} className="btn--wide">Update from a newer save</AddSave>
        </div>
        {!canEditFamily(save.gameVersion) && <p className="note">Moving Pokémon in and out is off for {name} until it’s been tested on a real save.</p>}
      </section>

      <h2 className="section-title">Backups<small>Last 10 changes</small></h2>
      {backups.length === 0 ? <p className="note game__none">Every move, sort and replaced save keeps a copy here first.</p> : (
        <ul className="card spots">
          {backups.map(b => (
            <li key={b.id}><span><b>{b.reason}</b><small>{when(b.timestamp)}</small></span><Button kind="plain" onClick={() => setOpen(b)}>Open</Button></li>
          ))}
        </ul>
      )}
      <Button kind="plain" className="btn--wide game__remove" onClick={() => setOpen('remove')}>Remove {name} from the Pokédex</Button>

      {open === 'remove' && (
        <Sheet title={`Remove ${name}?`} onClose={() => setOpen(null)}>
          <p>Its {save.totalPokemon} Pokémon, cards and backups leave this app. The save in your emulator isn’t touched, and Pokémon in HOME stay.</p>
          <div className="stack">
            <Button className="btn--wide" onClick={() => setOpen(null)}>Keep it</Button>
            <Button kind="danger" className="btn--wide" onClick={() => attempt(async () => {
              navigate('/', { replace: true });
              await deleteSave(save.id);
              await refreshStore();
              return `${name} removed`;
            })}>Remove</Button>
          </div>
        </Sheet>
      )}
      {open && open !== 'remove' && (
        <Sheet title={open.reason} onClose={() => setOpen(null)}>
          <p>{name} as it was on {when(open.timestamp)}.</p>
          <p className="note">Going back only changes {name}. Pokémon moved out since then would be in both places.</p>
          <div className="stack">
            <Button kind="solid" className="btn--wide" onClick={() => { setOpen(null); void attempt(async () => { await restoreBackup(open.id); return `${name} restored`; }); }}>Go back to this</Button>
            <Button className="btn--wide" onClick={() => attempt(() => downloadBackup(open.id))}>Save a copy</Button>
            <Button kind="danger" className="btn--wide" onClick={() => { setOpen(null); void attempt(async () => { await deleteBackup(open.id); await reload(); return 'Backup deleted'; }); }}>Delete this backup</Button>
          </div>
        </Sheet>
      )}
    </div>
  );
}

function countBits(n: number): number {
  let count = 0;
  for (; n > 0; n >>>= 1) count += n & 1;
  return count;
}
