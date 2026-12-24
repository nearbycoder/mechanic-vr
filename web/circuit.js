// The printed diagram is registered to the eight physical jacks in Blood.
// Test results, contact positions, settling and diagnosis are owned by the game.
import { texture } from './graphics.js';
import { label, partId, parts, toolId, guided, problems } from './jobs.js';

export const jacks = 'ABCDEFGH';
export const ranges = ['DC V', 'Load', 'Ω', 'Beep'];
export const probeName = (i) => jacks[i] ?? '–';
const white = '#f5f8ff',
  amber = '#ffbb48',
  blue = '#70c3fc',
  red = '#ff4d63',
  green = '#63ecbb';
export function probeAction(n) {
  return n >= 229 && n < 237
    ? 'Test point ' + jacks[n - 229]
    : n === 237
      ? 'Move black probe'
      : n === 238
        ? 'Move red probe'
        : n >= 239 && n < 243
          ? 'Select ' + ranges[n - 239]
          : '';
}
export function circuitParts(s) {
  return parts.filter((p) => p.test === toolId.meter && p.on(s.car)).map((p) => p.id);
}
export function meterReadout(m) {
  const state = problems[m[142]]?.[0];
  const recording = m[141] !== 255;
  const ready = !m[142];
  const connected = !!m[136];
  const settled = m[138] === 1;
  const unit = m[130] < 2 ? 'V' : 'Ω';
  const reading = !connected
    ? '– – –'
    : !settled
      ? '···'
      : m[139]
        ? 'OL'
        : m[135].toFixed(m[130] < 2 ? 2 : 3) + ' ' + unit;
  const secondary = ranges[m[130]];
  const result = recording
    ? m[143]
      ? 'Fault confirmed'
      : 'Within limits'
    : m[149]
      ? 'Continuity'
      : !connected
        ? 'Connect leads'
        : !settled
          ? 'Settling'
          : ready
            ? 'Ready to log'
            : state === 'OPEN'
              ? 'Missing part'
              : state === 'FEED'
                ? 'Check supply'
                : m[139]
                  ? 'Open circuit'
                  : 'Check range';
  const status = 'COM ' + probeName(m[131]) + '   /   VΩ ' + probeName(m[132]);
  const tone = m[139] || m[143] ? red : ready ? green : connected ? amber : white;
  const level = connected ? m[138] : m[131] !== 255 || m[132] !== 255 ? 0.5 : 0;
  return {
    primary: reading,
    secondary,
    status,
    result,
    tone,
    color: tone,
    level,
    recording,
    ready,
    connected,
    settled,
  };
}
export function meterGuidance(m) {
  const spec =
    [m[145], m[146]].map((x) => x.toFixed(m[144] === 2 ? 3 : 2)).join('–') + (m[144] === 2 ? ' Ω' : ' V');
  const pair = [m[151], m[150]].map(probeName);
  const text = 'Black on ' + pair[0] + ', red on ' + pair[1] + '. Use ' + ranges[m[144]] + '.';
  return { spec, text, pair };
}
function print(c, text, x, y, size, color = white, width = 320, mono = false, align = 'left') {
  c.font = mono ? '500 ' + size + 'px Plex,monospace' : 'italic 800 ' + size + 'px Condensed,sans-serif';
  c.fillStyle = color;
  c.textAlign = align;
  c.fillText(text, x, y, width);
}
function board(r, sim, m) {
  const s = sim.s;
  const names = ['BATTERY', 'FUSE', 'HARNESS', label(s, m[134]).toUpperCase()];
  const isolated = m[130] >= 2;
  const key = [m[134], m[133], s.vehicle, m[130], m[131], m[132], m[152], m[153], guided(s)].join();
  if (key === r.panelID) return;
  r.panelID = key;
  if (!r.testPanel) r.testPanel = texture(1280, () => {}, 934);
  const c = r.testPanel.getContext('2d');
  c.fillStyle = '#10161e';
  c.fillRect(0, 0, 1280, 934);
  c.fillStyle = '#252d3d';
  c.fillRect(0, 0, 1280, 96);
  c.fillStyle = '#c61028';
  c.fillRect(0, 0, 142, 96);
  print(c, 'MVR', 28, 68, 59, white, 90);
  print(c, 'CIRCUIT TEST', 174, 69, 56, white, 507);
  print(
    c,
    isolated ? 'ISOLATED' : m[130] ? 'UNDER LOAD' : 'DC SUPPLY',
    1222,
    65,
    43,
    isolated ? blue : amber,
    457,
    true,
    'right',
  );
  const x = (i) => 179 + 307.2 * i;
  const top = 335,
    bottom = 696;
  function line(pts, color, width = 9) {
    c.beginPath();
    for (const [a, b] of pts) c.lineTo(a, b);
    c.strokeStyle = color;
    c.lineWidth = width;
    c.lineJoin = 'round';
    c.lineCap = 'round';
    c.stroke();
  }
  for (let i = 0; i < 4; i++) {
    const center = x(i);
    const hot = m[150] === 2 * i && guided(s);
    c.fillStyle = hot ? '#2b2821' : '#18212a';
    c.fillRect(center - 144, 111, 288, 724);
    c.fillStyle = hot ? amber : '#475466';
    c.fillRect(center - 143, 112, 286, 7);
    print(c, names[i], center, 184, 49, hot ? amber : white, 269, false, 'center');
  }
  const steel = '#96a8bd';
  if (!isolated) {
    line(
      [
        [x(0), top],
        [x(0), 233],
        [x(1), 233],
        [x(1), top],
      ],
      red,
    );
    for (let i = 1; i <= 2; i++) {
      const from = x(i),
        to = x(i + 1),
        mid = (from + to) * 0.5;
      line(
        [
          [from, bottom],
          [from, 804],
          [mid, 804],
          [mid, 232],
          [to, 232],
          [to, top],
        ],
        i === 1 ? amber : green,
      );
    }
    line(
      [
        [x(0), bottom],
        [x(0), 847],
        [x(3), 847],
        [x(3), bottom],
      ],
      blue,
    );
  }
  for (let i = 0; i < 4; i++) {
    const cx = x(i),
      y = 509;
    line(
      [
        [cx, top],
        [cx, y - 49],
      ],
      steel,
      7,
    );
    line(
      [
        [cx, bottom],
        [cx, y + 48],
      ],
      steel,
      7,
    );
    if (i === 0) {
      for (let j = 0; j < 4; j++) {
        const w = j % 2 ? 25 : 53;
        line(
          [
            [cx - w, y - 46 + j * 30],
            [cx + w, y - 46 + j * 30],
          ],
          steel,
        );
      }
      print(c, '+', cx + 52, y - 59, 42, red, 65, true);
      print(c, '−', cx + 50, y + 84, 44, blue, 65, true);
    } else if (i === 1) {
      c.strokeStyle = steel;
      c.lineWidth = 7;
      c.strokeRect(cx - 30, y - 59, 60, 118);
      line(
        [
          [cx, y - 55],
          [cx - 10, y - 18],
          [cx + 10, y + 18],
          [cx, y + 59],
        ],
        amber,
        6,
      );
    } else if (i === 2) {
      for (const k of [-1, 0, 1])
        line(
          [
            [cx, y - 53],
            [cx + 30 * k, y - 34],
            [cx + 30 * k, y + 36],
            [cx, y + 51],
          ],
          steel,
          7,
        );
      for (const dy of [-47, 47]) {
        c.fillStyle = '#8a9bb3';
        c.fillRect(cx - 45, y + dy - 6, 90, 13);
      }
    } else {
      c.beginPath();
      c.arc(cx, y, 54, 0, Math.PI * 2);
      c.strokeStyle = steel;
      c.lineWidth = 8;
      c.stroke();
      if (m[134] === partId.ignition || m[134] === partId.injectors) {
        line(
          [
            [cx - 35, y + 35],
            [cx + 35, y - 35],
          ],
          steel,
        );
        line(
          [
            [cx - 35, y - 35],
            [cx + 35, y + 35],
          ],
          steel,
        );
      } else
        print(
          c,
          m[134] === partId.alternator
            ? 'G'
            : m[134] === partId.cells
              ? 'V'
              : m[134] === partId.inverter
                ? '%'
                : 'M',
          cx,
          y + 21,
          59,
          white,
          68,
          true,
          'center',
        );
    }
    for (let pin = 0; pin < 2; pin++) {
      const j = i * 2 + pin;
      const color = m[132] === j && !m[153] ? red : m[131] === j && !m[152] ? blue : '#8397a9';
      c.fillStyle = '#0a0d11';
      c.beginPath();
      c.arc(cx, pin ? bottom : top, 89, 0, Math.PI * 2);
      c.fill();
      c.lineWidth = 5;
      c.strokeStyle = color;
      c.stroke();
      print(c, jacks[j], cx - 111, (pin ? bottom : top) + 17, 46, white, 46, true, 'center');
    }
  }
  print(c, 'A+   B−', 138, 904, 28, blue, 286, true);
  print(
    c,
    isolated ? 'CONTACTORS OPEN' : 'SUPPLY → FUSE → LOOM → LOAD',
    1123,
    904,
    30,
    '#c5cee0',
    939,
    true,
    'right',
  );
  r.setTexture(47, r.testPanel);
}
function rangeMarks() {
  return texture(
    648,
    (c, w, h) => {
      c.fillStyle = '#171b22';
      c.fillRect(0, 0, w, h);
      const x = 324,
        y = 302;
      for (let i = 0; i < 4; i++) {
        const angle = (i - 1.5) * 0.934;
        const pos = (rad) => [x + Math.sin(angle) * rad, y - Math.cos(angle) * rad];
        const [mx, my] = pos(244);
        const hue = i < 2 ? amber : blue;
        print(c, ['DC', 'LOAD', 'Ω', 'BEEP'][i], mx, my + 14, i === 2 ? 51 : 36, hue, 119, true, 'center');
        c.fillStyle = hue;
        const [tx, ty] = pos(209);
        c.beginPath();
        c.arc(tx, ty, 6, 0, Math.PI * 2);
        c.fill();
      }
      print(c, 'COM', 155, 606, 40, white, 165, true, 'center');
      print(c, 'V Ω', 493, 606, 41, red, 154, true, 'center');
      print(c, 'BX  8', 324, 550, 33, '#728292', 147, true, 'center');
    },
    628,
  );
}

export function drawCircuit(r, sim, now) {
  const m = sim.meter;
  if (!r.circuitLCD) {
    r.setTexture(48, rangeMarks());
    r.setTexture(
      49,
      texture(
        1024,
        (c, w, h) => {
          c.fillStyle = '#131a23';
          c.fillRect(0, 0, w, h);
          print(c, 'COM   /   BLACK', 238, 60, 46, blue, 426, true, 'center');
          print(c, 'VΩ   /   RED', 789, 60, 46, red, 421, true, 'center');
        },
        88,
      ),
    );
    r.circuitLCD = texture(704, () => {}, 316);
  }
  board(r, sim, m);
  const data = meterReadout(m);
  const key = [
    data.primary,
    data.secondary,
    data.status,
    m[140],
    m[141],
    m[142],
    Math.floor(m[138] * 9),
  ].join('.');
  if (r.meterKey === key || (r.nextLCD > now && m[138] > 0 && m[138] < 1)) return;
  r.nextLCD = now + 46;
  r.meterKey = key;
  const c = r.circuitLCD.getContext('2d');
  c.fillStyle = '#c5debc';
  c.fillRect(0, 0, 704, 316);
  const ink = '#0b2924';
  print(c, 'AUTO', 22, 51, 37, ink, 180, true);
  print(c, data.secondary.toUpperCase(), 686, 51, 38, ink, 337, true, 'right');
  print(c, data.primary, 679, 215, 135, ink, 643, true, 'right');
  const size = Math.floor(
    (data.settled ? (m[139] ? 1 : Math.min(1, Math.abs(m[135]) / (m[130] < 2 ? 16 : 2))) : m[138]) * 32,
  );
  for (let i = 0; i < 32; i++) {
    c.fillStyle = i < size ? ink : '#b4ccae';
    c.fillRect(23 + i * 20.7, 238, 14, 19);
  }
  print(c, data.status, 24, 299, 30, ink, 450, true);
  print(
    c,
    data.recording ? 'LOGGED' : data.ready ? 'STABLE' : m[130] > 1 ? 'ISO' : 'DC',
    676,
    299,
    30,
    ink,
    222,
    true,
    'right',
  );
  r.setTexture(46, r.circuitLCD);
}
