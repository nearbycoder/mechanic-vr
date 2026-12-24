import * as a from '../vendor/blood-xr/host/abi.js';
import { createGLRenderer } from '../vendor/blood-xr/host/gl/renderer.js';
import { sockets } from '../content/tools.mjs';
import { rows } from './difference.js';
import { registration, signature, marque, sidewall } from './badges.js';

export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export class Camera {
  constructor() {
    this.yaw = -0.82;
    this.pitch = 0.21;
    this.range = 5.8;
    this.at = [0, 0.72, 0];
    this.fov = 0.714;
    this.shift = 0;
    this.lift = 0;
    this.eye = new Float32Array(3);
    this.axes = new Float32Array(9);
    this.pointerX = 0;
    this.pointerY = 0;
    this.f = 1;
    this.indoor = true;
    this.aspect = 1;
    this.button = 0;
    this.ray = new Float32Array(3);
  }
  aim(nx, ny) {
    const axes = this.axes;
    const u = ((nx - this.shift) * this.aspect) / this.f,
      v = (ny - this.lift) / this.f;
    const inv = 1 / Math.hypot(u, v, 1);
    for (let k = 0; k < 3; k++) this.ray[k] = (axes[k] * u + axes[3 + k] * v - axes[6 + k]) * inv;
    return this.ray;
  }
  project(p) {
    let u = 0,
      v = 0,
      d = 0;
    for (let k = 0; k < 3; k++) {
      const x = p[k] - this.eye[k];
      u += x * this.axes[k];
      v += x * this.axes[k + 3];
      d -= x * this.axes[k + 6];
    }
    return [
      (1 + this.shift + (u * this.f) / d / this.aspect) * 0.5,
      (1 - this.lift - (v * this.f) / d) * 0.5,
      d,
    ];
  }
  distance(range = this.range) {
    if (!this.indoor) return range;
    const limit = (p, d, wall) => Math.max(0.1, (wall - Math.sign(d) * p) / Math.max(0.0001, Math.abs(d)));
    const c = Math.cos(this.pitch);
    return Math.min(
      range,
      limit(this.at[0], c * Math.sin(this.yaw), 4.82),
      limit(this.at[2], c * Math.cos(this.yaw), 5.14),
    );
  }
  write(buf, aspect, time, dt) {
    const { yaw, pitch, eye, axes, at } = this;
    const sx = Math.sin(pitch),
      cx = Math.cos(pitch),
      sy = Math.sin(yaw),
      cy = Math.cos(yaw);
    // A dolly zoom keeps orbit and exploded views inside the furnished bay.
    // Use the actual projection in aim/project as well as in the view matrix.
    const range = this.distance();
    const f = (this.f = range / (this.range * Math.tan(this.fov * 0.5)));
    this.aspect = aspect;
    buf[a.IN_DT] = dt;
    buf[a.IN_TIME] = time;
    buf[a.IN_VIEW_COUNT] = 1;
    buf[a.IN_MODE] = a.MODE_FLAT;
    buf[a.IN_BEAT] = a.NO_BEAT;
    axes[0] = cy;
    axes[1] = 0;
    axes[2] = -sy;
    axes[3] = -sx * sy;
    axes[4] = cx;
    axes[5] = -sx * cy;
    axes[6] = cx * sy;
    axes[7] = sx;
    axes[8] = cx * cy;
    const h = a.IN_HEAD,
      m = a.IN_VIEWS;
    const sh = Math.sin(yaw / 2),
      ch = Math.cos(yaw / 2),
      sp = -Math.sin(pitch / 2),
      cp = Math.cos(pitch / 2);
    buf[h + 3] = ch * sp;
    buf[h + 4] = sh * cp;
    buf[h + 5] = -sh * sp;
    buf[h + 6] = ch * cp;
    buf.fill(0, m, m + 64);
    for (let k = 0; k < 3; k++) buf[h + k] = eye[k] = at[k] + axes[6 + k] * range;
    for (let j = 0; j < 3; j++) {
      let offset = 0;
      for (let k = 0; k < 3; k++) {
        buf[m + 4 * k + j] = axes[3 * j + k];
        offset -= axes[3 * j + k] * eye[k];
      }
      buf[m + 12 + j] = offset;
    }
    buf[m + 15] = 1;
    buf[m + 16] = f / aspect;
    buf[m + 21] = f;
    buf[m + 24] = -this.shift;
    buf[m + 25] = -this.lift;
    buf[m + 26] = -1.00045;
    buf[m + 27] = -1;
    buf[m + 30] = -0.050011;
    const atHand = a.IN_HANDS + a.HAND_STRIDE;
    const d = this.aim(this.pointerX, this.pointerY);
    const y = Math.atan2(-d[0], -d[2]) * 0.5,
      x = Math.asin(d[1]) * 0.5;
    const c1 = Math.cos(y),
      s1 = Math.sin(y),
      c2 = Math.cos(x),
      s2 = Math.sin(x);
    buf[atHand + a.HAND_KIND] = a.HAND_CONTROLLER;
    buf[atHand + a.HAND_TRACKED] = a.TRACKED_AIM | a.TRACKED_GRIP;
    buf[atHand + a.HAND_TRIGGER] = this.button;
    for (let j = 0; j < 2; j++) {
      const off = atHand + (j ? a.HAND_AIM : a.HAND_GRIP);
      for (let k = 0; k < 3; k++) buf[off + k] = eye[k] + (j ? 0 : 0.25) * d[k];
      buf[off + 3] = c1 * s2;
      buf[off + 4] = s1 * c2;
      buf[off + 5] = -s1 * s2;
      buf[off + 6] = c1 * c2;
    }
  }
}
export function texture(size, draw, h = size) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.translate(0, h);
  ctx.scale(1, -1);
  draw(ctx, size, h);
  return canvas;
}
function spot(halo) {
  return texture(128, (ctx, w) => {
    const g = ctx.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    const c = halo ? '255,255,255' : '0,0,0';
    for (const [k, alpha] of halo
      ? [
          [0, 1],
          [0.18, 0.7],
          [0.48, 0.14],
          [1, 0],
        ]
      : [
          [0, 0.97],
          [0.42, 0.78],
          [0.68, 0.38],
          [1, 0],
        ])
      g.addColorStop(k, 'rgba(' + c + ',' + alpha + ')');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, w);
  });
}
export async function rendererFor(canvas) {
  const r = await createGLRenderer(canvas);
  if (!r) throw Error('WebGL 2 is unavailable. Enable graphics acceleration or try a different browser.');
  r.setTexture(2, spot(false));
  r.setTexture(5, spot(true));
  await Promise.all(
    ['reflection', 'grit', 'toolboard', 'yard', 'oxide'].map(async (name, i) => {
      const img = new Image();
      img.src = new URL('../art/' + name + '.webp', import.meta.url).href;
      await img.decode();
      r.setTexture(
        i === 4 ? 27 : 7 + i,
        i < 2 || i === 4 ? img : await createImageBitmap(img, { imageOrientation: 'flipY' }),
      );
    }),
  );
  shopDecals(r);
  return r;
}
// Delay course-specific reflections until the road test is offered. The
// garage and showroom need neither panorama. Each loads once per renderer.
export function loadCourse(r, index) {
  trackSigns(r);
  const slots = (r.courses ??= []);
  return (slots[index] ??= (async () => {
    const img = new Image();
    img.src = new URL('../art/' + (index ? 'basin' : 'cinder') + '.webp', import.meta.url).href;
    try {
      await img.decode();
      const bitmap = await createImageBitmap(img, { imageOrientation: 'flipY' });
      r.setTexture(28 + index, bitmap);
      return true;
    } catch {
      slots[index] = null;
      return false;
    }
  })());
}

function trackSigns(r) {
  if (r.signsReady) return;
  for (const [n, label] of ['CINDER   /   PORT', 'BASIN   /   CROSSING'].entries()) {
    r.setTexture(
      31 + n,
      texture(
        768,
        (g, w, h) => {
          g.fillStyle = n ? '#201c1a' : '#10141d';
          g.fillRect(0, 0, w, h);
          g.fillStyle = n ? '#f29c32' : '#ed193d';
          for (let k = -1; k < 4; k++) {
            g.beginPath();
            const x = k * 32;
            g.moveTo(x, 0);
            g.lineTo(x + 15, 0);
            g.lineTo(x + 64, h);
            g.lineTo(x + 49, h);
            g.fill();
          }
          g.fillRect(146, h - 15, w - 146, 15);
          g.textAlign = 'center';
          g.fillStyle = '#f2ede1';
          g.font = 'italic 900 80px sans-serif';
          g.fillText(label, 435, 114, 563);
        },
        176,
      ),
    );
  }
  r.setTexture(
    33,
    texture(
      336,
      (g, w, h) => {
        g.fillStyle = '#151517';
        g.fillRect(0, 0, w, h);
        g.fillStyle = '#ffc243';
        for (let k = 0; k < 3; k++) {
          const x = k * 109 - 5;
          g.beginPath();
          for (const [u, v] of [
            [0, 0],
            [63, 0],
            [119, h * 0.5],
            [63, h],
            [0, h],
            [56, h * 0.5],
          ])
            g.lineTo(x + u, v);
          g.fill();
        }
      },
      176,
    ),
  );
  r.signsReady = true;
}
export function bodyDecals(r, car) {
  if (!car || r.badged === car.id) return;
  r.setTexture(34, texture(512, registration(car), 182));
  r.setTexture(35, texture(512, signature(car), 81));
  r.setTexture(36, texture(192, marque(car)));
  r.setTexture(37, texture(512, sidewall(car)));
  r.badged = car.id;
}
export function filmFrame(sim, r, cam, time = 0, dt = 0) {
  bodyDecals(r, sim.s.car);
  if (sim.s.view === 12) yardDecals(r);
  const { width, height } = r.gl.canvas;
  cam.write(sim.x.input, width / height, time, dt);
  sim.x.frame();
  sim.x.sync(r);
  r.begin(sim.x);
  r.drawFlat(sim.x);
}
export function yardDecals(r) {
  if (r.yardReady) return;
  for (let i = 0; i < 9; i++) {
    r.setTexture(
      17 + i,
      texture(
        210,
        (ctx, w, h) => {
          ctx.fillStyle = '#e3dbbd';
          ctx.fillRect(0, 0, w, h);
          ctx.strokeStyle = '#24221d';
          ctx.lineWidth = 4;
          ctx.strokeRect(6, 6, w - 12, h - 12);
          ctx.fillStyle = '#211f1b';
          ctx.textAlign = 'center';
          ctx.font = '900 17px monospace';
          ctx.fillText('W E S T   /   0' + (i + 1), w / 2, 31);
          ctx.font = '900 104px monospace';
          ctx.fillText('ABC'[Math.floor(i / 3)] + ((i % 3) + 1), w / 2, 119);
          ctx.fillStyle = '#84603e78';
          for (let j = 0; j < 48; j++)
            ctx.fillRect((i * 17 + j * 82.8) % w, (i * 70 + 26.7 * j) % h, 1 + (j % 8), 1.2);
        },
        140,
      ),
    );
  }
  r.setTexture(
    26,
    texture(
      1200,
      (ctx, w, h) => {
        ctx.fillStyle = '#1e2328';
        ctx.fillRect(0, 0, w, h);
        for (const offset of [25, w - 198]) {
          for (let i = 0; i < 4; i++) {
            ctx.fillStyle = '#efa327';
            ctx.beginPath();
            const x = offset + i * 41;
            ctx.moveTo(x, 101);
            ctx.lineTo(x + 22, 101);
            ctx.lineTo(x + 54, 24);
            ctx.lineTo(x + 32, 24);
            ctx.closePath();
            ctx.fill();
          }
        }
        ctx.fillStyle = '#f2ead4';
        ctx.textAlign = 'center';
        ctx.font = '900 79px monospace';
        ctx.fillText('WEST ROW SALVAGE', w / 2, 91, w - 439);
        ctx.fillStyle = '#10121691';
        for (let j = 0; j < 390; j++) ctx.fillRect((j * 79.63) % w, (j * 37.7) % h, 1 + (j % 15), 1.5);
      },
      128,
    ),
  );
  r.yardReady = true;
}
export function meterFace(r, value = '12.64 V') {
  if (r.lastReading === value) return;
  r.lastReading = value;
  r.setTexture(
    16,
    texture(
      264,
      (ctx, w, h) => {
        ctx.fillStyle = '#a7b795';
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#233323';
        ctx.font = 'bold 21px monospace';
        ctx.fillText('AUTO      BXR / 17', 12, 26);
        ctx.font = 'bold 54px monospace';
        ctx.textAlign = 'right';
        ctx.fillText(value, w - 9, 90, w - 18);
      },
      116,
    ),
  );
}
function shopDecals(r) {
  meterFace(r);
  r.setTexture(
    14,
    texture(
      1200,
      (ctx, w, h) => {
        ctx.fillStyle = '#121519';
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#f4f7ff';
        ctx.font = 'bold 42px monospace';
        ctx.textAlign = 'center';
        sockets.forEach((mm, i) => ctx.fillText(mm, ((i + 0.5) * w) / sockets.length, 48));
      },
      65,
    ),
  );
  r.setTexture(
    15,
    texture(
      1024,
      (ctx, w, h) => {
        const light = ctx.createRadialGradient(w * 0.49, h * 0.25, 35, w * 0.49, h * 0.36, 580);
        light.addColorStop(0, '#454c55');
        light.addColorStop(0.54, '#282f37');
        light.addColorStop(1, '#111318');
        ctx.fillStyle = light;
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#0007';
        for (let i = 0; i < 56; i++)
          for (let j = 0; j < 39; j++) {
            ctx.beginPath();
            ctx.arc(i * 19 + 5, j * 20, 2.2, 0, 2 * Math.PI);
            ctx.fill();
          }
        ctx.fillStyle = '#0e111688';
        for (let i = 0; i < 5; i++) ctx.fillRect(125 + i * 220, 0, 3, h);
      },
      768,
    ),
  );
  r.setTexture(
    13,
    texture(
      900,
      (ctx, w, h) => {
        ctx.fillStyle = '#11161e';
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#1c252e';
        for (let i = 0; i < 3; i++) ctx.fillRect(33, 108 + i * 140, 834, 93);
        ctx.fillStyle = '#e0263e';
        ctx.fillRect(39, 44, 78, 24);
        ctx.fillStyle = '#fff';
        ctx.font = '800 22px monospace';
        ctx.fillText('BXR', 59, 64);
        ctx.font = '700 23px monospace';
        ctx.fillText('HARNESS   /   CONTINUITY', 145, 64);
        ctx.font = '700 20px monospace';
        ctx.fillStyle = '#a3afba';
        ctx.fillText('CH  01 — 03', 663, 64);
        for (let i = 0; i < 3; i++) {
          const row = 154 + i * 140;
          ctx.textAlign = 'center';
          ctx.fillStyle = '#697583';
          ctx.font = 'bold 18px monospace';
          ctx.fillText('·  ·  ·  ·  ·  ·  ·', w / 2, row + 6);
          ctx.fillStyle = '#fff';
          ctx.font = 'bold 30px monospace';
          ctx.fillText(['A', 'B', 'C'][i], 99, row - 3);
          ctx.font = 'bold 21px monospace';
          ctx.fillStyle = ['#ff6f78', '#aacbff', '#ffcc58'][i];
          ctx.fillText(['12 V', 'GND', '5 V'][i], 99, row + 27);
          ctx.font = 'bold 28px monospace';
          ctx.fillStyle = '#fff';
          ctx.fillText('0' + (i + 1), 792, row + 10);
        }
        ctx.fillStyle = '#74808b';
        ctx.fillRect(47, 514, w - 94, 2);
      },
      558,
    ),
  );
  r.setTexture(
    12,
    texture(
      512,
      (ctx) => {
        ctx.fillStyle = '#080d14';
        ctx.fillRect(0, 0, 512, 288);
        ctx.font = 'bold 37px monospace';
        ctx.fillStyle = '#edf0f5';
        ctx.fillText('BXR  /  SERVICE', 22, 49);
        ctx.fillStyle = '#ef2441';
        ctx.fillRect(21, 63, 466, 4);
        ctx.strokeStyle = '#1c3142';
        for (let i = 0; i < 10; i++) {
          ctx.beginPath();
          ctx.moveTo(22, 84 + i * 16);
          ctx.lineTo(490, 84 + i * 16);
          ctx.stroke();
        }
        ctx.strokeStyle = '#68ddf6';
        ctx.lineWidth = 4;
        ctx.beginPath();
        for (let i = 0; i < 460; i++)
          ctx.lineTo(i + 24, 192 - 72 * Math.sin(i * 0.007) - Math.sin(i * 0.307) * 12);
        ctx.stroke();
        ctx.font = 'bold 21px monospace';
        ctx.fillStyle = '#53de98';
        ctx.fillText('SYSTEM ONLINE', 23, 266);
      },
      288,
    ),
  );
  r.setTexture(
    3,
    texture(
      1024,
      (ctx, w, h) => {
        ctx.fillStyle = '#111319';
        ctx.fillRect(0, 0, w, h);
        ctx.save();
        ctx.translate(58, 53);
        ctx.transform(1, 0, -0.155, 1, 0, 0);
        ctx.font = '1000 157px Arial, sans-serif';
        ctx.fillStyle = '#ebedef';
        ctx.fillText('MECHANIC', 21, 140, 753);
        ctx.fillStyle = '#ed1832';
        ctx.fillText('VR', 781, 140, 167);
        ctx.restore();
        ctx.strokeStyle = '#5e6469';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(56, 242);
        ctx.lineTo(260, 242);
        ctx.moveTo(773, 242);
        ctx.lineTo(977, 242);
        ctx.stroke();
        ctx.fillStyle = '#a7a8ab';
        ctx.font = 'bold 28px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('B L O O D    /    W O R K S', 512, 253);
      },
      304,
    ),
  );
  r.setTexture(
    6,
    texture(
      512,
      (ctx) => {
        ctx.fillStyle = '#13161d';
        ctx.fillRect(0, 0, 512, 192);
        ctx.font = 'italic 900 78px Arial, sans-serif';
        ctx.fillStyle = '#ef2431';
        ctx.fillText('BXR', 24, 90);
        ctx.fillStyle = '#edeff3';
        ctx.fillText('12 V', 313, 90);
        ctx.fillStyle = '#8f949e';
        ctx.fillRect(24, 118, 460, 5);
        ctx.font = 'bold 34px monospace';
        ctx.fillText('760 A  /  SEALED', 30, 166);
      },
      192,
    ),
  );
  r.setTexture(
    11,
    texture(
      256,
      (ctx) => {
        ctx.fillStyle = '#202328';
        ctx.fillRect(0, 0, 256, 320);
        ctx.fillStyle = '#ed2539';
        ctx.fillRect(10, 12, 236, 12);
        ctx.font = 'bold 55px monospace';
        ctx.fillStyle = 'white';
        ctx.fillText('B A Y', 50, 104);
        ctx.font = 'italic 900 162px Arial';
        ctx.fillText('01', 26, 263);
      },
      320,
    ),
  );
}

// The scene supplies the actual driver's eye position. Desktop follows a
// fixed downward gaze, while immersive sessions use the tracked head pose.
export function driverLens(cam, m, aspect) {
  const pitch = 0.194;
  cam.indoor = false;
  cam.range = 1;
  cam.yaw = 0;
  cam.pitch = pitch;
  cam.shift = 0;
  cam.lift = 0;
  cam.fov = clamp(1.055 / Math.min(1, aspect / 1.47), 1.055, 1.68);
  cam.at[0] = m[32];
  cam.at[1] = m[33] - Math.sin(pitch);
  cam.at[2] = m[34] - Math.cos(pitch);
}

// A single small dynamic texture per renderer. Text, telltales and the tach
// are all readable through the steering rim without extra geometry.
export function cluster(r, m, s, now = performance.now()) {
  if (now < (r.nextCluster ?? 0) && !m[13]) return;
  if (m[13] && m[13] === r.clusterDone && r.clusterCar === s.vehicle) return;
  r.nextCluster = now + 77;
  r.clusterDone = m[13];
  r.clusterCar = s.vehicle;
  const width = 512,
    h = 192;
  const canvas = (r.instruments ??= texture(width, () => {}, h));
  const g = canvas.getContext('2d');
  g.fillStyle = '#090b0e';
  g.fillRect(0, 0, width, h);
  const color = s.car.electric ? '#52e0ff' : '#ff3348',
    rpm = m[0] / m[9];
  g.textAlign = 'center';
  const change = m[13] ? rows(m) : [];
  if (change.length) {
    // The run is over: show what the repair changed, and what each button does.
    const big = change.length < 4;
    const step = big ? 38 : 35;
    g.font = 'bold 20px sans-serif';
    g.textAlign = 'left';
    g.fillStyle = '#9fb0c4';
    g.fillText('CAME IN', 224, 27);
    g.fillText('NOW', 392, 27);
    change.slice(0, 4).forEach(([name, a, b, good], i) => {
      const y = 63 + i * step;
      g.font = 'bold 25px sans-serif';
      g.fillStyle = '#dbe5f0';
      g.fillText(name, 16, y, 200);
      g.font = 'bold 29px sans-serif';
      g.fillStyle = '#ff7e86';
      g.fillText(a, 224, y, 156);
      g.fillStyle = good ? '#5dffa9' : '#ffffff';
      g.fillText(b, 392, y, 112);
    });
    if (big) {
      g.font = 'bold 19px sans-serif';
      g.fillStyle = '#24d27a';
      g.fillText('GREEN  Roll home', 16, 182);
      g.fillStyle = '#ffb53b';
      g.textAlign = 'right';
      g.fillText('AMBER  Run again', 496, 182);
    }
    return r.setTexture(30, canvas);
  }
  g.fillStyle = '#d9edf9';
  g.font = 'bold 15px monospace';
  const gap = m[282] - m[5];
  if (m[270] && m[28]) {
    // The car as it came in, somewhere ahead or already in the mirror.
    g.fillStyle = m[285] || gap < 0 ? '#5dffa9' : '#ff9aa1';
    g.fillText(
      m[285] || gap < 0
        ? 'OLD CAR   ' + Math.abs(gap).toFixed(0) + ' m BEHIND'
        : 'OLD CAR   ' + gap.toFixed(0) + ' m AHEAD',
      width / 2,
      24,
      380,
    );
  } else g.fillText(s.car.make.toUpperCase() + '   /   ' + s.car.name.toUpperCase(), width / 2, 24, 380);
  const count = 38;
  for (let i = 0; i < count; i++) {
    const edge = i > count * 0.846;
    g.fillStyle = i / count <= rpm ? (edge ? '#ff1735' : '#e5f4ff') : edge ? '#692331' : '#313441';
    g.fillRect(28 + i * 12.05, 38, 9, 17);
  }
  g.font = 'bold 70px sans-serif';
  g.fillStyle = '#ffffff';
  g.fillText(String(Math.round(m[3])).padStart(3, '0'), 256, 125);
  g.font = 'bold 17px monospace';
  g.fillStyle = '#afb8c4';
  g.fillText('KM/H', 256, 151);
  g.fillText('GEAR', 87, 151);
  g.fillText('GATES', 424, 151);
  g.fillStyle = color;
  g.font = 'bold 52px sans-serif';
  g.fillText(m[12], 87, 121);
  g.fillStyle = m[10] >= 4 ? '#53efba' : '#eff6ff';
  g.font = 'bold 42px sans-serif';
  g.fillText(m[10] + '/6', 424, 121);
  g.fillStyle = '#292c37';
  g.fillRect(37, 167, 438, 11);
  if (m[11] < 6) {
    g.fillStyle = '#3aceab';
    g.fillRect(37 + 438 * (0.353 + m[14] * 0.078), 167, 438 * 0.294, 11);
  }
  g.fillStyle = '#fff';
  g.fillRect(33 + 438 * (0.5 + m[4] * 0.078), 163, 8, 19);
  r.setTexture(30, canvas);
}
