// npm run capture -- [--stills | --film]. Requires a Chrome executable. Stills
// go to the website. The two exterior clips are cut into the reel by film.mjs.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { chromiumTest } from '../tests/chrome.mjs';
import { vehicles } from '../content/vehicles.mjs';
import { tools, modes } from '../content/tools.mjs';
const clips = { arrival: 87, rollers: 81 };
const dir = '.work/reel',
  out = 'public/media';
mkdirSync(dir, { recursive: true });
mkdirSync(out, { recursive: true });
const args = process.argv.slice(2);
const film = !args.length || args.includes('--film');
const only = args.find((arg) => arg.startsWith('--only='))?.split('=')[1];
const stills = !args.length || args.includes('--stills') || only;
const save = (f, img) => writeFileSync(f, Buffer.from(img, 'base64'));
if (film || stills)
  await chromiumTest(async ({ page, url }) => {
    await page.route('**/stage.html', (route) =>
      route.fulfill({
        contentType: 'text/html',
        body: '<!doctype html><link rel="icon" href="data:,"><canvas></canvas><script type="module" src="sequence.mjs"></script>',
      }),
    );
    await page.route('**/sequence.mjs', (route) =>
      route.fulfill({ contentType: 'text/javascript', body: readFileSync('tools/sequence.mjs') }),
    );
    await page.goto(url + 'stage.html');
    await page.waitForFunction(() => window.capture !== undefined, null, { timeout: 60000 });
    if (stills)
      for (const [kind, start, count, w, h] of [
        ['car', 0, vehicles.length, 1056, 594],
        ['tool', 1, tools.length, 768, 432],
        ['mode', 0, modes.length, 1280, 720],
        ['shop', 0, 18, 1152, 648],
      ]) {
        if (only && kind !== only) continue;
        for (let i = start; i < count; i++)
          save(
            out + '/' + kind + '-' + i + '.webp',
            await page.evaluate((params) => capture.still(...params), [kind, i, w, h]),
          );
        console.log(kind, count - start);
      }
    if (film)
      for (const [name, length] of Object.entries(clips)) {
        mkdirSync(`${dir}/${name}`, { recursive: true });
        await page.evaluate((params) => capture.setup(...params), [name, 1600, 900]);
        for (let f = 0; f < length; f++)
          save(
            `${dir}/${name}/${String(f).padStart(4, '0')}.jpg`,
            await page.evaluate((p) => capture.frame(...p), [name, f, length]),
          );
        console.log(name, length);
      }
  });
