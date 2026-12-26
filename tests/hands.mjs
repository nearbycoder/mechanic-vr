// The hands-first bay, played by a robot that only follows the instructor.
//   node tests/hands.mjs            everything, three pages at a time
//   node tests/hands.mjs lesson     only scenarios whose name matches
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync } from 'node:fs';
import { chromiumTest } from './chrome.mjs';
import { listen, mixReport } from './listener.mjs';
import { start } from './emulator.mjs';
import { board, frameClock, uncapped } from './robot.mjs';
import { game, work as repair } from './driver.mjs';
import { partId, toolId } from '../web/jobs.js';
import { key } from '../web/simulation.js';

const shots = '.work/shots';
mkdirSync(shots, { recursive: true });

async function enter(device, fn, query = '', saved, hz) {
  await chromiumTest(
    async ({ page, url }) => {
      await page.addInitScript({ content: frameClock(hz) + start(device) });
      if (saved) {
        await page.addInitScript(
          ([k, data]) => {
            localStorage.setItem(k, data);
            localStorage.setItem(k + '.preferences', JSON.stringify({ trained: true }));
          },
          [key, saved],
        );
      }
      await page.goto(url + 'play.html' + query);
      await page.locator('#loading').waitFor({ state: 'hidden', timeout: 60000 });
      await board(page);
      page.setDefaultTimeout(60000);
      await fn(page);
    },
    { viewport: { width: 1200, height: 800 }, args: uncapped },
  );
}

/** Let the robot follow the marker until `done`, and stop if it gets stuck. */
async function follow(page, name, done, limit = 130) {
  const trail = [];
  let last = '',
    same = 0;
  for (let i = 0; i < limit; i++) {
    const now = await page.evaluate(() => ({
      lesson: coach.lesson,
      id: coach.id,
      step: app.s.nextStep,
      part: app.s.targetPart,
      loose: app.s.current.loose,
      active: app.s.active,
      view: app.s.view,
    }));
    if (done(now)) return trail;
    const key = JSON.stringify(now);
    same = key === last ? same + 1 : 0;
    last = key;
    trail.push(now.id);
    try {
      assert.ok(same < 4, 'No progress');
      await page.evaluate(() => bot.act());
    } catch (e) {
      await page.screenshot({ path: `${shots}/hands-${name}.png` });
      const state = await page.evaluate(() => JSON.stringify(bot.state()));
      throw Error(`${name}: ${e.message.slice(0, 400)}\n${trail.slice(-8).join(' ')}\n${state}`);
    }
    await page.evaluate(() => bot.frames(8));
  }
  throw Error(name + ': still working after ' + limit + ' actions');
}

/** The whole first lesson, from the welcome to the paid order. */
const lesson = (device) => () =>
  enter(device, async (page) => {
    assert.equal(await page.evaluate(() => coach.lesson && coach.id), 'welcome');
    const trail = await follow(page, 'lesson-' + device, (now) => !now.lesson, 70);
    const seen = await page.evaluate(() => [...bot.seen]);
    for (const id of [
      'fit',
      'cart',
      'key.first',
      'scan.take',
      'scan.port',
      'hood.open',
      'ratchet.turn',
      'pull',
      'seat',
      'torque.turn',
      'key.again',
      'dyno.lever',
      'finish',
      'walk',
      'tablet',
    ])
      assert.ok(seen.includes(id), 'The lesson never taught ' + id + ': ' + trail.join(' '));
    const end = await page.evaluate(() => ({
      trained: app.saves.prefs.trained,
      reach: app.s.reach,
      said: said.length,
      hand: said.filter((id) => id.endsWith('-hand')),
      pad: work.pad,
    }));
    assert.equal(end.trained, true);
    assert.ok(end.reach >= 78 && end.reach <= 135);
    assert.ok(end.said >= 28);
    assert.equal(end.hand.length > 0, device === 'android');
    assert.equal(end.pad, false);
    return trail.length + ' actions';
  });

/** A seated player with short reach still has to be able to reach the handles.
 * The robot itself can stretch arbitrarily far. Check the actual station. */
const seatedRaven = () =>
  enter('quest3', async (page) => {
    await page.evaluate(async () => {
      coach.end();
      app.run('REACH', 135);
      app.guide(true);
      app.station(2, 0);
      await bot.frames(60);
    });
    const ranges = {};
    for (let i = 0; i < 35; i++) {
      const { id, range, step } = await page.evaluate(async () => {
        await bot.until(() => !bot.m[218], 'the station to settle');
        await bot.frames(6);
        const [x, y, z] = bot.target.map((n, k) => n - bot.head[k]);
        return { id: coach.id, range: Math.hypot(x, y + 0.2, z), step: app.s.nextStep };
      });
      if (step === 'DYNO') break;
      ranges[id] = range;
      if (id === 'mat') {
        // Try to return the faulty battery before taking a replacement.
        const refused = await page.evaluate(async () => {
          const h = bot.m[212] === 2 ? 0 : 1;
          await bot.move(h, bot.target);
          await bot.move(h, bot.at(48), { from: () => bot.at(235), steps: 24 });
          await bot.frames(6);
          return [app.s.nextStep, app.s.cash, app.s.current.state, app.note];
        });
        assert.deepEqual(refused.slice(0, 3), ['REPLACE', 850, 1]);
        assert.match(refused[3], /failed/);
      }
      await page.evaluate(async () => {
        await bot.act();
        await bot.frames(8);
      });
    }
    assert.equal(await page.evaluate(() => app.s.nextStep), 'DYNO');
    for (const id of ['hood.open', 'hood.close', 'pull', 'mat', 'ratchet.turn', 'torque.turn'])
      assert.ok(ranges[id] < 0.52, id + ' is ' + ranges[id] + ' m from the player');
    assert.ok(ranges['torque.take'] < 0.63, 'Torque wrench is ' + ranges['torque.take'] + ' m away');
    assert.deepEqual(
      await page.evaluate(() => [app.s.tests, app.s.costs, app.s.missing, app.s.faults]),
      [1, 95, 0, 0],
    );
  });

/** One sandbox order with a chosen fault, up to its road or roller test. */
async function order(page, vehicle, part) {
  await page.evaluate(
    async ([vehicle, part]) => {
      if (coach.lesson) coach.end();
      app.saves.select(true);
      if (app.s.active) app.run('ABANDON');
      app.run('OPTIONS', app.s.settings | 1);
      app.run('ACCEPT', 1, vehicle);
      app.run('CUSTOM_FAULT', part);
      app.page = 'service';
      app.guide(true);
      app.station(2, 0);
      await bot.frames(40);
    },
    [vehicle, part],
  );
}
const job =
  (vehicle, part, device = 'quest3') =>
  () =>
    enter(
      device,
      async (page) => {
        const loops = part === partId.rail ? ['weld'] : part === partId.finish ? ['sander', 'spray'] : [];
        if (loops.length) await listen(page);
        await order(page, vehicle, part);
        assert.equal(await page.evaluate(() => app.s.nextStep), 'SCAN');
        const trail = await follow(
          page,
          `job-${vehicle}-${part}`,
          (now) => !now.active || ['DYNO', 'FINISH', 'DRIVE'].includes(now.step),
        );
        if (loops.length) {
          await page.waitForFunction((names) => ![...ears.active].some((e) => names.includes(e.id)), loops);
          const { starts } = await mixReport(page);
          for (const tool of loops) assert.ok(starts.includes(tool), tool);
        }
        const health = await page.evaluate((p) => app.s.parts[p].health, part);
        // A weld or a clean-up restores less than a new part does.
        assert.ok(health >= 75, 'The part was never repaired (' + health + ')');
        assert.ok(!(await page.evaluate(() => work.pad)), 'A repair needed the tablet');
        return trail.length + ' actions';
      },
      '?mode=free',
    );

/** Do the open order by command, up to and including its roller test. */
const rush = (page) =>
  page.evaluate(async () => {
    const { sim, s } = app;
    const lined = ['TEST', 'LIFT', 'REMOVE', 'PULL', 'SEAT', 'TIGHTEN', 'REPLACE'];
    for (let i = 0; i < 200 && !['DYNO', 'DRIVE', 'FINISH'].includes(s.nextStep); i++) {
      const step = s.nextStep;
      sim.run('ASSIST', 1);
      if (step === 'SCAN') (sim.run('TOOL', 8), sim.run('SCAN'));
      else {
        sim.run('SELECT', s.targetPart);
        sim.run('ASSIST', 1);
        if (step === 'REPLACE') sim.run('BUY', s.selected);
        sim.run(lined.includes(step) ? step : 'FIX', step === 'LIFT' ? 2 : s.nextBolt);
      }
      app.redraw();
    }
    sim.run('TOOL', 15);
    sim.run('DYNO');
    for (let i = 0; i < 900 && !s.verified; i++) {
      app.setLever(72);
      await bot.frames();
    }
    app.act('park');
    await bot.frames(60);
  });

/** A paid order: listen, make a wrong call, then the right one, and get the bill. */
const career = () =>
  enter('quest3', async (page) => {
    const run = (fn, arg) => page.evaluate(fn, arg);
    await run(() => coach.end());
    await rush(page);
    await follow(page, 'first-order', (now) => !now.active);
    assert.equal(await run(() => app.s.jobs), 1);
    // The next order is taken off the clipboard stand and asks for a call.
    await follow(page, 'pick-order', (now) => now.id === 'call');
    const truth = await run(() => app.cases.question.truth);
    await run((truth) => (bot.want = app.cases.question.list.findIndex((p) => p !== truth)), truth);
    const wrong = await follow(page, 'wrong-call', (now) => now.id === 'call' && now.step !== 'SCAN');
    assert.equal(wrong.length, 0);
    await run(() => bot.act());
    const detour = await follow(page, 'wrong-test', (now) => now.id === 'call');
    assert.ok(detour.length > 0, 'A wrong call has to be tested');
    assert.equal(await run(() => app.cases.cards().filter((c) => c.out).length), 1);
    await run((truth) => (bot.want = app.cases.question.list.indexOf(truth)), truth);
    await run(() => bot.seen.clear());
    const trail = await follow(page, 'right-call', (now) => ['DYNO', 'DRIVE'].includes(now.step));
    assert.equal(await run((p) => app.s.parts[p].health, truth), 100);
    assert.ok(!(await run(() => work.pad)), 'A repair needed the tablet');
    assert.ok(await run(() => bot.seen.has('key.again')), 'The repaired engine was never started');
    await run(() => bot.seen.clear());
    // Hand it straight back. The bill counts the wrong call against the bonus.
    await run(() => (bot.want = 0));
    await follow(page, 'deliver', (now) => !now.active, 40);
    const bill = await run(() => ({ jobs: app.s.jobs, ...app.bill }));
    assert.equal(bill.jobs, 2);
    assert.equal(bill.call, false);
    assert.equal(bill.bonus, 0);
    return trail.length + detour.length + ' actions';
  });

/** Resume the third V12 commission on the pump's second bolt. The robot
 * works through suspects in order, including healthy ones. */
const cassini = () =>
  enter(
    'quest3',
    async (page) => {
      await page.evaluate(async () => {
        app.run('REACH', 116);
        app.guide(true);
        app.station(2, 0);
        await bot.frames(60);
      });
      assert.deepEqual(await page.evaluate(() => [app.s.vehicle, app.s.part.key, app.s.nextBolt]), [
        7,
        'pump',
        1,
      ]);
      const trail = await follow(page, 'v12', (now) => !now.active, 350);
      for (const step of [
        'crate',
        'call',
        'seat',
        'torque.next',
        'fluid.pour',
        'key.again',
        'dyno.lever',
        'drive.done',
        'finish',
      ])
        assert.ok(trail.includes(step), step);
      const paid = await page.evaluate(() => {
        const { s, bill } = app;
        return [
          s.missing,
          s.faults,
          s.road,
          s.fleet[7].book,
          s.jobs,
          bill.pay,
          bill.costs,
          bill.bonus,
          bill.clean,
          work.pad,
        ];
      });
      assert.deepEqual(paid, [0, 0, 360, 3, 26, 2439, 784, 0, true, false]);
      await follow(page, 'v12-next', (now) => now.active, 8);
      assert.deepEqual(await page.evaluate(() => [app.s.nextStep, app.s.tests, app.s.road, app.s.cash]), [
        'SCAN',
        0,
        0,
        15502,
      ]);
    },
    '?mode=0',
    readFileSync(new URL('fixtures/v3-v12.json', import.meta.url), 'utf8'),
  );

/** Count full texture uploads through the production renderer. In particular a
 * stowed tablet must never update its 720 by 802 pixel texture. */
function watchPanels() {
  const r = coach.cards.r;
  const upload = r.setTexture;
  window.panels = { hidden: 0, visible: 0, card: 0, gauge: 0 };
  r.setTexture = function (slot, source) {
    if (slot === 4) panels[bot.m[112] ? 'visible' : 'hidden']++;
    if (slot === 51) panels.card++;
    if (slot === 50) panels.gauge++;
    return upload.call(this, slot, source);
  };
}

/** Fit a gear, three clips, clutch and case without looking through the
 * cabin floor. Check actual reach as well as the robot's ability to finish. */
const transmission = (hz) => async () => {
  const sim = await game();
  assert.ok(sim.restore(JSON.parse(readFileSync(new URL('fixtures/v3-v12.json', import.meta.url)))));
  repair(sim, true, (s) => s.nextStep === 'SEAT' && s.targetPart === partId.gear7);
  await enter(
    'quest3',
    async (page) => {
      await page.evaluate(async () => {
        app.run('REACH', 135);
        app.guide(true);
        app.station(2, 0);
        await bot.frames(60);
      });
      await page.evaluate(watchPanels);
      const result = await page.evaluate(async () => {
        const bolts = [];
        let far = 0,
          cards = 0;
        for (let n = 0; n < 28; n++) {
          await bot.until(() => !bot.m[218], 'the lift to stop');
          await bot.frames(8);
          const { s } = app;
          if (s.part.key === 'transOil') break;
          const target = coach.now.target;
          if (target === 'bolt' || target === 'mount' || target === 'tool') {
            const [x, y, z] = bot.target.map((v, i) => v - bot.head[i]);
            far = Math.max(far, Math.hypot(x, y + 0.2, z));
          }
          if (target === 'bolt' && (s.part.key === 'clutch' || s.part.key === 'gearbox'))
            bolts.push(s.nextBolt + 1);
          const before = panels.card;
          await bot.act();
          await bot.frames(8);
          if (target === 'bolt') cards = Math.max(cards, panels.card - before);
        }
        const hidden = panels.hidden;
        work.showPad(true);
        await bot.frames(6);
        return {
          bolts,
          far,
          cards,
          hidden,
          visible: panels.visible,
          gauge: panels.gauge,
          next: app.s.part.key,
        };
      });
      console.log('Seated transmission', hz, result);
      assert.deepEqual(result.bolts, [1, 3, 2, 4, 1, 3, 2, 4]);
      assert.equal(result.next, 'transOil');
      assert.equal(result.hidden, 0);
      assert.ok(result.visible > 0, 'Tablet did not refresh on recall');
      assert.ok(result.gauge > 0, 'No live gauge while turning');
      assert.ok(result.cards <= 5, 'Instruction card redrawn for each degree of a turn');
      assert.ok(result.far < 0.6, 'Too far from the transmission');
    },
    '?mode=0',
    JSON.stringify(sim.save()),
    hz,
  );
};

/** The payoff: drive the repaired car against itself with hands on the wheel. */
const payoff =
  (vehicle, part, course, device = 'quest3') =>
  () =>
    enter(
      device,
      async (page) => {
        const run = (fn, arg) => page.evaluate(fn, arg);
        await order(page, vehicle, part);
        await run(() => (app.past.sync(), app.past.worsen()));
        await rush(page);
        const settings = await run(() => app.s.settings);
        await run((course) => app.act('drive:' + course), course);
        await run(() => bot.frames(60));
        assert.equal(await run(() => coach.id), 'drive.start');
        await run(watchPanels);
        assert.ok(await run(() => bot.m[270] > 0), 'There is no record of how the car arrived');
        await run(() => bot.race(bot.target));
        await run(() => bot.frames(40));
        const end = await run(() => ({
          id: coach.id,
          gates: bot.m[10],
          road: app.s.road,
          m: [...bot.m.slice(270, 286)],
        }));
        assert.equal(end.id, 'drive.done', JSON.stringify(end));
        assert.equal(await run(() => panels.hidden), 0, 'Uploading a hidden road tablet');
        assert.ok(end.gates >= 4 && end.road === 360);
        assert.equal(end.m[15], 1, 'The car never passed its own ghost');
        await run(() => bot.act());
        await run(() => bot.frames(60));
        assert.deepEqual(await run(() => [app.s.view, app.s.settings]), [0, settings]);
        const out = await run(() => bot.head);
        assert.ok(Math.hypot(out[0], out[2]) > 1.6, 'Still sitting in the car after the drive ' + out);
        return end.gates + ' gates';
      },
      '?mode=free',
    );

// Keep the input source and its gamepad connected. Lose just the requested
// WebXR poses, upstream of the production host's tracking flags.
async function occlusion() {
  const abi = await import('./vendor/blood-xr/host/abi.js');
  const pose = XRFrame.prototype.getPose;
  const joints = XRFrame.prototype.fillPoses;
  const hidden = new Set();
  XRFrame.prototype.getPose = function (space, ...args) {
    return hidden.has(space) ? null : pose.call(this, space, ...args);
  };
  XRFrame.prototype.fillPoses = function (spaces, ...args) {
    return !hidden.has(spaces[0]) && joints.call(this, spaces, ...args);
  };
  window.obscure = (h, grip = true, aim = true) => {
    const source = bot.hands[h].inputSource;
    hidden.clear();
    if (grip) hidden.add(source.gripSpace);
    if (aim) hidden.add(source.targetRaySpace);
    if (source.hand && grip && aim) hidden.add(source.hand.get('wrist'));
  };
  window.sample = (h) => {
    const at = abi.IN_HANDS + h * abi.HAND_STRIDE;
    const read = (k) => app.sim.x.input[at + k];
    return {
      kind: read(abi.HAND_KIND),
      tracked: read(abi.HAND_TRACKED),
      stick: read(abi.HAND_STICK_Y),
      trigger: read(abi.HAND_TRIGGER),
      squeeze: read(abi.HAND_SQUEEZE),
      live: bot.m[68 + h * 24],
      tool: bot.m[195],
      stroke: app.stroke?.step,
    };
  };
}

// Hold the ratchet on the first terminal and interrupt the free hand over the fender.
const withRatchet =
  (check, { smooth = false, hz = 72 } = {}) =>
  async () => {
    const sim = await game();
    sim.require('ACCEPT', 0, 0);
    sim.require('REACH', 135);
    if (smooth) sim.require('OPTIONS', sim.s.settings | 8);
    repair(sim, true, (s) => s.nextStep === 'REMOVE' && s.targetPart === partId.battery);
    await enter(
      'android',
      async (page) => {
        await page.evaluate(occlusion);
        const before = await page.evaluate(async () => {
          app.guide(true);
          app.station(2, 0);
          await bot.frames(80);
          await bot.look(bot.target);
          await bot.grab(0, bot.target);
          await bot.frames(8);
          await bot.look(bot.target);
          await bot.move(0, bot.target, { from: () => bot.at(229), slack: 0.004 });
          await bot.until(() => bot.m[197] === 0, 'the first battery socket to seat');
          window.aimWrist = (wristRotation) =>
            rightHand.setPin({
              anchor: 'wrist',
              target: [0.49, 1.1, -0.16],
              wristRotation,
            });
          window.atTerminal = () => ({
            head: bot.head,
            yaw: bot.yaw,
            reach: app.s.reach,
            eye: bot.m[226],
            settings: app.s.settings,
            walked: bot.m[225],
            tool: bot.m[195],
            hand: bot.m[196],
            bolt: bot.m[197],
            loose: app.s.current.loose,
          });
          return atTerminal();
        });
        assert.equal(before.tool, toolId.ratchet);
        assert.deepEqual([before.reach, before.hand, before.bolt, before.loose], [135, 0, 0, 0]);
        await check(page, before);
      },
      '?mode=0',
      JSON.stringify(sim.save()),
      hz,
    );
  };

const lostGesture = withRatchet(async (page, before) => {
  const { gap, back, tracking } = await page.evaluate(async () => {
    // Point just beyond the right fender, at open floor in the aisle.
    aimWrist([0.310546, -0.504901, -0.634969, 0.495429]);
    window.closeHand = async () => {
      rightHand.poseId = 'finger-gun';
      await bot.frames(36);
      rightHand.poseId = 'fist';
      await bot.frames();
    };
    await closeHand();
    obscure(1);
    await bot.frames(13);
    const gap = atTerminal();
    const tracking = sample(1);
    rightHand.poseId = 'open';
    obscure(1, false, false);
    await bot.frames(24);
    return { gap, back: atTerminal(), tracking };
  });
  assert.deepEqual([tracking.kind, tracking.tracked], [2, 0]);
  assert.deepEqual(gap, before);
  assert.deepEqual(back, before);
  const { loose, walked } = await page.evaluate(async () => {
    await bot.act();
    await bot.frames(8);
    const loose = app.s.current.loose;
    // An uninterrupted close at the same target should land.
    await closeHand();
    await bot.frames(12);
    return { loose, walked: atTerminal().walked };
  });
  assert.equal(loose, 1);
  assert.equal(walked, before.walked + 1);
});

const lostThumb = withRatchet(
  async (page, before) => {
    const { first, gap, back, tracking } = await page.evaluate(async () => {
      // Raise the thumb, then lean it right with the wrist in the same place.
      rightHand.poseId = 'thumbs-up';
      aimWrist([0.1507993, -0.1509195, -0.6905515, 0.6911016]);
      await bot.frames(45);
      aimWrist([0.2079318, -0.0477648, -0.952177, 0.218728]);
      await bot.frames(36);
      obscure(1);
      // The rig rendered here reflects the last tracked frame.
      await bot.frames();
      const first = atTerminal();
      await bot.frames(20);
      const gap = atTerminal();
      const tracking = sample(1);
      obscure(1, false, false);
      await bot.frames(30);
      return { first, gap, back: atTerminal(), tracking };
    });
    assert.deepEqual([tracking.kind, tracking.tracked], [2, 0]);
    assert.ok(first.yaw < before.yaw - 0.2, 'The thumb never started a turn');
    assert.deepEqual(first, { ...before, yaw: first.yaw });
    assert.deepEqual(gap, first);
    assert.deepEqual(back, first);
  },
  { smooth: true, hz: 90 },
);

const lostStick = () =>
  enter('quest3', async (page) => {
    await order(page, 0, 3);
    await page.evaluate(occlusion);
    const result = await page.evaluate(async () => {
      await bot.walk([-2.13, 0, 1.62]);
      const distance = async (frames) => {
        const [x, , z] = bot.head;
        await bot.frames(frames);
        return Math.hypot(bot.head[0] - x, bot.head[2] - z);
      };
      bot.stick(0, -1);
      const before = await distance(22);
      obscure(0);
      await bot.frames(30);
      const drift = await distance(40);
      const lost = sample(0);
      obscure(0, false, true);
      const grip = await distance(18);
      const first = sample(0).tracked;
      obscure(0, true, false);
      const aim = await distance(18);
      const second = sample(0).tracked;
      bot.stick(0, 0);
      return { before, drift, lost, grip, aim, first, second };
    });
    const { lost, before, drift, grip, aim, first, second } = result;
    console.log('Connected stick', { before, drift, grip, aim });
    assert.deepEqual([lost.kind, lost.tracked, lost.stick], [1, 0, -1]);
    assert.ok(before > 0.1 && grip > 0.1 && aim > 0.1);
    assert.deepEqual([first, second], [1, 2]);
    assert.ok(drift < 0.001, 'Walking without a pose');
    assert.equal(lost.live, 0);
  });

const lostTool = (powered) => async () => {
  const sim = await game();
  if (powered)
    assert.ok(sim.restore(JSON.parse(readFileSync(new URL('fixtures/v3-v12.json', import.meta.url)))));
  else sim.require('ACCEPT', 0, 0);
  repair(sim, true, (s) =>
    powered
      ? s.nextStep === 'TIGHTEN' && s.targetPart === partId.gear7
      : s.nextStep === 'REMOVE' && s.targetPart === partId.battery,
  );
  await enter(
    'quest3',
    async (page) => {
      await page.evaluate(occlusion);
      const result = await page.evaluate(async (powered) => {
        app.guide(true);
        app.station(2, 0);
        await bot.frames(65);
        const h = powered ? 1 : 0;
        const initial = coach.id;
        await bot.look(bot.target);
        await bot.move(h, bot.target);
        obscure(h);
        await bot.frames(3);
        bot.close(h);
        await bot.frames(8);
        const missed = sample(h);
        bot.close(h, 0);
        await bot.frames(4);
        obscure(h, false, false);
        await bot.frames(32);
        await bot.grab(h, bot.target);
        await bot.frames(6);
        const picked = sample(h).tool;
        obscure(h);
        await bot.frames(10);
        const held = sample(h);
        obscure(h, false, false);
        await bot.frames(6);
        const restored = sample(h);
        await bot.look(bot.target);
        await bot.move(h, bot.target, { from: () => bot.at(229), slack: 0.004 });
        bot.pull(h);
        await bot.until(() => !!app.stroke, 'tool contact');
        // The timed clip is one frame from committing. The ratchet has
        // seated but the wrist has yet to turn.
        if (powered)
          await bot.until(
            () => app.stroke.progress + 1000 / 72 / app.stroke.length >= 1,
            'last squeeze frame',
          );
        else await bot.frames(5);
        const progress = app.stroke.progress;
        const loose = app.s.current.loose;
        obscure(h);
        await bot.frames(8);
        const lost = sample(h);
        await bot.frames(90);
        const end = [app.s.part.key, app.s.current.loose, app.s.nextStep];
        bot.pull(h, 0);
        obscure(h, false, false);
        await bot.frames(12);
        await bot.act();
        await bot.frames(8);
        const resumed = [app.s.part.key, app.s.current.loose, app.s.nextStep];
        return { initial, missed, picked, held, restored, loose, progress, lost, end, resumed };
      }, powered);
      const { initial, missed, picked, held, restored, lost, loose, progress, end, resumed } = result;
      console.log('Connected tool', { initial, progress, end, resumed });
      assert.equal(initial, powered ? 'pliers.take' : 'ratchet.take');
      if (powered) assert.ok(progress > 0.97 && progress < 1);
      assert.deepEqual([missed.kind, missed.tracked, missed.squeeze], [1, 0, 1]);
      assert.equal(missed.tool, 0, 'Grab at a stale pose');
      assert.deepEqual([held.live, restored.live], [0, 1]);
      assert.ok(picked && held.tool === picked && restored.tool === picked, 'Dropped a short hold');
      assert.deepEqual(
        [lost.kind, lost.tracked, lost.trigger, lost.live, lost.stroke],
        [1, 0, 1, 0, undefined],
      );
      assert.deepEqual(end, [powered ? 'gear7' : 'battery', loose, powered ? 'TIGHTEN' : 'REMOVE']);
      assert.deepEqual(resumed, powered ? ['sync', 1, 'SEAT'] : ['battery', 1, 'REMOVE']);
    },
    '?mode=0',
    JSON.stringify(sim.save()),
  );
};

/** Walking, what stops it, and the fit of the bay to a body. */
const body = () =>
  enter('quest3', async (page) => {
    const run = (fn, arg) => page.evaluate(fn, arg);
    await order(page, 0, 3);
    const from = await run(() => bot.head);
    await run(() => bot.walk([-2.13, 0, 1.62]));
    const there = await run(() => bot.head);
    assert.ok(Math.hypot(there[0] + 2.13, there[2] - 1.62) < 0.6, 'The stick did not walk to the floor mark');
    assert.ok(Math.hypot(there[0] - from[0], there[2] - from[2]) > 1);
    // The cart rolls over once the player stands still, to within reach.
    await run(() => bot.frames(150));
    const cart = await run(() => bot.at(200));
    assert.ok(Math.hypot(cart[0] - there[0], cart[2] - there[2]) < 0.9, 'The cart stayed behind');
    // Walking straight at the car stops at its flank.
    await run(async () => {
      for (let i = 0; i < 260; i++) {
        const d = [-bot.head[0], -bot.head[2]],
          f = Math.atan2(-bot.m[117], -bot.m[119]),
          a = Math.atan2(-d[0], -d[1]) - f;
        bot.stick(-Math.sin(a), -Math.cos(a));
        await bot.frames();
      }
      bot.stick(0, 0);
    });
    const flank = await run(() => bot.head);
    assert.ok(Math.hypot(flank[0], flank[2]) > 0.8, 'Walked through the car ' + flank);
    // With the stick switched off the player stays put.
    await run(async () => {
      app.run('OPTIONS', app.s.settings | 16384);
      await bot.frames(20);
      bot.stick(0, 1);
      await bot.frames(60);
      bot.stick(0, 0);
      app.run('OPTIONS', app.s.settings & ~16384);
    });
    const parked = await run(() => bot.head);
    assert.ok(
      Math.hypot(parked[0] - flank[0], parked[2] - flank[2]) < 0.05,
      'Walked with the stick switched off',
    );

    // Two buttons on the cart raise and lower the player.
    await run(() => app.station(2, 0));
    await run(() => bot.frames(60));
    const eye = await run(() => bot.m[226]);
    await run(async () => {
      work.button(4, 0);
      await bot.frames(90);
    });
    const taller = await run(() => bot.m[226]);
    assert.ok(taller > eye + 0.02, `The height button did nothing (${eye}, ${taller})`);
    await run(async () => {
      for (let i = 0; i < 3; i++) work.button(5, 0);
      await bot.frames(90);
    });
    assert.ok((await run(() => bot.m[226])) < eye, 'The height button cannot lower the player');

    // A shorter arm brings the cart closer.
    const near = async (reach) =>
      run(async (reach) => {
        app.run('REACH', reach);
        app.station(3);
        await bot.frames(90);
        const c = bot.at(200),
          q = bot.head;
        return Math.hypot(c[0] - q[0], c[2] - q[2]);
      }, reach);
    const long = await near(78),
      short = await near(135);
    assert.ok(short < long - 0.08, `Reach does not move the cart (${short}, ${long})`);
    return 'walk, walls, cart, height and reach';
  });

/** Trace a circuit on the test panel with two probes, without the tablet. */
const circuit = (device) => () =>
  enter(
    device,
    async (page) => {
      await order(page, 0, 3);
      await page.evaluate(async () => {
        app.act('meter:3');
        await bot.frames(60);
      });
      const trail = await follow(page, 'circuit', (now) => now.id === 'meter.done');
      const seen = await page.evaluate(() => [...bot.seen]);
      for (const id of ['meter.dial', 'meter.black', 'meter.red', 'meter.log'])
        assert.ok(seen.includes(id), id + ' was never taught: ' + trail.join(' '));
      assert.equal(await page.evaluate(() => app.s.parts[3].known), 1);
      assert.ok(!(await page.evaluate(() => work.pad)), 'The test panel needed the tablet');
      return trail.length + ' actions';
    },
    '?mode=free',
  );

const scenarios = {
  'tracking-gesture': lostGesture,
  'tracking-thumb': lostThumb,
  'tracking-walk': lostStick,
  'tracking-ratchet': lostTool(false),
  'tracking-trigger': lostTool(true),
  'circuit-controllers': circuit('quest3s'),
  'circuit-hands': circuit('android'),
  'lesson-controllers': lesson('quest3s'),
  'lesson-hands': lesson('android'),
  'seated-raven': seatedRaven,
  body,
  'job-fuse': job(0, 3),
  'job-wiring': job(0, 4),
  'job-spark-plug': job(0, 22, 'quest3s'),
  'job-muffler': job(0, 73),
  'job-tire': job(0, 101),
  'job-brakes-hands': job(0, 103, 'android'),
  'job-traction': job(6, 97),
  'job-bike-chain': job(5, 76),
  'job-paint-truck': job(1, 139, 'quest3s'),
  'job-paint-bike': job(5, 139, 'android'),
  'job-paint': job(0, 139, 'quest3s'),
  'job-coolant': job(0, 14, 'quest3s'),
  'job-brake-fluid-hands': job(0, 137, 'android'),
  'job-weld-hands': job(1, 138, 'android'),
  career,
  'saved-v12': cassini,
  'seated-transmission-60': transmission(60),
  'seated-transmission-90': transmission(90),
  'drive-tarmac': payoff(0, 106, 0),
  'drive-gravel-hands': payoff(3, 103, 1, 'android'),
};
const wanted = process.argv[2] || '';
const queue = Object.entries(scenarios).filter(([name]) => name.includes(wanted));
const failed = [];
await Promise.all(
  Array.from({ length: Number(process.env.PAGES) || 3 }, async () => {
    while (queue.length) {
      const [name, fn] = queue.shift();
      const from = Date.now();
      try {
        await fn();
        console.log('ok', name, ((Date.now() - from) / 1000).toFixed(0) + ' s');
      } catch (e) {
        failed.push(name);
        console.log('FAIL', name, e.message.slice(0, 1500));
      }
    }
  }),
);
if (failed.length) throw Error('Failed: ' + failed.join(', '));
