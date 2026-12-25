import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { chromiumTest } from './chrome.mjs';

mkdirSync('.work/shots', { recursive: true });
const quick = process.argv.includes('--quick');
const shot = (p, name) => p.screenshot({ path: '.work/shots/' + name + '.png' });
const loaded = async (p) => {
  await p.locator('#loading').waitFor({ state: 'hidden', timeout: 45000 });
  await p.locator('#hud').waitFor();
};
const click = (p, cmd) =>
  p
    .locator('[data-do="' + cmd + '"]:visible')
    .first()
    .click();
const top = (p, name) => p.locator('#content .primary').getByText(name).waitFor();
const act = async (p, cmd) => {
  await click(p, cmd);
  await p.locator('#hold').waitFor({ state: 'hidden' });
};
async function desktop({ page: p, url }) {
  p.setDefaultTimeout(25000);
  await p.goto(url + 'play.html');
  await loaded(p);
  await top(p, /scan/i);
  await shot(p, 'full-order');
  const body = p.locator('#content');
  assert.match(await body.innerText(), /starter clicks/);
  await act(p, 'service:SCAN');
  await top(p, /Open Hood/i);
  await act(p, 'service:PULL');
  await top(p, /Test 12 V/i);
  assert.match(await body.innerText(), /dim lamps.*12\.37–13\.02 V/i);
  await act(p, 'service:TEST');
  await top(p, /bolt 1/i);
  assert.match(await body.innerText(), /10\.38 V.*12\.37–13\.02 V/);
  await p.waitForTimeout(300);
  await shot(p, 'full-meter');
  const fast = p.locator('.fastener.ready');
  if (!quick) {
    await click(p, 'page:tools');
    await click(p, 'page:gear');
    await click(p, 'socket:19');
    await click(p, 'page:part');
    await fast.click();
    await p
      .locator('#toast')
      .filter({ hasText: /19 mm.*10 mm/ })
      .waitFor();
    assert.equal(await p.locator('#hold').isVisible(), false);
    assert.equal(await fast.innerText(), '1');
    await click(p, 'page:tools');
    await click(p, 'page:gear');
    await click(p, 'match');
    await click(p, 'page:service');
  }
  await fast.click();
  await top(p, /bolt 2/i);
  await p.reload();
  await loaded(p);
  await top(p, /bolt 2/i);
  await click(p, 'page:options');
  await click(p, 'toggle:10');
  await click(p, 'page:service');
  const turn = async (direction) => {
    await fast.waitFor();
    await fast.hover();
    const rect = await fast.boundingBox();
    const x = rect.x + rect.width / 2,
      y = rect.y + rect.height / 2;
    const drag = (n) => p.mouse.move(x + direction * n, y, { steps: 5 });
    await p.mouse.down();
    await drag(direction === -1 ? 38 : 41);
    await p.locator('#hold-label').filter({ hasText: /Nm/ }).waitFor();
    await shot(p, direction === -1 ? 'full-ratchet' : 'full-torque');
    await drag(3);
    await drag(43);
    await p.mouse.up();
    await p.locator('#hold').waitFor({ state: 'hidden' });
  };
  await turn(-1);
  await top(p, /Remove 12/i);
  await act(p, 'service:PULL');
  await top(p, /Buy/);
  await p.waitForTimeout(560);
  await shot(p, 'full-bench');
  await act(p, 'service:REPLACE');
  await top(p, /Install/);
  assert.match(await p.locator('#career').innerText(), /755/);
  await act(p, 'service:SEAT');
  await top(p, /Torque bolt 1/i);
  await turn(1);
  await top(p, /Torque bolt 2/i);
  await act(p, 'service:TIGHTEN');
  await top(p, /Close Hood/i);
  await act(p, 'service:SEAT');
  await top(p, /dynamometer/i);
  await click(p, 'dyno');
  const plot = p.getByRole('slider', { name: 'Dynamometer throttle' });
  const rect = await plot.boundingBox();
  await p.mouse.move(rect.x + rect.width * 0.19, rect.y + rect.height * 0.56);
  await p.mouse.down();
  await p.mouse.move(rect.x + rect.width * 0.73, rect.y + rect.height * 0.41, { steps: 8 });
  await p.mouse.up();
  await p.waitForFunction(
    () => Number(document.querySelector('#dyno-graph').getAttribute('aria-valuenow')) > 69,
  );
  await plot.press('ArrowRight');
  await shot(p, 'dyno-sweep');
  await p.getByRole('heading', { name: 'Run verified' }).waitFor({ timeout: 45000 });
  assert.match(await body.innerText(), /Peak torque/);
  await shot(p, 'full-dyno');
  await click(p, 'park');
  await top(p, /Complete job/i);
  await click(p, 'finish:1');
  await p.getByRole('heading', { name: 'Raven 440', exact: false }).last().waitFor();
  assert.match(await body.innerText(), /Payment/);
  await shot(p, 'full-invoice');
  await click(p, 'page:board');
  assert.equal(await p.locator('#content button[data-do^="mode:"]').count(), 8);
  await click(p, 'mode:1');
  await click(p, 'offer:6');
  await click(p, 'accept');
  await click(p, 'page:build');
  await click(p, 'mod:WHEEL_STYLE:1');
  await click(p, 'paint:4');
  await click(p, 'repaint');
  await top(p, /Spray Saffron/i);
  await act(p, 'service:SPRAY');
  await click(p, 'page:build');
  await click(p, 'mod:STRIPE:1');
  await click(p, 'page:service');
  await p.waitForTimeout(650);
  await shot(p, 'custom-ev');
  await click(p, 'view:4');
  await p.waitForTimeout(690);
  await shot(p, 'ev-exploded');
  await click(p, 'page:tools');
  await click(p, 'tool:1');
  await click(p, 'page:tools');
  await click(p, 'view:10');
  await p.waitForTimeout(800);
  await shot(p, 'tool-ratchet');
  await click(p, 'page:service');
  await click(p, 'dyno');
  await click(p, 'throttle:75');
  await p.getByRole('heading', { name: 'Run verified' }).waitFor({ timeout: 45000 });
  await click(p, 'park');
  await click(p, 'page:course');
  await click(p, 'roadView:1');
  await click(p, 'drive:1');
  await p.keyboard.down('w');
  await p.waitForFunction(
    () => parseInt(document.getElementById('pace')?.textContent) > 10,
    {},
    { timeout: 30000 },
  );
  await shot(p, 'driver-ev');
  await click(p, 'roadView:0');
  await p.waitForTimeout(620);
  await shot(p, 'road-ev');
  await p.keyboard.up('w');
  await p.keyboard.down('s');
  await p.keyboard.up('s');
  await click(p, 'park');
  await click(p, 'page:options');
  const download = p.waitForEvent('download');
  await click(p, 'export');
  assert.match((await download).suggestedFilename(), /json$/);
  console.log('Career invoice, reload, sandbox EV, paint, tools, dyno, drive and export passed');
}
async function mobile({ page: p, url }) {
  await p.goto(url + 'play.html');
  await loaded(p);
  await top(p, /scan/i);
  assert.equal(await p.evaluate(() => document.body.scrollWidth <= innerWidth), true);
  await shot(p, 'touch-order');
  for (const id of ['SCAN', 'PULL', 'TEST']) {
    await p.locator('[data-do="service:' + id + '"]').tap();
    await p.locator('#hold').waitFor({ state: 'hidden' });
  }
  await p.locator('.fastener.ready').tap();
  await top(p, /bolt 2/i);
  await p.locator('#hide').tap();
  await p.locator('#reveal').waitFor();
  await p.locator('#reveal').tap();
  await p.locator('#tablet').waitFor();
  await p.locator('.dock [data-do="page:catalog"]').tap();
  await p.locator('[data-do="system:1"]').tap();
  await p.locator('[data-do="part:71"]').tap();
  await p.locator('#content h2').getByText('Engine block').waitFor();
  await shot(p, 'touch-parts');
  // The hood is still open. Let another station borrow the workbench and
  // verify that cancelling the transfer preserves the battery fastener.
  await p.locator('.dock [data-do="page:catalog"]').tap();
  await p.locator('[data-do="system:9"]').tap();
  await p.locator('[data-do="part:14"]').tap();
  await p.locator('[data-do="transfer"]').tap();
  await p.locator('.rig-meter').getByText('Open drain').waitFor();
  await p.waitForTimeout(840);
  assert.ok((await p.locator('#tablet').boundingBox()).y > 300, 'Fluid machine remains visible');
  await shot(p, 'touch-fluid');
  await p.locator('[data-do="flow:0:100"]').tap();
  await p.locator('.rig-meter').getByText('Draining').waitFor();
  await p.locator('[data-do="flow:0:0"]').tap();
  await p.locator('.rig-meter').getByText('Open drain').waitFor();
  await p.locator('.dock [data-do="page:service"]').tap();
  await top(p, /bolt 2/i);
  await p.setViewportSize({ width: 844, height: 390 });
  await p.locator('.dock [data-do="page:service"]').tap();
  await p.waitForTimeout(730);
  await shot(p, 'touch-landscape');
  assert.equal(await p.locator('#content').evaluate((el) => el.scrollWidth <= el.clientWidth + 1), true);
  console.log('Touch targets, parts, tablet recall and rotation passed');
}
await chromiumTest(desktop, {
  viewport: quick ? { width: 1000, height: 600 } : { width: 1440, height: 900 },
});
if (!quick)
  await chromiumTest(mobile, {
    viewport: { width: 390, height: 844 },
    page: { isMobile: true, hasTouch: true, deviceScaleFactor: 1 },
  });
