// Both displays are drawn from these records. An action is a stable command,
// not a DOM callback, so the same work order can be operated in a headset.
import {
  parts,
  partId,
  partName,
  tools,
  toolId,
  systems,
  ranks,
  upgradeList,
  modes,
  chapters,
  commissions,
  tuned,
  vehicles,
  paints,
  money,
  duration,
  carName,
  jobName,
  label,
  guided,
  strict,
  has,
  caseId,
  bad,
  isOpen,
  fasteners,
  loose,
  boltCount,
  keys,
  leads,
  signal,
  sockets,
  styles,
  stripes,
  spoilers,
  accents,
  hexes,
  viewList,
  classIcon,
  toolIcon,
  nameStep,
  serviceLabel,
  hint,
  stateOf,
  complaint,
  reading,
  instrument,
  problems,
  viewFor,
  describeLock,
  binName,
  recovered,
  prerequisites,
} from './jobs.js';
import { handsOn } from './hands.js';
import { pointFor, rigReadout } from './instruments.js';
import { grades, transferReadout, litres } from './transfer.js';
import { jacks, ranges, probeName, meterReadout, meterGuidance, circuitParts } from './circuit.js';

export const tabs = [
  ['service', 'work', 'Work order'],
  ['catalog', 'parts', 'Parts'],
  ['tools', 'wrench', 'Tools'],
  ['build', 'tune', 'Build'],
  ['board', 'car', 'Jobs'],
  ['business', 'garage', 'Shop'],
];
export const getTab = (page) =>
  ({
    part: 'catalog',
    systems: 'catalog',
    wiring: 'catalog',
    balance: 'catalog',
    surface: 'build',
    stock: 'catalog',
    gear: 'tools',
    rig: 'tools',
    circuit: 'tools',
    transfer: 'catalog',
    paint: 'build',
    dyno: 'service',
    track: 'service',
    report: 'service',
    invoice: 'service',
    tune: 'build',
    auction: 'business',
    fleet: 'business',
    upgrade: 'business',
    garage: 'business',
    lot: 'board',
    contracts: 'board',
    commissions: 'board',
    book: 'board',
    offer: 'board',
    confirm: 'board',
    bids: 'business',
    sale: 'business',
  })[page] || page;
const note = (text, mood = '') => ({ kind: 'note', text, mood });
const cue = (text) => ({ kind: 'cue', text });
const title = (text, right = '') => ({ kind: 'title', text, right });
const bar = (text, value, right, mood = '') => ({ kind: 'bar', text, value, right, mood });
const row = (text, right, mood = '') => ({ kind: 'row', text, right: String(right), mood });
const btn = (text, cmd, icon = '', right = '', mood = '', sub = '') => ({
  kind: 'button',
  text,
  cmd,
  icon,
  right,
  mood,
  sub,
});
const primary = (text, cmd, icon = 'next', sub = '') => btn(text, cmd, icon, '', 'primary', sub);
const link = (text, cmd, icon = 'right') => btn(text, cmd, icon, '', 'link');
const control = (text, value, less, more) => ({ kind: 'control', text, value: String(value), less, more });
const option = (text, cmd, value, on = 'On', off = 'Off') =>
  btn(text, cmd, '', value ? on : off, value ? 'enabled' : '');
const tokens = (items) => ({ kind: 'tokens', items });
const runTime = (ms) => (ms ? (ms / 1000).toFixed(3) + ' s' : 'No clean run');
const record = (car, ms) => (ms ? runTime(ms) + ' · ' + vehicles[car].name : 'No clean run');
function roadViews(a) {
  const set = a.s.settings;
  const current = a.xr && set & 128 ? 2 : set & 2048 ? 1 : 0;
  return tokens(
    ['Chase', 'Driver', ...(a.xr ? ['Tabletop'] : [])].map((text, i) => ({
      text,
      cmd: 'roadView:' + i,
      selected: i === current,
    })),
  );
}
const swatches = (items) => ({ kind: 'swatches', items });
const meter = (type) => ({ kind: 'meter', type });
const card = (kicker, name, items, back = '', icon = 'work') => ({
  kicker,
  name,
  items: items.flat().filter(Boolean),
  back,
  icon,
});
const pad = (n) => String(n).padStart(2, '0');
const paintRows = (s) =>
  swatches(
    paints.flatMap(([name, hex, finish, edge], i) =>
      finish === 'pearl' && s.mode !== 1 && !has(s, 4)
        ? []
        : [{ name, hex, edge, cmd: 'paint:' + i, selected: s.colorPick === i }],
    ),
  );
function head(s) {
  return s.active ? jobName(s) + '   /   ' + caseId(s) : 'BLOOD WORKS';
}
const tagMoney = (s, amount) => (s.mode === 1 ? 'Free' : money(amount));
const nextTitle = (s) =>
  s.commission
    ? commissions[s.vehicle].orders[s.commission - 1].name
    : s.mode === 1
      ? 'Open workshop'
      : s.mode === 8
        ? 'Personal build'
        : s.mode === 5
          ? 'Power commission'
          : s.mode === 7
            ? 'Salvage project'
            : s.mode === 2
              ? 'Full restoration'
              : s.nextStep === 'FINISH'
                ? 'Ready to deliver'
                : s.fresh && s.mode === 0 && s.offer === 0
                  ? 'No-start diagnosis'
                  : 'Repair order';
function partList(s, i) {
  const d = s.parts[i];
  return btn(
    label(s, i),
    'part:' + i,
    '',
    stateOf(s, i),
    (d.known === 1 && bad(d)) || d.known === 2
      ? 'fault'
      : d.state === 1 || d.loose
        ? 'working'
        : d.known === 1
          ? 'ok'
          : '',
  );
}
/** The starter key, and what the engine gave away when it was last turned. */
function keyRow(a) {
  const told = a.cases?.sound;
  const check = !a.s.faults && !a.s.missing && !a.sim.meter[262];
  return btn('Turn the key', 'key', 'wrench', check ? 'Check repair' : told ? told[0] : 'Listen');
}
/** Three parts that could explain the complaint, each with its own sign. */
function suspectRows(a) {
  const { question } = a.cases ?? {};
  if (!question) return [];
  const told = a.cases.sound;
  return [
    title('Which one is it?', told ? told[0] : ''),
    note(told ? told[1] : 'Turn the key and listen, then make your call.'),
    ...a.cases
      .cards()
      .map((card, i) =>
        btn(
          card.name,
          'suspect:' + i,
          'search',
          card.out ? 'Ruled out' : '',
          card.out ? 'ok' : '',
          card.sign,
        ),
      ),
    keyRow(a),
  ];
}
function workRows(a, manual = false) {
  const { s } = a;
  const rows = [];
  const plan = !manual && guided(s);
  const step = manual ? s.manualStep : s.nextStep;
  const p = manual ? s.selected : s.targetPart;
  const part = parts[p],
    d = s.parts[p];
  const bolt = manual ? s.selectedBolt : s.nextBolt;
  const id = manual ? s.selectedTool : s.nextTool;
  if (!manual && !plan && s.mode !== 1 && step !== 'FINISH' && step !== 'DYNO' && step !== 'DRIVE') {
    if (step === 'SCAN') rows.push(primary('Connect scanner', 'scan', 'diag'));
    if (s.scanned)
      rows.push(
        title('Fault memory', s.found + ' confirmed'),
        ...s.parts.flatMap((d, i) => (d.health && bad(d) && d.known ? [partList(s, i)] : [])),
      );
    if (tuned(s)) rows.push(btn('Performance target', 'page:tune', 'test', s.powerGoal + ' hp'));
    if (s.commission === 4) rows.push(btn('Specified paint', 'page:build', 'tune', paints[s.paintGoal][0]));
    rows.push(
      btn('Choose a component', 'page:catalog', 'parts'),
      btn('Work on ' + label(s), 'page:part', 'wrench'),
      btn('Guided repairs', 'toggle:0', 'help', 'Off'),
    );
    return rows;
  }
  if (step === 'SELECT')
    return [
      title('Investigation', '+' + money(Math.max(0, 240 - 15 * s.tests))),
      note(hint(s, step)),
      ...suspectRows(a),
      primary('Inspect components', 'page:catalog', 'search'),
      row('Tests performed', s.tests),
      ...s.parts.flatMap((x, i) => (x.known === 1 && x.health ? [partList(s, i)] : [])),
    ];
  if (step === 'TUNE')
    return [
      title('Output target', s.powerGoal + ' hp'),
      bar('Power', s.hp / s.powerGoal, s.hp + ' hp'),
      note(hint(s, step)),
      primary('Open performance lab', 'page:tune', 'test'),
    ];
  if (step === 'DYNO' || step === 'DRIVE') {
    const dyno = step === 'DYNO';
    rows.push(
      title(dyno ? 'Verification' : 'Road test', s.hp + ' hp'),
      note(hint(s, step)),
      dyno && keyRow(a),
      primary(
        dyno ? 'Start dynamometer' : 'Choose a course',
        dyno ? 'dyno' : 'page:course',
        dyno ? 'test' : 'car',
      ),
    );
    if (s.mode === 1)
      rows.push(
        btn('Explore components', 'page:catalog', 'parts', s.count + ' parts'),
        btn('Powertrain stand', 'rig:0', 'motor', 'Cutaway'),
        btn('Customize vehicle', 'page:build', 'tune'),
        btn('Introduce a fault', 'page:fault', 'diag'),
        btn('Change vehicle', 'mode:1', 'car'),
      );
    return rows;
  }
  if (step === 'FINISH') {
    const personal = s.mode === 7 || s.mode === 8;
    rows.push(
      title('Verification', 'Passed'),
      row('Measured power', s.hp + ' hp', 'ok'),
      s.road > 0 ? row('Road test', 'Passed', 'ok') : btn('Optional road test', 'page:course', 'car'),
      primary(serviceLabel(s, step), 'finish:1', 'check'),
    );
    if (personal) rows.push(btn('Sell vehicle', 'finish:0', 'cash'));
    return rows;
  }
  // The player makes the call. The work order only names the part once they
  // have, or when they ask for the test to be done.
  const doubt = !manual && step === 'TEST' && suspectRows(a);
  if (doubt?.length)
    return [
      ...doubt,
      primary('Test it for me', 'service:' + step),
      link('View test procedure', 'page:method', 'help'),
    ];
  if (!manual && p !== s.selected) return [primary('Locate ' + label(s, p), 'guide', 'focus')];
  const moving = step === 'TIGHTEN' || step === 'REMOVE',
    test = step === 'TEST',
    wire = step === 'PIN',
    tire = step === 'BALANCE';
  const equip = id !== s.tool && !(step === 'REMOVE' && s.tool === toolId.impact && id === toolId.ratchet);
  const reserve = step === 'REPLACE' && !d.stock && s.mode !== 1;
  if (!manual && step === 'SCAN') rows.push(keyRow(a));
  if (!manual && step !== 'SCAN')
    rows.push(
      title('Next operation', part?.code && d.known === 2 ? part.code : systems[part.system]),
      btn(
        label(s, p),
        'part:' + p,
        classIcon(part.system),
        stateOf(s, p),
        d.known === 1 && bad(d) ? 'fault' : '',
      ),
    );
  if (manual && (step === 'REMOVE' || step === 'PULL') && s.blocked < parts.length) {
    rows.push(
      note('Remove ' + label(s, s.blocked).toLowerCase() + ' first.', 'warn'),
      primary('Show ' + label(s, s.blocked), 'part:' + s.blocked, 'focus'),
    );
    return rows;
  }
  if (manual && (step === 'SEAT' || step === 'TIGHTEN') && s.under < parts.length) {
    rows.push(
      note('Install and secure ' + label(s, s.under).toLowerCase() + ' first.', 'warn'),
      primary('Show ' + label(s, s.under), 'part:' + s.under, 'focus'),
    );
    return rows;
  }
  if (!manual && moving && d.known === 1 && part.test === toolId.meter) {
    const { value, spec } = instrument(s);
    rows.push(note(value + ' · Spec ' + spec, bad(d) ? 'warn' : 'ok'));
  }
  if (moving) {
    rows.push(
      title(
        step === 'REMOVE' ? 'Release' : s.station > 3 ? 'Tighten across' : 'Tighten',
        (step === 'REMOVE' ? boltCount(s) : s.station - boltCount(s)) + ' / ' + s.station,
      ),
      tokens(
        fasteners(s, step).map((i) => ({
          text: String(i + 1),
          cmd: 'bolt:' + i,
          selected: i === bolt,
          done: step === 'REMOVE' ? loose(s, i) : !loose(s, i),
        })),
      ),
    );
  }
  if (step === 'SPRAY')
    rows.push(
      s.commission === 4 &&
        row('Specified paint', paints[s.paintGoal][0], s.colorPick === s.paintGoal ? 'ok' : 'warn'),
      title('Paint', paints[s.colorPick][0]),
      paintRows(s),
    );
  if (step === 'SCAN')
    rows.push(title('Diagnosis', '01'), note('Read the vehicle’s fault memory to find where to start.'));
  else rows.push(note(hint(s, step)));
  if (wire || tire) {
    rows.push(primary(nameStep[step], wire ? 'page:wiring' : 'page:balance', wire ? 'diag' : 'wheel'));
    return rows;
  }
  if (step === 'REPLACE') {
    rows.push(
      primary(serviceLabel(s, step), 'service:' + step, 'cube'),
      btn('Refurbish instead', 'restore', 'wrench', 'No cost'),
    );
    if (reserve) rows.push(row('Cash after order', money(s.cash - s.price)));
    return rows;
  }
  if (!equip && part.tool === toolId.drain && ['PULL', 'FILL', 'SEAT'].includes(step)) {
    const fill = step !== 'PULL';
    if (!fill || s.under >= parts.length) {
      rows.push(
        primary((fill ? 'Refill ' : 'Drain ') + label(s, p), 'transfer', toolIcon(id), 'Work by hand'),
        btn('Finish with assist', 'service:' + step, 'next'),
      );
      return rows;
    }
  }
  if (p >= partId.rail && ['SAND', 'WELD', 'SPRAY', 'POLISH'].includes(step) && !equip) {
    rows.push(
      primary(
        serviceLabel(s, step, p, bolt),
        'surface',
        toolIcon(id),
        s.surfaceBits ? 'Continue by hand' : 'Work by hand',
      ),
      btn('Finish with assist', 'service:' + step, 'next'),
    );
    return rows;
  }
  if (equip) rows.push(primary('Equip ' + tools[id].name, 'equip:' + (manual ? 1 : 0), toolIcon(id)));
  else
    rows.push(
      primary(
        serviceLabel(s, step, p, bolt),
        'service:' + step,
        step === 'SCAN'
          ? 'diag'
          : moving
            ? 'wrench'
            : step === 'TEST'
              ? 'search'
              : step === 'LIFT'
                ? 'lift'
                : 'next',
      ),
    );
  if (step !== 'SCAN' && step !== 'LIFT' && !equip)
    rows.push(
      btn(
        tools[s.tool].name,
        'page:tools',
        toolIcon(s.tool),
        moving && part.socket
          ? s.socket + ' mm' + (step === 'TIGHTEN' ? ' · ' + s.torque + ' Nm' : '')
          : 'Equipped',
        'subtle',
      ),
    );
  if (test) {
    if (part.test === toolId.meter) rows.push(btn('Trace with probes', 'meter:' + p, 'diag', 'Multimeter'));
    const testPoint = pointFor(s, p);
    if (testPoint) rows.push(btn('Powertrain stand', 'rig:' + testPoint.join(':'), 'motor', 'Cutaway'));
    rows.push(link('View test procedure', 'page:method', 'help'));
  }
  if (
    ['FIX', 'WASH', 'WELD', 'FILL', 'PIN', 'BALANCE'].includes(step) &&
    p < partId.rail &&
    part.fault &&
    d.health < 100
  )
    rows.push(btn('Replace part', 'replace', 'cube', d.stock ? d.stock + ' in stock' : tagMoney(s, s.price)));
  if (
    !manual &&
    !test &&
    step !== 'SCAN' &&
    step !== 'LIFT' &&
    step !== 'TIGHTEN' &&
    !(moving && part.test === toolId.meter) &&
    s.current.known === 1 &&
    bad(s.current)
  )
    rows.push(note(reading(s), 'warn'));
  return rows;
}

function circuitScreen(a) {
  const { s, sim } = a;
  const m = sim.meter;
  const data = meterReadout(m);
  const { text, spec } = meterGuidance(m);
  const banks = circuitParts(s),
    count = banks.length,
    at = banks.indexOf(m[133]);
  const selected = a.probes.select;
  const mate = m[131 + selected];
  const name = label(s, m[133]);
  const logged = data.recording;
  const fill = logged ? m[141] : m[133];
  const help = !m[154]
    ? 'Refit the missing component and secure every fastener to get a reading.'
    : problems[m[142]]?.[0] === 'FEED'
      ? 'The supply is low. Test A/B, C/D and E/F first.'
      : guided(s)
        ? text
        : 'The top row is A, C, E, G. The lower row is B, D, F, H. Read the circuit before recording a result.';
  return card(
    'Test panel   /   ' + s.car.name,
    'Multimeter',
    [
      meter('rig'),
      control('Circuit', name, 'bank:' + banks[(at + count - 1) % count], 'bank:' + banks[(at + 1) % count]),
      tokens(ranges.map((text, i) => ({ text, cmd: 'range:' + i, selected: m[130] === i }))),
      logged
        ? primary('Inspect ' + label(s, fill), 'part:' + fill, 'parts')
        : data.ready
          ? primary('Log ' + label(s, m[137]), 'record', 'check')
          : note(help),
      tokens(
        ['Black · COM', 'Red · VΩ'].map((text, i) => ({
          text: text + '   ' + probeName(m[131 + i]),
          cmd: 'probe:' + i,
          selected: selected === i,
        })),
      ),
      ...[0, 1].map((row) =>
        tokens(
          [0, 2, 4, 6].map((i) => ({
            text: jacks[row + i] + (m[131] === row + i ? ' −' : '') + (m[132] === row + i ? ' +' : ''),
            cmd: 'jack:' + (row + i),
            selected: mate === row + i,
          })),
        ),
      ),
      row('Reference', spec),
      logged && row('Result', m[143] ? 'Fault confirmed' : 'Within limits', m[143] ? 'warn' : 'ok'),
      m[130] === 1 && data.settled && row('Test load', m[147].toFixed(2) + ' A'),
      btn('Return probes to rack', 'unclip', 'rotate'),
      note(
        'Drag each probe to a jack, or choose a lead and a letter. Test the battery at A/B. C/D is the fuse and E/F is the harness. G/H follows the selected accessory.',
      ),
      note(
        'DC V shows supply voltage. Load closes a test resistor so you can measure a voltage drop. Ω isolates each component. Beep confirms continuity below 0.5 Ω. OL means the circuit is open or outside the meter range.',
      ),
      !logged && btn('Show ' + name, 'part:' + fill, 'focus'),
      btn('Return to work order', 'page:service', 'next'),
    ],
    a.probes.returnTo,
    'diag',
  );
}

function fluidScreen(a) {
  const m = a.sim.meter;
  const { name, ready, waiting, mixed, filling, over, pressure, full } = transferReadout(m);
  const flow = m[145] || m[146];
  const needPump = filling && full && !mixed && m[138] < m[139];
  const wrong = filling && m[136] !== m[130];
  const drain = !filling || mixed || over;
  const one = filling ? 'Seal and install' : 'Close drain';
  const hint = mixed
    ? 'This charge is contaminated. Empty the reservoir completely and select ' + grades[m[130]] + '.'
    : !filling
      ? 'Pull the red lever down until the sight glass is empty, or use Open valve. Closing the drain makes the components behind it accessible.'
      : needPump
        ? 'Press the red plunger. Let it spring back between strokes.'
        : over
          ? 'Release the jug. Use the minus button to draw off a small amount.'
          : wrong
            ? 'This circuit takes ' + grades[m[130]] + '. Select the right grade before pouring.'
            : 'Lift the jug to tilt it over the funnel. Release to stop pouring. The green rings mark 97–103%. Use the metering buttons to trim the level.';
  return card(
    'Fluid service   /   ' + a.s.car.name,
    (filling ? 'Refill ' : 'Drain ') + name,
    [
      meter('rig'),
      filling && title('Cartridge', 'Use ' + grades[m[130]]),
      filling && tokens(grades.map((text, i) => ({ text, cmd: 'bottle:' + i, selected: m[136] === i }))),
      flow
        ? primary('Stop flow', 'flow:0:0', 'close')
        : waiting
          ? m[140]
            ? row('Let the plunger return', pressure)
            : row('Closing line', 'Wait for level')
          : ready
            ? primary(one, 'seal', 'check')
            : needPump
              ? primary('Pump bleeder · ' + pressure, 'bleed', 'wrench')
              : primary(
                  drain ? 'Open valve' : 'Tilt jug',
                  drain ? 'flow:0:100' : 'flow:1:100',
                  drain ? 'next' : 'rotate',
                ),
      filling && control('Metering dose', litres(m[132] * 0.05), 'flow:2:5', 'flow:3:5'),
      filling &&
        !flow &&
        !drain &&
        !ready &&
        !waiting &&
        !needPump &&
        btn('Slow pour', 'flow:1:71', 'next', 'Fine control'),
      filling && m[139] > 0 && row('Air purge', pressure + ' strokes', ready ? 'ok' : ''),
      !waiting && !ready && note(hint, mixed || over || wrong ? 'warn' : ''),
      btn('Cancel transfer', 'page:' + a.fluid.wayBack, 'close'),
    ],
    a.fluid.wayBack,
    'wrench',
  );
}

function rigScreen(a) {
  const { s, sim } = a;
  const m = sim.meter,
    gear = m[130] === 1,
    ev = m[130] === 2,
    cyl = !gear && !ev;
  const i = m[132],
    n = m[131];
  const { name, seen, pressure, result } = rigReadout(m);
  const section = gear ? (s.car.electric ? 'Final drive' : 'Gearbox') : ev ? 'Drive motor' : 'Engine';
  const read = gear
    ? 'Check backlash'
    : ev
      ? ['Test winding resistance', 'Test inverter', 'Test cell voltage'][i]
      : 'Leak-down test';
  const current = seen ? m[145] : m[154];
  const help = gear
    ? 'The smaller pinion drives a larger gear for more torque. Compare tooth counts and watch the selector slide as you change gears. Check for excess play under load.'
    : ev
      ? 'The three phases energize the stator in sequence. Check the winding, inverter and modules on the isolated test circuit.'
      : 'Turn the handwheel through two revolutions. At compression top dead center (TDC) both valves close. Pause within 9° of the mark, or use Align, then measure the air lost through the cylinder.';
  return card(
    'Powertrain stand   /   ' + s.car.name,
    section + ' cutaway',
    [
      tokens(
        [
          { text: s.car.electric ? 'Motor' : 'Engine', cmd: 'rig:0', selected: !gear },
          { text: s.car.electric ? 'Reduction' : 'Gearbox', cmd: 'rig:1', selected: gear },
          !(gear && s.car.electric) && {
            text: m[157] ? 'Show all' : ev ? 'Split rotor' : 'Isolate',
            cmd: 'section:' + Number(!m[157]),
            selected: !!m[157],
          },
        ].filter(Boolean),
      ),
      meter('rig'),
      n > 1 &&
        control(
          cyl ? 'Cylinder' : ev ? 'Test circuit' : 'Gear',
          ev ? name : i + 1 + ' / ' + n,
          'channel:' + ((i + n - 1) % n),
          'channel:' + ((i + 1) % n),
        ),
      tokens(
        ['Pause', 'Slow', 'Fast'].map((text, j) => ({ text, cmd: 'spin:' + j, selected: m[133] === j })),
      ),
      cyl && btn('Align to TDC', 'index', 'focus', Math.round(m[136]) + '°'),
      pressure
        ? row('Instrument', 'Measuring')
        : seen
          ? primary('Inspect ' + label(s, current), 'part:' + current, 'focus')
          : primary(read, 'sample', 'diag'),
      seen && row(result, m[147] ? 'Fault confirmed' : 'Within limits', m[147] ? 'warn' : 'ok'),
      seen && btn('Repeat test', 'sample', 'diag'),
      control('Turn shaft', '5°', 'jog:-5', 'jog:5'),
      note(help),
      !seen && btn('Inspect ' + label(s, current), 'part:' + current, 'parts'),
      btn('Return to work order', 'page:service', 'next'),
    ],
    a.rigReturn || 'service',
    'motor',
  );
}

export function screen(a) {
  const { s, page, sim } = a;
  const p = s.part,
    d = s.current;
  const v = s.car;
  const free = s.active && s.mode === 1;
  const kit = Math.max(s.stage, s.kitLevel, Number(s.commission === 4));
  const back = s.active ? 'service' : 'board';
  const cases = [
    s.commission && row('Commission', chapters[s.commission - 1] + '   ' + s.commission + ' / 4'),
    s.commission >= 2 && row('Torque sequence', 'Required'),
    s.commission === 4 && row('Specified paint', paints[s.paintGoal][0]),
    tuned(s) && row('Minimum power', s.powerGoal + ' hp'),
    s.roadNeed && row('Road test', s.road ? 'Passed' : 'Required'),
    s.reward && row('Contract value', money(s.reward), 'ok'),
    row('Parts & fees', money(s.costs)),
    row('Confirmed faults', s.found + (s.mode === 3 ? '' : ' / ' + s.faults)),
    row('Off car or loose', s.missing),
  ];
  if (s.limit > 0 && s.seconds >= s.limit && s.active && page !== 'options')
    return card(head(s), 'Time expired', [
      note('The service deadline passed. Try the same repair again or choose a different job.'),
      primary('Try again', 'retry', 'rotate'),
      btn('Return to board', 'cancel', 'car'),
    ]);
  if (s.active && s.view === 6 && page !== 'options') {
    const passed = s.verified && sim.meter[13] === 1;
    return card(
      'Dynamometer   /   Bay 01',
      passed ? 'Run verified' : 'Power run',
      [
        meter('dyno'),
        passed
          ? row('Peak output', Math.round(sim.meter[8]) + ' hp · ' + Math.round(sim.meter[22]) + ' rpm', 'ok')
          : note('Hold engine speed in the green band for 2.4 seconds. Ease off if the needle turns red.'),
        passed &&
          row('Peak torque', Math.round(sim.meter[20]) + ' Nm · ' + Math.round(sim.meter[21]) + ' rpm'),
        passed
          ? primary('Back to work order', 'park', 'check')
          : control('Throttle', a.throttle + '%', 'gas:-5', 'gas:5'),
        !passed &&
          tokens(
            [0, 25, 50, 75, 100].map((x) => ({
              text: x + '%',
              cmd: 'throttle:' + x,
              selected: a.throttle === x,
            })),
          ),
        !passed && btn('End test', 'park', 'close'),
        !passed &&
          note(
            a.xr
              ? 'Slide the red lever, squeeze the right trigger or tap a preset.'
              : 'Drag the chart to set RPM, use W and S or tap a preset.',
          ),
      ],
      '',
      'test',
    );
  }
  if (s.active && s.view === 7 && page !== 'options') {
    const m = sim.meter,
      done = m[13],
      clean = done && m[10] === 6 && !m[25];
    return card(
      'Road test   /   ' + (a.course ? 'Basin' : 'Cinder'),
      done === 1
        ? m[27]
          ? 'Personal best'
          : clean
            ? 'Clean run'
            : 'Road certified'
        : done
          ? 'Missed gates'
          : 'Slalom',
      [
        meter('drive'),
        done
          ? row('Gates passed', sim.meter[10] + ' / 6', done === 1 ? 'ok' : 'warn')
          : note('Pass at least four gates. Keep the center of your vehicle inside the markers.'),
        done && row('Time', runTime(Math.round(m[7] * 1000)), clean ? 'ok' : ''),
        done && row('Top speed', Math.round(m[8]) + ' km/h'),
        done && m[24] > 0 && row('0–100 km/h', runTime(Math.round(m[24] * 1000))),
        done && row('Barrier contacts', m[25], m[25] ? 'warn' : 'ok'),
        done && !clean && note('Pass all six gates without touching a barrier to set a record.'),
        done && primary('Return to bay', 'park', 'check'),
        done && btn('Run again', 'drive:' + a.course, 'rotate'),
        !done && roadViews(a),
        !done && btn('End drive', 'park', 'close'),
        !done &&
          note(
            a.xr
              ? 'Right trigger for gas, left to brake. Use a stick, the arrows or hold both grips and turn your hands like a wheel.'
              : 'W accelerates. S brakes. A and D steer. C changes view. Use the pedals and arrows on a phone.',
          ),
      ],
      '',
      'car',
    );
  }
  if (page === 'rig' && s.active && s.view === 14) return rigScreen(a);
  if (page === 'transfer' && s.active && s.view === 15) return fluidScreen(a);
  if (page === 'circuit' && s.active && s.view === 16) return circuitScreen(a);
  if (page === 'service' && s.active) {
    return card(head(s), nextTitle(s), [
      s.mode === 4 && bar('Time left', 1 - s.seconds / s.limit, duration(s.limit - s.seconds), 'time'),
      (!s.scanned || s.mode === 3 || s.mode === 5 || a.cases?.question) && cue(complaint(s)),
      s.scanned &&
        s.mode !== 3 &&
        s.mode !== 5 &&
        s.mode !== 1 &&
        (s.missing
          ? bar(
              s.count - s.missing + ' / ' + s.count + ' secured',
              s.condition / 100,
              s.condition + '% condition',
            )
          : bar('Fitted condition', s.condition / 100, s.condition + '%')),
      ...workRows(a),
      s.mode === 3 && btn('Powertrain stand', 'rig:0', 'motor', 'Inspect'),
      s.mode === 3 && btn('Circuit tester', 'meter', 'diag', 'Probe'),
      s.mode !== 1 && link('Order details', 'page:report', 'work'),
    ]);
  }
  if (page === 'report')
    return card(
      caseId(s),
      carName(v),
      [
        cue(complaint(s)),
        ...cases,
        row('Time in bay', duration(s.seconds)),
        row('Current output', s.hp + ' hp'),
        title('Fault memory', s.scanned ? 'Read' : 'Offline'),
        ...s.parts.flatMap((d, i) => (d.health && bad(d) && d.known ? [partList(s, i)] : [])),
        !s.faults &&
          (s.missing
            ? note(
                s.missing +
                  (s.missing === 1 ? ' part still needs' : ' parts still need') +
                  ' fitting or securing before testing.',
                'warn',
              )
            : note('No active faults.', 'ok')),
        s.mode !== 3 && btn('Rescan systems', 'scan', 'diag'),
        btn('Powertrain stand', 'rig:0', 'motor', 'Cutaway'),
        btn('Dyno test', 'dyno', 'test', s.verified ? 'Passed' : 'Pending'),
        s.verified && btn('Road test', 'page:course', 'car', s.road ? 'Passed' : 'Pending'),
        btn('Return contract', 'page:return', 'close'),
      ],
      'service',
    );
  if (page === 'method')
    return card(
      'Field manual',
      tools[p.test].name,
      [
        cue(label(s)),
        note(tools[p.test].help),
        s.unitKind !== 0 && row(instrument(s).title, instrument(s).spec),
        p.test === toolId.meter && btn('Trace with probes', 'meter:' + p.id, 'diag', 'Multimeter'),
        note(
          p.test === toolId.meter
            ? 'Compare the indicated voltage or resistance to the reference range. Check the feed under load if the signal is low.'
            : p.test === toolId.gauge
              ? 'Compare the measured ' +
                instrument(s).title.toLowerCase() +
                ' with the reference limits. Use the stand for a bank comparison.'
              : 'Inspect the surface for wear, corrosion, leaks or play. Parts below 55% condition need service.',
        ),
        p.clue && note('Typical symptom — ' + p.clue),
        primary('Return to part', 'part:' + p.id, 'focus'),
      ],
      'part',
      'help',
    );
  if (page === 'part') {
    const deps = prerequisites(p, v);
    return card(
      systems[p.system] + '   /   ' + p.code,
      label(s),
      [
        d.known === 1
          ? bar('Condition', d.health / 100, d.health + '%', bad(d) ? 'warn' : '')
          : row('Status', stateOf(s, p.id)),
        d.known === 1 && note(reading(s), bad(d) ? 'warn' : 'ok'),
        ...workRows(a, true),
        title('Service options'),
        s.unitKind !== 0 && row(instrument(s).title, instrument(s).spec),
        p.test === toolId.meter &&
          s.manualStep !== 'TEST' &&
          btn('Trace with probes', 'meter:' + p.id, 'diag', 'Multimeter'),
        pointFor(s, p.id) &&
          s.manualStep !== 'TEST' &&
          btn('Powertrain stand', 'rig:' + pointFor(s, p.id).join(':'), 'motor', 'Cutaway'),
        !isOpen(d) &&
          d.loose &&
          ['REMOVE', 'PULL', 'TIGHTEN'].includes(s.manualStep) &&
          btn(d.state === 2 ? 'Switch to removal' : 'Switch to tightening', 'reverse', 'rotate'),
        (s.manualStep !== 'TEST' || !guided(s)) && btn('Test with ' + tools[p.test].name, 'inspect', 'diag'),
        isOpen(d) && p.id !== 0 && btn('Inspect on bench', 'view:5', 'bench'),
        isOpen(d) &&
          p.id < 138 &&
          p.fault &&
          d.health < 100 &&
          btn('Use replacement', 'replace', 'cube', d.stock ? d.stock + ' in stock' : tagMoney(s, s.price)),
        isOpen(d) &&
          !bad(d) &&
          p.fault &&
          p.repair === toolId.washer &&
          btn('Refurbish', 'restore', 'wrench'),
        s.station > 0 && row('Fasteners', s.station + (p.socket ? ' × ' + p.socket + ' mm' : '')),
        p.nm > 0 && row('Torque spec', p.nm + ' Nm'),
        p.fault && p.id < 138 && btn('Order spare', 'buy:' + p.id, 'plus', tagMoney(s, s.price)),
        p.fault && free && btn('Simulate fault', 'fault:' + p.id, 'diag'),
        deps.length > 0 && title('Remove first'),
        ...deps.map((i) => partList(s, i)),
        link('Component list', 'page:catalog', 'parts'),
      ],
      'catalog',
      'parts',
    );
  }
  if (page === 'fault' || page === 'catalog' || page === 'stock') {
    const stock = page === 'stock',
      fault = page === 'fault';
    const list = parts.filter((q) => (stock ? s.parts[q.id].stock > 0 : q.on(v)) && (!fault || q.fault));
    const items = [];
    if (!stock && !fault) {
      const bench = list.filter((q) => isOpen(s.parts[q.id]) || s.parts[q.id].loose);
      const issues = list.filter((q) => s.parts[q.id].known > 0 && bad(s.parts[q.id]));
      if (bench.length) items.push(btn('Removed or loose', 'system:20', 'bench', bench.length + ''));
      if (issues.length) items.push(btn('Fault memory', 'system:21', 'diag', issues.length + ''));
      items.push(btn('Spare inventory', 'page:stock', 'cube'), title('Systems', s.count + ' parts'));
    }
    if (stock) {
      if (!list.length)
        items.push(note('No spare parts yet. Order from a component page or search a salvage lot.'));
      for (const q of list)
        items.push(
          btn(q.name, s.active && q.on(v) ? 'part:' + q.id : '', 'cube', '× ' + s.parts[q.id].stock),
        );
    } else
      for (const [i, name] of systems.entries()) {
        const n = list.filter((q) => q.system === i).length;
        if (n) items.push(btn(name, (fault ? 'faultSystem:' : 'system:') + i, classIcon(i), String(n)));
      }
    return card(
      stock ? 'Stores' : carName(v),
      stock ? 'Inventory' : fault ? 'Add a fault' : 'Components',
      items,
      back,
      'parts',
    );
  }
  if (page === 'systems') {
    const i = a.system;
    const list = parts.filter(
      (q) =>
        q.on(v) &&
        (!a.faultMode || q.fault) &&
        (i === 20
          ? s.parts[q.id].state === 1 || s.parts[q.id].loose
          : i === 21
            ? s.parts[q.id].known > 0 && bad(s.parts[q.id])
            : q.system === i),
    );
    return card(
      (a.faultMode ? 'Add a fault' : 'Components') + '   /   ' + list.length,
      systems[i] || (i === 20 ? 'Removed parts' : 'Fault memory'),
      list.map((q) => (a.faultMode ? btn(label(s, q.id), 'fault:' + q.id, 'diag') : partList(s, q.id))),
      a.faultMode ? 'fault' : 'catalog',
      'parts',
    );
  }
  if (page === 'tools') {
    const expected = s.selectedTool,
      tool = tools[s.tool];
    return card(
      'Tool chest   /   ' + pad(tools.length),
      tool.name,
      [
        note(tool.help),
        btn('Socket & torque', 'page:gear', 'tune', s.socket + ' mm · ' + s.torque + ' Nm'),
        s.view === 10 &&
          [1, 2, 3].includes(s.tool) &&
          note('Pick a socket from the rail to fit it to the tool.'),
        s.view === 10
          ? btn('Return to vehicle', 'focus', 'focus')
          : s.tool !== 0 && btn('Inspect tool in 3D', 'view:10', 'rotate'),
        btn('Operate lift', 'page:lift', 'lift', 'Level ' + s.lift),
        btn('Powertrain stand', 'rig:0', 'motor', 'Cutaway'),
        btn('Circuit tester', 'meter', 'diag', 'Multimeter'),
        title('Available tools', free ? 'All unlocked' : 'Bay 01'),
        ...tools.map((t) =>
          btn(
            t.name,
            'tool:' + t.id,
            toolIcon(t.id),
            t.id === s.tool
              ? 'Equipped'
              : t.id === 2 && !free && !has(s, 0)
                ? 'Locked'
                : t.id === expected
                  ? 'Suggested'
                  : '',
            t.id === s.tool ? 'enabled' : '',
          ),
        ),
      ],
      back,
      'wrench',
    );
  }
  if (page === 'gear')
    return card(
      'Tool settings',
      label(s),
      [
        row('Specified socket', p.socket ? p.socket + ' mm' : 'None'),
        tokens(sockets.map((k) => ({ text: String(k), cmd: 'socket:' + k, selected: k === s.socket }))),
        row('Specified torque', p.nm ? p.nm + ' Nm' : 'None'),
        control('Torque', s.torque + ' Nm', 'torque:-1', 'torque:1'),
        tokens([-10, -5, 5, 10].map((k) => ({ text: (k > 0 ? '+' : '') + k, cmd: 'torque:' + k }))),
        btn('Match service spec', 'match', 'tune'),
        primary('Return to part', 'page:part', 'check'),
      ],
      'tools',
      'tune',
    );
  if (page === 'lift')
    return card(
      'Bay control',
      'Hydraulic lift',
      [
        note('Clear the wheels for brake work or raise the chassis above eye level.'),
        ...['Floor', 'Wheel service', 'Running gear', 'Underbody'].map((x, i) =>
          btn(
            x,
            'lift:' + i,
            'lift',
            s.lift === i ? 'Current' : (i * 0.49).toFixed(2) + ' m',
            s.lift === i ? 'enabled' : '',
          ),
        ),
        btn('View underbody', 'view:3', 'focus'),
      ],
      back,
      'lift',
    );
  if (page === 'wiring') {
    const source = a.lead;
    return card(
      'Meter   /   Continuity',
      'Wiring harness',
      [
        note(
          'Drag a lead to the terminal with the matching reading, or choose both here. Connect all three leads.',
        ),
        title('Select a lead'),
        tokens(
          keys.map((x, i) => ({
            text: x + ' · ' + leads[i],
            cmd: 'lead:' + i,
            done: !!(d.pins & (1 << i)),
            selected: source === i,
          })),
        ),
        title('Probe terminal'),
        ...keys.map((_, i) => btn('Pin ' + (i + 1), 'pin:' + i, 'diag', signal(s, i), 'working')),
        bar(
          'Continuity',
          keys.filter((_, i) => d.pins & (1 << i)).length / 3,
          keys.filter((_, i) => d.pins & (1 << i)).length + ' / 3',
        ),
      ],
      a.resume,
      'diag',
    );
  }
  if (page === 'surface') {
    const sections = Array.from({ length: 8 }, (_, i) => ({
      text: String(i + 1),
      cmd: 'pass:' + i,
      done: !!(s.surfaceBits & (1 << i)),
    }));
    const left = sections.filter((x) => !x.done);
    const step = s.manualStep;
    return card(
      tools[s.tool].name,
      serviceLabel(s, step),
      [
        bar('Coverage', 1 - left.length / 8, 8 - left.length + ' / 8'),
        note(
          a.xr
            ? 'Hold the trigger or pinch and sweep across the amber rings. You can also select sections here.'
            : 'Drag across the amber rings on the vehicle, or select a section below. Green means complete.',
        ),
        title('Sections'),
        tokens(sections.slice(0, 4)),
        tokens(sections.slice(4)),
        primary('Work section ' + left[0]?.text, left[0]?.cmd, toolIcon(s.tool)),
        btn('Finish with assist', 'service:' + step, 'next'),
        step === 'SPRAY' && note('Changing colors resets this coat.'),
        link('Save and step away', 'back', 'left'),
      ],
      a.resume,
      toolIcon(s.tool),
    );
  }
  if (page === 'balance')
    return card(
      'Wheel balancer',
      label(s),
      [
        note(
          'The heavy spot is at ' +
            s.sector * 45 +
            '°. Fit ' +
            s.weight +
            ' g exactly opposite. Select a marker on the tire or the dial below.',
        ),
        { kind: 'wheel', sector: s.sector, choice: a.sector },
        control('Weight', a.weight + ' g', 'weight:-5', 'weight:5'),
        primary('Attach weight', 'balance', 'wheel'),
      ],
      a.resume,
      'wheel',
    );
  if (page === 'build')
    return card(
      carName(v),
      'Custom build',
      [
        row('Output', s.potential + ' hp'),
        btn('Power & tuning', 'page:tune', 'test', 'Stage ' + s.stage),
        title('Paint', paints[s.colorPick][0]),
        paintRows(s),
        !free && !has(s, 4) && btn('Unlock pearl finishes', 'page:upgrade', 'star', 'Detail booth'),
        btn(
          s.finish ? 'Spray by hand' : 'Sand by hand',
          'surface:finish',
          'tune',
          s.finish ? paints[s.colorPick][0] : 'Primer',
        ),
        btn(s.finish ? 'Apply finish' : 'Prepare paintwork', 'repaint', 'next', 'Assist'),
        title('Exterior'),
        control('Wheels', styles[s.wheels], 'mod:WHEEL_STYLE:-1', 'mod:WHEEL_STYLE:1'),
        control('Stripes', stripes[s.stripe], 'mod:STRIPE:-1', 'mod:STRIPE:1'),
        !v.bike && control('Wing', spoilers[s.spoiler], 'mod:SPOILER:-1', 'mod:SPOILER:1'),
        btn('Polish by hand', 'surface:detail', 'wrench'),
        btn('Polish trim', 'polish', 'next', 'Assist'),
        free && btn('Introduce a fault', 'page:fault', 'diag'),
        btn('Studio view', 'view:8', 'rotate'),
      ],
      back,
      'tune',
    );
  if (page === 'tune')
    return card(
      'Performance lab',
      v.engineName,
      [
        bar('Output', s.potential / (v.hp * 1.49), s.potential + ' hp'),
        tuned(s) && row('Commission', s.powerGoal + ' hp'),
        s.commission === 4 && note('The manufacturer supplies the Sport kit at no charge.'),
        s.kitDue > 0 && note('The Sport kit will be paid from the delivery payment.'),
        title('Performance kits'),
        ...['Stock', 'Sport', 'Circuit', 'Competition'].map((name, i) =>
          btn(
            name,
            'stage:' + i,
            'motor',
            i === s.stage
              ? 'Installed'
              : i > 1 && !has(s, 3) && !free
                ? 'Lab required'
                : s.commission === 4 && i === 1
                  ? 'Supplied'
                  : i <= kit
                    ? 'Fit'
                    : i === 1 && s.mode === 5 && s.cash < 180
                      ? '$180 at delivery'
                      : tagMoney(s, (i - kit) * 180),
            i === s.stage ? 'enabled' : '',
          ),
        ),
        title('Power map', s.tune + '%'),
        note(
          'Find the peak by watching output as you adjust the map. A 50% setting restores the original map.',
        ),
        control('Fine tune', s.tune + '%', 'tune:-1', 'tune:1'),
        tokens(
          [50, 60, 65, 70, 75, 80, 85, 90].map((k) => ({
            text: k + '%',
            cmd: 'map:' + k,
            selected: s.tune === k,
          })),
        ),
        primary('Apply & return', 'page:service', 'check'),
      ],
      'build',
      'test',
    );
  if (page === 'course')
    return card(
      'Proving ground',
      'Select course',
      [
        note(
          'Drive 360 m. Pass four gates to certify the car, or all six without touching the barriers to set a clean time. The clock starts on the throttle.',
        ),
        title('Driving view'),
        roadViews(a),
        primary('Cinder straight', 'drive:0', 'car', 'Tarmac · fast response'),
        btn('Basin crossing', 'drive:1', 'car', 'Gravel', '', 'Wet gravel · less grip'),
        a.xr && note('Choose Tabletop for a stationary miniature track and less visual motion.'),
        title('Personal bests', s.cleanRuns + ' clean'),
        row('Cinder', record(s.dryCar, s.dryTime)),
        row('Basin', record(s.wetCar, s.wetTime)),
      ],
      back,
      'car',
    );
  if (page === 'options') {
    const prefs = a.saves.prefs;
    return card(
      'System',
      'Settings',
      [
        title('Workshop'),
        btn('Hands-on lesson', 'lesson', 'help', a.xr ? 'Start' : 'In VR'),
        a.xr && option('Hands-first controls', 'toggle:12', !(s.settings & 4096), 'On', 'Laser'),
        a.xr && option('Floating instructor', 'coach', prefs.coach),
        a.xr && option('Tool grip', 'toggle:13', !!(s.settings & 8192), 'Click to hold', 'Hold'),
        option('Guided repairs', 'toggle:0', guided(s)),
        s.commission >= 2 && s.active
          ? row('Strict torque order', 'Required')
          : option('Strict torque order', 'toggle:1', strict(s)),
        option('Reduced motion', 'toggle:2', s.settings & 4),
        !handsOn(a) && option('Physical tool strokes', 'toggle:10', !!(s.settings & 1024) && !prefs.switch),
        !handsOn(a) &&
          !!(s.settings & 1024) &&
          !prefs.switch &&
          note(
            'Turn the wrist to drive fasteners and move your hand to pull or seat parts. On a flat screen, drag left to loosen and right to tighten. Tablet actions stay available.',
          ),
        option('Single-tap strokes', 'switch', prefs.switch),
        btn('Headset & comfort', 'page:comfort', 'xr'),
        title('Sound'),
        control('Master volume', prefs.volume + '%', 'volume:-10', 'volume:10'),
        control('Music', prefs.music + '%', 'music:-10', 'music:10'),
        control('Voice', prefs.voice + '%', 'voice:-10', 'voice:10'),
        control('Sound effects', prefs.sfx + '%', 'sfx:-10', 'sfx:10'),
        title('Display'),
        control(
          'Graphics',
          ['Auto', 'Smooth', 'Balanced', 'Sharp'][prefs.quality],
          'quality:-1',
          'quality:1',
        ),
        option('Performance overlay', 'stats', a.stats),
        title('Save game', a.saves.available ? 'This browser' : 'Memory only'),
        btn('Export save', 'export', 'down'),
        btn('Import save', 'import', 'up'),
        btn('How to play', 'page:help', 'help'),
        btn('Back to website', 'home', 'home'),
        a.xr && btn('Leave VR', 'exitVR', 'xr'),
      ],
      back,
      'settings',
    );
  }
  if (page === 'lesson')
    return card(
      'Lesson',
      'Take your time',
      [
        note('The card in front of you shows the next step. The green button on the cart repeats it.'),
        primary('Say that again', 'repeat', 'rotate'),
        btn('Comfort & height', 'page:comfort', 'xr'),
        btn('Skip the lesson', 'skip', 'next'),
        a.saves.aside && note('Your own shop is safe. It returns when the lesson ends.'),
      ],
      '',
      'help',
    );
  if (page === 'comfort')
    return card(
      'Headset',
      'Comfort',
      [
        a.xr && !(s.settings & 4096)
          ? control('Arm length', (6000 / s.reach).toFixed(0) + ' cm', 'reach:8', 'reach:-8')
          : control('Reach', s.reach + '%', 'reach:-10', 'reach:10'),
        control(
          a.xr ? 'Eye level' : 'Seated height',
          s.height ? (92 + s.height * 0.9).toFixed(0) + ' cm' : 'Auto',
          'height:-5',
          'height:5',
        ),
        a.xr && btn('Use current height', 'calibrate', 'focus'),
        option('Turn', 'toggle:3', s.settings & 8, 'Smooth', '30° snap'),
        a.xr && !(s.settings & 4096)
          ? option('Left stick', 'toggle:14', !(s.settings & 16384), 'Walk', 'Off')
          : option('Locomotion', 'toggle:4', s.settings & 16, 'Walk + teleport', 'Teleport'),
        a.xr &&
          !(s.settings & 4096) &&
          option('Go to each job', 'toggle:15', !(s.settings & 32768), 'Automatic', 'I’ll walk'),
        option('Tablet side', 'toggle:5', s.settings & 32, 'Right', 'Left'),
        option('Vignette', 'toggle:6', !(s.settings & 64)),
        option('Tabletop road test', 'toggle:7', s.settings & 128),
        btn('Recenter station', 'center', 'focus'),
        a.xr && btn('Recall tablet', 'dock', 'xr'),
        a.xr &&
          !(s.settings & 4096) &&
          note('Left stick walks. The cart rolls after you. A or X calls it any time.'),
        note(
          'Right stick forward teleports. Tilt sideways to turn. With hand tracking, make an L to teleport and close your hand to land.',
        ),
      ],
      'options',
      'xr',
    );
  if (page === 'views')
    return card(
      'Bay control',
      'View & reach',
      [
        btn('Bring part closer', 'focus', 'focus'),
        btn('Reset position', 'center', 'rotate'),
        btn('Powertrain stand', 'rig:0', 'motor', 'Cutaway'),
        ...[0, 1, 2, 3, 4, 5, 8, 9, 10, 11].map((i) =>
          btn(
            viewList[i][1],
            'view:' + i,
            viewList[i][0],
            s.view === i ? 'Active' : '',
            s.view === i ? 'enabled' : '',
          ),
        ),
        title('Workpiece'),
        control(
          'Rotate vehicle',
          Math.round((a.pose[3] * 180) / Math.PI) + '°',
          'move:3:-0.39',
          'move:3:0.39',
        ),
        control('Scale', Math.round(a.pose[4] * 100) + '%', 'move:4:-0.1', 'move:4:0.1'),
        control('Distance', 'Fore / aft', 'move:2:-0.2', 'move:2:0.2'),
        control('Height', 'Raise / lower', 'move:1:-0.1', 'move:1:0.1'),
        control('Side', 'Left / right', 'move:0:-0.2', 'move:0:0.2'),
        control('Bench turn', 'Rotate', 'move:5:-0.35', 'move:5:0.35'),
        control('Bench tilt', 'Tilt', 'move:6:-0.29', 'move:6:0.29'),
        btn('Hydraulic lift', 'page:lift', 'lift', 'Level ' + s.lift),
      ],
      back,
      'cam',
    );
  if (page === 'help')
    return card(
      'Workshop manual',
      'How to play',
      [
        title('Repairs'),
        note(
          'Read the customer note. Scan for codes and test the indicated parts. A rating below 55% means the part needs attention.',
        ),
        note(
          'Guided mode equips the next tool. In manual mode use Parts and Tools to choose an assembly and fit the correct socket. Reassemble from the inside out.',
        ),
        title('Hands & controllers'),
        note(
          'Point and pull the trigger or pinch. Grip a loose part and pull it away. Twist your wrist to work a ratchet. A steady hold also completes a stroke.',
        ),
        note(
          'Grip empty space to reposition the car. Grip the tablet rim to pin it. Press B or Y to recall it. Use Views to reach any station while seated.',
        ),
        title('Mouse & touch'),
        note(
          'Drag empty space to orbit. Scroll or pinch to zoom. Tap a part to inspect it. Drag a bolt in an arc or hold the tool control. Press Space to work, F to focus, V to change views and Esc to return.',
        ),
        title('On the road'),
        note(
          'Use W and S for throttle and brake and A and D to steer. The same controls appear on touchscreens.',
        ),
        title('Career'),
        note(
          'Your shop is saved in this browser. Sandbox has its own slot. Export both from Settings before changing devices.',
        ),
        note(
          'All vehicle designs, faults and service specifications are fictional. This is a game, not a repair guide.',
        ),
      ],
      'options',
      'help',
    );
  if (page === 'business')
    return card(
      'Day ' + s.day + '   /   ' + ranks[s.rank - 1],
      'My workshop',
      [
        a.saves.free && btn('Return to career', 'career', 'prev'),
        row('Available funds', money(s.cash), 'ok'),
        bar(
          'Shop rank ' + s.rank,
          s.rank === 5 ? 1 : s.xp / [180, 600, 1350, 3000][s.rank - 1],
          s.xp + ' XP',
        ),
        row('Jobs finished', s.jobs),
        row('Lifetime margin', money(s.earned - s.spent)),
        btn('Upgrades & staff', 'page:upgrade', 'wrench'),
        btn(
          'Manufacturer jobs',
          'page:commissions',
          'star',
          a.saves.free ? 'Career' : s.commissions + ' / ' + vehicles.length * 4,
        ),
        btn('Customize garage', 'page:garage', 'tune'),
        btn(
          'My collection',
          'page:fleet',
          'car',
          s.fleet.filter((f) => f.owned).length + ' / ' + vehicles.length,
        ),
        btn('Auction house', 'page:auction', 'cash'),
        btn('Spare parts', 'page:stock', 'cube'),
        btn('Junkyard', 'page:lot', 'pin'),
        title('Personal records'),
        row('Peak dyno', s.maxHp + ' hp'),
        row('Fastest repair', s.best ? duration(s.best) : '–'),
        row('Components serviced', s.shopRepairs),
        row('Verified road tests', s.roadWins),
        row('Vehicles sold', s.sales),
        row('Best resale margin', money(s.recordMargin)),
        row('Daily streak', s.streak + ' days'),
        row('Parts recovered', s.salvaged),
      ],
      back,
      'home',
    );
  if (page === 'upgrade')
    return card(
      'Rank ' + s.rank + '   /   ' + money(s.cash),
      'Improve shop',
      [
        free && note('Return to your career to invest shop funds. Sandbox includes unrestricted equipment.'),
        ...upgradeList.flatMap(([name, about, cost, rank], i) => [
          i === 0
            ? title('Equipment')
            : i === 6
              ? title('Employees')
              : i === 9
                ? title('Certifications')
                : null,
          btn(
            name,
            has(s, i) || free ? '' : 'upgrade:' + i,
            has(s, i) ? 'check' : 'plus',
            has(s, i) ? 'Owned' : rank > s.rank ? 'Rank ' + rank : money(cost),
            has(s, i) ? 'enabled' : '',
            about,
          ),
        ]),
      ],
      'business',
      'garage',
    );
  if (page === 'garage')
    return card(
      'Workshop design',
      'Garage finish',
      [
        title('Cabinets & columns', accents[s.decor]),
        swatches(
          accents.map((name, i) => ({ name, hex: hexes[i], cmd: 'decor:' + i, selected: s.decor === i })),
        ),
        ...[0, 2, 3, 4, 5].map((i) =>
          btn(upgradeList[i][0], 'page:upgrade', 'home', has(s, i) ? 'Installed' : 'Upgrade'),
        ),
        note(
          'New trim applies across the shop immediately. Additional facilities become available with each rank.',
        ),
        free && btn('Change layout', 'layout', 'parts', ['Starter', 'Expanded', 'Pro'][a.layout]),
      ],
      'business',
      'tune',
    );
  if (page === 'board' || page === 'service')
    return card(
      'Dispatch   /   Day ' + s.day,
      'Job board',
      [
        s.active && btn('Resume ' + carName(s.car), 'page:service', 'work', jobName(s), 'enabled'),
        a.saves.hasBuild && (!a.saves.free || !s.active) && btn('Resume sandbox', 'resumeSandbox', 'rotate'),
        a.saves.free && btn('Return to career', 'career', 'prev'),
        btn(
          'Manufacturer jobs',
          'page:commissions',
          'star',
          a.saves.free ? 'Career' : s.commissions + ' / ' + vehicles.length * 4,
          '',
          'Four commissions per model',
        ),
        ...modes.map(([name], id) =>
          btn(
            name,
            'mode:' + id,
            ['work', 'cube', 'wrench', 'diag', 'time', 'tune', 'star', 'pin'][id],
            id === 6 && s.daily === s.today ? 'Done' : pad(id + 1),
          ),
        ),
        btn('Shop & collection', 'page:business', 'garage'),
        !s.active && btn('Next day', 'day', 'next', '$25'),
      ],
      s.active ? 'service' : '',
      'car',
    );
  if (page === 'commissions') {
    const completed = s.fleet.filter((f) => f.book === 4).length;
    const total = vehicles.length * 4;
    return card(
      'Career   /   ' + completed + ' medals',
      'Manufacturer jobs',
      [
        bar('Deliveries', s.commissions / total, s.commissions + ' / ' + total),
        note(
          'Follow each model from its first service to the concours. Finish all four jobs to earn its medal and a one-time bonus.',
        ),
        ...[...vehicles]
          .sort((v, w) => v.rank - w.rank)
          .map((v) => {
            const done = s.fleet[v.id].book;
            const next = Math.min(3, done);
            const q = sim.quote(0, 3 + v.id + next * vehicles.length);
            const lock = describeLock(q);
            return btn(
              carName(v),
              'book:' + v.id,
              done === 4 ? 'star' : 'car',
              done + ' / 4',
              done === 4 ? 'enabled' : lock ? 'dim' : '',
              done === 4 ? 'Medal earned' : (lock ? lock + ' · ' : '') + commissions[v.id].orders[next].name,
            );
          }),
      ],
      'board',
      'star',
    );
  }
  if (page === 'book') {
    const car = vehicles[a.book],
      done = s.fleet[a.book].book;
    const book = commissions[a.book];
    return card(
      'Manufacturer   /   ' + car.make,
      car.name,
      [
        bar('Service record', done / 4, done + ' / 4'),
        row(
          done === 4 ? 'Medal earned' : 'First medal bonus',
          money(1000 + car.rank * 250),
          done === 4 ? 'ok' : '',
        ),
        ...book.orders.map(({ name }, i) => {
          const offer = 3 + car.id + i * vehicles.length;
          const q = sim.quote(0, offer),
            lock = describeLock(q);
          return btn(
            name,
            'offer:' + offer,
            i < done ? 'check' : lock ? 'settings' : 'work',
            i < done ? 'Replay' : lock || money(q.reward),
            i === done && !lock ? 'enabled' : lock ? 'dim' : '',
            pad(i + 1) + '  /  ' + chapters[i],
          );
        }),
        note(
          'Delivered orders can be replayed for the contract pay. Only the first delivery counts toward your medal.',
        ),
      ],
      'commissions',
      'star',
    );
  }
  if (page === 'contracts') {
    const mode = a.mode,
      choose = [1, 5].includes(mode);
    const rows = [note(modes[mode][1])];
    if (mode === 0)
      rows.push(
        btn('Manufacturer jobs', 'page:commissions', 'star', s.commissions + ' / ' + vehicles.length * 4),
      );
    if (mode === 1 && a.saves.hasBuild) rows.push(btn('Resume sandbox', 'resumeSandbox', 'rotate'));
    if (mode === 7) {
      rows.push(btn('Search salvage lot', 'page:lot', 'pin'));
      if (s.yardProject < vehicles.length)
        rows.push(
          btn(
            carName(vehicles[s.yardProject]),
            'offer:3',
            'star',
            money(s.yardPrice),
            'enabled',
            'Hidden project · Key recovered',
          ),
        );
    }
    if (mode === 6)
      rows.push(row('Shared seed', 'UTC ' + new Date(s.today * 86400000).toISOString().slice(0, 10)));
    for (let i = 0; i < (choose ? vehicles.length : mode === 6 ? 1 : 3); i++) {
      const q = sim.quote(mode, i),
        v = vehicles[q.vehicle];
      const lock = describeLock(q);
      rows.push(
        btn(
          carName(v),
          'offer:' + i,
          'car',
          lock || (mode === 1 ? v.hp + ' hp' : mode === 7 ? money(q.fee) : money(q.reward)),
          lock ? 'dim' : '',
          v.year + ' · ' + v.category + ' · ' + v.engineName,
        ),
      );
    }
    if (!choose && mode !== 6 && !s.active) rows.push(btn('Next day', 'day', 'rotate', '$25'));
    return card('Job board', modes[mode][0], rows, 'board', 'car');
  }
  if (page === 'offer' || page === 'confirm') {
    const q = sim.quote(a.mode, a.offer),
      car = vehicles[q.vehicle];
    const choice = a.mode === 1,
      career = s.active && s.mode !== 1;
    const swapping = choice ? a.saves.hasBuild : career;
    const lock = describeLock(q);
    const chapter = q.commission;
    const book = commissions[car.id],
      order = book.orders[chapter - 1];
    return card(
      order ? chapters[chapter - 1] + '   /   ' + order.name : modes[a.mode][0],
      carName(car),
      [
        title(car.year + '  ·  ' + car.category, car.engineName + '  /  ' + car.hp + ' hp'),
        order ? cue(order.note) : note(car.story),
        order && row('Road test', 'Required'),
        chapter >= 2 && row('Torque sequence', 'Required'),
        chapter === 4 && row('Specified paint', paints[book.paint][0]),
        chapter === 4 && row('Output target', Math.floor(car.hp * 1.16 + 0.0001) + ' hp'),
        chapter === 4 && note('A Sport kit is included with this order.'),
        choice && a.showroom?.vehicle === car.id && row('Showroom finish', paints[a.showroom.paint][0]),
        !order && q.primary < parts.length && cue(parts[q.primary].clue),
        choice
          ? row('Resources', 'Unlimited', 'ok')
          : q.fee
            ? row('Acquisition', money(q.fee))
            : row('Contract value', money(q.reward), 'ok'),
        q.time > 0 && row('Time limit', duration(q.time)),
        lock &&
          note(
            q.lock === 96
              ? 'Complete the preceding commission on this model first.'
              : 'Requires ' + lock.toLowerCase() + '.',
            'warn',
          ),
        swapping &&
          note(
            choice
              ? 'Starting another build replaces your current sandbox vehicle.'
              : 'Starting this job returns your current contract. Parts and fees already paid will not be refunded.',
            'warn',
          ),
        choice && career && note('Your career will be saved in its own slot.'),
        choice && a.saves.hasBuild && btn('Resume sandbox', 'resumeSandbox', 'rotate'),
        q.lock === 96
          ? btn('Service record', 'book:' + car.id, 'prev')
          : lock
            ? btn('View upgrades', 'page:upgrade', 'garage')
            : primary(
                page === 'confirm'
                  ? 'Confirm change'
                  : choice
                    ? 'Start build'
                    : q.fee
                      ? 'Purchase project'
                      : 'Accept job',
                swapping && page !== 'confirm' ? 'page:confirm' : 'accept',
                'check',
              ),
      ],
      order ? 'book' : 'contracts',
      'car',
    );
  }
  if (page === 'return')
    return card(
      head(s),
      'Return job?',
      [
        note(
          'The contract will close without payment. Purchased parts and salvage fees are not refunded.',
          'warn',
        ),
        primary('Resume repair', 'page:service', 'prev'),
        btn('Return without pay', 'cancel', 'close'),
      ],
      'service',
      'work',
    );
  if (page === 'auction' || page === 'fleet') {
    const own = page === 'fleet',
      rows = [];
    for (const car of vehicles) {
      const item = s.fleet[car.id];
      if (own !== !!item.owned) continue;
      const q = sim.quote(1, car.id);
      rows.push(
        btn(
          carName(car),
          own ? 'sale:' + car.id : 'bids:' + car.id,
          'car',
          own ? money(q.sale) : q.license ? 'Locked' : money(Math.floor(car.value * 0.25)),
          q.license && !own ? 'dim' : '',
          own
            ? item.quality + '% · ' + (item.odometer / 1000).toFixed(1) + ' km'
            : car.year + ' · ' + car.category,
        ),
      );
    }
    return card(
      money(s.cash) + '   /   Trade',
      own ? 'My collection' : 'Auction house',
      [
        !own &&
          note(
            'Listed amounts are opening bids. Each lot has a hidden reserve. Unsold lots rotate on the next shop day.',
          ),
        s.active && note('Finish or return your current job to trade vehicles.'),
        ...rows,
        !rows.length &&
          note(
            own
              ? 'Buy a project at auction or keep a restored junkyard vehicle.'
              : 'You own every vehicle in the collection.',
          ),
        btn(own ? 'Explore auctions' : 'My collection', own ? 'page:auction' : 'page:fleet', 'car'),
      ],
      'business',
      'car',
    );
  }
  if (page === 'bids' || page === 'sale') {
    const car = vehicles[a.trade],
      item = s.fleet[car.id],
      q = sim.quote(1, car.id);
    const issue = q.license === 99 ? 'Rank ' + car.rank : upgradeList[q.license - 1]?.[0];
    return card(
      car.year + '   /   ' + car.engineName,
      carName(car),
      [
        note(car.story),
        row('Shop funds', money(s.cash)),
        row('Restored list price', money(car.value)),
        ...(item.owned
          ? [
              row('Appraised value', money(q.sale)),
              row('Condition', item.quality + '%'),
              row('Outstanding faults', q.unresolved, q.unresolved ? 'warn' : 'ok'),
              row('Acquired from', ['Earlier save', 'Auction', 'Junkyard', 'Hidden project'][item.acquired]),
              row('Service visits', item.sessions),
              row('Road distance', (item.odometer / 1000).toFixed(2) + ' km'),
              row('Finish', paints[item.paint][0]),
              row('Investment', money(item.price)),
              row('Resale margin', money(q.sale - item.price), q.sale > item.price ? 'ok' : 'warn'),
              primary('Service vehicle', 'own', 'wrench'),
              btn(
                'Sell for ' + money(q.sale),
                a.confirmSale ? 'sell' : 'askSale',
                'cash',
                a.confirmSale ? 'Confirm' : '',
              ),
            ]
          : [
              issue && note('Requires ' + issue + '.', 'warn'),
              row('Estimated condition', '≈ ' + q.grade + '%'),
              row('Reported issues', q.defects, 'warn'),
              note('Inspect the car after purchase. Unresolved faults reduce the appraisal.'),
              control('Bid', money(a.bid), 'bid:-100', 'bid:100'),
              tokens([-500, -50, 50, 500].map((n) => ({ text: (n > 0 ? '+' : '') + n, cmd: 'bid:' + n }))),
              s.bids > 0 && row('Bids placed', s.bids),
              !issue && primary('Place bid', 'bidNow', 'cash'),
            ]),
        s.active && btn('Current job', 'page:report', 'work'),
      ],
      item.owned ? 'fleet' : 'auction',
      'car',
    );
  }
  if (page === 'lot') {
    const found = s.searchDay === s.day ? s.findMask : 0;
    const taken = found.toString(2).replaceAll('0', '').length;
    return card(
      'Salvage   /   Day ' + s.day,
      'Junkyard explorer',
      [
        note(
          'Search the numbered shutters for parts, cash and a hidden project key. The first three searches each shop day are free.',
        ),
        title(
          taken === 9 ? 'All bins searched' : 'Search a bin',
          taken === 9 ? '9 / 9' : taken < 3 ? 3 - taken + ' free' : '$18 each',
        ),
        {
          kind: 'lot',
          items: Array.from({ length: 9 }, (_, i) => ({
            text: binName(i),
            cmd: 'search:' + i,
            done: !!(found & (1 << i)),
          })),
        },
        taken > 0 && note(recovered(s), s.loot === 255 ? '' : 'ok'),
        s.yardProject < vehicles.length && title('Reserved project', 'Key recovered'),
        s.yardProject < vehicles.length &&
          btn(
            carName(vehicles[s.yardProject]),
            'offer:3',
            'star',
            money(s.yardPrice),
            'enabled',
            'Held until you buy or release it',
          ),
        s.yardProject < vehicles.length &&
          btn(
            a.passKey ? 'Confirm release' : 'Release reservation',
            a.passKey ? 'decline' : 'discardKey',
            'close',
          ),
        s.active && btn('Return to repair', 'page:service', 'wrench'),
        primary('Browse project cars', 'mode:7', 'car'),
        !s.active && btn('Next shop day', 'day', 'rotate', '$25'),
      ],
      'board',
      'pin',
    );
  }
  if (page === 'invoice')
    return card(
      'Work order closed',
      carName(v),
      [
        note(
          s.mode === 1
            ? 'Sandbox build saved.'
            : s.mode === 7 || s.mode === 8
              ? s.fleet[s.vehicle].owned
                ? 'Added to your collection.'
                : 'Project sold.'
              : 'Vehicle delivered. The shop ledger is up to date.',
          'ok',
        ),
        s.award &&
          note('Manufacturer medal earned. Your payment includes a ' + money(s.award) + ' award.', 'ok'),
        ...(a.saves.review?.call !== undefined && s.mode !== 1
          ? [
              ['Right call', a.saves.review.call],
              ['Clean work', a.saves.review.clean],
              ['Road proven', s.road > 0],
            ].map(([text, done]) => row(text, done ? '★' : '☆', done ? 'ok' : ''))
          : []),
        row('Payment', money(s.nextPay), 'ok'),
        s.bonus > 0 && row('Of that, first-test bonus', money(s.bonus), 'ok'),
        s.tip > 0 && row('Of that, road test tip', money(s.tip), 'ok'),
        row('Costs', money(s.costs)),
        s.kitDue > 0 && row('Of that, Sport kit at delivery', money(s.kitDue)),
        row('Net change', money(s.nextPay - s.costs)),
        row('Experience', '+' + s.nextXp + ' XP'),
        row('Current rank', ranks[s.rank - 1]),
        row('Time in bay', duration(s.seconds)),
        s.mode === 1 && btn('Continue build', 'resumeSandbox', 'rotate'),
        s.commission && btn('Service record', 'book:' + v.id, 'star', s.fleet[v.id].book + ' / 4'),
        primary('Find another job', 'page:board', 'next'),
        btn('My workshop', 'page:business', 'garage'),
      ],
      'board',
      'check',
    );
  return card(head(s), 'Workbench', [
    btn('Open job board', 'page:board', 'car'),
    s.active && btn('Current vehicle', 'page:service', 'car'),
  ]);
}
