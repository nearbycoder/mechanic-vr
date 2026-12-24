// Films the game from inside an emulated headset, played by the test robot.
//   node tools/film.mjs battery      one shot: .work/reel/battery/%04d.jpg and .wav
//   node tools/film.mjs --edit       cuts the reel for the website
// Picture and sound share one virtual clock. The sound is the game's own mix,
// rendered offline frame by frame, so nothing is dubbed on afterwards.
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { chromiumTest } from '../tests/chrome.mjs';
import { start } from '../tests/emulator.mjs';
import { robot } from '../tests/robot.mjs';
import { partId } from '../content/parts.mjs';

const reel = '.work/reel';
const [W, H, FPS] = [1600, 900, 30];

const studio = `{
  let now = performance.now(), queue = [], frame = 0;
  performance.now = () => now;
  window.requestAnimationFrame = (fn) => queue.push(fn);
  let drawn = true;
  const gl = WebGL2RenderingContext.prototype;
  for (const name of ['drawElementsInstanced', 'drawElements', 'drawArrays', 'drawArraysInstanced']) {
    const draw = gl[name];
    gl[name] = function (...args) { drawn = true; return draw.apply(this, args); };
  }
  const Offline = window.OfflineAudioContext;
  window.AudioContext = class extends Offline {
    constructor() { super(2, 48000 * 150, 48000); window.film.sound = this; }
    get state() { return 'running'; }
    resume() { return Promise.resolve(); }
    suspend() { return Promise.resolve(); }
    begin() { const p = super.suspend(0); this.tape = this.startRendering(); return p; }
    async until(t) { const p = super.suspend(t); super.resume(); await p; }
    finish() { super.resume(); return this.tape; }
  };
  const film = (window.film = { on: false, shots: [], marks: [], time: 0 });
  const turn = () => new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); });
  film.mark = (name) => film.marks.push([name, +(film.shots.length / ${FPS}).toFixed(2)]);
  (async () => {
    for (;;) {
      await turn();
      if (!queue.length) continue;
      const work = queue;
      queue = [];
      if (drawn) now += 1000 / 60;
      drawn = false;
      for (const fn of work) fn(now);
      // The emulator now and then skips a picture. Time waits for it.
      if (!drawn) continue;
      frame++;
      const c = film.sound;
      if (c && film.on) {
        if (!c.tape) await c.begin();
        film.time += 1 / 60;
        // Before any wait: the browser clears the picture once it is shown.
        if (frame % 2) film.shots.push(film.eye.toDataURL('image/jpeg', 0.95).split(',')[1]);
        await c.until(film.time);
      }
    }
  })();
}`;

/** People ease in and out of a reach, and turn their head before they do. */
const manners = () => {
  const ease = (t) => t * t * t * (t * (6 * t - 15) + 10);
  const { look } = bot;
  bot.look = async function (p) {
    const q = headset.quaternion;
    const a = [q.x, q.y, q.z, q.w];
    const { frames } = this;
    this.frames = async () => {};
    await look.call(this, p);
    this.frames = frames;
    let b = [q.x, q.y, q.z, q.w];
    const dot = a.reduce((n, v, i) => n + v * b[i], 0);
    if (dot < 0) b = b.map((v) => -v);
    const n = Math.round(6 + 34 * Math.min(1, 2 * Math.acos(Math.min(1, Math.abs(dot)))));
    for (let i = 1; i <= n; i++) {
      const v = a.map((x, k) => x + (b[k] - x) * ease(i / n));
      const l = Math.hypot(...v);
      q.set(...v.map((x) => x / l));
      await this.frames();
    }
  };
  const { act } = bot;
  bot.act = async function () {
    const { id } = coach;
    // A whole panel takes longer than the shot.
    await act.call(this).catch((e) => {
      if (!id.startsWith('body')) throw e;
    });
    if (id === 'seat') for (const h of [0, 1]) await this.rest(h);
  };
  bot.move = async function (h, goal, { from = () => this.palm(h), steps = 10, slack = 0.006 } = {}) {
    const hand = this.hands[h];
    for (let round = 0; round < 6; round++) {
      const want = typeof goal === 'function' ? goal() : goal;
      const [a, b] = [this.room(want), this.room(from())];
      const step = a.map((v, i) => v - b[i]);
      const far = Math.hypot(...step);
      if (far < slack) return;
      const p = [hand.position.x, hand.position.y, hand.position.z];
      const long = far > 0.07;
      const n = long
        ? Math.ceil(16 + far * 46)
        : Math.max(1, Math.min(round ? 3 : steps, Math.ceil(far / 0.012)));
      for (let i = 1; i <= n; i++) {
        const t = long ? ease(i / n) : i / n;
        hand.position.set(...p.map((v, k) => v + step[k] * t));
        await this.frames();
      }
      if (long) await this.frames(2);
    }
  };
};

const order = async ([vehicle, part, coached]) => {
  if (coach.lesson) coach.end();
  coach.prefs.coach = coached;
  app.saves.select(true);
  if (app.s.active) app.run('ABANDON');
  app.run('OPTIONS', app.s.settings | 1);
  app.run('ACCEPT', 1, vehicle);
  if (part >= 0) app.run('CUSTOM_FAULT', part);
  app.past.sync();
  app.past.worsen();
  app.page = 'service';
  app.guide(true);
  app.station(2, 0);
  await bot.frames(70);
};
/** Do the order by command as far as one of these steps. */
const skip = async (stops) => {
  const { sim, s } = app;
  const own = ['TEST', 'LIFT', 'REMOVE', 'PULL', 'SEAT', 'TIGHTEN', 'REPLACE'];
  for (let i = 0; i < 200 && !stops.includes(s.nextStep); i++) {
    const step = s.nextStep;
    sim.run('ASSIST', 1);
    if (step === 'SCAN') (sim.run('TOOL', 8), sim.run('SCAN'));
    else {
      sim.run('SELECT', s.targetPart);
      sim.run('ASSIST', 1);
      if (step === 'REPLACE') sim.run('BUY', s.selected);
      sim.run(own.includes(step) ? step : 'FIX', step === 'LIFT' ? 2 : s.nextBolt);
    }
    app.redraw();
  }
  app.page = 'service';
  app.guide(true);
  app.station(2, app.s.view);
  await bot.frames(70);
};
/** Follow the instructor, on film from the first of these cards to the last. */
const follow = async ([from, to, limit]) => {
  for (let i = 0; i < (limit || 60); i++) {
    if (coach.id === from) film.on = true;
    if (coach.id === to) break;
    film.mark(coach.id);
    await bot.act();
    await bot.frames(3);
  }
  await bot.frames(70);
};
const drive = async () => {
  app.sim.run('TOOL', 15);
  app.sim.run('DYNO');
  for (let k = 0; k < 900 && !app.s.verified; k++) {
    app.setLever(72);
    await bot.frames();
  }
  app.act('park');
  await bot.frames(30);
  app.act('drive:0');
  await bot.frames(80);
  const [x, y, z] = bot.head;
  await bot.look([x, y - 0.1, z - 1]);
  await bot.move(0, [x - 0.2, y - 0.52, z - 0.3]);
  film.on = true;
  film.mark('race');
  await bot.race(bot.target);
  film.mark('result');
  await bot.look([x + 0.02, y - 0.2, z - 1]);
  await bot.frames(260);
};

const shots = {
  battery: [
    'quest3',
    (run) => [run(order, [0, partId.battery, true]), () => run(follow, ['key.listen', 'dyno.go'])],
  ],
  coolant: [
    'quest3',
    (run) => [
      run(order, [0, partId.coolant, true]),
      () => run(skip, ['PULL']),
      () => run(follow, ['fluid.in', 'key.again', 30]),
    ],
  ],
  probes: [
    'quest3',
    (run) => [
      run(order, [0, partId.fuse, true]),
      () => run((cmd) => app.act(cmd), 'meter:' + partId.fuse),
      () => run((n) => bot.frames(n), 60),
      () => run(follow, ['meter.dial', 'meter.done', 12]),
    ],
  ],
  paint: [
    'quest3',
    (run) => [
      run(order, [1, partId.finish, true]),
      () => run(skip, ['SPRAY']),
      () => run(() => app.run('PAINT', 5)),
      () => run(() => bot.rest(0)),
      () => run(follow, ['body.take', 'none', 2]),
    ],
  ],
  drive: [
    'quest3',
    (run) => [
      run(order, [0, partId.battery, true]),
      () => run(skip, ['DYNO', 'FINISH', 'DRIVE']),
      () => run(drive),
    ],
  ],
};

async function shoot(name) {
  const [device, script] = shots[name];
  const dir = `${reel}/${name}`;
  mkdirSync(dir, { recursive: true });
  await chromiumTest(
    async ({ page, url }) => {
      await page.addInitScript({
        content:
          studio +
          start(device) +
          'headset.stereoEnabled=false;headset.fovy=1.22;localStorage.setItem("film","1");',
      });
      await page.goto(url + 'play.html?mode=free');
      await page.locator('#loading').waitFor({ state: 'hidden', timeout: 60000 });
      await page.evaluate(async () => {
        const { Coach } = await import('./web/coach.js');
        const { step } = Coach.prototype;
        Coach.prototype.step = function (...args) {
          Object.assign(window, { coach: this, app: this.app, work: this.work });
          return step.apply(this, args);
        };
      });
      await page.click('#enterVR');
      await page.waitForFunction(() => window.coach && app.sim.meter[161] === 1);
      await page.evaluate(robot);
      await page.evaluate(manners);
      await page.evaluate(() => {
        film.eye = document.querySelector('canvas');
        // The edit lays the instructor's lines, so no cut lands inside one.
        app.hooks.speak = () => {};
        app.hooks.speaking = () => false;
      });
      page.setDefaultTimeout(110000);
      const run = (fn, arg) => page.evaluate(fn, arg);
      const [first, ...rest] = script(run);
      await first;
      for (const next of rest) await next();
      const { marks, count, time } = await run(() => {
        film.on = false;
        return { marks: film.marks, count: film.shots.length, time: film.time };
      });
      for (let i = 0; i < count; i += 60)
        for (const [k, jpg] of (await run((i) => film.shots.slice(i, i + 60), i)).entries())
          writeFileSync(`${dir}/${String(i + k).padStart(4, '0')}.jpg`, Buffer.from(jpg, 'base64'));
      // Interleave the rendered tape as 16-bit samples.
      const parts = Math.ceil(time / 10);
      await run(async () => (film.tape = await film.sound.finish()));
      const pcm = [];
      for (let k = 0; k < parts; k++)
        pcm.push(
          Buffer.from(
            await run((k) => {
              const n = 480000,
                [l, r] = [0, 1].map((c) => film.tape.getChannelData(c).subarray(k * n, k * n + n));
              const out = new Int16Array(l.length * 2);
              for (let i = 0; i < l.length; i++) {
                out[2 * i] = Math.max(-1, Math.min(1, l[i])) * 32767;
                out[2 * i + 1] = Math.max(-1, Math.min(1, r[i])) * 32767;
              }
              let text = '';
              const bytes = new Uint8Array(out.buffer);
              for (let i = 0; i < bytes.length; i += 32768)
                text += String.fromCharCode(...bytes.subarray(i, i + 32768));
              return btoa(text);
            }, k),
            'base64',
          ),
        );
      writeFileSync(`${reel}/${name}.pcm`, Buffer.concat(pcm));
      execFileSync('ffmpeg', [
        ...['-loglevel', 'error', '-y', '-f', 's16le', '-ar', '48000', '-ac', '2'],
        ...['-i', `${reel}/${name}.pcm`, `${reel}/${name}.wav`],
      ]);
      writeFileSync(`${reel}/${name}.json`, JSON.stringify(marks));
      console.log(name, count, 'frames', time.toFixed(1) + ' s', marks.map((m) => m.join('@')).join(' '));
    },
    { viewport: { width: W, height: H } },
  );
}

// [clip, from, to] in seconds. Exterior clips come from tools/capture.mjs.
const cuts = [
  ['arrival', 0.1, 2.7],
  ['battery', 0.3, 3.7],
  ['battery', 7.3, 10.3],
  ['battery', 17.0, 19.9],
  ['battery', 21.5, 24.0],
  ['battery', 25.7, 28.1],
  ['battery', 34.1, 36.7],
  ['probes', 6.3, 9.3],
  ['coolant', 5.2, 9.4],
  ['paint', 2.3, 6.2],
  ['battery', 39.2, 43.0],
  ['rollers', 0.2, 2.6],
  ['drive', 1.6, 8.2],
  ['drive', 12.5, 16.7],
];
// Recorded lines over the picture: [line, cut it starts in, seconds into it].
const speech = [
  ['key.listen', 0, 0.5],
  ['key.again', 9, 2.7],
  ['drive.done', 13, 0.5, 3.1],
];
/** Exteriors have no headset mix. These are the same recordings the game plays. */
const beds = { arrival: ['garage', 0, 0.1], rollers: ['motor', 5.5, 0.55] };

function edit() {
  const starts = [];
  let at = 0;
  for (const [, from, to] of cuts) {
    starts.push(at);
    at += to - from;
  }
  const args = ['-loglevel', 'error', '-y'],
    graph = [];
  let input = 0;
  for (const [i, [clip, from, to]] of cuts.entries()) {
    const first = Math.round(from * FPS),
      frames = Math.round((to - from) * FPS);
    args.push('-framerate', String(FPS), '-start_number', String(first), '-i', `${reel}/${clip}/%04d.jpg`);
    graph.push(`[${input++}:v]trim=end_frame=${frames},setpts=PTS-STARTPTS,format=yuvj420p,setsar=1[v${i}]`);
    const bed = beds[clip];
    args.push('-i', bed ? `public/audio/${bed[0]}.mp3` : `${reel}/${clip}.wav`);
    const start = bed ? bed[1] : from;
    const long = to - from;
    graph.push(
      `[${input++}:a]atrim=start=${start}:duration=${long},asetpts=PTS-STARTPTS,aresample=48000,` +
        `aformat=channel_layouts=stereo,volume=${bed ? bed[2] : 1.5},afade=t=in:d=0.04,` +
        `afade=t=out:st=${long - 0.06}:d=0.06[a${i}]`,
    );
  }
  graph.push(cuts.map((_, i) => `[v${i}][a${i}]`).join('') + `concat=n=${cuts.length}:v=1:a=1[v][mix]`);
  for (const [i, [line, cut, late, long = 20]] of speech.entries()) {
    args.push('-i', `public/audio/voice/${line}.mp3`);
    graph.push(
      `[${input++}:a]atrim=end=${long},aresample=48000,aformat=channel_layouts=stereo,volume=1.25,` +
        `adelay=${Math.round((starts[cut] + late) * 1000)}:all=1[s${i}]`,
    );
  }
  graph.push(
    speech.map((_, i) => `[s${i}]`).join('') + `amix=inputs=${speech.length}:normalize=0,asplit[voice][key]`,
  );
  // The shop drops back while the instructor talks.
  graph.push('[mix][key]sidechaincompress=threshold=0.02:ratio=5:attack=30:release=350[low]');
  graph.push(
    `[low][voice]amix=inputs=2:normalize=0,loudnorm=I=-17:TP=-1.5:LRA=11,aresample=48000,` +
      `afade=t=out:st=${(at - 0.8).toFixed(2)}:d=0.8[sound]`,
  );
  graph.push(
    `[v]scale=in_range=full:out_range=limited,format=yuv420p,fade=in:d=0.25,` +
      `fade=out:st=${(at - 0.5).toFixed(2)}:d=0.5[picture]`,
  );
  args.push('-filter_complex', graph.join(';'), '-map', '[picture]', '-map', '[sound]');
  args.push('-c:v', 'libx264', '-preset', 'slow', '-crf', '21', '-threads', '6', '-r', String(FPS));
  args.push('-c:a', 'aac', '-b:a', '160k', '-t', at.toFixed(2), '-movflags', '+faststart');
  execFileSync('ffmpeg', [...args, 'public/media/workshop.mp4'], { stdio: 'inherit' });
  console.log(at.toFixed(1) + ' s', cuts.map(([c], i) => c + '@' + starts[i].toFixed(1)).join(' '));
}

/** Frames of the same takes for the website: [file, clip, second, width]. */
const frames = [
  ['cover', 'battery', 17.35, 1600],
  ['listen', 'battery', 2.0, 928],
  ['wrench', 'battery', 35.35, 928],
  ['trace', 'probes', 8.5, 928],
  ['pour', 'coolant', 7.6, 928],
  ['spray', 'paint', 3.3, 928],
  ['drive', 'drive', 6.35, 928],
];
function stills() {
  for (const [file, clip, second, width] of frames) {
    const n = String(Math.round(second * FPS)).padStart(4, '0');
    execFileSync('ffmpeg', [
      ...['-loglevel', 'error', '-y', '-i', `${reel}/${clip}/${n}.jpg`],
      ...['-vf', `scale=${width}:-2`, '-quality', '88', `public/media/${file}.webp`],
    ]);
  }
}

const names = process.argv.slice(2).filter((n) => shots[n]);
for (const name of names) await shoot(name);
if (process.argv.includes('--edit')) (edit(), stills());
