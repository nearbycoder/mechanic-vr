// Public ABI only. No shortcuts into the state machine, even for round trips.
import { Simulation } from '../web/simulation.js';
import { parts, prerequisites } from '../content/parts.mjs';
import { readFileSync } from 'node:fs';
import * as abi from '../vendor/blood-xr/host/abi.js';
import { toolId } from '../content/tools.mjs';
import assert from 'node:assert/strict';
export const wasm = readFileSync(new URL('../dist/mechanic.wasm', import.meta.url));
export const game = (day = 21000) => Simulation.load(wasm, day);
export function advance(sim, dt = 1 / 60) {
  const { x } = sim;
  x.input[abi.IN_DT] = dt;
  x.input[abi.IN_TIME] += dt;
  x.frame();
  sim.observe();
}
export function work(sim, save = false, stop) {
  const { s } = sim;
  const req = (...a) => sim.require(...a);
  const log = [];
  for (let i = 0; i < 1000; i++) {
    const { nextStep: step, targetPart: p, nextBolt: bolt } = s;
    log.push([step, parts[p].key, bolt]);
    if (step === 'DYNO' || step === 'DRIVE' || step === 'FINISH' || stop?.(s)) return log;
    req('ASSIST');
    switch (step) {
      case 'SCAN':
        req('SCAN');
        break;
      case 'SELECT': {
        const p = s.parts.findIndex((p) => p.health && p.health < 55 && p.known === 0);
        req('SELECT', p);
        req('TOOL', parts[p].test);
        req('TEST');
        break;
      }
      case 'TEST':
        req('TEST');
        break;
      case 'LIFT':
        req('LIFT', 2);
        break;
      case 'PULL':
        req('PULL');
        break;
      case 'SEAT':
        req('SEAT');
        break;
      case 'TIGHTEN':
        req('TIGHTEN', bolt);
        break;
      case 'REMOVE':
        req('REMOVE', bolt);
        break;
      case 'REPLACE':
        if (!s.current.stock) req('BUY', p);
        req('REPLACE');
        break;
      case 'PIN':
        for (let j = 0; j < 3; j++)
          req('PIN', j, (j * (1 + (Math.floor(s.seed / 5) % 2)) + 1 + (s.seed % 3)) % 3);
        break;
      case 'BALANCE':
        req('BALANCE', (s.sector + 4) % 8, s.weight);
        break;
      case 'TUNE':
        if (!s.stage) req('STAGE', 1);
        req('TUNE', 58 + (((s.vehicle + 1) * 11) % 31));
        break;
      case 'SAND':
      case 'SPRAY':
      case 'WASH':
      case 'FIX':
      case 'POLISH':
      case 'WELD':
      case 'FILL':
        req('FIX');
        break;
      default:
        throw Error('No way to proceed ' + JSON.stringify(log.slice(-4)));
    }
    if (save) assert(sim.restore(sim.save()));
  }
  throw Error('Stalled ' + JSON.stringify(log.slice(-6)));
}
export function verify(sim) {
  const { s } = sim;
  sim.require('TOOL', toolId.dyno);
  sim.require('DYNO');
  sim.require('FUEL', 80, 100, 0);
  for (let i = 0; i < 160 && !s.verified; i++) advance(sim, 1 / 30);
  assert.equal(s.verified, 1);
  sim.require('PARK');
  if (s.roadNeed) {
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
}
export function teardown(sim) {
  const { s } = sim;
  const order = [];
  function take(i) {
    if (s.parts[i].state === 1) return;
    for (const id of prerequisites(parts[i], s.car)) take(id);
    sim.require('SELECT', i);
    if (!s.lift && parts[i].lift) {
      sim.require('TOOL', toolId.lift);
      sim.require('LIFT', 3);
    }
    for (let j = 0; j < s.station; j++) {
      sim.require('ASSIST', 1);
      sim.require('REMOVE', j);
    }
    sim.require('ASSIST', 1);
    sim.require('PULL');
    order.push(i);
  }
  for (const p of parts) if (p.on(s.car) && p.id < 138) take(p.id);
  assert.equal(s.missing, s.count - 3);
  for (const i of order.reverse()) {
    sim.require('SELECT', i);
    if (!s.current.balanced) {
      sim.require('TOOL', toolId.balancer);
      sim.require('BALANCE', (s.sector + 4) % 8, s.weight);
    }
    sim.require('ASSIST', 1);
    sim.require('SEAT');
    while (s.current.loose) {
      sim.require('ASSIST', 1);
      sim.require('TIGHTEN', s.selectedBolt);
    }
  }
  assert.equal(s.missing, 0);
  return order.length;
}
