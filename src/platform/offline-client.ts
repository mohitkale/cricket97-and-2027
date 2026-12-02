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
  await navigator.serviceWorker.register(new URL('offline-worker.js', scope));
  const registration = await navigator.serviceWorker.ready;
  const game = document.querySelector('#practice') || location.pathname.includes('/legacy/');
  if (!game) return;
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
