// Drive the production UI. Read only the instrument marks available to the
// player. No control or telemetry hooks are installed in the game.
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { chromiumTest } from './chrome.mjs';
import { game, verify } from './driver.mjs';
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
async function drive({ page: p, url }) {
  const action = await stage(p, url, 3);
  await action('drive:0').click();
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
if (!process.argv.includes('--touch')) await chromiumTest(drive);
await chromiumTest(touch, {
  viewport: { width: 390, height: 844 },
  page: { isMobile: true, hasTouch: true },
});
