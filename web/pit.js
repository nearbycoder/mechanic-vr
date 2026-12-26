// The pit engineer calls out observations. Mack still leads the hands-on
// lesson. Captions follow the job even when Web Audio is muted or unavailable.
export const pitLines = {
  raven: "Bay one. The Raven clicks, but it won't crank.",
  ticket: "New ticket. Check the customer's notes.",
  voltage: 'See those lights fade? Check the battery voltage.',
  banks: 'Twelve cylinders. Check both banks.',
  rollers: 'Rollers are clear. Bring the revs up.',
  invoice: "I'll sign the invoice. Nice work.",
};

export const rollersTurning = (meter) => meter[15] > 0.015;

export class PitEngineer {
  constructor(app, audio) {
    this.app = app;
    this.audio = audio;
    this.last = new Map();
    this.said = new Set();
  }
  order(announce) {
    this.clear();
    this.said.clear();
    this.startedAt = null;
    const { s } = this.app;
    this.intake =
      announce &&
      s.active &&
      !s.tests &&
      !s.scanned &&
      !s.missing &&
      (s.car.cyl === 12
        ? 'banks'
        : s.mode === 0 && s.fresh && !s.vehicle
          ? 'raven'
          : [0, 3, 4, 6].includes(s.mode) && 'ticket');
  }
  caption(text) {
    this.app.caption = text;
    this.app.hooks.caption?.(text);
  }
  clear() {
    this.intake = '';
    if (!this.id) return;
    this.id = '';
    this.caption('');
    this.audio.hush();
  }
  say(id, now) {
    if (!id || this.said.has(id)) return;
    this.said.add(id);
    if (now - (this.last.get(id) ?? -Infinity) < 12000 || this.audio.speaking()) return;
    this.last.set(id, now);
    this.id = id;
    this.until = now + Math.max(2900, pitLines[id].length * 85);
    this.caption(pitLines[id]);
    this.audio.speak(id, true);
  }
  update(now, m, lesson) {
    const { s, bill, page, keyUntil } = this.app;
    if (lesson) return this.clear();
    if (this.id && now >= this.until && !this.audio.speaking()) this.clear();
    if (!s.active) {
      if (this.id && (this.id !== 'invoice' || page !== 'invoice')) this.clear();
      if (page === 'invoice' && bill && !bill.free && now - bill.at >= 260 && now - bill.at < 1700)
        this.say('invoice', now);
      return;
    }
    if (s.view === 6) {
      // A player can already be pulling the lever on the first frame.
      // Lifting off between pulls is not another invitation to rev.
      if (m[13] || rollersTurning(m)) {
        this.said.add('rollers');
        return this.clear();
      }
      if (this.id && this.id !== 'rollers') this.clear();
      if (!s.car.electric) this.say('rollers', now);
      return;
    }
    if (this.id === 'rollers' || this.id === 'invoice') this.clear();
    if (s.view === 14 && s.car.cyl === 12 && !m[130]) {
      this.say('banks', now);
      return;
    }
    if (s.view > 4 || keyUntil || m[256] || s.tests || !s.faults) return this.clear();
    // Heard result 3 is the actual weak relay and sagging lamps. Do not
    // identify a suspect on a mystery order, or after a recorded test.
    if (m[261] === 3 && s.fresh && !s.vehicle && s.mode === 0) this.say('voltage', now);
    else if (this.intake) {
      // A first tap may be the ignition or the VR button. Let that
      // gesture settle before opening the intake line.
      this.startedAt ??= now;
      if (now - this.startedAt < 170) return;
      this.say(this.intake, now);
      this.intake = '';
    }
  }
}
