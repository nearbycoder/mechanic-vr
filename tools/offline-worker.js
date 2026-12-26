// The build injects a revision and a finite list of game assets here. Never
// store navigation responses, repairs, player files, or streaming video.
const prefix = 'mechanic-vr:' + self.registration.scope + ':';
const current = prefix + revision;
const local = new Set(shell.map((file) => new URL(file, self.registration.scope).href));
async function store(cache, path) {
  const request = new Request(new URL(path, self.registration.scope), {
    cache: 'no-cache',
    credentials: 'omit',
  });
  try {
    await cache.add(request);
  } catch {
    // A brief outage on one take shouldn't download the whole workshop twice.
    await new Promise((resolve) => setTimeout(resolve, 1000));
    await cache.add(request);
  }
}
async function install() {
  const cache = await caches.open(current);
  try {
    // Leave room for the live game to load while the offline copy is built.
    const batch = 16;
    for (let i = 0; i < shell.length; i += batch)
      await Promise.all(shell.slice(i, i + batch).map((path) => store(cache, path)));
  } catch (error) {
    // Activation is all or nothing. Keep the previous worker and its cache.
    await caches.delete(current);
    throw error;
  }
}
self.addEventListener('install', (event) => event.waitUntil(install()));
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
