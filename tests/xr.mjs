import { readFileSync, mkdirSync } from 'node:fs';
import assert from 'node:assert/strict';
import { chromiumTest } from './chrome.mjs';
const iwer = readFileSync('node_modules/iwer/build/iwer.min.js', 'utf8');
mkdirSync('.work/shots', { recursive: true });

// Only the input device is synthetic. The game loads its unmodified build
// and requests the session, reference spaces and WebGL layer itself.
const start = (device) =>
  iwer +
  `;
  window.isHand=${device === 'android'};
  const profile=window.isHand?{
    name:'Android XR',supportedSessionModes:['inline','immersive-vr','immersive-ar'],
    supportedFeatures:['viewer','local','local-floor','hand-tracking','layers','unbounded'],
    internalNominalFrameRate:72,supportedFrameRates:[],isSystemKeyboardSupported:true,
    interactionMode:'world-space',environmentBlendModes:{'immersive-vr':'opaque','immersive-ar':'alpha-blend'},
    userAgent:'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/150.0.0.0 Safari/537.36'
  }: ${device === 'quest3s'} ? {...IWER.metaQuest3, name:'Meta Quest 3S', userAgent:IWER.metaQuest3.userAgent.replace('Quest 3','Quest 3S'),internalNominalFrameRate:72}:IWER.metaQuest3;
  window.headset=new IWER.XRDevice(profile);
  headset.installRuntime({forceInstall:true});
  headset.position.set(0,1.25,0);
  if(isHand){
    headset.primaryInputMode='hand';
    for(const prop of ['frameRate','supportedFrameRates','updateTargetFrameRate'])delete XRSession.prototype[prop];
    Object.defineProperty(navigator,'userAgentData',{value:{getHighEntropyValues:async()=>({formFactors:['XR']})},configurable:true});
    for(const h of ['left','right'])headset.hands[h].inputSource.profiles.splice(0,9,'generic-hand-select-grasp','generic-hand-select','generic-hand');
  }
  window.leftHand=isHand?headset.hands.left:headset.controllers.left;
  window.rightHand=isHand?headset.hands.right:headset.controllers.right;
  leftHand.position.set(-.3,1.135,-.234);rightHand.position.set(.226,1.16,-.305);
`;

async function interact(page, cmd) {
  const data = await page.evaluate(async (cmd) => {
    const t = window.pad,
      sim = t.a.sim;
    const rect = t.targets.find((x) => x.cmd === cmd);
    if (!rect) return { error: 'Missing action', list: t.targets.map((t) => t.cmd) };
    const u = (rect.x + rect.w * 0.5) / 720,
      v = (rect.y + rect.h * 0.5) / 802;
    const frame = () => new Promise((resolve) => headset.activeSession.requestAnimationFrame(resolve));
    const h = leftHand;
    const m = sim.meter;
    const off = 64;
    // Aim an unrotated ray at the selected physical spot on the display.
    const y = (0.5 - v) * 0.631,
      x = (u - 0.5) * 0.566;
    const angle = sim.s.view === 7 && sim.s.settings & 2048 && !(sim.s.settings & 128) ? -0.82 : 0.468;
    let px = m[122] - m[114] + x * Math.cos(angle) - Math.sin(angle) * Math.sin(0.146) * y;
    let py = m[123] - m[115] + 1.25 + y * Math.cos(0.146);
    h.position.set(px, py, -0.272);
    const loop = async (n) => {
      for (let j = 0; j < n; j++) await frame();
    };
    await loop(12);
    for (let j = 0; j < 6 && t.hit(m[off], m[off + 1]) !== cmd; j++) {
      if (m[off] < 0) break;
      px += (u - m[off]) * 0.48;
      py += (m[off + 1] - v) * 0.59;
      h.position.set(px, py, -0.272);
      await loop(8);
    }
    const hover = t.hit(m[off], m[off + 1]);
    if (hover !== cmd)
      return {
        error: 'Ray missed',
        hover,
        uv: [m[off], m[off + 1]],
        wanted: [u, v],
        reading: Array.from(m.slice(64, 88)),
      };
    if (isHand) h.updatePinchValue(1);
    else h.updateButtonValue('trigger', 1);
    await loop(7);
    if (isHand) h.updatePinchValue(0);
    else h.updateButtonValue('trigger', 0);
    await loop(7);
    return { hover, held: m[off + 5], next: sim.s.nextStep, tool: sim.s.tool };
  }, cmd);
  assert.equal(data.error, undefined, JSON.stringify(data));
  return data;
}

async function physicalFinish(page) {
  await interact(page, 'page:build');
  for (const action of ['SAND', 'SPRAY']) {
    if (!(await page.evaluate(() => pad.targets.some((t) => t.cmd === 'surface:finish'))))
      await interact(page, '@next');
    await interact(page, 'surface:finish');
    await page.waitForFunction(() => pad.a.s.view === 13 && pad.a.sim.meter[117] < -0.94);
    const result = await page.evaluate(async () => {
      const { s, sim } = pad.a,
        m = sim.meter;
      const wait = async (n = 6) => {
        for (let i = 0; i < n; i++) await new Promise((r) => headset.activeSession.requestAnimationFrame(r));
      };
      rightHand.updateButtonValue('a-button', 1);
      await wait();
      rightHand.updateButtonValue('a-button', 0);
      await wait();
      const marks = [],
        inputs = [],
        step = s.manualStep;
      const origin = [0.126, 1.164, -0.192];
      rightHand.position.set(...origin);
      for (let i = 0; i < 8; i++) {
        const [dx, dy, dz] = [0, 1, 2].map((k) => m[16 + 3 * i + k] - m[114 + k]);
        const delta = [-dz - origin[0], dy - origin[1] + 1.25, dx - origin[2]];
        const [x, y, z] = delta.map((d) => d / Math.hypot(...delta));
        const r = Math.hypot(x, y, 1 - z);
        rightHand.quaternion.set(y / r, -x / r, 0, (1 - z) / r);
        if (i === 0) {
          await wait(10);
          rightHand.updateButtonValue('trigger', 1);
        }
        await wait(6);
        marks.push(s.surfaceBits);
        inputs.push([m[90], m[91]]);
      }
      rightHand.updateButtonValue('trigger', 0);
      await wait(6);
      rightHand.quaternion.set(0, 0, 0, 1);
      rightHand.updateButtonValue('b-button', 1);
      await wait();
      rightHand.updateButtonValue('b-button', 0);
      await wait();
      return { step, marks, inputs, view: s.view, head: [...m.slice(114, 120)] };
    });
    assert.equal(result.step, action);
    assert.deepEqual(result.marks, [1, 3, 7, 15, 31, 63, 127, 0], JSON.stringify(result));
    assert.equal(result.view, 0);
  }
  assert.equal(await page.evaluate(() => pad.a.s.sprayed), 1);
  await interact(page, 'page:service');
  console.log('Completed two full controller sweeps on the car body');
}

// Drive the Quest-style controllers from their public poses alone. Project
// the target from a measured world position into the current reference space.
async function directRepair(page) {
  await interact(page, 'page:options');
  await interact(page, 'toggle:10');
  await interact(page, 'page:service');
  await page.evaluate(() => leftHand.updateButtonValue('x-button', 1));
  await page.waitForTimeout(220);
  await page.evaluate(() => leftHand.updateButtonValue('x-button', 0));
  await page.waitForTimeout(260);
  await page.evaluate(() => rightHand.updateButtonValue('a-button', 1));
  await page.waitForFunction(() => pad.a.sim.meter[112] === 0);
  await page.evaluate(() => rightHand.updateButtonValue('a-button', 0));
  const aim = async (bolt, angle = 0, travel = 0, button = null, wait = 7) => {
    const result = await page.evaluate(
      async ({ bolt, angle, travel, button, wait }) => {
        const { s, sim } = pad.a,
          m = sim.meter;
        const index = bolt === null ? 16 : 24 + bolt * 3;
        const target = [...m.slice(index, index + 3)];
        const origin = [0.129, 1.109, -0.209];
        const diff = target.map((value, i) => value - m[i + 114] - origin[i] + (i === 1 ? 1.25 : 0));
        const len = Math.hypot(...diff);
        const [dx, dy, dz] = diff.map((n) => n / len);
        const mag = Math.hypot(dy, dx, 1 - dz);
        const x = dy / mag,
          y = -dx / mag,
          w = (1 - dz) / mag;
        const sn = Math.sin(angle * 0.5),
          cs = Math.cos(angle * 0.5);
        rightHand.position.set(origin[0], origin[1] + travel, origin[2]);
        rightHand.quaternion.set(x * cs + y * sn, y * cs - x * sn, w * sn, w * cs);
        if (button) rightHand.updateButtonValue(...button);
        for (let i = 0; i < wait; i++)
          await new Promise((r) => headset.activeSession.requestAnimationFrame(r));
        return {
          part: m[90],
          bolt: m[91],
          angle: m[99],
          distance: m[98],
          holding: m[110],
          loose: s.parts[2].loose,
          state: s.parts[2].state,
          progress: pad.a.stroke?.progress,
          physical: pad.a.stroke?.physical,
          rise: m[132],
          swing: m[134],
          load: m[135],
          next: s.nextStep,
          head: [...m.slice(114, 120)],
          target,
          ray: [...m.slice(106, 109)],
        };
      },
      { bolt, angle, travel, button, wait },
    );
    return result;
  };
  for (const bolt of [0, 1]) {
    let r = await aim(bolt, 0, 0, null, 15);
    assert.deepEqual([r.part, r.bolt], [2, bolt], JSON.stringify(r));
    r = await aim(bolt, 0, 0, ['trigger', 1]);
    assert.equal(r.physical, true, JSON.stringify(r));
    if (!bolt) {
      r = await aim(bolt, -0.43, 0, null, 10);
      assert.equal(r.loose, 0, JSON.stringify(r));
      assert(r.progress < 0.1, JSON.stringify(r));
      // Losing tracking aborts this hold. A fresh grip starts from zero.
      await page.evaluate(() => {
        rightHand.connected = false;
      });
      await page.waitForFunction(() => !pad.a.stroke);
      assert.equal(await page.evaluate(() => pad.a.s.parts[2].loose), 0);
      await page.evaluate(() => {
        rightHand.updateButtonValue('trigger', 0);
        rightHand.connected = true;
      });
      await aim(bolt, 0, 0, null, 14);
      await aim(bolt, 0, 0, ['trigger', 1]);
    }
    r = await aim(bolt, 0.6);
    assert(r.progress > 0.22 && r.progress < 0.78, JSON.stringify(r));
    assert(r.rise > 0.006 && Math.abs(r.swing - 0.6) < 0.038, JSON.stringify(r));
    if (!bolt) {
      await page.screenshot({ path: '.work/shots/quest3s-ratchet.png' });
      await page.waitForTimeout(820);
      assert.equal(await page.evaluate(() => pad.a.s.current.loose), 0);
    }
    const beforeReturn = r.rise;
    r = await aim(bolt, 0.09);
    assert(Math.abs(beforeReturn - r.rise) < 0.0003, JSON.stringify(r));
    assert(r.progress >= 0.39 && r.progress < 0.8, JSON.stringify(r));
    r = await aim(bolt, 0.945, 0, null, 13);
    assert.equal(r.loose, bolt === 0 ? 1 : 3, JSON.stringify(r));
    await aim(bolt, 0.945, 0, ['trigger', 0]);
  }
  let r = await aim(null, 0, 0, null, 12);
  assert.equal(r.part, 2, JSON.stringify(r));
  r = await aim(null, 0, 0, ['squeeze', 1]);
  assert.equal(r.holding, 1, JSON.stringify(r));
  r = await aim(null, 0, 0.052);
  assert(r.progress > 0.2 && r.progress < 0.9, JSON.stringify(r));
  await page.screenshot({ path: '.work/shots/quest3s-pull.png' });
  r = await aim(null, 0, 0.138, null, 12);
  assert.equal(r.state, 1, JSON.stringify(r));
  await page.evaluate(() => rightHand.updateButtonValue('squeeze', 0));
  await page.waitForFunction(() => pad.a.sim.meter[110] === 0);
  // The workbench lets us examine an old component with no implicit order.
  await page.waitForFunction(() => pad.a.sim.meter[56] > 0.99);
  const cash = await page.evaluate(() => pad.a.s.cash);
  await aim(null, 0, 0, null, 12);
  r = await aim(null, 0, 0, ['squeeze', 1]);
  assert.equal(r.holding, 1, JSON.stringify(r));
  r = await aim(null, 0.48, 0.088, null, 12);
  assert.equal(r.progress, undefined, JSON.stringify(r));
  await aim(null, 0.48, 0.088, ['squeeze', 0]);
  assert.equal(await page.evaluate(() => pad.a.s.cash), cash);
  await interact(page, 'service:REPLACE');
  await page.waitForFunction(() => pad.a.s.current.health === 100);
  await aim(null, 0, 0, null, 12);
  r = await aim(null, 0, 0, ['squeeze', 1]);
  assert.equal(r.holding, 1, JSON.stringify(r));
  r = await aim(null, 0, -0.14, null, 10);
  assert.equal(r.state, 2, JSON.stringify(r));
  await page.evaluate(() => rightHand.updateButtonValue('squeeze', 0));
  await page.waitForFunction(() => pad.a.sim.meter[56] < 0.001);
  await page.evaluate(() => leftHand.updateButtonValue('x-button', 1));
  await page.waitForTimeout(220);
  await page.evaluate(() => leftHand.updateButtonValue('x-button', 0));
  await page.waitForTimeout(250);
  for (const bolt of [0, 1]) {
    r = await aim(bolt, 0, 0, null, 15);
    assert.deepEqual([r.part, r.bolt], [2, bolt], JSON.stringify(r));
    await aim(bolt, 0, 0, ['trigger', 1]);
    r = await aim(bolt, 0.31);
    assert(r.progress < 0.09, JSON.stringify(r));
    r = await aim(bolt, -0.416);
    assert(r.load > 1 && r.load < 8 && r.rise < 0.0001, JSON.stringify(r));
    if (!bolt) await page.screenshot({ path: '.work/shots/quest3s-torque.png' });
    r = await aim(bolt, -1.03, 0, null, 12);
    assert.equal(r.loose, bolt ? 0 : 2, JSON.stringify(r));
    await aim(bolt, -1.03, 0, ['trigger', 0]);
  }
  assert.equal(await page.evaluate(() => pad.a.s.cash), cash - 95);
  console.log(
    'Physical ratchet, tracking loss, grip inspection, replacement, refitting and clockwise torque passed',
  );
}

async function meterRepair(page) {
  const press = async (cmd) => {
    for (let k = 0; k < 4; k++) {
      const list = await page.evaluate(() => pad.targets.map((t) => t.cmd));
      if (list.includes(cmd)) break;
      if (!list.includes('@next')) break;
      await interact(page, '@next');
    }
    await page.waitForFunction((cmd) => pad.targets.some((t) => t.cmd === cmd), cmd);
    return interact(page, cmd);
  };
  await press('meter:2');
  await page.waitForFunction(() => pad.a.s.view === 16 && Math.abs(pad.a.sim.meter[114] - 0.036) < 0.018);
  const result = await page.evaluate(async () => {
    const m = pad.a.sim.meter;
    const wait = async (n = 5) => {
      for (let k = 0; k < n; k++) await new Promise((r) => headset.activeSession.requestAnimationFrame(r));
    };
    const pose = (h, x, y, z) => h.position.set(x - m[114], y + 1.25 - m[115], z - m[116]);
    await wait(10);
    const hands = [leftHand, rightHand];
    for (let i = 0; i < 2; i++) {
      const h = hands[i];
      h.quaternion.set(0, 0, 0, 1);
      pose(h, 0.045 + 0.373 * i, 1.102, 0.27);
    }
    await wait(8);
    const start = [m[67], m[91], m[125], m[126]];
    for (const h of hands) h.updateButtonValue('squeeze', 1);
    await wait();
    const held = pad.a.probes.held.size;
    for (let k = 0; k <= 9; k++) {
      const t = k / 9;
      pose(leftHand, 0.045 - 0.108 * t, 1.108 + 0.174 * t, 0.27 - 0.113 * t);
      pose(rightHand, 0.418 - 0.481 * t, 1.108 + 0.404 * t, 0.27 - 0.113 * t);
      await wait(2);
    }
    await wait(6);
    const end = [m[67], m[91], m[125], m[126]];
    for (const h of hands) h.updateButtonValue('squeeze', 0);
    await wait(9);
    rightHand.position.set(0.283, 1.063, -0.284);
    leftHand.position.set(-0.285, 1.042, -0.302);
    await wait(4);
    return { start, end, held, black: m[131], red: m[132], volts: m[135], moving: pad.a.probes.held.size };
  });
  assert.deepEqual(result.start, [237, 238, 1, 1], JSON.stringify(result));
  assert.equal(result.held, 2, JSON.stringify(result));
  assert.deepEqual(result.end, [230, 229, 1, 1], JSON.stringify(result));
  assert.ok(
    result.moving === 0 && result.black === 1 && result.red === 0 && result.volts < 12 && result.volts > 8,
    JSON.stringify(result),
  );
  await page.waitForFunction(() => pad.a.sim.meter[142] === 0);
  await page.screenshot({ path: '.work/shots/quest-probes.png' });
  await press('record');
  await page.waitForFunction(() => pad.a.sim.meter[141] === 2);
  await press('page:service');
  await page.waitForFunction(() => pad.a.page === 'service' && pad.a.s.nextStep === 'REMOVE');
  console.log(
    'Two simultaneous probe grips, direct battery contacts and confirmed diagnosis passed',
    result.volts,
  );
}

async function physicalFluid(page) {
  const press = async (cmd) => {
    await page.waitForFunction((cmd) => pad.targets.some((t) => t.cmd === cmd), cmd);
    return interact(page, cmd);
  };
  await press('page:catalog');
  for (let k = 0; k < 4 && !(await page.evaluate(() => pad.targets.some((t) => t.cmd === 'system:9'))); k++)
    await press('@next');
  await press('system:9');
  await press('part:14');
  await press('transfer');
  await page.waitForFunction(() => pad.a.s.view === 15 && Math.abs(pad.a.sim.meter[114] - 0.036) < 0.02);
  const grab = async (fill) =>
    page.evaluate(async (fill) => {
      const m = pad.a.sim.meter;
      const wait = async (n = 5) => {
        for (let i = 0; i < n; i++) await new Promise((r) => headset.activeSession.requestAnimationFrame(r));
      };
      await wait(9);
      rightHand.quaternion.set(0, 0, 0, 1);
      const set = (x, y, z) => rightHand.position.set(x - m[114], y + 1.25 - m[115], z - m[116]);
      const point = (t) =>
        fill ? set(0.465 - t * 0.105, 1.264 + t * 0.314, 0.217) : set(-0.361, 1.393 - 0.244 * t, 0.255);
      point(0);
      await wait(7);
      const contact = [m[91], m[126]];
      rightHand.updateButtonValue('squeeze', 1);
      await wait();
      for (let i = 1; i < 8; i++) {
        point(i / 7);
        await wait(2);
      }
      const rate = m[fill ? 146 : 145];
      for (let i = 0; i < 490 && (fill ? m[133] < 0.955 : m[133] > 0); i++) await wait(1);
      rightHand.updateButtonValue('squeeze', 0);
      await wait();
      rightHand.position.set(0.28, 1.04, -0.263);
      await wait();
      return { contact, rate, level: m[133], hold: !!pad.a.fluid.grip };
    }, fill);
  const drain = await grab(false);
  assert.deepEqual(drain.contact, [222, 1], JSON.stringify(drain));
  assert.equal(drain.level, 0);
  assert.ok(!drain.hold);
  await press('seal');
  await page.waitForFunction(() => pad.a.s.parts[14].state === 1);
  await press('transfer');
  await page.waitForFunction(() => pad.a.s.view === 15 && Math.abs(pad.a.sim.meter[114] - 0.036) < 0.02);
  const fill = await grab(true);
  assert.deepEqual(fill.contact, [223, 1], JSON.stringify(fill));
  assert.ok(fill.rate > 0.9 && fill.level > 0.93 && !fill.hold, JSON.stringify(fill));
  await page.waitForFunction(() => pad.a.sim.meter[150]);
  for (let k = 0; k < 4; k++) {
    const data = await page.evaluate(() => Array.from(pad.a.sim.meter));
    if (data[151]) break;
    await press(data[133] < 1 ? 'flow:3:5' : 'flow:2:5');
    await page.waitForFunction(() => pad.a.sim.meter[150]);
  }
  await page.screenshot({ path: '.work/shots/quest3s-fill.png' });
  for (let k = 1; k <= 2; k++) {
    await press('bleed');
    await page.waitForFunction((k) => pad.a.sim.meter[138] === k && !pad.a.sim.meter[140], k);
  }
  await press('seal');
  await page.waitForFunction(() => pad.a.s.parts[14].state === 0 && pad.a.s.parts[14].health === 100);
  await press('page:service');
  console.log('Physical drain lever, tilted jug, closed-loop bleed and seal passed');
}

async function physicalStand(page) {
  const press = async (cmd) => {
    await page.waitForFunction((cmd) => pad.targets.some((t) => t.cmd === cmd), cmd);
    return interact(page, cmd);
  };
  await press('page:tools');
  await press('rig:0');
  await page.waitForFunction(() => pad.a.s.view === 14 && Math.abs(pad.a.sim.meter[114] - 0.036) < 0.02);
  const motion = await page.evaluate(async () => {
    const m = pad.a.sim.meter;
    const wait = async (n = 5) => {
      for (let i = 0; i < n; i++) await new Promise((r) => headset.activeSession.requestAnimationFrame(r));
    };
    const set = (x, y, z) => rightHand.position.set(x - m[114], y + 1.25 - m[115], z - m[116]);
    await wait(10);
    rightHand.quaternion.set(0, 0, 0, 1);
    const wheel = (a) => set(0.377 + 0.137 * Math.sin(a), 1.248 + 0.137 * Math.cos(a), 0.306);
    wheel(0);
    await wait();
    const start = [m[91], m[126]];
    rightHand.updateButtonValue('squeeze', 1);
    await wait();
    const a = m[134];
    for (let i = 1; i <= 8; i++) {
      wheel((i * Math.PI) / 8);
      await wait(3);
    }
    const end = m[134];
    rightHand.updateButtonValue('squeeze', 0);
    await wait();
    set(-0.151 + 0.756 * (4.5 / 8 - 0.5), 1.071, 0.322);
    await wait(8);
    const hit = [m[91], m[126]];
    rightHand.updateButtonValue('trigger', 1);
    await wait();
    rightHand.updateButtonValue('trigger', 0);
    await wait();
    rightHand.position.set(0.28, 1.04, -0.263);
    return { start, a, end, hit, channel: m[132], speed: m[133] };
  });
  assert.deepEqual(motion.start, [221, 1], JSON.stringify(motion));
  assert.deepEqual(motion.hit, [204, 1], JSON.stringify(motion));
  assert.equal(motion.channel, 4, JSON.stringify(motion));
  assert.equal(motion.speed, 0, JSON.stringify(motion));
  assert.ok(Math.abs(((motion.end - motion.a + 720) % 720) - 180) < 11, JSON.stringify(motion));
  await press('index');
  await page.waitForFunction(() => pad.a.sim.meter[144] === 0);
  await press('sample');
  await page.waitForFunction(() => pad.a.sim.meter[145] !== 255);
  await page.screenshot({ path: '.work/shots/quest3s-stand.png' });
  await press('page:service');
  await page.waitForFunction(() => pad.a.s.view === 0);
  console.log('Seated handwheel rotation, physical cylinder selection and leak-down measurement passed');
}

async function physicalThrottle(page) {
  await page.waitForFunction(() => Math.abs(pad.a.sim.meter[114] + 1.952) < 0.01);
  const result = await page.evaluate(async () => {
    const m = pad.a.sim.meter;
    const wait = async (n = 6) => {
      for (let i = 0; i < n; i++) await new Promise((r) => headset.activeSession.requestAnimationFrame(r));
    };
    const set = (t) => rightHand.position.set(0.526 * (t - 0.5), 1.25 + 1.115 - m[115], -1.139 - m[116]);
    rightHand.quaternion.set(0, 0, 0, 1);
    set(0);
    await wait(10);
    const start = [m[91], m[126]];
    rightHand.updateButtonValue('squeeze', 1);
    await wait();
    set(0.46);
    await wait(9);
    const half = m[15];
    set(0.78);
    await wait(9);
    rightHand.updateButtonValue('squeeze', 0);
    await wait();
    rightHand.position.set(0.32, 1.1, -0.215);
    await wait();
    return { start, half, final: m[15], grip: [...m.slice(103, 106)] };
  });
  assert.deepEqual(result.start, [96, 1], JSON.stringify(result));
  assert.ok(
    Math.abs(result.half - 0.46) < 0.011 && Math.abs(result.final - 0.78) < 0.011,
    JSON.stringify(result),
  );
  await page.screenshot({ path: '.work/shots/quest3s-dyno.png' });
  console.log('Seated dyno grip, partial sweep and latched throttle passed');
}

async function physicalDrive(page) {
  const press = async (cmd) => {
    if (!(await page.evaluate((cmd) => pad.targets.some((t) => t.cmd === cmd), cmd)))
      await interact(page, '@next');
    return interact(page, cmd);
  };
  await press('page:course');
  await press('roadView:1');
  await press('drive:0');
  await page.waitForFunction(
    () => pad.a.s.view === 7 && Math.abs(pad.a.sim.meter[115] - pad.a.sim.meter[33]) < 0.005,
  );
  await page.screenshot({ path: '.work/shots/quest-cockpit.png' });
  const motion = await page.evaluate(async () => {
    const wait = async (n = 6) => {
      for (let i = 0; i < n; i++) await new Promise((r) => headset.activeSession.requestAnimationFrame(r));
    };
    const m = pad.a.sim.meter;
    rightHand.updateButtonValue('a-button', 1);
    await wait();
    rightHand.updateButtonValue('a-button', 0);
    await wait();
    const hidden = m[112] === 0;
    leftHand.position.set(-0.16, 1.11, -0.425);
    rightHand.position.set(0.16, 0.928, -0.425);
    for (const hand of [leftHand, rightHand]) hand.updateButtonValue('squeeze', 1);
    rightHand.updateButtonValue('trigger', 0.87);
    const check = async (sign) => {
      for (let i = 0; i < 80; i++) {
        await wait(1);
        if (m[22] * sign > 0.45 && m[3] > 1.4) break;
      }
      return [m[22], m[3], m[15]];
    };
    const right = await check(1);
    leftHand.position.set(-0.16, 0.928, -0.425);
    rightHand.position.set(0.16, 1.11, -0.425);
    const left = await check(-1);
    for (const hand of [leftHand, rightHand]) hand.updateButtonValue('squeeze', 0);
    rightHand.updateButtonValue('trigger', 0);
    leftHand.updateButtonValue('trigger', 1);
    await wait(8);
    const brake = m[30];
    leftHand.updateButtonValue('trigger', 0);
    rightHand.updateButtonValue('b-button', 1);
    await wait();
    rightHand.updateButtonValue('b-button', 0);
    await wait();
    return { hidden, right, left, brake, docked: m[112] };
  });
  assert(motion.hidden && motion.docked === 1, JSON.stringify(motion));
  assert(
    motion.right[0] > 0.45 &&
      motion.left[0] < -0.45 &&
      motion.right[1] > 1 &&
      motion.right[2] > 0.8 &&
      motion.brake > 0.9,
    JSON.stringify(motion),
  );
  await press('roadView:2');
  await page.waitForFunction(() => Math.abs(pad.a.sim.meter[55] - 0.071) < 0.001);
  await page.screenshot({ path: '.work/shots/quest-tabletop.png' });
  await press('park');
  await page.waitForFunction(() => pad.a.s.view === 0);
  console.log('Seated steering, throttle, braking, tablet recall and tabletop drive passed');
}

export async function xrChecks(device) {
  await chromiumTest(
    async ({ page, url }) => {
      await page.addInitScript({ content: start(device) });
      await page.goto(url + 'play.html');
      await page.locator('#loading').waitFor({ state: 'hidden', timeout: 40000 });
      // Observe drawn UI rectangles for automation, without calling game
      // actions directly or adding automation hooks to production.
      await page.evaluate(async () => {
        const { Tablet } = await import('./web/tablet.js');
        const original = Tablet.prototype.draw;
        Tablet.prototype.draw = function (...args) {
          window.pad = this;
          window.drawCount = (window.drawCount || 0) + 1;
          return original.apply(this, args);
        };
      });
      await page.click('#enterVR');
      await page.waitForFunction(() => window.drawCount > 9);
      const out = await page.evaluate(() => ({
        live: !!headset.activeSession,
        headset: pad.a.xr,
        immersive: pad.a.sim.x.input[2],
        hands: [pad.a.sim.meter[78], pad.a.sim.meter[102]],
        w: pad.a.sim.x.out[1],
        faults: pad.a.s.faults,
      }));
      assert.equal(out.live, true);
      assert.equal(out.headset, true);
      assert(out.w > 200);
      if (device === 'android') assert.deepEqual(out.hands, [1, 1]);
      await page.screenshot({ path: '.work/shots/' + device + '-xr.png' });
      const press = (cmd) => interact(page, cmd);
      await press('service:SCAN');
      await page.waitForFunction(() => pad.a.s.scanned === 1);
      await press('service:PULL');
      await page.waitForFunction(() => pad.a.s.parts[0].state === 1);
      if (device === 'quest') await meterRepair(page);
      else await press('service:TEST');
      await page.waitForFunction(() => pad.a.s.parts[2].known === 1);
      if (device === 'quest3s') await directRepair(page);
      else {
        if (device === 'android') {
          await press('page:views');
          await press('focus');
          await page.waitForTimeout(220);
          await press('page:service');
          await page.screenshot({ path: '.work/shots/android-service.png' });
        } else {
          await page.evaluate(() => leftHand.updateButtonValue('x-button', 1));
          await page.waitForTimeout(220);
          await page.evaluate(() => leftHand.updateButtonValue('x-button', 0));
          await page.waitForTimeout(280);
          await page.screenshot({ path: '.work/shots/quest-service.png' });
          await page.evaluate(() => rightHand.updateButtonValue('a-button', 1));
          await page.waitForFunction(() => pad.a.sim.meter[112] === 0);
          await page.evaluate(() => {
            rightHand.updateButtonValue('a-button', 0);
            rightHand.updateButtonValue('b-button', 1);
          });
          await page.waitForFunction(() => pad.a.sim.meter[112] === 1);
          await page.evaluate(() => rightHand.updateButtonValue('b-button', 0));
        }
        await press('service:REMOVE');
        await page.waitForFunction(() => pad.a.s.parts[2].loose === 1);
        await press('service:REMOVE');
        await page.waitForFunction(() => pad.a.s.parts[2].loose === 3);
        await press('service:PULL');
        await page.waitForFunction(() => pad.a.s.parts[2].state === 1);
        await press('service:REPLACE');
        await page.waitForFunction(() => pad.a.s.parts[2].health === 100);
        await press('service:SEAT');
        await page.waitForFunction(() => pad.a.s.parts[2].state === 2);
        await press('service:TIGHTEN');
        await page.waitForFunction(() => pad.a.s.parts[2].loose === 2);
        await press('service:TIGHTEN');
        await page.waitForFunction(() => pad.a.s.parts[2].loose === 0);
      }
      if (device === 'quest3s') await physicalFluid(page);
      await press('service:SEAT');
      await page.waitForFunction(() => pad.a.s.parts[0].state === 0);
      if (device === 'quest') await physicalFinish(page);
      if (device === 'quest3s') await physicalStand(page);
      await press('dyno');
      await page.waitForFunction(() => pad.a.s.view === 6);
      if (device === 'quest3s') await physicalThrottle(page);
      else await press('throttle:75');
      await page.waitForFunction(() => pad.a.s.verified === 1);
      await press('park');
      await page.waitForFunction(() => pad.a.s.view === 0);
      if (device === 'quest') await physicalDrive(page);
      await press('finish:1');
      await page.waitForFunction(() => pad.a.s.active === 0);
      assert.equal(await page.evaluate(() => pad.a.s.jobs), 1);
      await page.evaluate(() => headset.activeSession.end());
      await page.waitForFunction(() => !pad.a.xr && !document.querySelector('#hud').hidden);
      const ending = await page.evaluate(() => ({
        views: pad.a.sim.x.out[0],
        scanned: pad.a.s.scanned,
        name: pad.a.s.nextStep,
        frames: drawCount,
      }));
      assert.equal(ending.scanned, 1);
      console.log('XR ' + device, JSON.stringify({ out, ending }));
    },
    { viewport: { width: 1280, height: 800 } },
  );
}
for (const device of process.argv.length > 2 ? process.argv.slice(2) : ['quest', 'quest3s', 'android'])
  await xrChecks(device);
