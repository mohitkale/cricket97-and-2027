const scope = new URL('__CRICKET_SCOPE__', location.origin);

function firstPlay() {
  const practice = document.querySelector<HTMLElement>('#practice');
  if (practice) return Number(practice.dataset.attempts ?? 0) > 0;
  return /^\d(?:ST|ND) INNINGS/.test(
    document.querySelector('#innings-tag')?.textContent?.trim() ?? '',
  );
}

async function enableOffline() {
  performance.setResourceTimingBufferSize(1000);
  const game = document.querySelector('#practice') || location.pathname.includes('/legacy/');
  // An active innings stays on its existing timeline until the next navigation.
  if (!game)
    navigator.serviceWorker.addEventListener('message', ({ data, source }) => {
      if (
        source === navigator.serviceWorker.controller &&
        data?.type === 'cricket-build' &&
        data.revision !== '__CRICKET_REVISION__'
      )
        location.reload();
    });
  await navigator.serviceWorker.register(new URL('offline-worker.js', scope), {
    updateViaCache: 'none',
  });
  const registration = await navigator.serviceWorker.ready;
  if (!game) {
    const refresh = () => {
      if (!document.hidden && navigator.onLine) void registration.update().catch(() => {});
    };
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('online', refresh);
    window.setInterval(refresh, 60_000);
    return;
  }
  const save = () => {
    if (!firstPlay() || !registration.active) return;
    observer.disconnect();
    const files = performance.getEntriesByType('resource').map(({ name }) => name);
    const channel = new MessageChannel();
    channel.port1.onmessage = ({ data }) => {
      if (data === 'ready') document.documentElement.dataset.offlineReady = 'true';
      channel.port1.close();
    };
    registration.active.postMessage({ type: 'cache-played-edition', files }, [channel.port2]);
  };
  const observer = new MutationObserver(save);
  observer.observe(document.querySelector('#practice') ?? document.body, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ['data-attempts'],
  });
  save();
}

if ('serviceWorker' in navigator) void enableOffline().catch(() => {});

export {};
