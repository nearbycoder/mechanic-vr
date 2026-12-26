import { Simulation } from './simulation.js';
import { Workshop } from './controller.js';
import { rendererFor, meterFace, yardDecals, loadCourse, cluster, bodyDecals } from './graphics.js';
import { updateInstruments } from './bench.js';
import { wrenchPanel } from './turn.js';
import { reading, toolId, leads } from './jobs.js';
import { Display, byId } from './display.js';
import { Director } from './view.js';
import { GarageAudio } from './sound.js';
import { FlatInput } from './flat.js';
import { nextScale, remember, remembered } from './pace.js';
import { supportedModes } from '../vendor/blood-xr/host/xr/session.js';
import { IN_DT, IN_TIME, IN_BEAT, NO_BEAT } from '../vendor/blood-xr/host/abi.js';

const canvas = byId('world');
const loading = byId('loading');
const progress = (msg) => (byId('load-message').textContent = msg);
const fail = (error) => {
  console.error(error);
  loading.hidden = false;
  progress(error.message || 'The workshop could not start. Reload the page.');
  loading.querySelector('.track').hidden = true;
  loading.querySelector('a').hidden = false;
};
async function boot() {
  const [sim, r] = await Promise.all([Simulation.load(), rendererFor(canvas)]);
  progress('Setting up Bay 01');
  let display, headset, audio, control, dir, headsetModule;
  let autoScale = remembered(),
    quickest = Infinity,
    lastMeasure = 0,
    frames = 0,
    alive = true,
    request = 0,
    saveAt = 0,
    checkDayAt = 0,
    last = 0;
  const app = new Workshop(sim, {
    update: (a, reset) => {
      bodyDecals(r, a.preview?.car ?? a.s.car);
      if (a.s.view === 12) yardDecals(r);
      if (a.page === 'course') loadCourse(r, a.course);
      if (a.s.view === 7) loadCourse(r, a.course);
      display.update(a, reset);
      if (a.s.tool === toolId.meter) {
        const value =
          a.page === 'wiring'
            ? leads[a.lead]
            : a.s.part.test === toolId.meter && a.s.current.known === 1
              ? reading(a.s).split(' · ')[0]
              : '––.– V';
        meterFace(r, value);
      }
      headset?.invalidate(reset);
    },
    volume: (n) => audio.set(n),
    order: (announce) => audio.order(announce),
    caption: (text) => {
      const caption = byId('pit-caption');
      caption.querySelector('span').textContent = text;
      caption.hidden = !text;
      headset?.invalidate(false);
    },
    quality: (n) => {
      autoScale = 1;
      remember(1);
      headset?.quality.use(n, sim.x.targetHz);
    },
    message: (txt, tone) => {
      display?.message(txt, tone);
      headset?.invalidate(false);
    },
    stroke: (w) => display?.progress(w),
    feedback: (event, tool, ms) => {
      audio.play(event, tool, ms);
      if (event === 'pawl') return pulse(0.147, 13);
      if (event === 'detent') return pulse(0.89, 61);
      // These carry a touch of their own, matched to what the metal does.
      if (!['park', 'drive', 'key', 'strain', 'break', 'cash', 'seat', 'hood'].includes(event))
        pulse(
          event === 'ok' ? 0.27 : event === 'error' ? 0.55 : tool === 2 ? 0.91 : 0.36,
          event === 'error' ? 115 : tool === 2 ? 144 : 43,
        );
    },
    pulse,
    action,
    speak: (id) => audio.speak(id),
    hush: () => audio.hush(),
    speaking: () => audio.speaking(),
    lesson: (op) => {
      if (headset) headset.lesson(op);
      else {
        app.saves.prefs.trained = false;
        app.save();
        app.message('The lesson starts when you enter VR.');
      }
    },
  });
  function pulse(value, ms) {
    if (headset) headset.pulse(value, ms);
    else if (
      navigator.vibrate &&
      navigator.userActivation?.hasBeenActive &&
      matchMedia('(pointer:coarse)').matches
    )
      navigator.vibrate(Math.round(ms * 0.44));
  }
  display = new Display(app);
  audio = new GarageAudio(app);
  dir = new Director(app);
  control = new FlatInput(app, display, dir, (e) => {
    // A first press on mute must never start a sound before the click.
    if (audio.volume && e.target.closest?.('[data-do="mute"]')) return;
    audio.unlock();
  });
  const { s, x } = sim;
  function resize() {
    const preset = app.saves.prefs.quality;
    const dpr = Math.min(devicePixelRatio || 1, [1.45, 1, 1.32, 1.7][preset]);
    const budget = [2060000, 970000, 1820000, 2950000][preset];
    const density =
      Math.min(dpr, Math.sqrt(budget / (innerWidth * innerHeight))) * (preset === 0 ? autoScale : 1);
    const w = Math.max(2, Math.round(innerWidth * density)),
      h = Math.max(2, Math.round(innerHeight * density));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
  }
  function adapt(now, took) {
    frames++;
    quickest = Math.min(quickest, took);
    if (now - lastMeasure >= 2300) {
      const fps = (frames * 1000) / (now - lastMeasure);
      if (lastMeasure && frames > 1 && app.saves.prefs.quality === 0) {
        autoScale = nextScale(autoScale, fps, quickest);
        remember(autoScale);
      }
      lastMeasure = now;
      frames = 0;
      quickest = Infinity;
    }
  }
  function warning(text) {
    byId('vr-reason').textContent = text;
    byId('vr-info').showModal();
  }
  function leaveXR() {
    audio.pause(true);
    headset?.close();
    headset = undefined;
    app.xr = false;
    x.input.fill(0);
    app.cancelStroke();
    display.hud.hidden = false;
    last = 0;
    dir.first = true;
    app.aim('view');
    audio.pause(document.hidden || !document.hasFocus());
    app.redraw();
    if (alive) request = requestAnimationFrame(flat);
  }
  async function enter() {
    if (headset || app.xr) return;
    if (!navigator.xr) {
      warning(
        'Open the same page in a WebXR browser on a headset for immersive mode. You can play the full workshop here with touch, a mouse or a keyboard.',
      );
      return;
    }
    try {
      const module = headsetModule || (await import('./headset.js'));
      app.xr = true;
      audio.pause(true);
      cancelAnimationFrame(request);
      control.releaseAll();
      app.cancelStroke();
      app.save();
      const device = await module.startHeadset({
        app,
        r,
        onEnd: leaveXR,
        step: advance,
        fail,
        onVisibility: (visible) => audio.pause(!visible),
      });
      if (!app.xr) return;
      headset = device;
      display.hud.hidden = true;
      app.station(0);
      device.ready();
      audio.pause(!device.xr.visible);
    } catch (error) {
      leaveXR();
      warning(error.message + ' You can continue in the browser.');
    }
  }
  async function action(op) {
    try {
      if (op === 'home') {
        if (headset) await headset.xr.end();
        location.href = './';
        return;
      }
      if (op === 'expand') {
        if (document.fullscreenElement) await document.exitFullscreen();
        else if (document.documentElement.requestFullscreen)
          await document.documentElement.requestFullscreen();
        else app.message('Use the browser’s fullscreen control.');
      }
      if (op === 'enterVR') await enter();
      if (op === 'exitVR') await headset?.xr.end();
      if (op === 'export') {
        const url = URL.createObjectURL(new Blob([app.saves.export()], { type: 'application/json' }));
        const a = document.createElement('a');
        a.href = url;
        a.download = 'mechanic-vr-day-' + s.day + '.json';
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 2000);
      }
      if (op === 'import') byId('restore').click();
    } catch (error) {
      app.message(error.message, 'error');
    }
  }
  byId('restore').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      if (file.size > 200000) throw Error('Choose a Mechanic VR save.');
      const raw = await file.text();
      if (confirm('Replace the current shop with the saved shop in this file?')) {
        app.restoreShop(raw);
      }
    } catch (error) {
      app.message(error.message, 'error');
    }
  });
  function advance(now, dt) {
    if (now >= checkDayAt) {
      app.refreshDay();
      checkDayAt = now + 10000;
    }
    app.progress(now);
    x.input[IN_TIME] = now / 1000;
    x.input[IN_DT] = dt;
    x.input[IN_BEAT] = NO_BEAT;
    const before = s.seconds;
    x.frame();
    x.sync(r);
    const changed = sim.observe();
    app.feedback();
    if (changed) {
      if (s.view === 6 || s.view === 7) app.handleResult();
      if (s.limit && s.seconds !== before) app.redraw();
    }
    if (s.active && now - saveAt > 7500) {
      app.save();
      saveAt = now;
    }
    audio.frame(dir.cam, headset?.coach.lesson);
    if (s.view === 7 && s.settings & 2048 && !(app.xr && s.settings & 128)) cluster(r, sim.meter, s, now);
    if (s.view === 6 || s.view === 7) display.readings(r, now);
    updateInstruments(r, sim, display, now);
    if (app.xr && app.stroke?.bolt < 6) wrenchPanel(r, app);
    display.performance(now, r);
    r.begin(x);
  }
  function flat(now) {
    if (app.xr || !alive) return;
    if (document.hidden) {
      last = 0;
      return;
    }
    const took = last ? now - last : 0;
    const dt = Math.max(0, Math.min(0.1, took / 1000));
    last = now;
    try {
      resize();
      control.step(dt);
      dir.update(dt);
      dir.cam.write(x.input, canvas.width / canvas.height, now / 1000, dt);
      advance(now, dt);
      r.drawFlat(x);
      display.targets(dir.cam, sim.meter);
      if (took) adapt(now, took);
      request = requestAnimationFrame(flat);
    } catch (error) {
      alive = false;
      audio.pause(true);
      fail(error);
    }
  }
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    app.save();
    alive = false;
    audio.pause(true);
    progress('Graphics paused. Restoring the workshop…');
    loading.hidden = false;
  });
  canvas.addEventListener('webglcontextrestored', () => location.reload());
  function focus() {
    if (!app.xr && alive) audio.pause(document.hidden || !document.hasFocus());
  }
  window.addEventListener('blur', () => {
    if (!app.xr) audio.pause(true);
  });
  window.addEventListener('focus', focus);
  window.addEventListener('pageshow', focus);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) app.refreshDay();
    app.save();
    if (!app.xr) {
      cancelAnimationFrame(request);
      last = 0;
      focus();
      control.releaseAll();
      if (!document.hidden && alive) request = requestAnimationFrame(flat);
    }
  });
  window.addEventListener('pagehide', () => {
    app.save();
    audio.pause(true);
  });
  const query = new URLSearchParams(location.search);
  app.init(query);
  if (query.has('lesson')) app.saves.prefs.trained = false;
  sim.observe();
  display.hud.hidden = true;
  resize();
  dir.update(0);
  dir.cam.write(x.input, canvas.width / canvas.height, 0, 0);
  advance(0, 0);
  await r.ready();
  dir.first = true;
  app.aim(s.focus ? 'part' : 'default');
  loading.hidden = true;
  display.hud.hidden = false;
  dir.size = '';
  flat(performance.now());
  if ('serviceWorker' in navigator) {
    const register = () => navigator.serviceWorker.register('./game-worker.js', { updateViaCache: 'none' });
    register().catch(() => {
      if (navigator.onLine) setTimeout(() => register().catch(() => {}), 1000);
    });
  }
  supportedModes()
    .then(({ vr }) => {
      if (!vr) return;
      byId('enterVR').classList.add('supported');
      import('./headset.js')
        .then((module) => {
          headsetModule = module;
        })
        .catch(() => {});
    })
    .catch(() => {});
}
boot().catch(fail);
