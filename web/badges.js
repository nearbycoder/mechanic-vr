// One vehicle at a time. All lettering and marques are drawn locally in
// the same three small texture slots as a different vehicle enters the bay.
const makers = {
  Morrow: ['#b02b23', 'M', 0],
  Durand: ['#215679', 'D', 1],
  Orsa: ['#c5842d', 'O', 3],
  Kestrel: ['#a11720', 'K', 2],
  Roan: ['#9e4c21', 'R', 0],
  Ionis: ['#36889c', 'I', 3],
  Cassini: ['#cf3320', 'C', 2],
  Sterling: ['#774129', 'S', 1],
  Sugawa: ['#e0302c', 'S', 0],
  Varda: ['#3d7151', 'V', 2],
};
function words(ctx, txt, y, size, width, color, font = 'Arial', italic = false) {
  ctx.font = (italic ? 'italic ' : '') + '900 ' + size + 'px ' + font;
  ctx.fillStyle = color;
  ctx.fillText(txt, ctx.canvas.width / 2, y, width);
}
function legend(ctx, w, h) {
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const metal = ctx.createLinearGradient(0, 0, 0, h);
  [
    [0, '#9ea7b5'],
    [0.24, '#f6fafc'],
    [0.48, '#edeeeb'],
    [0.52, '#9dabb5'],
    [0.74, '#d6dee2'],
    [1, '#fcfeff'],
  ].forEach(([p, c]) => metal.addColorStop(p, c));
  return metal;
}
export const registration = (car) => (ctx, w, h) => {
  legend(ctx, w, h);
  const heritage = car.year < 1980;
  const code = car.name
    .split(' ')[0]
    .toUpperCase()
    .replace(/[^A-Z]/g, '')
    .replace(/(?!^)[AEIOU]/g, '');
  const letters = (code + car.name.toUpperCase().replace(/[^A-Z]/g, '') + 'VR').slice(0, 3);
  const number = String(parseInt(car.name.match(/[0-9]+/)?.[0] || car.hp)).padStart(3, '0');
  const face = heritage ? '#151d2a' : car.electric ? '#d3ede9' : '#efeadc';
  const ink = heritage ? '#ffdc87' : car.electric ? '#075765' : '#173052';
  const top = heritage ? '#e2ac4e' : car.electric ? '#075765' : '#a61a29';
  ctx.fillStyle = face;
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = ink;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(6, 6, w - 12, h - 12, 16);
  ctx.stroke();
  words(ctx, heritage ? 'OLD  COUNTY' : 'CINDER  VALLEY', h * 0.15, 27, w * 0.6, top, 'Arial', true);
  words(ctx, letters + '  ' + number, h * 0.56, 109, w * 0.897, ink, 'Arial');
  ctx.fillStyle = ink;
  ctx.beginPath();
  ctx.arc(w * 0.5, h * 0.542, 8, 0, 2 * Math.PI);
  ctx.fill();
  words(ctx, 'BLOOD   /   ' + car.year, h * 0.887, 20, w * 0.66, ink);
};
export const signature = (car) => (ctx, w, h) => {
  const metal = legend(ctx, w, h);
  ctx.fillStyle = '#14171b';
  ctx.fillRect(0, 0, w, h);
  const word = car.body === 'pickup' ? car.make : car.name;
  words(
    ctx,
    word.toUpperCase().split('').join(' '),
    h * 0.552,
    57,
    w * 0.917,
    metal,
    'Arial',
    car.year < 1990 || car.turbo,
  );
};
export const marque = (car) => (ctx, w, h) => {
  const metal = legend(ctx, w, h);
  const [color, motif, style] = makers[car.make] || ['#85333b', car.make[0], 0];
  ctx.fillStyle = '#101318';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = color;
  ctx.strokeStyle = metal;
  ctx.lineWidth = 6;
  ctx.beginPath();
  if (style === 0) {
    ctx.moveTo(17, 18);
    ctx.lineTo(w - 17, 18);
    ctx.lineTo(w - 30, h * 0.69);
    ctx.lineTo(w * 0.5, h - 13);
    ctx.lineTo(30, h * 0.69);
  } else if (style === 1) ctx.ellipse(w / 2, h / 2, w * 0.46, h * 0.362, 0, 0, 2 * Math.PI);
  else if (style === 2) {
    ctx.moveTo(8, h * 0.5);
    ctx.lineTo(w * 0.5, 9);
    ctx.lineTo(w - 8, h * 0.5);
    ctx.lineTo(w * 0.5, h - 9);
  } else ctx.arc(w / 2, h / 2, w * 0.438, 0, 2 * Math.PI);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  words(ctx, motif, h * 0.51, style === 2 ? 95 : 112, w * 0.55, metal, 'Arial', true);
};

// Wrap individual letters around the sidewall. The centre and tread stay
// clear, including at the smallest mip levels.
export const sidewall = (car) => (ctx, w) => {
  const old = car.year < 1960;
  const classic = car.body === 'muscle' || car.body === 'trail';
  ctx.translate(w * 0.5, w * 0.5);
  function ring(radius, thickness, color) {
    ctx.strokeStyle = color;
    ctx.lineWidth = thickness;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.stroke();
  }
  ring(226, 2, '#464548');
  ring(172, 3, '#464548');
  if (old) {
    ring(197, 36, '#faf4df');
    ring(219, 2, '#e6e0cf');
    return;
  }
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  function arc(txt, phase, size) {
    const step = (size * 0.767) / 202;
    for (let k = 0; k < txt.length; k++) {
      const angle = phase + (k - (txt.length - 1) * 0.5) * step;
      ctx.save();
      ctx.rotate(angle);
      ctx.font = 'italic 900 ' + size + 'px Arial';
      ctx.fillStyle = '#0d0e12';
      ctx.fillText(txt[k], 0, -200);
      ctx.fillStyle = classic ? '#eddab9' : '#777880';
      ctx.fillText(txt[k], 0, -202);
      ctx.restore();
    }
  }
  arc(
    'RADIAL   ' + (car.body === 'trail' ? 'A/T' : car.bike ? 'M/C' : car.electric ? 'EV' : 'GT'),
    0,
    classic ? 23 : 18,
  );
  arc('BLOOD  WORKS', Math.PI, classic ? 25 : 19);
  arc('SERIES ' + String(car.year).slice(2), Math.PI * 0.5, 11);
  arc('TUBELESS', -Math.PI * 0.5, 11);
};
