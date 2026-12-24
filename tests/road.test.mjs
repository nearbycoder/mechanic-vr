import test from 'node:test';
import assert from 'node:assert/strict';
import { game, advance, verify, work } from './driver.mjs';
import { vehicles } from '../content/vehicles.mjs';
import { parts } from '../content/parts.mjs';
import { durable, partFields } from '../content/schema.mjs';
import { Workshop } from '../web/controller.js';

async function ready(v = 0) {
  const sim = await game();
  sim.require('ACCEPT', 1, v);
  verify(sim);
  return sim;
}
function run(sim, course, gas = 78, dt = 1 / 30, manual = null) {
  sim.require('DRIVE', course);
  advance(sim, dt);
  for (let i = 0; i < 65 / dt && !sim.meter[13]; i++) {
    const m = sim.meter;
    const steer = 100 + Math.round(Math.max(-100, Math.min(100, (m[14] - m[4]) * 39)));
    sim.require('FUEL', m[3] > 94 ? 9 : gas, manual ? manual(m) : steer, 0);
    advance(sim, dt);
  }
  const m = sim.meter.slice();
  assert.equal(m[5], 360, 'finish line');
  assert.equal(m[11], 6, 'each gate resolves once');
  assert.equal(m[31], course);
  assert(m[7] > 5 && m[7] < 65);
  return m;
}

test('every chassis can pass every timing gate on both surfaces, with reloadable records', async () => {
  for (const v of vehicles) {
    const sim = await ready(v.id),
      s = sim.s;
    for (const course of [0, 1]) {
      const m = run(sim, course);
      assert.deepEqual([m[10], m[13], m[25], m[27], m[29]], [6, 1, 0, 1, 63], v.name + ' / ' + course);
      assert.equal(s.road, 360);
      assert.equal(s.cleanRuns, course + 1);
      sim.require('PARK');
      assert(sim.restore(sim.save()));
      assert.equal(course ? s.wetCar : s.dryCar, v.id);
      assert.equal(course ? s.wetTime : s.dryTime, Math.round(m[7] * 1000));
    }
  }
});

test('the road timer waits for throttle, allows slower reruns and excludes wall hits or missed gates', async () => {
  const sim = await ready(7),
    s = sim.s;
  sim.require('DRIVE');
  sim.require('FUEL', 5, 100, 0);
  for (let i = 0; i < 100; i++) advance(sim, 1 / 30);
  assert.equal(sim.meter[7], 0);
  assert.equal(sim.meter[28], 0);
  assert.equal(sim.meter[5], 0);
  sim.require('FUEL', 100, 100, 0);
  for (let i = 0; i < 245; i++) advance(sim, 1 / 60);
  assert(sim.meter[24] > 0);
  assert.equal(sim.meter[28], 1);
  sim.require('PARK');
  const fast = run(sim, 0, 96),
    best = s.dryTime;
  const slow = run(sim, 0, 22);
  assert(fast[7] < slow[7]);
  assert.equal(s.dryTime, best);
  assert.equal(slow[27], 0);
  const missed = run(sim, 1, 90, 1 / 44, () => 100);
  assert.deepEqual([missed[13], missed[25], missed[27]], [2, 0, 0]);
  assert.equal(s.wetTime, 0);
  const wall = run(sim, 1, 80, 1 / 60, (m) =>
    m[5] < 10 ? 200 : 100 + Math.round(Math.max(-100, Math.min(100, (m[14] - m[4]) * 39))),
  );
  assert.equal(wall[25], 1);
  assert.equal(wall[10], 6);
  assert.equal(wall[13], 1);
  assert.equal(wall[27], 0);
  assert.equal(s.cleanRuns, 2);
  assert.equal(s.wetTime, 0);
});

test('serviceable wear, wet gravel and wing choice change measured grip and stopping distance', async () => {
  const sim = await ready(3);
  const baseline = sim.save();
  function sample(course, wear = false, wing = 0) {
    const fixture = structuredClone(baseline);
    if (wear)
      for (const p of parts)
        if (/^(tire|brake|rotor|shock|spring)[FR][LR]$/.test(p.key))
          fixture.words[Object.keys(durable).length + p.id * partFields.length] = 57;
    assert(sim.restore(fixture));
    sim.require('SPOILER', wing);
    sim.require('DRIVE', course);
    sim.require('FUEL', 100, 100, 0);
    for (let i = 0; i < 1200 && sim.meter[3] < 60; i++) advance(sim, 1 / 90);
    const [grip, brakes, damping] = sim.meter.slice(19, 22);
    const at = sim.meter[5],
      time = sim.meter[7];
    sim.require('FUEL', 0, 100, 100);
    for (let i = 0; i < 600 && sim.meter[3] > 0; i++) advance(sim, 1 / 90);
    assert.equal(sim.meter[3], 0);
    assert.equal(sim.meter[11], 0, 'isolate the braking test before the first gate');
    return { time, grip, brakes, damping, stop: sim.meter[5] - at };
  }
  const fresh = sample(0),
    worn = sample(0, true),
    wet = sample(1),
    aero = sample(0, false, 2);
  for (const k of ['grip', 'brakes', 'damping']) assert(fresh[k] > worn[k], k);
  assert(worn.stop > fresh.stop * 1.25);
  assert(wet.stop > fresh.stop * 1.24);
  assert(wet.time > fresh.time);
  assert(aero.stop < fresh.stop);
});

test('gates and wall contacts give one haptic event each, even with audio disabled', async () => {
  const sim = await ready();
  const pulses = [];
  const app = new Workshop(sim, { pulse: (...x) => pulses.push(x) });
  app.saves.prefs.volume = 0;
  app.act('drive:0');
  sim.require('FUEL', 95, 100, 0);
  for (let i = 0; i < 1800 && !sim.meter[13]; i++) {
    advance(sim);
    app.feedback();
    app.feedback();
  }
  assert.equal(pulses.length, 6);
  assert.equal(pulses.filter(([x]) => x < 0.5).length, sim.meter[10]);
  app.act('drive:1');
  sim.require('FUEL', 90, 0, 0);
  for (let i = 0; i < 220; i++) {
    advance(sim);
    app.feedback();
  }
  assert.equal(pulses.filter(([x]) => x > 0.8).length, 1);
});

test('variable frame intervals keep road times and steering consistent', async () => {
  const sim = await ready(11);
  const times = [1 / 90, 1 / 72, 1 / 60, 1 / 30, 1 / 15, 0.1].map((dt) => {
    const result = run(sim, 1, 75, dt);
    assert.equal(result[29], 63);
    return result[7];
  });
  assert(Math.max(...times) - Math.min(...times) < 0.58, times.join(','));
});

test('a timed job parks safely if time runs out mid-test and leaves retry reachable', async () => {
  for (const road of [false, true]) {
    const sim = await game(),
      app = new Workshop(sim);
    sim.require('ACCEPT', 4, 0);
    work(sim);
    if (road) verify(sim);
    while (sim.s.seconds < sim.s.limit - 1) advance(sim, 0.1);
    app.act(road ? 'drive:0' : 'dyno');
    assert.equal(sim.s.view, road ? 7 : 6);
    sim.require('FUEL', 90, 100, 0);
    for (let n = 0; n < 90; n++) advance(sim, 1 / 30);
    assert.equal(sim.s.view, 0);
    assert.equal(sim.s.seconds, sim.s.limit);
    assert.equal(sim.meter[15], 0);
    app.act('retry');
    assert.equal(sim.s.mode, 4);
    assert.equal(sim.s.seconds, 0);
  }
});
