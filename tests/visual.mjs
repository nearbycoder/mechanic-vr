import { chromiumTest } from './chrome.mjs';
import { mkdirSync, writeFileSync } from 'node:fs';
mkdirSync('.work/shots', { recursive: true });
const ids = process.argv.slice(2);
await chromiumTest(async ({ page, url }) => {
  await page.route('**/stage.html', (r) =>
    r.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><link rel="icon" href="data:,"><style>*{margin:0;overflow:hidden}</style><canvas width=1366 height=768></canvas>',
    }),
  );
  await page.goto(url + 'stage.html');
  await page.evaluate(async () => {
    const { Camera, rendererFor, filmFrame } = await import('./web/graphics.js');
    const { Simulation } = await import('./web/simulation.js');
    const [r, sim] = await Promise.all([rendererFor(document.querySelector('canvas')), Simulation.load()]);
    window.test = { cam: new Camera(), r, sim, filmFrame };
  });
  for (const spec of ids.length ? ids : ['0']) {
    const result = await page.evaluate(async (spec) => {
      const { r, sim, cam, filmFrame } = window.test;
      const [id, yaw = -0.82, pitch = 0.21, range = 5.85, y = 0.73, z = 0, open = 0, view = 0, paint] = spec
        .split(',')
        .map(Number);
      if (sim.s.active) sim.require('ABANDON');
      sim.require('ACCEPT', 1, id);
      sim.require('OPTIONS', 5);
      if (paint !== undefined) {
        const { partId, parts, toolId } = await import('./web/jobs.js');
        sim.require('CUSTOM_FAULT', partId.finish);
        sim.require('SELECT', partId.finish);
        sim.require('TOOL', parts[partId.finish].test);
        sim.require('TEST');
        if (paint >= -1) {
          sim.require('TOOL', toolId.sander);
          sim.require('FIX');
        }
        if (paint >= 0) {
          sim.require('PAINT', paint);
          sim.require('TOOL', toolId.spray);
          sim.require('FIX');
        }
        sim.require('TOOL', 0);
        sim.require('SELECT', sim.s.car.bike ? 1 : 0);
      }
      if (open && id !== 5 && id !== 14) {
        sim.require('SELECT', 0);
        sim.require('PULL');
      }
      if (view === 7) {
        sim.require('TOOL', 15);
        sim.require('DYNO');
        sim.require('FUEL', 80, 100, 0);
        for (let k = 0; k < 70; k++) {
          sim.x.input[1] = 0.06;
          sim.x.frame();
        }
        sim.require('PARK');
        sim.require('DRIVE');
      } else if (view) sim.require('VIEW', view);
      Object.assign(cam, { yaw, pitch, range, at: [0, y, z] });
      filmFrame(sim, r, cam, 0, 0.02);
      await r.ready();
      filmFrame(sim, r, cam, 2, 0.06);
      const img = r.gl.canvas.toDataURL('image/png').split(',')[1];
      return { out: Array.from(sim.x.out).slice(0, 12), img, gl: r.gl.getError(), stats: r.stats };
    }, spec);
    const { img, ...stats } = result;
    console.log(spec, stats);
    writeFileSync('.work/shots/' + spec + '.png', Buffer.from(img, 'base64'));
  }
});
