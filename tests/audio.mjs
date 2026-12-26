import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { chromiumTest } from './chrome.mjs';
import { start } from './emulator.mjs';
import { listen, played, mixReport } from './listener.mjs';
import { pitLines } from '../web/pit.js';

const load = async (p, url, mode = 'mode=0') => {
  await p.goto(url + 'play.html?' + mode);
  await p.locator('#hud').waitFor({ timeout: 45000 });
  await listen(p);
  assert.equal(await p.evaluate(() => ears.mix.ac), null);
};
const hit = (p, cmd) => p.locator('[data-do="' + cmd + '"]:visible').first();
const caption = (p, id) => p.locator('#pit-caption').getByText(pitLines[id], { exact: true }).waitFor();
const quiet = (p) => p.waitForFunction(() => ears.level < 0.00001);

async function decode(p) {
  const files = readdirSync('public/audio', { recursive: true })
    .map((s) => s.replaceAll('\\', '/'))
    .filter((f) => f.endsWith('.mp3'));
  const errors = await p.evaluate(async (files) => {
    const ac = new OfflineAudioContext(2, 1, 48000);
    const bad = [];
    for (let i = 0; i < files.length; i += 4) {
      await Promise.all(
        files.slice(i, i + 4).map(async (file) => {
          const r = await fetch('./audio/' + file);
          if (!r.ok || !r.headers.get('content-type')?.includes('audio/')) return bad.push(file);
          const buf = await ac.decodeAudioData(await r.arrayBuffer());
          let peak = 0;
          const data = buf.getChannelData(0);
          for (const v of data) peak = Math.max(peak, Math.abs(v));
          if (!(peak > 0.001 && buf.duration > 0.1)) bad.push(file);
          if (file.startsWith('pit/') && peak > 0.91) bad.push(file);
          if (file === 'pit/bay-one.mp3' && (buf.numberOfChannels !== 2 || buf.duration < 41)) bad.push(file);
          if (file === 'pit/dyno.mp3' && buf.duration < 1.9) bad.push(file);
        }),
      );
    }
    return bad;
  }, files);
  assert.deepEqual(errors, []);
  console.log('Decoded', files.length, 'shipped samples including the complete stereo cue');
}

async function repair({ page: p, url }) {
  const click = (cmd) => hit(p, cmd).click();
  await load(p, url);
  await p.keyboard.press('Shift');
  await caption(p, 'raven');
  await played(p, 'pit/raven');
  await played(p, 'pit/bay-one');
  await p.waitForFunction(() => ears.peaks.out > 0.08 && ears.peaks.voice > 0.08 && ears.peaks.music > 0.003);
  await p.waitForFunction(() => !ears.mix.speaking() && ears.mix.song.gain > 0.3);
  await click('key');
  await played(p, 'clicks');
  await caption(p, 'voltage');
  await played(p, 'pit/voltage');
  await p.waitForFunction(() => !ears.mix.speaking());
  await click('key');
  await p.waitForFunction(() => ears.starts.filter((e) => e.id === 'clicks').length === 2);
  await p.waitForFunction(() => !ears.mix.starting);
  for (const step of [
    'SCAN',
    'PULL',
    'TEST',
    'REMOVE',
    'REMOVE',
    'PULL',
    'REPLACE',
    'SEAT',
    'TIGHTEN',
    'TIGHTEN',
    'SEAT',
  ]) {
    await click('service:' + step);
    await p.locator('#hold').waitFor({ state: 'hidden' });
  }
  const counts = (await mixReport(p)).starts;
  assert.equal(counts.filter((id) => id === 'pit/voltage').length, 1);
  assert.equal(counts.filter((id) => id === 'pit/socket').length, 4);
  assert.equal(counts.filter((id) => id === 'pit/torque').length, 2);
  assert.ok(counts.includes('pit/teeth') && counts.includes('meter'));
  await click('dyno');
  await caption(p, 'rollers');
  await played(p, 'pit/rollers');
  await p.waitForFunction(() => !ears.mix.speaking());
  await click('throttle:50');
  await played(p, 'pit/dyno');
  await click('throttle:0');
  await p.waitForFunction(() => ![...ears.active].some((e) => e.id === 'pit/dyno'));
  await click('throttle:75');
  await p.getByRole('heading', { name: 'Run verified' }).waitFor({ timeout: 45000 });
  await p.waitForFunction(() => ![...ears.active].some((e) => e.id === 'pit/dyno' || e.id === 'motor'));
  await click('park');
  await click('finish:1');
  await caption(p, 'invoice');
  await played(p, 'pit/invoice');
  await p.waitForFunction(() => !ears.mix.speaking());
  await click('page:board');
  await click('mode:0');
  await click('offer:0');
  await click('accept');
  await played(p, 'pit/ticket');
  await caption(p, 'ticket');
  const m = await mixReport(p);
  assert.equal(m.contexts, 1);
  assert.equal(m.starts.filter((id) => id === 'pit/bay-one').length, 1);
  assert.deepEqual(m.loops, ['garage']);
  assert.ok(m.peaks.out < 1 && m.peaks.sfx > 0.05);
  console.log('Two key turns, Raven repair, two dyno pulls, payment and new ticket', m.peaks);
  await decode(p);
  await p.waitForFunction(() => !ears.mix.song && !ears.mix.buf['pit/bay-one'], null, { timeout: 50000 });
  assert.equal((await mixReport(p)).starts.filter((id) => id === 'pit/bay-one').length, 1);
}

async function touch({ page: p, url }) {
  await load(p, url, 'mode=1&vehicle=7');
  const tap = (cmd) => hit(p, cmd).tap();
  await tap('mute');
  assert.equal(await p.evaluate(() => ears.mix.ac), null);
  await tap('mute');
  await played(p, 'pit/bay-one');
  await tap('page:tools');
  await tap('rig:0');
  await caption(p, 'banks');
  await played(p, 'pit/banks');
  await tap('page:options');
  for (const id of ['music', 'sfx', 'voice']) await tap(id + ':-10');
  // Chromium leaves an idle AudioParam at its last rendered value.
  // Measure the voice gain while a second line is actually playing.
  await tap('page:service');
  await tap('dyno');
  await played(p, 'pit/rollers');
  for (const [width, height] of [
    [390, 844],
    [844, 390],
    [960, 680],
  ]) {
    await p.setViewportSize({ width, height });
    const clear = await p.evaluate(() => {
      const box = (id) => document.getElementById(id).getBoundingClientRect();
      const a = box('pit-caption');
      return (
        a.width > 0 &&
        a.left >= 0 &&
        a.right <= innerWidth &&
        ['dyno-graph', 'tablet'].every((id) => {
          const b = box(id);
          return a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom;
        })
      );
    });
    assert.ok(clear, 'Throttle and tablet must be readable at ' + width);
  }
  await p.setViewportSize({ width: 390, height: 844 });
  await p.waitForFunction(() =>
    ['music', 'sfx', 'voice'].every(
      (id) => Math.abs(ears.mix.buses[id].gain.value - ears.mix.prefs[id] / 100) < 0.01,
    ),
  );
  await tap('park');
  await tap('page:options');
  await tap('volume:-10');
  await tap('mute');
  await quiet(p);
  await tap('mute');
  await p.waitForFunction(() => ears.level > 0.001);
  await p.evaluate(() => window.dispatchEvent(new Event('blur')));
  await p.waitForFunction(() => ears.mix.ac.state === 'suspended');
  await p.evaluate(() => window.dispatchEvent(new Event('focus')));
  await p.waitForFunction(() => ears.mix.ac.state === 'running' && !!ears.mix.room);
  assert.equal(await p.evaluate(() => ears.mix.volume), 58);
  await p.reload();
  await p.locator('#hud').waitFor();
  await listen(p);
  assert.deepEqual(
    await p.evaluate(() => {
      const { music, sfx, voice, volume } = ears.mix.prefs;
      return [music, sfx, voice, volume];
    }),
    [60, 90, 90, 58],
  );
  console.log('Touch V12, four volume controls, mute, focus, resume and saved levels passed');
}

async function headsetAudio({ page: p, url }) {
  await p.addInitScript({ content: start('quest') });
  await load(p, url);
  // Let the player look around before entering. The welcome's minimum
  // display time must start in the headset, regardless of page age.
  await p.waitForFunction(() => performance.now() >= 3000);
  assert.equal((await mixReport(p)).contexts, 0);
  for (let i = 0; i < 2; i++) {
    await p.click('#enterVR');
    await p.waitForFunction(() => ears.mix.a.xr && ears.mix.ac?.state === 'running' && !!ears.mix.room);
    await p.waitForFunction((n) => ears.starts.filter((e) => e.id === 'voice/welcome').length === n, i + 1);
    await p.evaluate(() => headset.updateVisibilityState('visible-blurred'));
    await p.waitForFunction(() => ears.mix.ac.state === 'suspended' && !ears.mix.speaking());
    await p.evaluate(() => headset.updateVisibilityState('visible'));
    await p.waitForFunction(() => ears.mix.ac.state === 'running' && !!ears.mix.room);
    await p.evaluate(() => headset.activeSession.end());
    await p.locator('#hud').waitFor();
    await p.waitForFunction(() => ears.mix.ac.state === 'running' && !!ears.mix.room);
  }
  await played(p, 'pit/bay-one');
  const m = await mixReport(p);
  assert.equal(m.contexts, 1);
  assert.equal(m.starts.filter((n) => n === 'pit/bay-one').length, 1);
  assert.deepEqual(m.loops, ['garage']);
  assert(!m.starts.includes('pit/raven'));
  assert(m.peaks.out > 0.001);
  console.log('Quest 3 lesson, system menu, two XR entries and exits with one score and one active room');
}

async function damaged({ page: p, url }) {
  // A partial cache entry should not block the repair or fake a successful
  // load. Exercise the existing hardware recording as the fallback.
  await p.addInitScript(() => {
    const request = window.fetch;
    window.fetch = (input, ...args) =>
      /audio\/pit\/(raven|socket|bay-one)\.mp3$/.test(input)
        ? Promise.resolve(new Response('damaged', { headers: { 'Content-Type': 'audio/mpeg' } }))
        : request(input, ...args);
  });
  await load(p, url);
  await p.keyboard.press('Shift');
  await caption(p, 'raven');
  for (const step of ['SCAN', 'PULL', 'TEST']) {
    await hit(p, 'service:' + step).click();
    await p.locator('#hold').waitFor({ state: 'hidden' });
  }
  const before = (await mixReport(p)).starts.length;
  await hit(p, 'service:REMOVE').click();
  await played(p, 'pit/teeth');
  const m = await mixReport(p);
  assert.equal(m.starts[before], 'metal');
  assert(!m.starts.some((x) => ['pit/raven', 'pit/bay-one', 'pit/socket'].includes(x)));
  assert(m.peaks.out > 0.005);
  console.log('Damaged speech, music and socket files left captions, original hardware and ratchet intact');
}

async function silent({ page: p, url }) {
  await p.addInitScript(() => {
    window.AudioContext = undefined;
    window.webkitAudioContext = undefined;
  });
  await load(p, url);
  await hit(p, 'key').click();
  await caption(p, 'voltage');
  await hit(p, 'service:SCAN').click();
  await hit(p, 'service:PULL').waitFor();
  assert.equal(await p.evaluate(() => ears.mix.ac), null);
  console.log('Unavailable Web Audio still gives the voltage clue and permits scanning');
}

for (const fn of [repair, touch, headsetAudio, damaged, silent]) {
  if (process.argv.length > 2 && !process.argv.includes(fn.name)) continue;
  await chromiumTest(
    fn,
    fn === touch ? { page: { hasTouch: true, isMobile: true }, viewport: { width: 390, height: 844 } } : {},
  );
}
