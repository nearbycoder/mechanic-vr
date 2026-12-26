import test from 'node:test';
import assert from 'node:assert/strict';
import { game, work, verify, advance, teardown } from './driver.mjs';
import { partId, parts } from '../content/parts.mjs';
import { toolId } from '../content/tools.mjs';
import { vehicles } from '../content/vehicles.mjs';
import { problems } from '../content/schema.mjs';
const reason = (n) => problems[n][0];

test('first contract, strict fasteners, stock and payment', async () => {
  const sim = await game(),
    { s } = sim;
  sim.require('ACCEPT', 0, 0);
  assert.equal(s.target, partId.battery);
  assert.equal(s.nextStep, 'SCAN');
  sim.require('SELECT', partId.battery);
  assert.equal(reason(sim.run('PULL')), 'BLOCKED');
  assert.equal(reason(sim.run('FINISH')), 'NOT_READY');
  sim.require('OPTIONS', 3);
  const log = work(sim, true);
  assert.equal(s.costs, 95);
  assert.equal(s.missing, 0);
  assert.equal(log.filter((x) => x[0] === 'TIGHTEN').length, 2);
  assert.equal(reason(sim.run('FINISH')), 'VERIFY');
  verify(sim);
  sim.require('FINISH');
  assert.equal(s.cash, 850 - 95 + s.reward);
  assert.equal(s.jobs, 1);
  assert(s.xp > 0);
  assert.equal(reason(sim.run('FINISH')), 'NO_JOB');
});

test('all vehicles can be stripped and rebuilt in strict mode', async () => {
  const sim = await game();
  sim.require('OPTIONS', 3);
  for (const car of vehicles) {
    sim.require('ACCEPT', 1, car.id);
    const n = teardown(sim);
    assert.equal(n, parts.filter((p) => p.on(car)).length - 3);
    sim.require('FINISH');
  }
  assert.equal(sim.s.cash, 850);
});

test('mechanical planner can repair every possible fault in isolation', async () => {
  const sim = await game();
  sim.require('OPTIONS', 3);
  const seen = new Set();
  for (const v of vehicles)
    for (const p of parts) {
      if (!p.on(v) || !p.fault || seen.has(p.id)) continue;
      seen.add(p.id);
      sim.require('ACCEPT', 1, v.id);
      sim.require('CUSTOM_FAULT', p.id);
      work(sim);
      assert.equal(sim.s.faults, 0);
      assert.equal(sim.s.missing, 0);
      sim.require('FINISH');
    }
  assert.equal(seen.size, parts.filter((p) => p.fault).length);
});

test('career, restoration, diagnostics, speed, custom, daily and salvage contracts', async () => {
  const sim = await game(),
    { s } = sim;
  for (const [mode, i] of [
    [0, 0],
    [0, 1],
    [2, 0],
    [3, 0],
    [4, 0],
    [5, 1],
    [6, 0],
    [7, 1],
  ]) {
    const offer = sim.quote(mode, i);
    sim.require('ACCEPT', mode, i);
    assert.equal(s.vehicle, offer.vehicle);
    assert.equal(s.faults, offer.faults);
    if (mode === 3) assert.equal(reason(sim.run('SCAN')), 'DIAGNOSTIC');
    if (mode === 5) assert.equal(reason(sim.run('DYNO')), 'POWER');
    work(sim);
    verify(sim);
    sim.require('FINISH', 1);
  }
  assert.equal(s.jobs, 8);
  assert(s.fleet[s.vehicle].owned);
  assert.equal(reason(sim.run('ACCEPT', 6, 0)), 'CLAIMED');
  const stored = sim.save();
  const resumed = await game(21001);
  assert(resumed.restore(stored));
  assert.equal(resumed.s.today, 21001);
  resumed.require('ACCEPT', 6, 0);
  assert.equal(resumed.s.streak, 1);
});

test('same daily ticket around the world and across shop ranks', async () => {
  const a = await game(),
    b = await game();
  a.require('ACCEPT', 0, 0);
  work(a);
  verify(a);
  a.require('FINISH');
  a.require('ACCEPT', 6, 0);
  b.require('ACCEPT', 6, 0);
  assert.equal(a.s.seed, b.s.seed);
  assert.deepEqual(
    a.s.parts.map((p) => p.health),
    b.s.parts.map((p) => p.health),
  );
});

test('enforces socket, torque, orientation, lift and reverse assembly', async () => {
  const sim = await game();
  const req = (...args) => sim.require(...args);
  req('ACCEPT', 1, 0);
  req('OPTIONS', 3);
  req('SELECT', partId.wheelFL);
  assert.equal(reason(sim.run('REMOVE', 0)), 'LIFT');
  req('TOOL', toolId.lift);
  req('LIFT', 1);
  req('TOOL', toolId.ratchet);
  assert.equal(reason(sim.run('REMOVE', 0)), 'SOCKET');
  req('SETTING', 19, 28);
  for (let i = 0; i < 5; i++) req('REMOVE', i);
  req('TOOL', toolId.hands);
  req('PULL');
  req('SELECT', partId.tireFL);
  req('TOOL', toolId.changer);
  req('PULL');
  req('SELECT', partId.wheelFL);
  assert.equal(reason(sim.run('SEAT')), 'MOUNT');
  req('SELECT', partId.tireFL);
  assert.equal(reason(sim.run('SEAT')), 'BENCH');
  req('TOOL', toolId.balancer);
  assert.equal(reason(sim.run('BALANCE', sim.s.sector, sim.s.weight)), 'WEIGHT');
  req('BALANCE', (sim.s.sector + 4) % 8, sim.s.weight);
  req('TOOL', toolId.changer);
  req('SEAT');
  req('SELECT', partId.wheelFL);
  req('TOOL', toolId.hands);
  req('SEAT');
  req('TOOL', toolId.torque);
  assert.equal(reason(sim.run('TIGHTEN', 2)), 'ORDER');
  assert.equal(reason(sim.run('TIGHTEN', 0)), 'TORQUE');
  req('SETTING', 19, 180);
  assert.equal(reason(sim.run('TIGHTEN', 0)), 'OVER');
  work(sim);
  assert.equal(sim.s.missing, 0);
});

test('budget, inventory, salvage search, upgrades and ownership persist', async () => {
  const sim = await game(),
    { s } = sim;
  assert.equal(reason(sim.run('UPGRADE', 4)), 'LOCKED');
  sim.require('UPGRADE', 0);
  assert.equal(reason(sim.run('UPGRADE', 0)), 'OWNED');
  assert.equal(reason(sim.run('UPGRADE', 1)), 'CASH');
  sim.require('SEARCH', 0);
  assert.equal(reason(sim.run('SEARCH', 0)), 'VISIT');
  for (let i = 0; i < 5; i++) {
    sim.require('ACCEPT', 0, i % 3);
    work(sim);
    verify(sim);
    sim.require('FINISH');
  }
  const reserve = sim.quote(1, 2).reserve;
  assert.equal(reason(sim.run('BUY_CAR', 2, reserve - 1)), 'AUCTION');
  sim.require('BUY_CAR', 2, reserve);
  sim.require('OWN_JOB', 2);
  sim.require('STRIPE', 2);
  assert(sim.restore(sim.save()));
  work(sim);
  verify(sim);
  sim.require('FINISH', 1);
  assert.equal(s.fleet[2].stripe, 2);
  const cash = s.cash;
  sim.require('SELL', 2);
  assert(s.cash > cash);
  assert.equal(s.fleet[2].owned, 0);
});

test('speed deadline, unsupported parts and malformed saves', async () => {
  const sim = await game();
  sim.require('ACCEPT', 4, 0);
  assert.equal(reason(sim.run('SELECT', 500)), 'MISSING');
  const broken = sim.save();
  broken.words[14] = 200;
  assert(!sim.restore(broken));
  assert(!sim.restore(null));
  for (let i = 0; i < 1300; i++) advance(sim, 0.1);
  assert.equal(reason(sim.run('SCAN')), 'LATE');
  sim.require('ABANDON');
});

test('version 1 shop with an active ticket and purchased car upgrades without losing fitted condition', async () => {
  const { readFileSync } = await import('node:fs');
  const sim = await game();
  const old = JSON.parse(readFileSync(new URL('./fixtures/v1-career.json', import.meta.url)));
  assert(sim.restore(old));
  const { s } = sim;
  assert.equal(s.cash, 1209);
  assert.equal(s.jobs, 5);
  assert.equal(s.active, 1);
  assert.equal(s.fleet[2].owned, 1);
  assert.equal(s.fleet[2].price, 1702);
  assert.equal(s.yardProject, 255);
  assert.deepEqual(
    Array.from(s.fleet[2].wear),
    parts.map((p) => (p.on(vehicles[2]) ? 58 : 0)),
  );
  assert.equal(sim.save().version, 4);
  const upgraded = sim.save();
  const corrupt = structuredClone(upgraded);
  corrupt.words[corrupt.words.length - 1] = 256;
  assert(!sim.restore(corrupt));
  assert.deepEqual(sim.save(), upgraded);
  assert(!sim.restore({ ...old, words: old.words.slice(1) }));
  work(sim);
  verify(sim);
  sim.require('FINISH');
  sim.require('OWN_JOB', 2);
  assert.equal(s.condition, 58);
  assert.equal(s.faults, 0);
});

test('a purchased vehicle keeps each repaired component, finishes, costs and sale margin across visits', async () => {
  const sim = await game();
  const { s } = sim;
  for (let i = 0; i < 7; i++) {
    sim.require('ACCEPT', 0, i % 3);
    work(sim);
    verify(sim);
    sim.require('FINISH');
  }
  const q = sim.quote(1, 2);
  sim.require('BUY_CAR', 2, q.reserve);
  const before = sim.quote(1, 2);
  const original = Array.from(s.fleet[2].wear);
  assert.equal(before.unresolved, q.defects);
  assert(before.sale < q.reserve);
  sim.require('OWN_JOB', 2);
  assert.equal(s.nextStep, 'SCAN');
  assert.equal(s.faults, q.defects);
  const faults = original.flatMap((h, i) => (h > 0 && h < 55 ? [i] : []));
  work(sim, true);
  sim.require('STRIPE', 1);
  sim.require('WHEEL_STYLE', 3);
  const expected = s.parts.map((p) => p.health);
  const costs = s.costs;
  const condition = s.condition;
  for (const [i, h] of original.entries()) {
    if (faults.includes(i)) assert(expected[i] >= 55);
    else if (h && expected[i] !== h) assert(expected[i] > h);
  }
  verify(sim);
  sim.require('FINISH', 1);
  const sold = sim.quote(1, 2);
  assert.equal(sold.unresolved, 0);
  assert(sold.sale > before.sale);
  assert(sim.restore(sim.save()));
  assert.equal(s.fleet[2].price, q.reserve + costs);
  assert.equal(s.fleet[2].sessions, 1);
  assert.deepEqual(Array.from(s.fleet[2].wear), expected);
  sim.require('OWN_JOB', 2);
  assert.equal(s.condition, condition);
  assert.equal(s.stripe, 1);
  assert.equal(s.wheels, 3);
  assert.deepEqual(
    s.parts.map((p) => p.health),
    expected,
  );
  verify(sim);
  sim.require('FINISH', 0);
  assert.equal(s.sales, 1);
  assert.equal(s.lastSale, sold.sale);
  assert.equal(s.recordMargin, Math.max(0, sold.sale - q.reserve - costs));
});

test('a detail booth unlocks all six pearl finishes and the paint cures in the saved fleet', async () => {
  const sim = await game(),
    { s } = sim;
  sim.require('ACCEPT', 0, 0);
  assert.equal(reason(sim.run('PAINT', 12)), 'LOCKED');
  work(sim);
  verify(sim);
  sim.require('FINISH');
  while (s.rank < 3 || s.cash < 4500) {
    sim.require('ACCEPT', 4, 0);
    work(sim);
    verify(sim);
    sim.require('FINISH');
  }
  sim.require('UPGRADE', 4);
  sim.require('BUY_CAR', 2, sim.quote(1, 2).reserve);
  sim.require('OWN_JOB', 2);
  work(sim);
  for (let index = 12; index < 18; index++) {
    sim.require('SELECT', partId.finish);
    sim.require('PAINT', index);
    sim.require('TOOL', toolId.sander);
    sim.require('FIX');
    sim.require('TOOL', toolId.spray);
    sim.require('FIX');
    assert.equal(s.paint, index);
  }
  verify(sim);
  sim.require('FINISH', 1);
  assert(sim.restore(sim.save()));
  assert.equal(s.fleet[2].paint, 17);
  sim.require('OWN_JOB', 2);
  assert.equal(s.paint, 17);
});

test('version 2 imports manufacturer records and a diagnosed ticket before the first finishing pass', async () => {
  const { readFileSync } = await import('node:fs');
  const sim = await game();
  const prior = JSON.parse(readFileSync(new URL('./fixtures/v2-career.json', import.meta.url)));
  assert(sim.restore(prior));
  const { s } = sim;
  assert.deepEqual(
    [
      s.active,
      s.commission,
      s.cash,
      s.commissions,
      s.fleet[0].book,
      s.selected,
      s.target,
      s.nextStep,
      s.scanned,
      s.roadWins,
      s.seed,
    ],
    [1, 2, 1818, 1, 1, 0, 112, 'TEST', 1, 1, 719165],
  );
  assert.deepEqual(
    [s.sandPass, s.paintPass, s.railPass, s.polishPass, s.dryCar, s.wetCar],
    [0, 0, 0, 0, 255, 255],
  );
  const snapshot = sim.save();
  assert.equal(snapshot.version, 4);
  assert(!sim.restore({ version: 2, words: prior.words.slice(1) }));
  assert.deepEqual(sim.save(), snapshot);
  work(sim, true);
  verify(sim);
  sim.require('FINISH');
  assert.equal(s.fleet[0].book, 2);
});

test('partial bodywork blocks sign-off, survives reload, and never double-counts drag samples', async () => {
  const sim = await game(),
    { s } = sim;
  sim.require('ACCEPT', 1, 0);
  assert.equal(reason(sim.run('VIEW', 13)), 'INVALID');
  sim.require('SELECT', partId.rail);
  assert.equal(reason(sim.run('VIEW', 13)), 'LIFT');
  sim.require('TOOL', toolId.lift);
  sim.require('LIFT', 2);
  for (const [p, step] of [
    [partId.rail, 'WELD'],
    [partId.detail, 'POLISH'],
    [partId.finish, 'SAND'],
    [partId.finish, 'SPRAY'],
  ]) {
    sim.require('SELECT', p);
    assert.equal(s.manualStep, step);
    if (step === 'SPRAY') sim.require('PAINT', 15);
    sim.require('TOOL', 0);
    sim.require('VIEW', 13);
    assert.equal(reason(sim.run('BRUSH', 1)), 'TOOL');
    sim.require('ASSIST', 1);
    assert.equal(reason(sim.run('BRUSH', 8)), 'INVALID');
    for (const sector of [5, 2, 3]) sim.require('BRUSH', sector);
    assert.equal(s.surfaceBits, 44);
    assert.equal(reason(sim.run('BRUSH', 3)), 'DONE');
    assert.equal(s.surfaceBits, 44);
    const pending = sim.save();
    assert(sim.restore(pending));
    assert.equal(s.view, 0);
    assert.equal(s.surfaceBits, 44);
    assert.equal(s.faults, 1);
    assert.equal(reason(sim.run('DYNO')), 'NOT_READY');
    // Free builds can always park and resume, including incomplete work.
    sim.require('FINISH');
    assert.equal(s.parked, 1);
    sim.require('RESUME');
    assert.equal(s.surfaceBits, 44);
    assert.equal(reason(sim.run('BRUSH', 0)), 'INVALID');
    sim.require('VIEW', 13);
    if (step === 'SPRAY') {
      sim.require('PAINT', 15);
      assert.equal(s.surfaceBits, 44);
      sim.require('PAINT', 16);
      assert.equal(s.surfaceBits, 0);
      for (const i of [5, 2, 3]) sim.require('BRUSH', i);
    }
    for (const i of [1, 0, 6, 4, 7]) sim.require('BRUSH', i);
    assert.equal(s.view, 0);
    assert.equal(s.surfaceBits, 0);
    assert.equal(s.current.health, step === 'SAND' ? 45 : 100);
  }
  assert.deepEqual([s.weld, s.detail, s.sprayed, s.paint, s.finish, s.faults], [1, 1, 1, 16, 0, 0]);
  sim.require('SELECT', partId.detail);
  sim.require('ASSIST', 1);
  sim.require('VIEW', 13);
  sim.require('BRUSH', 7);
  sim.require('FIX');
  assert.equal(s.polishPass, 0);
  verify(sim);
  sim.require('ABANDON');
  sim.require('ACCEPT', 0, 0);
  work(sim);
  verify(sim);
  sim.require('SELECT', partId.finish);
  sim.require('ASSIST', 1);
  sim.require('VIEW', 13);
  sim.require('BRUSH', 6);
  assert.equal(reason(sim.run('FINISH')), 'NOT_READY');
  assert.equal(s.verified, 0);
  assert.equal(s.nextStep, 'SAND');
});
