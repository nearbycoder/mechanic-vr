// The instructor. One live situation decides the card, the marker, the ghost
// hand and the spoken line. The first lesson holds everything else back until
// the action it has just taught has been done; after that the same guide
// stays quietly beside the work.
import { lines, lesson } from '../content/lesson.mjs';
import { Cards } from './cards.js';
import { task, working, low, machines, PORT } from './hands.js';
import {
  tools,
  toolId,
  parts,
  partId,
  label,
  guided,
  money,
  boltCount,
  complaint,
  vehicles,
  carName,
  jobName,
  describeLock,
  serviceLabel,
  modes,
  ranks,
} from './jobs.js';

const aim = {
  none: 0,
  tool: 1,
  bolt: 2,
  part: 3,
  mount: 4,
  mat: 5,
  wheel: 21,
  crate: 6,
  port: 7,
  hood: 8,
  go: 9,
  tablet: 10,
  lift: 11,
  clip: 12,
  lever: 13,
  bar: 14,
  stow: 15,
  car: 16,
  screen: 17,
  spot: 18,
  arm: 19,
  height: 20,
};
const show = {
  none: 0,
  grab: 1,
  loosen: 2,
  tighten: 3,
  pull: 4,
  place: 5,
  press: 6,
  lift: 7,
  lower: 8,
  touch: 9,
  squeeze: 10,
  slide: 11,
  stretch: 12,
};
const intro = ['welcome', 'fit', 'cart', 'grab', 'stow'];
const outro = ['paid', 'walk', 'tablet', 'away', 'done'];
// A comfortable stretch from the neck to the palm for an average adult.
const stretch = 0.6;
const at = (id, target = 'none', ghost = 'none', tool = 0) => ({ id, target, ghost, tool });

/** What the player should do now, from the state of the car and both hands. */
export function situation(app, work) {
  const { s } = app,
    m = app.sim.meter;
  if (!s.active) return at('board', 'clip', 'grab');
  if (s.view === 6) {
    if (s.verified && m[13] === 1) return at('dyno.done', 'go', 'press');
    return m[13] ? at('dyno.go', 'go', 'press') : at('dyno.lever', 'lever', 'slide');
  }
  if (s.view === 5 && s.nextStep === 'BALANCE')
    return work.spot() < 0 ? at('balance.fit', 'go', 'press') : at('balance', 'wheel', 'press');
  if (s.view === 5 && s.nextStep === 'PIN')
    return at(work.spot() < 3 ? 'wire.lead' : 'wire.pin', 'wheel', 'press');
  if (!working(s)) return work.primary() ? at('bench', 'go', 'press') : at('bench');
  const { step, part, tool } = task(app);
  const held = work.held,
    carrying = m[198] > 0;
  const own = s.part;
  if (step === 'SCAN')
    return held === toolId.scanner
      ? at('scan.port', 'port', 'touch')
      : at('scan.take', 'tool', 'grab', toolId.scanner);
  if (step === 'LIFT') return at('lift', 'lift', 'press');
  if (part === partId.hood && step === 'PULL') return at('hood.open', 'hood', 'lift');
  if (part === partId.hood && step === 'SEAT') return at('hood.close', 'hood', 'lower');
  if (step === 'DYNO') return at('dyno.go', 'go', 'press');
  if (step === 'FINISH') return at('finish', 'go', 'press');
  if (step === 'DRIVE') return at('road', 'go', 'press');
  if (step === 'SELECT') return at('choose', 'go', 'press');
  if (['PIN', 'BALANCE', 'TUNE', 'SAND', 'SPRAY', 'POLISH'].includes(step)) return at('bench', 'go', 'press');
  if (machines.has(tool))
    return carrying && s.current.state === 1 ? at('mat.hoist', 'mat', 'place') : at('machine', 'go', 'press');
  const first = step === 'REMOVE' || step === 'TIGHTEN';
  const some = first && (step === 'REMOVE' ? boltCount(s) > 0 : boltCount(s) < s.station);
  if (first) {
    const fine = held === tool || (step === 'REMOVE' && tool === toolId.ratchet && held === toolId.impact);
    const kind =
      { [toolId.pliers]: 'pliers', [toolId.driver]: 'driver', [toolId.torque]: 'torque' }[tool] || 'ratchet';
    if (!fine) return at(kind + '.take', 'tool', 'grab', tool);
    if (kind === 'pliers' || held === toolId.impact) return at('pliers.squeeze', 'bolt', 'squeeze');
    if (kind === 'driver') return at('driver.twist', 'bolt', step === 'REMOVE' ? 'loosen' : 'tighten');
    return at(kind + (some ? '.next' : '.turn'), 'bolt', step === 'REMOVE' ? 'loosen' : 'tighten');
  }
  if (step === 'TEST') {
    if (own.test === toolId.hands) return at('inspect', 'part', 'touch');
    const kind = own.test === toolId.gauge ? 'gauge' : 'meter';
    return held === tool ? at('meter.touch', 'part', 'touch') : at(kind + '.take', 'tool', 'grab', tool);
  }
  if (step === 'REPLACE') return carrying ? at('mat', 'mat', 'place') : at('crate', 'crate', 'grab');
  if (carrying && s.current.state === 1 && step !== 'SEAT') return at('mat', 'mat', 'place');
  if (tool !== toolId.hands)
    return held === tool
      ? at('tool.touch', s.current.state === 1 ? 'mat' : 'part', 'touch')
      : at('tool.take', 'tool', 'grab', tool);
  if (step === 'PULL') return at('pull', 'part', 'pull');
  if (step === 'SEAT') return carrying ? at('seat', 'mount', 'place') : at('seat.take', 'mat', 'grab');
  return at('bench', 'go', 'press');
}

export class Coach {
  constructor(app, r, work) {
    this.app = app;
    this.work = work;
    this.cards = new Cards(r);
    this.cards.bar();
    this.lesson = false;
    this.phase = '';
    this.id = '';
    this.since = 0;
    this.spoken = 0;
    this.note = '';
    this.noteUntil = 0;
    this.now = at('none');
    this.flags = {};
    this.peak = 0;
    work.mark = (ctl) => this.mark(ctl);
    work.gate = (what) => this.gate(what);
    work.listeners.add((name, detail) => this.hear(name, detail));
  }
  get prefs() {
    return this.app.saves.prefs;
  }
  begin() {
    const { app, work } = this;
    const { s, saves } = app;
    app.cancelStroke();
    const starter = !saves.free && s.fresh && (!s.active || (s.mode === 0 && s.offer === 0));
    // A shop with history is set aside. The lesson runs on its own copy of
    // the starter order and cannot spend, earn or overwrite anything.
    if (!starter) saves.setAside();
    if (!app.s.active || !starter) {
      if (app.s.active) app.run('ABANDON');
      app.run('ACCEPT', 0, 0);
    }
    if (!guided(app.s)) app.run('OPTIONS', app.s.settings | 1);
    app.mode = 0;
    app.offer = 0;
    app.page = 'service';
    work.pad = false;
    this.lesson = true;
    this.phase = 'welcome';
    this.flags = {};
    this.peak = 0;
    this.id = '';
    app.resetPose();
    app.guide(true);
    app.station(2, 0);
    app.redraw(true);
  }
  end(finished = true) {
    const { app } = this;
    this.lesson = false;
    this.phase = '';
    this.id = '';
    this.prefs.trained = true;
    app.hooks.hush?.();
    if (app.saves.aside) {
      app.cancelStroke();
      app.saves.bringBack();
      app.go(app.s.active ? 'service' : app.s.parked ? 'invoice' : 'board');
      app.station(2, 0);
    }
    if (!finished) app.message('Lesson skipped. Restart it from Settings.');
    app.save();
    app.redraw(true);
  }
  /** During the lesson only the taught control answers. */
  gate(what) {
    if (!this.lesson) return true;
    const { target } = this.now;
    if (what === 0) {
      if (this.phase === 'cart') {
        this.flags.go = true;
        this.app.station(3);
        return false;
      }
      if (this.phase === 'walk') {
        this.flags.walked = true;
        return false;
      }
      if (target === 'go') return true;
      this.repeat();
      return false;
    }
    if (what === 1) {
      if (['tablet', 'away'].includes(this.phase)) return true;
      // Never trap anyone in a lesson. The tablet offers repeat and skip.
      this.app.page = this.work.pad ? 'service' : 'lesson';
      this.work.showPad();
      return false;
    }
    if (what === 'clip') return this.phase === 'done';
    this.warn('We’ll use the lift on a later job.');
    return false;
  }
  hear(name, { text } = {}) {
    if (name === 'warning') this.warn(text);
    if (name === 'help') this.repeat();
    if (name === 'tool' && this.phase === 'grab' && this.work.held !== toolId.ratchet)
      this.warn('That’s the ' + low(tools[this.work.held].name) + '. Take the glowing one.');
  }
  warn(text) {
    this.note = text;
    this.tone = 'warn';
    this.noteUntil = performance.now() + 3600;
  }
  repeat() {
    this.spoken = 0;
    this.since = performance.now() - 700;
    this.speak(true);
  }
  speak(force = false) {
    const { id, app, prefs } = this;
    const line = lines[id];
    if (!line?.say) return;
    const heard = prefs.heard.includes(id);
    if (!force && !this.lesson && heard) return;
    if (!heard) prefs.heard.push(id);
    this.spoken = performance.now();
    app.hooks.speak?.(line.sayHand && this.bare ? id + '-hand' : id);
  }
  get bare() {
    const m = this.app.sim.meter;
    return m[78] > 0 || m[102] > 0;
  }
  // Advance the parts of the lesson that the car itself cannot describe.
  advance(now) {
    const { app, work } = this,
      { s } = app,
      m = app.sim.meter;
    const age = now - this.since;
    const quiet = !app.hooks.speaking?.();
    const { phase } = this;
    if (phase === 'welcome' && m[217] < 0.62 && quiet && age > 2600) this.phase = 'fit';
    else if (phase === 'fit' && this.measure()) this.phase = 'cart';
    else if (phase === 'cart' && this.flags.go) this.phase = 'grab';
    else if (phase === 'grab' && work.held === toolId.ratchet && age > 500) this.phase = 'stow';
    else if (phase === 'stow' && !work.held && age > 500) this.phase = 'repair';
    else if (phase === 'repair' && !s.active) this.phase = 'paid';
    else if (phase === 'paid' && quiet && age > 2800) this.phase = 'walk';
    else if (phase === 'walk' && this.arrived(age)) this.phase = 'tablet';
    else if (phase === 'tablet' && work.pad) this.phase = 'away';
    else if (phase === 'away' && !work.pad && age > 400) this.phase = 'done';
    else if (phase === 'done' && ((quiet && age > 3200) || s.active)) this.end();
    if (this.phase !== phase && phase !== 'welcome' && this.lesson) app.hooks.feedback?.('ok', 0);
  }
  /** Take the player's arm length from one full stretch and a squeeze. */
  measure() {
    const { app } = this,
      m = app.sim.meter;
    for (let h = 0; h < 2; h++) {
      const o = 64 + h * 24;
      const down = m[o + 4] > 0 && (m[o + 5] > 0.6 || m[o + 6] > 0.6);
      const fresh = down && !this.flags['squeeze' + h];
      this.flags['squeeze' + h] = down;
      if (!fresh) continue;
      const long = Math.hypot(m[114] - m[o + 15], m[115] - 0.2 - m[o + 16], m[116] - m[o + 17]);
      if (long < 0.36) {
        this.warn('Stretch your arm all the way out, then squeeze.');
        continue;
      }
      app.run('REACH', Math.round(Math.min(135, Math.max(78, (100 * stretch) / long))));
      app.station(3);
      return true;
    }
    return false;
  }
  /** Standing on the floor marker, however they got there. */
  arrived(age) {
    if (this.flags.walked) return true;
    const m = this.app.sim.meter;
    const left = Math.hypot(m[114] - m[214], m[116] - m[216]);
    return age > 700 && left < 0.62 && m[214] < -2;
  }
  locate() {
    const { phase } = this;
    if (phase === 'welcome') return at('welcome', 'car');
    if (phase === 'fit') return at('fit', 'arm', 'stretch');
    if (phase === 'walk') return at('walk', 'spot');
    if (phase === 'cart') return at('cart', 'go', 'press');
    if (phase === 'grab') return at('grab', 'tool', 'grab', toolId.ratchet);
    if (phase === 'stow') return at('stow', 'stow', 'place');
    if (phase === 'paid') return at('paid', 'screen');
    if (phase === 'tablet' || phase === 'away') return at(phase, 'tablet', 'press');
    if (phase === 'done') return at('done', 'clip', 'grab');
    return situation(this.app, this.work);
  }
  fill(text) {
    const { app } = this,
      { s } = app;
    const { step } = s.active ? task(app) : {};
    const need = s.active ? tools[task(app).tool] : null;
    const done = step === 'REMOVE' ? boltCount(s) : s.station - boltCount(s);
    const words = {
      part: low(label(s)),
      socket: s.part.socket,
      nm: s.part.nm,
      bolt: Math.min(s.station, done + 1),
      bolts: s.station,
      grams: s.weight,
      wires: [0, 1, 2].filter((i) => s.current.pins & (1 << i)).length,
      price: s.mode === 1 ? 'Nothing' : s.current.stock ? 'One in stock. Nothing' : money(s.price),
      tool: need && low(need.name),
      verb: step === 'TIGHTEN' ? 'Fit' : 'Release',
      way: step === 'TIGHTEN' ? 'clockwise' : 'counterclockwise',
      action: s.active ? serviceLabel(s, step) : '',
    };
    return text.replace(/\{(\w+)\}/g, (_, k) => words[k] ?? '');
  }
  mark(ctl) {
    const { now, app } = this;
    const on = this.lesson || (this.prefs.coach && this.app.page !== 'surface');
    ctl[5] = on ? aim[now.target] : 0;
    ctl[6] = on && (this.lesson || performance.now() - this.since > 2200) ? show[now.ghost] : 0;
    ctl[7] = Number(
      on &&
        (!this.work.pad || this.phase === 'away' || app.s.view === 5) &&
        now.id !== 'none' &&
        this.app.s.view !== 7,
    );
    if (this.phase === 'grab' || this.phase === 'stow') ctl[0] = toolId.ratchet;
    if (this.lesson) {
      if (intro.includes(this.phase)) ctl[13] = 0;
      ctl[2] = this.phase === 'done' ? 3 : 0;
      ctl[3] = now.target === 'go' ? 2 : this.phase === 'walk' ? 1 : 0;
    }
  }
  step(now) {
    const { app, work } = this,
      { s } = app,
      m = app.sim.meter;
    if (!work.on) return;
    if (this.lesson) this.advance(now);
    if (
      this.lesson &&
      this.phase === 'repair' &&
      app.page !== 'service' &&
      app.page !== 'lesson' &&
      !work.pad &&
      s.active
    )
      app.go('service');
    // Moving between two jobs takes a moment. Keep the last card until the
    // view settles instead of flashing the next one in the dark.
    if (m[218] && this.id) return;
    const next = this.locate();
    // A bolt finishes between two frames of the same swing. Its successor is
    // a new situation only once the count has changed.
    const key = next.id + (next.id.endsWith('.next') ? boltCount(s) : '');
    if (key !== this.key) {
      this.key = key;
      this.id = next.id;
      this.since = now;
      this.now = next;
      this.speak();
    } else this.now = next;
    if (this.lesson && now - this.since > 16000 && now - this.spoken > 21000 && !app.stroke) this.speak(true);
    this.draw(now);
  }
  draw(now) {
    const { app, work, cards } = this,
      { s } = app,
      m = app.sim.meter;
    const line = lines[this.id];
    if (line) {
      const place = lesson.indexOf(this.id);
      if (place > this.peak) this.peak = place;
      const w = app.stroke;
      const warned = now < this.noteUntil;
      const note = warned ? this.note : app.note;
      cards.coach({
        title: this.fill(line.title),
        text: this.fill((this.bare && line.hand) || line.text),
        note: note || '',
        tone: warned || app.tone === 'error' || app.tone === 'warn' ? 'warn' : 'good',
        chip: this.lesson ? 'LESSON  ' + (Math.max(this.peak, place) + 1) + ' / ' + lesson.length : 'NOW',
        share: w ? w.progress : this.lesson ? (this.peak + 1) / lesson.length : 0,
        live: !!w,
      });
    }
    if (m[194] < tools.length) cards.tag(tools[m[194]].name);
    if (s.active) cards.crate(label(s), s.mode === 1 || s.current.stock ? 'In stock' : money(s.price));
    const primary = work.primary();
    const phys = work.physical();
    const plan = s.active ? task(app) : null;
    cards.monitor({
      head: s.active ? jobName(s).toUpperCase() : 'BLOOD WORKS',
      cash: money(s.cash),
      name: s.active
        ? carName(s.car)
        : s.parked && app.page === 'invoice'
          ? 'Order closed'
          : 'Ready for work',
      lines: s.active
        ? [
            [
              'Now',
              s.active && phys
                ? serviceLabel(s, plan.step, plan.part, plan.bolt)
                : this.fill(line?.title || ''),
            ],
            ['Tool', phys && plan.tool ? tools[plan.tool].name : phys ? 'Empty hand' : 'None'],
            ['Faults left', String(s.faults), s.faults ? '#ffbd59' : '#74e8ae'],
          ]
        : [
            ['Last payment', s.nextPay ? money(s.nextPay) : 'None', '#74e8ae'],
            ['Repairs finished', String(s.jobs)],
            ['Rank', ranks[s.rank - 1] || ranks[0]],
          ],
      go: phys ? 'Show me how' : primary?.text || (s.active ? '' : 'Take a work order'),
    });
    if (!s.active && now > (this.ordersAt || 0)) {
      this.ordersAt = now + 900;
      for (let i = 0; i < 3; i++) {
        const q = app.sim.quote(0, i);
        const car = vehicles[q.vehicle];
        cards.order(i, {
          car: carName(car),
          kind: modes[0][0],
          note: parts[q.primary]?.clue || 'Customer reports a fault.',
          pay: q.reward,
          level: q.faults > 1 ? q.faults + ' faults' : '1 fault',
          locked: !!q.lock,
          lock: describeLock(q),
        });
      }
    }
  }
}
export { intro, outro, PORT };
