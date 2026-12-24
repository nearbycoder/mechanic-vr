// All sound is sampled foley. Positions use the same world-space metres
// as the Blood rig. Long sources loop inside a steady portion of the take.
const clips = [
  'ratchet',
  'pawl',
  'detent',
  'metal',
  'meter',
  'impact',
  'lift',
  'sander',
  'weld',
  'spray',
  'fluid',
  'garage',
  'motor',
];
// Steady, phase-matched sections of the individual field-style takes.
// Gains compensate for the very different levels of each recording.
const loops = {
  motor: [5.449271, 9.929333, 1.42],
  ev: [1.772625, 3.969771, 1.31],
  twin: [3.790688, 7.792792, 0.134],
  six: [3.339042, 7.57625, 0.256],
  asphalt: [0.486312, 6.698396],
  gravel: [3.735021, 6.769958],
  fluid: [0.27, 3.79],
  drain: [0.17, 4.88],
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
};
export class GarageAudio {
  constructor(app) {
    this.a = app;
    this.ac = null;
    this.volume = app.saves.prefs.volume;
    this.started = false;
    this.buf = {};
    this.cache = {};
    this.counter = 0;
    this.listeners = [];
    this.slipAt = -1;
    this.failed = false;
  }
  unlock() {
    if (this.failed || !this.volume) return;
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
        this.preload();
      }
      if (this.ac.state === 'suspended') this.ac.resume().catch(() => {});
      if (!this.started) {
        this.started = true;
        this.ambient();
      }
    } catch {
      this.failed = true;
    }
  }
  preload(names = clips) {
    for (const name of names) {
      if (!this.cache[name])
        this.cache[name] = fetch(new URL('../audio/' + name + '.mp3', import.meta.url))
          .then((r) => r.arrayBuffer())
          .then((data) => this.ac.decodeAudioData(data))
          .then((buf) => (this.buf[name] = buf))
          .catch(() => null);
    }
  }
  set(volume) {
    this.volume = volume;
    if (volume) this.unlock();
    if (this.ac) this.out.gain.setTargetAtTime(volume * 0.0088, this.ac.currentTime, 0.05);
  }
  async ambient() {
    const c = this.ac;
    if (!(await this.cache.garage) || !c) return;
    this.room = this.spawn('garage', 0.195, 0, null, true);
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
    level.gain.linearRampToValueAtTime(volume, t + (loop ? 0.24 : 0.009));
    if (!loop) {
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
      pan.connect(this.out);
    } else level.connect(this.out);
    source.onended = () => {
      source.disconnect();
      level.disconnect();
      pan?.disconnect();
    };
    source.start(t, start);
    if (!loop) source.stop(t + seconds + 0.01);
    return { source, level, pan, name };
  }
  stop(mix) {
    if (!mix || !this.ac) return;
    const t = this.ac.currentTime;
    mix.level.gain.cancelScheduledValues(t);
    mix.level.gain.setTargetAtTime(0, t, 0.04);
    mix.source.stop(t + 0.24);
  }
  async play(event, tool, ms = 560) {
    if (!this.ac || !this.volume || event === 'park' || event === 'drive' || event === 'dyno') return;
    if (event === 'pawl' || event === 'detent') {
      const release = event === 'pawl';
      const at = this.a.sim.meter;
      const pos = at[130] < 6 ? at.slice(141, 144) : at.slice(16, 19);
      const offset = starts[event][this.counter++ % starts[event].length];
      if (!(await this.cache[event])) return;
      this.spawn(event, release ? 0.34 : 0.71, offset, pos, false, release ? 0.165 : 0.33);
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
    if (!this.cache[name]) this.preload([name]);
    const request = performance.now();
    const choice = starts[name] || [0];
    const start = event === 'tone' ? 1.979 : choice[this.counter++ % choice.length];
    if (!(await this.cache[name]) || performance.now() - request > 450) return;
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
    this.spawn(
      name,
      finishing ? 0.213 : name === 'meter' ? 0.221 : 0.448,
      start,
      location,
      false,
      seconds,
      pitch,
    );
  }
  // ── The instructor's voice ─────────────────────────────────────────
  // Played close and dry, and never over itself.
  async speak(id) {
    this.hush();
    if (!this.volume) return;
    this.unlock();
    const c = this.ac;
    if (!c) return;
    const turn = (this.turn = (this.turn || 0) + 1);
    this.pending = performance.now() + 1500;
    const name = 'voice/' + id;
    this.preload([name]);
    await this.cache[name];
    this.pending = 0;
    const buf = this.buf[name];
    if (!buf || turn !== this.turn || c.state !== 'running') return;
    const source = c.createBufferSource(),
      level = c.createGain();
    source.buffer = buf;
    level.gain.value = 1.15;
    source.connect(level).connect(this.out);
    source.start();
    this.voice = { source, level, until: performance.now() + buf.duration * 1000 };
    this.duck(true);
    source.onended = () => {
      level.disconnect();
      if (this.voice?.source === source) this.voice = null;
      if (!this.voice) this.duck(false);
    };
  }
  hush() {
    this.turn = (this.turn || 0) + 1;
    const v = this.voice;
    this.voice = null;
    if (!v || !this.ac) return;
    v.level.gain.setTargetAtTime(0, this.ac.currentTime, 0.03);
    v.source.stop(this.ac.currentTime + 0.15);
  }
  speaking() {
    const now = performance.now();
    return !!(this.voice && now < this.voice.until) || now < (this.pending || 0);
  }
  duck(on) {
    if (this.room && !this.rev)
      this.room.level.gain.setTargetAtTime(on ? 0.075 : 0.195, this.ac.currentTime, 0.2);
  }
  motors(t, m) {
    const { a } = this;
    const active = (a.s.view === 6 || a.s.view === 7) && !m[13] && this.volume > 0;
    const road = active && a.s.view === 7;
    const name = active && driveSample(a.s.car);
    const ground = road && (m[31] ? 'gravel' : 'asphalt');
    if (this.room && this.rev !== active)
      this.room.level.gain.setTargetAtTime(active ? 0.048 : 0.195, t, 0.25);
    this.rev = active;
    if (this.engine && this.engine.name !== name) {
      this.stop(this.engine);
      this.engine = null;
    }
    if (this.track && this.track.name !== ground) {
      this.stop(this.track);
      this.track = null;
    }
    if (!active) return;
    if (!this.cache[name]) this.preload([name]);
    if (!this.engine && this.buf[name]) {
      const at = road ? [0, 0.68, a.s.car.mid ? 0.64 : -1.15] : [0, 0.66, 1.16];
      this.engine = this.spawn(name, 0.1 * loops[name][2], loops[name][0], at, true);
      if (name === 'motor' || name === 'six')
        this.spawn(name, name === 'six' ? 0.125 : 0.245, 0.16, at, false, 2.38);
    }
    if (this.engine) {
      const ratio = m[0] / Math.max(1000, m[9]);
      this.engine.source.playbackRate.setTargetAtTime(
        0.685 + (name === 'twin' ? 1.27 : 1.94) * ratio,
        t,
        0.04,
      );
      const load = 0.285 + 0.331 * m[15] + 0.138 * ratio;
      this.engine.level.gain.setTargetAtTime(loops[name][2] * load, t, 0.09);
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
    this.line.level.gain.setTargetAtTime((drain ? 0.85 : 0.47) * flow, t, 0.081);
  }
  frame(cam) {
    const { ac: c, a } = this;
    if (!c) return;
    const m = a.sim.meter,
      listen = c.listener;
    const t = c.currentTime;
    this.motors(t, m);
    this.transfer(t, m);
    if (!this.volume) return;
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
    if (!this.ac) return;
    if (hide) this.ac.suspend().catch(() => {});
    else if (this.volume) this.ac.resume().catch(() => {});
  }
}
function clampTime(name, ms) {
  if (name === 'metal') return 0.53;
  if (name === 'lift') return 1.62;
  if (name === 'meter') return 0.42;
  return Math.max(0.29, Math.min(1.85, ms / 1000));
}
