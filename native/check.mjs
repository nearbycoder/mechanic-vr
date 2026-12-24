// Blood XR ABI conformance runner. The same two-eye frames go through the
// portable Wasm, native shared library and (optionally) Android ARM64 targets.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { env } from '../tools/build.mjs';
import * as abi from '../vendor/blood-xr/host/abi.js';
import { Experience } from '../vendor/blood-xr/host/core.js';
import assert from 'node:assert/strict';
const out = resolve('.work/native');
mkdirSync(out, { recursive: true });
const run = (file, args, extra = {}) =>
  execFileSync(file, args, { env: { ...env, ...extra }, stdio: 'inherit' });
const constants = readFileSync('vendor/blood-xr/engine/abi/abi.blood', 'utf8').matchAll(
  /^pub const (\w+): (u32|u64|f32) = (-?[\d.]+)$/gm,
);
writeFileSync(
  out + '/abi.h',
  Array.from(
    constants,
    ([, name, type, value]) =>
      '#define ' + name + ' ' + value + (type === 'f32' ? 'f' : value.startsWith('-') ? '' : 'u'),
  ).join('\n') + '\n',
);
const cc = ['-std=c11', '-O2', '-Wall', '-Wextra', '-Werror', '-I' + out, 'native/host.c', '-ldl'];
const args = ['build', 'game', '--emit', 'cdylib'];
run('blood', [...args, '-o', out + '/libshop.so']);
run('cc', [...cc, '-o', out + '/host']);
function lens(input, at, x, yaw) {
  const s = Math.sin(yaw);
  const c = Math.cos(yaw);
  // The inverse of a head at (x, 1.6, 0) turned by yaw.
  input.set([c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0, -c * x, -1.6, -s * x, 1], at);
  // 95 degrees each way, about what a Quest 3 shows.
  const f = 1 / Math.tan(0.83);
  input.set([f, 0, 0, 0, 0, f, 0, 0, 0, 0, -1.001, -1, 0, 0, -0.1, 0], at + 16);
}

/** The input for frame `n`: looking around, with both controllers waving and pressing. */
export function moment(n, desk) {
  const input = new Float32Array(abi.IN_WORDS);
  const t = n / 90;
  input[abi.IN_TIME] = t;
  input[abi.IN_DT] = 1 / 90;
  input[abi.IN_VIEW_COUNT] = 2;
  input[abi.IN_MODE] = abi.MODE_VR;
  input[abi.IN_DEVICE] = abi.DEVICE_QUEST;
  input[abi.IN_REFRESH_HZ] = 90;
  input[abi.IN_BEAT] = abi.NO_BEAT;
  const yaw = 0.6 * Math.sin(t * 0.7);
  input.set([0, 1.6, 0, 0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)], abi.IN_HEAD);
  lens(input, abi.IN_VIEWS, -0.032, yaw);
  lens(input, abi.IN_VIEWS + abi.VIEW_STRIDE, 0.032, yaw);
  for (let hand = 0; hand < 2; hand++) {
    const at = abi.IN_HANDS + hand * abi.HAND_STRIDE;
    const swing = t * 2 + hand;
    input[at + abi.HAND_KIND] = abi.HAND_CONTROLLER;
    input[at + abi.HAND_TRACKED] = abi.TRACKED_GRIP | abi.TRACKED_AIM;
    const pose = [
      (hand ? 0.25 : -0.25) + 0.15 * Math.sin(swing),
      1.2 + 0.2 * Math.cos(swing),
      -0.45,
      0,
      0,
      0,
      1,
    ];
    input.set(pose, at + abi.HAND_GRIP);
    input.set(pose, at + abi.HAND_AIM);
    input[at + abi.HAND_LINEAR_VEL] = 0.3 * Math.cos(swing);
    input[at + abi.HAND_LINEAR_VEL + 1] = -0.4 * Math.sin(swing);
    const pressed = (n + hand * 45) % 90 < 20;
    const gripped = (n + hand * 60) % 180 < 60;
    input[at + abi.HAND_TRIGGER] = pressed ? 1 : 0;
    input[at + abi.HAND_SQUEEZE] = gripped ? 1 : 0;
    input[at + abi.HAND_BUTTONS] = (pressed ? abi.BTN_TRIGGER : 0) | (gripped ? abi.BTN_SQUEEZE : 0);
  }
  if (desk) input.set(desk, abi.IN_DESKTOP);
  return input;
}

function mix(h, words) {
  for (let i = 0; i < words.length; i++) h = Math.imul(h ^ words[i], 16777619);
  return h >>> 0;
}
const bits = (floats) => new Uint32Array(floats.buffer, floats.byteOffset, floats.length);
const hex = (h) => (h >>> 0).toString(16).padStart(8, '0');

/** What native/host.c does, in JavaScript. */
async function inNode(wasm) {
  const x = await Experience.load(readFileSync(wasm));
  let hash = 2166136261;
  const frames = script();
  for (const input of frames) {
    x.input.set(input);
    x.frame();
    hash = mix(hash, x.out);
    hash = mix(hash, bits(x.inst.subarray(0, x.out[abi.OUT_INSTANCES] * abi.INSTANCE_STRIDE)));
    hash = mix(hash, x.draws.subarray(0, x.out[abi.OUT_DRAWS] * abi.DRAW_STRIDE));
    hash = mix(hash, bits(x.env));
    hash = mix(hash, bits(x.input.subarray(abi.IN_HEAD, abi.IN_HEAD + 7)));
    hash = mix(hash, bits(x.input.subarray(abi.IN_VIEWS, abi.IN_VIEWS + 2 * abi.VIEW_STRIDE)));
  }
  let shapes = 2166136261;
  x.sync({
    setMesh(id, vertices, indices) {
      shapes = mix(mix(shapes, bits(vertices)), indices);
    },
    setMaterials(table, count) {
      shapes = mix(shapes, bits(table.subarray(0, count * abi.MATERIAL_STRIDE)));
    },
  });
  const { out: o } = x;
  return {
    frames: frames.length,
    instances: o[abi.OUT_INSTANCES],
    draws: o[abi.OUT_DRAWS],
    triangles: o[abi.OUT_TRIANGLES],
    meshes: o[abi.OUT_MESH_COUNT],
    hash: hex(hash),
    shapes: hex(shapes),
  };
}

function script() {
  return Array.from({ length: 300 }, (_, i) => moment(i));
}
writeFileSync(out + '/input.bin', Buffer.concat(script().map((f) => Buffer.from(f.buffer))));
const wasm = await inNode('dist/mechanic.wasm');
const native = JSON.parse(
  execFileSync(out + '/host', [out + '/libshop.so', out + '/input.bin'], { encoding: 'utf8' }),
);
console.log({ wasm, native });
assert.deepEqual(native, wasm);
if (process.argv.includes('--android')) {
  const ndk = env.ANDROID_NDK_HOME;
  if (!ndk) throw Error('Set ANDROID_NDK_HOME to an Android NDK (r28c tested).');
  const dir = ndk + '/toolchains/llvm/prebuilt/';
  const bin = dir + readdirSync(dir)[0] + '/bin/';
  run('blood', [...args, '--target', 'android-arm64', '-o', out + '/libshop.arm64.so'], {
    BLOOD_CC: resolve('native/cc-android.sh'),
    BXR_NDK_CLANG: bin + 'clang',
  });
  run(bin + 'clang', [
    '--target=aarch64-linux-android29',
    ...cc,
    '-Wl,-z,max-page-size=16384',
    '-o',
    out + '/host.arm64',
  ]);
  const info = execFileSync(bin + 'llvm-readelf', ['-h', '-l', out + '/libshop.arm64.so'], {
    encoding: 'utf8',
  });
  assert.match(info, /AArch64/);
  assert.match(info, /DYN/);
  console.log('Built ARM64 Android library and replay executable in .work/native');
}
