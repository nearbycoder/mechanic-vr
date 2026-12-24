import { Camera, filmFrame, rendererFor, clamp } from './graphics.js';
import { Simulation } from './simulation.js';
import { partId } from '../content/parts.mjs';
import { toolId } from '../content/tools.mjs';

// Project the sills, roof, open lid, tires and crankcase into the actual
// viewport. A rectangular bounding box alone leaves bikes tiny and crops the
// nearer bumper of the longer trucks when turning through a diagonal.
function fit(cam, car, aspect, hood, spread, zoom) {
  const sy = Math.sin(cam.yaw),
    cy = Math.cos(cam.yaw),
    sp = Math.sin(cam.pitch),
    cp = Math.cos(cam.pitch);
  const width = car.width * 0.0005,
    length = car.length * 0.0005,
    height = car.height * 0.001;
  const y = height * 0.523 + 0.319 * spread;
  cam.at = [0, y, 0];
  const pts = [];
  function point(wx, wy, wz) {
    const h = wy - y,
      z = wx * sy + wz * cy;
    pts.push([cy * wx - sy * wz, cp * h - sp * z, cp * z + sp * h]);
  }
  const axle = car.base * 0.0005;
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      const wide = sx * width;
      const end = sz * length;
      point(wide * (car.bike ? 0.2 : 1), height * 0.18 + 0.31 * spread, end);
      point(wide * (car.bike ? 0.26 : 0.93), height * 0.65, end);
      point(wide * 0.78, height * 0.979, end * 0.4);
      point((car.bike ? 0 : wide) + sx * spread * 1.32, 0.4 * spread, sz * axle);
      point((car.bike ? 0 : wide) + sx * spread * 1.32, 0.4 * spread + car.radius * 0.002, sz * axle);
    }
  if (hood > 0)
    for (const side of [-1, 1])
      point(width * side * 0.75, height * 0.66 + length * 0.615 * hood, length * (car.mid ? -0.62 : 0.58));
  if (spread > 0.001) point(0, height + spread * 1.234, axle * (car.mid ? -1 : 1));
  const t = Math.tan(cam.fov / 2);
  let x0, x1, y0, y1;
  function bounds(r) {
    const d = cam.distance(r);
    x0 = y0 = 1e4;
    x1 = y1 = -1e4;
    for (const [wx, wy, wz] of pts) {
      const scale = d / (r * t * Math.max(0.01, d - wz));
      const x = (wx * scale) / aspect,
        y = wy * scale;
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
    }
  }
  let lo = 1,
    hi = 13;
  for (let i = 0; i < 11; i++) {
    const mid = (lo + hi) * 0.5;
    bounds(mid);
    if (x1 - x0 > 1.81 || y1 - y0 > 1.557) lo = mid;
    else hi = mid;
  }
  bounds(hi);
  cam.range = hi * zoom;
  cam.shift = -(x0 + x1) * 0.5;
  cam.lift = 0.112 - (y0 + y1) * 0.5;
}

// Render on demand. No permanent animation loop or storage while browsing.
export async function showroom(canvas, reduce) {
  const [sim, r] = await Promise.all([Simulation.load(), rendererFor(canvas)]);
  const cam = new Camera(),
    box = canvas.parentNode;
  const run = (...p) => sim.require(...p);
  let visible = false,
    vehicle,
    expanded = false,
    opened = false,
    zoom = 1,
    touch = null;
  let request = 0,
    prior = 0,
    until = 0;
  const schedule = (ms = 0) => {
    until = Math.max(until, performance.now() + ms);
    if (visible && !request) request = requestAnimationFrame(frame);
  };
  function frame(now) {
    request = 0;
    if (!visible || !vehicle) return;
    const dt = clamp((now - prior) * 0.001, 0.012, 0.064);
    prior = now;
    const scale = Math.min(1.8, devicePixelRatio, 1460 / Math.max(box.clientWidth, 1));
    const w = Math.round(box.clientWidth * scale),
      h = Math.round(box.clientHeight * scale);
    if (w < 1 || h < 1) return;
    if (w !== canvas.width || h !== canvas.height) {
      canvas.width = w;
      canvas.height = h;
    }
    const v = vehicle;
    const aspect = w / h;
    const spread = sim.meter[47] || 0;
    cam.fov = 2 * Math.atan(0.371 / Math.min(1, aspect / 1.55));
    fit(cam, v, aspect, !expanded && opened ? sim.meter[46] : 0, spread, zoom);
    cam.pitch = Math.max(cam.pitch, Math.asin(clamp((0.065 - cam.at[1]) / cam.range, -1, 1)));
    filmFrame(sim, r, cam, now * 0.001, dt);
    sim.observe();
    if (
      now < until ||
      Math.abs(spread - sim.meter[47]) > 0.001 ||
      Math.abs(sim.meter[46] - Number(opened)) > 0.001
    )
      schedule();
  }
  function select(v) {
    if (sim.s.active) run('ABANDON');
    vehicle = v;
    expanded = opened = false;
    zoom = 1;
    run('OPTIONS', reduce.matches ? 5 : 1);
    run('ACCEPT', 1, v.id);
    cam.yaw = v.bike ? 1.018 : 0.779;
    cam.pitch = v.height > 1600 ? 0.261 : 0.206;
    schedule(640);
  }
  function paint(id) {
    run('PAINT', id);
    run('SELECT', partId.finish);
    run('TOOL', toolId.sander);
    run('FIX');
    run('TOOL', toolId.spray);
    run('FIX');
    run('TOOL', 0);
    schedule();
  }
  function show(key, active) {
    if (key === 'open' && !vehicle.bike) {
      run('SELECT', partId.hood);
      run(active ? 'PULL' : 'SEAT');
      opened = active;
      cam.yaw = vehicle.mid ? 2.52 : 0.61;
      cam.pitch = 0.413;
    } else if (key === 'explode') {
      expanded = active;
      run('VIEW', active ? 4 : 0);
      cam.pitch = active ? 0.345 : 0.201;
    }
    schedule(822);
  }
  function orbit(dx, dy) {
    cam.yaw -= dx * 0.009;
    cam.pitch = clamp(cam.pitch + dy * 0.006, -0.11, 1.28);
    schedule();
  }
  canvas.addEventListener('keydown', (e) => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', '+', '-'].includes(e.key)) return;
    e.preventDefault();
    if (e.key === '+' || e.key === '-') zoom = clamp(zoom * (e.key === '+' ? 0.9 : 1.1), 0.61, 1.22);
    orbit(
      e.key === 'ArrowLeft' ? -18 : e.key === 'ArrowRight' ? 18 : 0,
      e.key === 'ArrowDown' ? -20 : e.key === 'ArrowUp' ? 20 : 0,
    );
  });
  canvas.addEventListener('pointerdown', (e) => {
    if (touch || e.button !== 0) return;
    canvas.setPointerCapture(e.pointerId);
    touch = e;
  });
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerId !== touch?.pointerId) return;
    orbit(e.clientX - touch.clientX, e.clientY - touch.clientY);
    touch = e;
  });
  canvas.addEventListener('lostpointercapture', () => {
    touch = null;
  });
  new ResizeObserver(() => schedule()).observe(box);
  reduce.addEventListener('change', () => {
    run('OPTIONS', reduce.matches ? 5 : 1);
    schedule();
  });
  return {
    select,
    paint,
    show,
    setVisible(value) {
      visible = value;
      if (value) schedule(632);
    },
  };
}
