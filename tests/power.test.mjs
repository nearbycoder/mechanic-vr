import test from 'node:test';
import assert from 'node:assert/strict';
import { game, advance } from './driver.mjs';
import { vehicles } from '../content/vehicles.mjs';
import { toolId } from '../content/tools.mjs';

async function motor(v) {
  const sim = await game();
  sim.require('ACCEPT', 1, v);
  sim.require('TOOL', toolId.dyno);
  sim.require('DYNO');
  advance(sim);
  return sim;
}

test('each model has bounded, continuous power at the shaft and its own full-load trace', async () => {
  const traces = new Set();
  for (let v = 0; v < vehicles.length; v++) {
    const sim = await motor(v),
      { meter: m, s } = sim;
    const samples = sim.curve();
    traces.add([...samples].join('/'));
    let peak = 0;
    for (let i = 0; i < 65; i++) {
      const speed = (m[9] * i) / 64,
        hp = samples[2 * i],
        nm = samples[2 * i + 1];
      assert.ok(hp >= 0 && hp <= s.hp * 1.00001 && nm >= 0);
      if (i > 0) assert.ok(Math.abs((hp * 7121) / speed - nm) < 0.001);
      peak = Math.max(hp, peak);
    }
    assert.ok(peak >= 0.992 * s.hp, v + ' should make rated power');
    assert.equal(m[1], 0);
    if ([6, 15].includes(v)) {
      assert.equal(m[0], 0);
      assert.ok(samples[1] > 200);
      assert.ok(Math.abs(samples[1] - samples[21]) < 0.001);
      assert.equal(samples[64], s.hp);
    } else {
      assert.ok(m[0] >= 700);
      assert.equal(samples[1], 0);
      assert.ok(samples[64] < s.hp);
    }
    sim.require('FUEL', 100, 100, 0);
    for (let j = 0; j < 85; j++) advance(sim, 1 / 30);
    assert.equal(m[13], 0, 'a limiter bounce must not certify the car');
    assert.ok(m[8] >= 0.99 * s.hp);
    assert.ok(m[20] > 0 && m[21] < m[22]);
    assert.ok(m[23] > 0.99);
    sim.require('FUEL', 75, 100, 0);
    for (let j = 0; j < 100 && !m[13]; j++) advance(sim, 1 / 30);
    assert.equal(m[13], 1);
    assert.equal(m[15], 0);
    assert.equal(s.maxHp, Math.round(m[8]));
    sim.require('PARK');
    assert.equal(s.verified, 1);
  }
  assert.equal(traces.size, vehicles.length);
});

test('operator console ray picks the entire lever, with clear space on each side', async () => {
  const sim = await motor(2);
  for (let i = 0; i <= 100; i++) {
    const pos = [-1.952 + 0.526 * (i / 100 - 0.5), 1.115, -1.139];
    for (const ray of [
      [0, -1, 0],
      [0, 0, -1],
      [0.59, -0.53, -0.72],
      [-0.4, -0.1, -0.87],
    ]) {
      const hit = sim.probe(
        pos.map((v, j) => v - ray[j] * 0.59),
        ray,
      );
      assert.equal(hit.bolt, i + 96);
    }
  }
  assert.equal(sim.probe([-2.35, 1.65, -1.139], [0, -1, 0]).bolt, 255);
  assert.equal(sim.probe([-1.952, 1.65, -1.139], [0, 1, 0]).bolt, 255);
  sim.require('PARK');
  assert.notEqual(sim.probe([-1.952, 1.65, -1.139], [0, -1, 0]).bolt, 146);
});
