// The car as it came in. One list of part healths is kept from the moment an
// order is taken, beside the shop save rather than inside it, so the dyno and
// the road can still show the difference after the repair.
import { key } from './simulation.js';

export const arrivals = key + '.arrivals';
export const orderOf = (s) => (s.active ? [s.mode, s.vehicle, s.seed, s.started].join('.') : '');

export function readArrivals(raw) {
  try {
    const rows = Object.entries(JSON.parse(raw) ?? {}).filter(
      ([id, wear]) =>
        /^\d+\.\d+\.\d+\.\d+$/.test(id) &&
        Array.isArray(wear) &&
        wear.every((n) => Number.isInteger(n) && n >= 0 && n <= 100),
    );
    return Object.fromEntries(rows.slice(-4));
  } catch {
    return {};
  }
}
export const matches = (wear, s) =>
  wear?.length === s.parts.length && wear.every((n, i) => !!n === !!s.parts[i].health);

export class Past {
  constructor(app) {
    this.app = app;
    this.reload();
  }
  reload() {
    this.id = null;
    this.cars = readArrivals(this.app.saves.get(arrivals));
  }
  get wear() {
    return this.cars[this.id] ?? null;
  }
  /** Follow the open order. Called whenever the shop has been redrawn. */
  sync() {
    const { app } = this;
    const id = orderOf(app.s);
    if (id === this.id) return;
    this.id = id;
    if (id && !matches(this.cars[id], app.s)) this.keep(app.s.parts.map((p) => p.health));
    app.sim.past(this.wear);
  }
  /** A fault added on purpose is part of how the car came in. */
  worsen() {
    const { wear, app } = this;
    if (!wear) return;
    this.keep(wear.map((n, i) => Math.min(n, app.s.parts[i].health)));
    app.sim.past(this.wear);
  }
  keep(wear) {
    delete this.cars[this.id];
    this.cars[this.id] = wear;
    const ids = Object.keys(this.cars);
    for (const old of ids.slice(0, Math.max(0, ids.length - 4))) delete this.cars[old];
    this.app.saves.put(arrivals, JSON.stringify(this.cars));
  }
}
