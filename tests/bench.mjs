// Start with a real in-progress order from the public ABI. All work after
// loading that save goes through the shipped page and native pointer events.
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { chromiumTest } from './chrome.mjs';
import { game, advance } from './driver.mjs';
import { Camera } from '../web/graphics.js';
import { parts, prerequisites, partId, pinIndex, toolId, sockets } from '../web/jobs.js';
import { key } from '../web/simulation.js';

mkdirSync('.work/shots', { recursive: true });
async function prepare(selected, remove = true) {
  const sim = await game();
  const { s } = sim;
  sim.require('ACCEPT', 1, 0);
  sim.require('OPTIONS', 5);
  if (selected !== undefined) {
    sim.require('TOOL', toolId.lift);
    sim.require('LIFT', 2);
    sim.require('CUSTOM_FAULT', selected);
    sim.require('SELECT', selected);
    sim.require('TOOL', parts[selected].test);
    sim.require('TEST');
    function strip(p) {
      if (s.parts[p].state === 1) return;
      for (const other of prerequisites(parts[p], s.car)) strip(other);
      sim.require('SELECT', p);
      if (p === selected && !remove) {
        sim.require('ASSIST', 1);
        return;
      }
      for (let i = 0; i < s.station; i++) {
        sim.require('ASSIST', 1);
        sim.require('REMOVE', i);
      }
      sim.require('ASSIST', 1);
      sim.require('PULL');
    }
    strip(selected);
  }
  return { save: sim.save(), sector: s.sector, weight: s.weight, pins: [0, 1, 2].map((i) => pinIndex(s, i)) };
}

async function bench({ page: p, url }) {
  const click = (cmd) =>
    p
      .locator('[data-do="' + cmd + '"]:visible')
      .first()
      .click();
  const snap = (name) => p.screenshot({ path: '.work/shots/bench-' + name + '.png' });
  async function load(part, remove = true) {
    const order = await prepare(part, remove);
    await p.goto(url);
    await p.evaluate(
      ({ key, save }) => {
        localStorage.setItem(key + '.last', 'sandbox');
        localStorage.setItem(key + '.sandbox', JSON.stringify(save));
      },
      { key, save: order.save },
    );
    await p.goto(url + 'play.html');
    await p.locator('#hud').waitFor({ timeout: 45000 });
    return order;
  }
  async function project(points, view, selected = 0) {
    // Map the fixture dimensions through the same public lens settings for
    // the available viewport. The game's hit test is independent of this.
    return p.evaluate(
      async ({ points, view, selected }) => {
        const { Director } = await import('./web/view.js');
        const { vehicles, parts } = await import('./web/jobs.js');
        const { IN_WORDS } = await import('./vendor/blood-xr/host/abi.js');
        const meter = new Float32Array(128);
        meter.set([3.42, 1.294, 1.285], 42);
        const dir = new Director({
          s: {
            view,
            selected,
            part: parts[selected],
            car: vehicles[0],
            settings: 5,
            lift: 2,
            focus: Number(view === 5),
            tool: 1,
          },
          cameraTask: 'view',
          tabOpen: true,
          aimDelay: 0,
          pose: [0, 0, 0, 0, 1, 0, 0],
          sim: { meter },
        });
        dir.update(0);
        dir.cam.write(new Float32Array(IN_WORDS), innerWidth / innerHeight, 0, 0);
        return points.map((pt) => {
          const world = view === 5 ? pt.map((n, i) => meter[42 + i] + n) : pt;
          const [x, y] = dir.cam.project(world);
          return [x * innerWidth, y * innerHeight];
        });
      },
      { points, view, selected },
    );
  }
  await load(partId.battery, false);
  await click('part:' + partId.battery);
  await click('meter:' + partId.battery);
  await p.locator('.rig-meter').getByText('Connect leads').waitFor();
  await snap('dmm');
  const positions = await project(
    [
      [0.045, 1.097, 0.253],
      [0.418, 1.097, 0.253],
      [-0.063, 1.512, 0.116],
      [-0.063, 1.282, 0.116],
      [0.133, 1.512, 0.116],
      [0.133, 1.282, 0.116],
      [-0.451 + 0.144 * Math.sin(1.401), 1.332 + 0.144 * Math.cos(1.401), 0.223],
    ],
    16,
  );
  const trace = async (i, j, picture) => {
    const [x, y] = positions[i],
      [u, v] = positions[j];
    await p.mouse.move(x, y);
    await p.mouse.down();
    await p.mouse.move((x + u) / 2, (y + v) / 2, { steps: 6 });
    if (picture) await snap('probe');
    await p.mouse.move(u, v, { steps: 6 });
    await p.mouse.up();
  };
  await trace(0, 3);
  await trace(1, 2, true);
  await p.locator('[data-do="record"]').waitFor();
  await snap('ocv');
  await click('record');
  await p.locator('.rig-meter').getByText('Fault confirmed').waitFor();
  await trace(3, 5);
  await trace(2, 4);
  await p.mouse.click(...positions[6]);
  await p.locator('.rig-meter').getByText('Beep', { exact: true }).waitFor();
  await p.locator('[data-do="record"]').waitFor();
  await snap('fuse');
  assert.match(await p.locator('#content').innerText(), /0\.000–0\.030 Ω/);
  await click('record');
  await p.locator('.rig-meter').getByText('Within limits', { exact: true }).waitFor();
  await click('part:' + partId.fuse);
  await p.locator('#content h2').getByText('Main fuse').waitFor();
  console.log('Dragged two probes, verified a low battery, selected continuity and inspected the sound fuse');
  await load(partId.coolant, false);
  await click('transfer');
  const meter = p.locator('.rig-meter');
  await meter.getByText('Open drain').waitFor();
  const [knob, open, jug, up, button, wrong, right] = await project(
    [
      [-0.361, 1.39, 0.231],
      [-0.37, 1.163, 0.231],
      [0.49, 1.265, 0.231],
      [0.41, 1.566, 0.231],
      [0.155, 1.297, 0.231],
      [0.1735, 1.058, 0.319],
      [0.3045, 1.058, 0.319],
    ],
    15,
    partId.coolant,
  );
  await p.mouse.move(...knob);
  await p.mouse.down();
  await p.mouse.move(...open, { steps: 5 });
  await meter.getByText('Draining').waitFor();
  await snap('drain');
  await meter.getByText('Circuit empty').waitFor();
  await p.mouse.up();
  await click('seal');
  await p.reload();
  await p.locator('#hud').waitFor();
  await click('transfer');
  await meter.getByText('Below target').waitFor();
  // The tablet renders synchronously on opening. Let the world draw the
  // new lens before projecting a click onto the slanted cartridge rail.
  await p.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );
  await p.mouse.click(...wrong);
  await meter.getByText('Check grade').waitFor();
  await p.mouse.click(...right);
  await meter.getByText('Below target').waitFor();
  await p.mouse.move(...jug);
  await p.mouse.down();
  await p.mouse.move(...up, { steps: 7 });
  await meter.getByText('Pouring').waitFor();
  await p.waitForTimeout(970);
  await snap('pour');
  await p.waitForFunction(() => parseFloat(document.querySelector('.rig-meter b').textContent) > 90);
  await p.mouse.up();
  const settled = () =>
    p.waitForFunction(() =>
      /Bleed air|Below target|Overfilled/.test(document.querySelector('.rig-meter span')?.textContent),
    );
  await settled();
  for (let k = 0; k < 6; k++) {
    const status = await meter.locator('span').first().textContent();
    if (status.startsWith('Bleed')) break;
    await click(status === 'Overfilled' ? 'flow:2:5' : 'flow:3:5');
    await p.waitForTimeout(1100);
    await settled();
  }
  await meter.getByText('Bleed air · 0/2').waitFor();
  await p.mouse.click(...button);
  // The meter goes back to Bleed air when the plunger has actually returned.
  await meter.getByText('Bleed air · 1/2').waitFor();
  await p.mouse.click(...button);
  await meter.getByText('Ready to seal').waitFor();
  await snap('purge');
  await click('seal');
  await p.locator('[data-do="service:SEAT"]').waitFor();
  console.log(
    'Drained coolant, reloaded empty, matched cartridge, poured and bled through direct world controls',
  );
  await load();
  await click('rig:0');
  await p.locator('.rig-meter').waitFor();
  await click('section:1');
  await p.locator('[data-do="section:0"]').waitFor();
  const wheel = await project(
    Array.from({ length: 13 }, (_, i) => [
      0.377 + 0.138 * Math.sin((i * Math.PI) / 12),
      1.248 + 0.138 * Math.cos((i * Math.PI) / 12),
      0.306,
    ]),
    14,
  );
  await p.mouse.move(...wheel[0]);
  await p.mouse.down();
  for (const point of wheel.slice(1)) await p.mouse.move(...point);
  await p.mouse.up();
  await p.waitForFunction(
    () => Math.abs(parseInt(document.querySelector('.rig-meter b').textContent) - 180) < 4,
  );
  await snap('engine');
  const [fourth] = await project([[-0.151 + 0.756 * (3.5 / 8 - 0.5), 1.071, 0.322]], 14);
  await p.mouse.click(...fourth);
  await p.locator('#content .counter b').getByText('4 / 8').waitFor();
  await click('index');
  await p.locator('.rig-meter').getByText('Compression TDC').waitFor();
  await click('sample');
  await p.locator('.rig-meter').getByText('Within limit', { exact: true }).waitFor();
  await snap('leak');
  await click('section:0');
  await click('rig:1');
  await p
    .locator('#content h2')
    .getByText(/Gearbox cutaway/i)
    .waitFor();
  await click('spin:2');
  await click('channel:1');
  await click('sample');
  await p.locator('.rig-meter').getByText('Within limit', { exact: true }).waitFor();
  await snap('gears');
  await click('part:' + partId.gear2);
  await p
    .locator('#content h2')
    .getByText(/Gear pair 2/i)
    .waitFor();
  await p.reload();
  await p.locator('#hud').waitFor({ timeout: 45000 });
  const snapshot = await p.evaluate((key) => JSON.parse(localStorage.getItem(key + '.sandbox')), key);
  const tested = await game();
  assert.ok(tested.restore(snapshot));
  assert.notEqual(tested.s.view, 14);
  assert.equal(tested.s.parts[partId.piston4].known, 1);
  assert.equal(tested.s.parts[partId.gear2].known, 1);
  console.log('World-space crank, cylinder selection, leak-down, gear test, part handoff and reload passed');
  await click('page:build');
  await click('paint:13');
  await click('surface:finish');
  const assembly = await game();
  assembly.require('ACCEPT', 1, 0);
  assembly.require('SELECT', partId.finish);
  assembly.require('VIEW', 13);
  new Camera().write(assembly.x.input, 1.61, 1, 1 / 90);
  advance(assembly);
  const points = Array.from({ length: 8 }, (_, i) =>
    Array.from(assembly.meter.slice(16 + 3 * i, 19 + 3 * i)),
  );
  const marks = await project(points, 13, partId.finish);
  const cover = async (first, last) => {
    const dir = first < last ? 1 : -1;
    await p.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
    );
    await p.mouse.move(...marks[first]);
    assert.equal(await p.locator('#hover').innerText(), 'Section ' + (first + 1));
    await p.mouse.down();
    for (let i = first + dir; i !== last + dir; i += dir) await p.mouse.move(...marks[i], { steps: 5 });
    await p.mouse.up();
  };
  await snap('prep');
  await cover(0, 3);
  await p.locator('#content').getByText('4 / 8').waitFor();
  await snap('sand');
  await p.reload();
  await p.locator('#hud').waitFor({ timeout: 45000 });
  await click('page:build');
  await click('surface:finish');
  await p.locator('#content').getByText('4 / 8').waitFor();
  await cover(7, 4);
  await click('surface:finish');
  await cover(7, 3);
  await p.locator('#content').getByText('5 / 8').waitFor();
  await snap('spray');
  await cover(0, 2);
  await p.locator('#content').getByText('Sand by hand').waitFor();
  await snap('finish');
  await click('surface:detail');
  await click('pass:7');
  await p.locator('#content').getByText('1 / 8').waitFor();
  await snap('chrome');
  await click('service:POLISH');
  await p.locator('#content').getByText('Polish by hand').waitFor();
  console.log(
    'Sanded a car, resumed partial coverage after reload, sprayed a pearl coat, polished with assist',
  );
  const { pins } = await load(partId.wiring);
  await click('page:wiring');
  const wire = await project(
    Array.from({ length: 6 }, (_, i) => [i < 3 ? -0.177 : 0.177, 0.099 - (i % 3) * 0.111, 0.175]),
    5,
    partId.wiring,
  );
  for (const i of [2, 0, 1]) {
    await p.mouse.move(...wire[i]);
    assert.match(await p.locator('#hover').innerText(), new RegExp('Lead ' + ['A', 'B', 'C'][i]));
    await p.mouse.down();
    await p.mouse.move(...wire[3 + pins[i]], { steps: 7 });
    if (i === 0) await snap('trace');
    await p.mouse.up();
    if (i === 2) await p.locator('#content').getByText('1 / 3').waitFor();
  }
  await p.locator('[data-do="service:SEAT"]').first().waitFor();
  await snap('harness');
  const { sector, weight } = await load(101);
  await click('page:balance');
  const opposite = (sector + 4) % 8;
  const theta = (opposite * Math.PI) / 4;
  const [spot] = await project([[0.226 * Math.sin(theta), 0.226 * Math.cos(theta), 0.104]], 5, 101);
  await p.mouse.move(...spot);
  assert.match(await p.locator('#hover').innerText(), new RegExp(opposite * 45 + '°'));
  await p.mouse.click(...spot);
  for (let i = 5; i < weight; i += 5) await click('weight:5');
  await snap('balance');
  await click('balance');
  await p.locator('[data-do="service:SEAT"]').first().waitFor();
  await load();
  await click('page:tools');
  await click('tool:1');
  await click('page:tools');
  await click('view:10');
  const rail = await project(
    sockets.map((_, i) => [(i - 5.5) * 0.069 + 0.037, 1.093, 0.205]),
    10,
  );
  for (const i of [0, 11, 7]) {
    await p.mouse.move(...rail[i]);
    assert.equal(await p.locator('#hover').innerText(), sockets[i] + ' mm socket');
    await p.mouse.click(...rail[i]);
    await p
      .locator('#content')
      .getByText(new RegExp('^' + sockets[i] + ' mm ·'))
      .first()
      .waitFor();
  }
  await snap('rack');
  await click('tool:5');
  await snap('pliers');
  await click('tool:9');
  await snap('meter');
  console.log('Dragged all three conductors, balanced a wheel and changed sockets using world-space hits');
  await p.goto(url + 'play.html?mode=7');
  await p.locator('#hud').waitFor({ timeout: 45000 });
  const bins = await project(
    Array.from({ length: 9 }, (_, i) => [((i % 3) - 1) * 1.117, 1.827 - Math.floor(i / 3) * 0.671, 0.022]),
    12,
  );
  await snap('yard');
  for (const [i, point] of bins.entries()) {
    await p.mouse.move(...point);
    assert.equal(await p.locator('#hover').innerText(), 'Search ' + 'ABC'[Math.floor(i / 3)] + ((i % 3) + 1));
    await p.mouse.click(...point);
  }
  await p.locator('#content').getByText('All bins searched').waitFor();
  await p.reload();
  await p.locator('#hud').waitFor();
  await p.locator('#content').getByText('All bins searched').waitFor();
  await snap('yard-open');
  await click('offer:3');
  await p.locator('[data-do="accept"]').waitFor();
  await p.waitForTimeout(600);
  await snap('project');
  assert.equal(await p.locator('#loading').isVisible(), false);
  await click('accept');
  await p.locator('[data-do="service:SCAN"]').waitFor();
  console.log(
    'Opened all nine physical salvage bins, reloaded the reservation and bought the recovered project',
  );
}
await chromiumTest(bench, { viewport: { width: 1400, height: 860 } });
