// Static relative URLs keep the same build usable on a subpath or a domain.
import './generate.mjs';
import { buildOffline } from './offline.mjs';
import { execFileSync } from 'node:child_process';
import { cpSync, copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { delimiter, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';

export const env = {
  ...process.env,
  PATH: [process.env.PATH, homedir() + '/.blood/bin', '/opt/homebrew/opt/lld/bin'].join(delimiter),
};
export function build() {
  rmSync('dist', { recursive: true, force: true });
  mkdirSync('dist', { recursive: true });
  execFileSync(
    'blood',
    ['build', 'game', '--target', 'wasm32-unknown-unknown', '--emit', 'cdylib', '-o', 'dist/mechanic.wasm'],
    { env, stdio: 'inherit' },
  );
  const wasm = readFileSync('dist/mechanic.wasm');
  console.log('Wasm ' + wasm.length + ' bytes, ' + gzipSync(wasm).length + ' gzipped');
  cpSync('public', 'dist', { recursive: true });
  cpSync('vendor/blood', 'dist/vendor/blood', { recursive: true });
  cpSync('NOTICE.md', 'dist/NOTICE.md');
  for (const folder of ['web', 'content', 'vendor/blood-xr/host'])
    cpSync(folder, 'dist/' + folder, { recursive: true, filter: (p) => !p.endsWith('.test.mjs') });
  for (const file of ['index.html', 'play.html', 'LICENSE', 'assets/icon.svg', 'vendor/blood-xr/LICENSE'])
    if (existsSync(file)) cpSync(file, 'dist/' + file);
  const fonts = [
    ['barlow-condensed', ['700-normal', '800-italic', '900-italic']],
    ['barlow', ['500-normal', '700-normal', '800-italic']],
    ['anton', ['400-normal']],
    ['ibm-plex-mono', ['500-normal']],
    ['inter', ['wght-normal']],
  ];
  mkdirSync('dist/fonts', { recursive: true });
  for (const [name, variants] of fonts) {
    const root = 'node_modules/@fontsource' + (name === 'inter' ? '-variable' : '') + '/' + name + '/';
    for (const face of variants)
      copyFileSync(
        root + 'files/' + name + '-latin-' + face + '.woff2',
        'dist/fonts/' + name + '-' + face + '.woff2',
      );
    copyFileSync(root + 'LICENSE', 'dist/fonts/' + name + '-LICENSE.txt');
  }
  writeFileSync('dist/.nojekyll', '');
  buildOffline();
}
if (resolve(process.argv[1]) === fileURLToPath(import.meta.url)) build();
