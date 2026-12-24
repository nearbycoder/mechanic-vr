import assert from 'node:assert/strict';
import test from 'node:test';
import { game, advance, verify } from './driver.mjs';
import { Camera } from '../web/graphics.js';
import * as abi from '../vendor/blood-xr/host/abi.js';
import { partId as id, toolId as t } from '../web/jobs.js';
const near = (a, b, epsilon = 0.001) => assert(Math.abs(a - b) < epsilon, a + ' differs from ' + b);
function eye(sim, vr = false, count = 1) {
  for (let i = 0; i < count; i++) {
    const b = sim.x.input;
    b.fill(0);
    new Camera().write(b, 1.6, i / 90, 1 / 90);
    if (vr) {
      b[abi.IN_MODE] = abi.MODE_VR;
      b[abi.IN_VIEW_COUNT] = 2;
      b.set([0, 1.25, 0, 0, 0, 0, 1], abi.IN_HEAD);
      b.copyWithin(abi.IN_VIEWS + abi.VIEW_STRIDE, abi.IN_VIEWS, abi.IN_VIEWS + abi.VIEW_STRIDE);
      b.fill(0, abi.IN_HANDS, abi.IN_HANDS + 2 * abi.HAND_STRIDE);
    }
    advance(sim, 1 / 90);
  }
}
test('camera projection and picking remain inverse after a wall-limited dolly zoom', () => {
  const cam = new Camera(),
    buf = new Float32Array(abi.IN_WORDS);
  cam.shift = -0.26;
  cam.lift = 0.04;
  cam.range = 7.61;
  for (let i = 0; i < 16; i++) {
    cam.yaw = (i * Math.PI) / 8;
    cam.write(buf, 1.6, 0, 0.01);
    assert(Math.abs(cam.eye[0]) < 4.83 && Math.abs(cam.eye[2]) < 5.15);
    const point = [0.4, 0.8, -1];
    const [x, y] = cam.project(point);
    const dir = cam.aim(x * 2 - 1, 1 - y * 2);
    const delta = point.map((n, i) => n - cam.eye[i]);
    for (let j = 0; j < 3; j++) near(dir[j], delta[j] / Math.hypot(...delta));
  }
});
test('bolts follow a translated, scaled vehicle and are pickable in world space', async () => {
  const sim = await game();
  sim.require('ACCEPT', 1, 0);
  sim.require('OPTIONS', 5);
  sim.require('PULL');
  sim.require('SELECT', id.battery);
  sim.require('VIEW', 1, 1);
  sim.require('TOOL', t.ratchet);
  for (const pose of [
    [0, 0, 0, 0, 1],
    [1.2, 0.4, -0.79, 0.45, 0.68],
    [-1, 0.7, 0.5, -1.18, 1.1],
  ]) {
    sim.pose(...pose);
    eye(sim);
    const m = sim.meter;
    assert.equal(m[23], 0);
    for (const b of [0, 1]) {
      const point = Array.from(m.subarray(24 + b * 3, 27 + b * 3));
      const normal = Array.from(m.subarray(20, 23));
      const picked = sim.probe(
        point.map((x, i) => x + 0.355 * normal[i]),
        normal.map((x) => -x),
      );
      assert.deepEqual(picked, { part: id.battery, bolt: b });
    }
  }
});
test('tabletop drive keeps the workshop still, with the same road physics and full-scale fallback', async () => {
  const sim = await game();
  sim.require('ACCEPT', 1, 0);
  verify(sim);
  sim.require('OPTIONS', 129);
  sim.require('DRIVE', 1);
  eye(sim, false);
  near(sim.meter[55], 1);
  eye(sim, true, 4);
  near(sim.meter[55], 0.071);
  near(sim.meter[60], 0.862);
  sim.require('FUEL', 81, 160, 0);
  eye(sim, true, 45);
  assert(sim.meter[3] > 1);
  assert(sim.meter[59] > 0);
  near(sim.meter[59], sim.meter[4] * 0.071);
  const distance = sim.meter[5];
  eye(sim, false, 2);
  near(sim.meter[55], 1);
  near(sim.meter[60], 0);
  assert(sim.meter[5] > distance);
  sim.require('PARK');
  eye(sim, true);
  near(sim.meter[55], 1);
});
