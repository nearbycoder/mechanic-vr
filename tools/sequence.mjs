// Mounted as /sequence.mjs by capture.mjs. Only the camera is special. Every
// car, repair, particle and material is rendered by the shipping game.
import { Camera, filmFrame, rendererFor } from './web/graphics.js';
import { Simulation } from './web/simulation.js';
import { partId as part } from './content/parts.mjs';
import { toolId as tool } from './content/tools.mjs';

const canvas = document.querySelector('canvas');
const [r, sim] = await Promise.all([rendererFor(canvas), Simulation.load(undefined, 20811)]);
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
const dyno = () => {
  equip('dyno');
  doIt('DYNO');
  doIt('FUEL', 79, 100, 0);
};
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
const advance = (t) => t * t * (3 - 2 * t);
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
