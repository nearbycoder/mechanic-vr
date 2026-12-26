import { Camera, clamp, driverLens } from './graphics.js';
import { narrow, byId } from './display.js';
import { partId } from './jobs.js';

const pi = Math.PI;
const wrap = (x) => Math.atan2(Math.sin(x), Math.cos(x));
const mix = (a, b, t) => a + (b - a) * t;
const damping = (rate, dt) => 1 - Math.exp(-dt * rate);
const angle = (x, z) => Math.atan2(x, z);
const length = (v) => Math.hypot(...v);

export class Director {
  constructor(a) {
    this.a = a;
    this.cam = new Camera();
    this.goal = { yaw: 0.78, pitch: 0.217, range: 5.6, at: [0, 0.7, 0] };
    this.zoom = 1;
    this.tracking = false;
    this.lock = false;
    this.first = true;
    this.spin = true;
    this.shift = 0;
    this.lift = 0;
    this.fov = 0.705;
    this.bounds = [0, 0, 1, 1];
    this.size = '';
    this.axes = new Set();
    this.focus = 0;
    this.bay = 0;
    this.automatic = false;
  }
  layout() {
    const { tabOpen } = this.a,
      s = this.a.preview || this.a.s;
    const w = innerWidth,
      h = innerHeight;
    const tablet = byId('tablet');
    const narrowScreen = narrow();
    const key = [
      w,
      h,
      tabOpen,
      s.view,
      s.view === 10 ? s.tool : 0,
      narrowScreen,
      byId('hud').classList.contains('large'),
    ].join();
    if (this.size === key) return;
    this.size = key;
    const top = byId('hud').querySelector('.topbar').offsetHeight;
    const bottom = byId('dock').offsetHeight;
    const tile = tablet.getBoundingClientRect();
    const test = s.view === 7;
    const vw = narrowScreen || !tabOpen || test || tile.width === 0 ? w : Math.max(260, tile.left - 10);
    const vh =
      (narrowScreen && tabOpen && !test && tile.height > 0 && !byId('hud').classList.contains('large')
        ? tile.top - 46
        : h - bottom) - top;
    this.bounds = [0, top, vw, vh];
    this.shift = vw / w - 1;
    this.lift = test ? 0 : 1 - (2 * top + vh) / h;
    const aspect = w / h;
    const f = clamp(0.374 / Math.min(1, aspect / 1.36), 0.331, 1.48);
    this.fov = 2 * Math.atan(f);
    this.dx = (vw / w) * aspect * 2 * f;
    this.dy = (vh / h) * 2 * f;
    if (test) {
      this.fov = clamp(this.fov, 0.79, 1.41);
      this.dx = 1.5;
      this.dy = 0.91;
    }
    this.layoutChanged = true;
  }
  fit(width, height, min = 0.21, max = 7.65) {
    return clamp(Math.max(width / this.dx, height / this.dy) * this.zoom, min, max);
  }
  set(kind) {
    const s = this.a.preview || this.a.s;
    this.tracking = kind === 'part' && s.focus === 1;
    this.lock = false;
    this.zoom = 1;
    this.spin = true;
    this.bay = s.view;
    this.preset(kind);
  }
  preset(kind) {
    const { a } = this,
      { sim } = a,
      s = a.preview || a.s;
    const m = sim.meter,
      v = s.car;
    const long = v.length / 2000,
      high = v.height / 1000,
      tire = v.radius / 1000;
    const lift = m[45],
      desk = m[42] > 0 ? Array.from(m.subarray(42, 45)) : [3.42, 1.294, 1.285];
    const scale = a.preview ? 1 : a.pose[4];
    let yaw = 0.794,
      pitch = 0.214,
      range,
      at = [0, high * 0.537 + lift, 0];
    const auto = this.tracking && s.focus;
    const wheel = s.selected >= 100 && s.selected < 136;
    const side = wheel && Math.floor((s.selected - 100) / 9) % 2 === 0 ? -1 : 1;
    if (s.view === 16) {
      at = [0, 1.373, 0.026];
      yaw = 0.004;
      pitch = 0.076;
      range = this.fit(1.638, 1.046, 1.282, 3.194);
    } else if (s.view === 15) {
      at = [0, 1.418, 0.044];
      yaw = 0.025;
      pitch = 0.156;
      range = this.fit(1.682, 1.246, 1.32, 3.05);
    } else if (s.view === 14) {
      at = [-0.057, 1.415, 0.038];
      yaw = 0.071;
      pitch = 0.192;
      range = this.fit(1.784, 1.189, 1.27, 3.04);
    } else if (s.view === 13) {
      const finish = s.part.key === 'finish',
        detail = s.part.key === 'detail';
      const wide = v.width / 2000;
      yaw = detail ? 0 : Math.PI / 2;
      pitch = finish ? 0.116 : detail ? 0.065 : v.bike ? 0.04 : -0.32;
      if (detail) {
        at = [0, v.bike ? 0.887 : high * 0.423, v.bike ? v.base / 2000 : long];
        range = v.bike ? this.fit(0.557, 0.529) : this.fit(wide * 2.44, high * 0.95);
      } else if (v.bike) {
        at = [0.154, finish ? 0.851 : 1.47 + tire - 0.084, finish ? 0.101 : -0.06];
        range = this.fit(1.1, 0.77, 0.7);
      } else {
        at = [wide * (finish ? 0.7 : 0.45), finish ? high * 0.527 : 1.47 + tire - 0.14, 0];
        range = finish
          ? this.fit(2 * long + 1.17, high * 1.54, 2.7, 9.4)
          : this.fit(long * 1.624, 1.47, 1.97, 7.28);
      }
    } else if (s.view === 12) {
      yaw = 0;
      pitch = 0.096;
      at = [0, 1.293, 0];
      range = this.fit(5.26, 3.32, 3.81, 8.26);
    } else if (s.view === 7) {
      at = [0, v.bike ? 0.963 : 1.146, 0];
      yaw = 0;
      pitch = 0.193;
      range = v.bike ? 4.13 : 6.39;
    } else if (s.view === 6) {
      pitch = 0.254;
      yaw = -0.89;
      at = [-0.439, Math.max(0.918, high * 0.555), -0.351];
      range = this.fit(Math.max(6.05, long * 2.47), Math.max(2.818, high * 1.69), 4.5, 8.46);
    } else if (s.view === 10) {
      const rail = [1, 2, 3].includes(s.tool);
      at = rail ? [0.044, 1.246, 0.036] : [0.034, 1.34, 0];
      yaw = rail ? 0.177 : 0.35;
      pitch = rail ? 0.311 : 0.37;
      range = this.fit(1.33, 0.928, 1.102, 2.68);
    } else if (s.view === 5) {
      yaw = 0.28;
      pitch = 0.32;
      at = desk;
      range = this.fit(1.107, 0.92, 0.93, 2.71);
    } else if (auto && m[19] > 0 && s.view !== 4 && s.selected !== 0) {
      at = Array.from(m.subarray(48, 51));
      const r = m[19] / (m[56] > 0.45 ? Math.max(1, m[56] * 1.6) : 1),
        norm = m.subarray(20, 23);
      if (wheel) {
        yaw = (side * pi) / 2 + 0.101;
        pitch = 0.057;
        range = this.fit(Math.max(0.569, r * 3.92), Math.max(0.545, r * 3.247), 0.761, 2.24);
      } else if (s.view === 3 || norm[1] < -0.92) {
        const axial = s.selected === partId.clutch || s.selected === partId.flywheel;
        yaw = axial ? angle(norm[0], norm[2]) : 0.31;
        pitch = axial ? -0.39 : -1.115;
        range = this.fit(Math.max(0.662, r * 3.81), Math.max(0.528, r * 3.068), 0.496, 1.68);
      } else {
        const above = norm[1] > 0.8;
        yaw = above ? (v.mid ? pi : 0.143) : angle(norm[0], norm[2]);
        pitch = above ? 1.035 : clamp(Math.asin(clamp(norm[1], -0.98, 0.98)) + 0.2, 0.17, 1.132);
        if (Math.abs(at[0]) > 0.365 && above) yaw += (v.mid ? -1 : 1) * Math.sign(at[0]) * 0.362;
        if (v.bike) {
          yaw = 1.21;
          pitch = 0.27;
        }
        range = this.fit(Math.max(0.538, r * 3.988), Math.max(0.438, r * 3.111), 0.56, 2.2);
      }
      if (s.station && [1, 2, 3, 4, 5].includes(s.tool)) {
        // Frame both the working face and the handle sweep. Adjusting as
        // the socket rises would move the target during a pointer gesture.
        const space = s.tool === 3 ? 1.061 : 0.871;
        const center = (s.selected === partId.battery ? 0.144 : 0.088) * scale;
        at = at.map((v, i) => v + norm[i] * center);
        range = Math.max(range, this.fit(space * 1.244 * scale, space * 0.878 * scale, 0.464, 2.36));
      }
    } else if (s.view === 1) {
      yaw = v.bike ? 1.113 : v.mid ? pi + 0.225 : 0.157;
      pitch = v.bike ? 0.22 : 0.77;
      at = v.bike ? [0, 0.514 + lift, 0.023] : [0, high * 0.54 + lift, (v.mid ? -1 : 1) * long * 0.663];
      range = this.fit(v.bike ? 1.9 : 2.125, 1.68, 1.38, 3.32);
    } else if (s.view === 2) {
      const rear = s.selected >= 118 && s.selected < 136;
      at = [
        side * (v.bike ? 0 : v.width / 2000 - tire * 0.39),
        tire + lift + 0.06,
        ((rear ? -1 : 1) * v.base) / 2000,
      ];
      yaw = side * 1.385;
      pitch = 0.141;
      range = this.fit(tire * 4.75, tire * 3.963, 1.55, 3.19);
    } else if (s.view === 3) {
      yaw = 0.348;
      pitch = -0.632;
      at = [0, lift + 0.33, 0.08];
      range = this.fit(3.06, 2.18, 1.473, 2.438);
    } else if (s.view === 9) {
      at = [0, 1.382, 1.2];
      yaw = 0;
      pitch = 0.087;
      range = 2.965;
    } else if (s.view === 4) {
      at = [0, 1.19, 0];
      yaw = 1.04;
      pitch = 0.27;
      range = this.fit(2.8 * long + 1.69, 3.524, 4.31, 7.16);
    } else {
      if (s.view === 8 && kind !== 'default') yaw = this.goal.yaw;
      if (v.bike) {
        yaw = 1.013;
        pitch = 0.211;
      }
      if (s.view === 0 && s.selected === 0 && s.parts[0].state === 1 && kind !== 'default') {
        pitch = 0.3;
        at[1] += 0.19;
      }
      if (s.lift) {
        yaw = 0.47;
        pitch = 0.127;
      }
      range = this.fit(long * 2.23 + v.width * 0.000278, high * 1.514 + (s.lift ? 0.74 : 0.39), 2.79, 7.245);
    }
    if (!auto && ![5, 6, 7, 9, 10, 12, 13].includes(s.view)) {
      const [x, y, z, rot] = a.preview ? [0, 0, 0, 0] : a.pose;
      at = [
        x + (Math.cos(rot) * at[0] + Math.sin(rot) * at[2]) * scale,
        y + at[1] * scale,
        z + (Math.cos(rot) * at[2] - Math.sin(rot) * at[0]) * scale,
      ];
      if (s.view > 0 && s.view <= 3) yaw += rot;
    }
    if (this.lock && kind === 'track') {
      yaw = this.goal.yaw;
      pitch = this.goal.pitch;
      range = this.goal.range;
    }
    this.goal = { yaw, pitch, range, at };
  }
  update(dt) {
    const { a, cam } = this,
      { sim } = a,
      s = a.preview || a.s;
    cam.indoor = s.view !== 7 && s.view !== 11 && s.view !== 12;
    this.layout();
    if (a.cameraTask) {
      a.aimDelay -= dt;
      if (this.first || a.aimDelay <= 0) {
        this.set(a.cameraTask);
        a.cameraTask = '';
      }
    } else if (this.layoutChanged) this.preset('resize');
    else if (
      !this.lock &&
      ((this.tracking && sim.meter[56] < 1) ||
        Math.abs(sim.meter[45] - s.lift * 0.49) > 0.01 ||
        this.elev !== sim.meter[45] ||
        s.view === 5)
    )
      this.preset('track');
    this.layoutChanged = false;
    this.elev = sim.meter[45];
    const g = this.goal;
    if (s.view === 8 && this.spin && !(s.settings & 4)) g.yaw += dt * 0.157;
    if (s.view === 9 && this.axes.size) {
      const axis = (a, b) => Number(this.axes.has(a)) - Number(this.axes.has(b));
      const dx = axis('KeyD', 'KeyA') * dt * 1.51,
        dz = axis('KeyS', 'KeyW') * dt * 1.51;
      g.at[0] = clamp(g.at[0] + Math.cos(g.yaw) * dx + Math.sin(g.yaw) * dz, -4.56, 4.56);
      g.at[2] = clamp(g.at[2] + Math.cos(g.yaw) * dz - Math.sin(g.yaw) * dx, -4.599, 4.59);
    }
    const k = this.first || s.settings & 4 || s.view === 7 ? 1 : damping(this.lock ? 24 : 10, dt);
    const full = [0, 4, 6, 8, 11].includes(s.view) && !this.tracking;
    const correction = full ? Math.sin(2 * g.yaw) * 0.113 : 0;
    cam.shift = mix(cam.shift, this.shift + correction, k);
    cam.lift = mix(
      cam.lift,
      this.lift + (s.view === 7 && narrow() ? 0.029 : full && !narrow() ? 0.044 : 0),
      k,
    );
    cam.fov = mix(cam.fov, this.fov, k);
    cam.yaw += wrap(g.yaw - cam.yaw) * k;
    cam.pitch = mix(cam.pitch, g.pitch, k);
    cam.range = mix(cam.range, g.range, k);
    for (let i = 0; i < 3; i++) cam.at[i] = mix(cam.at[i], g.at[i], k);
    // Clamp the lens, not the lifted chassis, above the floor and below trusses.
    const minPitch = Math.asin(clamp((0.067 - cam.at[1]) / cam.range, -1, 1));
    const maxPitch = Math.asin(clamp((5.178 - cam.at[1]) / cam.range, -1, 1));
    cam.pitch = clamp(cam.pitch, minPitch, maxPitch);
    if (s.view === 7 && s.settings & 2048 && sim.meter[33] > 0.4)
      driverLens(cam, sim.meter, innerWidth / innerHeight);
    this.first = false;
  }
  orbit(dx, dy) {
    if (this.a.s.view === 7) return;
    this.lock = true;
    this.spin = false;
    const g = this.goal;
    g.yaw -= dx * 0.0094;
    g.pitch = clamp(g.pitch + dy * 0.008, -1.49, 1.51);
  }
  zoomBy(factor) {
    if (this.a.s.view === 7) return;
    const g = this.goal;
    g.range = clamp(g.range * factor, 0.178, 7.67);
    this.lock = true;
  }
  pan(dx, dy) {
    const g = this.goal,
      scale = g.range * 0.00179;
    g.at[0] = clamp(g.at[0] - Math.cos(g.yaw) * dx * scale, -4.22, 4.22);
    g.at[2] = clamp(g.at[2] + Math.sin(g.yaw) * dx * scale, -4.22, 4.22);
    g.at[1] = clamp(g.at[1] + dy * scale, 0.18, 3.57);
    this.lock = true;
  }
}
