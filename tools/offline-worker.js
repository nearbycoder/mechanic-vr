// The build injects a revision and a finite list of game assets here. Never
// store navigation responses, repairs, player files, or streaming video.
const prefix = 'mechanic-vr:' + self.registration.scope + ':';
const current = prefix + revision;
const local = new Set(shell.map((file) => new URL(file, self.registration.scope).href));
self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(current);
      const requests = shell.map(
        (path) =>
          new Request(new URL(path, self.registration.scope), { cache: 'no-cache', credentials: 'omit' }),
      );
      await cache.addAll(requests);
    })(),
  );
});
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys.filter((key) => key.startsWith(prefix) && key !== current).map((key) => caches.delete(key)),
      );
      await self.clients.claim();
    })(),
  );
});
self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET' || request.headers.has('range')) return;
  const key = new URL(request.url);
  key.search = '';
  key.hash = '';
  if (!local.has(key.href)) return;
  event.respondWith(
    caches
      .open(current)
      .then((cache) => cache.match(key.href))
      .then((hit) => hit || fetch(request)),
  );
});
