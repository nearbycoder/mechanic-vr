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
  }:IWER.metaQuest3;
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
      if (device === 'quest') {
        await press('service:PULL');
        await page.waitForFunction(() => pad.a.s.parts[0].state === 1);
        await press('service:TEST');
        await page.waitForFunction(() => pad.a.s.parts[2].known === 1);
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
        await press('service:SEAT');
        await page.waitForFunction(() => pad.a.s.parts[0].state === 0);
        await press('dyno');
        await page.waitForFunction(() => pad.a.s.view === 6);
        await press('throttle:75');
        await page.waitForFunction(() => pad.a.s.verified === 1);
        await press('park');
        await page.waitForFunction(() => pad.a.s.view === 0);
        await press('finish:1');
        await page.waitForFunction(() => pad.a.s.active === 0);
        assert.equal(await page.evaluate(() => pad.a.s.jobs), 1);
      }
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
for (const device of process.argv.length > 2 ? process.argv.slice(2) : ['quest', 'android'])
  await xrChecks(device);
