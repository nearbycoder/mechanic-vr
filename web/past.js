// The car as it came in. One list of part healths is kept from the moment an
// order is taken, beside the shop save rather than inside it, so the dyno and
// the road can still show the difference after the repair.
import { key } from './simulation.js';

const slot = key + '.arrivals';
const orderOf = (s) => (s.active ? [s.mode, s.vehicle, s.seed, s.started].join('.') : '');

export class Past {
  constructor(app) {
    this.app = app;
    this.id = '';
    this.cars = {};
    try {
      const old = JSON.parse(app.saves.get(slot));
      for (const [id, wear] of Object.entries(old ?? {}))
        if (Array.isArray(wear) && wear.length === app.s.parts.length) this.cars[id] = wear;
    } catch {}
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
    if (id && !this.cars[id]) this.keep(app.s.parts.map((p) => p.health));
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
    this.app.saves.put(slot, JSON.stringify(this.cars));
  }
}
