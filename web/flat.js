import { byId, narrow } from './display.js';
import { label, parts, keys, leads, signal, sockets, binName } from './jobs.js';
import { clamp } from './graphics.js';
import { dispenserAction } from './transfer.js';
import { probeAction } from './circuit.js';

export class FlatInput {
  constructor(app, display, director, unlock) {
    this.a = app;
    this.ui = display;
    this.dir = director;
    this.cam = director.cam;
    this.canvas = byId('world');
    this.pointers = new Map();
    this.pedals = new Set();
    this.keys = director.axes;
    this.drag = null;
    this.pinch = 0;
    this.measuring = false;
    const world = this.canvas;
    document.addEventListener('pointerdown', unlock, { capture: true, passive: true });
    document.addEventListener('keydown', unlock, { capture: true });
    // Some touch browsers grant audio activation only on release.
    document.addEventListener('touchend', unlock, { capture: true, passive: true });
    document.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (b?.hasAttribute('data-close')) {
        byId('vr-info').close();
        return;
      }
      if (!b || b.disabled) return;
      if (b.dataset.do === 'grow') {
        display.hud.classList.toggle('large');
        return;
      }
      if (b.dataset.do) app.act(b.dataset.do);
      if (e.detail === 0 && b.dataset.hit) app.charge(app.step(), Number(b.dataset.hit));
    });
    document.addEventListener('pointerdown', (e) => {
      const button = e.target.closest('button');
      if (button?.dataset.pedal) {
        const pedal = button.dataset.pedal;
        this.pedals.add(pedal);
        button.classList.add('pressed');
        button.setPointerCapture(e.pointerId);
        const release = () => {
          this.pedals.delete(pedal);
          button.classList.remove('pressed');
          button.removeEventListener('lostpointercapture', release);
        };
        button.addEventListener('lostpointercapture', release);
        return;
      }
      if (e.target === world || button?.dataset.hit) this.down(e, button);
    });
    document.addEventListener('pointermove', (e) => this.move(e));
    for (const name of ['pointerup', 'pointercancel'])
      document.addEventListener(name, (e) => this.up(e, name === 'pointercancel'));
    world.addEventListener('contextmenu', (e) => e.preventDefault());
    world.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        director.zoomBy(Math.exp(clamp(e.deltaY, -160, 160) * 0.00133));
      },
      { passive: false },
    );
    world.addEventListener('pointerleave', () => (display.hover.hidden = true));
    document.addEventListener('keydown', (e) => this.keyboard(e));
    document.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
      if (e.code === 'Space') app.release('key');
    });
    window.addEventListener('blur', () => this.releaseAll());
    window.addEventListener('resize', () => {
      director.size = '';
      if (!narrow()) display.hud.classList.remove('large');
    });
  }
  releaseAll() {
    this.keys.clear();
    this.pedals.clear();
    this.pointers.clear();
    this.a.release('pointer', true);
    this.a.release('key', true);
    this.pinch = 0;
    this.drag = null;
    this.cam.button = 0;
  }
  hit(x, y) {
    const cam = this.cam;
    cam.pointerX = (2 * x) / innerWidth - 1;
    cam.pointerY = 1 - (2 * y) / innerHeight;
    return this.a.sim.probe(cam.eye, cam.aim(cam.pointerX, cam.pointerY));
  }
  down(e, b) {
    if (this.a.xr || !this.a.ready || this.a.s.view === 7) return;
    e.preventDefault();
    this.pointers.set(e.pointerId, [e.clientX, e.clientY]);
    this.canvas.setPointerCapture(e.pointerId);
    if (this.pointers.size > 1) {
      this.a.release('pointer', true);
      this.drag = null;
      this.pinch = this.gap();
      return;
    }
    const x = e.clientX,
      y = e.clientY;
    const hit = b ? { part: this.a.s.selected, bolt: Number(b.dataset.hit) } : this.hit(x, y);
    const target =
      hit.part === this.a.s.selected &&
      (this.a.s.focus ||
        this.a.s.view === 13 ||
        (this.a.s.settings & 1024 && ['PULL', 'SEAT'].includes(this.a.step()))) &&
      e.button === 0 &&
      !e.shiftKey;
    this.drag = {
      id: e.pointerId,
      x,
      y,
      startX: x,
      startY: y,
      pan: e.button === 2 || e.shiftKey,
      hit,
      moved: false,
      work: false,
    };
    if (this.a.s.view === 16 && !this.drag.pan && probeAction(hit.bolt)) {
      this.drag.work = this.a.stageInput(hit, 'pointer');
    } else if (this.a.s.view === 15 && !this.drag.pan && dispenserAction(hit.bolt)) {
      this.drag.work = this.a.stageInput(hit, 'pointer');
    } else if (this.a.s.view === 14 && hit.bolt === 221 && !this.drag.pan) {
      this.drag.wheel = true;
      this.a.handwheel(hit.part);
    } else if (this.a.s.view === 6 && hit.bolt >= 96 && hit.bolt <= 196 && !this.drag.pan) {
      this.drag.lever = true;
      this.a.setLever(hit.bolt - 96);
    } else if (target && this.a.s.view !== 6) {
      this.drag.attempted = true;
      this.drag.work = this.a.stageInput(hit, 'pointer');
    }
    this.cam.button = 1;
    this.ui.hover.hidden = true;
  }
  gap() {
    const [p, q] = this.pointers.values();
    return p && q ? Math.hypot(p[0] - q[0], p[1] - q[1]) : 0;
  }
  move(e) {
    if (this.a.xr || !this.a.ready) return;
    const x = e.clientX,
      y = e.clientY;
    if (this.pointers.has(e.pointerId)) this.pointers.set(e.pointerId, [x, y]);
    if (this.pointers.size > 1) {
      const d = this.gap();
      if (this.pinch > 0 && d > 0) this.dir.zoomBy(this.pinch / d);
      this.pinch = d;
      return;
    }
    const g = this.drag;
    if (g && g.id === e.pointerId) {
      if (g.wheel) {
        const hit = this.hit(x, y);
        if (hit.bolt === 221) this.a.handwheel(hit.part);
        return;
      }
      if (g.lever) {
        const { bolt } = this.hit(x, y);
        if (bolt >= 96 && bolt <= 196) this.a.setLever(bolt - 96);
        return;
      }
      const dx = x - g.x,
        dy = y - g.y,
        totalX = x - g.startX,
        totalY = y - g.startY;
      if (Math.hypot(totalX, totalY) > 4) g.moved = true;
      if (g.work) {
        if (this.a.s.view === 16)
          return this.a.probes.move(
            'pointer',
            this.cam.eye,
            this.cam.aim((2 * x) / innerWidth - 1, 1 - (2 * y) / innerHeight),
          );
        if (this.a.s.view === 15) return this.a.fluid.move(this.hit(x, y), 'pointer');
        if (this.a.sweep) return this.a.brush(this.hit(x, y), 'pointer');
        if (this.a.cable) {
          this.a.sim.patch(
            true,
            this.cam.eye,
            this.cam.aim((2 * x) / innerWidth - 1, 1 - (2 * y) / innerHeight),
          );
          return;
        }
        const a = this.cam.axes;
        const delta = [0, 1, 2].map((i) => clamp((a[i] * totalX - a[i + 3] * totalY) * 0.002, -0.204, 0.204));
        const angular = this.a.stroke?.physical
          ? -totalX / 54
          : ((this.a.step() === 'TIGHTEN' ? -1 : 1) * Math.hypot(totalX, totalY)) / 54;
        this.a.motion(Math.hypot(totalX, totalY) * 0.002, angular, delta);
      } else if (g.pan) this.dir.pan(dx, dy);
      else if (g.moved) this.dir.orbit(dx, dy);
      g.x = x;
      g.y = y;
      return;
    }
    if (e.pointerType === 'mouse' && e.target === this.canvas) {
      const hit = this.hit(x, y),
        hover = this.ui.hover;
      hover.hidden = hit.part >= parts.length && hit.bolt !== 221;
      if (!hover.hidden) {
        hover.textContent =
          probeAction(hit.bolt) ||
          dispenserAction(hit.bolt) ||
          (hit.bolt === 221
            ? 'Drag to turn the shaft'
            : hit.bolt >= 200 && hit.bolt < 212
              ? 'Select channel ' + (hit.bolt - 199)
              : hit.bolt >= 96 && hit.bolt <= 196
                ? 'Set throttle · ' + (hit.bolt - 96) + '%'
                : hit.bolt >= 80 && hit.bolt < 88
                  ? 'Section ' + (hit.bolt - 79)
                  : hit.bolt >= 64 && hit.bolt < 73
                    ? 'Search ' + binName(hit.bolt - 64)
                    : hit.bolt >= 32 && hit.bolt < 32 + sockets.length
                      ? sockets[hit.bolt - 32] + ' mm socket'
                      : hit.bolt >= 16 && hit.bolt < 19
                        ? 'Lead ' + keys[hit.bolt - 16] + ' · ' + leads[hit.bolt - 16]
                        : hit.bolt >= 19 && hit.bolt < 22
                          ? 'Pin ' + (hit.bolt - 18) + ' · ' + signal(this.a.s, hit.bolt - 19)
                          : hit.bolt >= 8 && hit.bolt < 16
                            ? 'Weight position · ' + (hit.bolt - 8) * 45 + '°'
                            : label(this.a.s, hit.part) + (hit.bolt !== 255 ? ' · ' + (hit.bolt + 1) : ''));
        hover.style.left = clamp(x + 13, 4, innerWidth - hover.offsetWidth - 12) + 'px';
        hover.style.top = Math.max(6, y - 35) + 'px';
      }
    } else this.ui.hover.hidden = true;
  }
  up(e, abort) {
    this.pointers.delete(e.pointerId);
    this.pinch = 0;
    const d = this.drag;
    if (!d || d.id !== e.pointerId) return;
    if (d.work)
      this.a.release(
        'pointer',
        abort,
        this.a.cable || this.a.probes.held.has('pointer') ? this.hit(e.clientX, e.clientY) : null,
      );
    else if (!d.attempted && !d.moved && !d.pan && !abort && !d.wheel && this.a.s.view !== 6)
      this.a.stageInput(d.hit, 'tap');
    if (this.a.stroke?.source === 'tap') this.a.release('tap');
    this.drag = null;
    this.cam.button = 0;
  }
  keyboard(e) {
    if (
      this.a.xr ||
      byId('vr-info').open ||
      e.ctrlKey ||
      e.altKey ||
      e.metaKey ||
      e.target.matches('input,textarea')
    )
      return;
    this.keys.add(e.code);
    if (e.repeat) return;
    const tab = ['service', 'catalog', 'tools', 'build', 'board', 'business'];
    if (e.code.startsWith('Digit') && tab[Number(e.key) - 1]) this.a.go(tab[Number(e.key) - 1]);
    if (e.code === 'Escape') {
      if (this.a.stroke) this.a.cancelStroke();
      else if ([6, 7].includes(this.a.s.view)) this.a.act('park');
      else if (this.a.model.back) this.a.act('back');
      else this.a.act('hide');
    }
    if ([6, 7].includes(this.a.s.view)) {
      if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
      if (this.a.s.view === 7 && e.code === 'KeyC')
        this.a.act('roadView:' + (this.a.s.settings & 2048 ? 0 : 1));
      return;
    }
    if (e.code === 'KeyF' && !this.a.preview && this.a.s.view !== 12) this.a.act('focus');
    if (e.code === 'KeyV' && !this.a.preview && this.a.s.view !== 12)
      this.a.act('view:' + ((this.a.s.view + 1) % 6));
    if (e.code === 'KeyH') this.a.act('page:help');
    if (e.code === 'Space' && !e.target.closest('button,a')) {
      e.preventDefault();
      if (this.a.preview || !this.a.s.active || [6, 7, 12].includes(this.a.s.view)) return;
      const primary = this.a.model.items.find((i) => i.mood === 'primary')?.cmd;
      if (primary?.startsWith('service:')) this.a.charge(primary.slice(8), this.a.bolt(), 'key');
      else if (primary) this.a.act(primary);
    }
  }
  step(dt) {
    const { a, keys, pedals } = this;
    const s = a.s,
      m = a.sim.meter;
    if (m[13]) return;
    const gas = pedals.has('gas') || keys.has('KeyW') || keys.has('ArrowUp');
    const brake = pedals.has('brake') || keys.has('KeyS') || keys.has('ArrowDown') || keys.has('Space');
    if (s.view === 6 && (gas || brake)) {
      a.throttle = clamp(a.throttle + dt * 57 * (gas ? 1 : -1), 0, 100);
      a.fuel(a.throttle, 0, 0);
    }
    if (s.view === 7) {
      const left = pedals.has('left') || keys.has('KeyA') || keys.has('ArrowLeft');
      const right = pedals.has('right') || keys.has('KeyD') || keys.has('ArrowRight');
      a.fuel(gas ? 100 : 0, (Number(right) - Number(left)) * 91, brake ? 100 : 0);
    }
  }
}
