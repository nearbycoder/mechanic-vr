// Career and free-play save separately. Never overwrite a slot on a failed
// import or an unknown version. Switching back restores an in-progress repair.
import { key, currentDay } from './simulation.js';
const sandbox = key + '.sandbox';
const tag = key + '.last';
const options = key + '.preferences';
export class Saves {
  constructor(sim, changed = () => {}) {
    this.sim = sim;
    this.changed = changed;
    this.memory = new Map();
    this.available = true;
    this.blocked = new Set();
    this.fresh = sim.save();
    this.slot = this.get(tag) === 'sandbox' ? sandbox : key;
    this.prefs = { volume: 68, quality: 0, switch: false, left: false };
    try {
      const prefs = JSON.parse(this.get(options));
      if (prefs) {
        if ([0, 1, 2, 3].includes(prefs.quality)) this.prefs.quality = prefs.quality;
        if (Number.isFinite(prefs.volume)) this.prefs.volume = Math.min(100, Math.max(0, prefs.volume));
        this.prefs.switch = !!prefs.switch;
      }
    } catch {}
  }
  get(k) {
    if (this.memory.has(k)) return this.memory.get(k);
    try {
      return localStorage.getItem(k);
    } catch {
      this.available = false;
      return null;
    }
  }
  put(k, data) {
    this.memory.set(k, data);
    try {
      localStorage.setItem(k, data);
    } catch {
      if (this.available) this.changed('Storage unavailable. Export your save before closing.');
      this.available = false;
    }
  }
  get free() {
    return this.slot === sandbox;
  }
  read(free = false) {
    this.slot = free ? sandbox : key;
    const raw = this.get(this.slot);
    if (raw) {
      try {
        if (!this.sim.restore(JSON.parse(raw))) throw Error();
        return true;
      } catch {
        this.blocked.add(this.slot);
        this.changed('This save could not be read. The original was preserved.');
      }
    }
    this.sim.restore(this.fresh);
    return false;
  }
  load(input = {}) {
    if (input.free != null) this.slot = input.free ? sandbox : key;
    const restored = this.read(this.free);
    if (!restored && !input.empty) this.sim.require('ACCEPT', +this.free, 0);
    this.write();
    return restored;
  }
  write() {
    if (this.blocked.has(this.slot)) return;
    const snapshot = this.sim.save();
    this.put(this.slot, JSON.stringify(snapshot));
    this.put(tag, this.free ? 'sandbox' : 'career');
    this.put(options, JSON.stringify(this.prefs));
  }
  select(free) {
    if (free === this.free) return;
    this.write();
    const prefs = this.sim.s;
    const previous = [prefs.settings, prefs.height, prefs.reach];
    this.read(free);
    this.sim.run('OPTIONS', previous[0]);
    this.sim.run('HEIGHT', previous[1]);
    this.sim.run('REACH', previous[2]);
    this.write();
  }
  export() {
    this.write();
    return JSON.stringify({
      format: 'mechanic-vr',
      career: this.get(key),
      sandbox: this.get(sandbox),
      active: this.free ? 'sandbox' : 'career',
      options: this.get(options),
    });
  }
  import(text) {
    if (text.length > 200000) throw Error('This file is too large for a shop save.');
    const data = JSON.parse(text);
    if (!data || data.format !== 'mechanic-vr' || !['sandbox', 'career'].includes(data.active))
      throw Error('Choose a Mechanic VR shop export.');
    const old = this.sim.save();
    try {
      for (const name of ['career', 'sandbox']) {
        if (!data[name] && data.active !== name) continue;
        if (!this.sim.restore(JSON.parse(data[name])))
          throw Error('The save is not compatible with this version.');
        if (this.sim.s.active && (this.sim.s.mode === 1) !== (name === 'sandbox'))
          throw Error('The save belongs to a different mode.');
      }
    } finally {
      this.sim.restore(old);
    }
    this.blocked.clear();
    if (data.career) this.put(key, data.career);
    if (data.sandbox) this.put(sandbox, data.sandbox);
    this.read(data.active === 'sandbox');
    this.sim.run('DAY', currentDay());
    this.write();
  }
}
