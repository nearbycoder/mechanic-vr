import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { game, advance, verify, work } from './driver.mjs';
import { partId as id, parts, problems, reading, toolId } from '../web/jobs.js';
import { Workshop } from '../web/controller.js';
import { Camera } from '../web/graphics.js';
import { key } from '../web/simulation.js';
import * as abi from '../vendor/blood-xr/host/abi.js';

const prior = JSON.parse(readFileSync(new URL('fixtures/v3-v12.json', import.meta.url)));
const reason = (code) => problems[code][0];
async function cassini() {
  const sim = await game();
  assert.ok(sim.restore(prior));
  return sim;
}
function repeat(sim, seconds) {
  for (let i = 0; i < seconds * 60; i++) advance(sim);
}
function start(sim) {
  sim.key(1);
  repeat(sim, 3);
  sim.key(0);
  repeat(sim, 0.3);
  assert.equal(sim.meter[262], 1);
}

test('a partially stripped v3 V12 retains the pump bolts, paid camshaft and service book through delivery', async () => {
  const sim = await cassini(),
    { s } = sim;
  assert.equal(s.selected, id.pump);
  assert.deepEqual([s.current.loose, s.nextBolt, s.vehicle, s.commission, s.fleet[7].book], [1, 1, 7, 3, 2]);
  assert.deepEqual([s.parts[id.camR].stock, s.cash, s.costs, s.jobs], [1, 13537, 310, 25]);
  const saved = sim.save();
  assert.equal(saved.version, 4);
  assert(!sim.restore({ ...prior, words: prior.words.slice(1) }));
  assert.deepEqual(sim.save(), saved);
  const steps = work(sim, true);
  assert(steps.length > 150);
  assert.equal(s.parts[id.camR].stock, 0);
  assert.deepEqual(
    [s.parts[id.camR].health, s.parts[id.piston12].health, s.parts[id.gear7].health],
    [100, 100, 86],
  );
  assert.deepEqual([s.missing, s.faults, s.condition, s.hp, s.cash, s.costs], [0, 0, 89, 762, 13063, 784]);
  assert.equal(reason(sim.run('FINISH')), 'VERIFY');
  verify(sim);
  assert.equal(s.road, 360);
  sim.require('FINISH');
  assert.deepEqual([s.nextPay, s.bonus, s.cash, s.fleet[7].book, s.roadWins], [2743, 304, 15806, 3, 3]);
  assert(sim.restore(sim.save()));
  assert.equal(reason(sim.run('FINISH')), 'NO_JOB');
  sim.require('ACCEPT', 0, 0);
  assert.deepEqual(
    [s.verified, s.road, s.tests, s.service, s.costs, s.bonus, s.tip, s.cash],
    [0, 0, 0, 0, 0, 0, 0, 15806],
  );
  assert.equal(s.fleet[7].owned, 0);
});

test('bench parts and loose bolts cannot produce a fitted condition or a pressure reading', async () => {
  const sim = await cassini(),
    { s } = sim;
  // Stop as the first repaired part is about to go back in.
  work(sim, true, (s) => !s.faults && s.nextStep === 'SEAT');
  assert.equal(s.missing, 32);
  const fitted = s.parts.reduce((n, p) => n + (p.state === 0 && !p.loose ? p.health : 0), 0);
  assert.equal(s.condition, Math.floor(fitted / s.count));
  sim.require('SELECT', id.piston12);
  assert.doesNotMatch(reading(s), /psi|holding/i);
  sim.require('RIG', 0, 11);
  advance(sim);
  assert.equal(sim.meter[158], 1);
  sim.require('PARK');
  assert.equal(reason(sim.run('DYNO')), 'NOT_READY');
  const a = new Workshop(sim);
  a.redraw();
  const text = () => a.model.items.map((x) => [x.text, x.right].join(' ')).join(' ');
  assert.match(text(), /95 \/ 127/);
  a.act('page:report');
  assert.doesNotMatch(text(), /no active faults/i);
  assert.match(text(), /32.*(fit|secure)/i);
  work(sim);
  sim.require('SELECT', id.piston12);
  assert.match(reading(s), /psi.*Holding/);
});

test('the work order, physical bolt and saved direction agree after backing out of a strip-down', async () => {
  const sim = await cassini(),
    { s } = sim;
  work(sim);
  verify(sim);
  sim.require('SELECT', id.wheelFL);
  sim.require('TOOL', toolId.lift);
  sim.require('LIFT', 2);
  sim.require('ASSIST', 1);
  sim.require('REMOVE', 0);
  assert.equal(s.manualStep, 'REMOVE');
  assert(sim.restore(sim.save()));
  sim.require('ASSIST');
  sim.require('VIEW', 2, 1);
  new Camera().write(sim.x.input, 1.6, 0, 1 / 90);
  advance(sim, 1 / 90);
  assert.equal(s.nextStep, 'TIGHTEN');
  assert.equal(sim.meter[23], s.nextBolt);
  assert.equal(s.selectedBolt, s.nextBolt);
  assert.equal(s.manualStep, 'TIGHTEN');
  assert.equal(s.current.loose, 1);
  sim.require('TIGHTEN', s.nextBolt);
  assert.equal(s.nextStep, 'DYNO');
});

test('engine sound and a clean-start check cannot follow a loose mount or a different save', async () => {
  const sim = await cassini();
  work(sim);
  start(sim);
  sim.require('SELECT', id.wheelFL);
  sim.require('TOOL', toolId.lift);
  sim.require('LIFT', 2);
  sim.require('ASSIST', 1);
  sim.require('REMOVE', 0);
  advance(sim);
  assert.deepEqual([sim.meter[256], sim.meter[261], sim.meter[262]], [0, 0, 0]);
  work(sim);
  start(sim);
  assert(sim.restore(prior));
  advance(sim);
  assert.deepEqual([sim.meter[256], sim.meter[261], sim.meter[262]], [0, 0, 0]);
});

test('a paid result belongs to the tested configuration and cannot close a moving car', async () => {
  const sim = await cassini(),
    { s } = sim;
  work(sim);
  verify(sim);
  sim.require('DRIVE', 1);
  sim.require('FUEL', 92, 100, 0);
  repeat(sim, 1);
  assert.equal(reason(sim.run('FINISH')), 'UNDER');
  sim.require('PARK');
  sim.require('SPOILER', s.spoiler);
  assert.equal(s.road, 360);
  sim.require('SPOILER', 1);
  assert.equal(s.verified, 1);
  assert.equal(s.road, 0);
  assert.equal(reason(sim.run('FINISH')), 'DRIVE');
  assert.equal(s.nextStep, 'DRIVE');
});

test('searches and unused stock stay with the shop, a fitted replacement belongs to one job', async () => {
  const sim = await cassini(),
    { s } = sim;
  const before = s.spent;
  for (let n = 0; n < 4; n++) sim.require('SEARCH', n);
  assert.equal(s.spent, before + 18);
  assert.equal(s.costs, 310);
  assert.equal(s.parts[id.clutch].stock, 1);
  const old = s.parts[id.battery].stock;
  sim.require('BUY', id.battery);
  sim.require('BUY', id.gasketR);
  assert.equal(s.costs, 310);
  assert.ok(sim.restore(sim.save()));
  work(sim, true);
  // The third yard bin supplied a $169 clutch.
  assert.equal(s.costs, 784 - 169);
  assert.equal(s.parts[id.clutch].stock, 0);
  assert.equal(s.parts[id.battery].stock, old + 1);
  assert.equal(s.parts[id.gasketR].stock, 0);
  verify(sim);
  sim.require('FINISH');
  sim.require('ACCEPT', 0, 0);
  assert.equal(s.parts[id.battery].stock, old + 1);
  assert.equal(s.costs, 0);
});

test('testing a healthy component cannot earn a first-call bonus from a different, untested repair', async () => {
  const sim = await cassini(),
    { s } = sim;
  sim.require('ABANDON');
  sim.require('ACCEPT', 0, 10);
  sim.require('SELECT', id.battery);
  sim.require('TOOL', toolId.meter);
  sim.require('TEST');
  assert(sim.restore(sim.save()));
  for (const p of [id.hood, id.air, id.injectors, id.plenum]) {
    sim.require('SELECT', p);
    sim.require('TOOL', parts[p].tool);
    sim.require('SETTING', parts[p].socket, parts[p].nm);
    for (let j = 0; j < s.station; j++) sim.require('REMOVE', j);
    sim.require('TOOL', 0);
    sim.require('PULL');
  }
  work(sim, true);
  verify(sim);
  assert.equal(s.service, s.tests);
  sim.require('FINISH');
  assert.equal(s.nextPay, s.reward);
});

test('a receipt and the actual clean-work result survive export without re-awarding a streak', async () => {
  const a = new Workshop(await game());
  a.saves.put(key, JSON.stringify(prior));
  a.init(new URLSearchParams());
  a.act('finish:1');
  assert.equal(a.tone, 'error');
  const b = new Workshop(await game());
  b.restoreShop(a.saves.export());
  work(b.sim);
  verify(b.sim);
  b.act('finish:1');
  assert.equal(b.page, 'invoice');
  assert.equal(b.bill.clean, false);
  const c = new Workshop(await game());
  c.restoreShop(b.saves.export());
  assert.equal(c.page, 'invoice');
  assert.deepEqual(c.model.items, b.model.items);
  assert.equal(c.saves.prefs.streak, 0);
  c.enter(0, 0);
  assert.equal(c.bill, null);
  assert.equal(c.s.bonus, 0);
});

test('an exported V12 keeps its incoming wear and the next customer starts without a road comparison', async () => {
  const a = new Workshop(await game());
  a.saves.put(key, JSON.stringify(prior));
  a.init(new URLSearchParams());
  const before = a.past.wear.slice();
  assert.equal(before[id.piston12], 12);
  work(a.sim);
  const backup = a.saves.export();
  const b = new Workshop(await game());
  b.restoreShop(backup);
  assert.equal(b.s.parts[id.piston12].health, 100);
  assert.deepEqual(b.past.wear, before);
  verify(b.sim);
  assert.deepEqual([...b.sim.meter.slice(272, 274)], [76, 762]);
  b.act('finish:1');
  b.enter(0, 0);
  advance(b.sim);
  assert.deepEqual([...b.sim.meter.slice(270, 274)], [0, 0, 0, 0]);
  assert.deepEqual(
    b.past.wear,
    b.s.parts.map((p) => p.health),
  );
});

test('switching between owned kits never buys the same Sport kit twice', async () => {
  const sim = await game(),
    { s } = sim;
  sim.require('ACCEPT', 5, 0);
  for (let pass = 0; pass < 6; pass++) {
    sim.require('STAGE', 1);
    assert.deepEqual([s.costs, s.cash], [180, 670]);
    sim.require('STAGE', 0);
    assert(sim.restore(sim.save()));
  }
  sim.require('STAGE', 1);
  work(sim);
  verify(sim);
  sim.require('STAGE', 1);
  sim.require('TUNE', s.tune);
  assert.equal(s.road, 360);
  sim.require('FINISH');
  sim.require('ACCEPT', 5, 0);
  assert.equal(s.kitLevel, 0);
});

test('an accepted custom order with too little cash can settle the required Sport kit once on delivery', async () => {
  const sim = await game(),
    { s } = sim;
  sim.require('ACCEPT', 5, 0);
  for (let i = 0; i < 8; i++) sim.require('BUY', id.battery);
  assert.equal(s.cash, 90);
  sim.require('STAGE', 1);
  assert.deepEqual([s.kitDue, s.costs, s.cash], [180, 180, 90]);
  sim.require('STAGE', 0);
  assert(sim.restore(sim.save()));
  work(sim, true);
  verify(sim);
  const reward = s.reward;
  sim.require('FINISH');
  assert.deepEqual([s.nextPay, s.costs, s.cash, s.spent], [reward, 180, 90 + reward - 180, 940]);
  assert(sim.restore(sim.save()));
  sim.require('ACCEPT', 0, 0);
  assert.equal(s.kitDue, 0);
  assert.equal(s.parts[id.battery].stock, 8);
});

test('the clutch instructions name the next physical bolt in cross pattern order', async () => {
  const sim = await cassini();
  work(sim, true, (s) => s.nextStep === 'TIGHTEN' && s.targetPart === id.clutch);
  const a = new Workshop(sim);
  a.xr = true;
  for (const b of [0, 2, 1, 3]) {
    a.guide(true);
    a.redraw();
    assert.equal(sim.s.view, 3);
    const row = a.model.items.find((i) => i.kind === 'tokens');
    assert.deepEqual(
      row.items.map((it) => it.text),
      ['1', '3', '2', '4'],
    );
    assert.equal(row.items.find((it) => it.selected).cmd, 'bolt:' + b);
    assert.equal(row.items.find((it) => !it.done).cmd, 'bolt:' + b);
    sim.require('TIGHTEN', b);
  }
});

test('the selector is clipped from below and the clutch has a clear opening through the case', async () => {
  const sim = await cassini();
  const { x } = sim;
  function gears(view) {
    sim.require('VIEW', view, 1);
    new Camera().write(x.input, 1.6, 0, 1 / 90);
    advance(sim, 1 / 90);
    let n = 0;
    for (let d = 0; d < x.out[abi.OUT_DRAWS] * abi.DRAW_STRIDE; d += abi.DRAW_STRIDE)
      if (x.draws[d + abi.DRAW_MESH] === 12) n += x.draws[d + abi.DRAW_COUNT]; // GEAR
    return n;
  }
  work(sim, true, (s) => s.nextStep === 'TIGHTEN' && s.targetPart === id.selector);
  sim.require('ASSIST');
  sim.require('OPTIONS', sim.s.settings | 4);
  const pairs = gears(3);
  assert.equal(sim.meter[21], -1);
  work(sim, true, (s) => s.nextStep === 'TIGHTEN' && s.targetPart === id.clutch);
  sim.require('ASSIST');
  assert.equal(gears(3), pairs - 14);
  assert.equal(gears(4), pairs);
  sim.require('SELECT', id.gear7);
  assert.equal(gears(3), pairs);
});
