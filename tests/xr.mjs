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
    let px = m[122] - m[114] + x * Math.cos(0.468) - Math.sin(0.468) * Math.sin(0.146) * y;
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
    if (!bolt) {
      await page.screenshot({ path: '.work/shots/quest3s-ratchet.png' });
      await page.waitForTimeout(820);
      assert.equal(await page.evaluate(() => pad.a.s.current.loose), 0);
    }
    r = await aim(bolt, 0.09);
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
    r = await aim(bolt, -1.03, 0, null, 12);
    assert.equal(r.loose, bolt ? 0 : 2, JSON.stringify(r));
    await aim(bolt, -1.03, 0, ['trigger', 0]);
  }
  assert.equal(await page.evaluate(() => pad.a.s.cash), cash - 95);
  console.log(
    'Physical ratchet, tracking loss, grip inspection, replacement, refitting and clockwise torque passed',
  );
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
      await press('service:TEST');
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
      await press('service:SEAT');
      await page.waitForFunction(() => pad.a.s.parts[0].state === 0);
      if (device === 'quest') await physicalFinish(page);
      await press('dyno');
      await page.waitForFunction(() => pad.a.s.view === 6);
      await press('throttle:75');
      await page.waitForFunction(() => pad.a.s.verified === 1);
      await press('park');
      await page.waitForFunction(() => pad.a.s.view === 0);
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
