// The landing page loads only the static catalog. The Blood XR player and
// the mechanical state for the turntable are lazy, isolated from save slots.
import { vehicles, paints, tools, accents, hexes, modes } from './jobs.js';
import { icon, iconize } from './icons.js';
const $ = (q) => document.querySelector(q);
const all = (q) => [...document.querySelectorAll(q)];
const by = (id) => document.getElementById(id);
const two = (i) => String(i).padStart(2, '0');
const fill = (id, txt) => (by(id).textContent = txt);
const bind = (attr, fn) =>
  all('[data-' + attr + ']').forEach((b) =>
    b.addEventListener('click', () => fn(b.getAttribute('data-' + attr), b)),
  );
const group = (q, i) => all(q).forEach((b, index) => b.setAttribute('aria-pressed', index === i));
const reduce = matchMedia('(prefers-reduced-motion:reduce)');
const move = () => (reduce.matches ? 'instant' : 'smooth');
iconize();
const menu = by('menu'),
  nav = by('navigation');
function toggleNav(open) {
  nav.classList.toggle('open', open);
  menu.innerHTML = icon(open ? 'close' : 'menu', 26);
  menu.setAttribute('aria-expanded', open);
  menu.setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation');
}
menu.onclick = () => toggleNav(!nav.classList.contains('open'));
document.addEventListener('click', (e) => {
  if (!menu.contains(e.target) && nav.classList.contains('open')) toggleNav(false);
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && nav.classList.contains('open')) {
    toggleNav(false);
    menu.focus();
  }
});
const links = all('#navigation [href^="#"]');
function mark() {
  const target =
    links.filter((l) => $(l.hash).getBoundingClientRect().top < innerHeight * 0.35).at(-1) || links[0];
  for (const link of links)
    if (link === target) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
}
mark();
window.addEventListener('scroll', mark, { passive: true });
let slide = 0;
const artwork = all('#art img'),
  heroes = [0, 1, 16];
async function show(i) {
  const index = (slide = (i + artwork.length) % artwork.length);
  const pic = artwork[index],
    car = vehicles[heroes[index]];
  if (!pic.getAttribute('src')) pic.src = pic.dataset.src;
  try {
    await pic.decode();
  } catch {
    return;
  }
  if (index !== slide) return;
  artwork.forEach((img, k) => {
    img.classList.toggle('active', index === k);
    img.setAttribute('aria-hidden', k !== index);
  });
  group('[data-slide]', index);
  fill('slide-no', two(index + 1));
  fill('art-name', [car.year, car.make, car.name].join(' '));
  fill('art-spec', [car.engineName, car.hp + ' HP', car.drive].join('  /  '));
  by('featured').href = 'play.html?mode=1&vehicle=' + car.id + (car.id === 16 ? '&paint=4' : '');
}
show(0);
bind('slide', (i) => show(+i));
by('prev-art').onclick = () => show(slide - 1);
by('next-art').onclick = () => show(slide + 1);
let touch;
by('overview').addEventListener('touchstart', (e) => (touch = e.touches[0]), { passive: true });
by('overview').addEventListener(
  'touchend',
  (e) => {
    if (!touch || e.changedTouches.length !== 1) return;
    const dx = e.changedTouches[0].screenX - touch.screenX,
      dy = e.changedTouches[0].screenY - touch.screenY;
    if (Math.abs(dx) > 52 && Math.abs(dx) > 1.55 * Math.abs(dy)) show(slide - Math.sign(dx));
    touch = null;
  },
  { passive: true },
);

const film = by('film'),
  player = $('#film video');
bind('film', (sec) => {
  if (!film.open) film.showModal();
  player.currentTime = Number(sec);
  player.play().catch(() => {});
});
film.addEventListener('close', () => player.pause());
bind('close', (_, b) => b.closest('dialog').close());
all('dialog').forEach((d) =>
  d.addEventListener('click', (e) => {
    if (e.target !== d) return;
    const c = d.getBoundingClientRect();
    if (e.clientX < c.left || e.clientX > c.right || e.clientY < c.top || e.clientY > c.bottom) d.close();
  }),
);
const compare = by('compare'),
  slider = by('reveal');
slider.oninput = () => {
  compare.style.setProperty('--at', slider.value + '%');
  slider.setAttribute('aria-valuetext', slider.value + '% unrestored');
};
slider.oninput();
function palette(id, options, change) {
  const wrap = by(id);
  options.forEach(([name, color, finish, edge], i) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.title = name;
    btn.style.setProperty(
      '--swatch',
      finish === 'pearl'
        ? 'linear-gradient(140deg,' +
            color +
            ' 12%,' +
            edge +
            ' 45%,#ffffff 52%,' +
            edge +
            ' 60%,' +
            color +
            ' 90%)'
        : color,
    );
    btn.setAttribute('aria-label', name);
    btn.setAttribute('aria-pressed', i === 0);
    btn.onclick = () => {
      group('#' + id + ' button', i);
      change(i);
    };
    wrap.append(btn);
  });
}
let trim = 0,
  room = 0;
function workshop() {
  by('room').src = 'media/shop-' + (room * accents.length + trim) + '.webp';
  by('room').alt =
    ['Starter bay', 'Second lift', 'Full workshop'][room] +
    ' with ' +
    accents[trim].toLowerCase() +
    ' cabinets';
  fill('trim-name', accents[trim]);
  group('[data-space]', room);
}
bind('space', (i) => {
  room = +i;
  workshop();
});
palette(
  'trims',
  accents.map((name, i) => [name, hexes[i]]),
  (i) => {
    trim = i;
    workshop();
  },
);
const inventory = by('tools'),
  caseView = by('tool');
let tool = 1;
function inspect(i) {
  const count = tools.length - 1;
  tool = ((i - 1 + count) % count) + 1;
  const t = tools[tool];
  by('tool-image').src = 'media/tool-' + tool + '.webp';
  fill('tool-no', 'Equipment  /  ' + two(tool) + ' of ' + count);
  fill('tool-name', t.name);
  fill('tool-help', t.help);
  if (!caseView.open) caseView.showModal();
}
inventory.innerHTML = tools
  .slice(1)
  .map(
    (t) =>
      '<button data-tool="' +
      t.id +
      '"><img loading="lazy" src="media/tool-' +
      t.id +
      '.webp" alt=""><strong>' +
      t.name +
      icon('expand', 17) +
      '</strong></button>',
  )
  .join('');
bind('tool', (i) => inspect(+i));
bind('tool-step', (i) => inspect(tool + Number(i)));
caseView.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowLeft') inspect(tool - 1);
  if (e.key === 'ArrowRight') inspect(tool + 1);
});
bind('tools', (direction) => {
  const left = inventory.scrollLeft,
    edge = inventory.scrollWidth - inventory.clientWidth;
  const offset = inventory.children[1].offsetLeft - inventory.children[0].offsetLeft;
  const jump = Math.round(inventory.clientWidth / offset) * offset;
  inventory.scrollTo({
    left:
      +direction === 1 && left >= edge - 2
        ? 0
        : +direction === -1 && left < 2
          ? edge
          : left + Number(direction) * jump,
    behavior: move(),
  });
});
by('mode-list').innerHTML = modes
  .map(
    ([name], i) =>
      '<button data-mode="' +
      i +
      '"><span>' +
      two(i + 1) +
      '</span>' +
      name +
      icon('right', 16) +
      '</button>',
  )
  .join('');
function mode(i) {
  group('[data-mode]', i);
  fill('mode-name', modes[i][0]);
  fill('mode-description', modes[i][1]);
  by('mode-still').src = 'media/mode-' + i + '.webp';
  const link = by('mode-link');
  link.href = 'play.html?mode=' + i;
  link.innerHTML = icon('play', 16) + 'Play ' + modes[i][0].toLowerCase();
}
mode(0);
bind('mode', (i) => mode(+i));

const cars = by('cars'),
  viewer = by('viewer'),
  preview = by('preview');
let index = 0,
  shade = 0,
  model = null,
  loading = false,
  visible = false;
cars.innerHTML = vehicles
  .map(
    (v) =>
      '<button data-car="' +
      v.id +
      '" title="' +
      [v.year, v.make, v.name].join(' ') +
      '"><img src="media/car-' +
      v.id +
      '.webp" loading="lazy" alt=""><strong>' +
      v.name +
      '</strong></button>',
  )
  .join('');
function showroomLink() {
  const car = vehicles[index];
  by('sandbox').href = 'play.html?mode=1&vehicle=' + index + (shade !== car.paint ? '&paint=' + shade : '');
}
palette('paint', paints, (i) => {
  shade = i;
  fill('finish-name', paints[i][0]);
  showroomLink();
  model?.paint(i);
});
function choose(i, scroll = true) {
  index = (i + vehicles.length) % vehicles.length;
  const car = vehicles[index];
  fill('fleet-index', two(index + 1) + '  /  ' + vehicles.length);
  fill('car-name', car.name);
  fill('car-story', car.story);
  fill('car-make', car.year + '  ' + car.make + '  /  ' + car.category);
  by('specs').innerHTML = [
    ['Engine', car.engineName],
    ['Power', car.hp + ' hp'],
    ['Drivetrain', car.drive],
    ['Weight', car.mass.toLocaleString('en-US') + ' kg'],
  ]
    .map(([k, v]) => '<dt>' + k + '</dt><dd>' + v + '</dd>')
    .join('');
  shade = car.paint;
  fill('finish-name', paints[shade][0]);
  showroomLink();
  preview.src = 'media/car-' + index + '.webp';
  preview.alt = [car.year, car.make, car.name].join(' ');
  group('[data-car]', index);
  group('#paint button', shade);
  const card = cars.children[index];
  if (scroll)
    cars.scrollTo({
      left: card.offsetLeft - cars.firstElementChild.offsetLeft + (card.offsetWidth - cars.clientWidth) / 2,
      behavior: move(),
    });
  $('[data-look="open"]').hidden = car.bike;
  for (const b of all('[data-look][aria-pressed]')) b.setAttribute('aria-pressed', false);
  model?.select(car);
}
bind('car', (i) => choose(+i));
bind('car-step', (i) => choose(index + Number(i)));
choose(0, false);
bind('look', (action, b) => {
  if (action === 'reset') {
    choose(index, false);
    return;
  }
  const active = b.getAttribute('aria-pressed') !== 'true';
  b.setAttribute('aria-pressed', active);
  model?.show(action, active);
  if (!model) loadShowroom();
});
function rotation() {
  const visibleNow = visible && !document.hidden;
  model?.setVisible(visibleNow);
}
async function loadShowroom() {
  if (loading) return;
  loading = true;
  try {
    const { showroom } = await import('./showroom.js');
    model = await showroom(by('turntable'), reduce);
    model.select(vehicles[index]);
    if (shade !== vehicles[index].paint) model.paint(shade);
    for (const b of all('[data-look][aria-pressed="true"]')) model.show(b.dataset.look, true);
    rotation();
    by('turntable').hidden = false;
    preview.hidden = true;
    by('turntable').addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      poster();
    });
  } catch (e) {
    console.warn('3D showroom unavailable', e);
    poster();
  }
}
function poster() {
  model?.setVisible(false);
  model = null;
  by('turntable').hidden = true;
  preview.hidden = false;
  for (const button of all('[data-look],#paint')) button.hidden = true;
  fill('hint', 'Showroom still');
}
document.addEventListener('visibilitychange', rotation);
if ('IntersectionObserver' in window) {
  const observer = new IntersectionObserver(
    ([entry]) => {
      visible = entry.isIntersecting;
      if (visible) loadShowroom();
      rotation();
    },
    { rootMargin: '180px' },
  );
  observer.observe(viewer);
} else {
  visible = true;
  loadShowroom();
}
