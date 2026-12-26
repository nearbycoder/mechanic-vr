// Printed and lit surfaces of the workstation. Each canvas is redrawn only
// when its words change, so a still scene uploads nothing.
import { texture } from './graphics.js';
import { money } from './jobs.js';

const face = (px, weight = 700) => weight + ' ' + px + 'px Inter, Arial, sans-serif';
export function wrap(g, text, width, max = 3) {
  const out = [];
  let row = '';
  for (const word of String(text).split(' ')) {
    if (row && g.measureText(row + ' ' + word).width > width) {
      out.push(row);
      row = '';
    }
    row += (row ? ' ' : '') + word;
  }
  if (row) out.push(row);
  if (out.length > max) {
    out.length = max;
    out[max - 1] += '…';
  }
  return out;
}
const round = (g, x, y, w, h, r, color) => {
  g.fillStyle = color;
  g.beginPath();
  g.roundRect(x, y, w, h, r);
  g.fill();
};
const write = (g, text, x, y, font, color, max, align = 'left') => {
  g.font = font;
  g.fillStyle = color;
  g.textAlign = align;
  g.textBaseline = 'alphabetic';
  g.fillText(text, x, y, max);
};

const star = (g, x, y, r, color) => {
  g.fillStyle = color;
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5 - Math.PI / 2,
      k = i % 2 ? r * 0.44 : r;
    g.lineTo(x + k * Math.cos(a), y + k * Math.sin(a));
  }
  g.fill();
};

export class Cards {
  constructor(r) {
    this.r = r;
    this.made = {};
    this.keys = {};
  }
  put(slot, w, h, key, draw) {
    if (this.keys[slot] === key) return;
    this.keys[slot] = key;
    const surface = (this.made[slot] ??= texture(w, () => {}, h));
    const g = surface.getContext('2d');
    g.clearRect(0, 0, w, h);
    draw(g, w, h);
    this.r.setTexture(slot, surface);
  }
  /** The instructor's card. */
  coach({ title, text, note, tone, chip, share, live, sequence, active, loose, fitting }) {
    this.put(
      51,
      820,
      410,
      [title, text, note, tone, chip, Math.round(share * 200), live, sequence, active, loose, fitting].join(
        '|',
      ),
      (g, w, h) => {
        g.font = face(37, 500);
        const rows = wrap(g, text, w - 92, 3);
        // The panel is only as tall as its words, and sits on the edge
        // nearest to the work.
        const tall = Math.min(h, 196 + rows.length * 47 + (note || sequence ? 56 : 0) + 18);
        const top = h - tall;
        const edge = tone === 'warn' ? '#ffb53b' : live ? '#5dffa9' : '#54cdf5';
        round(g, 0, top, w, tall, 34, '#0b0e14');
        round(g, 0, top, 14, tall, 7, edge);
        g.strokeStyle = '#364354';
        g.lineWidth = 3;
        g.beginPath();
        g.roundRect(1.5, top + 1.5, w - 3, tall - 3, 33);
        g.stroke();
        g.font = face(21);
        round(g, 44, top + 30, Math.min(w - 88, g.measureText(chip).width + 40), 38, 19, '#222b37');
        write(g, chip, 64, top + 57, face(21), '#9fdcf5', w - 120);
        write(g, title, 44, top + 133, face(57, 800), '#ffffff', w - 84);
        rows.forEach((row, i) => write(g, row, 44, top + 190 + i * 47, face(37, 500), '#e4eaf2', w - 84));
        if (note) write(g, note, 44, h - 47, face(29), tone === 'warn' ? '#ffb53b' : '#7dfcbf', w - 84);
        if (sequence) {
          const pitch = Math.min(126, (w - 88) / sequence.length);
          sequence.forEach((i, n) => {
            const x = 44 + pitch * n;
            const done = !!(loose & (1 << i)) !== fitting;
            const current = i === active;
            if (n) write(g, '→', x - 21, h - 56, face(36), '#acbacb', 36, 'center');
            round(g, x, h - 95, pitch - 42, 54, 12, current ? '#78e5ff' : done ? '#154f42' : '#283240');
            write(
              g,
              String(i + 1),
              x + (pitch - 42) / 2,
              h - 55,
              face(38, 800),
              current ? '#081320' : done ? '#97ffc8' : '#e4eaf2',
              pitch - 50,
              'center',
            );
          });
        }
        round(g, 44, h - 28, w - 88, 8, 4, '#2a323e');
        if (share > 0) round(g, 44, h - 28, Math.max(8, (w - 88) * Math.min(1, share)), 8, 4, '#24d27a');
      },
    );
  }
  /** The monitor above the tray. */
  monitor({ head, name, lines, go, cash }) {
    this.put(52, 640, 334, [head, name, go, cash, ...lines.flat()].join('|'), (g, w, h) => {
      g.fillStyle = '#0c0f15';
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#cf1b34';
      g.fillRect(0, 0, w, 52);
      write(g, head, 22, 36, face(24, 800), '#fff', w - 210);
      write(g, cash, w - 22, 36, face(24, 800), '#fff', 170, 'right');
      write(g, name, 22, 104, face(38, 800), '#fff', w - 44);
      lines.slice(0, 3).forEach(([a, b, color], i) => {
        const y = 150 + i * 39;
        write(g, a, 22, y, face(24, 500), '#aab5c4', w * 0.5);
        write(g, b, w - 22, y, face(24), color || '#fff', w * 0.52, 'right');
      });
      round(g, 16, h - 66, w - 32, 50, 12, go ? '#0f6c41' : '#20262f');
      g.fillStyle = go ? '#24d27a' : '#56606e';
      g.beginPath();
      g.arc(46, h - 41, 13, 0, 7);
      g.fill();
      write(g, go || 'Working', 72, h - 32, face(26, 800), go ? '#fff' : '#8d99a8', w - 104);
    });
  }
  tag(name) {
    this.put(53, 384, 96, name, (g, w, h) => {
      round(g, 0, 0, w, h, 26, '#0b0e14');
      write(g, name, w / 2, 62, face(40, 800), '#fff', w - 36, 'center');
    });
  }
  crate(name, price) {
    this.put(54, 384, 144, name + price, (g, w, h) => {
      g.fillStyle = '#f3efe4';
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#cf1b34';
      g.fillRect(0, 0, w, 15);
      write(g, name, 18, 70, face(38, 800), '#14181f', w - 36);
      write(g, price, 18, 122, face(38, 800), '#b3142b', w - 36);
      write(g, 'NEW', w - 18, 121, face(28, 800), '#6b6f77', 90, 'right');
    });
  }
  /** One paper work order. */
  order(i, o) {
    this.put(55 + i, 400, 516, JSON.stringify(o), (g, w, h) => {
      g.fillStyle = o.locked ? '#c9c4b8' : '#f7f3e8';
      g.fillRect(0, 0, w, h);
      write(g, 'WORK ORDER', 24, 78, face(23, 800), '#b3142b', w - 48);
      write(g, o.car, 24, 126, face(39, 800), '#14181f', w - 48);
      write(g, o.kind, 24, 160, face(23, 500), '#5c626c', w - 48);
      g.fillStyle = '#d5cfc0';
      g.fillRect(24, 180, w - 48, 2);
      g.font = face(28, 500);
      wrap(g, o.note, w - 48, 5).forEach((row, k) =>
        write(g, row, 24, 222 + k * 38, face(28, 500), '#242a33', w - 48),
      );
      write(g, o.locked ? o.lock : 'PAYS', 24, h - 62, face(23, 800), '#5c626c', w - 48);
      if (!o.locked) write(g, money(o.pay), 24, h - 22, face(45, 800), '#0d7a45', w - 48);
      if (!o.locked) write(g, o.level, w - 24, h - 24, face(23), '#5c626c', 170, 'right');
    });
  }
  /** A suspect: what it would have done, and the stamp once it is cleared. */
  suspect(i, o) {
    this.put(55 + i, 400, 516, 'suspect' + JSON.stringify(o), (g, w, h) => {
      g.fillStyle = o.out ? '#c9c4b8' : '#f7f3e8';
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#1c5f8a';
      g.fillRect(0, 0, w, 14);
      write(g, 'SUSPECT ' + 'ABC'[i], 24, 82, face(24, 800), '#1c5f8a', w - 48);
      g.font = face(41, 800);
      const name = wrap(g, o.name, w - 48, 2);
      name.forEach((row, k) => write(g, row, 24, 134 + k * 44, face(41, 800), '#14181f', w - 48));
      const top = 134 + (name.length - 1) * 44 + 24;
      g.fillStyle = '#d5cfc0';
      g.fillRect(24, top, w - 48, 2);
      write(g, 'IF IT FAILED', 24, top + 42, face(21, 800), '#5c626c', w - 48);
      g.font = face(33, 500);
      wrap(g, o.sign, w - 48, 5).forEach((row, k) =>
        write(g, row, 24, top + 86 + k * 42, face(33, 500), '#242a33', w - 48),
      );
      if (!o.out) return;
      g.save();
      g.translate(w / 2, h - 92);
      g.rotate(-0.13);
      g.strokeStyle = '#b3142b';
      g.lineWidth = 7;
      g.strokeRect(-168, -44, 336, 82);
      write(g, 'RULED OUT', 0, 16, face(48, 800), '#b3142b', 320, 'center');
      g.restore();
    });
  }
  /** A choice of what to do with the car next. */
  ticket(i, o) {
    this.put(55 + i, 400, 516, 'ticket' + JSON.stringify(o), (g, w, h) => {
      g.fillStyle = '#f7f3e8';
      g.fillRect(0, 0, w, h);
      g.fillStyle = o.tone;
      g.fillRect(0, 0, w, 104);
      write(g, o.head, 24, 84, face(32, 800), '#ffffff', w - 48);
      g.font = face(46, 800);
      wrap(g, o.title, w - 48, 2).forEach((row, k) =>
        write(g, row, 24, 174 + k * 50, face(46, 800), '#14181f', w - 48),
      );
      g.font = face(32, 500);
      wrap(g, o.text, w - 48, 3).forEach((row, k) =>
        write(g, row, 24, 290 + k * 42, face(32, 500), '#242a33', w - 48),
      );
      write(g, o.foot, 24, h - 34, face(o.foot.length > 9 ? 29 : 52, 800), o.tone, w - 48);
    });
  }
  /** The bill, on the instructor's card. */
  receipt(o) {
    this.put(51, 820, 410, 'bill' + JSON.stringify(o), (g, w, h) => {
      round(g, 0, 0, w, h, 34, '#0b0e14');
      write(g, 'PAID  ·  ' + o.name.toUpperCase(), 44, 62, face(25, 800), '#9fdcf5', w - 330);
      if (o.caption) write(g, o.caption, w - 44, 62, face(21, 600), '#ffdb86', 278, 'right');
      write(g, o.pay, 40, 152, face(92, 800), '#5dffa9', 400);
      o.lines.slice(0, 4).forEach(([a, b], i) => {
        write(g, a, 44, 206 + i * 38, face(28, 500), '#c4ceda', 260);
        write(g, b, 420, 206 + i * 38, face(28, 700), '#ffffff', 130, 'right');
      });
      if (o.stars)
        ['Right call', 'Clean work', 'Road proven'].forEach((name, i) => {
          const y = 104 + i * 66;
          star(g, 506, y, 25, o.stars[i] ? '#ffc53b' : '#303947');
          write(g, name, 546, y + 11, face(31, 700), o.stars[i] ? '#ffffff' : '#8391a3', 240);
        });
      if (o.streak > 1) write(g, o.streak + ' clean in a row', 546, 300, face(27, 700), '#ffc53b', 240);
      write(g, o.rank, 44, h - 46, face(27, 800), o.up ? '#ffc53b' : '#ffffff', 380);
      if (o.next) write(g, o.next, w - 44, h - 46, face(24, 500), '#9fb0c4', 370, 'right');
      round(g, 44, h - 30, w - 88, 10, 5, '#2a323e');
      round(g, 44, h - 30, Math.max(10, (w - 88) * o.share), 10, 5, o.up ? '#ffc53b' : '#54cdf5');
    });
  }
  /** The plate beside the ignition key. */
  plate() {
    this.put(59, 384, 130, 'key', (g, w, h) => {
      g.fillStyle = '#1a1e25';
      g.fillRect(0, 0, w, h);
      write(g, 'IGN', 30, 84, face(52, 800), '#ffc65c', 190);
      write(g, 'REV', w - 30, 84, face(52, 800), '#ff6b73', 130, 'right');
    });
  }
  bar() {
    this.put(58, 1024, 138, 'bar', (g, w, h) => {
      g.fillStyle = '#1a1e25';
      g.fillRect(0, 0, w, h);
      // Printed beside each cap, in the same coordinates as the buttons.
      const x = (at) => w * (0.5 + at / 0.728);
      const pair = (a, b, word, color) => {
        write(g, '▲', x(a) - 8, 126, face(19, 800), color, 40, 'center');
        write(g, '▼', x(b) + 8, 126, face(19, 800), color, 40, 'center');
        write(g, word, x((a + b) / 2), 126, face(19, 800), color, 96, 'center');
      };
      write(g, 'GO', x(-0.244), 82, face(47, 800), '#5dffa9', 130);
      write(g, 'TABLET', x(-0.098), 126, face(19, 800), '#8fdcf6', 130, 'center');
      pair(0.022, 0.112, 'LIFT', '#ffc65c');
      pair(0.223, 0.313, 'HEIGHT', '#d3bcff');
    });
  }
}
