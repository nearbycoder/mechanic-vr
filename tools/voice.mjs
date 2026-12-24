// Records the instructor's lines from content/lesson.mjs with the local sfx
// speech model, and keeps docs/voice.json as the recipe of every take. A line
// is recorded again only when its words, direction or seed change.
//   node tools/voice.mjs            records what is missing
//   node tools/voice.mjs crate mat  records new takes of these lines
import { execFile } from 'node:child_process';
import { mkdir, readFile, writeFile, access, stat } from 'node:fs/promises';
import { promisify } from 'node:util';
import { lines, mentor } from '../content/lesson.mjs';

const run = promisify(execFile);
const studio = '.work/voice';
const out = 'public/audio/voice';
const recipes = 'docs/voice.json';
const direction =
  'Warm, easygoing veteran mechanic in his fifties, slightly gravelly, relaxed and encouraging, talking to a new apprentice beside him';
const wanted = process.argv.slice(2);
const cast = [];
for (const [id, line] of Object.entries(lines)) {
  if (line.say) cast.push([id, line.say]);
  if (line.sayHand) cast.push([id + '-hand', line.sayHand]);
}
const book = JSON.parse(await readFile(recipes, 'utf8').catch(() => '{"takes":{}}'));
const old = book.takes;
Object.assign(book, {
  speaker: mentor,
  model: 'Qwen3-TTS-12Hz-1.7B-CustomVoice',
  license: 'Apache-2.0',
  voice: 'ryan',
  direction,
  takes: {},
});
for (const [id] of cast) if (old[id]) book.takes[id] = old[id];

await mkdir(out, { recursive: true });
await access(studio).catch(async () => {
  await mkdir(studio, { recursive: true });
  await run('sfx', ['init', '--name', 'Mechanic VR'], { cwd: studio });
});
const save = () => writeFile(recipes, JSON.stringify(book, null, 2) + '\n');

async function record([id, say]) {
  const file = `${out}/${id}.mp3`;
  // An interrupted run can leave an empty file behind.
  const have = await stat(file).then(
    (f) => f.size > 4000,
    () => false,
  );
  const forced = wanted.includes(id);
  if (!forced && have && old[id]?.say === say) return;
  // Speech runs near 14 characters a second. A take far outside that has
  // skipped words or rambled, so the next seed gets a turn.
  let seed = forced ? (old[id]?.seed ?? 40) + 1 : (old[id]?.seed ?? 41);
  for (let turn = 0; turn < 4; turn++, seed++) {
    const args = ['generate', 'voice', '--provider', 'qwen-tts', '--voice', 'ryan', '--name', id];
    const { stdout } = await run(
      'sfx',
      [...args, '--direction', direction, '--seed', String(seed), '--prompt', say.replace(/’/g, "'")],
      { cwd: studio, maxBuffer: 1 << 24 },
    );
    const { path } = JSON.parse(stdout.slice(stdout.indexOf('{'))).asset;
    // Even loudness, no dead air at either end.
    const trim = 'silenceremove=start_periods=1:start_threshold=-46dB:start_silence=0.04';
    const filter = `${trim},areverse,${trim},areverse,loudnorm=I=-18:TP=-2:LRA=9,aresample=24000`;
    await run('ffmpeg', [
      '-v',
      'error',
      '-y',
      '-i',
      `${studio}/${path}`,
      '-af',
      filter,
      '-ac',
      '1',
      '-b:a',
      '48k',
      file,
    ]);
    const probe = await run('ffprobe', [
      '-v',
      'error',
      '-show_entries',
      'format=duration',
      '-of',
      'csv=p=0',
      file,
    ]);
    const seconds = Number(probe.stdout);
    const pace = say.length / seconds;
    const good = pace > 8.5 && pace < 21;
    console.log(id, seed, seconds.toFixed(2) + ' s', pace.toFixed(1) + ' cps', good ? '' : 'retry');
    if (!good) continue;
    book.takes[id] = { say, seed, seconds: Number(seconds.toFixed(2)) };
    return save();
  }
  throw Error('No usable take of ' + id);
}

const queue = cast.filter(([id]) => !wanted.length || wanted.includes(id));
const failed = [];
await Promise.all(
  [0, 1].map(async () => {
    while (queue.length) {
      const line = queue.shift();
      await record(line).catch((e) =>
        console.log(line[0], failed.push(e.message) && e.message.slice(0, 300)),
      );
    }
  }),
);
await save();
if (failed.length) throw Error(failed.join('\n'));
console.log(cast.length, 'lines ready');
