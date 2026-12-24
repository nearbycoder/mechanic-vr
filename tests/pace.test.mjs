import test from 'node:test';
import assert from 'node:assert/strict';
import { nextScale, SLOWEST } from '../web/pace.js';

test('a machine without a GPU gets a small picture at once, and a hitch never costs sharpness', () => {
  assert.equal(nextScale(1, 1, 1000), SLOWEST);
  assert.equal(nextScale(SLOWEST, 3, 290), SLOWEST);
  assert(nextScale(1, 7, 140) > SLOWEST);
  assert.equal(nextScale(1, 50, 16), 1, 'one long hitch among quick frames');
  assert(Math.abs(nextScale(1, 30, 30) - 0.89) < 1e-9);
  let scale = 1;
  for (let i = 0; i < 20; i++) scale = nextScale(scale, 25, 38);
  assert(scale >= 0.66 && scale < 0.7, 'an ordinary slow GPU stops at two thirds');
  scale = SLOWEST;
  for (let i = 0; i < 20; i++) scale = nextScale(scale, 60, 16);
  assert(scale > 0.99, 'sharpness comes back');
});
