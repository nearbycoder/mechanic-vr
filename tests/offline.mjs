import assert from 'node:assert/strict';
import { listen, played } from './listener.mjs';
import { readdirSync, readFileSync } from 'node:fs';
import { chromiumTest } from './chrome.mjs';

// Keep the normal cold install and offline playthrough below. Locally also
// exercise the two independent requests that can fail during an update.
if (!process.env.BASE_URL)
  await chromiumTest(async ({ page: p, url }) => {
    await p.addInitScript(() => {
      const workers = navigator.serviceWorker;
      const register = workers.register.bind(workers);
      window.attempts = 0;
      workers.register = (...args) =>
        ++window.attempts === 1 ? Promise.reject(new TypeError('Temporary outage')) : register(...args);
    });
    let calls = 0,
      sockets = 0;
    await p
      .context()
      .route('**/audio/pit/invoice.mp3', (route) =>
        ++calls === 1 ? route.fulfill({ status: 503, body: 'Unavailable' }) : route.continue(),
      );
    p.context().on('request', (r) => {
      if (r.serviceWorker() && r.url().endsWith('/audio/pit/socket.mp3')) sockets++;
    });
    await p.goto(url + 'play.html?mode=0');
    await p.locator('#hud').waitFor();
    await p.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 30000 });
    assert.equal(await p.evaluate(() => window.attempts), 2);
    assert.equal(calls, 2);
    assert.equal(sockets, 1);
    assert.ok(await p.evaluate(async () => !!(await caches.match('./audio/pit/invoice.mp3'))));
    console.log('Recovered a failed registration and retried only the interrupted recording');

    // Install the built worker under a new revision. If both attempts fail,
    // the old offline game must still be the only version available.
    const previous = await p.evaluate(() => caches.keys());
    const body = readFileSync('dist/game-worker.js', 'utf8').replace(
      /^const revision=.+;/,
      'const revision="incomplete";',
    );
    await p.context().route('**/update.js', (r) => r.fulfill({ contentType: 'text/javascript', body }));
    let failures = 0;
    await p.context().route('**/audio/pit/torque.mp3', (route) => {
      failures++;
      return route.fulfill({ status: 503, body: 'Unavailable' });
    });
    await p.evaluate(async () => {
      const next = await navigator.serviceWorker.register('./update.js');
      window.candidate = next.installing;
    });
    await p.waitForFunction(() => window.candidate?.state === 'redundant');
    assert.equal(failures, 2);
    assert.deepEqual(await p.evaluate(() => caches.keys()), previous);
    assert.ok(await p.evaluate(async () => !!(await caches.match('./audio/pit/torque.mp3'))));
    console.log('An interrupted update left the complete previous workshop intact');
  });

await chromiumTest(
  async ({ page: p, url }) => {
    const ctx = p.context();
    const enter = async () => {
      await p.goto(url + 'play.html');
      await p.locator('#hud').waitFor({ timeout: 60000 });
    };
    await enter();
    await p.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 60000 });
    await p.locator('[data-do="service:SCAN"]').click();
    await p
      .locator('#content .primary')
      .getByText(/Open hood/i)
      .waitFor();
    const entries = await p.evaluate(async () => {
      const names = await caches.keys();
      const cache = await caches.open(names.find((n) => n.startsWith('mechanic-vr:')));
      return (await cache.keys()).map((k) => k.url);
    });
    assert(entries.some((x) => x.endsWith('/mechanic.wasm')));
    assert(entries.some((x) => x.endsWith('/web/headset.js')));
    for (const file of readdirSync('public/audio/pit'))
      assert.ok(
        entries.some((x) => x.endsWith('/audio/pit/' + file)),
        file,
      );
    assert.equal(
      entries.some((x) => x.includes('/media/')),
      false,
    );
    await ctx.setOffline(true);
    try {
      await p.reload();
      await p
        .locator('#content .primary')
        .getByText(/Open hood/i)
        .waitFor({ timeout: 45000 });
      await listen(p);
      await p.locator('[data-do="service:PULL"]').click();
      await p
        .locator('#content .primary')
        .getByText(/Test 12 V/i)
        .waitFor({ timeout: 45000 });
      await played(p, 'pit/bay-one');
      await p.locator('[data-do="service:TEST"]').click();
      await p.locator('[data-do="service:REMOVE"]').click();
      await played(p, 'pit/socket');
      await p.waitForFunction(() => ears.peaks.music > 0.001 && ears.peaks.sfx > 0.01);
      console.log('Reopened a saved order offline with ' + entries.length + ' cached assets');
    } finally {
      await ctx.setOffline(false);
    }
  },
  { viewport: { width: 800, height: 600 } },
);
