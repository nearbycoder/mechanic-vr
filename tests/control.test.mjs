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
    if (prev === 'PIN') {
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
