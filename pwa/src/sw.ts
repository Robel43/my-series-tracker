// The worker is emitted by the build, with content-hashed assets and atomic
// installation. No personal data is ever passed to it.
export async function registerOfflineWorker(onWaiting: (activate: () => void) => void, onStatus: (s: string) => void) {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) {
    onStatus('Offline worker available in the production build on a secure origin.');
    return;
  }
  try {
    const registration = await navigator.serviceWorker.register(new URL('./sw.js', document.baseURI), { updateViaCache: 'none' });
    const announce = (worker: ServiceWorker | null) => {
      if (!worker || worker.state !== 'installed' || !navigator.serviceWorker.controller) return;
      onWaiting(() => {
        navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true });
        worker.postMessage('SKIP_WAITING');
      });
    };
    announce(registration.waiting);
    registration.addEventListener('updatefound', () => {
      const worker = registration.installing;
      worker?.addEventListener('statechange', () => announce(worker));
    });
    navigator.serviceWorker.ready.then(() => onStatus('Offline app shell cached.')).catch(() => {});
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') registration.update().catch(() => {});
    });
  } catch { onStatus('Offline setup was not confirmed. Keep the app open online and retry.'); }
}
