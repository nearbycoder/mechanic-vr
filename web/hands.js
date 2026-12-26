// Hands-first play. Blood reports what each hand physically did; this file
// turns it into the work-order command that a tablet button would have sent.
// Eligibility and prices still come from Blood, so no shortcut exists here.
import {
  paints,
  tools,
  toolId,
  parts,
  partId,
  label,
  guided,
  has,
  bad,
  viewFor,
  underneath,
  isOpen,
  pinIndex,
} from './jobs.js';

export const PORT = 250;
/** Mid-sentence, without flattening 12 V or ECU. */
export const low = (name) => name.replace(/\b[A-Z][a-z]+/g, (w) => w.toLowerCase());
const NOBODY = 255;
const WORDS = 20;
const events = [
  '',
  'tool',
  'stow',
  'bolt',
  'free',
  'touch',
  'apart',
  'part',
  'drop',
  'mount',
  'crate',
  'hood',
  'button',
  'clip',
  'pick',
];
const turning = ['REMOVE', 'TIGHTEN'];
// Steps finished by resting a tool on the work and keeping it there.
const resting = ['TEST', 'WASH', 'WELD', 'FIX', 'FILL', 'PULL', 'SEAT'];
/** Shop machines. They stand on the floor, so the green button runs them. */
export const machines = new Set([toolId.lift, toolId.hoist, toolId.dyno, toolId.changer, toolId.balancer]);

export const handsOn = (app) => app.xr && !(app.s.settings & 4096);
/** Draining and refilling happen at their own station, unless a switch does it. */
export const wet = (app, { step, part }) =>
  parts[part]?.tool === toolId.drain && ['PULL', 'SEAT', 'FILL'].includes(step) && !app.saves.prefs.switch;
/** Views where the car is in reach. Bodywork is one of them. */
export const working = (s) => s.active && (s.view <= 4 || s.view === 13);
export const bodywork = ['SAND', 'SPRAY', 'POLISH', 'WELD'];

/** The step to work on now, whether the player is guided or chose a part. */
export function task(app) {
  const { s } = app;
  const lead = app.cases.route();
  if (lead) return lead;
  const plan = guided(s);
  return plan
    ? { step: s.nextStep, part: s.targetPart, tool: s.nextTool, bolt: s.nextBolt }
    : { step: s.manualStep, part: s.selected, tool: s.selectedTool, bolt: s.selectedBolt };
}

/** A removed part stays beside the player. Only fixed machines need a bench. */
export function handView(s, step) {
  const goal = viewFor(s, step);
  if (goal !== 5 || ['PIN', 'BALANCE'].includes(step)) return goal;
  const machine = s.selected >= 100 && s.selected < 136 && (s.selected - 100) % 9 === 1;
  if (machine && isOpen(s.parts[s.selected - 1])) return 5;
  if (s.selected >= 100 && s.selected < 136) return 2;
  return underneath(s) ? 3 : 1;
}

export class HandWork {
  constructor(app, pulse) {
    this.app = app;
    this.pulse = pulse;
    this.held = 0;
    this.seen = -1;
    this.ctl = new Float32Array(WORDS);
    this.at = app.sim.x.e.blood_alloc(WORDS * 4, 16);
    this.pad = false;
    this.shown = 0;
    this.refused = 0;
    this.warned = '';
    this.contact = 0;
    this.listeners = new Set();
  }
  get on() {
    return this.app.sim.meter[161] > 0;
  }
  get busy() {
    return this.app.sim.meter[198] > 0;
  }
  tell(name, detail = {}) {
    for (const fn of this.listeners) fn(name, detail);
  }
  say(text, tone = 'error') {
    if (this.warned === text && performance.now() < this.quiet) return;
    this.warned = text;
    this.quiet = performance.now() + 2600;
    this.app.message(text, tone);
    if (tone === 'error') this.app.hooks.feedback?.('error', this.app.s.tool);
    this.tell('warning', { text });
  }
  refuse(h) {
    this.refused = h + 1;
  }
  equip(tool) {
    const { s, sim } = this.app;
    if (s.tool === tool) return true;
    return !sim.run('TOOL', tool);
  }
  /** Finish a step at once, exactly as the end of a timed stroke would. */
  perform(step) {
    const { app } = this;
    app.stroke = { step, part: app.s.selected, tool: app.s.tool, bolt: NOBODY, source: 'hand' };
    return app.complete();
  }
  showPad(open = !this.pad) {
    this.pad = open;
    this.app.redraw(true);
    this.tell('tablet', { open });
  }

  // ── What a hand did ────────────────────────────────────────────────
  tool(t, h) {
    const { app } = this;
    if (app.stroke) app.cancelStroke();
    this.held = t;
    if (!this.equip(t)) this.say(tools[t].name + ' is locked. Buy it in Upgrades.');
    this.pulse(h, 0.36, 34);
    app.hooks.feedback?.('tool', t);
  }
  stow(t, h, near) {
    this.held = 0;
    this.pulse(h, 0.2, 22);
    if (near) this.app.hooks.feedback?.('tool', 0);
    this.app.release('xr' + h, true);
  }
  bolt(i, h) {
    const { app } = this,
      { s } = app;
    if (s.view === 5) return this.dab(i, h);
    const { step, tool, part } = task(app);
    const impact = step === 'REMOVE' && tool === toolId.ratchet && this.held === toolId.impact;
    if (part !== s.selected || !turning.includes(step)) return this.refuse(h);
    if (this.held !== tool && !impact) {
      this.say((step === 'TIGHTEN' ? 'Tighten with the ' : 'Loosen with the ') + low(tools[tool].name) + '.');
      return this.refuse(h);
    }
    if (app.stroke) app.cancelStroke();
    this.equip(this.held);
    if (!app.charge(step, i, 'xr' + h)) return this.refuse(h);
    this.pulse(h, 0.55, 38);
  }
  /** A fingertip on the balancer wheel or on the wiring jig. */
  dab(i, h) {
    const { app } = this;
    if (app.stroke) return;
    this.pulse(h, 0.4, 30);
    app.stageInput({ part: app.s.selected, bolt: i }, 'tap');
    if (i >= 16) this.lead = i < 19 && !(app.s.current.pins & (1 << (i - 16)));
    app.hooks.feedback?.('tool', app.s.tool);
  }
  free(i, h) {
    this.app.release('xr' + h);
  }
  part(p, h) {
    const { app } = this,
      { s } = app;
    this.pulse(h, 0.42, 45);
    if (s.parts[p].state === 1) return app.hooks.feedback?.('tool', 0);
    const { step, tool, part } = task(app);
    if (step !== 'PULL' || part !== p) return this.refuse(h);
    if (tool !== toolId.hands) {
      this.say('Use the ' + low(tools[tool].name) + ' for this one.');
      return this.refuse(h);
    }
    if (app.stroke) app.cancelStroke();
    if (!this.equip(0) || !app.charge('PULL', NOBODY, 'xr' + h)) this.refuse(h);
  }
  drop(p, h) {
    this.app.release('xr' + h);
    this.pulse(h, 0.17, 20);
  }
  mount(p, h) {
    const { app } = this,
      { s } = app;
    const { step, part, tool } = task(app);
    if (p !== s.selected || p !== part || s.current.state !== 1 || app.stroke) return this.refuse(h);
    if (step !== 'SEAT') {
      const d = s.current;
      if (bad(d)) this.say('That part failed its test. Fit the replacement.');
      else if (d.work) this.say('Finish cleaning it first.');
      else if (s.under < parts.length) this.say('Refit the ' + low(label(s, s.under)) + ' first.');
      return;
    }
    if (!this.equip(guided(s) ? tool : toolId.hands) || !this.perform('SEAT')) return;
    app.hooks.feedback?.('seat', 0);
    this.pulse(h, 1, 96);
  }
  // Use the same part and step for drawing the box and accepting its grab.
  canUnbox(plan) {
    const { s } = this.app;
    return !!(
      working(s) &&
      s.selected === plan.part &&
      s.current.state === 1 &&
      s.part.fault &&
      s.current.health < 100 &&
      !['PIN', 'BALANCE'].includes(plan.step) &&
      (plan.step === 'REPLACE' || (bad(s.current) && s.current.known === 1))
    );
  }
  crate(p, h) {
    const { app } = this;
    if (app.stroke || p !== app.s.selected || !this.canUnbox(task(app)) || !app.replace(p))
      return this.refuse(h);
    this.pulse(h, 0.4, 50);
    this.tell('delivered', { part: p });
  }
  hood(state, h) {
    const { app } = this,
      { s } = app;
    const { step, part } = task(app);
    const want = state === 1 ? 'SEAT' : 'PULL';
    this.pulse(h, 0.3, 36);
    if (guided(s) && (part !== partId.hood || step !== want)) {
      this.say(state === 1 ? 'Leave it open until the work is done.' : 'The hood stays shut for this step.');
      return this.refuse(h);
    }
    if (app.stroke) app.cancelStroke();
    if (s.selected !== partId.hood) app.run('SELECT', partId.hood);
    if (!this.equip(0) || !app.charge(want, NOBODY, 'xr' + h)) this.refuse(h);
  }
  button(id, h) {
    this.pulse(h, 0.6, 28);
    // The throttle blip is all sound and motion. Blood already has it.
    if (id === 6) return;
    if (id > 7) return this.dash(id - 8);
    this.app.hooks.feedback?.('tool', 0);
    if (id < 4 && this.gate && !this.gate(id)) return;
    if (id === 0) this.go();
    if (id === 1) this.showPad();
    if (id === 2) this.raise(1);
    if (id === 3) this.raise(-1);
    if (id > 3) this.app.act('height:' + (id === 4 ? 4 : -4));
  }
  /** The two buttons beside the wheel, lit once a run is over. */
  dash(id) {
    const { app } = this;
    if (app.s.view !== 7 || !app.sim.meter[13]) return;
    app.act(id ? 'drive:' + app.course : 'park');
  }
  /** What hangs on the clipboard stand right now. */
  choices() {
    const { app } = this,
      { s } = app;
    if (!s.active) return this.hideClips ? [] : [0, 1, 2].map((i) => ({ kind: 'order', i }));
    if (!working(s) || app.stroke || this.busy || !['service', 'part'].includes(app.page)) return [];
    if (app.cases.question) return app.cases.question.list.map((part, i) => ({ kind: 'suspect', i, part }));
    const step = guided(s) ? s.nextStep : '';
    const roads = [
      { kind: 'road', i: 0 },
      { kind: 'road', i: 1 },
    ];
    if (step === 'DRIVE') return roads;
    if (step === 'FINISH' && !s.road && ![1, 7, 8].includes(s.mode))
      return [{ kind: 'sign', i: 0 }, ...roads];
    return [];
  }
  clip(i, h) {
    const { app } = this;
    if (this.gate && !this.gate('clip')) return;
    const choice = this.choices()[i];
    if (!choice) return;
    this.pulse(h, 0.5, 60);
    if (choice.kind === 'suspect') {
      if (app.cases.choose(i)) app.hooks.feedback?.('tool', 0);
      else this.say('That one is already ruled out.');
      return;
    }
    if (choice.kind === 'sign') return app.act('finish:1');
    if (choice.kind === 'road') return app.act('drive:' + choice.i);
    app.mode = 0;
    app.enter(0, i);
    app.hooks.feedback?.('ok', 0);
  }
  pick(kind, h) {
    this.pulse(h, 0.45, 34);
  }

  /** The green button runs whatever has no physical control of its own. */
  primary() {
    const { app } = this;
    if (app.s.active && working(app.s) && guided(app.s) && app.s.nextStep === 'TUNE' && !app.pad) {
      const kit = app.s.stage + 1;
      return app.s.hp >= app.s.powerGoal || kit > 3
        ? null
        : { text: 'Fit stage ' + kit + ' kit', cmd: 'stage:' + kit };
    }
    if (!app.s.active) return app.page === 'invoice' ? { text: 'Next work order', cmd: 'page:board' } : null;
    return app.model?.items.find((i) => i.mood === 'primary') || null;
  }
  physical() {
    const { app } = this;
    if (!working(app.s) || !['service', 'part', 'surface'].includes(app.page)) return false;
    const { step, tool } = task(app);
    if (machines.has(tool) && step !== 'LIFT') return false;
    if (wet(app, task(app))) return false;
    return !['DYNO', 'DRIVE', 'FINISH', 'TUNE', 'SELECT', 'PIN', 'BALANCE'].includes(step);
  }
  go() {
    const { app } = this;
    if (app.stroke) return;
    this.tell('go');
    if (this.physical() && !app.saves.prefs.switch) {
      this.tell('help');
      return;
    }
    // A machine does the whole step. Picking it up is not a step of its own.
    const plan = app.s.active && working(app.s) ? task(app) : null;
    if (plan && plan.step !== 'LIFT' && machines.has(plan.tool) && ['service', 'part'].includes(app.page)) {
      if (this.equip(plan.tool)) app.charge(plan.step, plan.bolt ?? NOBODY, 'button');
      return;
    }
    if (plan && wet(app, plan) && ['service', 'part'].includes(app.page)) {
      if (this.equip(plan.tool)) app.act('transfer');
      return;
    }
    const item = this.primary();
    if (!item) {
      if (!app.s.active) this.showPad(true);
      return;
    }
    app.act(item.cmd);
    if (/^page:(?!service|board)/.test(item.cmd)) this.showPad(true);
  }
  raise(way) {
    const { app } = this,
      { s } = app;
    if (!working(s) || app.stroke) return;
    const { step } = task(app);
    // Two buttons, whatever the job turns: the lift, the color or the map.
    if (step === 'SPRAY') return app.act('paint:' + this.shade(way));
    if (step === 'TUNE') return app.act('tune:' + way * 2);
    if (s.view === 13) return;
    const deep = guided(s) ? parts[s.targetPart]?.lift : s.part.lift;
    const next = way > 0 ? (deep || s.lift >= 2 ? 3 : 2) : s.lift === 3 && !deep ? 2 : 0;
    if (next === s.lift) return;
    if (way < 0 && guided(s) && step !== 'DYNO' && s.part.lift && s.missing) {
      this.say('Finish the work underneath before you lower the car.');
      return;
    }
    if (!this.equip(toolId.lift) || !app.run('LIFT', next)) return;
    app.hooks.feedback?.('LIFT', toolId.lift);
    this.equip(this.held);
    app.afterWork();
    if (!guided(s)) app.view(handView(s, s.manualStep), !!s.focus);
    this.tell('lift', { level: next });
  }

  /** The next color this shop can mix, or the one the order asks for. */
  shade(way) {
    const { s } = this.app;
    if (s.commission === 4) return s.paintGoal;
    const pearl = s.mode === 1 || has(s, 4);
    let k = s.colorPick;
    do k = (k + way + paints.length) % paints.length;
    while (paints[k][2] === 'pearl' && !pearl);
    return k;
  }

  // A probe, washer or welder works for as long as it rests on the part.
  rest(m) {
    const { app } = this,
      { s } = app;
    const w = app.stroke;
    if (w?.resting) {
      const h = Number(w.source[2]);
      this.touched = h;
      if (m[223 + h] === NOBODY) {
        app.cancelStroke();
        this.contact = performance.now() + 240;
        if (w.progress > 0.1 && w.progress < 0.9) app.message('Keep it on the work until it finishes.');
      } else this.pulse(h, 0.09, 14);
      return;
    }
    if (w || performance.now() < this.contact) return;
    const plan = task(app);
    for (let h = 0; h < 2; h++) {
      const target = m[223 + h];
      if (target === NOBODY) {
        if (this.touched === h) this.touched = -1;
        continue;
      }
      const tool = m[196] === h ? this.held : 0;
      const scan = target === PORT;
      if (scan && s.scanned) continue;
      const step = scan ? 'SCAN' : plan.step;
      if (!scan && (!resting.includes(step) || plan.part !== s.selected || target !== s.selected)) continue;
      if (tool !== plan.tool) {
        if (this.touched !== h && tool && !turning.includes(step))
          this.say(
            plan.tool
              ? 'This step needs the ' + low(tools[plan.tool].name) + '.'
              : 'Use an empty hand for this. Put the tool back on the cart.',
          );
        this.touched = h;
        continue;
      }
      // Taking hold of a part with an empty hand is a grab, not a rub.
      if (!tool && step !== 'TEST') continue;
      if (!this.equip(tool)) continue;
      if (
        app.charge(step, NOBODY, 'xr' + h, {
          animated: false,
          physical: false,
          instruction: '',
          resting: true,
        })
      ) {
        this.pulse(h, 0.4, 32);
        this.contact = 0;
        return;
      }
    }
  }

  /** The next terminal or weight position, when a bench step needs one. */
  spot() {
    const { app } = this,
      { s } = app;
    if (!s.active || s.view !== 5) return -1;
    const { step } = task(app);
    if (step === 'PIN') {
      // First the lead, then the terminal that reads the same.
      if (!this.lead) return app.lead;
      return 3 + pinIndex(s, app.lead);
    }
    const goal = (s.sector + 4) % 8;
    return step === 'BALANCE' && (app.page !== 'balance' || app.sector !== goal) ? goal : -1;
  }
  /** Walking up to a bench instrument is enough to have it in hand. */
  station() {
    const { app } = this,
      { s } = app;
    // Bodywork starts by itself: the panel is masked and the tool is out.
    if (s.active && s.view <= 4 && !app.stroke && ['service', 'part'].includes(app.page)) {
      const plan = task(app);
      if (bodywork.includes(plan.step) && plan.part >= partId.rail) return app.openSurface(plan.part);
    }
    const { step, tool } = s.active && s.view === 5 && !app.stroke ? task(app) : {};
    const page = { PIN: 'wiring', BALANCE: 'balance' }[step];
    if (!page) {
      this.lead = false;
      this.set = '';
      return;
    }
    const key = page + s.selected;
    if (this.set === key) return;
    this.set = key;
    if (this.equip(tool) && app.page !== page) app.go(page);
    else if (s.tool !== tool) this.say(tools[tool].name + ' is locked. Buy it in Upgrades.');
    if (step === 'BALANCE') {
      app.weight = s.weight;
      app.sector = s.sector;
      app.redraw();
    }
  }

  step() {
    const { app } = this,
      { sim, s } = app;
    const m = sim.meter;
    if (!this.on) {
      this.seen = m[160];
      this.held = 0;
      return;
    }
    if (this.seen < 0 || m[160] < this.seen) this.seen = 0;
    const from = Math.max(this.seen, m[160] - 8);
    const news = [];
    for (let i = from; i < m[160]; i++) {
      const k = 162 + (i % 8) * 4;
      news.push([events[m[k]], m[k + 1], m[k + 2], m[k + 3]]);
    }
    this.seen = m[160];
    this.refused = 0;
    for (const [name, a, b, c] of news) {
      if (!this[name]) continue;
      this[name](a, b, c);
      this.tell(name, { a, hand: b, c });
    }
    const live = working(s) && m[199];
    if (live) this.rest(m);
    // Blood tracks the hand; the work order follows it between operations.
    if (live && !app.stroke && s.tool !== this.held) sim.run('TOOL', this.held);
    // Moving to a bench puts a tool away without a hand letting go of it.
    this.held = m[195];
    this.station();
    // B or Y opens the tablet inside Blood. Follow only a change seen there.
    if (m[112] !== this.shown) {
      this.shown = m[112];
      if (this.shown !== this.ctl[10]) this.pad = !!this.shown;
    }
    this.write();
  }
  // Which props are out and what glows. Blood places and draws them.
  write() {
    const { app, ctl } = this,
      { s, sim } = app;
    const plan = s.active ? task(app) : {};
    const phys = this.physical();
    const need = s.active && phys ? plan.tool : 0;
    // These stations are worked by touch, without a panel.
    const touched =
      s.view === 15 ||
      (s.view === 16 && guided(s)) ||
      (s.view === 5 && ['PIN', 'BALANCE'].includes(plan.step));
    const seated = s.view === 7 && !!(s.settings & 2048) && !(s.settings & 128);
    const station = s.active && !working(s) && s.view !== 6 && !touched && !seated;
    const wanted = this.pad || station || (s.view === 6 && this.pad);
    ctl[0] = need && !machines.has(need) ? need : NOBODY;
    ctl[1] = Number(this.canUnbox(plan));
    ctl[2] = this.pad ? 0 : this.choices().length;
    ctl[3] = phys ? 1 : this.primary() || !s.active ? 2 : 0;
    ctl[4] = ['LIFT', 'TUNE'].includes(plan.step) ? 2 : 1;
    ctl[8] = need || NOBODY;
    ctl[9] = Number(s.mode === 1 || has(s, 0));
    ctl[10] = Number(wanted);
    ctl[12] = this.refused;
    ctl[13] = Number(
      working(s) && !s.scanned && s.mode !== 3 && (plan.step === 'SCAN' || this.held === toolId.scanner),
    );
    ctl[14] = Math.max(0, this.spot());
    ctl[16] = 0;
    ctl[17] = Number(s.view === 7 && sim.meter[13] > 0);
    if (this.mark) this.mark(ctl);
    const { x } = sim;
    new Float32Array(x.e.memory.buffer, this.at, WORDS).set(ctl);
    x.e.shop_cell(x.h, this.at, WORDS);
  }
}
