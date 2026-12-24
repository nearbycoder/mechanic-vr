import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
export function buildOffline() {
  const worker = readFileSync('tools/offline-worker.js', 'utf8');
  const digest = createHash('sha256').update(worker);
  const list = readdirSync('dist', { recursive: true })
    .map((f) => f.replaceAll('\\', '/'))
    .sort()
    .filter((f) =>
      /^(web\/|content\/|vendor\/blood-xr\/host\/|fonts\/|icons\/|audio\/|art\/(grit|reflection|yard|toolboard|oxide|cinder|basin)\.webp|assets\/icon.svg|mechanic.wasm|game.webmanifest|play.html)/.test(
        f,
      ),
    )
    .filter(
      (f) =>
        !/^web\/(site\.|showroom\.|ink\.)/.test(f) && !f.endsWith('.txt') && statSync('dist/' + f).isFile(),
    );
  let bytes = 0;
  for (const file of list) {
    const buffer = readFileSync('dist/' + file);
    digest.update(file).update(buffer);
    bytes += buffer.length;
  }
  const revision = digest.digest('hex').slice(0, 18);
  writeFileSync(
    'dist/game-worker.js',
    'const revision=' +
      JSON.stringify(revision) +
      ';\nconst shell=' +
      JSON.stringify(list, null, 2) +
      ';\n' +
      worker,
  );
  console.log('Offline workshop ' + list.length + ' files / ' + (bytes / 1048576).toFixed(2) + ' MiB');
}
