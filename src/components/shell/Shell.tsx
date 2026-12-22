/** The Pokédex itself: red shell, lens, status lights, screen and keys. */

import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { useDexProgress } from '../../state/collection';
import { useAppStore } from '../../state/store';
import { hush, onTalking, speak } from '../../utils/voice';
import { BoxIcon, CardsIcon, DexIcon, HomeIcon, HuntIcon } from '../kit/icons';
import { GamePicker } from './GamePicker';
import { lensLine } from './lens';
import { useScrollMemory } from './scroll';
import './shell.css';

const KEYS = [
  { to: '/', label: 'Home', Icon: HomeIcon, also: /^\/(games|connections|items|changes)/ },
  { to: '/dex', label: 'Dex', Icon: DexIcon },
  { to: '/cards', label: 'Cards', Icon: CardsIcon },
  { to: '/boxes', label: 'Boxes', Icon: BoxIcon },
  { to: '/hunt', label: 'Hunt', Icon: HuntIcon, also: /^\/guide/ },
];

export function Shell() {
  const [screen, setScreen] = useState<HTMLElement | null>(null);
  const [picking, setPicking] = useState(false);
  const [talking, setTalking] = useState(false);
  const [offline, setOffline] = useState(!navigator.onLine);
  const { pathname } = useLocation();
  const scope = useAppStore(s => s.scope);
  const busy = useAppStore(s => s.busy);
  const waiting = useAppStore(s => s.saves.some(save => save.editedAt));
  const ready = useAppStore(s => s.ready);
  const { caught, limit } = useDexProgress(scope);
  const name = scope === 'all' ? 'All games' : scope;
  useScrollMemory(screen);

  useEffect(() => {
    onTalking(setTalking);
    const network = () => setOffline(!navigator.onLine);
    window.addEventListener('online', network);
    window.addEventListener('offline', network);
    return () => {
      onTalking(null);
      window.removeEventListener('online', network);
      window.removeEventListener('offline', network);
    };
  }, []);
  // Leaving a screen stops whatever it was saying.
  useEffect(() => hush, [pathname]);

  const progressLine = () =>
    `${name}. ${caught.size} of ${limit} Pokémon caught. ${caught.size >= limit ? 'The Pokédex is complete!' : `${limit - caught.size} to go.`}`;

  return (
    <div className="device">
      <header className="device__top">
        <button
          type="button"
          className={`lens${talking ? ' lens--talking' : ''}${busy ? ' lens--busy' : ''}`}
          aria-label={talking ? 'Stop talking' : 'Read this out loud'}
          onClick={() => speak(lensLine() ?? progressLine())}
        ><i /></button>
        <div className="leds">
          <i className="led led--red" data-on={offline} role="img" aria-label={offline ? 'Offline' : 'Online'} />
          <i className="led led--yellow" data-on={waiting} role="img" aria-label={waiting ? 'Changes to put back in your emulator' : 'No changes waiting'} />
          <i className="led led--green" data-on={ready && !offline} role="img" aria-label={ready ? 'Ready' : 'Starting'} />
        </div>
        <button type="button" className="lcd" onClick={() => setPicking(true)} aria-label={`${name}, ${caught.size} of ${limit} caught. Change game`}>
          <span>{name}</span>
          <b>{caught.size}<small>/{limit}</small></b>
        </button>
        <svg className="device__step" viewBox="0 0 400 26" preserveAspectRatio="none" aria-hidden>
          <path d="M0 0H400V8H232L206 24H0Z" className="device__step-face" />
          <path d="M0 24H206L232 8H400" className="device__step-edge" />
        </svg>
      </header>

      <div className="bezel">
        <main className="screen" ref={setScreen}>
          {ready ? <Outlet context={screen} /> : <div className="screen__boot" />}
        </main>
      </div>

      <nav className="keys" aria-label="Sections">
        {KEYS.map(({ to, label, Icon, also }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            state={{ tab: true }}
            className={({ isActive }) => `key${isActive || also?.test(pathname) ? ' key--on' : ''}${to === '/cards' ? ' key--main' : ''}`}
            onClick={e => {
              if (pathname !== to) return;
              e.preventDefault();
              screen?.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          >
            <span><Icon size={to === '/cards' ? 28 : 23} /></span>
            {label}
          </NavLink>
        ))}
      </nav>

      <Toast />
      <Lid />
      {picking && <GamePicker onClose={() => setPicking(false)} />}
    </div>
  );
}

function Toast() {
  const toast = useAppStore(s => s.toast);
  const clear = useAppStore(s => s.clearToast);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(clear, toast.bad ? 6000 : 3200);
    return () => clearTimeout(timer);
  }, [toast, clear]);
  if (!toast) return null;
  return <button key={toast.at} type="button" className={`toast${toast.bad ? ' toast--bad' : ''}`} onClick={clear} role="status">{toast.text}</button>;
}

/** The lid swings open once per visit. */
const OPENED = 'pokedex-opened';
function Lid() {
  const [shut, setShut] = useState(() => !sessionStorage.getItem(OPENED));
  if (!shut) return null;
  return (
    <div className="lid" aria-hidden onAnimationEnd={e => {
      if (e.target !== e.currentTarget) return;
      sessionStorage.setItem(OPENED, '1');
      setShut(false);
    }}>
      <div className="lid__face"><i /></div>
    </div>
  );
}
