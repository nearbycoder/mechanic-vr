import { test } from 'node:test';
import assert from 'node:assert/strict';
import { game, verify, work } from './driver.mjs';
import { vehicles } from '../content/vehicles.mjs';
import { parts, partId } from '../content/parts.mjs';
import { commissions, chapters } from '../content/commissions.mjs';
import { problems } from '../content/schema.mjs';
import { toolId, upgradeList } from '../content/tools.mjs';
const count = vehicles.length * chapters.length;
const n = vehicles.length;
const reason = (code) => problems[code][0];
test('earn every commission, verify all chosen faults and archive all medals without editing the save', async (t) => {
  const sim = await game(),
    { s } = sim;
  let totalSteps = 0,
    calls = 0;
  assert.equal(reason(sim.run('ACCEPT', 0, 3 + count)), 'INVALID');
  assert.equal(reason(sim.run('ACCEPT', 0, 3 + n)), 'LOCKED');
  assert.equal(sim.quote(0, 3 + n).lock, 96);
  const todo = new Set(Array.from({ length: count }, (_, i) => i + 3));
  while (todo.size) {
    for (const id of [9, 10, 11]) {
      if (!(s.upgrades & (1 << id)) && s.cash > upgradeList[id][2] + 500 && s.rank >= upgradeList[id][3])
        sim.require('UPGRADE', id);
    }
    const offer = Array.from(todo).find((i) => !sim.quote(0, i).lock);
    assert(offer, 'No way to advance at rank ' + s.rank + ' and $' + s.cash);
    const { vehicle: v, commission: level, seed, reward } = sim.quote(0, offer);
    const job = commissions[v].orders[level - 1];
    sim.require('ACCEPT', 0, offer);
    assert.equal(s.commission, level);
    assert.equal(s.roadNeed, 1);
    assert.equal(s.seed, seed);
    assert.equal(s.vehicle, v);
    assert.deepEqual(
      s.parts.flatMap((p, i) => (p.health > 0 && p.health < 55 ? [parts[i].key] : [])).sort(),
      [...job.parts].sort(),
    );
    if (level === 4) {
      const price = s.cash;
      sim.require('STAGE', 1);
      assert.equal(s.cash, price);
      assert.equal(s.paintGoal, commissions[v].paint);
    }
    totalSteps += work(sim, v === 0).length;
    if (level === 4) {
      assert.equal(s.paint, s.paintGoal);
      assert(s.hp >= s.powerGoal);
    }
    verify(sim);
    // No more tests than parts serviced: every call was right the first time.
    const right = !s.fresh && s.tests > 0 && s.tests <= s.service;
    calls += Number(right);
    sim.require('FINISH');
    assert.equal(s.fleet[v].book, level);
    assert.equal(s.commissions, count - todo.size + 1);
    assert.equal(s.nextPay, reward + s.award + (right ? Math.floor(reward / 8) : 0));
    assert.equal(s.award, level === 4 ? 1000 + 250 * s.car.rank : 0);
    assert(sim.restore(sim.save()));
    todo.delete(offer);
  }
  assert(calls > 0);
  t.diagnostic(totalSteps + ' service actions and ' + s.roadWins + ' road tests');
  assert.equal(s.medals, 2 ** n - 1);
  assert.equal(s.commissions, count);
  assert.equal(s.roadWins, count);
  assert.equal(s.rank, 5);
  // Archive survives trading the corresponding model.
  sim.require('BUY_CAR', 0, sim.quote(1, 0).reserve);
  sim.require('SELL', 0);
  assert.equal(s.fleet[0].book, 4);
  // Replaying does not mint another award. Incorrect paint prevents delivery.
  sim.require('ACCEPT', 0, 3 + 3 * n);
  work(sim);
  sim.require('SELECT', partId.finish);
  sim.require('PAINT', 0);
  for (const tool of [toolId.sander, toolId.spray]) {
    sim.require('TOOL', tool);
    sim.require('FIX');
  }
  assert.equal(s.nextStep, 'SAND');
  verify(sim);
  assert.equal(reason(sim.run('FINISH')), 'POWER');
  sim.require('PAINT', s.paintGoal);
  work(sim);
  verify(sim);
  sim.require('FINISH');
  assert.equal(s.award, 0);
  assert.equal(s.commissions, count);
  assert(s.tests > 0 && s.tests <= s.service);
  assert.equal(s.nextPay, s.reward + Math.floor(s.reward / 8));
  assert(sim.restore(sim.save()));
});
