import { texture, clamp } from './graphics.js';
import { tabs, getTab } from './screens.js';
import { money, tools, serviceLabel } from './jobs.js';
import { rigReadout } from './instruments.js';
import { transferReadout } from './transfer.js';

const W = 720,
  H = 802;
const line = '#3a3e46',
  red = '#ec1939',
  text = '#eef0f3',
  gray = '#b9bec7',
  cyan = '#83e9fa',
  green = '#74e8ae',
  gold = '#ffbd59';
const font = (px = 22, bold = true) => (bold ? '700 ' : '500 ') + px + 'px Inter, Arial, sans-serif';
function wrap(ctx, txt, width, face, max = 4) {
  ctx.font = face;
  const lines = [];
  let t = '';
  for (const w of txt.split(' ')) {
    if (t && ctx.measureText(t + ' ' + w).width > width) {
      lines.push(t);
      t = '';
    }
    t += (t ? ' ' : '') + w;
  }
  if (t) lines.push(t);
  if (lines.length > max) {
    lines.length = max;
    lines[max - 1] += '…';
  }
  return lines;
}

export class Tablet {
  constructor(app, renderer) {
    this.a = app;
    this.r = renderer;
    this.surface = texture(W, () => {}, H);
    this.g = this.surface.getContext('2d');
    this.page = 0;
    this.count = 1;
    this.targets = [];
    this.changed = true;
    this.lastLive = 0;
    this.lastMessage = '';
    this.lastRevision = 0;
    this.lastPose = 0;
  }
  invalidate(reset = false) {
    this.changed = true;
    if (reset) this.page = 0;
  }
  hit(u, v) {
    if (u < 0 || v < 0 || u > 1 || v > 1) return '';
    const x = u * W,
      y = v * H;
    return this.targets.find((t) => x >= t.x && x < t.x + t.w && y >= t.y && y < t.y + t.h)?.cmd || '';
  }
  press(cmd) {
    if (cmd === '@prev' || cmd === '@next') {
      this.page = clamp(this.page + (cmd === '@prev' ? -1 : 1), 0, this.count - 1);
      this.invalidate();
    } else if (cmd === '@dock') this.a.station(0);
    else if (cmd === '@hide') this.a.station(1);
    else if (cmd === '@action') {
      const first = this.a.model.items.find((i) => i.mood === 'primary');
      if (first) this.a.act(first.cmd);
    } else if (!cmd.startsWith('@')) this.a.act(cmd);
  }
  box(x, y, w, h, color, rad = 7) {
    const g = this.g;
    g.fillStyle = color;
    g.beginPath();
    g.roundRect(x, y, w, h, rad);
    g.fill();
  }
  line(str, x, y, face = font(), color = text, max = W - 44, align = 'left') {
    const g = this.g;
    g.font = face;
    g.fillStyle = color;
    g.textBaseline = 'middle';
    g.textAlign = align;
    g.fillText(str, x, y, max);
  }
  button(x, y, w, h, txt, cmd, bg = '#292d34', color = text, size = 21) {
    this.box(x, y, w, h, bg);
    this.line(txt, x + w / 2, y + h / 2 + 1, font(size), color, w - 12, 'center');
    if (cmd) this.targets.push({ x, y, w, h, cmd });
  }
  measure(i) {
    if (i.kind === 'note' || i.kind === 'cue')
      return 20 + wrap(this.g, i.text, W - 80, font(21, false)).length * 27;
    if (i.kind === 'meter') return i.type === 'drive' && !this.a.sim.meter[13] ? 199 : 109;
    if (i.kind === 'title' || i.kind === 'row') return 37;
    if (i.kind === 'tokens' || i.kind === 'swatches') return 61 * Math.ceil(i.items.length / 6);
    if (i.kind === 'lot') return 192;
    if (i.kind === 'wheel') return 136;
    if (i.kind === 'button' && i.sub) return 86;
    return 63;
  }
  item(i, y, h) {
    const right = W - 26,
      w = W - 52;
    const active = i.mood === 'enabled' || i.mood === 'ok',
      warn = i.mood === 'fault' || i.mood === 'warn';
    const ink = active ? green : warn ? gold : i.mood === 'working' ? cyan : gray;
    const lineHeight = h - 7;
    const mid = y + lineHeight / 2;
    if (i.kind === 'button') {
      const bg = i.mood === 'primary' ? red : active ? '#214438' : '#292d34';
      this.box(23, y, W - 46, lineHeight, bg);
      this.line(i.text, 43, i.sub ? y + 25 : mid, font(23), text, i.right ? 404 : W - 86);
      if (i.right) this.line(i.right, right - 12, i.sub ? y + 25 : mid, font(20), ink, 218, 'right');
      if (i.sub) this.line(i.sub, 43, y + 55, font(18, false), i.mood === 'primary' ? text : gray, W - 86);
      if (i.cmd) this.targets.push({ x: 23, y, w: W - 46, h: lineHeight, cmd: i.cmd });
    } else if (i.kind === 'note' || i.kind === 'cue') {
      const quote = i.kind === 'cue';
      if (quote) {
        this.box(24, y, 4, lineHeight, red, 1);
        this.box(31, y, W - 55, lineHeight, '#20232a');
      }
      const f = font(21, false);
      const lines = wrap(this.g, i.text, W - 80, f);
      lines.forEach((str, j) =>
        this.line(str, quote ? 43 : 28, y + 19 + j * 27, f, quote ? text : ink, W - 80),
      );
    } else if (i.kind === 'title' || i.kind === 'row') {
      this.line(
        i.kind === 'title' ? i.text.toUpperCase() : i.text,
        26,
        mid,
        font(i.kind === 'title' ? 18 : 21),
        i.kind === 'title' ? gray : text,
        416,
      );
      this.line(i.right, right, mid, font(19), ink, 232, 'right');
    } else if (i.kind === 'control') {
      this.line(i.text, 27, mid, font(21), text, 299);
      this.button(335, y, 66, lineHeight, '−', i.less);
      this.line(
        i.less === 'gas:-5' ? Math.round(this.a.throttle) + '%' : i.value,
        512,
        mid,
        font(21),
        cyan,
        202,
        'center',
      );
      this.button(626, y, 68, lineHeight, '+', i.more);
    } else if (i.kind === 'swatches' || i.kind === 'tokens' || i.kind === 'lot') {
      const n = i.kind === 'lot' ? 3 : Math.min(6, i.items.length);
      const width = (W - 44) / n;
      i.items.forEach((v, j) => {
        const selected = v.cmd?.startsWith('throttle:')
          ? v.cmd === 'throttle:' + Math.round(this.a.throttle)
          : v.selected;
        const x = 26 + (j % n) * width,
          top = y + Math.floor(j / n) * 61;
        this.button(
          x,
          top,
          width - 8,
          53,
          v.hex ? (v.selected ? '✓' : '') : v.done ? '✓' : v.text,
          v.done ? '' : v.cmd,
          v.hex || (v.done ? '#1e4432' : selected ? red : '#303640'),
          v.hex && v.selected ? '#101216' : text,
        );
        if (v.hex && v.selected) {
          this.g.strokeStyle = '#fff';
          this.g.lineWidth = 4;
          this.g.strokeRect(x + 1, top + 1, width - 10, 51);
        }
      });
    } else if (i.kind === 'bar') {
      this.line(i.text, 26, y + 17, font(20), text, 385);
      this.line(i.right, right, y + 17, font(20), ink, 205, 'right');
      this.box(26, y + 38, w, 7, line, 3);
      this.box(26, y + 38, w * clamp(i.value, 0, 1), 7, warn ? gold : green, 3);
    } else if (i.kind === 'wheel') {
      for (let j = 0; j < 8; j++) {
        const x = 26 + (w / 4) * (j % 4),
          top = y + Math.floor(j / 4) * 64;
        this.button(
          x,
          top,
          w / 4 - 7,
          56,
          j * 45 + '°',
          'sector:' + j,
          i.choice === j ? red : '#333840',
          j === i.sector ? gold : text,
        );
      }
    } else if (i.kind === 'meter') {
      const m = this.a.sim.meter;
      if (i.type === 'rig') {
        const { primary, secondary, status, color, result, tone, level } =
          this.a.s.view === 15 ? transferReadout(m) : rigReadout(m);
        this.line(primary, 27, y + 24, font(27), tone, 325);
        this.line(secondary, right, y + 24, font(25), text, 290, 'right');
        this.box(26, y + 50, w, 9, line);
        this.box(26, y + 50, w * level, 9, tone);
        this.line(status, 27, y + 82, font(20), text, 366);
        this.line(result, right, y + 82, font(21), color, 263, 'right');
      } else if (i.type === 'drive') {
        this.line(
          Math.round(m[3]) + ' km/h  ·  ' + Math.round(m[5]) + ' m  ·  ' + m[10] + '/6 gates',
          26,
          y + 18,
          font(23),
          text,
        );
        this.box(27, y + 51, w, 12, line);
        this.box(27 + w * (0.353 + m[14] * 0.078), y + 51, w * 0.294, 12, green);
        this.box(23 + w * (0.5 + m[4] * 0.078), y + 44, 9, 26, '#fff');
        this.line(
          (m[11] === 6
            ? 'Finish   ' + Math.ceil(360 - m[5])
            : 'Next gate   ' + Math.max(0, Math.ceil((m[11] + 1) * 55 - m[5]))) +
            ' m    ·    ' +
            m[7].toFixed(2) +
            ' s',
          26,
          y + 92,
          font(20),
          gray,
        );
        if (!m[13])
          ['◀', '▶', 'Brake', 'Gas'].forEach((label, j) =>
            this.button(
              26 + (j * w) / 4,
              y + 117,
              w / 4 - 6,
              67,
              label,
              ['@left', '@right', '@brake', '@gas'][j],
              j === 3 ? red : '#373d48',
            ),
          );
      } else {
        this.line(
          Math.round(m[0]) + ' rpm    ' + Math.round(m[1]) + ' hp    ' + m[6].toFixed(1) + ' / 2.4 s',
          26,
          y + 23,
          font(24),
          text,
        );
        this.box(26, y + 52, w, 18, line);
        this.box(26 + w * 0.72, y + 52, w * 0.2, 18, green);
        this.box(26 + w * 0.92, y + 52, w * 0.08, 18, red);
        this.box(22 + w * clamp(m[0] / m[9], 0, 1), y + 44, 8, 34, text);
      }
    }
  }
  draw(now) {
    const { a } = this,
      { s, model } = a;
    const live = s.view === 6 || s.view === 7 || s.view === 14 || s.view === 15 || a.stroke;
    if (
      !this.changed &&
      this.lastRevision === a.revision &&
      this.lastMessage === a.note &&
      !(live && now - this.lastLive > 96)
    )
      return;
    this.lastLive = now;
    this.changed = false;
    this.lastMessage = a.note;
    this.lastRevision = a.revision;
    this.targets.length = 0;
    const ctx = this.g;
    ctx.fillStyle = '#101216';
    ctx.fillRect(0, 0, W, H);
    this.box(0, 0, W, 60, '#1c2027', 0);
    this.line('BLOOD   /   BAY 01', 24, 31, '700 21px Condensed, sans-serif', text, 203);
    this.line(a.saves.free ? 'SANDBOX' : money(s.cash), 245, 31, font(20), green, 140);
    this.button(407, 7, 89, 46, 'View', 'page:views', '#363a43', text, 17);
    this.button(503, 7, 99, 46, 'Setup', 'page:options', '#363a43', text, 17);
    this.button(609, 7, 91, 46, 'Dock', '@dock', '#363a43', text, 17);
    const left = model.back ? 102 : 25;
    if (model.back) this.button(24, 78, 62, 63, '←', 'back', '#2b3038', text, 26);
    this.line(model.kicker.toUpperCase(), left, 86, '500 17px Plex,monospace', '#ff5d71', W - left - 25);
    this.line(model.name.toUpperCase(), left, 124, '700 39px Condensed, sans-serif', text, W - left - 26);
    let pages = [[]],
      height = 0;
    for (const item of model.items) {
      const h = this.measure(item);
      if (height + h > 456) {
        pages.push([]);
        height = 0;
      }
      pages.at(-1).push([item, height, h]);
      height += h;
    }
    this.count = pages.length;
    this.page = Math.min(this.count - 1, this.page);
    for (const [item, y, h] of pages[this.page]) this.item(item, 157 + y, h);
    const action = model.items.find((item) => item.mood === 'primary');
    const displayed = this.targets.some((t) => t.cmd === action?.cmd);
    if (this.count > 1) {
      this.button(
        23,
        615,
        83,
        48,
        '‹',
        this.page > 0 ? '@prev' : '',
        '#303640',
        this.page > 0 ? text : gray,
        29,
      );
      this.line(this.page + 1 + ' / ' + this.count, 166, 640, font(20), gray, 100, 'center');
      this.button(
        226,
        615,
        83,
        48,
        '›',
        this.page + 1 < this.count ? '@next' : '',
        '#303640',
        this.page + 1 < this.count ? text : gray,
        29,
      );
    }
    if (action && !displayed) this.button(323, 615, 373, 48, action.text, '@action', red, text, 19);
    else if (s.active && ![6, 7, 12].includes(s.view))
      this.button(
        323,
        615,
        373,
        48,
        tools[s.tool].name + '   /   In hand',
        'page:tools',
        '#23272e',
        cyan,
        18,
      );
    const message = a.stroke
      ? (a.stroke.instruction || serviceLabel(s, a.stroke.step)) +
        '   ' +
        Math.floor(a.stroke.progress * 100) +
        '%'
      : a.note;
    this.line(
      message || s.car.year + ' ' + s.car.make + ' ' + s.car.name + '   /   ' + s.hp + ' hp',
      26,
      693,
      font(19),
      a.tone === 'error' && message ? gold : gray,
      W - 52,
    );
    if (a.stroke) this.box(22, 711, (W - 44) * a.stroke.progress, 5, cyan);
    const names = ['Order', 'Parts', 'Tools', 'Build', 'Jobs', 'Shop'];
    for (let i = 0; i < tabs.length; i++) {
      const selected = getTab(a.page) === tabs[i][0];
      this.button(
        i * 118 + 9,
        728,
        112,
        58,
        names[i],
        'page:' + tabs[i][0],
        selected ? red : '#242932',
        text,
        19,
      );
    }
    this.r.setTexture(4, this.surface);
  }
}
