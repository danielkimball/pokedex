/** Where saves come from besides picking a file, and a copy of HOME. */

import { useRef, useState, type FormEvent, type ReactNode } from 'react';
import { exportHomeToFile, importHomeFromFile } from '../../db/home-store';
import { useDirectorySync } from '../../hooks/useDirectorySync';
import { useDropboxSync } from '../../hooks/useDropboxSync';
import { useGoogleDrive } from '../../hooks/useGoogleDrive';
import { refreshStore } from '../../state/actions/persist';
import { useAppStore } from '../../state/store';
import { shareOrDownload } from '../../utils/share-file';
import { Button } from '../kit/kit';
import { TitleBar } from '../shell/TitleBar';
import './games.css';

export function ConnectionsScreen() {
  return (
    <div className="sync">
      <TitleBar title="Sync and storage" />
      <HomeFile />
      <Dropbox />
      <Folder />
      <Drive />
    </div>
  );
}

function Panel({ title, status, children }: { title: string; status?: string | false; children: ReactNode }) {
  return <section className="card"><h2>{title}{status && <small>{status}</small>}</h2>{children}</section>;
}

/** A key the person has to paste in once. */
function KeyField({ label, help, onSave }: { label: string; help: string; onSave: (key: string) => void }) {
  const [value, setValue] = useState('');
  const submit = (e: FormEvent) => { e.preventDefault(); if (value.trim()) onSave(value.trim()); };
  return (
    <form onSubmit={submit}>
      <label className="field"><span>{label}</span><input value={value} onChange={e => setValue(e.target.value)} autoCapitalize="off" autoCorrect="off" spellCheck={false} /></label>
      <p className="note">{help}</p>
      <div className="stack"><Button type="submit" className="btn--wide" disabled={!value.trim()}>Save</Button></div>
    </form>
  );
}

function HomeFile() {
  const input = useRef<HTMLInputElement>(null);
  const say = useAppStore(s => s.say);
  const count = useAppStore(s => s.home.length);
  const read = async (file: File) => {
    try {
      const added = await importHomeFromFile(await file.arrayBuffer());
      await refreshStore();
      say(added ? `${added} Pokémon added to HOME` : 'Everything in that file is already here');
    } catch {
      say('That isn’t a HOME file from this app.', true);
    }
  };
  return (
    <Panel title="HOME" status={`${count} stored`}>
      <p className="note">HOME lives on this phone only. Save a copy now and then, or to move to a new phone.</p>
      <div className="stack">
        <Button className="btn--wide" disabled={!count} onClick={async () => {
          const { blob, filename } = await exportHomeToFile();
          await shareOrDownload(blob, filename, 'Pokédex HOME');
        }}>Save a copy</Button>
        <Button className="btn--wide" onClick={() => input.current?.click()}>Add from a copy</Button>
      </div>
      <input ref={input} type="file" hidden onChange={e => { const file = e.target.files?.[0]; e.target.value = ''; if (file) void read(file); }} />
    </Panel>
  );
}

function Dropbox() {
  const d = useDropboxSync();
  return (
    <Panel title="Delta saves in Dropbox" status={d.connected && 'Connected'}>
      <p className="note">Delta uploads after you save in the game, so a new save can take a while to show up. Picking the file yourself is quicker.</p>
      {!d.appKey ? <KeyField label="Dropbox app key" help="From your own app at dropbox.com/developers." onSave={d.setAppKey} />
        : !d.connected ? (
          <div className="stack">
            <Button kind="solid" className="btn--wide" onClick={d.connect}>Sign in to Dropbox</Button>
            <Button kind="plain" className="btn--wide" onClick={d.removeAppKey}>Use another app key</Button>
          </div>
        ) : (
          <>
            {d.games.length > 0 && (
              <ul className="spots">
                {d.games.map(g => (
                  <li key={g.gameHash}>
                    <span><b>{g.gameName ?? (g.gameVersion === null ? 'Reading…' : 'Not a game this app knows')}</b><small>{new Date(g.file.modified).toLocaleString()}</small></span>
                    <Button disabled={d.importing || !g.gameName} onClick={() => d.importGame(g)}>{d.importingHash === g.gameHash ? 'Reading…' : 'Use'}</Button>
                  </li>
                ))}
              </ul>
            )}
            <div className="stack">
              <Button className="btn--wide" disabled={d.scanning} onClick={d.scan}>{d.scanning ? 'Looking…' : 'Look for saves'}</Button>
              <Button kind="plain" className="btn--wide" onClick={d.disconnect}>Sign out of Dropbox</Button>
            </div>
          </>
        )}
      {d.error && <p className="bad" role="alert">{d.error}</p>}
    </Panel>
  );
}

function Folder() {
  const f = useDirectorySync();
  const say = useAppStore(s => s.say);
  if (!f.isSupported) return null;
  const sync = async () => {
    const r = await f.syncNow();
    say(r.errors[0] ?? `${r.imported} of ${r.scanned} saves were new`, r.errors.length > 0);
  };
  return (
    <Panel title="Folder on this computer" status={f.connectedDirectory ?? undefined}>
      <p className="note">Reads every save in a folder whenever the app opens.</p>
      <div className="stack">
        {f.connectedDirectory
          ? <><Button className="btn--wide" disabled={f.syncing} onClick={sync}>Read it now</Button><Button kind="plain" className="btn--wide" onClick={f.disconnectDirectory}>Stop using this folder</Button></>
          : <Button className="btn--wide" onClick={async () => { if (await f.pickDirectory()) await sync(); }}>Choose a folder</Button>}
      </div>
    </Panel>
  );
}

function Drive() {
  const g = useGoogleDrive();
  return (
    <Panel title="HOME in Google Drive" status={g.connected && 'Connected'}>
      <p className="note">Keeps the HOME copy in your own Drive.</p>
      {!g.clientId ? <KeyField label="Google client ID" help="From your own project at console.cloud.google.com." onSave={g.setClientId} />
        : !g.connected ? (
          <div className="stack">
            <Button className="btn--wide" disabled={g.syncing} onClick={g.connect}>Sign in to Google</Button>
            <Button kind="plain" className="btn--wide" onClick={g.removeClientId}>Use another client ID</Button>
          </div>
        ) : (
          <div className="stack">
            <Button className="btn--wide" disabled={g.syncing} onClick={g.pushToDrive}>Save HOME to Drive</Button>
            <Button className="btn--wide" disabled={g.syncing} onClick={g.pullFromDrive}>Add HOME from Drive</Button>
            <Button kind="plain" className="btn--wide" onClick={g.disconnect}>Sign out of Google</Button>
          </div>
        )}
      {g.error && <p className="bad" role="alert">{g.error}</p>}
    </Panel>
  );
}
