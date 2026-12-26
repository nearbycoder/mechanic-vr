import assert from 'node:assert/strict';
import { listen, played } from './listener.mjs';
import { readdirSync } from 'node:fs';
import { chromiumTest } from './chrome.mjs';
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
