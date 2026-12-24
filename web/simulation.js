// A typed view onto Blood's public ABI. Storage, labels and presentation
// belong here. Eligibility, transitions, prices and effects belong in Blood.
import { Experience } from '../vendor/blood-xr/host/core.js';
import { durable, telemetry, partFields, fleetFields, command, problems, steps } from '../content/schema.mjs';
import { vehicles } from '../content/vehicles.mjs';
import { parts } from '../content/parts.mjs';

const keys = Object.keys(durable);
export const saveWords =
  keys.length + partFields.length * parts.length + fleetFields.length * vehicles.length;
const total = saveWords + telemetry.length;
export const currentDay = () => Math.floor(Date.now() / 86400000);
export const key = 'mechanic-vr.shop.v1';

export class Simulation {
  static async load(source = fetch(new URL('../mechanic.wasm', import.meta.url)), day = currentDay()) {
    return new Simulation(await Experience.load(source), day);
  }
  constructor(x, day) {
    this.x = x;
    this.readAt = x.e.blood_alloc(total * 4, 16);
    this.quoteAt = x.e.blood_alloc(16 * 4, 16);
    this.meterAt = x.e.blood_alloc(128 * 4, 16);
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
    this.quoteWords = new Uint32Array(buffer, this.quoteAt, 16);
    this.meter = new Float32Array(buffer, this.meterAt, 128);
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
    const [vehicle, seed, reward, primary, faults, time, fee, lock, level, reserve, license, sale] =
      this.quoteWords;
    return { vehicle, seed, reward, primary, faults, time, fee, lock, level, reserve, license, sale };
  }
  run(name, a = 0, b = 0, c = 0) {
    if (!(name in command)) throw Error('Unknown action ' + name);
    const { x } = this;
    const result = x.e.shop_action(x.h, command[name], a, b, c);
    if (name !== 'FUEL') this.read();
    return result;
  }
  probe(origin, ray) {
    const { x } = this;
    const hit = x.e.shop_probe(x.h, ...origin, ...ray);
    return { part: hit & 255, bolt: hit >> 8 };
  }
  pose(x0 = 0, y = 0, z = 0, angle = 0, size = 1, turn = 0, tilt = 0) {
    const { x } = this;
    x.e.shop_pose(x.h, x0, y, z, angle, size, turn, tilt);
  }
  stroke(amount = 0, bolt = 255, delta = [0, 0, 0]) {
    const { x } = this;
    x.e.shop_stroke(x.h, amount, bolt, ...delta);
  }
  fixture(sector, weight, lead) {
    const { x } = this;
    x.e.shop_fixture(x.h, sector, weight, lead);
  }
  patch(held, origin = [0, 0, 0], direction = [0, 0, 0]) {
    const { x } = this;
    x.e.shop_patch(x.h, Number(held), ...origin, ...direction);
  }
  observe() {
    const { x } = this;
    const revision = x.e.shop_meter(x.h, this.meterAt, 128);
    this.views();
    if (this.revision === revision) return false;
    this.read();
    return true;
  }
  save() {
    this.read();
    return { version: 1, words: Array.from(this.snap) };
  }
  restore(save) {
    if (
      save?.version !== 1 ||
      !Array.isArray(save.words) ||
      save.words.length !== saveWords ||
      !save.words.every((n) => Number.isSafeInteger(n) && n >= 0 && n <= 0xffffffff)
    )
      return false;
    this.views();
    this.words.set(save.words);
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
