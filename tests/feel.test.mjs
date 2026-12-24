// The parts of the game that carry its rewards: a car that describes its own
// fault, a bolt that fights back, a call that pays, and the car as it came in.
import test from 'node:test';
import assert from 'node:assert/strict';
import { game, advance, verify, work } from './driver.mjs';
import { Workshop } from '../web/controller.js';
import { heard, signOf, lookAlikes } from '../content/signs.mjs';
import { known, rows, compare } from '../web/difference.js';
import { parts, partId as id } from '../content/parts.mjs';
import { toolId } from '../content/tools.mjs';
import { vehicles } from '../content/vehicles.mjs';

const [off, dead, click, crank, running] = [0, 1, 2, 3, 4];

async function bench(vehicle = 0, ...faults) {
  const sim = await game();
  sim.require('ACCEPT', 1, vehicle);
  for (const p of faults) sim.require('CUSTOM_FAULT', p);
  return sim;
}
/** Hold the key until the engine has told its story, then let go. */
function turnKey(sim, seconds = 4) {
  const seen = new Set();
  sim.key(1);
  for (let t = 0; t < seconds; t += 1 / 60) {
    advance(sim);
    seen.add(sim.meter[256]);
  }
  sim.key(0);
  for (let i = 0; i < 30; i++) advance(sim);
  return { seen, story: heard[sim.meter[261] - 1]?.[0] };
}

test('the key gives each kind of fault its own sound, and a repaired car starts cleanly', async () => {
  for (const [car, part, story, phase] of [
    [0, id.fuse, 'Dead silence', dead],
    [0, id.battery, 'Fast clicking', click],
    [0, id.starter, 'A slow, heavy crank', crank],
    [0, id.ignition, 'It starts, then dies', running],
    [0, id.plug1, 'One beat is missing', running],
    [0, id.belt, 'A sharp squeal', running],
    [0, id.muffler, 'A loud roar', running],
    [0, id.brakeFL, 'It sounds healthy', running],
  ]) {
    const sim = await bench(car, part);
    const record = () => sim.save().words.with(18, 0); // all but the clock
    const words = record();
    const { seen, story: told } = turnKey(sim);
    assert.equal(told, story, parts[part].key);
    assert(seen.has(phase), parts[part].key);
    if (phase !== running) assert(!seen.has(running), parts[part].key);
    // Listening costs nothing and proves nothing.
    assert.deepEqual(record(), words);
  }
  const sim = await bench(0, id.battery);
  turnKey(sim);
  assert.equal(sim.meter[262], 0);
  work(sim);
  const { seen, story } = turnKey(sim);
  assert.equal(story, 'It runs sweetly');
  assert(seen.has(crank) && seen.has(running));
  assert.equal(sim.meter[262], 1);
  assert(sim.meter[258] > 300);
  // A second turn stops it, and so does leaving the bay.
  turnKey(sim, 0.3);
  assert.equal(sim.meter[256], off);
});

test('an unfinished car stays silent, an electric car never cranks, and bad input is ignored', async () => {
  const sim = await bench(0);
  sim.require('SELECT', id.muffler);
  sim.require('TOOL', toolId.lift);
  sim.require('LIFT', 2);
  sim.require('ASSIST');
  sim.require('TOOL', toolId.ratchet);
  sim.require('REMOVE', 0);
  assert.equal(turnKey(sim).story, 'Not ready yet');
  const ev = vehicles.findIndex((v) => v.electric);
  const quiet = await bench(ev);
  const { seen, story } = turnKey(quiet);
  assert.equal(story, 'It runs sweetly');
  assert(!seen.has(crank));
  for (const bad of [NaN, -1, 2, Infinity]) quiet.key(bad);
  advance(quiet);
  assert(Number.isFinite(quiet.meter[259]));
});

test('every bolt holds, then lets go: bigger and older ones hold longer', async () => {
  const hold = async (vehicle, part) => {
    const sim = await bench(vehicle);
    sim.require('SELECT', part);
    sim.require('TOOL', toolId.ratchet);
    sim.effort('REMOVE', 0, 0);
    for (let turn = 0.03; turn < 1; turn += 0.03) {
      const done = sim.effort('REMOVE', 0, turn);
      advance(sim);
      if (sim.meter[267]) return turn;
      assert(done <= 0.1, 'it must not turn before it breaks loose');
      assert(sim.meter[266] > 0);
    }
    return Infinity;
  };
  const modern = vehicles.findIndex((v) => v.year >= 1990 && !v.electric && !v.bike);
  const [small, large] = [await hold(0, id.belt), await hold(0, id.wheelFL)];
  assert(small < large && large < 0.7, small + ' / ' + large);
  assert((await hold(modern, id.belt)) < small);
});

test('three suspects always include the culprit, and only the right call settles the work order', async () => {
  const a = new Workshop(await game());
  a.init(new URLSearchParams());
  const { s, sim } = a;
  // The very first job is taught, never guessed.
  assert.equal(a.cases.question, null);
  work(sim);
  verify(sim);
  sim.require('FINISH');
  let asked = 0;
  for (let offer = 0; offer < 3; offer++) {
    if (sim.run('ACCEPT', 0, offer)) continue;
    a.redraw(true);
    assert.equal(a.cases.question, null, 'nothing to choose before the scan');
    sim.require('TOOL', toolId.scanner);
    sim.require('SCAN');
    const { question } = a.cases;
    if (question) {
      asked++;
      const { truth, list } = question;
      assert.equal(list.length, 3);
      assert.equal(new Set(list).size, 3);
      assert(list.includes(truth) && s.parts[truth].health < 55);
      for (const p of list) {
        assert(s.parts[p].health > 0 && signOf(p).length > 10);
        if (p !== truth) assert(s.parts[p].known !== 1);
      }
      const cards = a.cases.cards();
      assert.equal(new Set(cards.map((card) => card.sign)).size, 3);
      // A wrong call opens that part and leaves the question standing.
      const wrong = list.findIndex((p) => p !== truth);
      a.act('suspect:' + wrong);
      assert.equal(s.selected, list[wrong]);
      assert.equal(a.cases.question?.truth, truth);
      a.act('suspect:' + list.indexOf(truth));
      assert.equal(a.cases.question, null);
    }
    sim.require('ABANDON');
  }
  assert(asked > 0);
});

test('every fault has a sign of its own and look-alikes that are really fitted', () => {
  for (const p of parts) {
    if (!p.fault || p.id >= id.rail) continue;
    assert(signOf(p.id), p.key + ' has no sign');
    assert(signOf(p.id).length <= 54, p.key + ' does not fit on a clipboard');
    for (const other of lookAlikes(p.id, () => true)) {
      assert.notEqual(other, p.id);
      assert(signOf(other), p.key);
    }
    assert.equal(lookAlikes(p.id, () => false).length, 0);
  }
  assert.equal(heard.length, 20);
});

test('the right first test and an optional road test both add to the bill, extra tests do not', async () => {
  const pay = async ({ road = false, guesses = 0 }) => {
    const sim = await game(),
      { s } = sim;
    sim.require('ACCEPT', 0, 0);
    work(sim);
    verify(sim);
    sim.require('FINISH');
    const offer = [0, 1, 2].find((i) => !sim.quote(0, i).lock);
    sim.require('ACCEPT', 0, offer);
    work(sim);
    for (let i = 0; i < guesses; i++) {
      const p = s.parts.findIndex((d, n) => d.health && d.known !== 1 && parts[n].test === toolId.meter);
      sim.require('SELECT', p);
      sim.require('ASSIST');
      sim.require('TOOL', parts[p].test);
      sim.require('TEST');
    }
    verify(sim);
    if (road && !s.roadNeed) {
      sim.require('DRIVE');
      sim.observe();
      for (let i = 0; i < 1400 && !sim.meter[13]; i++) {
        const steer = 100 + Math.round(Math.max(-100, Math.min(100, (sim.meter[14] - sim.meter[4]) * 38)));
        sim.require('FUEL', sim.meter[3] > 92 ? 5 : 75, steer, 0);
        advance(sim, 1 / 30);
      }
      assert.equal(s.road, 360);
      sim.require('PARK');
    }
    const { reward, roadNeed } = s;
    sim.require('FINISH');
    return { reward, roadNeed, extra: s.nextPay - reward };
  };
  const plain = await pay({});
  assert.equal(plain.extra, Math.floor(plain.reward / 8));
  assert.equal((await pay({ guesses: 3 })).extra, 0);
  const driven = await pay({ road: true });
  if (!driven.roadNeed)
    assert.equal(driven.extra, Math.floor(driven.reward / 8) + Math.floor(driven.reward / 10));
});

test('the road test measures the car against itself as it arrived', async () => {
  const measure = async (part) => {
    const sim = await bench(0, ...(part === undefined ? [] : [part]));
    const wear = sim.s.parts.map((p) => p.health);
    work(sim);
    sim.past(wear);
    const now = sim.s.parts.map((p) => p.health);
    verify(sim);
    sim.require('DRIVE');
    for (let i = 0; i < 4; i++) advance(sim, 1 / 30);
    // The older car only borrows the shop for its measurements.
    assert.deepEqual(
      sim.s.parts.map((p) => p.health),
      now,
    );
    assert.equal(sim.s.faults, 0);
    return { sim, m: sim.meter };
  };
  const { sim, m } = await measure(id.brakeFL);
  assert(known(m));
  assert(m[274] > m[275] + 0.5, 'worn brakes must stop later');
  assert(rows(m).some(([name, , , better]) => name === 'Stops from 100' && better));
  assert(compare(m).some((line) => /shorter/.test(line)));
  // The ghost starts ahead and a driven car can pass it.
  assert(m[282] > 0);
  for (let i = 0; i < 1400 && !sim.meter[13]; i++) {
    const steer = 100 + Math.round(Math.max(-100, Math.min(100, (m[14] - m[4]) * 38)));
    sim.require('FUEL', m[3] > 135 ? 5 : 100, steer, 0);
    advance(sim, 1 / 30);
  }
  assert.equal(sim.s.road, 360);
  assert.equal(m[285], 1);

  const engine = await measure(id.carb);
  assert(engine.m[273] > engine.m[272] + 1, 'a worn carburetor costs power');
  const stuck = await measure(id.battery);
  assert.match(compare(stuck.m)[0], /tow truck/);
  assert(rows(stuck.m).every(([, before]) => before === 'Would not start' || /hp/.test(before)));
  const healthy = await measure();
  assert.deepEqual(compare(healthy.m), ['It drives just like it should.']);

  // Without a record there is no ghost and no claim.
  const blank = await bench(0);
  verify(blank);
  blank.require('DRIVE');
  advance(blank);
  assert(!known(blank.meter));
  assert.deepEqual(rows(blank.meter), []);
});

test('the record of an arrival survives a reload and belongs to one order', async () => {
  const store = {};
  const shared = {
    getItem: (k) => store[k] ?? null,
    setItem: (k, v) => (store[k] = String(v)),
    removeItem: (k) => delete store[k],
  };
  const before = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { value: shared, configurable: true });
  try {
    const a = new Workshop(await game());
    a.init(new URLSearchParams());
    a.past.sync();
    const wear = a.past.wear.slice();
    assert.equal(wear[id.battery], a.s.parts[id.battery].health);
    work(a.sim);
    a.past.sync();
    assert.deepEqual(a.past.wear, wear, 'repairs must not touch the record');
    const slot = Object.keys(store).find((k) => k.endsWith('.arrivals'));
    assert(slot);
    store[slot] = '{broken';
    const b = new Workshop(await game());
    b.init(new URLSearchParams());
    b.past.sync();
    assert(b.past.wear.length === parts.length);
  } finally {
    if (before) Object.defineProperty(globalThis, 'localStorage', before);
    else delete globalThis.localStorage;
  }
});
