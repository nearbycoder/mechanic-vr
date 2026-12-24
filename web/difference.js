// The repair in numbers a driver can feel. Blood measures both cars on the
// same course with the same driver; this only puts the change into words.
export const known = (m) => m[270] > 0;
const metres = (n) => Math.round(n) + ' m';

/** Rows of [name, before, now, better], leaving out whatever did not move. */
export function rows(m) {
  if (!known(m)) return [];
  const dead = m[271] >= 1 && m[271] <= 4;
  const list = [];
  const add = (name, a, b, text, less = false) => {
    if (text(a) !== text(b) || dead)
      list.push([name, dead ? 'Would not start' : text(a), text(b), less ? b < a : b > a]);
  };
  if (dead) {
    add('Course', 0, m[277], (n) => (n ? n.toFixed(1) + ' s' : ''));
    if (m[273] > m[272] + 1)
      list.push(['Power', Math.round(m[272]) + ' hp', Math.round(m[273]) + ' hp', true]);
    return list;
  }
  add('Power', m[272], m[273], (n) => Math.round(n) + ' hp');
  add('Stops from 100', m[274], m[275], metres, true);
  add('Grip', m[278], m[279], (n) => Math.round(n * 100) + '%');
  add('Settles', m[280], m[281], (n) => Math.round(n * 100) + '%');
  add('Course', m[276], m[277], (n) => n.toFixed(1) + ' s', true);
  return list;
}

/** One or two short sentences for the card. */
export function compare(m) {
  if (!known(m)) return ['Every gate tells you how it drives.'];
  if (m[271] >= 1 && m[271] <= 4) return ['It came in on a tow truck.', 'It leaves on its own wheels.'];
  const out = [];
  const [hp, stop, time] = [m[273] - m[272], m[274] - m[275], m[276] - m[277]];
  if (hp >= 2) out.push(Math.round(hp) + ' hp more than it arrived with.');
  if (stop >= 1) out.push('Stops ' + metres(stop) + ' shorter.');
  if (m[281] - m[280] > 0.04) out.push('No more wallowing over bumps.');
  if (time >= 0.1) out.push(time.toFixed(1) + ' s quicker over the course.');
  return out.length ? out : ['It drives just like it should.'];
}
