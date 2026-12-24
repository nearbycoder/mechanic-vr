// Mounted as /sequence.mjs by capture.mjs. Only the camera is special. Every
// car, repair, particle and material is rendered by the shipping game.
import { Camera, filmFrame, rendererFor, loadCourse } from './web/graphics.js';
import { Simulation } from './web/simulation.js';
import { partId as part } from './content/parts.mjs';
import { toolId as tool } from './content/tools.mjs';

const canvas = document.querySelector('canvas');
const [r, sim] = await Promise.all([rendererFor(canvas), Simulation.load(undefined, 20811)]);
await loadCourse(r, 0);
const cam = new Camera();
const doIt = (name, ...args) => sim.require(name, ...args);
const view = (id, focus = 0) => doIt('VIEW', id, focus);
const equip = (name) => doIt('TOOL', tool[name]);
const select = (key) => doIt('SELECT', part[key]);
const hood = () => {
  select('hood');
  equip('hands');
  doIt('PULL');
};
const lift = (level) => {
  equip('lift');
  doIt('LIFT', level);
  equip('hands');
};
const paint = (id) => {
  select('finish');
  doIt('PAINT', id);
  equip('sander');
  doIt('FIX');
  equip('spray');
  doIt('FIX');
  equip('hands');
};
const dyno = () => {
  equip('dyno');
  doIt('DYNO');
  doIt('FUEL', 79, 100, 0);
};
function road() {
  dyno();
  for (let k = 0; k < 60; k++) {
    sim.x.input[1] = 0.06;
    sim.x.frame();
  }
  doIt('PARK');
  doIt('DRIVE', 0);
  doIt('FUEL', 94, 100, 0);
}
function reset(id, trim = 0, level = 0) {
  if (sim.s.active) doIt('ABANDON');
  doIt('OPTIONS', 5 + (level << 8));
  doIt('DECOR', trim);
  doIt('ACCEPT', 1, id);
  cam.lift = cam.shift = 0;
  cam.indoor = true;
  cam.fov = 0.716;
}
function camera(yaw, pitch, range, y, z = 0, x = 0) {
  Object.assign(cam, { yaw, pitch, range, at: [x, y, z] });
}
function draw(dt = 0.033333333) {
  filmFrame(sim, r, cam, time, dt);
  time += dt;
  sim.observe();
}
function snap(type = 'webp') {
  return canvas.toDataURL('image/' + type, type === 'webp' ? 0.91 : 0.947).split(',')[1];
}
let time = 0;
reset(0);
camera(0.7, 0.2, 5.5, 0.7);
draw();
await r.ready();
const intro = sim.save();
const clamp = (t) => Math.min(1, Math.max(0, t));
const advance = (t) => t * t * (3 - 2 * t);
const stroke = (t, start, len, b = 255) => sim.stroke(0.005 + 0.99 * clamp((t - start) / len), b);
const on = (t, n) => Math.abs(t - n) < 0.015;
const doAt = (id, yaw, pitch, range, dy = 0, dz = 0, dx = 0) => {
  const m = sim.meter;
  camera(yaw, pitch, range, m[id + 1] + dy, m[id + 2] + dz, m[id] + dx);
};
const center = (...args) => doAt(48, ...args);
const shots = {
  arrival: {
    start() {
      reset(0);
    },
    move(t, u) {
      if (on(t, 1.5)) hood();
      camera(
        0.94 - 0.46 * u,
        0.144 + 0.111 * u,
        5.72 - 0.984 * u,
        0.648 + 0.184 * u,
        0.221 * u,
        -0.16 - 0.04 * u,
      );
    },
  },
  intake: {
    start() {
      reset(0);
      hood();
    },
    move(t, u) {
      camera(0.53 - 0.59 * u, 0.684 + 0.163 * u, 2.56 - 0.904 * u, 0.784, 1.55 - 0.152 * u, 0.037);
    },
  },
  ratchet: {
    start() {
      reset(0);
      hood();
      select('battery');
      equip('ratchet');
      view(1, 1);
    },
    move(t, u) {
      if (t < 0.847) stroke(t, 0, 0.8, 0);
      else if (on(t, 0.867)) doIt('REMOVE', 0);
      else if (t > 1.063 && t < 1.861) stroke(t, 1.067, 0.8, 1);
      else if (on(t, 1.867)) doIt('REMOVE', 1);
      else if (on(t, 2.133)) {
        equip('hands');
        doIt('PULL');
      }
      center(0.708 - 0.52 * u, 0.886 - 0.076 * u, 0.927 + 0.173 * u, 0.036 + 0.073 * u, 0.027, 0.051);
    },
  },
  impact: {
    start() {
      reset(3);
      lift(1);
      select('wheelFR');
      equip('impact');
      doIt('SETTING', 19, 110);
      view(2, 1);
    },
    move(t, u) {
      const n = Math.min(4, Math.floor((t + 0.001) / 0.4));
      const time = t - n * 0.4;
      if (time < 0.327) stroke(time, 0, 0.324, n);
      if (on(time, 0.333333)) doIt('REMOVE', n);
      if (on(t, 2)) {
        equip('hands');
        doIt('PULL');
      }
      center(1.089 + 0.448 * u, 0.091 + 0.147 * u, 1.345 - 0.105 * u, 0.012, 0, 0.075);
    },
  },
  anatomy: {
    start() {
      reset(7);
      view(4);
    },
    move(t, u) {
      camera(1.418 - 0.49 * u, 0.214 + 0.274 * u, 7.75 - 1.7 * u, 1.115, -0.263 * u);
    },
  },
  twin: {
    start() {
      reset(5);
    },
    move(t, u) {
      camera(0.658 + 0.629 * u, 0.16 + 0.112 * u, 2.67 - 0.218 * u, 0.57, 0.02 - 0.148 * u, -0.057);
    },
  },
  patina: {
    start() {
      reset(1);
      doIt('CUSTOM_FAULT', part.finish);
      doIt('CUSTOM_FAULT', part.detail);
    },
    move(t, u) {
      camera(0.332 + 0.434 * u, 0.189 + 0.061 * u, 4.77 + 1.044 * u, 0.815, 0.749 - 0.684 * u, -0.186);
    },
  },
  seam: {
    start() {
      reset(1);
      lift(3);
      select('rail');
      view(3, 1);
      equip('welder');
    },
    move(t, u) {
      stroke(t, 0, 1.6);
      center(1.196 + 0.47 * u, -0.858, 0.885, -0.125, 0.001, 0.009);
    },
  },
  color: {
    start() {
      reset(1);
      select('finish');
      doIt('PAINT', 5);
      equip('sander');
      doIt('FIX');
      equip('spray');
    },
    move(t, u) {
      if (t < 1.061) stroke(t, 0, 1.04);
      if (on(t, 1.067)) doIt('FIX');
      if (on(t, 1.267)) equip('hands');
      camera(
        0.891 - 0.194 * u,
        0.465 - 0.266 * u,
        1.896 + 4.112 * advance(u),
        1.713 - 0.853 * advance(u),
        -0.176 + 0.19 * u,
        -0.14 * u,
      );
    },
  },
  rollers: {
    start() {
      reset(0);
      doIt('STRIPE', 1);
      dyno();
    },
    move(t, u) {
      camera(
        -1.427 + 0.661 * u,
        0.074 + 0.17 * u,
        4.09 + 1.54 * advance(u),
        0.622 + 0.197 * u,
        1.035 - 0.968 * u,
        0.07,
      );
    },
  },
  drive: {
    start() {
      reset(16);
      paint(4);
      road();
      cam.indoor = false;
      for (let i = 0; i < 57; i++) {
        sim.x.input[1] = 0.06;
        sim.x.frame();
      }
    },
    move(t, u) {
      const steer = t < 0.75 ? 0 : t < 1.316 ? -52 : t < 1.7 ? 0 : t < 2.533 ? 62 : 0;
      doIt('FUEL', 80, 100 + steer, 0);
      camera(-0.135 + 0.201 * u, 0.192 - 0.069 * u, 6.741 - 1.341 * u, 1.071 - 0.218 * u);
      cam.fov = 0.86;
    },
  },
};
window.capture = {
  setup(name, w, h) {
    canvas.width = w;
    canvas.height = h;
    sim.restore(intro);
    time = 0;
    shots[name].start();
    draw(0);
    draw(0);
    doIt('OPTIONS', sim.s.settings & ~4);
  },
  frame(name, frame, length, save = true) {
    shots[name].move(frame / 30, frame / (length - 1));
    if (save) {
      draw();
      return snap('jpeg');
    }
    sim.x.input[1] = 1 / 30;
    sim.x.frame();
    sim.observe();
    time += 1 / 30;
  },
  async still(kind, i, w, h) {
    canvas.width = w;
    canvas.height = h;
    if (kind === 'car') {
      reset(i);
      const v = sim.s.car;
      const turn = v.bike ? 0.99 : 0.755;
      camera(
        turn,
        v.bike ? 0.23 : v.height > 1600 ? 0.24 : 0.205,
        Math.max(v.length * 0.001216, v.height * 0.00252),
        v.height * 0.512e-3,
        0,
        v.bike ? -0.075 : -0.159,
      );
    } else if (kind === 'tool') {
      reset(0);
      doIt('TOOL', i);
      view(10);
      const instrument = [8, 9, 20].includes(i);
      if (i === 6) camera(0.313, 0.252, 1.351, 1.384, 0);
      else if (i === 7) camera(0.281, 0.267, 1.481, 1.373, 0);
      else if (i === 12) camera(0.211, 0.258, 1.323, 1.385, 0);
      else if (i === 13) camera(0.146, 0.168, 1.483, 1.403, 0);
      else if (i === 15) camera(0.33, 0.677, 1.528, 1.158, 0);
      else if (instrument) camera(0.423, 0.119, 1.023, 1.513, -0.01, -0.081);
      else if ([10, 11].includes(i)) camera(0.222, 0.309, 1.373, i === 10 ? 1.453 : 1.591, 0, -0.135);
      else if (i === 3 || i === 1 || i === 2)
        camera(0.204, 0.309, 1.406, i === 1 ? 1.271 : 1.319, 0.014, 0.041);
      else if (i === 4 || i === 5 || i === 19) camera(0.57, 0.24, 1.114, 1.326, 0, -0.211);
      else if (i === 14 || i === 18) camera(0.68, 0.484, 1.618, 1.288, 0, -0.177);
      else camera(0.477, 0.332, 1.044, i === 1 ? 1.312 : 1.338, 0, i === 1 ? -0.016 : -0.109);
    } else if (kind === 'shop') {
      const [stage, trim] = [Math.floor(i / 6), i % 6];
      reset(0, trim, stage);
      hood();
      camera(-0.45, 0.181, 6.492, 1.245, 0.061, 1.16);
    } else if (kind === 'mode') {
      switch (i) {
        case 0:
          reset(0);
          hood();
          camera(0.711, 0.303, 5.531, 0.918, 0, -0.18);
          break;
        case 1:
          reset(7);
          view(4);
          camera(1.02, 0.284, 7.57, 1.246, 0, 0.035);
          break;
        case 2:
          reset(1);
          doIt('CUSTOM_FAULT', part.finish);
          camera(0.679, 0.196, 5.899, 0.873, 0, -0.193);
          break;
        case 3:
          reset(0);
          hood();
          select('battery');
          equip('meter');
          view(1, 1);
          draw();
          sim.stroke(0.6);
          center(0.643, 0.679, 1.116, 0.155, 0.022, 0.056);
          break;
        case 4:
          reset(3);
          lift(1);
          select('wheelFR');
          equip('impact');
          view(2, 1);
          draw();
          sim.stroke(0.5, 1);
          center(1.151, 0.173, 1.46, 0.015, 0, 0.052);
          break;
        case 5:
          reset(11, 1);
          doIt('SPOILER', 2);
          doIt('STRIPE', 1);
          doIt('WHEEL_STYLE', 2);
          camera(0.782, 0.187, 5.352, 0.642, 0, -0.189);
          break;
        case 6:
          reset(5);
          camera(1.045, 0.218, 2.767, 0.535, 0, -0.016);
          break;
        case 7:
          reset(8);
          doIt('CUSTOM_FAULT', part.finish);
          doIt('CUSTOM_FAULT', part.detail);
          view(11);
          camera(0.876, 0.181, 5.616, 0.814, 0.01, -0.168);
          break;
      }
    }
    draw(0);
    await r.ready();
    draw(0);
    return snap();
  },
};
