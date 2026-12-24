import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync, readdirSync } from 'node:fs';
import { lines, lesson } from '../content/lesson.mjs';

const spoken = Object.entries(lines).flatMap(([id, line]) => [
  ...(line.say ? [[id, line.say]] : []),
  ...(line.sayHand ? [[id + '-hand', line.sayHand]] : []),
]);

test('every spoken line has a recording of exactly those words', () => {
  const { takes } = JSON.parse(readFileSync('docs/voice.json', 'utf8'));
  for (const [id, say] of spoken) {
    assert.equal(takes[id]?.say, say, id + ' needs a new take: node tools/voice.mjs');
    assert.ok(statSync(`public/audio/voice/${id}.mp3`).size > 4000, id);
  }
  const files = readdirSync('public/audio/voice').map((f) => f.replace('.mp3', ''));
  assert.deepEqual(files.sort(), spoken.map(([id]) => id).sort());
});

test('the instructor has words for every situation, in short sentences', () => {
  const coach = readFileSync('web/coach.js', 'utf8');
  for (const [, id] of coach.matchAll(/\b(?:at|control)\('([\w.]+)'/g))
    if (id !== 'none') assert.ok(lines[id], id);
  for (const kind of ['pliers', 'driver', 'torque', 'ratchet']) assert.ok(lines[kind + '.take']);
  for (const kind of ['gauge', 'meter']) assert.ok(lines[kind + '.take']);
  for (const step of ['sand', 'spray', 'polish', 'weld']) assert.ok(lines['body.' + step]);
  for (const id of lesson) assert.ok(lines[id], id);
  for (const [id, line] of Object.entries(lines)) {
    for (const text of [line.text, line.hand ?? ''])
      assert.ok(text.length <= 112, `${id} does not fit on the card (${text.length})`);
    assert.ok(line.title.length <= 34, id);
  }
});
