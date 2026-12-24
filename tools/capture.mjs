// npm run capture -- [--stills | --sample | --film]. Requires a Chrome
// executable. ffmpeg encodes the final H.264 reel and mixes existing foley.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { chromiumTest } from '../tests/chrome.mjs';
import { vehicles } from '../content/vehicles.mjs';
import { tools, modes } from '../content/tools.mjs';
const clips = {
  arrival: 87,
  intake: 66,
  ratchet: 78,
  impact: 72,
  anatomy: 69,
  twin: 51,
  patina: 63,
  seam: 48,
  color: 90,
  rollers: 81,
  drive: 105,
};
const dir = '.work/film',
  out = 'public/media';
mkdirSync(dir, { recursive: true });
mkdirSync(out, { recursive: true });
const args = process.argv.slice(2);
const sample = args.includes('--sample'),
  film = !args.length || args.includes('--film');
const only = args.find((arg) => arg.startsWith('--only='))?.split('=')[1];
const stills = !args.length || args.includes('--stills') || only;
const save = (f, img) => writeFileSync(f, Buffer.from(img, 'base64'));
const seconds = Object.values(clips).reduce((a, b) => a + b) / 30;
if (sample || film || stills)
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
    if (sample || film) {
      let index = 0;
      for (const [name, length] of Object.entries(clips)) {
        console.log(name, Math.round(index / 3) / 10 + 's');
        await page.evaluate(
          (params) => capture.setup(...params),
          [name, sample ? 800 : 1600, sample ? 450 : 900],
        );
        for (let f = 0; f < length; f++) {
          const n = String(index++).padStart(4, '0');
          const take = !sample || f === 0 || f === Math.floor(length / 2) || f === length - 2;
          const jpg = await page.evaluate((p) => capture.frame(...p), [name, f, length, take]);
          if (take) save(dir + '/' + (sample ? 'test-' : '') + n + '.jpg', jpg);
        }
      }
    }
  });
if (film || args.includes('--encode')) {
  for (const [file, name] of [
    ['0114', 'intake'],
    ['0234', 'impact'],
    ['0697', 'rollers'],
  ]) {
    execFileSync('ffmpeg', [
      '-loglevel',
      'error',
      '-y',
      '-i',
      dir + '/' + file + '.jpg',
      '-vf',
      'scale=928:-2',
      '-quality',
      '90',
      out + '/' + name + '.webp',
    ]);
  }
  const fx = [
    ['garage', 0, 0, 17, 0.29],
    ['garage', 16, 0, seconds - 16, 0.29],
    ['metal', 1.45, 1.12, 0.67, 0.8],
    ['metal', 1.84, 3.55, 0.56, 0.45],
    ['ratchet', 5.11, 0.185, 0.9, 0.82],
    ['ratchet', 6.16, 2.13, 0.92, 0.81],
    ['metal', 7.18, 5.09, 0.74, 0.78],
    ...Array.from({ length: 5 }, (_, i) => [
      'impact',
      7.7 + 0.4 * i,
      [0.145, 2.614, 4.835][i % 3],
      0.365,
      0.43,
    ]),
    ['metal', 9.683, 1.095, 0.58, 0.72],
    ['lift', 10.113, 0.29, 1.94, 0.38],
    ['motor', 12.38, 0.636, 1.837, 0.28],
    ['metal', 14.22, 3.55, 0.67, 0.45],
    ['weld', 16.185, 0.12, 1.571, 0.41],
    ['spray', 17.79, 0.12, 1.345, 0.81],
    ['motor', 20.65, 0, seconds - 20.65, 0.684],
  ];
  const args = ['-loglevel', 'error', '-y', '-framerate', '30', '-i', dir + '/%04d.jpg'];
  const filters = [];
  for (const [i, [name, at, start, len, gain]] of fx.entries()) {
    args.push('-i', 'public/audio/' + name + '.mp3');
    filters.push(
      '[' +
        (i + 1) +
        ':a]atrim=start=' +
        start +
        ':duration=' +
        len +
        ',asetpts=PTS-STARTPTS,volume=' +
        gain +
        ',afade=t=in:d=0.012,afade=t=out:st=' +
        len * 0.853 +
        ':d=' +
        len * 0.146 +
        ',adelay=' +
        Math.round(at * 1000) +
        ':all=1[fx' +
        i +
        ']',
    );
  }
  filters.push(
    fx.map((_, i) => '[fx' + i + ']').join('') +
      'amix=inputs=' +
      fx.length +
      ':normalize=0,alimiter=limit=0.92:level=false,afade=t=out:st=' +
      (seconds - 0.647) +
      ':d=0.62[a]',
  );
  execFileSync(
    'ffmpeg',
    [
      ...args,
      '-filter_complex',
      filters.join(';'),
      '-map',
      '0:v',
      '-map',
      '[a]',
      '-vf',
      'scale=in_range=full:out_range=limited,format=yuv420p,fade=in:d=0.21,fade=out:st=' +
        (seconds - 0.44) +
        ':d=0.41',
      '-t',
      String(seconds),
      '-c:v',
      'libx264',
      '-preset',
      'slow',
      '-crf',
      '19',
      '-threads',
      '6',
      '-c:a',
      'aac',
      '-b:a',
      '144k',
      '-movflags',
      '+faststart',
      out + '/workshop.mp4',
    ],
    { stdio: 'inherit' },
  );
}
