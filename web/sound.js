// Positions use the Blood rig's world-space metres. The small hand tools
// are ready on first contact. Larger machines load as they come into use.
import { PitEngineer, rollersTurning } from './pit.js';
import { toolId } from './jobs.js';

const clips = ['metal', 'meter', 'garage', 'clicks', 'keyturn', 'pit/socket', 'pit/teeth', 'pit/torque'];
const score = 'pit/bay-one';
// Steady, phase-matched sections of the individual field-style takes.
// Gains compensate for the very different levels of each recording.
const loops = {
  'pit/dyno': [0.09, 1.89],
  motor: [5.449271, 9.929333, 1.42],
  ev: [1.772625, 3.969771, 1.31],
  twin: [3.790688, 7.792792, 0.134],
  six: [3.339042, 7.57625, 0.256],
  asphalt: [0.486312, 6.698396],
  gravel: [3.735021, 6.769958],
  fluid: [0.27, 3.79],
  drain: [0.17, 4.88],
  starter: [1.2, 5.2],
  clicks: [0.25, 4.55],
  squeal: [1.25, 4.7],
  airline: [2.0, 3.4],
  spray: [1.0, 1.45],
  sander: [0.12, 4.6],
  weld: [0.3, 3.9],
};
const driveSample = (car) =>
  car.electric
    ? 'ev'
    : car.bike
      ? 'twin'
      : car.turbo || car.cyl >= 10 || car.body === 'sport'
        ? 'six'
        : 'motor';
const work = {
  1: 'ratchet',
  2: 'impact',
  3: 'ratchet',
  4: 'ratchet',
  5: 'metal',
  6: 'lift',
  7: 'lift',
  8: 'meter',
  9: 'meter',
  10: 'weld',
  11: 'spray',
  12: 'impact',
  13: 'motor',
  14: 'fluid',
  15: 'motor',
  16: 'sander',
  17: 'sander',
  18: 'fluid',
  19: 'fluid',
  20: 'meter',
};
const starts = {
  pawl: [0.39, 2.181, 3.956],
  detent: [0.152, 1.844, 3.961],
  shift: [0.247, 2.267, 4.039],
  crank: [0.747, 2.775, 4.365, 5.647],
  airline: [0.179],
  ratchet: [0.21, 2.21, 4.06],
  metal: [1.17, 3.56, 5.07],
  meter: [0.023, 1.969, 3.253],
  probe: [0.119, 2.282],
  impact: [0.169, 2.63, 4.852],
  spray: [0.12, 4.34],
  lift: [0.36],
  sander: [0.12, 2.34],
  knock: [1.99, 2.78, 3.93],
  creak: [0.25, 1.2, 2.1],
  crack: [0.48, 3.17, 4.77],
  seat: [0.27, 3.16],
  hood: [1.02, 4.02],
  cash: [4.27],
  keyturn: [1.02, 3.05],
};
// One-shots with a volume and length of their own.
const hits = {
  key: ['keyturn', 0.5, 0.5],
  strain: ['creak', 0.5, 0.95],
  break: ['crack', 0.95, 0.7],
  seat: ['seat', 0.9, 0.8],
  hood: ['hood', 0.8, 1.1],
  cash: ['cash', 0.75, 3.2],
};
export class GarageAudio {
  constructor(app) {
    this.a = app;
    this.pit = new PitEngineer(app, this);
    this.ac = null;
    this.volume = app.saves.prefs.volume;
    this.started = false;
    this.paused = false;
    this.buf = {};
    this.cache = {};
    this.counter = 0;
    this.effects = new Set();
    this.waiting = new Map();
    this.turn = 0;
    this.slipAt = -1;
    this.failed = false;
    this.songDue = true;
  }
  get prefs() {
    return this.a.saves.prefs;
  }
  get audible() {
    return !!(this.ac && !this.paused && this.volume && this.prefs.sfx);
  }
  unlock() {
    this.started = true;
    if (this.failed || !this.volume || this.paused) return;
    try {
      if (!this.ac) {
        const Audio = globalThis.AudioContext || globalThis.webkitAudioContext;
        if (!Audio) {
          this.failed = true;
          return;
        }
        const c = (this.ac = new Audio({ latencyHint: 'interactive' }));
        this.out = c.createGain();
        this.out.gain.value = this.volume * 0.0088;
        this.out.connect(c.destination);
        this.buses = {};
        for (const id of ['music', 'voice', 'sfx']) {
          const node = (this.buses[id] = c.createGain());
          node.gain.value = this.prefs[id] / 100;
          node.connect(this.out);
        }
        if (this.prefs.sfx) this.preload(clips);
        if (this.prefs.voice && this.pit.intake) this.preload(['pit/' + this.pit.intake]);
      }
      if (this.ac.state === 'suspended' || this.ac.state === 'interrupted')
        this.resuming = this.ac.resume().catch(() => {});
    } catch {
      this.failed = true;
    }
  }
  preload(names) {
    for (const name of names) {
      if (!this.cache[name])
        this.cache[name] = fetch(new URL('../audio/' + name + '.mp3', import.meta.url))
          .then((r) => {
            if (!r.ok) throw Error('Missing audio');
            return r.arrayBuffer();
          })
          .then((data) => this.ac.decodeAudioData(data))
          .then((buf) => (this.buf[name] = buf))
          .catch(() => null);
    }
  }
  set(volume) {
    this.volume = volume;
    if (this.started && volume) this.unlock();
    if (!this.ac) return;
    const t = this.ac.currentTime;
    this.out.gain.setTargetAtTime(volume * 0.0088, t, 0.012);
    for (const [id, channel] of Object.entries(this.buses))
      channel.gain.setTargetAtTime(this.prefs[id] / 100, t, 0.012);
    if (!volume || !this.prefs.voice) this.hush();
    if (!this.audible) this.clearEffects();
    else this.preload(clips);
  }
  order(announce) {
    this.hush();
    this.clearEffects();
    this.pit.order(announce);
    this.seed = this.a.s.seed;
    this.mode = this.a.s.mode;
    this.vehicle = this.a.s.vehicle;
    if (announce && this.ac && this.ac.currentTime >= this.reprise) this.songDue = true;
  }
  clearEffects(immediate = false) {
    this.waiting.clear();
    for (const mix of this.effects) this.stop(mix, immediate);
    this.effects.clear();
    this.room = this.gun = this.line = null;
    this.engine = this.track = this.drum = this.rollStart = null;
    this.starting = this.running = this.ailing = this.bayStart = null;
    this.bayPhase = 0;
  }
  // Bay One is a complete 16-bar take with its own ending. Leave some
  // quiet between customers instead of restarting the song on every retry.
  music(t, m) {
    const { s, stroke } = this.a;
    const quiet =
      s.view === 6 ||
      s.view === 7 ||
      s.view >= 13 ||
      m[256] ||
      stroke?.step === 'TEST' ||
      stroke?.step === 'SCAN';
    const volume = quiet ? 0 : this.speaking() ? 0.085 : 0.36;
    if (this.songDue && !this.song && this.prefs.music && !quiet) {
      if (!this.cache[score]) this.preload([score]);
      if (!this.buf[score]) return;
      const source = this.ac.createBufferSource(),
        level = this.ac.createGain();
      source.buffer = this.buf[score];
      source.connect(level).connect(this.buses.music);
      level.gain.value = 0;
      this.song = { source, level };
      this.songDue = false;
      this.reprise = t + 100;
      source.onended = () => {
        source.disconnect();
        level.disconnect();
        this.song = null;
        delete this.cache[score];
        delete this.buf[score];
      };
      source.start();
    }
    if (this.song && this.song.gain !== volume) {
      this.song.gain = volume;
      this.song.level.gain.setTargetAtTime(volume, t, quiet ? 0.04 : volume < 0.1 ? 0.07 : 0.32);
    }
  }
  spawn(name, volume, start = 0, location = null, loop = false, seconds = 1, pitch = 1) {
    const c = this.ac,
      buf = this.buf[name];
    if (!c || !buf) return null;
    const source = c.createBufferSource(),
      level = c.createGain();
    source.buffer = buf;
    source.loop = loop;
    source.playbackRate.value = pitch;
    if (loop && loops[name]) {
      source.loopStart = loops[name][0];
      source.loopEnd = loops[name][1];
    }
    const t = c.currentTime;
    level.gain.setValueAtTime(0.0001, t);
    if (loop) level.gain.setTargetAtTime(volume, t, 0.052);
    else {
      level.gain.linearRampToValueAtTime(volume, t + 0.009);
      level.gain.setValueAtTime(volume, t + seconds * 0.72);
      level.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
    }
    source.connect(level);
    let pan = null;
    if (location) {
      pan = c.createPanner();
      pan.panningModel = 'HRTF';
      pan.distanceModel = 'inverse';
      pan.refDistance = 1.42;
      pan.rolloffFactor = 0.436;
      pan.maxDistance = 14;
      if (pan.positionX) {
        pan.positionX.value = location[0];
        pan.positionY.value = location[1];
        pan.positionZ.value = location[2];
      } else pan.setPosition(...location);
      level.connect(pan);
      pan.connect(this.buses.sfx);
    } else level.connect(this.buses.sfx);
    const mix = { source, level, pan, name };
    this.effects.add(mix);
    source.onended = () => {
      this.effects.delete(mix);
      source.disconnect();
      level.disconnect();
      pan?.disconnect();
    };
    source.start(t, start);
    if (!loop) source.stop(t + seconds + 0.01);
    return mix;
  }
  stop(mix, immediate = false) {
    if (!mix || !this.ac || !this.effects.delete(mix)) return;
    if (immediate) {
      mix.source.disconnect();
      mix.source.stop();
      return;
    }
    const t = this.ac.currentTime;
    mix.level.gain.cancelScheduledValues(t);
    mix.level.gain.setTargetAtTime(0, t, 0.018);
    mix.source.stop(t + 0.1);
  }
  async shot(name, volume, offset, at, seconds, pitch = 1, stroke = null) {
    if (this.buf[name] && this.ac.state === 'running')
      return this.spawn(name, volume, offset, at, false, seconds, pitch);
    // Only the most recent contact may survive a slow decode. Changing jobs,
    // muting or pausing clears the pending contacts as well as live sources.
    const request = { at: performance.now(), view: this.a.s.view };
    this.waiting.set(name, request);
    this.preload([name]);
    let clip = name;
    if (!(await this.cache[name])) {
      // Keep the previous hardware sounds as a fallback for damaged media.
      clip = { 'pit/torque': 'detent', 'pit/teeth': 'pawl', 'pit/socket': 'metal' }[name];
      if (clip) {
        offset = starts[clip][0];
        this.preload([clip]);
        await this.cache[clip];
      }
    }
    if (this.ac.state !== 'running') await this.resuming;
    if (this.waiting.get(name) !== request) return;
    this.waiting.delete(name);
    if (
      !clip ||
      !this.audible ||
      this.ac.state !== 'running' ||
      (stroke && this.a.stroke !== stroke) ||
      this.a.s.view !== request.view ||
      performance.now() - request.at > 230
    )
      return;
    return this.spawn(clip, volume, offset, at, false, seconds, pitch);
  }
  play(event, tool, ms = 560) {
    if (!this.audible || event === 'park' || event === 'drive' || event === 'dyno') return;
    if (event === 'socket' || event === 'pawl' || event === 'detent') {
      const m = this.a.sim.meter;
      const w = this.a.stroke;
      const index = w?.bolt < 6 ? 24 + 3 * w.bolt : m[130] < 6 ? 141 : 16;
      const at = m.slice(index, index + 3);
      if (event === 'socket') {
        this.shot('pit/socket', 0.67, tool === toolId.torque ? 0.3 : 0, at, 0.265, 1, w);
        if (tool === toolId.impact)
          this.shot('impact', 0.44, starts.impact[this.counter++ % 3], at, clampTime('impact', ms), 1, w);
      } else if (event === 'pawl') {
        this.shot('pit/teeth', 0.46, (this.counter++ % 4) * 0.18, at, 0.137, 1, w);
      } else {
        this.shot('pit/torque', 0.79, 0, at, 0.595);
      }
      return;
    }
    if (hits[event]) {
      const [clip, volume, seconds] = hits[event];
      const m = this.a.sim.meter;
      const pos = event === 'cash' ? null : event === 'key' ? this.keyAt() : Array.from(m.subarray(16, 19));
      const takes = starts[clip];
      this.shot(clip, volume, takes[this.counter++ % takes.length], pos, seconds);
      return;
    }
    const finishing = event === 'ok' || event === 'tool';
    const rig = this.a.s.view === 14;
    const name =
      event === 'probe'
        ? 'probe'
        : event === 'tone'
          ? 'meter'
          : event === 'plunger'
            ? 'plunger'
            : event === 'shift'
              ? 'shift'
              : rig && event === 'TEST' && tool === 20
                ? 'airline'
                : event === 'error'
                  ? 'meter'
                  : finishing
                    ? 'metal'
                    : work[tool] || 'metal';
    const choice = starts[name] || [0];
    const start = event === 'tone' ? 1.979 : choice[this.counter++ % choice.length];
    const section = this.a.sweep?.last ?? -1;
    const at = this.a.s.view === 13 && section >= 0 ? 16 + section * 3 : 16;
    const location =
      this.a.s.view === 16
        ? event === 'probe'
          ? [0.229, 1.409, 0.146]
          : [-0.452, 1.441, 0.16]
        : this.a.s.view === 15
          ? [0.15, 1.284, 0.16]
          : rig
            ? [-0.14, 1.32, 0.04]
            : Array.from(this.a.sim.meter.subarray(at, at + 3));
    const pitch = event === 'error' ? 0.659 : finishing ? 1.16 : 1 + ((this.counter % 3) - 1) * 0.052;
    const seconds = finishing ? 0.29 : clampTime(name, ms);
    this.shot(
      name,
      finishing ? 0.213 : name === 'meter' ? 0.97 : 0.448,
      start,
      location,
      seconds,
      pitch,
      this.a.stroke,
    );
  }
  // Mack and the pit engineer share one channel and a cancellation token.
  async speak(id, pit = false) {
    if (!pit) this.pit.clear();
    this.hush();
    const c = this.ac;
    if (!c || this.paused || !this.volume || !this.prefs.voice) return;
    const turn = this.turn;
    this.pending = performance.now() + (pit ? 850 : 1500);
    const name = (pit ? 'pit/' : 'voice/') + id;
    this.preload([name]);
    const buf = await this.cache[name];
    // On XR re-entry a cached welcome can beat the async context resume.
    if (c.state !== 'running') await this.resuming;
    if (turn !== this.turn) return;
    const late = performance.now() > this.pending;
    this.pending = 0;
    if (!buf || late || c.state !== 'running') return;
    const source = c.createBufferSource(),
      level = c.createGain();
    source.buffer = buf;
    level.gain.value = pit ? 1.08 : 1;
    source.connect(level).connect(this.buses.voice);
    this.voice = { source, level, name, until: c.currentTime + buf.duration };
    source.onended = () => {
      source.disconnect();
      level.disconnect();
      if (this.voice?.source === source) this.voice = null;
    };
    source.start();
  }
  hush(immediate = false) {
    this.turn++;
    this.pending = 0;
    const v = this.voice;
    this.voice = null;
    if (!v) return;
    const t = this.ac.currentTime;
    if (immediate) v.source.disconnect();
    else v.level.gain.setTargetAtTime(0, t, 0.008);
    v.source.stop(t + (immediate ? 0 : 0.05));
  }
  speaking() {
    return !!(this.voice && this.ac.currentTime < this.voice.until) || performance.now() < this.pending;
  }
  motors(t, m) {
    const { a } = this;
    const active = (a.s.view === 6 || a.s.view === 7) && !m[13] && this.volume > 0;
    const road = active && a.s.view === 7;
    const name = active && driveSample(a.s.car);
    const ground = road && (m[31] ? 'gravel' : 'asphalt');
    const rolling = active && !road && rollersTurning(m);
    if (rolling && !this.drum && this.buf['pit/dyno'])
      this.drum = this.spawn('pit/dyno', 0.02, loops['pit/dyno'][0], [0, 0.18, 0.54], true);
    if (this.drum) {
      if (rolling) {
        const ratio = Math.min(1.2, m[0] / Math.max(1000, m[9]));
        this.drum.source.playbackRate.setTargetAtTime(0.67 + 1.18 * ratio, t, 0.07);
        this.drum.level.gain.setTargetAtTime(0.05 + 0.17 * m[15], t, 0.06);
      } else {
        this.stop(this.drum);
        this.drum = null;
      }
    }
    if (this.engine && this.engine.name !== name) {
      this.stop(this.rollStart);
      this.stop(this.engine);
      this.engine = null;
    }
    if (this.track && this.track.name !== ground) {
      this.stop(this.track);
      this.track = null;
    }
    if (!active) return;
    if (!road && !this.cache['pit/dyno']) this.preload(['pit/dyno']);
    if (!this.cache[name]) this.preload([name]);
    if (!this.engine && this.buf[name]) {
      const at = road ? [0, 0.68, a.s.car.mid ? 0.64 : -1.15] : [0, 0.66, 1.16];
      this.engine = this.spawn(name, 0.1 * loops[name][2], loops[name][0], at, true);
      if (name === 'motor' || name === 'six')
        this.rollStart = this.spawn(name, name === 'six' ? 0.125 : 0.245, 0.16, at, false, 2.38);
    }
    if (this.engine) {
      const ratio = m[0] / Math.max(1000, m[9]);
      this.engine.source.playbackRate.setTargetAtTime(
        0.685 + (name === 'twin' ? 1.27 : 1.94) * ratio,
        t,
        0.04,
      );
      const load = 0.285 + 0.331 * m[15] + 0.138 * ratio;
      // Under load the powertrain should carry the pitch above the rollers.
      const gain = loops[name][2] * load * (road ? 1 : 1 + 4.5 * m[15]);
      this.engine.level.gain.setTargetAtTime(gain, t, 0.09);
    }
    if (!road) return;
    if (!this.cache[ground]) this.preload([ground, 'scrub']);
    if (!this.track && this.buf[ground]) this.track = this.spawn(ground, 0, loops[ground][0], null, true);
    if (this.track) {
      const pace = Math.min(1, m[3] / 122);
      this.track.source.playbackRate.setTargetAtTime(0.72 + 0.65 * pace, t, 0.18);
      this.track.level.gain.setTargetAtTime((ground === 'gravel' ? 0.111 : 0.079) * pace, t, 0.08);
    }
    if (m[26] > 0.17 && t >= this.slipAt && this.buf.scrub) {
      const start = [0.116, 1.705, 2.976][this.counter++ % 3];
      this.spawn(
        'scrub',
        0.076 + 0.112 * m[26],
        start,
        [Math.sign(m[22]) * 0.74, 0.31, 0.84],
        false,
        0.47,
        0.92 + 0.16 * m[26],
      );
      this.slipAt = t + 0.59;
    }
  }
  keyAt() {
    const m = this.a.sim.meter;
    return this.a.xr && m[161] ? Array.from(m.subarray(246, 249)) : [0.6, 1, 0.6];
  }
  /** The engine in the bay: starter, catch, idle and whatever ails it. */
  bay(t, m) {
    const { a } = this;
    const { car } = a.s;
    const live = this.volume > 0 && a.s.active && a.s.view <= 4;
    const phase = live ? m[256] | 0 : 0,
      ail = m[257] | 0;
    const at = [0, 0.72, car.mid ? -0.9 : 1.1];
    const swap = (slot, name, gain, place) => {
      if (this[slot] && this[slot].name !== name) {
        this.stop(this[slot]);
        this[slot] = null;
      }
      if (!name) return null;
      if (!this.cache[name]) this.preload([name]);
      if (!this[slot] && this.buf[name]) this[slot] = this.spawn(name, gain, loops[name][0], place, true);
      return this[slot];
    };
    const crank = swap('starting', { 2: 'clicks', 3: 'starter' }[phase], phase === 2 ? 0.55 : 0.6, at);
    // A tired starter drags. A healthy one spins the engine over quickly.
    if (crank && phase === 3) crank.source.playbackRate.setTargetAtTime(0.42 + m[258] / 420, t, 0.05);
    const name = phase === 4 ? driveSample(car) : null;
    const caught = phase === 4 && this.bayPhase !== 4;
    this.bayPhase = phase;
    const idle = swap('running', name, 0.05, at);
    if (!name && this.bayStart) {
      this.stop(this.bayStart);
      this.bayStart = null;
    }
    if (caught && !car.electric && this.buf[name])
      this.bayStart = this.spawn(
        name,
        ail ? 0.3 : 0.85,
        name === 'motor' ? 0.24 : 0.16,
        at,
        false,
        ail ? 1.3 : 2.5,
      );
    if (idle) {
      const ratio = m[258] / Math.max(1000, m[264]);
      const rough = ail === 5 || ail === 4 ? 1 - 0.75 * m[263] : 1;
      idle.source.playbackRate.setTargetAtTime(0.66 + (name === 'twin' ? 1.27 : 1.94) * ratio, t, 0.05);
      const load = (0.24 + 0.55 * ratio) * rough * (ail === 12 ? 1.8 : 1);
      idle.level.gain.setTargetAtTime(loops[name][2] * load, t, 0.03);
    }
    const extra = swap('ailing', phase === 4 ? { 9: 'squeal', 13: 'airline' }[ail] : null, 0.05, at);
    if (extra) {
      const loud = ail === 9 ? 0.3 * Math.max(0.35, 1 - m[260] / 4) : 0.5;
      extra.level.gain.setTargetAtTime(loud, t, 0.1);
    }
    // Knocks and taps keep time with the crankshaft.
    const beat =
      phase === 4 && { 7: ['knock', 0.7, 0.2], 8: ['pawl', 0.3, 0.09], 11: ['pawl', 0.4, 0.09] }[ail];
    const rattle = phase === 4 && ail === 10 && m[260] < 1.6 && ['pawl', 0.42, 0.08];
    const hit = beat || rattle;
    if (hit && t >= (this.beatAt || 0)) {
      if (!this.cache[hit[0]]) this.preload([hit[0]]);
      const turns = Math.max(500, m[258]) / 60;
      this.beatAt = t + (ail === 7 ? 2.4 / turns : ail === 10 ? 0.06 : 1.5 / turns);
      const from = starts[hit[0]];
      this.spawn(hit[0], hit[1], from[this.counter++ % from.length], at, false, hit[2], ail === 11 ? 1.5 : 1);
    }
  }
  /** A gun, sander or torch sounds for as long as its trigger is held. */
  finish(t) {
    const { a } = this;
    const live = this.volume > 0 && a.hands && a.s.view === 13 && a.sweep;
    const name = live ? { 10: 'weld', 11: 'spray', 16: 'sander', 17: 'sander' }[a.s.tool] : null;
    if (this.gun && this.gun.name !== name) {
      this.stop(this.gun);
      this.gun = null;
    }
    if (!name) return;
    if (!this.cache[name]) this.preload([name]);
    if (!this.gun && this.buf[name])
      this.gun = this.spawn(name, { spray: 0.9, sander: 2.6, weld: 0.7 }[name], loops[name][0], null, true);
    if (t > (this.buzzAt || 0)) {
      this.buzzAt = t + 0.06;
      a.hooks.pulse?.(name === 'spray' ? 0.09 : 0.24, 34);
    }
  }
  transfer(t, m) {
    const active = this.volume > 0 && this.a.s.view === 15;
    if (active && !this.cache.drain) this.preload(['drain', 'plunger', 'fluid']);
    const name = active && (m[141] > 0.002 ? 'drain' : m[142] > 0.002 ? 'fluid' : null);
    if (this.line && this.line.name !== name) {
      this.stop(this.line);
      this.line = null;
    }
    if (!name || !this.buf[name]) return;
    const drain = name === 'drain';
    if (!this.line)
      this.line = this.spawn(
        name,
        0.26,
        loops[name][0],
        drain ? [-0.214, 1.123, 0.11] : [-0.049, 1.591, 0.081],
        true,
      );
    const flow = Math.sqrt(drain ? m[141] : m[142]);
    this.line.source.playbackRate.setTargetAtTime(0.77 + 0.44 * flow, t, 0.055);
    // The glass-jug recording is much quieter than the open drain.
    this.line.level.gain.setTargetAtTime((drain ? 0.85 : 22) * flow, t, 0.046);
  }
  frame(cam, lesson = false) {
    const { ac: c, a } = this;
    if (this.paused || !this.started) return;
    const m = a.sim.meter;
    const { s } = a;
    if (s.active && (this.seed !== s.seed || this.mode !== s.mode || this.vehicle !== s.vehicle))
      this.order(false);
    this.pit.update(performance.now(), m, lesson);
    if (!c || !this.volume || c.state !== 'running') return;
    const listen = c.listener,
      t = c.currentTime;
    this.music(t, m);
    if (!this.audible) return;
    if (!this.room && this.buf.garage) this.room = this.spawn('garage', 0.42, 0, null, true);
    const roomLevel = s.view === 6 || s.view === 7 ? 0.05 : this.speaking() ? 0.12 : 0.42;
    if (this.room && this.room.target !== roomLevel) {
      this.room.target = roomLevel;
      this.room.level.gain.setTargetAtTime(roomLevel, t, 0.12);
    }
    if (s.tool === toolId.impact && !this.cache.impact) this.preload(['impact']);
    if (s.nextStep === 'DYNO' && !this.cache['pit/dyno']) this.preload(['pit/dyno', driveSample(s.car)]);
    if (s.nextStep === 'FINISH' && !this.cache.cash) this.preload(['cash']);
    this.motors(t, m);
    this.transfer(t, m);
    this.bay(t, m);
    this.finish(t);
    if (a.s.view === 16 && !this.cache.probe) this.preload(['probe', 'meter']);
    if (a.s.view === 14) {
      if (!this.cache.airline) this.preload(['airline', 'shift', 'crank']);
      const stroke = Math.floor(m[134] / 90);
      if (
        stroke !== this.crankStep &&
        this.crankStep !== undefined &&
        this.buf.crank &&
        t >= (this.nextClick || 0)
      ) {
        this.nextClick = t + 0.13;
        this.spawn('crank', 0.28, starts.crank[stroke % 4], [-0.14, 1.31, 0.04], false, 0.226);
      }
      this.crankStep = stroke;
    } else this.crankStep = undefined;
    const eye = a.xr ? m.subarray(114, 117) : cam.eye;
    const look = a.xr ? m.subarray(117, 120) : cam.axes.subarray(6, 9);
    const sign = a.xr ? 1 : -1;
    if (listen.positionX) {
      listen.positionX.value = eye[0];
      listen.positionY.value = eye[1];
      listen.positionZ.value = eye[2];
      listen.forwardX.value = sign * look[0];
      listen.forwardY.value = sign * look[1];
      listen.forwardZ.value = sign * look[2];
      if (!a.xr) {
        listen.upX.value = cam.axes[3];
        listen.upY.value = cam.axes[4];
        listen.upZ.value = cam.axes[5];
      }
    }
  }
  pause(hide) {
    if (this.paused === hide) return;
    this.paused = hide;
    if (hide) {
      this.hush(true);
      this.pit.clear();
      this.clearEffects(true);
      this.ac?.suspend().catch(() => {});
    } else if (this.started && this.volume) this.unlock();
  }
}
function clampTime(name, ms) {
  if (name === 'metal') return 0.53;
  if (name === 'lift') return 1.62;
  if (name === 'meter') return 0.42;
  return Math.max(0.29, Math.min(1.85, ms / 1000));
}
