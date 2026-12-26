import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { game, advance } from './driver.mjs';
import { Workshop } from '../web/controller.js';
import { Coach } from '../web/coach.js';
import { GarageAudio } from '../web/sound.js';
import { pitLines } from '../web/pit.js';
import { partId, vehicles } from '../web/jobs.js';

async function shop() {
  const events = [];
  const a = new Workshop(await game(), { feedback: (event) => events.push(event) });
  a.init(new URLSearchParams('mode=0'));
  function next() {
    a.act(a.model.items.find((item) => item.mood === 'primary').cmd);
    if (a.stroke) {
      const { start, length } = a.stroke;
      for (const n of [0.15, 0.45, 0.75, 1.1]) a.progress(start + length * n);
    }
  }
  return { a, events, next };
}

test('only a fitted socket clicks, the return pawl follows the wrist and torque waits for a committed bolt', async () => {
  const { a, events, next } = await shop();
  for (let i = 0; i < 3; i++) next();
  a.act('socket:19');
  events.length = 0;
  assert.equal(a.charge('REMOVE', 0), false);
  assert.deepEqual(events, ['error']);
  a.act('socket:10');
  a.act('toggle:10');
  events.length = 0;
  assert.ok(a.charge('REMOVE', 0, 'pointer'));
  assert.deepEqual(events, ['socket']);
  a.motion(0, -0.21);
  a.motion(0, -0.04);
  a.motion(0, -0.03);
  assert.deepEqual(events, ['socket', 'pawl']);
  a.release('pointer', true);
  assert.equal(a.s.current.loose, 0);
  events.length = 0;
  next();
  assert.deepEqual(events, ['socket', 'pawl', 'pawl', 'ok']);
  for (let i = 0; i < 4; i++) next();
  assert.equal(a.s.nextStep, 'TIGHTEN');
  events.length = 0;
  assert.ok(a.charge('TIGHTEN', a.bolt(), 'pointer'));
  a.release('pointer', true);
  assert.deepEqual(events, ['socket']);
  next();
  assert.equal(events.at(-1), 'detent');
  assert.equal(events.filter((event) => event === 'detent').length, 1);
});

test('master mute round-trips the chosen level and leaves the three channel settings alone', async () => {
  const { a } = await shop();
  a.act('volume:-10');
  a.act('voice:-20');
  a.act('music:-100');
  a.act('sfx:-10');
  a.act('mute');
  const b = (await shop()).a;
  b.restoreShop(a.saves.export());
  assert.equal(b.saves.prefs.volume, 0);
  b.act('mute');
  const { volume, voice, music, sfx } = b.saves.prefs;
  assert.deepEqual([volume, voice, music, sfx], [58, 80, 0, 90]);
});

test('the cue sheet matches the spoken captions and only compact game-ready MP3s ship', () => {
  const { path, music, takes, effects } = JSON.parse(readFileSync('docs/pit.json'));
  assert.deepEqual(pitLines, takes);
  const names = Object.keys({ ...music, ...takes, ...effects }).map((id) => id + '.mp3');
  assert.deepEqual(readdirSync(path).sort(), names.sort());
  let bytes = 0;
  for (const file of names) {
    const { size } = statSync(path + '/' + file);
    assert.ok(size > 4000, file);
    bytes += size;
  }
  assert.ok(bytes < 800000, bytes + ' bytes for the whole pit mix');
});

test('silent play keeps the relay clue specific to the untested first car and never repeats a callout', async () => {
  const { a, next } = await shop();
  a.act('mute');
  const mix = new GarageAudio(a);
  const said = [];
  a.hooks.caption = (text) => {
    if (text) said.push(text);
  };
  mix.order(true);
  mix.unlock();
  const tick = (t, lesson = false) => mix.pit.update(t, a.sim.meter, lesson);
  tick(0);
  tick(250);
  assert.equal(a.caption, pitLines.raven);
  const key = (t) => {
    a.sim.key(1);
    for (let i = 0; i < 84; i++) advance(a.sim);
    tick(t);
    assert.equal(a.sim.meter[261], 3);
    assert.equal(a.caption, '');
    a.sim.key(0);
    for (let i = 0; i < 15; i++) advance(a.sim);
    tick(t + 250);
  };
  key(5000);
  assert.equal(a.caption, pitLines.voltage);
  key(23000);
  for (let i = 0; i < 3; i++) next();
  assert.equal(a.s.parts[partId.battery].known, 1);
  mix.order(true);
  tick(40000);
  tick(42000);
  assert.deepEqual(said, [pitLines.raven, pitLines.voltage]);
  assert.equal(mix.ac, null);
});

test('a late XR entry or lesson restart always begins with one full welcome', async () => {
  const { a } = await shop();
  const calls = [];
  a.hooks.speak = (id) => calls.push(id);
  // Drive the real lesson without the WebGL card surfaces.
  const coach = Object.assign(Object.create(Coach.prototype), {
    app: a,
    work: { on: true },
    since: 0,
    draw() {},
  });
  coach.begin();
  coach.step(15000);
  assert.equal(coach.id, 'welcome');
  coach.step(17500);
  assert.deepEqual(calls, ['welcome']);
  coach.begin();
  coach.step(30000);
  coach.step(32500);
  assert.equal(coach.id, 'welcome');
  assert.deepEqual(calls, ['welcome', 'welcome']);
  coach.step(32700);
  assert.equal(coach.id, 'fit');
});

test('the engineer leaves the lesson, electric dyno, saved work and free delivery quiet', async () => {
  const { a } = await shop();
  const mix = new GarageAudio(a);
  a.act('mute');
  mix.set(0);
  const tick = (t, lesson = false) => mix.pit.update(t, a.sim.meter, lesson);
  mix.order(true);
  tick(0, true);
  tick(400, true);
  tick(5000);
  assert.ok(!a.caption);
  a.enter(1, vehicles.find((v) => v.electric).id);
  mix.order(true);
  a.act('dyno');
  assert.equal(a.s.view, 6);
  tick(6000);
  assert.ok(!a.caption);
  a.act('park');
  assert.ok(a.sim.restore(JSON.parse(readFileSync('tests/fixtures/v3-v12.json'))));
  mix.order(false);
  tick(8000);
  tick(8600);
  assert.ok(!a.caption);
  a.enter(1, 0);
  a.act('finish:1');
  assert.ok(a.bill.free);
  tick(a.bill.at + 500);
  assert.ok(!a.caption);
});

test('the engineer never asks for revs after the player has already spun the rollers', async () => {
  const { a } = await shop();
  a.act('mute');
  const mix = new GarageAudio(a);
  for (const first of [0.75, 0]) {
    a.enter(1, 0);
    mix.order(true);
    a.act('dyno');
    assert.equal(a.s.view, 6);
    const throttle = (value, now) => {
      a.act('throttle:' + value * 100);
      advance(a.sim);
      assert.equal(a.sim.meter[15], value);
      mix.pit.update(now, a.sim.meter, false);
    };
    throttle(first, 0);
    if (!first) assert.equal(a.caption, pitLines.rollers);
    throttle(0.75, 500);
    assert.ok(!a.caption);
    throttle(0, 1000);
    assert.ok(!a.caption);
    a.act('park');
  }
});

test('late speech and tool decodes cannot cross a mute, handoff or replacement order', async () => {
  const { a } = await shop();
  const mix = new GarageAudio(a);
  const clip = Promise.withResolvers();
  mix.ac = { state: 'running', currentTime: 1 };
  mix.cache['pit/ticket'] = clip.promise;
  const speech = mix.speak('ticket', true);
  assert.ok(mix.speaking());
  mix.hush();
  assert.ok(!mix.speaking());
  clip.resolve({ duration: 2 });
  await speech;
  assert.ok(!mix.voice);
  const starts = [];
  mix.spawn = (name, gain, offset) => starts.push([name, offset]);
  for (const why of ['switch', 'mute', 'order', 'repeat']) {
    const metal = Promise.withResolvers();
    mix.cache.metal = metal.promise;
    a.stroke = {};
    const first = mix.shot('metal', 0.4, 1, null, 0.2, 1, a.stroke);
    if (why === 'switch') a.stroke = null;
    if (why === 'mute') mix.clearEffects();
    if (why === 'order') mix.order(true);
    if (why === 'repeat') mix.shot('metal', 0.4, 2, null, 0.2, 1, a.stroke);
    metal.resolve({});
    await first;
  }
  assert.deepEqual(starts, [['metal', 2]]);
});
