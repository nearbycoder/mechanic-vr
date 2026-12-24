// The CSS display and the physical 16:9 workshop monitor share one buffer.
// X is shaft speed. Power and torque use one labelled numerical scale.
import { clamp } from './graphics.js';

const W = 640,
  H = 360,
  L = 72,
  R = 605,
  T = 86,
  B = 283;
const X = (k) => L + (R - L) * k;
const colors = ['#ff4057', '#50d4fc'];
const dark = '#0c1118',
  ink = '#ebf2fa',
  light = '#acbdce',
  mint = '#56efb7';
const mono = '500 20px Plex,monospace';

function line(c, x, y, x1, y1, color, w = 1) {
  c.strokeStyle = color;
  c.lineWidth = w;
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(x1, y1);
  c.stroke();
}

function label(c, t, x, y, color, font = mono, align = 'left') {
  c.fillStyle = color;
  c.font = font;
  c.textAlign = align;
  c.fillText(t, x, y);
}

export class PowerChart {
  constructor(g, app) {
    this.g = g;
    this.a = app;
    this.ctx = g.getContext('2d');
    // Blood XR UVs start at the bottom. The DOM control and its pointer
    // coordinates start at the top. Reuse one flipped texture per run.
    this.screen = document.createElement('canvas');
    this.screen.width = W;
    this.screen.height = H;
    this.upload = this.screen.getContext('2d', { alpha: false });
    this.upload.setTransform(1, 0, 0, -1, 0, H);
    this.next = 0;
    this.done = false;
    this.samples = app.sim.curve();
    // The same car before the repair, when its arrival was recorded.
    this.past = app.sim.pastCurve();
    if (this.past && !this.past.some((n, i) => Math.abs(n - this.samples[i]) > 1)) this.past = null;
    this.max = Math.max(...this.samples);
    const step = this.max < 210 ? 20 : this.max < 510 ? 50 : 100;
    this.max = Math.ceil((this.max * 1.046) / (4 * step)) * 4 * step;
    const trace = (from) =>
      colors.map((_, i) => {
        const p = new Path2D();
        for (let j = 0; j < 65; j++) p.lineTo(X(j / 64), this.y(from[2 * j + i]));
        return p;
      });
    this.paths = trace(this.samples);
    if (this.past) this.old = trace(this.past)[0];
    // Touch anywhere on the plot to set an RPM target. Keep the small
    // physical lever usable without needing precise screen coordinates.
    const scrub = (e) => {
      if (app.xr || app.s.view !== 6 || app.sim.meter[13]) return;
      const m = app.sim.meter;
      const rect = g.getBoundingClientRect();
      const k = clamp((((e.clientX - rect.x) * W) / rect.width - L) / (R - L), 0, 1);
      app.setLever((100 * (k * m[9] - m[19])) / (m[9] - m[19]));
    };
    g.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || !e.isPrimary) return;
      e.preventDefault();
      g.setPointerCapture(e.pointerId);
      scrub(e);
    });
    g.addEventListener('pointermove', (e) => {
      if (g.hasPointerCapture(e.pointerId)) scrub(e);
    });
    g.addEventListener('keydown', (e) => {
      const t = app.throttle;
      const action = {
        ArrowRight: t + 1,
        ArrowLeft: t - 1,
        PageUp: t + 5,
        PageDown: t - 5,
        Home: 0,
        End: 100,
      }[e.key];
      if (action !== undefined) {
        e.preventDefault();
        e.stopPropagation();
        app.setLever(action);
      }
    });
  }
  y(v) {
    return B - (v * (B - T)) / this.max;
  }
  draw(r, now) {
    const { ctx: c, g, a } = this;
    const m = a.sim.meter;
    if ((now < this.next || this.done) && this.done === !!m[13]) return;
    this.done = !!m[13];
    this.next = now + (a.xr ? 110 : 66);
    const k = clamp(m[0] / m[9], 0, 1);
    const band = k > 0.92 ? '#ff5365' : k >= 0.72 ? mint : ink;
    c.fillStyle = dark;
    c.fillRect(0, 0, W, H);
    c.fillStyle = '#19212c';
    c.fillRect(0, 0, W, 64);
    const format = 'italic 700 35px Condensed,sans-serif';
    label(c, Math.round(m[1]) + ' HP', 22, 45, colors[0], format);
    label(c, Math.round(m[2]) + ' Nm', 212, 45, colors[1], format);
    label(c, Math.round(m[0]).toLocaleString('en-US') + ' RPM', 615, 45, band, format, 'right');
    c.fillStyle = '#0f342b';
    c.fillRect(X(0.72), T, X(0.92) - X(0.72), B - T);
    c.fillStyle = '#391722';
    c.fillRect(X(0.92), T, R - X(0.92), B - T);
    for (let j = 0; j <= 4; j++) {
      const val = (this.max * j) / 4;
      line(c, L, this.y(val), R, this.y(val), '#37414e');
      label(c, val, L - 12, this.y(val) + 6, light, mono, 'right');
    }
    for (let i = 0; i <= 8; i++) {
      const x = X(i / 8);
      line(c, x, T, x, B, '#303d4d');
      if (!(i % 2)) label(c, Math.round((i * m[9]) / 8), x, B + 27, light, mono, 'center');
    }
    for (let j = 0; j < 2; j++) {
      c.lineWidth = 3;
      c.setLineDash([6, 6]);
      c.globalAlpha = 0.5;
      c.strokeStyle = colors[j];
      c.stroke(this.paths[j]);
      c.setLineDash([]);
      c.globalAlpha = 1;
      c.save();
      c.beginPath();
      c.rect(X(m[19] / m[9]), T - 4, X(m[23]) - X(m[19] / m[9]) + 2, B - T + 8);
      c.clip();
      c.lineWidth = 4;
      c.stroke(this.paths[j]);
      c.restore();
    }
    if (this.old) {
      c.lineWidth = 3;
      c.strokeStyle = '#aeb9c6';
      c.setLineDash([3, 5]);
      c.stroke(this.old);
      c.setLineDash([]);
      const dead = Math.max(...this.past) < 1;
      label(c, dead ? 'BEFORE: WOULD NOT START' : 'BEFORE', X(0.04), dead ? B - 10 : T + 22, '#c4ceda');
    }
    line(c, X(k), T - 3, X(k), B, band, 2.5);
    for (let j = 0; j < 2; j++) {
      c.beginPath();
      c.arc(X(k), this.y(m[1 + j]), 6.5, 0, Math.PI * 2);
      c.fillStyle = colors[j];
      c.fill();
      c.strokeStyle = dark;
      c.lineWidth = 2;
      c.stroke();
    }
    const t = Math.round(a.throttle);
    const gain = this.past ? Math.round(m[8] - Math.max(...this.past.filter((_, i) => !(i % 2)))) : 0;
    label(
      c,
      this.done ? 'RUN VERIFIED' : k > 0.92 ? 'EASE OFF' : k >= 0.72 ? 'HOLD STEADY' : 'RAISE RPM',
      22,
      345,
      this.done ? mint : band,
    );
    label(
      c,
      this.done
        ? (gain > 1 ? '+' + gain + ' HP    ' : '') + 'PEAK   ' + Math.round(m[8]) + ' HP'
        : t + '%   THROTTLE',
      615,
      345,
      light,
      mono,
      'right',
    );
    line(c, 217, 337, 412, 337, '#384250', 8);
    line(c, 217, 337, 217 + 195 * clamp(m[6] / 2.4, 0, 1), 337, mint, 8);
    g.setAttribute('aria-valuenow', String(t));
    g.setAttribute('aria-valuetext', t + ' percent, ' + Math.round(m[0]) + ' RPM');
    g.setAttribute('aria-disabled', String(this.done));
    if (!a.xr && !this.done) {
      const node = document.querySelector('#content .control .counter b');
      if (node) node.textContent = t + '%';
      for (const b of document.querySelectorAll('#content [data-do^="throttle:"]'))
        b.classList.toggle('selected', b.dataset.do === 'throttle:' + t);
    }
    this.upload.drawImage(g, 0, 0);
    r.setTexture(12, this.screen);
  }
}
