import test from 'node:test';
import assert from 'node:assert/strict';
import { game, advance } from './driver.mjs';
import { Workshop } from '../web/controller.js';
import { situation } from '../web/coach.js';
import { transferReadout } from '../web/transfer.js';
import { partId, vehicles, problems, toolId } from '../web/jobs.js';

const close = (a, b, eps = 1e-4) => assert.ok(Math.abs(a - b) < eps, a + ' and ' + b);
const fail = (result, name) => assert.equal(problems[result]?.[0], name);
const fluids = [partId.oil, partId.coolant, partId.transOil, partId.brakeFluid];
function tick(sim, n = 1, dt = 0.1) {
  for (let i = 0; i < n; i++) advance(sim, dt);
}
function access(sim, p) {
  sim.require('SELECT', p);
  if (sim.s.blocked < 141) {
    const door = sim.s.blocked;
    sim.require('SELECT', door);
    sim.require('ASSIST', 1);
    sim.require('PULL');
    sim.require('SELECT', p);
  }
  sim.require('TOOL', toolId.lift);
  sim.require('LIFT', 2);
  sim.require('ASSIST', 1);
}
function drain(sim) {
  sim.require('TRANSFER');
  sim.require('VALVE', 0, 100);
  tick(sim, 45);
  assert.equal(sim.meter[133], 0);
  assert.equal(sim.meter[144], 0);
  sim.require('CLOSE_LINE');
  assert.equal(sim.s.current.state, 1);
  sim.require('ASSIST', 1);
  sim.require('TRANSFER');
  sim.observe();
}
function trim(sim, code = 3, n = 5) {
  sim.require('VALVE', code, n);
  tick(sim, 16);
  assert.equal(sim.meter[150], 1);
}
function fill(sim) {
  sim.require('VALVE', 1, 100);
  for (let i = 0; i < 125 && sim.meter[133] < 0.94; i++) advance(sim, 0.05);
  sim.require('VALVE', 1, 0);
  tick(sim, 4);
  if (!sim.meter[151]) trim(sim, 3, 3);
  assert.equal(sim.meter[151], 1);
}

test('the tablet and glove wait for flow to stop and each bleeder stroke to return', async () => {
  for (const id of fluids) {
    const sim = await game();
    const a = new Workshop(sim);
    sim.require('ACCEPT', 1, 0);
    access(sim, id);
    drain(sim);
    a.go('transfer');
    const m = sim.meter;
    const primary = () => a.model.items.find((i) => i.mood === 'primary')?.cmd;
    a.act('flow:1:100');
    for (let i = 0; i < 500 && m[133] < 0.97; i++) advance(sim, 1 / 72);
    a.act('flow:0:0');
    advance(sim, 1 / 72);
    a.feedback();
    assert.equal(m[150], 0);
    assert.equal(primary(), undefined);
    assert.equal(situation(a, {}).target, 'none');
    assert.match(transferReadout(m).status, /closing/i);
    if (m[139]) {
      a.fluid.acquire({ bolt: 224 }, 'pointer');
      assert.equal(a.saves.review, null);
      assert.equal(m[138], 0);
    }
    tick(sim, 3);
    a.feedback();
    assert.equal(m[151], 1);
    const level = m[133];
    for (let n = 1; n <= m[139]; n++) {
      assert.equal(primary(), 'bleed');
      assert.equal(situation(a, {}).ghost, 'press');
      a.act('bleed');
      tick(sim, 3);
      a.feedback();
      assert.ok(m[140] > 0);
      assert.equal(primary(), undefined);
      assert.equal(situation(a, {}).target, 'none');
      assert.match(transferReadout(m).status, /return/i);
      assert.ok(!a.model.items.some((i) => /pour|tilt/i.test(i.text)));
      // An early second touch cannot pump twice or spoil a clean order.
      a.fluid.acquire({ bolt: 224 }, 'pointer');
      assert.equal(a.saves.review, null);
      tick(sim, 2);
      a.feedback();
      assert.equal(m[138], n);
      assert.equal(m[133], level);
    }
    assert.equal(primary(), 'seal');
    assert.equal(situation(a, {}).id, 'fluid.seal');
    assert.ok(!a.model.items.some((i) => /pour|tilt/i.test(i.text)));
    a.act('seal');
    assert.equal(sim.s.current.health, 100);
  }
});

test('every reservoir can be drained, measured, purged and sealed across all 18 models', async () => {
  const sim = await game();
  const specs = new Set();
  let count = 0;
  for (const { id } of vehicles) {
    sim.require('ACCEPT', 1, id);
    for (const p of fluids) {
      if (!sim.s.parts[p].health) continue;
      count++;
      sim.require('CUSTOM_FAULT', p);
      access(sim, p);
      fail(sim.run('TRANSFER'), 'INSPECT');
      sim.require('TEST');
      sim.require('ASSIST', 1);
      sim.require('TRANSFER');
      sim.observe();
      const m = sim.meter;
      assert.equal(m[130], fluids.indexOf(p));
      assert.equal(m[131], 0);
      assert.ok(m[133] > 0.1 && m[133] < 0.8);
      assert.ok(m[132] >= 310 && m[132] < 15000);
      specs.add(m[132]);
      fail(sim.run('CLOSE_LINE'), 'DRAIN');
      fail(sim.run('VALVE', 1, 50), 'DRAIN');
      const level = m[133];
      sim.require('VALVE', 0, 100);
      tick(sim, 3);
      assert.ok(m[133] < level && m[133] > 0);
      close(m[133] + m[143], level);
      fail(sim.run('CLOSE_LINE'), 'FLOW');
      tick(sim, 40);
      close(m[143], level);
      sim.require('CLOSE_LINE');
      assert.equal(sim.s.current.state, 1);
      assert.equal(sim.s.missing > 0, true);
      sim.require('ASSIST', 1);
      sim.require('TRANSFER');
      sim.observe();
      assert.equal(m[131], 1);
      assert.equal(m[136], fluids.indexOf(p));
      fail(sim.run('CLOSE_LINE'), 'LOW');
      fill(sim);
      for (let k = 0; k < m[139]; k++) {
        fail(sim.run('CLOSE_LINE'), 'AIR');
        sim.require('BLEED');
        fail(sim.run('BLEED'), k + 1 === m[139] ? 'DONE' : 'BUSY_PUMP');
        tick(sim, 5);
        assert.equal(m[138], k + 1);
      }
      sim.require('CLOSE_LINE');
      assert.equal(sim.s.current.health, 100);
      assert.equal(sim.s.current.state, 0);
      assert.equal(sim.s.view, 0);
    }
    sim.require('ABANDON');
  }
  assert.equal(count, 66);
  assert.ok(specs.size > 23);
});

test('wrong fluid requires a full flush, an overfill needs trimming and crossing the band draws in air', async () => {
  const sim = await game();
  sim.require('ACCEPT', 1, 0);
  access(sim, partId.coolant);
  drain(sim);
  sim.require('CARTRIDGE', 3);
  sim.require('VALVE', 1, 100);
  tick(sim, 7);
  fail(sim.run('CARTRIDGE', 1), 'FLOW');
  sim.require('VALVE', 1, 0);
  tick(sim, 3);
  sim.require('CARTRIDGE', 1);
  assert.equal(sim.meter[137], 1);
  fail(sim.run('CLOSE_LINE'), 'MIX');
  sim.require('VALVE', 0, 100);
  tick(sim, 25);
  assert.equal(sim.meter[137], 0);
  sim.require('VALVE', 1, 100);
  tick(sim, 60);
  close(sim.meter[133], 1.18);
  fail(sim.run('CLOSE_LINE'), 'HIGH');
  for (let i = 0; i < 3; i++) trim(sim, 2);
  close(sim.meter[133], 1.03);
  sim.require('BLEED');
  tick(sim, 5);
  assert.equal(sim.meter[138], 1);
  trim(sim, 3, 2);
  assert.equal(sim.meter[138], 0);
  trim(sim, 2);
  close(sim.meter[133], 1.0);
  sim.require('BLEED');
  tick(sim, 5);
  sim.require('BLEED');
  tick(sim, 5);
  sim.require('CLOSE_LINE');
  assert.equal(sim.s.current.state, 0);
});

test('leaving before validation cancels the transfer, only a sealed drain persists and missing hardware blocks refilling', async () => {
  const sim = await game();
  sim.require('ACCEPT', 1, 0);
  sim.require('SELECT', partId.coolant);
  fail(sim.run('TRANSFER'), 'BLOCKED');
  sim.require('SELECT', partId.oil);
  fail(sim.run('TRANSFER'), 'LIFT');
  access(sim, partId.oil);
  sim.require('TRANSFER');
  sim.require('VALVE', 0, 100);
  tick(sim, 5);
  const saved = sim.save();
  assert.ok(sim.restore(saved));
  assert.equal(sim.s.view, 0);
  assert.equal(sim.s.current.state, 0);
  fail(sim.run('CLOSE_LINE'), 'INVALID');
  drain(sim);
  sim.require('VALVE', 1, 100);
  tick(sim, 10);
  assert.ok(sim.restore(sim.save()));
  assert.equal(sim.s.view, 0);
  assert.equal(sim.s.current.state, 1);
  sim.require('SELECT', partId.filter);
  sim.require('ASSIST', 1);
  sim.require('PULL');
  sim.require('SELECT', partId.oil);
  sim.require('ASSIST', 1);
  fail(sim.run('TRANSFER'), 'MOUNT');
  sim.require('SELECT', partId.filter);
  sim.require('ASSIST', 1);
  sim.require('SEAT');
  sim.require('SELECT', partId.oil);
  sim.require('ASSIST', 1);
  sim.require('TRANSFER');
  sim.observe();
  assert.equal(sim.meter[133], 0);
  sim.require('PARK');
  sim.require('SEAT');
  assert.equal(sim.s.missing, 0);
});
test('fluid flow and falling head are time-based across 30, 60 and 90 Hz', async () => {
  const sim = await game();
  sim.require('ACCEPT', 1, 7);
  access(sim, partId.oil);
  const read = [];
  for (const rate of [30, 60, 90]) {
    sim.require('TRANSFER');
    sim.require('VALVE', 0, 81);
    tick(sim, rate, 1 / rate);
    read.push(sim.meter[133]);
    sim.require('PARK');
  }
  assert.ok(read[0] > 0.51 && read[0] < 0.64);
  close(read[0], read[1], 0.004);
  close(read[0], read[2], 0.004);
});
