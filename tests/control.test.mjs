import test from 'node:test';
import assert from 'node:assert/strict';
import { game, advance } from './driver.mjs';
import { Workshop } from '../web/controller.js';
import { partId, parts, signal, pinIndex } from '../web/jobs.js';
async function app(params = '') {
  const a = new Workshop(await game());
  a.init(new URLSearchParams(params));
  return a;
}
function perform(a, cmd) {
  a.act(cmd);
  if (a.stroke) a.progress(a.stroke.start + 2000);
}
function clickPrimary(a) {
  const primary = a.model.items.find((item) => item.mood === 'primary');
  assert(primary && primary.cmd, a.model.name + ' / ' + a.step() + ' / ' + a.page + ' / ' + a.note);
  perform(a, primary.cmd);
}
function doWork(a) {
  for (let i = 0; i < 800; i++) {
    const { s } = a;
    if (s.nextStep === 'DYNO') return;
    const prev = s.nextStep;
    if (a.page === 'transfer') {
      const m = a.sim.meter;
      clickPrimary(a);
      if (a.page === 'transfer') {
        if (m[146]) {
          for (let n = 0; n < 160 && m[133] < 0.96; n++) advance(a.sim, 0.04);
          a.feedback();
          clickPrimary(a);
        }
        for (let n = 0; n < 45 && (m[140] || !m[150]); n++) advance(a.sim, 0.1);
        a.feedback();
      }
    } else if (prev === 'PIN') {
      clickPrimary(a);
      for (let i = 0; i < 3; i++) {
        a.act('lead:' + i);
        a.act('pin:' + pinIndex(s, i));
      }
    } else if (prev === 'BALANCE') {
      clickPrimary(a);
      a.act('sector:' + ((s.sector + 4) % 8));
      for (let i = 0; i < 10 && a.weight !== s.weight; i++)
        a.act(a.weight < s.weight ? 'weight:5' : 'weight:-5');
      clickPrimary(a);
    } else if (prev === 'SELECT') {
      const id = s.parts.findIndex((d) => d.health && d.health < 55 && !d.known);
      a.act('part:' + id);
      perform(a, 'inspect');
      a.act('page:service');
    } else if (prev === 'TUNE') {
      clickPrimary(a);
      a.act('stage:1');
      a.act('map:' + (58 + (((s.vehicle + 1) * 11) % 31)));
      clickPrimary(a);
    } else clickPrimary(a);
    if (a.tone === 'error') assert.fail(a.note + ' ' + prev + ' ' + s.part.key + ' ' + a.page);
  }
  assert.fail('Stalled on ' + a.s.part.key + ' ' + a.s.nextStep);
}
function testCar(a) {
  clickPrimary(a);
  assert.equal(a.s.view, 6);
  a.act('throttle:75');
  for (let i = 0; i < 90; i++) advance(a.sim, 0.05);
  a.handleResult();
  assert(a.s.verified);
  clickPrimary(a);
  if (a.s.roadNeed) {
    clickPrimary(a);
    a.act('drive:1');
    for (let i = 0; i < 1800 && !a.sim.meter[13]; i++) {
      const m = a.sim.meter;
      a.fuel(m[3] > 73 ? 12 : 72, (m[14] - m[4]) * 46, 0);
      advance(a.sim, 0.032);
    }
    a.handleResult();
    assert.equal(a.s.road, 360);
    clickPrimary(a);
  }
  assert.equal(a.s.nextStep, 'FINISH');
  clickPrimary(a);
  assert.equal(a.page, 'invoice');
}
test('tablet controls complete full orders without bypassing menus', async () => {
  const a = await app();
  assert.equal(a.s.nextStep, 'SCAN');
  doWork(a);
  testCar(a);
  for (const mode of [4, 3, 2, 5, 6, 7]) {
    a.act('page:board');
    a.act('mode:' + mode);
    a.act('offer:0');
    clickPrimary(a);
    assert.equal(a.s.mode, mode);
    doWork(a);
    testCar(a);
  }
  assert.equal(a.s.jobs, 7);
});
test('sandbox and career can be suspended, exported and resumed independently', async () => {
  const a = await app();
  clickPrimary(a);
  clickPrimary(a);
  assert(a.s.parts[0].state === 1);
  a.act('mode:1');
  a.act('offer:5');
  clickPrimary(a);
  assert.equal(a.s.vehicle, 5);
  a.act('part:1');
  clickPrimary(a);
  assert.equal(a.s.parts[1].state, 1);
  const raw = a.saves.export();
  const b = await app();
  b.saves.import(raw);
  assert.equal(b.s.vehicle, 5);
  assert.equal(b.s.parts[1].state, 1);
  b.act('career');
  assert.equal(b.s.mode, 0);
  assert.equal(b.s.parts[0].state, 1);
  assert.throws(() => b.saves.import(raw.slice(1)));
  assert.throws(() => b.saves.import(JSON.stringify({ ...JSON.parse(raw), career: '{}' })));
  assert.equal(b.s.vehicle, 0);
  b.act('resumeSandbox');
  assert.equal(b.s.vehicle, 5);
});
test('a cancelled stroke does not modify a fastener or spend money', async () => {
  const a = await app();
  const s = a.s;
  clickPrimary(a);
  clickPrimary(a);
  clickPrimary(a);
  assert.equal(s.selected, partId.battery);
  assert.equal(s.nextStep, 'REMOVE');
  a.act('toggle:0');
  assert(a.charge('REMOVE', 0, 'mouse'));
  a.motion(0.01, 0.04);
  a.release('mouse');
  assert.equal(s.current.loose, 0);
  assert(a.charge('REMOVE', 0, 'mouse'));
  a.motion(0.01, 1.2);
  a.release('mouse');
  assert.equal(s.current.loose, 1);
  assert.equal(s.cash, 850);
});
test('every part page can be opened and each displayed pin reading is unambiguous', async () => {
  const a = await app('mode=1&vehicle=7');
  for (const q of parts.filter((p) => p.on(a.s.car))) {
    a.act('part:' + q.id);
    assert.equal(a.page, 'part');
    assert.equal(a.s.selected, q.id);
    assert(a.model.items.filter((o) => o.kind === 'button').length > 0);
  }
  assert.equal(new Set([0, 1, 2].map((i) => signal(a.s, i))).size, 3);
});

test('saved builds reopen with loose fasteners and survive cross-slot confirmation', async () => {
  const a = await app('mode=1&vehicle=0');
  a.act('part:0');
  clickPrimary(a);
  a.act('part:' + partId.battery);
  clickPrimary(a);
  assert.equal(a.s.current.loose, 1);
  a.act('layout');
  a.act('finish:1');
  assert.equal(a.page, 'invoice');
  assert.equal(a.s.active, 0);
  assert(a.model.items.some((x) => x.cmd === 'resumeSandbox'));
  a.act('career');
  a.act('mode:1');
  a.act('offer:7');
  clickPrimary(a);
  assert.equal(a.page, 'confirm');
  assert(a.model.items.some((x) => x.cmd === 'resumeSandbox'));
  a.act('resumeSandbox');
  assert.equal(a.s.vehicle, 0);
  assert.equal(a.s.active, 1);
  assert.equal(a.layout, 1);
  a.act('part:' + partId.battery);
  assert.equal(a.s.current.loose, 1);
  assert(a.model.items.some((x) => x.cmd === 'reverse'));
  a.act('reverse');
  assert.equal(a.s.manualStep, 'TIGHTEN');
  a.act('reverse');
  assert.equal(a.s.manualStep, 'REMOVE');
  a.act('reverse');
  clickPrimary(a);
  assert.equal(a.s.current.loose, 0);
  assert.equal(a.s.current.state, 0);
  assert(!a.model.items.some((x) => x.cmd === 'reverse'));
});

test('restored preferences are validated and applied alongside the active shop', async () => {
  const a = await app();
  a.act('volume:-10');
  a.act('quality:1');
  a.act('switch');
  const b = await app();
  const changed = [];
  b.hooks.volume = (n) => changed.push(n);
  b.hooks.quality = (n) => changed.push(n);
  const save = a.saves.export();
  b.restoreShop(save);
  assert.deepEqual(changed, [58, 1]);
  assert.deepEqual(b.saves.prefs, a.saves.prefs);
  const malformed = JSON.parse(save);
  malformed.options = '{';
  assert.throws(() => b.restoreShop(JSON.stringify(malformed)));
  assert.deepEqual(b.saves.prefs, a.saves.prefs);
  malformed.options = JSON.stringify({
    volume: 230,
    unmuted: -5,
    music: '99',
    voice: 119,
    sfx: null,
    quality: 99,
    switch: 'false',
    heard: [4],
    seat: 'no',
    streak: -3,
    top: 'many',
    coach: 0,
    trained: 1,
  });
  b.restoreShop(JSON.stringify(malformed));
  assert.deepEqual(b.saves.prefs, {
    volume: 100,
    unmuted: 68,
    music: 70,
    voice: 100,
    sfx: 100,
    quality: 0,
    switch: false,
    trained: false,
    coach: true,
    heard: [],
    seat: true,
    streak: 0,
    top: 0,
  });
});

test('daily offers refresh at UTC midnight while an accepted ticket keeps its original day', async () => {
  const a = await app('mode=6');
  const { s } = a;
  const original = s.today;
  a.act('offer:0');
  assert.equal(a.page, 'offer');
  const seed = a.sim.quote(6, 0).seed;
  a.refreshDay(original + 1);
  assert.equal(a.page, 'contracts');
  a.act('offer:0');
  clickPrimary(a);
  const next = s.seed;
  assert.notEqual(next, seed);
  assert.equal(s.started, original + 1);
  a.refreshDay(original + 2);
  assert.equal(s.today, original + 2);
  assert.equal(s.started, original + 1);
  assert.equal(s.seed, next);
  doWork(a);
  testCar(a);
  assert.equal(s.daily, original + 1);
  a.act('mode:6');
  a.act('offer:0');
  clickPrimary(a);
  assert.equal(s.started, original + 2);
});

test('diagnostic prompts advance to untested faults even when the known part is later in the list', async () => {
  const a = await app('mode=3');
  for (let i = 0; i < 3; i++) {
    a.enter(3, i);
    const faults = a.s.parts.flatMap((d, index) => (d.health && d.health < 55 ? [index] : []));
    assert.equal(faults.length, 2);
    a.act('part:' + faults[1]);
    perform(a, 'inspect');
    assert.equal(a.s.lastFault, faults[0]);
    a.act('part:' + faults[0]);
    perform(a, 'inspect');
    assert.equal(a.s.lastFault, 255);
  }
});

test('manufacturer book offers an accessible path through every stage and repeat orders', async () => {
  const a = await app();
  doWork(a);
  testCar(a);
  const command = (cmd) => {
    assert(
      a.model.items.some((item) => item.cmd === cmd),
      cmd + ' missing in ' + a.page,
    );
    a.act(cmd);
  };
  command('page:board');
  command('page:commissions');
  command('book:0');
  command('offer:21');
  assert(!a.model.items.some((item) => item.cmd === 'accept'));
  command('book:0');
  // Gain rank by completing other makes and orders through the regular menus.
  for (const v of [0, 1, 2, 0, 1, 2, 0, 1, 2, 0, 0]) {
    if (a.page !== 'book' || a.book !== v) {
      a.act('page:board');
      command('page:commissions');
      command('book:' + v);
    }
    const stage = Math.min(a.s.fleet[v].book, 3);
    command('offer:' + (3 + v + 18 * stage));
    assert(a.preview?.car.id === v);
    command('accept');
    assert.equal(a.s.commission, stage + 1);
    assert(!a.preview);
    doWork(a);
    testCar(a);
    command('book:' + v);
  }
  assert.equal(a.s.commissions, 10);
  assert.equal(a.s.medals, 1);
  assert.equal(a.s.award, 0);
});

test('physical strokes accumulate only driving travel, stop on a short release and preserve accessible inputs', async () => {
  const a = await app(),
    { s } = a;
  const pulses = [];
  a.hooks.pulse = (...args) => pulses.push(args);
  for (let i = 0; i < 3; i++) clickPrimary(a);
  a.act('toggle:10');
  assert(a.charge('REMOVE', 0, 'xr0'));
  assert(a.stroke.physical);
  a.motion(0, -0.5);
  a.progress(a.stroke.start + 20000);
  assert.equal(a.stroke.progress, 0);
  a.release('xr0');
  assert.equal(s.current.loose, 0);
  // A stuck bolt holds against a light pull and gives nothing back.
  assert(a.charge('REMOVE', 0, 'pointer'));
  a.motion(0, 0.2);
  a.progress(a.stroke.start + 300);
  assert(a.stroke.progress > 0.03 && a.stroke.progress < 0.1);
  assert.equal(a.sim.meter[267], 0);
  a.release('pointer');
  assert.equal(s.current.loose, 0);
  assert(a.charge('REMOVE', 0, 'pointer'));
  a.motion(0, 0.46);
  a.progress(a.stroke.start + 300);
  const partial = a.stroke.progress;
  assert(partial > 0.2 && partial < 0.4);
  a.motion(0, 0.03);
  a.progress(a.stroke.start + 12000);
  assert.equal(a.stroke.progress, partial);
  a.motion(0, 0.8);
  a.release('pointer');
  assert(pulses.length >= 2);
  assert.equal(s.current.loose, 1);
  clickPrimary(a);
  assert.equal(s.current.loose, 3);
  assert(a.charge('PULL', 255, 'xr0'));
  a.motion(0.047, 0);
  a.progress(a.stroke.start + 4000);
  assert.equal(s.current.state, 0);
  a.motion(0.13, 0);
  a.release('xr0');
  assert.equal(s.current.state, 1);
  clickPrimary(a);
  clickPrimary(a);
  assert.equal(s.current.state, 2);
  const bolt = s.nextBolt;
  assert(a.charge('TIGHTEN', bolt, 'xr1'));
  a.motion(0, 1.17);
  a.progress(a.stroke.start + 4000);
  assert.equal(s.current.loose, 3);
  assert.equal(a.stroke.progress, 0);
  a.motion(0, -0.4);
  a.release('xr1');
  assert.equal(s.current.loose, 3 - (1 << bolt));
  a.act('switch');
  assert(!(s.settings & 1024));
  assert(a.charge('TIGHTEN', s.nextBolt, 'xr1'));
  assert(!a.stroke.physical);
  a.progress(a.stroke.start + 2000);
  assert.equal(s.current.loose, 0);
});
