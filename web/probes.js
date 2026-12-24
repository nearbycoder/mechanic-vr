import { partId, label, parts, toolId } from './jobs.js';
import { probeAction } from './circuit.js';

export class Probes {
  constructor(app) {
    this.a = app;
    this.held = new Map();
    this.select = 0;
    this.returnTo = 'service';
  }
  open(p) {
    const a = this.a;
    if (!Number.isInteger(p)) p = parts[a.s.selected]?.test === toolId.meter ? a.s.selected : partId.battery;
    if (!a.run('METER', p)) return;
    this.held.clear();
    this.returnTo = ['service', 'part', 'catalog', 'method', 'tools', 'report'].includes(a.page)
      ? a.page
      : 'service';
    this.select = 0;
    this.key = '';
    this.buzz = false;
    a.sim.observe();
    a.go('circuit');
    a.aim('view');
    a.hooks.feedback?.('tool', toolId.meter);
  }
  reset() {
    for (const lead of this.held.values()) this.a.sim.trace(lead);
    this.held.clear();
  }
  leave() {
    const a = this.a;
    this.reset();
    if (a.s.view === 16) a.run('PARK');
    a.aim('view');
  }
  action(op, k) {
    const a = this.a;
    if (op === 'meter') return this.open(k);
    if (a.s.view !== 16) return;
    if (op === 'bank') {
      if (!a.run('LOAD_BANK', k)) return;
      a.hooks.feedback?.('tool', toolId.meter);
    } else if (op === 'record') {
      if (!a.run('RECORD')) return;
      a.sim.observe();
      const m = a.sim.meter;
      a.message(
        label(a.s, m[141]) + (m[143] ? ' · Fault confirmed' : ' · Within limits'),
        m[143] ? 'warn' : 'good',
      );
      a.hooks.feedback?.('ok', toolId.meter);
      a.save();
    } else if (op === 'range') {
      if (!a.run('RANGE', k)) return;
      a.hooks.feedback?.('tool', toolId.meter);
    } else if (op === 'probe') {
      this.select = k;
      a.hooks.pulse?.(0.25, 23);
    } else if (op === 'jack') {
      return this.plug(this.select, k);
    } else if (op === 'unclip') {
      this.reset();
      if (!a.run('UNCLIP', 2)) return;
      this.select = 0;
      a.hooks.feedback?.('probe', toolId.meter, 312);
    }
    a.sim.observe();
    this.update(true);
  }
  plug(lead, jack) {
    if (this.a.s.view !== 16 || !this.a.run('PROBE', lead, jack)) return;
    this.select = 1 - lead;
    this.a.sim.observe();
    this.a.hooks.feedback?.('probe', toolId.meter, 319);
    this.update(true);
  }
  down(hit, source) {
    const a = this.a,
      b = hit.bolt;
    if (!probeAction(b)) return false;
    if (b >= 239) this.action('range', b - 239);
    else {
      const rack = b >= 237;
      const m = a.sim.meter;
      const k = b - 229;
      let lead = rack ? b - 237 : this.select;
      if (!rack && m[131 + lead] !== k && m[132 - lead] === k) lead = 1 - lead;
      if ([...this.held.values()].includes(lead)) return false;
      if (source === 'tap' || source === 'button') {
        if (rack) this.action('probe', lead);
        else this.plug(lead, k);
        return true;
      }
      this.select = lead;
      this.held.set(source, lead);
      a.hooks.pulse?.(0.136, 27);
      this.update(true);
    }
    return true;
  }
  move(source, position, forward, direct = false) {
    const lead = this.held.get(source);
    if (lead === undefined) return;
    this.a.sim.trace(lead, direct ? 2 : 1, position, forward);
  }
  release(source, abort, hit) {
    const lead = this.held.get(source);
    if (lead === undefined) return;
    this.held.delete(source);
    const a = this.a;
    a.sim.trace(lead);
    if (a.s.view !== 16) return;
    if (!abort && hit?.bolt >= 229 && hit.bolt < 237) return this.plug(lead, hit.bolt - 229);
    if (!abort && hit?.bolt >= 237 && hit.bolt <= 238 && a.sim.meter[131 + lead] !== 255) {
      a.run('UNCLIP', lead);
      a.hooks.feedback?.('probe', toolId.meter, 306);
    }
    a.sim.observe();
    this.update(true);
  }
  update(force = false) {
    const a = this.a,
      m = a.sim.meter;
    if (a.s.view !== 16) return;
    const key = [m[131], m[132], m[137], m[138] === 1, m[141], m[142], m[152], m[153]].join('/');
    if (!force && this.key === key) return;
    this.key = key;
    if (m[149] && !this.buzz) a.hooks.feedback?.('tone', toolId.meter, 417);
    if (!m[142] && !force) a.hooks.pulse?.(0.29, 34);
    this.buzz = !!m[149];
    a.redraw();
  }
}
