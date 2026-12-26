// Drive the production UI. Read only the instrument marks available to the
// player. No control or telemetry hooks are installed in the game.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync } from 'node:fs';
import { chromiumTest } from './chrome.mjs';
import { game, verify, work } from './driver.mjs';
import { key } from '../web/simulation.js';
import { durable } from '../content/schema.mjs';
mkdirSync('.work/shots', { recursive: true });

async function stage(p, url, id) {
  const sim = await game();
  sim.require('ACCEPT', 1, id);
  verify(sim);
  await p.goto(url);
  await p.evaluate(
    ({ key, save }) => {
      localStorage.setItem(key + '.last', 'sandbox');
      localStorage.setItem(key + '.sandbox', JSON.stringify(save));
    },
    { key, save: sim.save() },
  );
  await p.goto(url + 'play.html');
  await p.locator('#hud').waitFor({ timeout: 45000 });
  const action = (cmd) => p.locator('[data-do="' + cmd + '"]:visible').first();
  await action('page:course').click();
  await action('roadView:1').click();
  return action;
}
async function slalom(p) {
  await p
    .locator('#lane span')
    .getByText(/0\.00 S/)
    .waitFor();
  const held = new Set();
  const keyState = async (k, on) => {
    if (held.has(k) === on) return;
    if (on) {
      await p.keyboard.down(k);
      held.add(k);
    } else {
      await p.keyboard.up(k);
      held.delete(k);
    }
  };
  let previous = 0,
    previousTime = 0,
    velocity = 0;
  const deadline = Date.now() + 100000;
  while (Date.now() < deadline) {
    const state = await p.evaluate(() => {
      const at = (sel) => (parseFloat(document.querySelector('#lane ' + sel).style.left) - 50) / 8;
      return [
        at('i'),
        at('b'),
        parseInt(document.querySelector('#pace').textContent),
        parseFloat(document.querySelector('#lane span').textContent.split('·')[1]),
        document.querySelector('#hud').classList.contains('finished'),
      ];
    });
    const [target, position, speed, clock, done] = state;
    if (done) break;
    if (clock > previousTime) {
      velocity = Math.max(-9, Math.min(9, (position - previous) / (clock - previousTime)));
      previous = position;
      previousTime = clock;
    }
    const delta = target - position - velocity * 0.161;
    await keyState('w', speed < 78);
    await keyState('a', delta < -0.24);
    await keyState('d', delta > 0.24);
    await p.waitForTimeout(38);
  }
  for (const k of held) await keyState(k, false);
  assert.equal(await p.locator('#hud.finished').count(), 1);
}
async function drive({ page: p, url }) {
  const action = await stage(p, url, 3);
  await action('drive:0').click();
  await slalom(p);
  await p.screenshot({ path: '.work/shots/drive-result.png' });
  const text = await p.locator('#content').innerText();
  assert.equal(await p.locator('.pedals').isVisible(), false);
  assert.match(text, /personal best/i);
  assert.match(text, /6 \/ 6/);
  await action('park').click();
  await p.reload();
  await p.locator('#hud').waitFor();
  const words = await p.evaluate((k) => JSON.parse(localStorage.getItem(k + '.sandbox')).words, key);
  const field = (k) => words[Object.keys(durable).indexOf(k)];
  assert.equal(field('cleanRuns'), 1);
  assert.equal(field('dryCar'), 3);
  assert(field('dryTime') > 5000);
  console.log('Keyboard clean run and saved result passed', field('dryTime') + ' ms');
}
// Finish a customer job from the last transmission bolts. The initial save
// was made on v3 with a loose pump and a paid camshaft on the shelf.
async function cassini({ page: p, url }) {
  const sim = await game();
  assert(sim.restore(JSON.parse(readFileSync(new URL('fixtures/v3-v12.json', import.meta.url)))));
  work(sim, true, (s) => s.nextStep === 'TIGHTEN' && s.missing === 2);
  await p.goto(url);
  await p.evaluate(([k, d]) => localStorage.setItem(k, d), [key, JSON.stringify(sim.save())]);
  await p.goto(url + 'play.html?mode=0');
  await p.locator('#hud').waitFor({ timeout: 45000 });
  const click = (cmd) =>
    p
      .locator('[data-do="' + cmd + '"]:visible')
      .first()
      .click();
  const body = p.locator('#content');
  assert.match(await body.innerText(), /125 \/ 127/);
  for (const n of [1, 3, 2, 4]) {
    await body
      .locator('.primary')
      .filter({ hasText: 'Torque bolt ' + n })
      .waitFor();
    await click('service:TIGHTEN');
    await p.locator('#hold').waitFor({ state: 'hidden' });
    if (n === 1) {
      await p.reload();
      await p.locator('#hud').waitFor();
    }
  }
  await click('service:SEAT');
  await click('dyno');
  await click('throttle:75');
  await p.getByRole('heading', { name: 'Run verified' }).waitFor({ timeout: 45000 });
  await click('park');
  await click('page:course');
  await click('drive:0');
  await slalom(p);
  await click('park');
  await click('finish:1');
  const invoice = await body.innerText();
  assert.match(invoice, /first-test bonus\s+\$304/);
  assert.match(invoice, /Costs\s+\$784/);
  assert.match(invoice, /Net change\s+\$1,959/);
  await p.goto(url + 'play.html');
  await p.locator('#hud').waitFor();
  assert.equal(await body.innerText(), invoice);
  for (const cmd of ['page:board', 'mode:0', 'offer:0', 'accept']) await click(cmd);
  await body.locator('.primary').filter({ hasText: /scan/i }).waitFor();
  const words = await p.evaluate((k) => JSON.parse(localStorage.getItem(k)).words, key);
  assert.deepEqual(
    ['active', 'jobs', 'cash', 'road', 'costs', 'bonus'].map((k) => words[Object.keys(durable).indexOf(k)]),
    [1, 26, 15806, 0, 0, 0],
  );
  console.log('Saved V12, cross pattern, dyno, 360 m slalom, reloaded invoice and next customer passed');
}
async function touch({ page: p, url }) {
  const action = await stage(p, url, 5);
  await action('drive:1').tap();
  const session = await p.context().newCDPSession(p);
  const center = async (name, id) => {
    const { x, y, width, height } = await p.locator('[data-pedal="' + name + '"]').boundingBox();
    return { x: x + width / 2, y: y + height / 2, id };
  };
  const gas = await center('gas', 1),
    left = await center('left', 2);
  const dispatch = (type, touchPoints) => session.send('Input.dispatchTouchEvent', { type, touchPoints });
  await dispatch('touchStart', [gas]);
  await dispatch('touchStart', [gas, left]);
  await p.waitForFunction(() => parseFloat(document.querySelector('#lane b').style.left) < 43);
  await dispatch('touchEnd', []);
  await p.screenshot({ path: '.work/shots/drive-phone.png' });
  assert.equal(await p.locator('.pressed').count(), 0);
  await p.setViewportSize({ width: 844, height: 390 });
  await p.waitForTimeout(600);
  await p.screenshot({ path: '.work/shots/drive-phone-wide.png' });
  const brake = await center('brake', 3);
  await dispatch('touchStart', [brake]);
  await p.waitForFunction(() => parseInt(document.querySelector('#pace').textContent) === 0);
  await dispatch('touchEnd', []);
  await p.locator('#stop-drive').tap();
  await p.waitForFunction(() => !document.querySelector('#hud').classList.contains('road'));
  console.log('Multitouch steering, acceleration, braking, rotation and return to work order passed');
}
if (!process.argv.includes('--touch')) {
  await chromiumTest(drive);
  await chromiumTest(cassini);
}
await chromiumTest(touch, {
  viewport: { width: 390, height: 844 },
  page: { isMobile: true, hasTouch: true },
});
