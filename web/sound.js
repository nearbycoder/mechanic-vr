// All sound is sampled foley. Positions use the same world-space metres
// as the Blood rig. Long sources loop inside a steady portion of the take.
const clips = [
  'ratchet',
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
  'ev',
];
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
  ratchet: [0.21, 2.21, 4.06],
  metal: [1.17, 3.56, 5.07],
  meter: [0.023, 1.969, 3.253],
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
    this.hit = 0;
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
  preload() {
    for (const name of clips) {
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
    if (loop && name === 'motor') {
      source.loopStart = 5.2;
      source.loopEnd = 9.89;
    }
    if (loop && name === 'ev') {
      source.loopStart = 1.6;
      source.loopEnd = 4.24;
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
    return { source, level, pan };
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
    const finishing = event === 'ok' || event === 'tool';
    const name = event === 'error' ? 'meter' : finishing ? 'metal' : work[tool] || 'metal';
    const request = performance.now();
    const choice = starts[name] || [0];
    const start = choice[this.counter++ % choice.length];
    if (!(await this.cache[name]) || performance.now() - request > 450) return;
    const section = this.a.sweep?.last ?? -1;
    const at = this.a.s.view === 13 && section >= 0 ? 16 + section * 3 : 16;
    const location = Array.from(this.a.sim.meter.subarray(at, at + 3));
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
  frame(cam) {
    const { ac: c, a } = this;
    if (!c || !this.volume) return;
    const m = a.sim.meter,
      listen = c.listener;
    const t = c.currentTime;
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
    const active = [6, 7].includes(a.s.view) && !m[13];
    if (this.room && this.rev !== active)
      this.room.level.gain.setTargetAtTime(active ? 0.048 : 0.195, t, 0.25);
    this.rev = active;
    if (active && !this.engine) {
      const ev = a.s.car.electric;
      this.engine = this.spawn(ev ? 'ev' : 'motor', 0.312, ev ? 1.65 : 5.27, [0, 0.66, 1.16], true);
      if (!ev && this.engine) this.spawn('motor', 0.356, 0.16, [0, 0.67, 1.12], false, 2.7);
    }
    if (this.engine) {
      if (active) {
        this.engine.source.playbackRate.setTargetAtTime(
          0.685 + (1.94 * m[0]) / Math.max(1000, m[9]),
          t,
          0.04,
        );
        this.engine.level.gain.setTargetAtTime(0.212 + 0.217 * m[15], t, 0.12);
      } else {
        this.stop(this.engine);
        this.engine = null;
      }
    }
    if (m[51] > this.hit) {
      this.hit = m[51];
      this.play('PULL', 0);
      this.a.hooks.pulse?.(0.3, 60);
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
