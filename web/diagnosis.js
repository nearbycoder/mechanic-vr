// Three suspects and one culprit. The complaint, the sound of the engine and
// the stored codes point at it; the player makes the call and proves it with
// a real test. A wrong call costs the time it takes to rule the part out.
import { parts, partId, guided, label, reading } from './jobs.js';
import { heard, signOf, lookAlikes } from '../content/signs.mjs';

// These sit under the hood, so the hood has to come up before the test.
const covered = new Set(
  ['battery', 'fuse', 'air', 'ignition', 'coolant', 'brakeFluid', 'belt', 'wiring'].map((k) => partId[k]),
);
const paid = [0, 3, 4, 6];

export class Diagnosis {
  constructor(app) {
    this.app = app;
    this.reset();
  }
  reset(id = '') {
    this.id = id;
    this.pick = -1;
    this.settled = -1;
    this.lists = {};
  }
  sync() {
    const { s } = this.app;
    const id = s.active ? [s.mode, s.vehicle, s.seed].join('.') : '';
    if (id !== this.id) this.reset(id);
    if (this.pick >= 0 && s.parts[this.pick].known === 1) this.pick = -1;
  }
  /** The fault the work order looks for next, or -1 when none is open. */
  get truth() {
    const { app } = this,
      { s } = app;
    if (!s.active || s.fresh || !guided(s) || !paid.includes(s.mode)) return -1;
    if (s.mode !== 3 && !s.scanned) return -1;
    let found = -1;
    for (const [i, d] of s.parts.entries()) {
      if (!d.health) continue;
      if (d.known === 1 && (d.health < 55 || !d.balanced)) return -1;
      if (d.known !== 1 && d.health < 55 && (found < 0 || i === s.target)) found = i;
    }
    return found >= 0 && signOf(found) ? found : -1;
  }
  suspects(truth) {
    if (this.lists[truth]) return this.lists[truth];
    const { s } = this.app;
    const open = (i) => s.parts[i].health > 0 && s.parts[i].known !== 1;
    const near = lookAlikes(truth, open);
    for (const p of parts)
      if (near.length < 2 && p.id !== truth && p.system === parts[truth].system && open(p.id) && signOf(p.id))
        if (!near.includes(p.id)) near.push(p.id);
    const turn = (s.seed + truth) % 3;
    const list = [truth, ...near.slice(0, 2)];
    return (this.lists[truth] = list.map((_, i) => list[(i + turn) % list.length]));
  }
  /** What the player has to decide now. */
  get question() {
    this.sync();
    const { truth } = this;
    if (truth < 0 || this.pick >= 0 || this.settled === truth) return null;
    const list = this.suspects(truth);
    return list.length > 1 ? { truth, list } : null;
  }
  ruledOut(part) {
    const d = this.app.s.parts[part];
    return d.known === 1 && d.health >= 55;
  }
  cards() {
    const { s } = this.app;
    return this.question.list.map((id) => ({
      name: label(s, id),
      sign: signOf(id),
      out: this.ruledOut(id),
      reading: id === s.selected && this.ruledOut(id) ? reading(s) : '',
    }));
  }
  choose(i) {
    const { app, question } = this;
    const part = question?.list[i];
    if (part === undefined || this.ruledOut(part)) return false;
    // Someone at a screen tests a part from its own page.
    if (!app.hands) {
      if (part === question.truth && app.s.mode !== 3) this.settled = part;
      else return (app.select(part), true);
    } else this.pick = part;
    app.guide(true);
    app.redraw(true);
    return true;
  }
  /** Leave the call to the work order: it goes straight to the culprit. */
  concede() {
    const { question } = this;
    if (!question) return;
    this.settled = question.truth;
    this.app.guide(true);
  }
  /** Where the player's own call leads, ahead of the work order. */
  route() {
    this.sync();
    const { s } = this.app;
    const { pick } = this;
    if (pick < 0) return null;
    const door = s.car.bike ? partId.seat : partId.hood;
    if (covered.has(pick) && s.parts[door].health && s.parts[door].state !== 1)
      return { step: 'PULL', part: door, tool: 0, bolt: 255 };
    return { step: 'TEST', part: pick, tool: parts[pick].test, bolt: 255 };
  }
  /** What the key gave away, once it has been turned. */
  get sound() {
    const n = this.app.sim.meter[261] | 0;
    return n ? heard[n - 1] : null;
  }
}
