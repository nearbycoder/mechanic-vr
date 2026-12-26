// The physical machine and both tablet renderers share the same units and
// limits. Only Blood decides when there's enough fluid to close a circuit.
import { texture } from './graphics.js';

export const grades = ['O-40', 'C-20', 'G-75', 'B-04'];
const names = ['Engine oil', 'Coolant', 'Gear oil', 'Brake fluid'];
const hues = ['#ffb237', '#21e7a0', '#ff475b', '#ffd881'];
export const litres = (ml) => (ml >= 1000 ? (ml / 1000).toFixed(2) + ' L' : Math.round(ml) + ' ml');
// Releasing a handle closes its valve over the next few simulation ticks.
export const lineClosing = (m) => !m[145] && !m[146] && !m[150];
export function transferReadout(m) {
  const filling = !!m[131],
    ready = !m[144],
    waiting = lineClosing(m) || !!m[140],
    mixed = !!m[137],
    full = !!m[151];
  const kind = m[130],
    wrong = m[136] !== kind;
  const over = m[133] > m[148] + 0.00001;
  const pressure = m[138] + '/' + m[139];
  let status;
  if (lineClosing(m)) status = 'Closing line';
  else if (mixed) status = 'Flush reservoir';
  else if (ready) status = filling ? 'Ready to seal' : 'Circuit empty';
  else if (m[141] || m[145]) status = 'Draining';
  else if (m[142] || m[146]) status = 'Pouring';
  else if (!filling) status = 'Open drain';
  else if (over) status = 'Overfilled';
  else if (full && m[139]) status = (m[140] ? 'Pump returning · ' : 'Bleed air · ') + pressure;
  else status = wrong ? 'Check grade' : 'Below target';
  const tone = mixed || over ? '#ff5369' : full || ready ? '#51e6a3' : hues[kind];
  const result = filling ? 'Target ' + litres(m[132]) : 'Collected ' + litres(m[132] * m[143]);
  const first = litres(m[133] * m[132]);
  return {
    name: names[kind],
    primary: first,
    secondary: (m[133] * 100).toFixed(1) + '%',
    color: ready ? '#55e5a2' : '#c3cdd9',
    tone,
    status,
    result,
    level: Math.min(1, m[133] / 1.18),
    ready,
    waiting,
    full,
    mixed,
    filling,
    over,
    pressure,
  };
}

const white = '#f7f9fd';
const grey = '#8d9bac';
function print(c, text, x, y, size, color = white, width = 600, mono = false) {
  c.font = mono ? '500 ' + size + 'px Plex,monospace' : 'italic 800 ' + size + 'px Condensed,sans-serif';
  c.fillStyle = color;
  c.fillText(String(text), x, y, width);
}
function feedSelector(kind) {
  return texture(
    960,
    (c, w, h) => {
      c.fillStyle = '#080c12';
      c.fillRect(0, 0, w, h);
      c.textAlign = 'center';
      for (let i = 0; i < 4; i++) {
        const x = i * 240;
        c.fillStyle = i === kind ? hues[i] : '#202835';
        c.fillRect(x + 5, 6, 230, h - 12);
        c.fillStyle = i === kind ? '#101720' : hues[i];
        c.fillRect(x + 16, 18, 208, 7);
        print(c, grades[i], x + 120, 108, 67, i === kind ? '#101720' : white, 210);
        print(c, names[i].toUpperCase(), x + 120, 153, 27, i === kind ? '#101720' : grey, 203, true);
      }
    },
    184,
  );
}
function jugLabel(kind) {
  return texture(
    488,
    (c, w, h) => {
      c.fillStyle = '#10131b';
      c.fillRect(0, 0, w, h);
      const hue = hues[kind];
      c.fillStyle = hue;
      c.fillRect(0, 0, w, 12);
      for (let i = 0; i < 4; i++) {
        c.save();
        c.translate(291 + i * 55, 246);
        c.transform(1, 0, -0.38, 1, 0, 0);
        c.fillRect(0, 0, 22, 194);
        c.restore();
      }
      print(c, 'BLOOD', 27, 81, 62);
      print(c, 'SERVICE', 243, 81, 62, hue, 213);
      print(c, grades[kind], 23, 248, 172, hue, 452);
      print(c, names[kind].toUpperCase(), 27, 316, 46, white, 359);
      print(c, 'REFILL     /    ' + String(kind + 1).padStart(2, '0'), 31, 393, 26, grey, 204, true);
    },
    440,
  );
}

export function transferDisplay(r, sim, now) {
  const m = sim.meter,
    bottle = m[136];
  if (r.flowBottle !== bottle) {
    r.flowBottle = bottle;
    r.setTexture(42, feedSelector(bottle));
    r.setTexture(43, jugLabel(bottle));
  }
  if (!r.flowPanel) {
    r.flowPanel = texture(768, () => {}, 432);
    r.setTexture(
      45,
      texture(
        640,
        (c, w, h) => {
          c.fillStyle = '#111821';
          c.fillRect(0, 0, w, h);
          c.fillStyle = '#b81429';
          c.fillRect(0, 0, w, 79);
          print(c, 'MVR     /     FLUID SERVICE', 24, 57, 42, white, 589, true);
          for (const [i, grade] of grades.entries()) {
            const y = 148 + i * 76;
            print(c, grade, 26, y, 51, hues[i], 154);
            print(c, names[i].toUpperCase(), 196, y, 41, white, 409, true);
            c.fillStyle = '#343c49';
            c.fillRect(22, y + 18, 587, 2);
          }
        },
        424,
      ),
    );
    r.setTexture(
      44,
      texture(
        512,
        (c, w, h) => {
          c.fillStyle = '#11151c';
          c.fillRect(0, 0, w, h);
          print(c, 'DRAIN', 24, 72, 64, white, 152);
          print(c, 'PULL DOWN', 214, 71, 49, '#ffb137', 268, true);
        },
        100,
      ),
    );
  }
  const id = m[130] + 4 * m[131] + 8 * sim.s.vehicle;
  if (r.flowNext > now && id === r.flowID) return;
  r.flowID = id;
  r.flowNext = now + 66;
  const d = transferReadout(m);
  const key = [
    m[130],
    m[131],
    m[132],
    d.status,
    d.secondary,
    d.result,
    m[136],
    m[138],
    m[139],
    Math.round(m[145] * 100),
    Math.round(m[146] * 100),
  ].join('.');
  if (key === r.flowStamp) return;
  r.flowStamp = key;
  const c = r.flowPanel.getContext('2d');
  c.fillStyle = '#090f16';
  c.fillRect(0, 0, 768, 432);
  c.textAlign = 'left';
  print(c, 'MVR   /   ' + (d.filling ? 'DISPENSE' : 'RECOVER'), 32, 48, 27, '#fa5062', 366, true);
  c.textAlign = 'right';
  print(c, d.name.toUpperCase() + '   ' + grades[m[130]], 734, 48, 28, hues[m[130]], 345, true);
  c.fillStyle = '#324151';
  c.fillRect(32, 70, 702, 2);
  c.textAlign = 'left';
  print(c, d.primary, 28, 208, 137, d.tone, 447);
  c.textAlign = 'right';
  print(c, d.secondary, 731, 202, 73, white, 223);
  c.textAlign = 'left';
  const step = 692 / 1.18;
  c.fillStyle = '#222c37';
  c.fillRect(35, 245, 692, 29);
  c.fillStyle = d.tone;
  c.fillRect(35, 245, Math.max(0, step * m[133]), 29);
  for (let i = 0; i < 12; i++) {
    c.fillStyle = '#10131a';
    c.fillRect(35 + (step * i) / 10, 257, 3, 17);
  }
  if (d.filling) {
    for (const edge of [m[147], m[148]]) {
      c.fillStyle = '#61ffc5';
      c.fillRect(35 + step * edge - 3, 233, 6, 54);
    }
  }
  print(c, d.status.toUpperCase(), 34, 348, 55, d.tone, 708);
  print(c, d.result.toUpperCase(), 36, 400, 29, grey, 466, true);
  c.textAlign = 'right';
  print(
    c,
    m[145]
      ? 'OPEN ' + Math.round(m[145] * 100) + '%'
      : m[146]
        ? 'TILT ' + Math.round(m[146] * 112) + '°'
        : d.filling
          ? grades[bottle]
          : 'CLOSED',
    731,
    400,
    29,
    white,
    265,
    true,
  );
  r.setTexture(41, r.flowPanel);
}
export const dispenserAction = (n) =>
  n === 222
    ? 'Drag down to drain'
    : n === 223
      ? 'Lift to pour'
      : n === 224
        ? 'Pump bleeder'
        : n >= 225 && n <= 228
          ? 'Load ' + names[n - 225] + ' · ' + grades[n - 225]
          : '';
