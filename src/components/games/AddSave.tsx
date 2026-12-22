/** Pick save files from the phone and read them in. */

import { useRef, useState, type ReactNode } from 'react';
import { gameLabel } from '../../core/constants/games';
import { importSaveFile, UnsavedEditsError } from '../../state/actions/import-save';
import { useAppStore } from '../../state/store';
import { Button, Sheet } from '../kit/kit';

export function AddSave({ children, className, kind = 'solid', onAdded }: {
  children: ReactNode;
  className?: string;
  kind?: 'solid' | 'soft';
  onAdded?: (saveId: string) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [conflict, setConflict] = useState<{ file: File; game: string } | null>(null);
  const say = useAppStore(s => s.say);

  const read = async (files: File[], discardEdits = false) => {
    const done: string[] = [];
    const failed: string[] = [];
    let last: { saveId: string } | null = null;
    let news = 0;
    for (const file of files) {
      try {
        const result = await importSaveFile(file, { discardEdits });
        last = result;
        news += result.diff?.newCatches.length ?? 0;
        const save = useAppStore.getState().saves.find(s => s.id === result.saveId);
        if (save) done.push(gameLabel(save));
      } catch (error) {
        if (error instanceof UnsavedEditsError) setConflict({ file, game: error.game });
        else failed.push(file.name);
      }
    }
    if (failed.length) say(`Couldn’t read ${failed.join(', ')}. Pick the .sav or .dsv file itself, not a save state.`, true);
    else if (done.length) say(`${done.join(', ')} up to date${news ? ` · ${news} new` : ''}`);
    if (last) onAdded?.(last.saveId);
  };

  return (
    <>
      {/* No `accept`: iOS greys out .sav and .dsv files if there is one. */}
      <input
        ref={input}
        type="file"
        multiple
        hidden
        onChange={e => {
          const files = [...(e.target.files ?? [])];
          e.target.value = '';
          if (files.length) void read(files);
        }}
      />
      <Button kind={kind} className={className} onClick={() => input.current?.click()}>{children}</Button>
      {conflict && (
        <Sheet title={`Replace ${conflict.game}?`} onClose={() => setConflict(null)}>
          <p>You moved or sorted Pokémon in {conflict.game} here, but that save hasn’t gone back into your emulator yet. Reading this file would undo those changes in {conflict.game}.</p>
          <p className="note">Pokémon you moved to HOME or another game would then exist in both places. A backup of the edited save is kept.</p>
          <div className="stack">
            <Button kind="solid" className="btn--wide" onClick={() => setConflict(null)}>Keep my changes</Button>
            <Button kind="danger" className="btn--wide" onClick={() => { const { file } = conflict; setConflict(null); void read([file], true); }}>Replace with the file</Button>
          </div>
        </Sheet>
      )}
    </>
  );
}
