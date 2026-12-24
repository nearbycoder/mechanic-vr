// The cost of a frame in fixed headset scenes, for comparing two builds.
//   node tools/measure.mjs [label] [shots]     ONLY=bay,v12 runs some scenes
// Draws and triangles are per eye and exact. Times are from this computer, in
// stereo at the pixel count of a Quest 3, and only mean something next to
// another run on the same machine. They are not headset frame rates.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { chromiumTest } from '../tests/chrome.mjs';
import { start } from '../tests/emulator.mjs';
import { board, uncapped } from '../tests/robot.mjs';

const label = process.argv[2] || 'now';
const shots = process.argv[3];
const folder = '.work/measure';
mkdirSync(folder, { recursive: true });
if (shots) mkdirSync(shots, { recursive: true });

// name, vehicle, state of the car, where to look: yaw and pitch in degrees
const scenes = [
  ['bay', 0, 'front', 0, -12],
  ['cart', 0, 'front', -52, -30],
  ['engine', 0, 'hood', 0, -42],
  ['v12', 7, 'hood', 0, -42],
  ['underside', 0, 'under', 0, 25],
  ['electric', 6, 'front', 0, -12],
  ['bike', 5, 'front', 0, -18],
  ['truck', 3, 'front', 20, -8],
  ['dyno', 0, 'dyno', -10, -8],
  ['road', 7, 'road', 0, -4],
  ['yard', 0, 'yard', 0, -6],
  ['second-bay', 0, 'expanded', 40, -6],
];
const rows = {};
await chromiumTest(
  async ({ page, url }) => {
    await page.addInitScript({
      content:
        start('quest3') +
        `headset.stereoEnabled=true;
        window.cost={n:0,ms:0,worst:0};
        { const raf=XRSession.prototype.requestAnimationFrame;
          XRSession.prototype.requestAnimationFrame=function(fn){return raf.call(this,(t,f)=>{const a=performance.now();fn(t,f);const d=performance.now()-a;cost.n++;cost.ms+=d;cost.worst=Math.max(cost.worst,d)})}; }`,
    });
    await page.goto(url + 'play.html?mode=free');
    await page.locator('#loading').waitFor({ state: 'hidden', timeout: 60000 });
    await board(page);
    page.setDefaultTimeout(60000);
    for (const [name, vehicle, kind, yaw, pitch] of scenes) {
      if (process.env.ONLY && !process.env.ONLY.split(',').includes(name)) continue;
      const got = await page.evaluate(
        async ([vehicle, kind, yaw, pitch]) => {
          const r = coach.cards.r;
          const go = (...a) => app.run(...a);
          if (coach.lesson) coach.end();
          if (app.s.view === 7 || app.s.view === 6) app.act('park');
          if (app.s.view === 12) app.view(0);
          app.saves.select(true);
          if (app.s.active) go('ABANDON');
          go('OPTIONS', (app.s.settings & ~(3 << 8)) | 1 | (kind === 'expanded' ? 2 << 8 : 0));
          go('ACCEPT', 1, vehicle);
          app.page = 'service';
          app.saves.prefs.coach = true;
          if (kind === 'hood' || kind === 'under') {
            go('CUSTOM_FAULT', kind === 'hood' ? 2 : 73);
            go('TOOL', 8);
            go('SCAN');
          }
          app.guide(true);
          if (kind === 'hood') {
            go('SELECT', 0);
            go('TOOL', 0);
            go('PULL');
            app.guide(true);
          }
          if (kind === 'under') {
            go('TOOL', 6);
            go('LIFT', 3);
            app.guide(true);
            app.view(3, 1);
          }
          if (kind === 'yard') {
            go('ABANDON');
            app.act('page:lot');
            app.view(12);
          }
          if (kind === 'dyno' || kind === 'road') {
            go('TOOL', 15);
            app.act('dyno');
            app.fuel(75, 0, 0);
          }
          await bot.frames(30);
          if (kind === 'road') {
            for (let i = 0; i < 400 && !app.s.verified; i++) {
              app.fuel(75, 0, 0);
              await bot.frames();
            }
            app.act('park');
            app.act('drive:0');
          }
          app.station(2, 0);
          const [a, b] = [(-yaw * Math.PI) / 360, (pitch * Math.PI) / 360];
          headset.quaternion.set(
            Math.cos(a) * Math.sin(b),
            Math.sin(a) * Math.cos(b),
            -Math.sin(a) * Math.sin(b),
            Math.cos(a) * Math.cos(b),
          );
          await bot.frames(70);
          Object.assign(cost, { n: 0, ms: 0, worst: 0 });
          let gpu = 0,
            seen = 0,
            draws = 0,
            tris = 0;
          for (let i = 0; i < 90; i++) {
            if (kind === 'road') app.fuel(60, 0, 0);
            await bot.frames();
            if (r.stats.gpuMs) {
              gpu += r.stats.gpuMs;
              seen++;
            }
            draws = Math.max(draws, r.stats.draws);
            tris = Math.max(tris, r.stats.triangles);
          }
          return {
            draws: draws / 2,
            triangles: Math.round(tris / 2),
            script: +(cost.ms / cost.n).toFixed(2),
            gpu: seen ? +(gpu / seen).toFixed(2) : 0,
            view: app.s.view,
          };
        },
        [vehicle, kind, yaw, pitch],
      );
      rows[name] = got;
      if (shots) await page.screenshot({ path: `${shots}/${name}.png` });
    }
  },
  { viewport: { width: 3360, height: 1760 }, args: uncapped },
);
writeFileSync(`${folder}/${label}.json`, JSON.stringify(rows, null, 1));
const old = (() => {
  try {
    return JSON.parse(readFileSync(`${folder}/${process.env.AGAINST || 'before'}.json`));
  } catch {
    return {};
  }
})();
for (const [name, x] of Object.entries(rows)) {
  const o = old[name];
  const cell = (k) => String(x[k]).padStart(8) + (o ? ` (${o[k]})`.padEnd(11) : '');
  console.log(
    name.padEnd(11),
    cell('draws'),
    cell('triangles'),
    cell('script'),
    cell('gpu'),
    ' view',
    x.view,
  );
}
