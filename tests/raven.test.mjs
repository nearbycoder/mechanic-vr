import test from 'node:test';
import assert from 'node:assert/strict';
import { game, advance } from './driver.mjs';
import { Workshop } from '../web/controller.js';
import { Coach } from '../web/coach.js';
import { HandWork } from '../web/hands.js';
import { Camera } from '../web/graphics.js';
import { toolReading } from '../web/turn.js';
import { partId, toolId, instrument } from '../web/jobs.js';

async function raven() {
  const a = new Workshop(await game());
  a.init(new URLSearchParams('mode=0'));
  return a;
}
function press(a, cmd = a.model.items.find((item) => item.mood === 'primary').cmd) {
  a.act(cmd);
  if (a.stroke) a.progress(a.stroke.start + 2200);
}
function open(a) {
  for (let i = 0; i < 3; i++) press(a);
  assert.equal(a.s.nextStep, 'REMOVE');
}

test('the Raven relates the fading lamps to the meter without announcing a test result in advance', async () => {
  const a = await raven();
  a.act('key');
  for (let i = 0; i < 96; i++) advance(a.sim);
  a.feedback();
  assert.match(a.cases.sound[0], /clicking/);
  press(a);
  press(a);
  const { s } = a;
  const card = () => a.model.items.map((item) => item.text).join(' ');
  assert.equal(s.tests, 0);
  assert.equal(s.measured, 0);
  assert.match(card(), /lamps|lights/i);
  assert.ok(card().includes(instrument(s).spec));
  press(a);
  assert.equal(s.tests, 1);
  assert.ok(card().includes(instrument(s).value));
  assert.ok(card().includes(instrument(s).spec));
  assert.ok(s.measured < s.limitMin);
});

test('a rejected or stale box cannot debit the player, replace the wrong part or report a delivery', async () => {
  const a = await raven();
  const { s } = a;
  a.xr = true;
  open(a);
  const before = a.sim.save();
  press(a, 'service:REPLACE');
  assert.equal(a.tone, 'error');
  assert.deepEqual(a.sim.save(), before);
  press(a);
  press(a);
  press(a);
  assert.equal(s.nextStep, 'REPLACE');
  const work = new HandWork(a, () => {});
  const events = [];
  work.listeners.add((name) => events.push(name));
  work.mount(partId.battery, 1);
  assert.equal(s.current.state, 1);
  assert.match(a.note, /failed/);
  work.crate(partId.fuse, 0);
  assert.equal(s.cash, 850);
  assert.equal(s.current.health, 33);
  assert.ok(!events.includes('delivered'));
  work.crate(partId.battery, 0);
  assert.equal(s.nextStep, 'SEAT');
  work.crate(partId.battery, 1);
  assert.equal(s.cash, 755);
  assert.equal(s.costs, 95);
  assert.equal(s.current.stock, 0);
  assert.equal(events.filter((e) => e === 'delivered').length, 1);
  work.mount(partId.hood, 1);
  assert.equal(s.current.state, 1);
  work.mount(partId.battery, 0);
  assert.equal(s.nextStep, 'TIGHTEN');
});

test('wrong sockets, torque and order stop before a stroke or success feedback', async () => {
  const a = await raven();
  open(a);
  const { s } = a;
  a.sim.require('OPTIONS', s.settings | 2);
  a.act('socket:19');
  assert.equal(a.stageInput({ part: s.selected, bolt: 0 }, 'pointer'), false);
  assert.equal(a.stroke, null);
  assert.match(a.note, /10 mm/);
  assert.match(a.note, /19 mm/);
  assert.equal(s.current.loose, 0);
  a.act('match');
  for (let i = 0; i < 5; i++) press(a);
  assert.equal(s.nextStep, 'TIGHTEN');
  assert.equal(a.charge('TIGHTEN', 1, 'xr1'), false);
  assert.match(a.note, /bolt 1/i);
  a.act('torque:12');
  assert.equal(a.charge('TIGHTEN', 0, 'xr1'), false);
  assert.match(a.note, /8 Nm/);
  assert.equal(s.current.loose, 3);
  a.progress(a.notice + 1);
  assert.equal(a.note, '');
  assert.equal(a.tone, '');
  a.act('match');
  press(a);
  press(a);
  press(a);
  assert.equal(s.nextStep, 'DYNO');
});

test('the wrench never signals a seated terminal just before the click', async () => {
  const a = await raven();
  open(a);
  for (let i = 0; i < 5; i++) press(a);
  assert.ok(a.charge('TIGHTEN', 0));
  const { start, length } = a.stroke;
  a.progress(start + length * 0.999);
  new Camera().write(a.sim.x.input, 1.6, 0, 1 / 90);
  advance(a.sim, 1 / 90);
  const row = toolReading(a);
  assert.equal(a.s.current.loose, 3);
  assert.equal(row.value, '7.9 / 8 Nm');
  assert.equal(row.percent, 99);
  assert.notEqual(row.tone, '#55efab');
  a.progress(start + length + 1);
  assert.equal(a.s.current.loose, 2);
  assert.match(a.note, /^8 Nm/);
});

test('the instructor and confirmation follow the actual wrench setting within tolerance', async () => {
  const a = await raven();
  open(a);
  for (let i = 0; i < 5; i++) press(a);
  a.act('torque:-1');
  assert.equal(a.s.torque, 7);
  assert.equal(a.s.part.nm, 8);
  assert.equal(Coach.prototype.fill.call({ app: a }, 'Click at {nm} Nm'), 'Click at 7 Nm');
  press(a);
  assert.equal(a.s.current.loose, 2);
  assert.match(a.note, /^7 Nm/);
});

test('a handoff cancels a partial turn and the card follows the actual remaining terminal', async () => {
  const a = await raven();
  open(a);
  a.xr = true;
  const w = new HandWork(a, () => {});
  w.tool(toolId.ratchet, 1);
  w.bolt(0, 1);
  a.motion(0, 0.39);
  w.tool(toolId.torque, 0);
  w.free(0, 1);
  assert.equal(a.s.current.loose, 0);
  assert.equal(a.stroke, null);
  w.bolt(0, 0);
  assert.equal(a.stroke, null);
  w.tool(toolId.ratchet, 1);
  w.bolt(1, 1);
  a.motion(0, 1.3);
  w.free(1, 1);
  assert.equal(a.s.current.loose, 2);
  assert.equal(a.s.nextBolt, 0);
  assert.equal(Coach.prototype.fill.call({ app: a }, 'Bolt {bolt} of {bolts}'), 'Bolt 1 of 2');
});

test('bench replacement uses a reserved spare once, even if the button is pressed again', async () => {
  const a = await raven();
  open(a);
  press(a, 'buy:' + partId.battery);
  assert.equal(a.s.current.stock, 1);
  for (let i = 0; i < 3; i++) press(a);
  a.act('part:' + partId.battery);
  assert.ok(a.model.items.some((i) => i.cmd === 'replace'));
  press(a, 'replace');
  assert.equal(a.s.current.stock, 0);
  assert.equal(a.s.current.health, 100);
  assert.equal(a.s.cash, 755);
  assert.ok(!a.model.items.some((i) => i.cmd === 'replace'));
  press(a, 'replace');
  assert.equal(a.tone, 'error');
  assert.equal(a.s.costs, 95);
  assert.equal(a.s.cash, 755);
});
