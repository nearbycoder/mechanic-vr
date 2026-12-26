// Current tool load is computed by Blood. The browser meter and headset
// display just format that value and provide a direction cue.
import { texture } from './graphics.js';
import { toolId } from './jobs.js';

export function toolReading(a) {
  const m = a.sim.meter,
    s = a.s;
  const w = a.stroke;
  if (!w || w.bolt >= 6 || w.bolt !== m[130] || s.view >= 14) return;
  const load = m[135];
  const ready = !m[137];
  const clip = s.tool === toolId.pliers;
  const cross = s.tool === toolId.driver;
  const fit = m[131];
  const direction = clip ? 'Squeeze' : fit ? 'Clockwise' : 'Counterclockwise';
  const type = clip ? 'Clip' : cross ? 'Screw' : 'Bolt';
  const part = type + ' ' + (w.bolt + 1) + '/' + s.station;
  const size = s.socket + ' mm';
  // The final click commits the bolt and dismisses this gauge. Until then
  // neither a rounded load nor a full bar should tell the player to let go.
  const number = fit
    ? Math.min(load, s.torque - 0.1).toFixed(1)
    : load < 10
      ? load.toFixed(1)
      : Math.round(load);
  const depth = ((m[132] * 1000) / m[55]).toFixed(1);
  const value = !ready
    ? s.part.socket && s.socket !== s.part.socket
      ? 'Check socket'
      : 'Check setup'
    : s.part.nm
      ? number + (fit ? ' / ' + s.torque : '') + ' Nm'
      : depth + ' mm';
  const tone = !ready ? '#ff7159' : fit && m[136] > 0.91 ? '#ffbd59' : '#81e4f7';
  return {
    part,
    direction,
    size: clip || cross ? '' : size,
    value,
    tone,
    percent: Math.min(99, Math.floor(m[136] * 100)),
    fit,
    clip,
  };
}

export function wrenchPanel(r, a) {
  const row = toolReading(a);
  if (!row) return;
  const { part, direction, size, value, tone, percent, fit } = row;
  const key = [part, direction, size, value, tone, percent].join('/');
  if (r.wrenchKey === key) return;
  r.wrenchKey = key;
  r.wrench ??= texture(448, () => {}, 140);
  const c = r.wrench.getContext('2d');
  c.fillStyle = '#101319';
  c.fillRect(0, 0, 448, 140);
  c.fillStyle = '#3d424c';
  c.fillRect(0, 0, 448, 45);
  c.fillStyle = '#ed2442';
  c.fillRect(0, 0, 9, 45);
  c.fillStyle = 'white';
  c.font = '700 23px system-ui';
  c.textAlign = 'left';
  c.fillText(part.toUpperCase(), 22, 31);
  c.textAlign = 'right';
  c.fillText(direction.toUpperCase(), 430, 31);
  c.textAlign = 'left';
  c.font = 'bold 36px monospace';
  c.fillStyle = tone;
  c.fillText(value, 19, 94, 297);
  c.textAlign = 'right';
  c.fillStyle = '#d0deeb';
  c.font = 'bold 26px monospace';
  c.fillText(size || percent + '%', 428, 91);
  for (let i = 0; i < 34; i++) {
    c.fillStyle = ((i + 1) * 100) / 34 <= percent ? tone : '#393f4b';
    c.fillRect(21 + 12 * (fit ? i : 33 - i), 111, 9, 12);
  }
  r.setTexture(50, r.wrench);
}
