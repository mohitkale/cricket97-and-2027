/// <reference lib="webworker" />

const worker = globalThis as unknown as ServiceWorkerGlobalScope;
const scope = new URL(worker.registration.scope);
const prefix = `cricket-offline:${scope.pathname}:`;
const version = `${prefix}__CRICKET_REVISION__`;
const shell = '__CRICKET_SHELL__'.split('|').map((path) => new URL(path, scope).href);

function localPath(value: string) {
  const url = new URL(value, scope);
  if (url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return;
  return url.pathname.slice(scope.pathname.length);
}

function editionFile(value: string) {
  return /^(?:assets|legacy)\//.test(localPath(value) ?? '');
}

worker.addEventListener('install', (event) => {
  event.waitUntil(caches.open(version).then((cache) => cache.addAll(shell)));
});

worker.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const outdated = (await caches.keys()).filter(
        (key) => key.startsWith(prefix) && key !== version,
      );
      await Promise.all(outdated.map((key) => caches.delete(key)));
      await worker.clients.claim();
    })(),
  );
});

async function cached(request: Request, key: string | Request = request) {
  const cache = await caches.open(version);
  // Scoped build files are static. A preload and a module request can send different Origin headers.
  const stored = await cache.match(key, { ignoreVary: true });
  if (stored) return stored;
  const response = await fetch(request);
  if (response.status === 200) await cache.put(key, response.clone()).catch(() => {});
  return response;
}

worker.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET' || request.headers.has('range')) return;
  const path = localPath(request.url);
  if (path === undefined) return;
  if (request.mode === 'navigate') {
    const route = path.replace(/index\.html$/, '');
    if (route === '' || route === 'play/' || route === 'legacy/') {
      event.respondWith(cached(request, new URL(route, scope).href).catch(() => fetch(request)));
    }
  } else if (editionFile(request.url) || shell.includes(request.url)) {
    event.respondWith(cached(request).catch(() => fetch(request)));
  }
});

worker.addEventListener('message', (event) => {
  const data = event.data as { type?: string; files?: unknown };
  if (data?.type !== 'cache-played-edition' || !Array.isArray(data.files)) return;
  const files = [
    ...new Set(
      data.files.filter((file): file is string => {
        return typeof file === 'string' && editionFile(file);
      }),
    ),
  ];
  event.waitUntil(
    (async () => {
      const cache = await caches.open(version);
      await Promise.all(
        files.map(async (file) => {
          if (!(await cache.match(file, { ignoreVary: true })))
            await cache.add(new Request(file, { cache: 'force-cache' }));
        }),
      );
      event.ports[0]?.postMessage('ready');
    })().catch(() => event.ports[0]?.postMessage('unavailable')),
  );
});

export {};
