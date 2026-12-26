// A typed view onto Blood's public ABI. Storage, labels and presentation
// belong here. Eligibility, transitions, prices and effects belong in Blood.
import { Experience } from '../vendor/blood-xr/host/core.js';
import { durable, telemetry, partFields, fleetFields, command, problems, steps } from '../content/schema.mjs';
import { vehicles } from '../content/vehicles.mjs';
import { parts } from '../content/parts.mjs';

const keys = Object.keys(durable);
const fleetAt = keys.length + partFields.length * parts.length;
const wearAt = fleetAt + fleetFields.length * vehicles.length;
export const saveWords = wearAt + parts.length * vehicles.length;
const total = saveWords + telemetry.length;
// 64 service + 64 headset + frame-specific diagnostics. Never reclaim
// the last bolt or a controller word for another device.
// Words 160 and up carry the hands-first cart, its events and the instructor.
// From 256 on, the engine in the bay and the car as it came in.
const meterWords = 288;
export const currentDay = () => Math.floor(Date.now() / 86400000);
export const key = 'mechanic-vr.shop.v1';

// The storage key stays fixed. The embedded schema version identifies the
// layout. V1 vehicles recorded a single condition for the whole assembly.
function upgradeV1(words) {
  const fields = 63,
    components = 141,
    width = 8,
    models = 18,
    spec = 10;
  const oldCars = fields + components * width;
  if (words.length !== oldCars + models * spec) return null;
  const next = new Uint32Array(saveWords);
  next.set(Object.values(durable));
  next.set(words.slice(0, fields));
  for (let i = 0; i < components; i++) {
    const base = fields + i * width;
    next.set(words.slice(base, base + width), keys.length + i * partFields.length);
  }
  for (let i = 0; i < models; i++) {
    const base = oldCars + i * spec;
    next.set(words.slice(base, base + spec), fleetAt + i * fleetFields.length);
    if (!words[base]) continue;
    for (const p of parts) if (p.on(vehicles[i])) next[wearAt + i * parts.length + p.id] = words[base + 7];
  }
  return next;
}

// The old ledger charged all purchases immediately. Leave their reservation
// costs at zero, even when those spares are still on the shelf.
function upgradeLedger(words, version) {
  const header = version === 2 ? 76 : 85;
  const oldFleet = header + 141 * 8;
  if (words.length !== oldFleet + 18 * (13 + 141)) return null;
  const next = new Uint32Array(saveWords);
  next.set(Object.values(durable));
  next.set(words.slice(0, header));
  for (let i = 0; i < 141; i++) {
    const base = header + i * 8;
    next.set(words.slice(base, base + 8), keys.length + i * partFields.length);
  }
  next.set(words.slice(oldFleet), fleetAt);
  return next;
}

export class Simulation {
  static async load(source = fetch(new URL('../mechanic.wasm', import.meta.url)), day = currentDay()) {
    return new Simulation(await Experience.load(source), day);
  }
  constructor(x, day) {
    this.x = x;
    this.readAt = x.e.blood_alloc(total * 4, 16);
    this.quoteAt = x.e.blood_alloc(16 * 4, 16);
    this.meterAt = x.e.blood_alloc(meterWords * 4, 16);
    this.curveAt = x.e.blood_alloc(130 * 4, 16);
    this.pastAt = x.e.blood_alloc(parts.length * 4, 16);
    this.snap = new Uint32Array(saveWords);
    this.s = { parts: parts.map(() => ({})), fleet: vehicles.map(() => ({})) };
    this.revision = 0;
    this.run('DAY', day);
  }
  views() {
    const buffer = this.x.e.memory.buffer;
    if (this.buffer === buffer) return;
    this.buffer = buffer;
    this.words = new Uint32Array(buffer, this.readAt, total);
    for (const [i, car] of this.s.fleet.entries()) {
      const start = wearAt + i * parts.length;
      car.wear = this.words.subarray(start, start + parts.length);
    }
    this.quoteWords = new Uint32Array(buffer, this.quoteAt, 16);
    this.meter = new Float32Array(buffer, this.meterAt, meterWords);
  }
  read() {
    const { x, s } = this;
    const revision = x.e.shop_read(x.h, this.readAt, total);
    if (!revision) throw Error('Workshop and engine versions do not match. Reload to update.');
    this.revision = revision;
    this.views();
    let i = 0;
    for (const k of keys) s[k] = this.words[i++];
    for (const part of s.parts) for (const k of partFields) part[k] = this.words[i++];
    for (const car of s.fleet) for (const k of fleetFields) car[k] = this.words[i++];
    i = saveWords;
    for (const k of telemetry) s[k] = this.words[i++];
    s.nextStep = steps[s.next];
    s.manualStep = steps[s.selectedStep];
    s.car = vehicles[s.vehicle];
    s.part = parts[s.selected];
    s.current = s.parts[s.selected];
    this.snap.set(this.words.subarray(0, saveWords));
    return s;
  }
  quote(mode, index) {
    const { x } = this;
    x.e.shop_quote(x.h, mode, index, this.quoteAt, 16);
    this.views();
    const [
      vehicle,
      seed,
      reward,
      primary,
      faults,
      time,
      fee,
      lock,
      level,
      reserve,
      license,
      sale,
      grade,
      defects,
      unresolved,
      commission,
    ] = this.quoteWords;
    return {
      vehicle,
      seed,
      reward,
      primary,
      faults,
      time,
      fee,
      lock,
      level,
      reserve,
      license,
      sale,
      grade,
      defects,
      unresolved,
      commission,
    };
  }
  run(name, a = 0, b = 0, c = 0) {
    if (!(name in command)) throw Error('Unknown action ' + name);
    const { x } = this;
    const result = x.e.shop_action(x.h, command[name], a, b, c);
    if (name !== 'FUEL' && name !== 'HANDWHEEL' && name !== 'VALVE') this.read();
    return result;
  }
  fastener(bolt, tightening) {
    return this.x.e.shop_fastener(this.x.h, bolt, Number(tightening));
  }
  probe(origin, ray) {
    const { x } = this;
    const hit = x.e.shop_probe(x.h, ...origin, ...ray);
    return { part: hit & 255, bolt: hit >> 8 };
  }
  curve() {
    const { x } = this;
    x.e.shop_curve(x.h, this.curveAt, 130);
    return new Float32Array(x.e.memory.buffer, this.curveAt, 130).slice();
  }
  /** The ignition key of the car in the bay, for players without a cart. */
  key(turn = 0, rev = 0) {
    this.x.e.shop_key(this.x.h, turn, rev);
  }
  engineOff() {
    this.x.e.shop_engine_off(this.x.h);
  }
  /** Tell Blood how each part arrived, or nothing when it is not known. */
  past(wear) {
    const { x } = this;
    if (wear) new Uint32Array(x.e.memory.buffer, this.pastAt, parts.length).set(wear);
    x.e.shop_past(x.h, this.pastAt, wear ? parts.length : 0);
  }
  /** The dyno curve before the repair, or null. */
  pastCurve() {
    const { x } = this;
    if (!x.e.shop_past_curve(x.h, this.curveAt, 130)) return null;
    return new Float32Array(x.e.memory.buffer, this.curveAt, 130).slice();
  }
  pose(x0 = 0, y = 0, z = 0, angle = 0, size = 1, turn = 0, tilt = 0) {
    const { x } = this;
    x.e.shop_pose(x.h, x0, y, z, angle, size, turn, tilt);
  }
  stroke(amount = 0, bolt = 255, delta = [0, 0, 0]) {
    const { x } = this;
    x.e.shop_stroke(x.h, amount, bolt, ...delta);
  }
  effort(step, distance, roll) {
    return this.x.e.shop_effort(this.x.h, steps.indexOf(step), distance, roll);
  }
  fixture(sector, weight, lead) {
    const { x } = this;
    x.e.shop_fixture(x.h, sector, weight, lead);
  }
  preview(kind = 0, vehicle = 0, paint = 255) {
    const { x } = this;
    x.e.shop_preview(x.h, kind, vehicle, paint);
  }
  patch(held, origin = [0, 0, 0], direction = [0, 0, 0]) {
    const { x } = this;
    x.e.shop_patch(x.h, Number(held), ...origin, ...direction);
  }
  trace(lead, mode = 0, origin = [0, 0, 0], direction = [0, 0, 0]) {
    const { x } = this;
    x.e.shop_trace(x.h, lead, mode, ...origin, ...direction);
  }
  observe() {
    const { x } = this;
    const revision = x.e.shop_meter(x.h, this.meterAt, meterWords);
    this.views();
    if (this.revision === revision) return false;
    this.read();
    return true;
  }
  save() {
    this.read();
    return { version: 4, words: Array.from(this.snap) };
  }
  restore(save) {
    if (
      ![1, 2, 3, 4].includes(save?.version) ||
      !Array.isArray(save.words) ||
      save.words.length > saveWords ||
      !save.words.every((n) => Number.isSafeInteger(n) && n >= 0 && n <= 0xffffffff)
    )
      return false;
    const words =
      save.version === 1
        ? upgradeV1(save.words)
        : save.version < 4
          ? upgradeLedger(save.words, save.version)
          : save.words;
    if (!words || words.length !== saveWords) return false;
    this.views();
    this.words.set(words);
    const { x } = this;
    const ok = x.e.shop_restore(x.h, this.readAt, saveWords);
    this.read();
    return Boolean(ok);
  }
  require(name, ...args) {
    const r = this.run(name, ...args);
    if (r) throw Error(name + ' ' + args.join(' ') + ', ' + this.s.part.key + ': ' + problems[r][1]);
    return this.s;
  }
}
