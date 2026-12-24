// The cutaway and service tablet use the same Blood measurements. A
// 720-degree scale makes the two top-dead-center positions distinct.
import { texture } from './graphics.js';
import { partId, label } from './jobs.js';

const circuit = ['Motor windings', 'Inverter', 'Traction modules'];
const strokes = ['Power', 'Exhaust', 'Intake', 'Compression'];
const units = ['Ω', '%', 'V'];
const labels = ['Resistance', 'Efficiency', 'Cell voltage'];
const colors = ['#ff9753', '#c5ced5', '#63c4ff', '#4ffbd1'];
export function pointFor(s, p) {
  const v = s.car;
  if (v.electric) {
    const i = [partId.motor, partId.inverter, partId.cells].indexOf(p);
    return i >= 0 ? [0, i] : p === partId.reducer ? [1, 0] : null;
  }
  if (p >= partId.gear1 && p <= partId.gear7) return [1, p - partId.gear1];
  if (p === partId.input || p === partId.sync || p === partId.selector || p === partId.gearbox) return [1, 0];
  if (p >= partId.rod1 && p <= partId.piston12) return [0, Math.floor((p - partId.rod1) / 2)];
  if (p >= partId.coverL && p <= partId.gasketR) return [0, Number(p >= partId.coverR)];
  if (p === partId.chainTime || p === partId.crank || p === partId.block) return [0, 0];
  return null;
}
export function valueFor(m) {
  const v = m[146];
  if (m[130] === 0) return v.toFixed(1) + '% loss';
  if (m[130] === 1) return v.toFixed(2) + ' mm';
  return v.toFixed(m[132] === 0 ? 3 : m[132] === 2 ? 2 : 1) + ' ' + units[m[132]];
}
export function rigReadout(m) {
  const i = m[132],
    gear = m[130] === 1,
    ev = m[130] === 2;
  const name = gear ? 'Gear ' + (i + 1) : ev ? circuit[i] : 'Cylinder ' + (i + 1);
  const sector = Math.min(3, Math.floor(m[135] / 180));
  const a = Math.round(m[134]) % 720;
  const side = m[137];
  const pressure = !!m[142];
  const ready = m[144] === 0;
  const seen = m[145] !== 255 && !pressure;
  const check = gear ? 'Backlash' : ev ? labels[i] : 'Leak-down';
  const color = pressure
    ? '#ffb052'
    : seen
      ? m[147]
        ? '#ff5263'
        : '#54e4aa'
      : ready
        ? '#54e4aa'
        : '#d0d4dc';
  const result =
    pressure || seen ? valueFor(m) : m[158] ? 'Open' : ready ? 'Ready' : m[141] ? 'Indexing' : 'Find TDC';
  const primary = gear ? m[152] + 'T / ' + m[153] + 'T' : ev ? Math.round(m[148]) + ' rpm' : strokes[sector];
  const secondary = gear ? m[151].toFixed(2) + ' : 1' : ev ? '3 phase' : a + '°';
  const status = m[158]
    ? 'Incomplete assembly'
    : pressure
      ? 'Measuring'
      : seen
        ? m[147]
          ? 'Outside limit'
          : 'Within limit'
        : gear
          ? 'Output ' + (m[148] / m[151]).toFixed(1) + ' rpm'
          : ev
            ? 'Isolated circuit'
            : ready
              ? 'Compression TDC'
              : Math.round(Math.abs(side)) + '° ' + (side < 0 ? 'back' : 'ahead');
  const tone = gear ? '#ffc65e' : ev ? '#7ed7fc' : colors[sector];
  const level = pressure ? m[142] : gear ? m[151] / 4.2 : ev ? (m[134] % 360) / 360 : m[138];
  return { name, primary, secondary, check, status, color, tone, result, level, ready, seen, pressure };
}

function print(c, v, x, y, size, color, max = 352, mono = false) {
  c.font = mono ? '500 ' + size + 'px Plex,monospace' : 'italic 800 ' + size + 'px Condensed,sans-serif';
  c.fillStyle = color;
  c.fillText(String(v), x, y, max);
}
const white = '#edf4ff';
const dark = '#0e151e';

function calibrationPlate(kind, solo) {
  return texture(
    1024,
    (c, w, h) => {
      c.fillStyle = '#131a22';
      c.fillRect(0, 0, w, h);
      for (let i = 0; i < w; i += 18) {
        c.fillStyle = i % 90 ? '#19212b' : '#202d39';
        c.fillRect(i, 0, 1, h);
        c.fillRect(0, i, w, 1);
      }
      for (const x of [11, w - 44]) {
        for (const y of [14, h - 17]) {
          c.fillStyle = '#647688';
          c.fillRect(x, y, 33, 2);
          c.fillRect(x === 11 ? x : x + 31, y < h / 2 ? y : y - 31, 2, 33);
        }
      }
      if (!solo || kind === 2) return;
      const key =
        kind === 0
          ? ['Power', 'Exhaust', 'Intake', 'Compression']
          : ['Input shaft', 'Gear pair', 'Selector fork', 'Output shaft'];
      const detail =
        kind === 0
          ? ['0 – 180°', '180 – 360°', '360 – 540°', '540 – 720°']
          : ['DRIVE', 'MESH', 'ENGAGE', 'DRIVEN'];
      const tones = kind === 0 ? colors : ['#b8d6ed', '#efb47f', '#f2aa36', '#da624c'];
      for (let i = 0; i < 4; i++) {
        const y = 83 + i * 109;
        c.fillStyle = tones[i];
        c.fillRect(45, y, 6, 69);
        print(c, key[i].toUpperCase(), 70, y + 31, 32, '#d4dde8', 204);
        print(c, detail[i], 70, y + 64, 21, tones[i], 193, true);
      }
    },
    564,
  );
}

export function rigInstruments(r, sim, now = 0) {
  const m = sim.meter;
  if (m.length < 160 || !m[131]) return;
  const type = m[130],
    count = m[131],
    slot = m[132];
  const plate = type * 2 + m[157];
  if (r.plateKey !== plate) {
    r.plateKey = plate;
    r.setTexture(40, calibrationPlate(type, m[157]));
  }
  const key = [type, count, slot, m[143], m[157], sim.s.vehicle].join('.');
  if (key !== r.rigKey) {
    r.rigKey = key;
    r.rigTime = 0;
    r.setTexture(
      39,
      texture(
        1200,
        (c, w, h) => {
          c.fillStyle = '#0a0e13';
          c.fillRect(0, 0, w, h);
          const step = w / count;
          c.textAlign = 'center';
          for (let k = 0; k < count; k++) {
            const hot = k === slot;
            c.fillStyle = hot ? '#c9132d' : '#263341';
            c.fillRect(k * step + 4, 6, step - 8, h - 12);
            c.fillStyle = m[143] & (1 << k) ? '#44e3a2' : hot ? '#ff677a' : '#51627a';
            c.fillRect(k * step + 9, 12, step - 18, 8);
            const text =
              type === 2
                ? ['MOTOR', 'INVERTER', 'CELLS'][k]
                : type === 1 && count === 1
                  ? 'REDUCTION'
                  : String(k + 1);
            print(c, text, step * (k + 0.5), 108, count < 5 ? 69 : 64, white, step - 16);
          }
        },
        150,
      ),
    );
  }
  if (r.rigTime > now) return;
  r.rigTime = now + 76;
  const serial = [
    key,
    Math.round(m[134]),
    m[133],
    m[141],
    m[142],
    m[145],
    m[144],
    m[146],
    m[147],
    Math.round(m[148] * 10),
  ].join('/');
  if (r.plateFrame === serial) return;
  r.plateFrame = serial;
  if (!r.rigScreen) r.rigScreen = texture(1280, () => {}, 192);
  const c = r.rigScreen.getContext('2d');
  const data = rigReadout(m);
  const { name, primary, secondary, check, status, color, tone, result, level, seen } = data;
  c.fillStyle = dark;
  c.fillRect(0, 0, 1280, 192);
  c.fillStyle = '#e31e38';
  c.fillRect(0, 0, 11, 192);
  c.fillStyle = '#303e4e';
  for (const x of [369, 793]) c.fillRect(x, 21, 3, 151);
  print(
    c,
    type === 0 ? 'COMBUSTION' : type === 1 ? 'TRANSMISSION' : 'ELECTRIC DRIVE',
    41,
    50,
    26,
    '#ff6e81',
    315,
    true,
  );
  print(c, name.toUpperCase(), 38, 119, 59, white, 314);
  print(c, sim.s.car.name.toUpperCase(), 42, 165, 26, '#acbacb', 309, true);
  print(c, secondary, 411, 52, 33, white, 342, true);
  print(c, primary.toUpperCase(), 408, 119, 58, tone, 348);
  c.fillStyle = '#293747';
  c.fillRect(411, 148, 338, 15);
  c.fillStyle = tone;
  c.fillRect(411, 148, 338 * level, 15);
  print(c, check.toUpperCase(), 833, 49, 27, '#abbccc', 400, true);
  print(c, result.toUpperCase(), 831, 118, 55, color, 398);
  const bottom = seen && m[145] !== 255 ? label(sim.s, m[145]).toUpperCase() : status.toUpperCase();
  print(c, bottom, 834, 165, 26, white, 414, true);
  r.setTexture(38, r.rigScreen);
}
