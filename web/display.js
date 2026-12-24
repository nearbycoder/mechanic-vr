import { icon, iconize } from './icons.js';
import { tabs, getTab } from './screens.js';
import {
  money,
  duration,
  tools,
  toolIcon,
  systems,
  carName,
  ranks,
  label,
  jobName,
  viewList,
  serviceLabel,
  guided,
  fasteners,
  loose,
  has,
} from './jobs.js';
import { clamp } from './graphics.js';
import { PowerChart } from './dyno.js';
import { benchReadout } from './bench.js';
import { toolReading } from './turn.js';

export const byId = (id) => document.getElementById(id);
const esc = (value) =>
  String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
const action = (cmd, t, cls = '', tip = '', opt = '') =>
  '<button class="' +
  cls +
  '" ' +
  (cmd ? 'data-do="' + esc(cmd) + '"' : 'disabled') +
  (tip ? ' title="' + esc(tip) + '" aria-label="' + esc(tip) + '"' : '') +
  ' ' +
  opt +
  '>' +
  t +
  '</button>';
function html(x) {
  const name = esc(x.text),
    value = esc(x.right);
  switch (x.kind) {
    case 'note':
      return '<p class="row-note ' + x.mood + '">' + name + '</p>';
    case 'cue':
      return '<blockquote class="quote">“' + name + '”</blockquote>';
    case 'row':
      return '<div class="line ' + x.mood + '"><span>' + name + '</span><b>' + value + '</b></div>';
    case 'title':
      return '<div class="row-title"><span>' + name + '</span><span>' + value + '</span></div>';
    case 'bar':
      return (
        '<div class="' +
        x.mood +
        '"><div class="bar-info"><span>' +
        name +
        '</span><b>' +
        value +
        '</b></div><div class="progress"><i style="width:' +
        clamp(x.value * 100, 0, 100) +
        '%"></i></div></div>'
      );
    case 'control':
      return (
        '<div class="control">' +
        name +
        '<div class="counter">' +
        action(x.less, icon('minus', 15), 'icon-button', 'Decrease ' + x.text) +
        '<b>' +
        esc(x.value) +
        '</b>' +
        action(x.more, icon('plus', 15), 'icon-button', 'Increase ' + x.text) +
        '</div></div>'
      );
    case 'button':
      return action(
        x.cmd,
        (x.icon ? icon(x.icon, x.mood === 'primary' ? 18 : 17) : '') +
          '<span class="name">' +
          name +
          (x.sub ? '<small>' + esc(x.sub) + '</small>' : '') +
          '</span>' +
          (value ? '<span class="val">' + value + '</span>' : ''),
        'choice ' + x.mood,
      );
    case 'tokens':
    case 'lot':
      return (
        '<div class="' +
        (x.kind === 'lot' ? 'lot' : 'token-row ' + (x.items.length > 5 ? 'many' : '')) +
        '">' +
        x.items
          .map((item) =>
            action(
              item.done ? '' : item.cmd,
              item.done ? icon('check', 16) : esc(item.text),
              'token ' + (item.done ? 'done' : item.selected ? 'selected' : ''),
              item.done ? item.text + ' complete' : '',
            ),
          )
          .join('') +
        '</div>'
      );
    case 'swatches':
      return (
        '<div class="swatches">' +
        x.items
          .map((v) =>
            action(
              v.cmd,
              '',
              'swatch ' + (v.selected ? 'selected' : ''),
              v.name,
              'style="--color:' +
                (v.edge
                  ? 'linear-gradient(150deg,' +
                    v.hex +
                    ',' +
                    v.edge +
                    ' 40%,#ffffffba 50%,' +
                    v.edge +
                    ' 60%,' +
                    v.hex +
                    ')'
                  : v.hex) +
                '" aria-pressed="' +
                v.selected +
                '"',
            ),
          )
          .join('') +
        '</div>'
      );
    case 'wheel':
      return (
        '<div class="balance-wheel">' +
        Array.from({ length: 8 }, (_, i) =>
          action(
            'sector:' + i,
            i * 45 + '°',
            'token ' + (i === x.sector ? 'heavy ' : '') + (x.choice === i ? 'selected' : ''),
            'Select ' + i * 45 + ' degrees',
            'style="left:' +
              (50 + 38 * Math.sin((i * Math.PI) / 4)) +
              '%;top:' +
              (50 - 38 * Math.cos((i * Math.PI) / 4)) +
              '%"',
          ),
        ).join('') +
        '</div>'
      );
    case 'meter':
      if (x.type === 'rig')
        return '<div class="rig-meter"><div><strong></strong><b></b></div><div class="progress"><i></i></div><div><span></span><span></span></div></div>';
      return (
        '<div class="live-meter" id="meter"><div class="number"><span></span><b>' +
        (x.type === 'dyno' ? 'rpm' : 'km/h') +
        '</b></div><div class="scale"><i></i></div><div class="readouts"><span></span><span></span><span></span></div><div class="progress"><i></i></div></div>'
      );
    default:
      return '';
  }
}

export const narrow = () =>
  matchMedia('(max-width:700px),(max-width:900px) and (orientation:portrait)').matches;

export class Display {
  constructor(app) {
    this.a = app;
    this.graph = null;
    this.hud = byId('hud');
    this.panel = byId('content');
    this.hover = byId('hover');
    this.toast = byId('toast');
    this.markers = byId('targets');
    this.hold = byId('hold');
    this.stageText = byId('stage-help');
    this.visible = false;
    this.focused = false;
    this.layout = '';
    this.statsAt = 0;
    this.count = 0;
    this.fps = 0;
    iconize();
    this.stageText.innerHTML = icon('mouse', 14) + 'Drag to orbit <kbd>F</kbd> Focus <kbd>Space</kbd> Work';
    byId('dock').innerHTML = tabs
      .map(([page, ic, text]) => action('page:' + page, icon(ic, 20) + '<span>' + text + '</span>', ''))
      .join('');
    byId('actions').innerHTML =
      [0, 1, 2, 3, 4, 5]
        .map((i) =>
          action(
            'view:' + i,
            icon(viewList[i][0], 17) + '<span>' + viewList[i][1] + '</span>',
            '',
            viewList[i][1],
          ),
        )
        .join('') +
      action('focus', icon('focus', 18), '', 'Focus on part') +
      action('page:views', icon('cam', 18), '', 'All views');
  }
  update(a, reset) {
    const { s, model } = a;
    const drive = s.view === 7,
      dyno = s.view === 6;
    const active = s.active === 1 && !drive && !dyno && s.view < 12 && !a.preview;
    byId('vehicle-title').hidden = s.view >= 14;
    const open = a.tabOpen;
    this.hud.classList.toggle('immersed', !open);
    this.hud.classList.toggle('testing', dyno || drive);
    this.hud.classList.toggle('road', drive);
    this.hud.classList.toggle('finished', !!a.sim.meter[13]);
    if (reset && !['part', 'service', 'tools', 'views', 'balance', 'wiring'].includes(a.page))
      this.hud.classList.toggle('large', narrow());
    if (
      reset &&
      (a.preview || ['service', 'part', 'lot', 'surface', 'rig', 'transfer', 'circuit'].includes(a.page))
    )
      this.hud.classList.remove('large');
    byId('tablet').hidden = !open;
    byId('reveal').hidden = open;
    byId('volume').innerHTML = icon(a.saves.prefs.volume ? 'volume' : 'mute');
    const shown = a.preview?.car || s.car;
    byId('vehicle-title').innerHTML =
      '<div class="kicker">' +
      shown.year +
      ' ' +
      esc(shown.make) +
      '</div><h1>' +
      esc(shown.name) +
      '</h1><div class="micro">' +
      shown.engineName +
      ' &nbsp; / &nbsp; ' +
      shown.hp +
      ' HP &nbsp; / &nbsp; ' +
      shown.drive +
      '</div>';
    byId('career').innerHTML =
      '<span class="shop-rank">' +
      icon('star', 16) +
      esc(ranks[s.rank - 1]) +
      '</span><span>' +
      (a.saves.free ? 'SANDBOX' : icon('cash', 18) + money(s.cash)) +
      '</span>';
    if (s.view === 12)
      byId('vehicle-title').innerHTML =
        '<div class="kicker">Salvage yard</div><h1>West Row</h1><div class="micro">Select a bin to search</div>';
    byId('tab-symbol').innerHTML = icon(model.icon, 16);
    byId('tab-time').textContent =
      s.active && s.limit ? duration(s.limit - s.seconds) : 'DAY ' + String(s.day).padStart(2, '0');
    byId('back').hidden = !model.back;
    byId('stats').hidden = !a.stats;
    const last = this.panel.scrollTop;
    const activeCmd = document.activeElement?.dataset?.do;
    const hadFocus =
      this.panel.contains(document.activeElement) && document.activeElement.matches(':focus-visible');
    this.panel.innerHTML =
      '<div class="heading"><p class="kicker">' +
      esc(model.kicker) +
      '</p><h2>' +
      esc(model.name) +
      '</h2></div><div class="items">' +
      model.items.map(html).join('') +
      '</div>';
    const use = this.panel.querySelector('.primary');
    if (reset) {
      this.panel.scrollTop = 0;
      if (
        use &&
        use.offsetTop + use.clientHeight > this.panel.clientHeight &&
        ['part', 'service', 'wiring', 'balance'].includes(a.page)
      ) {
        this.panel.scrollTop = Math.max(0, use.offsetTop + use.offsetHeight - this.panel.clientHeight - 18);
      }
    } else this.panel.scrollTop = last;
    if (hadFocus) {
      const node = [...this.panel.querySelectorAll('button')].find((b) => b.dataset.do === activeCmd);
      (node || use || this.panel).focus({ preventScroll: true });
    }
    const tool = byId('tool-status');
    tool.hidden = !active;
    tool.innerHTML =
      action(
        'page:tools',
        icon(toolIcon(s.tool), 18) + '<div><small>In hand</small>' + esc(tools[s.tool].name) + '</div>',
        'tool-a',
      ) +
      action('page:lift', icon('lift', 16), 'icon-button', 'Hydraulic lift') +
      action('page:help', icon('help', 17), 'icon-button', 'How to play');
    byId('dock')
      .querySelectorAll('button')
      .forEach((b, i) => {
        const selected = tabs[i][0] === getTab(a.page);
        b.classList.toggle('selected', selected);
        b.setAttribute('aria-pressed', String(selected));
        b.disabled = (!s.active && i > 0 && i < 4) || ((drive || dyno) && i !== 0);
      });
    byId('actions').hidden = !active;
    this.stageText.hidden = !active;
    for (const b of byId('actions').querySelectorAll('button'))
      b.classList.toggle('selected', b.dataset.do === 'view:' + s.view);
    if (dyno || drive) this.testUI(dyno);
    else {
      byId('test-hud').hidden = true;
      this.layout = '';
      this.graph = null;
    }
    this.updateTargets(a);
    this.meter = byId('meter');
    this.rig = this.panel.querySelector('.rig-meter');
    if (this.rig) this.training(0, true);
    this.hud.hidden = false;
  }
  updateTargets(a) {
    this.points = [];
    this.markers.replaceChildren();
    const { s } = a;
    if (
      !s.active ||
      a.preview ||
      !s.focus ||
      s.view === 6 ||
      s.view === 7 ||
      s.view === 10 ||
      !['part', 'service', 'gear'].includes(a.page)
    )
      return;
    const step = a.step();
    if (['PULL', 'TEST', 'SEAT', 'WASH', 'FIX', 'FILL', 'REPLACE', 'PIN', 'BALANCE'].includes(step)) {
      const el = document.createElement('button');
      el.className = 'pinpoint';
      el.setAttribute('aria-label', serviceLabel(s, step));
      el.dataset.hit = '255';
      this.markers.appendChild(el);
      this.points.push([el, 16]);
      return;
    }
    if (!['REMOVE', 'TIGHTEN'].includes(step)) return;
    for (const i of fasteners(s)) {
      if (loose(s, i) !== (step === 'TIGHTEN')) continue;
      const el = document.createElement('button');
      el.className = 'fastener' + (a.bolt() === i ? ' ready' : '');
      el.dataset.hit = String(i);
      el.textContent = i + 1;
      el.setAttribute('aria-label', 'Work fastener ' + (i + 1));
      this.markers.appendChild(el);
      this.points.push([el, 24 + i * 3]);
    }
  }
  targets(cam, m) {
    for (const [el, at] of this.points || []) {
      const [x, y, d] = cam.project(m.subarray(at, at + 3));
      el.hidden = d < 0.04 || x < 0 || x > 1 || y < 0 || y > 1 || !m[63] || (at >= 24 && !!this.a.stroke);
      if (!el.hidden) {
        el.style.left = x * 100 + '%';
        el.style.top = y * 100 + '%';
      }
    }
  }
  message(msg, tone) {
    this.toast.hidden = !msg;
    this.toast.textContent = msg;
    this.toast.dataset.tone = tone;
  }
  progress(w) {
    this.hold.hidden = !w;
    if (!w) return;
    const reading = toolReading(this.a);
    const bar = this.hold.querySelector('i');
    bar.style.background = reading?.tone || '';
    bar.style.width = w.progress * 100 + '%';
    const verb = w.instruction || serviceLabel(this.a.s, w.step, w.part, w.bolt);
    const line = reading ? verb + ' · ' + reading.value : verb;
    const target = byId('hold-label');
    if (target.textContent !== line) target.textContent = line;
  }
  training(now, force = false) {
    if (!this.rig || (!force && (this.a.xr || now < this.nextRig))) return;
    this.nextRig = now + 75;
    const { primary, secondary, color, tone, level, result, status } = benchReadout(this.a);
    const [first, last] = this.rig.querySelectorAll('span'),
      bar = this.rig.querySelector('i');
    const firstLine = this.rig.querySelector('strong');
    firstLine.textContent = primary;
    firstLine.style.color = tone;
    this.rig.querySelector('b').textContent = secondary;
    first.textContent = status;
    last.textContent = result;
    last.style.color = color;
    bar.style.width = level * 100 + '%';
    bar.style.background = tone;
  }
  testUI(dyno) {
    const overlay = byId('test-hud');
    overlay.hidden = false;
    if (this.layout === (dyno ? 'dyno' : 'drive')) return;
    this.layout = dyno ? 'dyno' : 'drive';
    if (dyno) {
      overlay.innerHTML =
        '<canvas id="dyno-graph" role="slider" tabindex="0" width="640" height="360" aria-label="Dynamometer throttle" aria-valuemin="0" aria-valuemax="100"></canvas>';
      this.graph = new PowerChart(byId('dyno-graph'), this.a);
    } else
      overlay.innerHTML =
        '<span id="pace"></span><button id="stop-drive" data-do="park">End drive</button><div id="lane"><span></span><div><i></i><b></b></div></div><div class="helm"><button data-pedal="left" aria-label="Steer left">' +
        icon('left', 26) +
        '</button><button data-pedal="right" aria-label="Steer right">' +
        icon('right', 26) +
        '</button></div><div class="pedals"><button data-pedal="brake">Brake</button><button data-pedal="gas">Gas</button></div>';
  }
  readings(r, now) {
    const { s, sim } = this.a;
    const m = sim.meter;
    const dyno = s.view === 6;
    if (this.meter) {
      const q = this.meter;
      q.querySelector('.number span').textContent = Math.round(dyno ? m[0] : m[3]).toLocaleString('en-US');
      const read = q.querySelectorAll('.readouts span');
      read[0].textContent = dyno ? Math.round(m[1]) + ' hp' : Math.floor(m[5]) + ' m';
      read[1].textContent = dyno ? Math.round(m[2]) + ' Nm' : m[10] + ' / 6';
      read[2].textContent = dyno ? Math.min(2.4, m[6]).toFixed(1) + ' / 2.4 s' : 'Gear ' + m[12];
      q.querySelector('.progress i').style.width =
        (dyno ? Math.min(1, m[6] / 2.4) : Math.min(1, m[5] / 360)) * 100 + '%';
      q.querySelector('.scale i').style.left = clamp(m[0] / m[9], 0, 1) * 100 + '%';
    }
    if (dyno) this.graph?.draw(r, now);
    else {
      const lane = byId('lane');
      if (!lane) return;
      byId('pace').innerHTML = Math.round(m[3]) + ' <small>KM/H</small>';
      lane.querySelector('span').textContent =
        m[10] +
        '/6  ·  ' +
        m[7].toFixed(2) +
        ' S  ·  ' +
        (m[11] === 6 ? 'FINISH' : Math.max(0, Math.ceil(55 * (m[11] + 1) - m[5])) + ' M');
      lane.classList.toggle('rough', m[26] > 0.5);
      lane.querySelector('i').style.left = 50 + m[14] * 8 + '%';
      lane.querySelector('b').style.left = 50 + m[4] * 8 + '%';
    }
  }
  performance(now, r) {
    this.count++;
    if (now - this.statsAt < 1000) return;
    this.fps = Math.round((this.count * 1000) / (now - this.statsAt));
    this.count = 0;
    this.statsAt = now;
    if (this.a.stats)
      byId('stats').textContent =
        this.fps +
        ' fps  /  ' +
        r.stats.draws +
        ' draws\n' +
        Math.round(r.stats.triangles / 1000) +
        'k triangles  /  ' +
        (this.a.sim.x.e.memory.buffer.byteLength / 1048576).toFixed(1) +
        ' MiB wasm';
  }
}
