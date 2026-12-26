// Career and free-play save separately. Never overwrite a slot on a failed
// import or an unknown version. Switching back restores an in-progress repair.
import { key, currentDay } from './simulation.js';
import { durable } from '../content/schema.mjs';
import { arrivals, orderOf, readArrivals, matches } from './past.js';
const sandbox = key + '.sandbox';
const tag = key + '.last';
const options = key + '.preferences';
const count = (n) => (Number.isInteger(n) && n > 0 ? Math.min(n, 9999) : 0);
function playerPreferences(raw) {
  const prefs = raw ? JSON.parse(raw) : null;
  const level = (name, fallback) =>
    Number.isFinite(prefs?.[name]) ? Math.min(100, Math.max(0, prefs[name])) : fallback;
  return {
    volume: level('volume', 68),
    unmuted: level('unmuted', 68) || 68,
    music: level('music', 70),
    voice: level('voice', 100),
    sfx: level('sfx', 100),
    quality: [0, 1, 2, 3].includes(prefs?.quality) ? prefs.quality : 0,
    switch: prefs?.switch === true,
    // The headset lesson runs once, then the instructor only guides.
    trained: prefs?.trained === true,
    coach: prefs?.coach !== false,
    heard: Array.isArray(prefs?.heard) ? prefs.heard.filter((id) => typeof id === 'string').slice(0, 80) : [],
    // Road tests in the headset start behind the wheel unless told otherwise.
    seat: prefs?.seat !== false,
    streak: count(prefs?.streak),
    top: count(prefs?.top),
  };
}
export class Saves {
  constructor(sim, changed = () => {}) {
    this.sim = sim;
    this.changed = changed;
    this.memory = new Map();
    this.available = true;
    this.blocked = new Set();
    this.review = null;
    this.fresh = sim.save();
    this.slot = this.get(tag) === 'sandbox' ? sandbox : key;
    this.prefs = playerPreferences();
    try {
      this.prefs = playerPreferences(this.get(options));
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
  get hasBuild() {
    if (this.free) return !!(this.sim.s.active || this.sim.s.parked);
    const snapshot = this.get(sandbox);
    if (!snapshot) return false;
    try {
      const { words } = JSON.parse(snapshot);
      const fields = Object.keys(durable);
      return !!(words[fields.indexOf('active')] || words[fields.indexOf('parked')]);
    } catch {
      return false;
    }
  }
  read(free = false) {
    this.slot = free ? sandbox : key;
    this.review = null;
    const raw = this.get(this.slot);
    if (raw) {
      try {
        const data = JSON.parse(raw);
        if (!this.sim.restore(data)) throw Error();
        // Stars are presentation only. Keep the player's mistakes with the
        // order, separate from the authoritative amounts in the ledger.
        if (this.sim.s.active && data.review?.clean === false) this.review = { clean: false };
        if (this.sim.s.parked && typeof data.review?.call === 'boolean')
          this.review = { call: data.review.call, clean: data.review.clean === true };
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
  /** Keep the shop untouched while a lesson uses its own copy. */
  setAside() {
    if (this.aside) return;
    this.write();
    const { settings, height, reach } = this.sim.s;
    this.aside = this.sim.save();
    this.aside.review = this.review;
    this.review = null;
    this.sim.restore(this.fresh);
    this.sim.run('OPTIONS', settings);
    this.sim.run('HEIGHT', height);
    this.sim.run('REACH', reach);
  }
  bringBack() {
    if (!this.aside) return;
    const { settings, height, reach } = this.sim.s;
    this.sim.restore(this.aside);
    this.review = this.aside.review;
    this.aside = null;
    this.sim.run('OPTIONS', settings);
    this.sim.run('HEIGHT', height);
    this.sim.run('REACH', reach);
    this.write();
  }
  write() {
    if (this.aside) {
      this.put(options, JSON.stringify(this.prefs));
      return;
    }
    if (this.blocked.has(this.slot)) return;
    const snapshot = this.sim.save();
    if (this.review && (this.sim.s.active || this.sim.s.parked)) snapshot.review = this.review;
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
    this.sim.run('OPTIONS', (previous[0] & ~768) | (this.sim.s.settings & 768));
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
      arrivals: this.get(arrivals),
    });
  }
  import(text) {
    if (text.length > 200000) throw Error('This file is too large for a shop save.');
    const data = JSON.parse(text);
    if (!data || data.format !== 'mechanic-vr' || !['sandbox', 'career'].includes(data.active))
      throw Error('Choose a Mechanic VR shop export.');
    const prefs = data.options ? playerPreferences(data.options) : this.prefs;
    const incoming = readArrivals(data.arrivals);
    const history = readArrivals(this.get(arrivals));
    const old = this.sim.save();
    try {
      for (const name of ['career', 'sandbox']) {
        if (!data[name] && data.active !== name) continue;
        if (!this.sim.restore(JSON.parse(data[name])))
          throw Error('The save is not compatible with this version.');
        if ((this.sim.s.active || this.sim.s.parked) && (this.sim.s.mode === 1) !== (name === 'sandbox'))
          throw Error('The save belongs to a different mode.');
        const id = orderOf(this.sim.s);
        if (id && matches(incoming[id], this.sim.s)) {
          delete history[id];
          history[id] = incoming[id];
        }
      }
    } finally {
      this.sim.restore(old);
    }
    for (const [name, slot] of [
      ['career', key],
      ['sandbox', sandbox],
    ]) {
      if (!data[name]) continue;
      this.blocked.delete(slot);
      this.put(slot, data[name]);
    }
    this.prefs = prefs;
    this.put(arrivals, JSON.stringify(history));
    this.read(data.active === 'sandbox');
    this.sim.run('DAY', currentDay());
    this.write();
  }
}
