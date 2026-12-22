/** After an update arrives, reload the next time the app is out of sight, never mid-tap. */
export function refreshWhenHidden(): void {
  const worker = navigator.serviceWorker;
  if (!worker?.controller) return; // First visit: nothing older is open.
  let updated = false;
  worker.addEventListener('controllerchange', () => { updated = true; });
  document.addEventListener('visibilitychange', () => {
    if (updated && document.visibilityState === 'hidden') location.reload();
  });
}
