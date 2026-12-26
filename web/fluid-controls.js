import { label, toolId } from './jobs.js';

// The drawer and jug latch on the tablet. Physical controls spring shut
// on release, hand loss, a second touch, or a station change.
export class FluidControls {
  constructor(app) {
    this.app = app;
    this.grip = null;
    this.wayBack = 'service';
  }
  open() {
    const a = this.app;
    if (!a.run('TRANSFER')) return;
    this.wayBack = a.page === 'part' ? 'part' : 'service';
    this.key = '';
    this.band = false;
    this.rate = 0;
    this.grip = null;
    a.sim.observe();
    a.go('transfer');
    a.aim('view');
    a.hooks.feedback?.('tool', a.s.tool);
  }
  leave() {
    const a = this.app;
    this.grip = null;
    if (a.s.view === 15) a.run('PARK');
    a.aim('view');
  }
  action(op, k, n) {
    const a = this.app;
    const m = a.sim.meter;
    if (op === 'transfer') return this.open();
    if (a.s.view !== 15) return;
    if (op === 'flow') {
      this.grip = null;
      if (!a.run('VALVE', k, n)) return;
      a.hooks.pulse?.(0.2, 33);
    } else if (op === 'bottle') {
      if (!a.run('CARTRIDGE', k)) return;
      a.hooks.feedback?.('tool', toolId.funnel);
    } else if (op === 'bleed') {
      // A lingering finger can touch the plunger again as it springs back.
      // Ignore that contact without charging a mistake to the work order.
      if (m[140] || !m[150]) return;
      if (!a.run('BLEED')) return;
      a.hooks.feedback?.('plunger', toolId.drain, 461);
    } else if (op === 'seal') {
      const fill = !!m[131];
      if (!a.run('CLOSE_LINE')) return;
      this.grip = null;
      a.message(label(a.s) + (fill ? ' · Filled and sealed' : ' · Drained'), 'good');
      a.hooks.feedback?.('ok', toolId.ratchet);
      a.page = this.wayBack;
      a.aim('view');
      return a.afterWork();
    }
    a.sim.observe();
    this.update();
  }
  acquire(hit, source) {
    const { bolt } = hit;
    if (bolt === 224) this.action('bleed');
    else if (bolt >= 225 && bolt < 229) this.action('bottle', bolt - 225);
    else if ((bolt === 222 || bolt === 223) && !this.grip) {
      this.grip = { source, bolt, value: -1 };
      this.move(hit, source);
    } else return false;
    return true;
  }
  move(hit, source) {
    if (!this.grip || this.grip.source !== source) return;
    const g = this.grip;
    const m = this.app.sim.meter;
    const value = hit && hit.bolt === g.bolt ? Math.min(100, Math.max(0, Math.round(hit.part))) : 0;
    if (value === g.value) return;
    g.value = value;
    if (!m[131] && g.bolt === 223) return;
    this.app.sim.run('VALVE', g.bolt - 222, value);
  }
  release(source) {
    if (!this.grip || this.grip.source !== source) return;
    this.grip = null;
    if (this.app.s.view === 15) this.app.sim.run('VALVE', 0, 0);
  }
  update() {
    const a = this.app;
    if (a.s.view !== 15) return;
    const m = a.sim.meter;
    const key = [m[144], m[136], m[137], m[138], !!m[140], !!m[145], !!m[146], m[150], m[151], m[152]].join(
      '/',
    );
    if (this.key !== key) {
      this.key = key;
      if ((m[151] && !this.band && m[131]) || (!m[144] && !m[131])) a.hooks.pulse?.(0.61, 83);
      this.band = !!m[151];
      a.redraw();
    }
    if ((m[141] || m[142]) && performance.now() > this.rate) {
      this.rate = performance.now() + 132;
      a.hooks.pulse?.(Math.min(0.28, 0.08 + m[141] * 0.25 + m[142] * 0.38), 29);
    }
  }
}
