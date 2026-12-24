// The hands-first bay, played by a robot that only follows the instructor.
//   node tests/hands.mjs            everything, three pages at a time
//   node tests/hands.mjs lesson     only scenarios whose name matches
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { chromiumTest } from './chrome.mjs';
import { start } from './emulator.mjs';
import { board, clock, uncapped } from './robot.mjs';

const shots = '.work/shots';
mkdirSync(shots, { recursive: true });

async function enter(device, fn, query = '') {
  await chromiumTest(
    async ({ page, url }) => {
      await page.addInitScript({ content: clock + start(device) });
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
    for (const id of [
      'fit',
      'cart',
      'grab',
      'stow',
      'scan.port',
      'hood.open',
      'ratchet.turn',
      'pull',
      'seat',
      'torque.turn',
      'dyno.lever',
      'finish',
      'walk',
      'tablet',
    ])
      assert.ok(trail.includes(id), 'The lesson never taught ' + id);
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
        await order(page, vehicle, part);
        assert.equal(await page.evaluate(() => app.s.nextStep), 'SCAN');
        const trail = await follow(
          page,
          `job-${vehicle}-${part}`,
          (now) => !now.active || ['DYNO', 'FINISH', 'DRIVE'].includes(now.step),
        );
        const health = await page.evaluate((p) => app.s.parts[p].health, part);
        // A weld or a clean-up restores less than a new part does.
        assert.ok(health >= 75, 'The part was never repaired (' + health + ')');
        assert.ok(!(await page.evaluate(() => work.pad)), 'A repair needed the tablet');
        return trail.length + ' actions';
      },
      '?mode=free',
    );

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

const scenarios = {
  'lesson-controllers': lesson('quest3s'),
  'lesson-hands': lesson('android'),
  body,
  'job-fuse': job(0, 3),
  'job-wiring': job(0, 4),
  'job-spark-plug': job(0, 22, 'quest3s'),
  'job-muffler': job(0, 73),
  'job-tire': job(0, 101),
  'job-brakes-hands': job(0, 103, 'android'),
  'job-traction': job(6, 97),
  'job-bike-chain': job(5, 76),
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
