import test from 'node:test';
import assert from 'node:assert/strict';
import { game, advance } from './driver.mjs';
import { parts, partId, toolId, vehicles, instrument, reading, problems } from '../web/jobs.js';
const error = (code, word) => assert.equal(problems[code]?.[0], word);
const near = (a, b, tol = 0.001) => assert.ok(Math.abs(a - b) < tol, a + ' ≠ ' + b);
function wait(sim) {
  for (let i = 0; i < 4; i++) advance(sim, 0.1);
}
function probes(sim, black, red, range) {
  sim.require('RANGE', range);
  sim.require('PROBE', 0, black);
  sim.require('PROBE', 1, red);
  wait(sim);
  assert.equal(sim.meter[138], 1);
  return sim.meter[135];
}
test('individual test specifications separate every healthy and faulty fitted component', async (t) => {
  const sim = await game();
  let n = 0;
  const types = new Set();
  for (const v of vehicles) {
    sim.require('ACCEPT', 1, v.id);
    for (const p of parts.filter((p) => p.on(v))) {
      const { s } = sim;
      sim.require('SELECT', p.id);
      sim.require('TOOL', p.test);
      sim.require('TEST');
      const desc = v.name + ' ' + p.name;
      assert.ok(
        s.measured >= s.limitMin && s.measured <= s.limitMax,
        desc + ' ' + s.measured + ' ' + instrument(s).spec,
      );
      types.add(s.unitKind);
      if (!p.fault) continue;
      n++;
      sim.require('CUSTOM_FAULT', p.id);
      assert.equal(s.measured, 0);
      assert.equal(reading(s), '');
      sim.require('TEST');
      assert.ok(s.measured < s.limitMin || s.measured > s.limitMax, desc);
      assert.ok(!/NaN|undefined|Infinity/.test(reading(s)));
    }
    sim.require('ABANDON');
  }
  assert.equal(types.size, 12);
  t.diagnostic(n + ' fitted fault cases across ' + types.size + ' types of measurement');
});
test('all meter ranges on every compatible vehicle agree with the direct test and credit just one log', async (t) => {
  const sim = await game();
  let count = 0;
  for (const v of vehicles) {
    for (const bad of [false, true]) {
      sim.require('ACCEPT', 1, v.id);
      for (const p of parts.filter((p) => p.on(v) && p.test === toolId.meter)) {
        if (bad) sim.require('CUSTOM_FAULT', p.id);
        sim.require('METER', p.id);
        sim.observe();
        const { s, meter: m } = sim;
        const prior = s.tests;
        const expected = prior + Number(s.parts[p.id].known !== 1);
        error(sim.run('RECORD'), 'PROBES');
        const value = probes(sim, m[151], m[150], m[144]);
        assert.equal(m[137], p.id);
        assert.equal(m[142], 0, p.name + ' ' + problems[m[142]][1]);
        sim.require('RECORD');
        sim.observe();
        assert.equal(s.tests, expected);
        assert.equal(m[141], p.id);
        assert.equal(m[143], Number(bad));
        sim.require('RECORD');
        assert.equal(s.tests, expected);
        sim.require('PARK');
        sim.require('SELECT', p.id);
        assert.equal(s.current.known, 1);
        if (m[139]) assert.equal(reading(s), 'OL · Open circuit');
        else near(value, s.measured / 1000);
        near(m[145], s.limitMin / 1000);
        near(m[146], s.limitMax / 1000);
        if (bad) {
          // Fresh supply for the next isolated fault.
          sim.require('ABANDON');
          sim.require('ACCEPT', 1, v.id);
        }
        count++;
      }
      sim.require('ABANDON');
    }
  }
  t.diagnostic(count + ' live and isolated meter combinations');
});

test('trace power from the battery through a sound fuse and a resistive harness, then a second fault', async () => {
  const sim = await game();
  sim.require('ACCEPT', 1, 0);
  sim.require('CUSTOM_FAULT', partId.wiring);
  sim.require('METER', partId.starter);
  const m = sim.meter;
  const open = probes(sim, 1, 0, 0);
  assert.ok(open > 12.4);
  near(probes(sim, 0, 1, 0), -open);
  const loaded = probes(sim, 1, 0, 1);
  const drop1 = probes(sim, 3, 2, 1);
  const drop2 = probes(sim, 5, 4, 1);
  const voltage = probes(sim, 7, 6, 1);
  near(loaded, drop1 + drop2 + voltage);
  assert.ok(loaded < open && drop1 < 0.2 && drop2 > 3 && voltage < 10.5);
  assert.equal(m[140], 0);
  error(sim.run('RECORD'), 'RANGE');
  sim.require('LOAD_BANK', partId.alternator);
  wait(sim);
  error(sim.run('RECORD'), 'FEED');
  probes(sim, 5, 4, 3);
  assert.equal(m[149], 0);
  sim.require('RECORD');
  assert.equal(sim.s.parts[partId.wiring].known, 1);
  sim.require('PARK');
  sim.require('CUSTOM_FAULT', partId.fuse);
  sim.require('METER', partId.fuse);
  near(probes(sim, 1, 2, 1), open);
  near(probes(sim, 1, 3, 1), 0);
  near(probes(sim, 1, 5, 1), 0);
  near(probes(sim, 5, 4, 1), 0);
  probes(sim, 2, 3, 2);
  assert.equal(m[139], 1);
  sim.require('RECORD');
  assert.equal(sim.s.parts[partId.fuse].known, 1);
});
test('floating probes, wrong ranges, a shorted lead and a missing component cannot sign a diagnosis', async () => {
  const sim = await game();
  const { s, meter: m } = sim;
  sim.require('ACCEPT', 0, 0);
  error(sim.run('METER', partId.oil), 'MISSING');
  sim.require('METER', partId.battery);
  const before = s.tests;
  probes(sim, 1, 0, 2);
  error(sim.run('RECORD'), 'RANGE');
  assert.equal(m[139], 1);
  probes(sim, 1, 1, 3);
  assert.equal(m[149], 1);
  error(sim.run('RECORD'), 'RANGE');
  probes(sim, 0, 3, 1);
  error(sim.run('RECORD'), 'RANGE');
  sim.require('UNCLIP', 2);
  sim.observe();
  assert.equal(m[136], 0);
  sim.require('PROBE', 0, 1);
  sim.require('PROBE', 1, 0);
  sim.require('RANGE', 0);
  advance(sim, 0.15);
  error(sim.run('RECORD'), 'PROBES');
  assert.equal(s.tests, before);
  assert.ok(sim.restore(sim.save()));
  assert.equal(s.view, 0);
  assert.equal(s.tests, before);
  sim.require('METER', partId.battery);
  probes(sim, 1, 0, 0);
  sim.require('RECORD');
  assert.equal(s.tests, before + 1);
  assert.ok(sim.restore(sim.save()));
  assert.equal(s.parts[partId.battery].known, 1);
  sim.require('SELECT', partId.hood);
  sim.require('ASSIST', 1);
  sim.require('PULL');
  sim.require('SELECT', partId.battery);
  sim.require('ASSIST', 1);
  sim.require('REMOVE', 0);
  sim.require('METER', partId.battery);
  near(probes(sim, 1, 0, 0), 0);
  error(sim.run('RECORD'), 'OPEN');
  error(sim.run('PROBE', 2, 0), 'INVALID');
  error(sim.run('PROBE', 0, 8), 'INVALID');
  error(sim.run('RANGE', 4), 'INVALID');
  error(sim.run('LOAD_BANK', partId.cells), 'MISSING');
});

test('two moving leads have independent capture, dial detents and safe tracking loss', async () => {
  const sim = await game();
  sim.require('ACCEPT', 1, 1);
  sim.require('METER', partId.starter);
  const aim = (x, y) => sim.probe([x, y, 1], [0, 0, -1]);
  for (let i = 0; i < 8; i++) {
    const x = -0.063 + 0.196 * Math.floor(i / 2),
      y = i % 2 ? 1.282 : 1.512;
    assert.equal(aim(x, y).bolt, 229 + i);
  }
  for (let i = 0; i < 4; i++) {
    const angle = (i - 1.5) * 0.934;
    assert.equal(aim(-0.451 + 0.144 * Math.sin(angle), 1.332 + 0.144 * Math.cos(angle)).bolt, 239 + i);
  }
  assert.equal(aim(0.045, 1.092).bolt, 237);
  assert.equal(aim(0.418, 1.092).bolt, 238);
  const m = sim.meter;
  probes(sim, 3, 2, 3);
  assert.equal(m[133], partId.fuse);
  near(m[146], 0.03);
  sim.trace(0, 2, [0, 1.32, 0.221]);
  sim.trace(1, 1, [0, 1.543, 1.002], [0, 0, -1]);
  wait(sim);
  assert.deepEqual(Array.from(m.slice(152, 154)), [1, 1]);
  assert.equal(m[149], 0);
  error(sim.run('RECORD'), 'PROBES');
  sim.trace(0);
  sim.trace(1);
  wait(sim);
  assert.equal(m[149], 1);
  assert.equal(m[142], 0);
  assert.deepEqual(Array.from(m.slice(131, 133)), [3, 2]);
  sim.require('RANGE', 0);
  probes(sim, 1, 0, 0);
  assert.equal(m[133], partId.battery);
});
