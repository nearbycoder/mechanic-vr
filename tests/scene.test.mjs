import assert from 'node:assert/strict';
import test from 'node:test';
import { game, advance, verify, work } from './driver.mjs';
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
test('a covered V12 skips the hidden valve springs and exposes each bank on demand', async () => {
  const sim = await game();
  const { x } = sim;
  function springs() {
    eye(sim);
    let n = 0;
    for (let d = 0; d < x.out[abi.OUT_DRAWS] * abi.DRAW_STRIDE; d += abi.DRAW_STRIDE) {
      if (x.draws[d + abi.DRAW_MESH] === 11) n += x.draws[d + abi.DRAW_COUNT]; // HELIX
    }
    return n;
  }
  sim.require('ACCEPT', 1, 7);
  sim.require('OPTIONS', 5);
  sim.require('PULL');
  sim.require('SELECT', id.battery);
  sim.require('VIEW', 1, 1);
  assert.equal(springs(), 4, 'only the suspension springs');
  assert.ok(x.out[abi.OUT_TRIANGLES] < 134000);
  for (const p of [id.valvesL, id.valvesR]) {
    sim.require('SELECT', p);
    assert.equal(springs(), 16, 'one selected bank');
    assert.equal(sim.meter[63], 1);
  }
  sim.require('SELECT', id.battery);
  sim.require('VIEW', 4, 1);
  assert.equal(springs(), 28, 'both banks in the exploded view');
  sim.require('VIEW', 1, 1);
  assert.equal(springs(), 4);
  for (const part of [id.ignition, id.coverR]) {
    sim.require('SELECT', part);
    sim.require('ASSIST', 1);
    for (let i = 0; i < sim.s.station; i++) sim.require('REMOVE', i);
    sim.require('ASSIST', 1);
    sim.require('PULL');
  }
  sim.require('SELECT', id.battery);
  assert.equal(springs(), 16, 'one bank open');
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

test('every driver station anchors to the calibrated eyes and releases to chase and tabletop', async () => {
  const sim = await game();
  for (let car = 0; car < 18; car++) {
    sim.require('ACCEPT', 1, car);
    verify(sim);
    sim.require('OPTIONS', 2049);
    sim.require('DRIVE', car % 2);
    eye(sim, true, 4);
    const m = sim.meter;
    for (let c = 0; c < 3; c++) near(m[114 + c], m[32 + c]);
    assert(m[122] - m[114] > 0.42 && m[116] - m[124] < 0.515, 'tablet clears the dash');
    sim.require('OPTIONS', 2049 | 128);
    eye(sim, true, 4);
    near(sim.meter[55], 0.071);
    near(sim.meter[115], 1.437);
    sim.require('OPTIONS', 1);
    eye(sim, true, 4);
    near(sim.meter[55], 1);
    near(sim.meter[116], 5.1);
    sim.require('PARK');
    sim.require('ABANDON');
  }
});

test('the visible accessory circuit follows battery state, loose terminals, fuses, harness and road brakes', async () => {
  const sim = await game();
  const check = (level) => {
    eye(sim, false, 2);
    assert.equal(sim.meter[128], level);
    assert.equal(sim.meter[129], sim.s.vehicle);
  };
  sim.require('ACCEPT', 1, 0);
  check(2);
  sim.require('PULL');
  sim.require('SELECT', id.battery);
  sim.require('ASSIST', 1);
  sim.require('REMOVE', 0);
  check(0);
  sim.require('TOOL', t.torque);
  sim.require('TIGHTEN', 0);
  check(2);
  sim.require('ABANDON');
  for (const [i, p] of [id.battery, id.fuse, id.wiring].entries()) {
    sim.require('ACCEPT', 1, [5, 6, 8][i]);
    sim.require('CUSTOM_FAULT', p);
    check(i === 0 ? 1 : 0);
    work(sim);
    check(2);
    sim.require('ABANDON');
  }
  sim.require('ACCEPT', 1, 7);
  verify(sim);
  sim.require('DRIVE');
  sim.require('FUEL', 80, 100, 0);
  check(2);
  sim.require('FUEL', 0, 100, 35);
  check(3);
  sim.require('FUEL', 0, 100, 0);
  check(2);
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

test('nine exact yard rays work in stereo and desktop, shutter masks and reservations survive reload', async () => {
  const { Workshop } = await import('../web/controller.js');
  const sim = await game();
  const a = new Workshop(sim);
  a.init(new URLSearchParams('mode=7'));
  assert.equal(a.page, 'lot');
  const { s } = sim;
  assert.equal(s.view, 12);
  assert.equal(s.active, 0);
  assert.equal(sim.quote(7, 3).lock, 97);
  let net = 0,
    inventory = 0;
  for (let i = 0; i < 9; i++) {
    eye(sim, i % 2 === 1);
    const from = [-0.012, 1.294, 3.377];
    const dir = [((i % 3) - 1) * 1.117, 1.827 - Math.floor(i / 3) * 0.671, 0.022].map((n, k) => n - from[k]);
    const hit = sim.probe(from, dir);
    assert.equal(hit.bolt, i + 64);
    assert(a.stageInput(hit, 'tap'));
    if (i >= 3) net -= 18;
    if (s.loot === 256) net += 95;
    if (s.loot < 141) inventory++;
    assert.equal(s.cash, 850 + net);
    assert.equal(s.findMask, (1 << (i + 1)) - 1);
    const after = sim.save();
    assert.notEqual(sim.run('SEARCH', i), 0);
    assert.deepEqual(sim.save(), after);
  }
  assert.equal(s.salvaged, inventory);
  assert.equal(s.yardKeys, 1);
  const project = sim.quote(7, 3);
  assert.equal(project.vehicle, s.yardProject);
  assert.equal(project.fee, s.yardPrice);
  assert.equal(project.lock, 0);
  assert(sim.restore(sim.save()));
  a.act('day');
  assert.equal(s.findMask, 0);
  assert.equal(s.yardProject, project.vehicle);
  assert.equal(s.yardPrice, project.fee);
  a.act('offer:3');
  eye(sim);
  assert.equal(s.view, 0);
  assert.equal(a.preview.car.id, project.vehicle);
  assert.equal(a.preview.view, 11);
  assert.equal(sim.probe([0, 1.12, 4.13], [0, 0, -1]).part, 255);
  a.act('accept');
  assert.equal(a.s.mode, 7);
  assert.equal(a.s.yardProject, 255);
  assert.equal(a.s.costs, project.fee);
  assert.equal(a.preview, null);
  eye(sim, true);
  const { work } = await import('./driver.mjs');
  work(sim, true);
  verify(sim);
  sim.require('FINISH', 1);
  assert.equal(s.fleet[project.vehicle].acquired, 3);
  assert(sim.restore(sim.save()));
});
test('shopping and project previews leave a customer repair and its exact fasteners in place', async () => {
  const { Workshop } = await import('../web/controller.js');
  const sim = await game();
  const a = new Workshop(sim);
  a.init();
  for (const command of ['SCAN', 'PULL', 'TEST', 'REMOVE']) {
    a.act('service:' + command);
    a.progress(a.stroke.start + 2000);
  }
  assert.equal(a.s.current.loose, 1);
  a.go('lot');
  eye(sim);
  a.act('search:1');
  a.go('service');
  assert.equal(a.s.current.loose, 1);
  assert.equal(a.s.nextBolt, 1);
  const saved = sim.save();
  for (const i of [6, 7, 5, 4, 2, 8, 17]) {
    a.act('mode:1');
    a.act('offer:' + i);
    eye(sim);
    assert.equal(a.preview.car.id, i);
    assert.equal(a.s.vehicle, 0);
    a.go('service');
    eye(sim);
    assert.equal(a.preview, null);
    assert.deepEqual(sim.save(), saved);
  }
});

test('a controller can touch a bolt or carry a part with its ray pointed away, and leaving XR clears the grip', async () => {
  const sim = await game();
  sim.require('ACCEPT', 1, 0);
  // The laser controls, which a player can still choose.
  sim.require('OPTIONS', 4096 | sim.s.settings);
  sim.require('SELECT', 0);
  sim.require('PULL');
  sim.require('SELECT', id.battery);
  sim.require('ASSIST', 1);
  sim.require('VIEW', 1, 1);
  eye(sim, true, 35);
  const x = sim.x,
    m = sim.meter;
  const off = abi.IN_HANDS + abi.HAND_STRIDE;
  const b = x.input;
  const camera = b.slice(0, abi.IN_HANDS);
  const pose = (pt, grab = 0, n = 7) => {
    for (let i = 0; i < n; i++) {
      b.set(camera);
      b.set([0, 1.25, 0, 0, 0, 0, 1], abi.IN_HEAD);
      const room = pt.map((v, i) => v - m[114 + i] + (i === 1 ? 1.25 : 0));
      b[off + abi.HAND_KIND] = abi.HAND_CONTROLLER;
      b[off + abi.HAND_TRACKED] = abi.TRACKED_GRIP | abi.TRACKED_AIM;
      b.set([...room, 0, 0, 0, 1], off + abi.HAND_GRIP);
      // Deliberately face away from the part.
      b.set([...room, 0, 1, 0, 0], off + abi.HAND_AIM);
      b[off + abi.HAND_SQUEEZE] = grab;
      advance(sim, 1 / 90);
    }
  };
  for (const bolt of [0, 1]) {
    pose([...m.slice(24 + bolt * 3, 27 + bolt * 3)]);
    assert.equal(m[126], 1);
    assert.equal(m[90], id.battery);
    assert.equal(m[91], bolt);
    sim.require('REMOVE', bolt);
    b.set([0, 1.25, 0, 0, 0, 0, 1], abi.IN_HEAD);
    advance(sim, 1 / 90);
  }
  sim.require('ASSIST', 1);
  const start = [...m.slice(16, 19)];
  pose(start);
  pose(start, 1);
  assert.equal(m[110], 1);
  const at = [...start];
  at[1] += 0.12;
  pose(at, 1, 12);
  near(m[17], at[1], 0.013);
  eye(sim, false, 3);
  near(m[17], start[1], 0.002);
  assert.equal(sim.s.current.state, 0);
  eye(sim, true, 6);
  assert.equal(m[110], 0);
  assert.equal(m[126], 0);
});

test('world-space bodywork contacts match the finish shader on every vehicle', async () => {
  const sim = await game();
  for (let v = 0; v < 18; v++) {
    sim.require('ACCEPT', 1, v);
    sim.require('OPTIONS', 5);
    sim.require('TOOL', t.lift);
    sim.require('LIFT', 2);
    for (const p of [id.rail, id.detail, id.finish, id.finish]) {
      sim.require('SELECT', p);
      sim.require('ASSIST', 1);
      sim.require('VIEW', 13);
      eye(sim);
      const n = p === id.detail ? [0, 0, 1] : [1, 0, 0];
      for (let i = 0; i < 8; i++) {
        const at = Array.from(sim.meter.subarray(16 + 3 * i, 19 + 3 * i));
        const h = sim.probe(
          at.map((x, j) => x + n[j] * 1.46),
          n.map((x) => -x),
        );
        assert.deepEqual(h, { part: p, bolt: 80 + i }, 'vehicle ' + v + ' component ' + p + ' sector ' + i);
        sim.require('BRUSH', i);
        eye(sim);
        if (p === id.finish && i < 7) {
          const [x, z, bias, mask] = sim.x.env.slice(abi.ENV_SURFACE, abi.ENV_SURFACE + 4);
          near((1 - (x * at[0] + z * at[2] + bias)) * 4, i + 0.5);
          assert.equal(mask, (1 << (1 + i)) - 1 + (sim.s.finish ? 256 : 0));
        }
      }
      assert.equal(sim.s.view, 0);
    }
    assert.equal(sim.x.env[abi.ENV_SURFACE + 3], 0);
    sim.require('ABANDON');
  }
});

test('all fitted wheel bolts stay pickable when changing the factory center, offsetting the lift and rotating the car', async () => {
  const sim = await game();
  for (let vehicle = 0; vehicle < 18; vehicle++) {
    sim.require('ACCEPT', 1, vehicle);
    sim.require('OPTIONS', 5);
    sim.require('TOOL', t.lift);
    sim.require('LIFT', 2);
    for (let style = 0; style < 4; style++) {
      sim.require('WHEEL_STYLE', style);
      sim.pose(0.31, 0.23, -0.16, 0.32 * style, 0.68 + 0.084 * style);
      for (const part of [id.wheelFL, id.wheelFR, id.wheelRL, id.wheelRR]) {
        if (!sim.s.parts[part]?.health) continue;
        sim.require('SELECT', part);
        sim.require('VIEW', 2, 1);
        sim.require('ASSIST', 1);
        eye(sim, false, 2);
        const m = sim.meter;
        assert.equal(m[23], 0);
        assert(sim.s.station > 0);
        for (let bolt = 0; bolt < sim.s.station; bolt++) {
          const normal = Array.from(m.slice(20, 23)),
            pos = Array.from(m.slice(24 + 3 * bolt, 27 + 3 * bolt));
          const pick = sim.probe(
            pos.map((p, i) => p + normal[i] * 0.36),
            normal.map((x) => -x),
          );
          assert.deepEqual(pick, { part, bolt }, [vehicle, style, part, bolt].join('/'));
        }
      }
    }
    sim.require('ABANDON');
  }
});

test('the real socket turns on a fixed seat, ratchet return preserves thread travel, torque builds on refit', async () => {
  const sim = await game();
  sim.require('ACCEPT', 1, 0);
  sim.require('OPTIONS', 1029);
  sim.require('PULL');
  sim.require('SELECT', id.battery);
  sim.require('ASSIST', 1);
  sim.require('VIEW', 1, 1);
  sim.pose(0.31, 0.18, -0.66, 0.82, 0.66);
  eye(sim);
  const m = sim.meter;
  const seat = [...m.subarray(24, 27)];
  const normal = [...m.subarray(20, 23)];
  const stroke = (step, angle, share = 1) => {
    // Once the bolt is free the handle catches up with the hand.
    let f = sim.effort(step, 0, angle);
    for (let i = 0; share === 1 && i < 16; i++) f = sim.effort(step, 0, angle);
    sim.stroke(Math.max(0.001, f), 0);
    eye(sim);
    assert.equal(m[130], 0);
    near(m[134], angle * share);
    assert.deepEqual([...m.slice(24, 27)], seat);
    assert.deepEqual([...m.slice(138, 141)], seat);
    for (let i = 0; i < 3; i++) near(m[141 + i], m[144 + i], 1e-6);
    return f;
  };
  // Seized: the handle barely follows, and the thread does not move.
  assert.equal(stroke('REMOVE', -0.334, 0.13), 0);
  near(m[132], 0);
  assert(stroke('REMOVE', -0.1, 0.13) < 0.1);
  assert(m[266] > 0.6 && m[266] < 1);
  assert.equal(m[267], 0);
  assert(stroke('REMOVE', 0.23) > 0.35);
  assert(m[267] > 0);
  const rise = m[132],
    spin = m[133],
    handle = m.slice(147, 150);
  assert(rise > 0.003 && spin > 4);
  near(m[135], 0.3, 0.1);
  for (let i = 0; i < 3; i++) near(m[141 + i], seat[i] + normal[i] * rise);
  stroke('REMOVE', -0.21);
  near(m[132], rise);
  near(m[133], spin);
  assert.notDeepEqual(m.slice(147, 150), handle);
  sim.stroke();
  eye(sim);
  assert.equal(m[130], 255);
  assert.equal(sim.s.current.loose, 0);
  sim.require('SETTING', 30, 8);
  stroke('REMOVE', 0.75);
  near(m[132], 0);
  assert.notEqual(m[137], 0);
  sim.stroke();
  sim.require('ASSIST', 1);
  for (const i of [0, 1]) sim.require('REMOVE', i);
  sim.require('ASSIST', 1);
  sim.require('PULL');
  sim.require('SEAT');
  sim.require('ASSIST', 1);
  assert.equal(sim.s.tool, t.torque);
  stroke('TIGHTEN', 0);
  const height = m[132];
  assert(height > rise && m[131] === 1);
  stroke('TIGHTEN', -0.46);
  assert(m[132] < height && m[135] < 1);
  stroke('TIGHTEN', -0.76);
  assert(m[132] === 0 && m[135] > 2 && m[135] < 8);
  stroke('TIGHTEN', -1.12);
  near(m[135], 8);
  sim.require('TIGHTEN', 0);
  eye(sim);
  assert.equal(m[130], 255);
  assert.equal(sim.s.current.loose, 2);
});
test('a socket can contact a bolt while the controller ray misses, and a free tool falls out of the hand', async () => {
  const sim = await game();
  sim.require('ACCEPT', 1, 0);
  sim.require('OPTIONS', 1029 | 4096);
  sim.require('PULL');
  sim.require('SELECT', id.battery);
  sim.require('ASSIST', 1);
  sim.require('VIEW', 1, 1);
  eye(sim, true, 40);
  const m = sim.meter,
    b = sim.x.input;
  const camera = b.slice(0, abi.IN_HANDS),
    off = abi.IN_HANDS + abi.HAND_STRIDE;
  const move = (point, grip, ticks = 14, trigger = 0) => {
    for (let i = 0; i < ticks; i++) {
      b.set(camera);
      b.set([0, 1.25, 0, 0, 0, 0, 1], abi.IN_HEAD);
      const room = point.map((v, i) => v - m[114 + i] + (i === 1 ? 1.25 : 0));
      b[off + abi.HAND_KIND] = abi.HAND_CONTROLLER;
      b[off + abi.HAND_TRACKED] = abi.TRACKED_GRIP | abi.TRACKED_AIM;
      b.set([...room, 0, 0, 0, 1], off + abi.HAND_GRIP);
      b.set([...room, 0, 1, 0, 0], off + abi.HAND_AIM);
      b[off + abi.HAND_SQUEEZE] = grip;
      b[off + abi.HAND_TRIGGER] = trigger;
      advance(sim, 1 / 90);
    }
  };
  const mark = [...m.slice(24, 27)],
    point = [mark[0], mark[1] + 0.073, mark[2] + 0.209];
  move(point, 0);
  assert(m[91] > 5);
  move(point, 1, 32);
  assert.equal(m[151], 1);
  assert.deepEqual([...m.slice(90, 92)], [id.battery, 0]);
  assert.equal(m[126], 1);
  for (let i = 0; i < 3; i++) {
    near(m[144 + i], mark[i], 0.005);
    near(m[147 + i], point[i], 0.005);
  }
  // The controller stays unrotated. A circular movement alone can work
  // the engaged handle, including its return without loosening the bolt.
  move(point, 1, 5, 1);
  assert.equal(m[152], 1);
  const swing = (rad) => {
    const at = [mark[0] + Math.sin(rad) * 0.209, point[1] + 0.116, mark[2] + Math.cos(rad) * 0.209];
    move(at, 1, 7, 1);
    near(m[99], rad, 0.011);
    let progress = 0;
    for (let i = 0; i < 16; i++) progress = sim.effort('REMOVE', 0, m[99]);
    sim.stroke(progress, 0);
    move(at, 1, 7, 1);
    near(m[153], 0.116);
    near(m[147], at[0], 0.003);
    near(m[149], at[2], 0.003);
    return progress;
  };
  const fraction = swing(0.72);
  assert(fraction > 0.45 && fraction < 0.61);
  near(swing(0.13), fraction);
  sim.stroke();
  move(point, 1, 4);
  assert.equal(m[152], 0);
  assert.equal(sim.s.current.loose, 0);
  move(point, 0, 67);
  assert.equal(m[151], 255);
  assert(m[150] > 1);
  assert(m[148] < 0.21);
  assert(m[51] > 0);
  move(point, 0, 187);
  assert.equal(m[150], 0);
  for (const tool of [t.impact, t.pliers, t.washer, t.driver, t.meter, t.torque, t.ratchet]) {
    sim.require('TOOL', tool);
    move(point, 1, 9);
    assert.equal(m[151], 1);
    for (let i = 0; i < 3; i++) near(m[147 + i], point[i], 0.002);
    move(point, 0, 2);
  }
});
