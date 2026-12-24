import { chromiumTest } from './chrome.mjs';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { vehicles, paints, tools, modes } from '../web/jobs.js';

mkdirSync('.work/shots', { recursive: true });
const shot = (page, name) => page.screenshot({ path: '.work/shots/site-' + name + '.png' });
const attr = (page, name, n) => page.locator('[data-' + name + '="' + n + '"]');
const sel = (page, name, n) => attr(page, name, n).click();
async function fresh(page) {
  assert.equal(await page.evaluate(() => localStorage.length), 0, 'Showroom touched a save slot');
}
async function desktop({ page: p, url }) {
  p.setDefaultTimeout(30000);
  await p.goto(url);
  await p.evaluate(() => document.fonts.ready);
  await p.waitForFunction(() => document.getElementById('art-spec').textContent.includes('V8'));
  await fresh(p);
  await shot(p, 'hero');
  for (const id of [1, 2, 0]) {
    await sel(p, 'slide', id);
    await p.locator('#art img:nth-child(' + (id + 1) + ').active').waitFor();
    assert.match(
      await p.locator('#art-name').innerText(),
      new RegExp(['Raven', 'Orchard', 'Corsa'][id], 'i'),
    );
  }
  await p.locator('.hero-actions .watch').click();
  const film = p.locator('video');
  await p.waitForFunction(() => document.querySelector('video').currentTime > 0.08);
  assert(Math.abs((await film.evaluate((v) => v.duration)) - 47.5) < 0.1);
  await p.locator('#film [data-film="19.4"]').click();
  await p.waitForFunction(() => document.querySelector('video').currentTime >= 19.4);
  await p.keyboard.press('Escape');
  await p.locator('#film').waitFor({ state: 'hidden' });
  await p.waitForFunction(() => document.querySelector('video').paused);
  await p.locator('a[href="#vehicles"]').first().click();
  const view = p.locator('#turntable');
  await view.waitFor();
  const center = await view.boundingBox();
  await p.waitForTimeout(950);
  await shot(p, 'raven');
  const before = await view.screenshot();
  await view.focus();
  await p.keyboard.press('ArrowRight');
  await p.waitForTimeout(140);
  assert(!before.equals(await view.screenshot()));
  await sel(p, 'look', 'open');
  await sel(p, 'look', 'explode');
  await p.waitForTimeout(880);
  await shot(p, 'exploded');
  await sel(p, 'look', 'reset');
  for (const v of vehicles) {
    await sel(p, 'car', v.id);
    assert.equal(await p.locator('#car-name').textContent(), v.name);
    assert.equal(await attr(p, 'look', 'open').isHidden(), v.bike);
  }
  assert(center.width > 500);
  await sel(p, 'car', 6);
  assert.equal(await p.locator('#paint button').count(), paints.length);
  await p.locator('#paint button').nth(14).click();
  assert.equal(
    await p
      .locator('#finish-name')
      .innerText()
      .then((v) => v.toLowerCase()),
    'pearl · amethyst',
  );
  assert.match(await p.locator('#sandbox').getAttribute('href'), /vehicle=6&paint=14/);
  await p.locator('#paint button').nth(4).click();
  assert.match(await p.locator('#sandbox').getAttribute('href'), /vehicle=6&paint=4/);
  const sandbox = p.locator('#sandbox');
  await p.locator('#reveal').fill('35');
  assert.equal(await p.locator('#compare').evaluate((el) => el.style.getPropertyValue('--at')), '35%');
  await sel(p, 'space', 2);
  await p.locator('#trims button').nth(4).click();
  assert.match(await p.locator('#room').getAttribute('src'), /shop-16.webp/);
  await p.locator('#room').evaluate((img) => img.decode());
  assert.equal(await p.locator('[data-tool]').count(), tools.length - 1);
  await sel(p, 'tool', 1);
  await p.locator('#tool').waitFor();
  await p.keyboard.press('ArrowLeft');
  assert.match(await p.locator('#tool-name').innerText(), /compression/i);
  await p.keyboard.press('ArrowRight');
  assert.match(await p.locator('#tool-name').innerText(), /ratchet/i);
  await p.keyboard.press('Escape');
  for (let i = 0; i < modes.length; i++) {
    await sel(p, 'mode', i);
    assert.equal(await p.locator('#mode-name').textContent(), modes[i][0]);
    assert.equal(await p.locator('#mode-link').getAttribute('href'), 'play.html?mode=' + i);
  }
  await fresh(p);
  await sandbox.click();
  await p.locator('#hud').waitFor({ timeout: 60000 });
  assert.match(await p.locator('#vehicle-title').innerText(), /Flux/i);
  await p.locator('.dock [data-do="page:build"]').click();
  assert.match(await p.locator('#content').innerText(), /saffron/i);
  await shot(p, 'sandbox');
  console.log(
    'Gameplay chapters, vehicle rotation, all models, paint, parts, garage preview, gallery, modes and new sandbox passed',
  );
}
async function mobile({ page: p, url }) {
  await p.goto(url);
  await p.evaluate(() => document.fonts.ready);
  await shot(p, 'phone');
  await attr(p, 'slide', 2).tap();
  await p.locator('#art img:nth-child(3).active').waitFor();
  await p.locator('#menu').tap();
  await p.locator('#navigation a[href="#vehicles"]').tap();
  await p.locator('#turntable').waitFor({ timeout: 60000 });
  await attr(p, 'look', 'open').tap();
  await p.waitForTimeout(870);
  await shot(p, 'hood');
  await fresh(p);
  for (const [width, height] of [
    [320, 605],
    [360, 680],
    [390, 844],
    [610, 800],
    [768, 1024],
    [820, 410],
    [980, 695],
    [1120, 760],
    [1536, 864],
    [2560, 1200],
  ]) {
    await p.setViewportSize({ width, height });
    assert(
      await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
      'horizontal overflow ' + width,
    );
  }
  console.log('Touch navigation, hood and responsive layout checks passed');
}
await chromiumTest(desktop, { viewport: { width: 1440, height: 900 } });
await chromiumTest(mobile, {
  viewport: { width: 390, height: 844 },
  page: { isMobile: true, hasTouch: true, deviceScaleFactor: 1 },
});
