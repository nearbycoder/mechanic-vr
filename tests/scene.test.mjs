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

async function serviceStation(id0, tool, vehicle = 0) {
  const { parts, prerequisites } = await import('../content/parts.mjs');
  const { Workshop } = await import('../web/controller.js');
  const sim = await game();
  const a = new Workshop(sim);
  a.init(new URLSearchParams('mode=1&vehicle=' + vehicle));
  sim.require('OPTIONS', 5);
  sim.require('TOOL', t.lift);
  sim.require('LIFT', 2);
  function remove(p) {
    if (sim.s.parts[p].state === 1) return;
    for (const q of prerequisites(parts[p], sim.s.car)) remove(q);
    sim.require('SELECT', p);
    for (let i = 0; i < sim.s.station; i++) {
      sim.require('ASSIST', 1);
      sim.require('REMOVE', i);
    }
    sim.require('ASSIST', 1);
    sim.require('PULL');
  }
  sim.require('CUSTOM_FAULT', id0);
  sim.require('SELECT', id0);
  sim.require('TOOL', parts[id0].test);
  sim.require('TEST');
  remove(id0);
  a.go(tool === t.meter ? 'wiring' : 'balance');
  eye(sim);
  const center = [...sim.meter.subarray(42, 45)];
  const ray = (at) => {
    const eye = [center[0] + 0.13, 1.549, center[2] + 0.828];
    const dir = at.map((n, i) => center[i] + n - eye[i]);
    const hit = sim.probe(eye, dir);
    assert.equal(hit.part, id0);
    return { eye, dir, hit };
  };
  return { a, ray };
}

test('physical jumper wires track a drag, reject a bad contact and support pinch, cancel and tap', async () => {
  const { pinIndex } = await import('../web/jobs.js');
  const { a, ray } = await serviceStation(id.wiring, t.meter);
  const socket = (i) => ray([i < 3 ? -0.177 : 0.177, 0.099 - (i % 3) * 0.111, 0.175]);
  for (let i = 0; i < 6; i++) assert.equal(socket(i).hit.bolt, 16 + i);
  function patch(i, right, abort = false) {
    assert(a.stageInput(socket(i).hit, 'pointer'));
    const { eye: from, dir, hit } = socket(3 + right);
    a.sim.patch(true, from, dir);
    eye(a.sim);
    a.release('pointer', abort, hit);
    assert.equal(a.cable, '');
  }
  patch(0, pinIndex(a.s, 0), true);
  assert.equal(a.s.current.pins, 0);
  patch(0, (pinIndex(a.s, 0) + 1) % 3);
  assert.equal(a.s.current.pins, 0);
  patch(0, pinIndex(a.s, 0));
  assert.equal(a.s.current.pins, 1);
  a.stageInput(socket(1).hit, 'xr1');
  a.release('xr1', false, socket(3 + pinIndex(a.s, 1)).hit);
  assert.equal(a.s.current.pins, 3);
  a.stageInput(socket(2).hit, 'tap');
  a.stageInput(socket(3 + pinIndex(a.s, 2)).hit, 'tap');
  assert.equal(a.s.parts[id.wiring].pins, 7);
  assert.equal(a.s.parts[id.wiring].health, 99);
  assert.equal(a.s.nextStep, 'SEAT');
});

test('the balancer accepts all eight rim positions from a world-space ray on either axle', async () => {
  for (const [vehicle, tire] of [
    [0, 101],
    [4, 110],
    [5, 119],
    [6, 128],
  ]) {
    const { a, ray } = await serviceStation(tire, t.balancer, vehicle);
    const { s } = a;
    const aim = (i) => {
      const theta = (i * Math.PI) / 4;
      const { hit } = ray([0.226 * Math.sin(theta), 0.226 * Math.cos(theta), 0.104]);
      assert.equal(hit.bolt, 8 + i);
      assert(a.stageInput(hit, 'xr0'));
      assert.equal(a.sector, i);
    };
    for (let i = 0; i < 8; i++) aim(i);
    aim(s.sector);
    a.act('balance');
    assert(!s.parts[tire].balanced);
    aim((s.sector + 4) % 8);
    while (a.weight < s.weight) a.act('weight:5');
    a.act('balance');
    assert(s.parts[tire].balanced);
    assert.equal(s.nextStep, 'SEAT');
  }
});

test('each labelled socket on the 3D rail equips the same size as the tablet', async () => {
  const { sockets } = await import('../content/tools.mjs');
  const { Workshop } = await import('../web/controller.js');
  const sim = await game();
  const a = new Workshop(sim);
  a.init(new URLSearchParams('mode=1&vehicle=0'));
  for (const tool of [t.ratchet, t.impact, t.torque]) {
    a.act('tool:' + tool);
    a.act('page:tools');
    a.act('view:10');
    eye(sim);
    for (const origin of [
      [0.13, 1.65, 1.21],
      [0, 1.61, 1.164],
    ]) {
      for (const [i, mm] of sockets.entries()) {
        const target = [(i - 5.5) * 0.069 + 0.037, 1.093, 0.205];
        const ray = target.map((x, k) => x - origin[k]);
        const hit = sim.probe(origin, ray);
        assert.equal(hit.bolt, 32 + i);
        assert(a.stageInput(hit, 'tap'));
        assert.equal(sim.s.socket, mm);
      }
    }
  }
});
