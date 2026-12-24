import { readFileSync, statSync, existsSync, readdirSync } from 'node:fs';
import { dirname, resolve, relative } from 'node:path';
import assert from 'node:assert/strict';
import test from 'node:test';
import { vehicles, tools, modes, accents } from '../web/jobs.js';

function validFile(path) {
  const f = resolve(path),
    rel = relative('dist', f);
  assert(
    !rel.startsWith('..') && existsSync(f) && statSync(f).isFile() && statSync(f).size > 0,
    'Bad asset ' + rel,
  );
}
test('every local HTML, style, module and gallery reference ships with the static build', () => {
  for (const path of readdirSync('dist', { recursive: true })) {
    if (!/\.(html|m?js|css)$/.test(path)) continue;
    const file = resolve('dist', path);
    const html = path.endsWith('.html'),
      css = path.endsWith('.css');
    const pattern = html
      ? /(?:href|src|poster)="([^"]+)"/g
      : css
        ? /url\(['"]?([^'")]+)['"]?\)/g
        : /(?:from\s*|import\s*\(?\s*)['"](\.\.?\/[^'"]+)['"]/g;
    for (const [, link] of readFileSync(file, 'utf8').matchAll(pattern)) {
      if (/^(https?:|#|data:)/.test(link) || link === './') continue;
      validFile(resolve(dirname(file), link.split(/[?#]/)[0]));
    }
  }
  for (const [name, first, len] of [
    ['car', 0, vehicles.length],
    ['mode', 0, modes.length],
    ['tool', 1, tools.length],
    ['shop', 0, accents.length * 3],
  ]) {
    for (let i = first; i < len; i++) validFile('dist/media/' + name + '-' + i + '.webp');
  }
  for (const file of [
    'mechanic.wasm',
    'game-worker.js',
    'game.webmanifest',
    'LICENSE',
    'vendor/blood-xr/LICENSE',
    'vendor/blood/LICENSE',
    'NOTICE.md',
  ])
    validFile('dist/' + file);
  assert(WebAssembly.validate(readFileSync('dist/mechanic.wasm')));
});
test('documentation links to existing source and never to ignored working media', () => {
  for (const file of [
    'README.md',
    'NOTICE.md',
    'CONTRIBUTING.md',
    ...readdirSync('docs')
      .filter((f) => f.endsWith('.md'))
      .map((f) => 'docs/' + f),
  ]) {
    for (const [, link] of readFileSync(file, 'utf8').matchAll(/\]\(([^)]+)\)/g)) {
      if (/^(https?:|#)/.test(link)) continue;
      assert(
        !link.includes('.work/') && existsSync(resolve(dirname(file), link.split('#')[0])),
        file + ' references ' + link,
      );
    }
  }
});
