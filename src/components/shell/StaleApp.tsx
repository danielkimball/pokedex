import { Button } from '../kit/kit';

/** A screen failed to load: usually offline, or a newer version was put online while this one was open. */
export function StaleApp() {
  return (
    <div className="empty" style={{ height: '100%', background: 'var(--screen)' }}>
      <h3>This screen didn’t load</h3>
      <p>Check your connection, then try again. Your Pokémon are safe.</p>
      <Button kind="solid" onClick={() => window.location.replace('/')}>Try again</Button>
    </div>
  );
}
