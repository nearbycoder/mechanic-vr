import test from 'node:test';
import assert from 'node:assert/strict';
import { game, advance, work } from './driver.mjs';
import { partId, vehicles, problems, parts } from '../web/jobs.js';
import { pointFor, rigReadout } from '../web/instruments.js';
import { Workshop } from '../web/controller.js';
const near = (a, b, tol = 0.0001) => assert.ok(Math.abs(a - b) < tol, [a, b].join(' != '));
const error = (code, name) => assert.equal(problems[code]?.[0], name);
async function station(id = 0, mode = 0) {
  const sim = await game();
  sim.require('ACCEPT', 1, id);
  sim.require('OPTIONS', 5);
  sim.require('RIG', mode);
  advance(sim);
  return sim;
}
function sample(sim, app) {
  if (app) app.act('sample');
  else sim.require('SAMPLE');
  for (let i = 0; i < 12; i++) {
    advance(sim, 0.1);
    if (app) app.feedback();
    if (i === 4) {
      const m = sim.meter;
      assert.ok(m[142] > 0.41 && m[142] < 0.5);
      error(sim.run('CHANNEL', 0), 'MEASURING');
      error(sim.run('SPIN', 2), 'MEASURING');
      error(sim.run('HANDWHEEL', 301), 'MEASURING');
    }
  }
  assert.equal(sim.meter[142], 0);
  assert.ok(sim.meter[146] > 0);
}
test('720° crank has two distinct TDCs, correct valve strokes and continuous crossover at 360°', async () => {
  const sim = await station(1);
  const m = sim.meter;
  for (const [a, height, intake, exhaust] of [
    [0, 1, 0, 0],
    [180, 0, 0, 0],
    [270, null, 0, 1],
    [360, 1, 0, 0],
    [450, null, 1, 0],
    [540, 0, 0, 0],
  ]) {
    sim.require('HANDWHEEL', a);
    sim.observe();
    if (height !== null) near(m[138], height);
    near(m[139], intake);
    near(m[140], exhaust);
    if (a !== 0) error(sim.run('SAMPLE'), 'ALIGN');
  }
  sim.require('HANDWHEEL', 359);
  sim.require('HANDWHEEL', 2, 1);
  sim.observe();
  near(m[134], 362);
  sim.require('HANDWHEEL', 348, 1);
  sim.observe();
  near(m[134], 348);
  sim.require('HANDWHEEL', 719);
  sim.require('HANDWHEEL', 1, 1);
  sim.observe();
  near(m[134], 1);
  sim.require('HANDWHEEL', 340);
  sim.require('HANDWHEEL', 0, 2);
  sim.observe();
  assert.equal(m[141], 1);
  advance(sim);
  near(m[134], 0);
  assert.equal(m[144], 0);
  sim.require('SPIN', 1);
  error(sim.run('SAMPLE'), 'ALIGN');
  sim.require('SPIN', 0);
  sim.require('HANDWHEEL', 711);
  sample(sim);
  assert.equal(m[145], partId.piston1);
});

test('healthy and faulty cylinders, gears and EV components have measurable differences across the entire fleet', async () => {
  let inspected = 0;
  for (const v of vehicles) {
    const sim = await station(v.id),
      s = sim.s;
    for (const box of [0, 1]) {
      sim.require('RIG', box);
      advance(sim);
      const kind = box ? 1 : v.electric ? 2 : 0;
      const n = box ? v.gears : v.electric ? 3 : v.cyl;
      assert.equal(sim.meter[130], kind);
      assert.equal(sim.meter[131], n);
      const stamps = new Set();
      let previous = 6;
      for (let i = 0; i < n; i++) {
        sim.require('CHANNEL', i);
        sim.observe();
        const m = sim.meter;
        const part = m[154];
        assert.equal(parts[part].on(v), true);
        assert.deepEqual(pointFor(s, part), [box, i]);
        const x = -0.151 + 0.756 * ((i + 0.5) / n - 0.5);
        const hit = sim.probe([x, 1.071 + 0.43, 0.322 + 0.282], [0, -0.43, -0.282]);
        assert.equal(hit.bolt, 200 + i);
        if (kind === 0) {
          sim.require('HANDWHEEL', 0, 2);
          advance(sim);
          near(m[137], 0);
          near(m[138], 1);
          stamps.add(m[136]);
        } else if (kind === 1) {
          assert.ok(m[151] < previous);
          previous = m[151];
          near(m[151], m[153] / m[152]);
          assert.equal(m[152] + m[153], 56);
          const old = m[149],
            start = m[134];
          sim.require('SPIN', 0);
          sim.require('HANDWHEEL', (Math.round(start) + 90) % 720);
          sim.observe();
          near(m[149] - old, -(Math.round(start) + 90 - start) / m[151], 0.001);
        }
        sample(sim);
        assert.equal(m[145], part);
        assert.equal(m[147], 0);
        assert.equal(s.parts[part].known, 1);
        assert.equal(rigReadout(m).seen, true);
        inspected++;
      }
      if (kind === 0) assert.equal(stamps.size, v.cyl);
      assert.equal(sim.meter[143], (1 << n) - 1);
      error(sim.run('CHANNEL', n), 'INVALID');
      const part = sim.meter[154];
      sim.require('PARK');
      sim.require('CUSTOM_FAULT', part);
      sim.require('RIG', box, n - 1);
      if (kind === 0) sim.require('HANDWHEEL', 0, 2);
      advance(sim);
      assert.equal(sim.meter[145], 255);
      const tests = s.tests;
      sample(sim);
      assert.equal(sim.meter[145], part);
      assert.equal(sim.meter[147], 1);
      assert.equal(s.tests, tests + 1);
      sample(sim);
      assert.equal(s.tests, tests + 1);
      sim.require('PARK');
    }
  }
  assert.ok(inspected > 160);
  console.log(inspected + ' powertrain channels measured');
});

test('a failed bank seal affects only its bank and incomplete measurements do not identify a part', async () => {
  const sim = await station();
  sim.require('PARK');
  sim.require('CUSTOM_FAULT', partId.gasketR);
  sim.require('RIG', 0, 1);
  sim.require('HANDWHEEL', 0, 2);
  advance(sim);
  sim.require('SAMPLE');
  advance(sim, 0.1);
  const save = sim.save();
  assert.ok(sim.restore(save));
  assert.equal(sim.s.parts[partId.gasketR].known, 0);
  assert.equal(sim.s.view, 0);
  sim.require('RIG', 0);
  for (const i of [1, 2, 5, 6]) {
    sim.require('CHANNEL', i);
    sim.require('HANDWHEEL', 0, 2);
    advance(sim);
    sample(sim);
    assert.equal(sim.meter[145], i % 2 === 1 ? partId.gasketR : partId.piston1 + 2 * i);
    assert.equal(sim.meter[147], i % 2);
  }
  assert.equal(sim.s.found, 1);
  sim.require('PARK');
  work(sim);
  assert.equal(sim.s.faults, 0);
});

test('a disassembled trainer blocks a loaded test and reuses lazily allocated geometry', async () => {
  const sim = await station(3);
  sim.require('PARK');
  sim.require('CUSTOM_FAULT', partId.gear1);
  for (let i = 0; i < 150 && !sim.s.parts[partId.gear1].state; i++) {
    const { nextStep: k, nextBolt: b } = sim.s;
    sim.require('ASSIST');
    if (k === 'LIFT') sim.require('LIFT', 2);
    else if (['PULL', 'REMOVE', 'SCAN', 'TEST'].includes(k)) sim.require(k, b);
    else assert.fail('Unexpected stage ' + k);
  }
  assert.equal(sim.s.parts[partId.gear1].state, 1);
  sim.require('RIG', 1);
  advance(sim);
  const meshCount = sim.x.out[4];
  assert.ok(sim.meter[158]);
  error(sim.run('SAMPLE'), 'OPEN');
  for (let i = 0; i < 16; i++) {
    sim.require('RIG', i % 2);
    advance(sim);
    assert.equal(sim.x.out[4], meshCount);
    sim.require('PARK');
    advance(sim);
  }
});

test('complete a controller-led diagnosis through the same tablet model, then resume the correct part', async () => {
  const sim = await game(),
    app = new Workshop(sim);
  app.init(new URLSearchParams('mode=1&vehicle=0'));
  sim.require('CUSTOM_FAULT', partId.piston3);
  app.act('part:' + partId.piston3);
  assert.ok(app.model.items.find((b) => b.cmd === 'rig:0:2'));
  app.act('rig:0:2');
  assert.equal(app.page, 'rig');
  app.act('sample');
  assert.equal(app.sampling, false);
  app.act('index');
  for (let i = 0; i < 10; i++) {
    advance(sim, 0.1);
    app.feedback();
  }
  assert.equal(app.indexing, false);
  sample(sim, app);
  assert.ok(app.model.items.find((b) => b.cmd === 'part:' + partId.piston3));
  app.act('part:' + partId.piston3);
  assert.equal(app.page, 'part');
  assert.equal(sim.s.selected, partId.piston3);
  assert.equal(sim.s.found, 1);
  assert.notEqual(sim.s.view, 14);
});

test('repair instructions use only the piston’s own bank in both inline and V engines', async () => {
  for (const car of [0, 1, 3, 5, 7]) {
    const sim = await game();
    sim.require('ACCEPT', 1, car);
    sim.require('CUSTOM_FAULT', partId.piston2);
    const service = work(sim);
    const lifted = service.filter(([step]) => step === 'PULL').map(([, key]) => key);
    assert.ok(lifted.includes('piston2'));
    const inline = sim.s.car.layout === 1;
    assert.equal(lifted.includes('gasketL'), inline, JSON.stringify(lifted));
    assert.equal(lifted.includes('gasketR'), !inline);
    assert.equal(sim.s.missing, 0);
  }
});

test('isolated views, gear shifts and rotor separation do not change results or leak new meshes', async () => {
  for (const v of vehicles) {
    const sim = await station(v.id, 1);
    const count = sim.x.out[4];
    for (const mode of [0, 1]) {
      sim.require('RIG', mode);
      sim.require('SECTION', 1);
      advance(sim);
      const n = sim.meter[131];
      for (let i = 0; i < n; i++) {
        sim.require('CHANNEL', i);
        sim.require('HANDWHEEL', (i * 115) % 720);
        advance(sim);
        const { meter: m } = sim;
        assert.equal(m[157], 1);
        assert.equal(m[132], i);
        assert.equal(sim.x.out[4], count);
        assert(m.slice(130).every(Number.isFinite));
        assert.ok(sim.x.out[1] < 1600);
      }
      sim.require('SECTION', 0);
      advance(sim);
      assert.equal(sim.meter[157], 0);
      assert.equal(sim.x.out[4], count);
    }
  }
});
