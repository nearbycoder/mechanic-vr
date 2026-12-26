import { Saves } from './storage.js';
import { currentDay } from './simulation.js';
import { screen } from './screens.js';
import { clamp } from './graphics.js';
import {
  workTime,
  guided,
  strict,
  bad,
  viewFor,
  bodySteps,
  parts,
  partId,
  tools,
  sockets,
  binName,
  recovered,
  toolId,
  vehicles,
  paints,
  styles,
  stripes,
  spoilers,
  label,
  reading,
  problems,
  has,
  money,
  loose,
  serviceLabel,
} from './jobs.js';
import { FluidControls } from './fluid-controls.js';
import { Probes } from './probes.js';
import { handsOn, handView } from './hands.js';
import { Past } from './past.js';
import { Diagnosis } from './diagnosis.js';
import { heard } from '../content/signs.mjs';

const taskSteps = {
  SCAN: 'SCAN',
  TEST: 'TEST',
  LIFT: 'LIFT',
  REMOVE: 'REMOVE',
  PULL: 'PULL',
  SEAT: 'SEAT',
  TIGHTEN: 'TIGHTEN',
  REPLACE: 'REPLACE',
};
const inTest = (s) => s.view === 6 || s.view === 7;
const gates = [
  'board',
  'contracts',
  'commissions',
  'book',
  'offer',
  'confirm',
  'business',
  'upgrade',
  'auction',
  'fleet',
  'stock',
  'bids',
  'sale',
  'options',
  'comfort',
  'help',
  'lot',
  'invoice',
  'garage',
  'lesson',
];
const count = (n) => n + (n === 1 ? ' fault code stored.' : ' fault codes stored.');
const startingPose = () => [0, 0, 0, 0, 1, 0, 0];
const modOptions = {
  WHEEL_STYLE: ['wheels', styles],
  STRIPE: ['stripe', stripes],
  SPOILER: ['spoiler', spoilers],
};
export class Workshop {
  constructor(sim, hooks = {}) {
    this.sim = sim;
    this.s = sim.s;
    this.hooks = hooks;
    this.fluid = new FluidControls(this);
    this.probes = new Probes(this);
    this.saves = new Saves(sim, (msg) => this.message(msg, 'error'));
    this.past = new Past(this);
    this.cases = new Diagnosis(this);
    this.page = 'service';
    this.resume = 'service';
    this.system = 0;
    this.mode = 0;
    this.offer = 0;
    this.trade = 0;
    this.book = 0;
    this.pose = startingPose();
    this.layout = 0;
    this.xr = false;
    this.note = '';
    this.tone = '';
    this.notice = 0;
    this.revision = 0;
    this.pageVersion = 0;
    this.stroke = null;
    this.sweep = null;
    this.cable = '';
    this.lastResult = '';
    this.stats = false;
    this.lead = 0;
    this.sector = 0;
    this.weight = 5;
    this.course = 0;
    this.throttle = 0;
    this.cameraTask = '';
    this.nextAim = false;
    this.aimDelay = 0;
    this.tabOpen = true;
    this.frameUpdate = 0;
    this.impact = 0;
    this.lastGate = 0;
    this.lastContact = 0;
    this.ready = false;
    this.drive = { throttle: 0, steer: 0, brake: 0 };
    this.model = null;
    this.preview = null;
    this.previewId = '';
  }
  init(params = new URLSearchParams()) {
    const requested = params.has('mode') ? Number(params.get('mode')) : null;
    const direct = Number.isInteger(requested) && requested >= 0 && requested < 8;
    const vehicle = params.has('vehicle') ? Number(params.get('vehicle')) : null;
    const selected = Number.isInteger(vehicle) && vehicle >= 0 && vehicle < vehicles.length;
    const restored = this.saves.load({ free: direct ? requested === 1 : null, empty: direct });
    this.layout = (this.s.settings >> 8) & 3;
    this.ready = true;
    if (direct) {
      this.mode = requested;
      const paint = params.has('paint') ? Number(params.get('paint')) : null;
      if (requested === 1 && selected && Number.isInteger(paint) && paints[paint])
        this.showroom = { vehicle, paint };
      if (requested === 1 && selected && !this.saves.hasBuild) {
        this.run('ACCEPT', 1, vehicle);
        this.finishShowroom();
      } else if (requested === 0 && !this.s.active && this.s.fresh) this.run('ACCEPT', 0, 0);
      else if (
        requested === 1 &&
        selected &&
        (this.s.vehicle !== vehicle || (this.showroom && this.s.paint !== paint))
      ) {
        this.offer = vehicle;
        this.page = 'offer';
      } else if (requested === 1 && selected && this.s.parked) this.run('RESUME');
      else if (requested === 7) this.page = 'lot';
      else if (!(this.s.active && this.s.mode === requested)) this.page = 'contracts';
    } else if (this.s.view === 12) this.page = 'lot';
    else if (!this.s.active) this.page = this.s.parked ? 'invoice' : 'board';
    this.visitYard(this.page);
    if (this.s.active && this.page === 'service') {
      this.page = this.resumePage();
      if (this.page === 'service') this.guide(true);
    }
    this.aim('default');
    this.redraw(true);
    this.saves.write();
    this.hooks.order?.(this.page === 'service' && (!restored || this.s.fresh));
    if (!this.saves.available) this.message('Storage is unavailable. Export before leaving.', 'error');
  }
  finishShowroom() {
    const preset = this.showroom;
    this.showroom = null;
    if (!preset || this.s.mode !== 1 || preset.vehicle !== this.s.vehicle) return;
    const selected = this.s.selected;
    this.sim.require('PAINT', preset.paint);
    this.sim.require('SELECT', partId.finish);
    for (const tool of [toolId.sander, toolId.spray]) {
      this.sim.require('TOOL', tool);
      this.sim.require('FIX');
    }
    this.sim.require('TOOL', toolId.hands);
    this.sim.require('SELECT', selected);
  }
  message(msg, tone = 'info') {
    this.note = msg;
    this.tone = tone;
    this.notice = performance.now() + (tone === 'error' ? 4300 : 2550);
    this.hooks.message?.(msg, tone);
  }
  run(op, ...args) {
    return this.check(this.sim.run(op, ...args));
  }
  check(result) {
    if (result) {
      if (this.s.active) this.saves.review = { clean: false };
      const { s } = this;
      const [reason, message] = problems[result] || [];
      let help = message;
      if (reason === 'SOCKET') help = s.socket + ' mm fitted. Use the ' + s.part.socket + ' mm socket.';
      if (reason === 'TORQUE' || reason === 'OVER')
        help = s.torque + ' Nm set. Adjust the wrench to ' + s.part.nm + ' Nm.';
      if (reason === 'ORDER') help = 'Tighten bolt ' + (s.selectedBolt + 1) + ' next.';
      if (reason === 'MOUNT' && s.under < parts.length)
        help = 'Fit and secure ' + label(s, s.under) + ' first.';
      this.message(help || 'That operation is unavailable.', 'error');
      this.hooks.feedback?.('error', this.s.tool);
      return false;
    }
    return true;
  }
  previewOffer() {
    let kind = 0,
      model = 0,
      paint = 255;
    if (this.page === 'offer' || this.page === 'confirm') {
      model = this.sim.quote(this.mode, this.offer).vehicle;
      kind = [2, 7].includes(this.mode) ? 2 : 1;
      if (this.mode === 1 && this.showroom?.vehicle === model) paint = this.showroom.paint;
    } else if (this.page === 'bids' || this.page === 'sale') {
      model = this.trade;
      kind = this.s.fleet[model].owned ? 3 : 4;
    }
    const id = kind ? [kind, model, paint].join('/') : '';
    if (id === this.previewId) return;
    this.previewId = id;
    this.sim.preview(kind, model, paint);
    this.preview = kind
      ? {
          car: vehicles[model],
          view: kind === 2 ? 11 : 8,
          settings: this.s.settings,
          selected: 0,
          focus: 0,
          lift: 0,
        }
      : null;
    this.aim(!kind && this.s.focus ? 'part' : 'default');
  }
  get hands() {
    return handsOn(this);
  }
  redraw(reset = false) {
    this.past.sync();
    this.previewOffer();
    if (this.page === 'balance' || this.page === 'wiring')
      this.sim.fixture(this.sector, this.weight, this.lead);
    this.model = screen(this);
    this.revision++;
    if (reset) this.pageVersion++;
    this.hooks.update?.(this, reset);
  }
  save() {
    this.saves.write();
  }
  refreshDay(day = currentDay()) {
    if (day === this.s.today || !this.run('DAY', day)) return;
    if (['board', 'contracts', 'offer', 'confirm'].includes(this.page)) {
      if (this.mode === 6 && ['offer', 'confirm'].includes(this.page)) {
        this.page = 'contracts';
        this.message('A new daily job is available. Review today’s contract.');
      }
      this.redraw(true);
    }
  }
  // A saved sandbox strip-down has no customer asking for reassembly.
  // Reopen its component with the player's last working direction.
  resumePage() {
    const { s } = this;
    return s.mode === 1 && s.current.loose && s.current.state !== 1 ? 'part' : 'service';
  }
  restoreShop(raw) {
    this.saves.import(raw);
    this.hooks.order?.(false);
    this.past.reload();
    this.cancelStroke();
    this.showroom = null;
    this.bill = null;
    this.cases.reset();
    this.layout = (this.s.settings >> 8) & 3;
    this.hooks.volume?.(this.saves.prefs.volume);
    this.hooks.quality?.(this.saves.prefs.quality);
    this.resetPose();
    this.aim('default');
    this.go(
      this.s.view === 12 ? 'lot' : this.s.active ? this.resumePage() : this.s.parked ? 'invoice' : 'board',
    );
    this.message('Shop restored.', 'good');
  }
  visitYard(page) {
    const { s } = this;
    if (page === 'lot') {
      if (this.saves.free) this.saves.select(false);
      this.mode = 7;
      if (s.view !== 12) {
        this.fromYard = [s.view, s.focus, s.bench];
        this.run('VIEW', 12);
      }
      this.aim('view');
    } else if (s.view === 12) {
      this.run('VIEW', 0);
      if (s.active && this.fromYard) this.run('VIEW', ...this.fromYard);
      this.fromYard = null;
      this.aim(s.focus ? 'part' : 'view');
    }
  }
  go(page, reset = true) {
    if (this.cable) this.release(this.cable, true);
    if (this.s.view === 14 && page !== 'rig') this.leaveRig();
    if (this.s.view === 15 && page !== 'transfer') this.fluid.leave();
    if (this.s.view === 16 && page !== 'circuit') this.probes.leave();
    if (this.page === 'surface' && page !== 'surface') {
      this.sweep = null;
      if (this.s.view === 13) this.view(0);
    }
    if (!this.s.active && !gates.includes(page)) page = 'board';
    if (inTest(this.s) && !['options', 'service', 'help', 'comfort'].includes(page)) {
      this.message('End the test before changing stations.', 'error');
      return;
    }
    if (page === 'commissions' || page === 'book') {
      if (this.saves.free) {
        this.saves.select(false);
        this.aim('default');
      }
      this.mode = 0;
    }
    this.visitYard(page);
    if (page === 'balance' || page === 'wiring') {
      if (!['balance', 'wiring'].includes(this.page)) this.resume = this.page === 'part' ? 'part' : 'service';
      if (page === 'wiring') this.lead = [0, 1, 2].find((i) => !(this.s.current.pins & (1 << i))) ?? 0;
      this.run('TOOL', page === 'wiring' ? toolId.meter : toolId.balancer);
      this.view(5, true);
    }
    this.page = page;
    if (page === 'service' && this.s.active && !inTest(this.s)) this.guide();
    this.tabOpen = true;
    this.redraw(reset);
    this.save();
  }
  aim(kind = 'view', delay = 0) {
    this.cameraTask = kind;
    this.aimDelay = delay;
  }
  view(id, focus = false) {
    if (!this.s.active || inTest(this.s)) return;
    if (!this.run('VIEW', id, Number(focus), Number(id === 5))) return;
    this.aim(focus ? 'part' : 'view', id === 5 ? 0.13 : 0);
  }
  setPose(index, amount) {
    const limits = [
      [-3, 3],
      [-0.35, 1.75],
      [-3.7, 3.7],
      [-Math.PI * 3, Math.PI * 3],
      [0.24, 1.26],
      [-Math.PI * 3, Math.PI * 3],
      [-1.47, 1.47],
    ];
    this.pose[index] = clamp(this.pose[index] + amount, ...limits[index]);
    this.sim.pose(...this.pose);
  }
  resetPose() {
    this.pose = startingPose();
    this.sim.pose();
  }
  /** The eye level in use when none was chosen, on the saved 1 to 100 scale. */
  eye() {
    const tall = this.sim.meter[121];
    const cm = this.xr && tall > 1.33 ? Math.min(193, tall * 100) : 136.5;
    return Math.round((cm - 92) / 0.9);
  }
  station(op, index = 0) {
    const { x } = this.sim;
    if (this.xr) x.e.shop_xr(x.h, op, index);
  }
  guide(initial = false) {
    const { s } = this;
    if (!s.active || inTest(s)) return;
    const step = s.nextStep;
    // The player's own suspicion comes before the plan.
    const lead = this.hands ? this.cases.route() : null;
    if (lead) {
      const view = s.view;
      if (s.selected !== lead.part && !this.run('SELECT', lead.part)) return;
      const goal = this.viewFor(lead.step);
      if (goal !== view || initial) this.view(goal, lead.part !== 0);
      return;
    }
    if (!guided(s) || step === 'SELECT' || (s.mode === 1 && ['DYNO', 'FINISH'].includes(step))) {
      if (initial) this.aim('view');
      return;
    }
    if (['DYNO', 'FINISH', 'DRIVE', 'TUNE'].includes(step)) {
      if (!s.lift && s.view === 0 && !s.focus) return;
      if (s.lift) {
        this.run('TOOL', toolId.lift);
        this.run('LIFT', 0);
      }
      this.run('TOOL', 0);
      this.view(0);
      return;
    }
    // Until the player has made a call, neither the camera nor the highlight
    // may point at the culprit.
    if (step === 'TEST' && this.cases.question) {
      const door = s.car.bike ? partId.seat : partId.hood;
      if (s.selected !== door) this.run('SELECT', door);
      if (s.view !== 0 || s.focus || initial) this.view(0);
      return;
    }
    const old = s.selected,
      view = s.view;
    if (!this.run('ASSIST', 0)) return;
    const goal = this.viewFor(step);
    const focus = !['LIFT', 'SCAN', 'SAND', 'SPRAY', 'POLISH'].includes(step) && s.selected !== 0;
    if (goal !== view || old !== s.selected || !!s.focus !== focus || initial) this.view(goal, focus);
    if (step === 'TEST' && view === 0) this.aim('part', 0.26);
  }
  viewFor(step) {
    return handsOn(this) ? handView(this.s, step) : viewFor(this.s, step);
  }
  select(id) {
    if (this.s.view === 16) this.probes.leave();
    if (this.s.view === 15) this.fluid.leave();
    if (this.s.view === 14) this.leaveRig();
    if (!this.run('SELECT', id)) return;
    if (guided(this.s)) this.run('ASSIST', 1);
    const goal = this.viewFor(this.s.manualStep);
    if (this.s.view === 4 && goal !== 5) this.view(4, true);
    else this.view(goal, id !== 0 && id !== partId.finish && id !== partId.detail);
    this.go('part');
  }
  setTool(id) {
    if (id === 2 && this.s.mode !== 1 && !has(this.s, 0)) {
      this.go('upgrade');
      return;
    }
    if (!this.run('TOOL', id)) return;
    this.hooks.feedback?.('tool', id);
    this.message(tools[id].name + ' equipped');
    if (id === toolId.lift) this.go('lift');
    else if ([toolId.ratchet, toolId.impact, toolId.torque].includes(id) && !guided(this.s)) this.go('gear');
    else this.go(this.s.view === 10 ? 'tools' : 'part');
  }
  charge(step = this.step(), bolt = this.bolt(), source = 'button', extra = {}) {
    const { s } = this;
    if (this.stroke || !s.active) return false;
    if (s.limit > 0 && s.seconds >= s.limit) {
      this.redraw();
      return false;
    }
    if (step === 'PIN' || step === 'BALANCE') {
      this.go(step === 'PIN' ? 'wiring' : 'balance');
      return false;
    }
    if (step === 'DYNO') {
      this.act('dyno');
      return false;
    }
    if (step === 'SELECT') {
      this.go('catalog');
      return false;
    }
    if (step === 'TUNE') {
      this.go('tune');
      return false;
    }
    if (step === 'FINISH') {
      this.act('finish:1');
      return false;
    }
    if (step === 'DRIVE') {
      this.go('course');
      return false;
    }
    const timing = workTime[step];
    if (!timing) return false;
    const animated = source !== 'button' && !this.saves.prefs.switch;
    const length =
      timing * (s.tool === toolId.impact ? 0.48 : 1) * (has(s, 8) ? 0.74 : 1) * (animated ? 1.7 : 1);
    const turning = step === 'REMOVE' || step === 'TIGHTEN';
    if (turning && !this.check(this.sim.fastener(bolt, step === 'TIGHTEN'))) return false;
    const index = turning ? bolt : 255;
    const physical =
      animated &&
      (!!(s.settings & 1024) || handsOn(this)) &&
      (source === 'pointer' || source.startsWith('xr')) &&
      (turning
        ? [toolId.ratchet, toolId.torque, toolId.driver].includes(s.tool)
        : (step === 'PULL' || step === 'SEAT') && s.tool === toolId.hands);
    const instruction = physical
      ? turning
        ? source === 'pointer'
          ? step === 'REMOVE'
            ? 'Drag left to loosen'
            : 'Drag right to tighten'
          : step === 'REMOVE'
            ? 'Turn counterclockwise'
            : 'Turn clockwise'
        : step === 'PULL'
          ? 'Pull clear of the mount'
          : 'Move the part to seat it'
      : '';
    this.stroke = {
      step,
      part: s.selected,
      tool: s.tool,
      bolt: index,
      length,
      source,
      start: performance.now(),
      animated,
      physical,
      socket: turning && s.part.socket > 0,
      instruction,
      click: 0,
      handle: 0,
      returnTravel: 0,
      soundAt: 0,
      progress: 0,
      manual: 0,
      delta: [0, 0, 0],
      ...extra,
    };
    // Nobody works on a running engine.
    if (turning || step === 'PULL' || step === 'LIFT') this.sim.engineOff();
    this.sim.stroke(0.001, index);
    if (physical && turning) this.sim.effort(step, 0, 0);
    if (this.stroke.socket) this.hooks.feedback?.('socket', s.tool, length);
    else this.hooks.feedback?.(physical && turning ? 'tool' : step, s.tool, length);
    this.hooks.stroke?.(this.stroke);
    return true;
  }
  motion(distance, angle, delta) {
    const w = this.stroke;
    if (!w) return;
    const amount = this.sim.effort(w.step, distance, angle);
    if (w.physical && (w.tool === toolId.ratchet || w.tool === toolId.torque)) {
      const diff = angle - w.handle;
      const change = Math.atan2(Math.sin(diff), Math.cos(diff));
      w.handle = angle;
      w.returnTravel += Math.max(0, w.step === 'TIGHTEN' ? change : -change);
      const now = performance.now();
      if (w.returnTravel >= 0.103 && now > w.soundAt) {
        w.soundAt = now + 88;
        w.returnTravel = 0;
        this.hooks.feedback?.('pawl', w.tool, 122);
      }
    }
    w.manual = Math.max(w.manual, amount);
    if (w.bolt !== 255 && w.tool !== toolId.impact && Math.floor(amount * 6) > w.click) {
      w.click = Math.floor(amount * 6);
      const torque = w.step === 'TIGHTEN';
      this.hooks.pulse?.(torque ? 0.14 + amount * 0.43 : 0.23, torque && amount >= 1 ? 46 : 16);
    }
    if (delta) w.delta = delta;
  }
  release(source, abort = false, hit = null) {
    if (this.probes.held.has(source)) return this.probes.release(source, abort, hit);
    if (this.fluid.grip?.source === source) return this.fluid.release(source);
    if (this.sweep?.source === source) {
      this.sweep = null;
      return;
    }
    if (this.cable && this.cable === source) {
      this.cable = '';
      this.sim.patch(false);
      if (
        !abort &&
        this.page === 'wiring' &&
        hit?.part === this.s.selected &&
        hit.bolt >= 19 &&
        hit.bolt < 22
      )
        this.act('pin:' + (hit.bolt - 19));
      return;
    }
    if (!this.stroke || this.stroke.source !== source) return;
    if (abort) {
      this.cancelStroke();
      return;
    }
    if ((!this.stroke.physical && this.stroke.progress >= 0.92) || this.stroke.manual >= 1) {
      this.complete();
      return;
    }
    // Releasing a short press starts a latched accessible stroke. In manual
    // mode hold a little longer or finish the motion to engage the tool.
    if (this.stroke.physical || (this.stroke.animated && !guided(this.s))) {
      const tip = this.stroke.instruction;
      this.cancelStroke();
      this.message(tip || 'Hold longer or finish the tool motion.');
      return;
    }
    this.stroke.animated = false;
    this.stroke.length = Math.min(this.stroke.length, workTime[this.stroke.step]);
  }
  cancelStroke() {
    this.probes.reset();
    if (this.fluid.grip) this.fluid.release(this.fluid.grip.source);
    this.sweep = null;
    if (this.cable) this.release(this.cable, true);
    this.sim.stroke();
    this.stroke = null;
    this.hooks.stroke?.(null);
  }
  step() {
    return this.page === 'service' && guided(this.s) ? this.s.nextStep : this.s.manualStep;
  }
  bolt() {
    return this.page === 'service' && guided(this.s) ? this.s.nextBolt : this.s.selectedBolt;
  }
  openSurface(part) {
    const { s } = this;
    if (part !== s.selected && !this.run('SELECT', part)) return;
    if (!['SAND', 'SPRAY', 'WELD', 'POLISH'].includes(s.manualStep)) return this.select(part);
    this.resume = this.page === 'build' ? 'build' : this.page === 'part' ? 'part' : 'service';
    if (!this.run('ASSIST', 1) || !this.run('VIEW', 13)) return;
    this.aim('view');
    this.go('surface');
  }
  // Re-sample fast drags between two on-panel contacts. Crossing open air
  // breaks the line, so jumping the ray never paints a skipped area.
  brush(hit, source) {
    const { s, sweep } = this;
    if (!sweep || sweep.source !== source || s.view !== 13) return;
    if (hit?.part !== s.selected || hit.bolt < 80 || hit.bolt >= 88) {
      sweep.last = -1;
      return;
    }
    const end = hit.bolt - 80,
      start = sweep.last < 0 ? end : sweep.last;
    if (sweep.last === end && !this.hands) return;
    // In the headset a coat goes on at the speed of a real one. It trails a
    // fast hand and catches up while the trigger is held.
    const slow = this.hands;
    if (slow && performance.now() < (sweep.wet ??= performance.now() + 160)) return;
    sweep.last = end;
    const dir = start < end ? 1 : -1,
      step = s.manualStep,
      tool = s.tool;
    let changed = false;
    for (let i = start; i !== end + dir; i += dir) {
      if (s.surfaceBits & (1 << i)) continue;
      if (!this.run('BRUSH', i)) break;
      changed = true;
      if (slow) {
        sweep.last = i;
        sweep.wet = performance.now() + 250;
      }
      if (slow || s.view !== 13) break;
    }
    if (!changed) return;
    const now = performance.now();
    if (now - sweep.sound > 240) {
      if (!this.hands) this.hooks.feedback?.(step, tool, 315);
      sweep.sound = now;
    } else this.hooks.pulse?.(0.17, 23);
    if (s.view !== 13) {
      this.sweep = null;
      this.message(serviceLabel(s, step) + ' ✓', 'good');
      this.hooks.feedback?.('ok', tool);
      this.aim('view');
      return this.afterWork();
    }
    this.redraw();
    this.save();
  }
  stageInput(hit, source) {
    const { part, bolt } = hit;
    const { s } = this;
    if (this.preview) return false;
    if (s.view === 15) return this.fluid.acquire(hit, source);
    if (s.view === 16) return this.probes.down(hit, source);
    if (s.view === 14) {
      if (bolt >= 200 && bolt < 212) this.act('channel:' + (bolt - 200));
      if (bolt === 221) this.handwheel(part);
      return bolt === 221 || (bolt >= 200 && bolt < 212);
    }
    if (s.view === 13) {
      if (this.page !== 'surface' || this.sweep || part !== s.selected || bolt < 80 || bolt >= 88)
        return false;
      this.sweep = { source, last: -1, sound: -1000 };
      this.brush(hit, source);
      if (source === 'tap' || source === 'button') this.sweep = null;
      return true;
    }
    if (s.view === 12 && this.page === 'lot' && bolt >= 64 && bolt < 73) {
      this.act('search:' + (bolt - 64));
      return true;
    }
    if (this.stroke || this.cable || !s.active || inTest(s) || part >= parts.length) return false;
    if (bolt >= 32 && bolt < 32 + sockets.length && s.view === 10) {
      this.act('socket:' + sockets[bolt - 32]);
      return true;
    }
    if (bolt >= 16 && bolt < 22 && s.view === 5 && s.tool === toolId.meter) {
      if (this.page !== 'wiring') this.go('wiring');
      this.act(bolt < 19 ? 'lead:' + (bolt - 16) : 'pin:' + (bolt - 19));
      if (bolt < 19 && !(s.current.pins & (1 << (bolt - 16))) && source !== 'tap') {
        this.cable = source;
        this.sim.patch(true);
      }
      return true;
    }
    if (bolt >= 8 && bolt < 16 && s.view === 5 && s.tool === toolId.balancer) {
      if (this.page !== 'balance') this.go('balance');
      this.act('sector:' + (bolt - 8));
      return true;
    }
    const plan = this.page === 'service' && guided(s);
    if (this.page === 'service' && s.nextStep === 'SCAN' && s.tool === toolId.scanner)
      return this.charge('SCAN', 255, source);
    if (
      part !== s.selected ||
      !['part', 'service'].includes(this.page) ||
      (plan && ['DYNO', 'FINISH', 'SELECT'].includes(s.nextStep))
    ) {
      this.select(part);
      return false;
    }
    const step = this.step();
    if (step === 'SELECT' || (this.page === 'service' && !guided(s))) {
      this.select(part);
      return false;
    }
    if ((step === 'REMOVE' || step === 'TIGHTEN') && bolt === 255) {
      this.message('Aim for a marked fastener. Use Focus to get closer.');
      return false;
    }
    return this.charge(step, bolt, source);
  }
  progress(now) {
    if (this.note && now > this.notice) {
      this.note = '';
      this.tone = '';
      this.hooks.message?.('', '');
    }
    const w = this.stroke;
    if (!w) return;
    if (this.s.selected !== w.part || w.tool !== this.s.tool) {
      this.cancelStroke();
      return;
    }
    w.progress = clamp(Math.max(w.manual, w.physical ? 0 : (now - w.start) / w.length), 0, 1);
    // Assisted strokes cycle the ratchet twice. A skipped frame must never
    // queue a burst of clicks, or play them over the final torque snap.
    if (w.socket && !w.physical && w.tool !== toolId.impact && w.progress < 0.9) {
      const tooth = Math.floor(w.progress * 3);
      if (tooth > w.click && now >= w.soundAt) {
        w.click = tooth;
        w.soundAt = now + 88;
        this.hooks.feedback?.('pawl', w.tool, 122);
      }
    }
    this.sim.stroke(Math.max(0.001, w.progress), w.bolt, w.delta);
    this.hooks.stroke?.(w);
    if (w.progress >= 1) this.complete();
  }
  complete() {
    const w = this.stroke;
    if (!w) return;
    this.cancelStroke();
    const { s } = this;
    // A release can arrive before the next progress tick after a handoff.
    if (w.part !== s.selected || w.tool !== s.tool) return false;
    if (w.step === 'REPLACE') return this.replace(w.part);
    const op = taskSteps[w.step] ?? 'FIX';
    const ok = this.run(op, op === 'LIFT' ? 2 : w.bolt);
    if (ok) {
      const msg =
        w.step === 'SCAN'
          ? s.faults
            ? count(s.parts.filter((p) => p.known === 2).length) +
              (this.cases.question
                ? ' The code points at a system, not a part.'
                : ' Test the indicated part.')
            : 'No active fault codes.'
          : w.step === 'TEST'
            ? label(s) + ' · ' + reading(s)
            : w.step === 'TIGHTEN'
              ? s.part.nm
                ? s.torque + ' Nm · Torque confirmed'
                : 'Fastener secured'
              : w.step === 'WASH' && s.current.work
                ? 'Cleaned. Finish the repair.'
                : serviceLabel(s, w.step, s.selected, w.bolt) + ' ✓';
      this.message(msg, w.step === 'TEST' && bad(s.current) ? 'warn' : 'good');
      const shut = w.step === 'SEAT' && w.part === partId.hood;
      this.hooks.feedback?.(
        shut ? 'hood' : w.step === 'TIGHTEN' && w.tool === toolId.torque ? 'detent' : 'ok',
        w.tool,
      );
      if (shut) this.hooks.pulse?.(0.9, 110);
      this.afterWork();
    } else this.redraw();
    return ok;
  }
  afterWork() {
    const { s } = this;
    if (['wiring', 'balance', 'surface'].includes(this.page)) this.page = this.resume;
    if (
      this.hands &&
      guided(s) &&
      ['SAND', 'SPRAY', 'POLISH', 'WELD'].includes(s.nextStep) &&
      s.targetPart >= partId.rail
    ) {
      // From primer straight to color, without stepping away from the car.
      this.openSurface(s.targetPart);
      return this.save();
    }
    if (this.page === 'service' && guided(s)) this.guide();
    else if (handsOn(this) && guided(s)) {
      this.page = 'service';
      this.guide();
    } else if (this.page === 'part' || this.page === 'gear') {
      this.page = 'part';
      if (guided(s)) this.run('ASSIST', 1);
      const view = this.viewFor(s.manualStep);
      if (s.view !== view && !(s.view === 4 && view !== 5))
        this.view(view, s.selected !== 0 && s.selected < 138);
    }
    this.save();
    this.redraw(true);
  }
  replace(part = this.s.selected) {
    if (!this.run('REPLACE', part, 1)) return false;
    const parked = guided(this.s) && (this.s.targetPart !== part || this.s.nextStep !== 'SEAT');
    this.message(
      label(this.s) + (parked ? ' · Set aside for reassembly' : ' · New part ready to fit'),
      'good',
    );
    this.hooks.feedback?.('ok', 0);
    this.afterWork();
    return true;
  }
  feedback() {
    const m = this.sim.meter;
    const now = performance.now();
    this.listen(now);
    this.strain(now);
    if (this.s.view === 15) return this.fluid.update();
    if (this.s.view === 16) return this.probes.update();
    if (this.s.view === 14) {
      if (this.sampling && !m[142]) {
        this.sampling = false;
        if (m[145] !== 255) {
          this.hooks.feedback?.('ok', toolId.gauge);
          this.message(
            label(this.s, m[145]) + (m[147] ? ' · Fault confirmed' : ' · Within limits'),
            m[147] ? 'warn' : 'good',
          );
        }
        this.redraw();
        this.save();
      } else if (this.indexing && !m[141]) {
        this.indexing = false;
        this.hooks.pulse?.(0.27, 46);
        this.redraw();
      }
      return;
    }
    if (['rig', 'transfer', 'circuit'].includes(this.page)) {
      this.probes.reset();
      this.sampling = false;
      this.indexing = false;
      this.go('service');
      this.aim('view');
    }
    if (m[51] > this.impact) {
      this.hooks.feedback?.('PULL', 0);
    }
    this.impact = m[51];
    if (this.s.view !== 7) return;
    if (m[25] > this.lastContact) this.hooks.pulse?.(0.86, 112);
    else if (m[11] > this.lastGate) {
      const hit = m[29] & (1 << (m[11] - 1));
      this.hooks.pulse?.(hit ? 0.23 : 0.61, hit ? 27 : 84);
    }
    this.lastContact = m[25];
    this.lastGate = m[11];
  }
  handleResult() {
    if (!inTest(this.s) || !this.sim.meter[13] || this.frameUpdate === this.sim.meter[13]) return;
    this.frameUpdate = this.sim.meter[13];
    this.throttle = 0;
    this.tabOpen = true;
    if (this.s.view === 7) this.station(0);
    this.hooks.feedback?.(this.frameUpdate === 1 ? 'ok' : 'error', 15);
    this.save();
    this.redraw(true);
  }
  setLever(percent) {
    if (this.s.view !== 6 || this.sim.meter[13] || !Number.isFinite(percent)) return;
    const next = clamp(Math.round(percent), 0, 100);
    if (Math.floor(this.throttle / 5) !== Math.floor(next / 5)) this.hooks.pulse?.(0.091, 14);
    this.throttle = next;
    this.fuel(next, 0, 0);
  }
  openRig(kind = 0, i = 0) {
    if (!this.run('RIG', kind, i)) return;
    if (this.page !== 'rig')
      this.rigReturn = ['part', 'service', 'catalog', 'views', 'tools', 'report', 'build'].includes(this.page)
        ? this.page
        : 'service';
    this.sim.observe();
    this.sampling = false;
    this.indexing = false;
    this.detent = -1;
    this.aim('view');
    this.go('rig');
    this.hooks.feedback?.('tool', toolId.gauge);
  }
  leaveRig() {
    this.run('PARK');
    this.sampling = false;
    this.indexing = false;
    this.aim('view');
  }
  handwheel(halfAngle) {
    if (this.s.view !== 14 || this.sampling || halfAngle > 179 || halfAngle < 0) return;
    const running = this.sim.meter[133] || this.indexing;
    if (this.sim.run('HANDWHEEL', halfAngle * 2, 1)) return;
    this.sim.observe();
    const notch = Math.floor(halfAngle / 10);
    if (notch !== this.detent) this.hooks.pulse?.(0.1, 16);
    this.detent = notch;
    this.indexing = false;
    if (running) this.redraw();
  }
  enter(mode, offer) {
    const free = mode === 1;
    const old = this.saves.free;
    if (free !== old) this.saves.select(free);
    const { s } = this;
    if (s.active && old && !free) {
      this.message('Your saved career has an open order.');
      this.go('service');
      return;
    }
    const snapshot = this.sim.save();
    if (s.active && !this.run('ABANDON')) return;
    if (!this.run('ACCEPT', mode, offer)) {
      this.sim.restore(snapshot);
      if (old !== free) this.saves.select(old);
      this.redraw(true);
      return;
    }
    this.saves.review = null;
    this.bill = null;
    this.cases.reset();
    this.mode = mode;
    this.offer = offer;
    this.finishShowroom();
    this.resetPose();
    this.layout = (s.settings >> 8) & 3;
    this.go('service');
    this.aim('default');
    this.station(2, 0);
    this.hooks.order?.(true);
  }
  act(cmd) {
    if (!cmd || this.stroke || this.cable || this.sweep) return;
    const [op, param, value] = cmd.split(':');
    const k = Number(param),
      n = Number(value);
    const { s, sim, saves } = this;
    const run = (...p) => this.run(...p);
    const prefs = saves.prefs;
    if (this.page === 'surface' && ['focus', 'center', 'view'].includes(op)) this.go(this.resume);
    if (this.page === 'transfer' && ['focus', 'center', 'view'].includes(op)) this.go(this.fluid.wayBack);
    if (this.page === 'rig' && ['focus', 'center', 'view'].includes(op)) this.go(this.rigReturn);
    if (this.page === 'circuit' && ['focus', 'center', 'view'].includes(op)) this.go(this.probes.returnTo);
    switch (op) {
      case 'meter':
      case 'bank':
      case 'record':
      case 'range':
      case 'probe':
      case 'jack':
      case 'unclip':
        return this.probes.action(op, k);
      case 'transfer':
      case 'flow':
      case 'bottle':
      case 'bleed':
      case 'seal':
        return this.fluid.action(op, k, n);
      case 'rig':
        return this.openRig(k || 0, n || 0);
      case 'section':
        if (run('SECTION', k)) {
          this.sim.observe();
          this.hooks.feedback?.('tool', 0);
        }
        break;
      case 'channel':
        if (run('CHANNEL', k)) {
          this.indexing = false;
          this.hooks.feedback?.(sim.meter[130] === 1 ? 'shift' : 'tool', 0);
          sim.observe();
        }
        break;
      case 'spin':
        if (run('SPIN', k)) {
          this.indexing = false;
          sim.observe();
          this.hooks.pulse?.(0.18, 28);
        }
        break;
      case 'index':
        if (run('HANDWHEEL', 0, 2)) {
          sim.observe();
          this.indexing = true;
          this.hooks.feedback?.('tool', 1);
        }
        break;
      case 'jog':
        if (run('HANDWHEEL', (Math.round(sim.meter[134]) + k + 720) % 720, 0)) {
          this.indexing = false;
          sim.observe();
          this.hooks.pulse?.(0.16, 15);
        }
        break;
      case 'sample':
        if (run('SAMPLE')) {
          this.sampling = true;
          sim.observe();
          this.hooks.feedback?.(
            sim.meter[130] === 1 ? 'shift' : 'TEST',
            sim.meter[130] === 2 ? toolId.meter : toolId.gauge,
            1080,
          );
        }
        break;
      case 'surface':
        return this.openSurface(param ? partId[param] : s.selected);
      case 'pass':
        return this.stageInput({ part: s.selected, bolt: 80 + k }, 'button');
      case 'page':
        return this.go(param);
      case 'back':
        return this.go(this.model?.back || 'service');
      case 'guide':
        this.guide();
        break;
      case 'service':
        if (param === 'TEST' && !this.hands) this.cases.concede();
        return this.charge(param);
      case 'bolt':
        return this.charge(this.step(), k);
      case 'reverse':
        if (run('REVERSE')) return this.afterWork();
        break;
      case 'part':
        return this.select(k);
      case 'inspect':
        if (run('TOOL', s.part.test)) this.charge('TEST');
        return;
      case 'equip':
        run('ASSIST', k);
        break;
      case 'scan':
        if (run('TOOL', toolId.scanner)) this.charge('SCAN');
        return;
      case 'key':
        this.crank();
        return;
      case 'suspect':
        this.cases.choose(k);
        return;
      case 'system':
      case 'faultSystem':
        this.system = k;
        this.faultMode = op === 'faultSystem';
        return this.go('systems');
      case 'fault':
        if (run('CUSTOM_FAULT', k)) {
          this.past.worsen();
          this.message('Fault introduced.', 'warn');
          return this.go('service');
        }
        break;
      case 'tool':
        return this.setTool(k);
      case 'match':
        run('SETTING', s.part.socket || s.socket, s.part.nm || s.torque);
        break;
      case 'socket':
        if (run('SETTING', k, s.torque)) {
          this.message(k + ' mm socket fitted.');
          this.hooks.feedback?.('tool', s.tool);
        }
        break;
      case 'torque':
        run('SETTING', s.socket, clamp(s.torque + k, 0, 200));
        break;
      case 'lift':
        if (run('TOOL', toolId.lift) && run('LIFT', k)) {
          this.hooks.feedback?.('LIFT', toolId.lift);
          this.view([0, 2, 2, 3][k]);
        }
        break;
      case 'buy':
        if (run('BUY', k)) {
          this.message(label(s, k) + ' added to inventory.', 'good');
          this.hooks.feedback?.('ok', 0);
        }
        break;
      case 'replace':
        this.replace();
        return;
      case 'restore': {
        const repair = s.part.repair;
        if (!run('TOOL', repair)) break;
        if (repair === toolId.meter) return this.go('wiring');
        if (repair === toolId.balancer) return this.go('balance');
        this.charge(repair === toolId.washer ? 'WASH' : 'FIX');
        return;
      }
      case 'lead':
        if (s.current.pins & (1 << k)) {
          this.message('That lead is already connected.');
          break;
        }
        this.lead = k;
        this.hooks.feedback?.('tool', toolId.meter);
        break;
      case 'pin': {
        const ok = run('PIN', this.lead, k);
        if (ok) {
          this.hooks.feedback?.('PIN', toolId.meter);
          if (s.current.pins === 7) {
            this.message('Continuity confirmed on all leads.', 'good');
            return this.afterWork();
          }
          this.message('Circuit connected.', 'good');
          this.lead = [0, 1, 2].find((i) => !(s.current.pins & (1 << i))) ?? 0;
        }
        break;
      }
      case 'sector':
        this.sector = k;
        this.hooks.feedback?.('tool', toolId.balancer);
        break;
      case 'weight':
        this.weight = clamp(this.weight + k, 5, 40);
        break;
      case 'balance':
        if (run('BALANCE', this.sector, this.weight)) {
          this.message('Wheel balanced.', 'good');
          this.hooks.feedback?.('ok', 13);
          return this.afterWork();
        }
        break;
      case 'paint':
        if (s.paintPass && k !== s.colorPick) {
          if (run('PAINT', k)) this.message('New color selected. The primer is ready for a fresh coat.');
        } else run('PAINT', k);
        break;
      case 'repaint':
      case 'polish':
        this.select(op === 'repaint' ? partId.finish : partId.detail);
        run('ASSIST', 1);
        this.charge(s.manualStep);
        return;
      case 'mod': {
        const [field, choices] = modOptions[param];
        run(param, (s[field] + choices.length + n) % choices.length);
        break;
      }
      case 'stage':
        if (run('STAGE', k)) {
          if (k === 1 && s.kitDue) this.message('Sport kit fitted · $180 at delivery');
          this.hooks.feedback?.('ok', 7);
        }
        break;
      case 'tune':
        run('TUNE', clamp(s.tune + k, 0, 100));
        break;
      case 'map':
        run('TUNE', k);
        break;
      case 'dyno':
        if (!s.verified || s.view !== 6) {
          if (!run('TOOL', toolId.dyno) || !run('DYNO')) break;
          this.startTest(6);
          return;
        }
        break;
      case 'roadView': {
        const flags = (s.settings & ~2048 & (this.xr ? ~128 : 65535)) | (k === 2 ? 128 : k === 1 ? 2048 : 0);
        prefs.seat = k !== 0;
        this.oldSeat = null;
        if (run('OPTIONS', flags) && s.view === 7) {
          this.aim('view');
          this.station(2, 7);
        }
        break;
      }
      case 'drive':
        this.course = k;
        if (run('DRIVE', k)) {
          this.startTest(7);
          return;
        }
        break;
      case 'gas':
      case 'throttle':
        this.throttle = clamp(op === 'gas' ? this.throttle + k : k, 0, 100);
        run('FUEL', this.throttle, 100, 0);
        this.redraw();
        return;
      case 'park':
        if (run('PARK')) {
          this.leaveSeat();
          this.hooks.feedback?.('park', 0);
          this.resetPose();
          this.go('service');
          this.aim('default');
          return;
        }
        break;
      case 'finish':
        const bill = this.itemise();
        if (run('FINISH', k)) {
          this.bill = bill;
          this.settle();
          this.message('Order closed.', 'good');
          this.hooks.feedback?.('cash', 0);
          this.resetPose();
          this.go('invoice');
          this.aim('default');
          return;
        }
        break;
      case 'retry':
        this.enter(s.mode, s.offer);
        return;
      case 'cancel':
        if (run('ABANDON')) {
          this.resetPose();
          this.aim('default');
          return this.go('board');
        }
        break;
      case 'career':
      case 'resumeSandbox':
        saves.select(op === 'resumeSandbox');
        if (saves.free && s.parked) run('RESUME');
        this.showroom = null;
        this.layout = (s.settings >> 8) & 3;
        this.resetPose();
        this.aim('default');
        return this.go(s.active ? this.resumePage() : 'board');
      case 'mode':
        if (k !== 1 && saves.free) {
          saves.select(false);
          this.aim('default');
        }
        this.mode = k;
        return this.go('contracts');
      case 'offer':
        this.offer = k;
        this.passKey = false;
        return this.go('offer');
      case 'book':
        this.book = k;
        return this.go('book');
      case 'accept':
        this.enter(this.mode, this.offer);
        return;
      case 'day':
        if (run('NEXT_DAY')) this.message('Dispatch updated for day ' + s.day + '.');
        break;
      case 'search':
        if (run('SEARCH', k)) {
          this.message(binName(k) + ' · ' + recovered(s), s.loot === 255 ? 'info' : 'good');
          this.hooks.feedback?.('PULL', 0);
        }
        break;
      case 'discardKey':
        this.passKey = true;
        break;
      case 'decline':
        if (run('DECLINE_FIND')) {
          this.passKey = false;
          this.message('The seller has released the project.');
        }
        break;
      case 'upgrade':
        if (run('UPGRADE', k)) {
          this.message('Workshop upgrade installed.', 'good');
          this.hooks.feedback?.('ok', 0);
        }
        break;
      case 'decor':
        run('DECOR', k);
        break;
      case 'layout':
        this.layout = (this.layout + 1) % 3;
        run('OPTIONS', (s.settings & ~768) | (this.layout << 8));
        break;
      case 'bids':
      case 'sale':
        this.trade = k;
        this.bid = Math.floor(vehicles[k].value * 0.25);
        this.confirmSale = false;
        return this.go(op);
      case 'bid':
        this.bid = clamp(this.bid + k, 50, 100000);
        break;
      case 'bidNow':
        if (run('BUY_CAR', this.trade, this.bid)) {
          this.message('Winning bid. Vehicle added.', 'good');
          return this.go('fleet');
        }
        break;
      case 'own':
        if (s.active) {
          this.message('Finish the current order first.', 'error');
          break;
        }
        return this.enter(8, this.trade);
      case 'askSale':
        this.confirmSale = true;
        break;
      case 'sell':
        if (run('SELL', this.trade)) {
          this.message('Sold for ' + money(s.lastSale) + '.', 'good');
          return this.go('fleet');
        }
        break;
      case 'move':
        this.setPose(k, n);
        break;
      case 'center':
        this.resetPose();
        if (s.active) this.view(0);
        this.aim('default');
        this.station(2, 0);
        break;
      case 'dock':
        this.station(0);
        break;
      case 'focus':
        if (!s.active || inTest(s)) break;
        this.view(this.viewFor(s.manualStep), true);
        this.station(2, 12);
        break;
      case 'view':
        if (k === 10 && s.tool === 0) run('TOOL', toolId.ratchet);
        if (k === 3 && !s.lift) {
          const tool = s.tool;
          run('TOOL', toolId.lift);
          run('LIFT', 3);
          run('TOOL', tool);
          this.hooks.feedback?.('LIFT', toolId.lift);
        }
        this.view(k);
        this.station(2, k);
        break;
      case 'toggle':
        if (run('OPTIONS', s.settings ^ (1 << k))) {
          if (k === 12) this.station(2, 0);
          if (k === 0) this.message(guided(s) ? 'Guided repairs enabled.' : 'Manual repairs enabled.');
          if (k === 5) this.station(handsOn(this) ? 3 : 0);
          if (k === 10 && s.settings & 1024) prefs.switch = false;
        }
        break;
      case 'switch':
        prefs.switch = !prefs.switch;
        if (prefs.switch && s.settings & 1024) run('OPTIONS', s.settings & ~1024);
        break;
      case 'height':
        run('HEIGHT', clamp((s.height || this.eye()) + k, 1, 100));
        if (!handsOn(this)) this.station(2, 0);
        else this.message('Eye level ' + (92 + s.height * 0.9).toFixed(0) + ' cm.');
        break;
      case 'calibrate':
        run('HEIGHT', clamp(Math.round((sim.meter[121] * 100 - 92) / 0.9), 1, 100));
        if (!handsOn(this)) this.station(2, 0);
        break;
      case 'reach':
        run('REACH', clamp(s.reach + k, 50, 200));
        this.station(handsOn(this) ? 3 : 0);
        break;
      case 'music':
      case 'voice':
      case 'sfx':
      case 'volume':
        if (op === 'volume' && prefs.volume) prefs.unmuted = prefs.volume;
        prefs[op] = clamp(prefs[op] + k, 0, 100);
        this.hooks.volume?.(prefs.volume);
        break;
      case 'mute':
        if (prefs.volume) prefs.unmuted = prefs.volume;
        prefs.volume = prefs.volume ? 0 : prefs.unmuted;
        this.hooks.volume?.(prefs.volume);
        break;
      case 'quality':
        prefs.quality = (prefs.quality + 4 + k) % 4;
        this.hooks.quality?.(prefs.quality);
        break;
      case 'stats':
        this.stats = !this.stats;
        break;
      case 'lesson':
      case 'repeat':
      case 'skip':
        this.hooks.lesson?.(op);
        return;
      case 'coach':
        prefs.coach = !prefs.coach;
        break;
      case 'home':
      case 'exitVR':
      case 'export':
      case 'import':
      case 'enterVR':
      case 'expand':
        this.save();
        this.hooks.action?.(op);
        return;
      case 'hide':
        this.tabOpen = !this.tabOpen;
        this.hooks.update?.(this, false);
        return;
      default:
        return;
    }
    this.redraw();
    this.save();
  }
  /** Take the driver's seat for one road test, without changing the setting. */
  takeSeat() {
    const { s } = this;
    if (!this.hands || !this.saves.prefs.seat || s.settings & (128 | 2048)) return;
    if (this.run('OPTIONS', s.settings | 2048)) this.oldSeat = true;
  }
  leaveSeat() {
    if (this.oldSeat) this.run('OPTIONS', this.s.settings & ~2048);
    this.oldSeat = null;
  }
  /** What the finished work earned, before the ledger closes. */
  itemise() {
    const { s } = this;
    return {
      reward: s.reward,
      call: !!s.fresh && !s.wrongTest && s.tests <= s.service,
      road: s.road > 0,
      clean: this.saves.review?.clean !== false,
      costs: s.costs,
      rank: s.rank,
      xp: s.xp,
      car: s.vehicle,
      free: s.mode === 1,
    };
  }
  /** Stars are for the player alone. They never change what a job pays. */
  settle() {
    const { bill, s } = this;
    const { prefs } = this.saves;
    bill.bonus = s.bonus;
    bill.tip = s.tip;
    bill.call ||= bill.bonus > 0;
    this.saves.review = bill.free ? null : { call: bill.call, clean: bill.clean };
    bill.stars = Number(bill.call) + Number(bill.clean) + Number(bill.road);
    bill.pay = s.nextPay;
    bill.gain = s.nextXp;
    bill.at = performance.now();
    if (!bill.free) {
      prefs.streak = bill.call && bill.clean ? prefs.streak + 1 : 0;
      prefs.top = Math.max(prefs.top, prefs.streak);
    }
    bill.streak = prefs.streak;
  }
  /** Turn the key from a screen: hold it long enough to catch, then let go. */
  crank() {
    const { s } = this;
    if (!s.active || s.view > 4 || this.stroke) return;
    this.sim.key(1);
    this.keyUntil = performance.now() + 1250;
  }
  /** Sound and touch follow the starter, the catch and the resting engine. */
  listen(now) {
    const m = this.sim.meter;
    if (this.keyUntil && now > this.keyUntil) {
      this.keyUntil = 0;
      this.sim.key(0);
    }
    const phase = m[256] | 0;
    if (phase !== this.engine) {
      if (phase === 1) this.hooks.feedback?.('key', 0);
      if (phase === 4) this.hooks.pulse?.(0.95, 150);
      this.engine = phase;
      this.shakeAt = 0;
    }
    const beat = [0, 0, 85, m[257] === 3 ? 330 : 118, 0][phase];
    if (beat && now > (this.shakeAt || 0)) {
      this.shakeAt = now + beat;
      this.hooks.pulse?.(phase === 2 ? 0.34 : 0.62, phase === 2 ? 18 : 42);
    }
    if (m[261] !== this.heard) {
      const news = m[261] > (this.heard || 0) || (m[261] && m[261] !== this.heard);
      this.heard = m[261];
      if (news) {
        const [title, text] = heard[m[261] - 1];
        this.message(title + '. ' + text, m[261] === 1 ? 'good' : 'warn');
        this.redraw();
      }
    }
  }
  /** A stuck bolt creaks and shudders until it lets go all at once. */
  strain(now) {
    const m = this.sim.meter;
    const w = this.stroke;
    const [load, broke] = [m[266], m[267] > 0];
    if (w?.physical && w.step === 'REMOVE' && load > 0.05 && load < 1 && !broke) {
      if (load > 0.24 && now > (w.creakAt || 0)) {
        w.creakAt = now + 760;
        this.hooks.feedback?.('strain', w.tool);
      }
      if (now > (w.shakeAt || 0)) {
        w.shakeAt = now + 96 - 58 * load;
        this.hooks.pulse?.(0.12 + 0.6 * load, 20);
      }
    }
    if (broke && !this.broke && w) {
      this.hooks.feedback?.('break', w.tool);
      this.hooks.pulse?.(1, 135);
    }
    this.broke = broke;
  }
  startTest(view) {
    if (view === 7) this.takeSeat();
    this.sim.engineOff();
    this.lastGate = 0;
    this.lastContact = 0;
    this.frameUpdate = 0;
    this.drive = { throttle: 0, steer: 0, brake: 0 };
    this.throttle = 0;
    this.resetPose();
    this.sim.observe();
    this.hooks.feedback?.(view === 7 ? 'drive' : 'dyno', 15);
    this.go('service');
    this.aim('view');
  }
  fuel(gas, steer, brake) {
    this.sim.run(
      'FUEL',
      clamp(Math.round(gas), 0, 100),
      clamp(Math.round(100 + steer), 0, 200),
      clamp(Math.round(brake), 0, 100),
    );
  }
}
