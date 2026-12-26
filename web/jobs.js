import { tools, systems, ranks, toolId, upgradeList, modes } from '../content/tools.mjs';
import { parts, partId, partName, prerequisites, tightening } from '../content/parts.mjs';
import { vehicles, paints } from '../content/vehicles.mjs';
import { problems } from '../content/schema.mjs';
import { commissions, chapters } from '../content/commissions.mjs';
export {
  commissions,
  chapters,
  tools,
  systems,
  ranks,
  toolId,
  upgradeList,
  modes,
  parts,
  partId,
  partName,
  prerequisites,
  vehicles,
  paints,
  problems,
};
export const money = (n) => '$' + Math.round(n).toLocaleString('en-US');
export const duration = (n) =>
  Math.floor(n / 60) + ':' + String(Math.max(0, Math.floor(n % 60))).padStart(2, '0');
export const carName = (car) => car.make + ' ' + car.name;
export const jobName = (s) =>
  s.mode === 8
    ? 'Collection'
    : s.commission
      ? chapters[s.commission - 1] + ' · ' + s.commission + '/4'
      : modes[s.mode][0];
export const tuned = (s) => s.mode === 5 || s.commission === 4;
export const label = (s, i = s.selected) => partName(i, s.car);
export const guided = (s) => !!(s.settings & 1);
export const strict = (s) => !!(s.settings & 2) || (s.active && s.commission >= 2);
export const has = (s, i) => !!(s.upgrades & (1 << i));
export const caseId = (s) => 'WO–' + String(s.seed % 99999 || 1).padStart(5, '0');
export const bad = (part) => part.health < 55 || !part.balanced;
export const isOpen = (p) => p.state === 1;
export const paintName = (s) => paints[s.colorPick][0];
export const fasteners = (s, step) =>
  step === 'TIGHTEN' ? tightening[s.station] : Array.from({ length: s.station }, (_, i) => i);
export const loose = (s, i) => !!(s.current.loose & (1 << i));
export const boltCount = (s) => fasteners(s).filter((i) => loose(s, i)).length;
export const keys = ['A', 'B', 'C'];
export const leads = ['12 V', 'GND', '5 V'];
export const pinIndex = (s, i) => (i * (1 + (Math.floor(s.seed / 5) % 2)) + 1 + (s.seed % 3)) % 3;
export const signal = (s, i) => leads[keys.findIndex((_, k) => pinIndex(s, k) === i)];
export { sockets } from '../content/tools.mjs';
export const styles = ['Factory', 'Touring', 'Six spoke', 'Wire mesh'];
export const stripes = ['None', 'Carbon', 'Ivory', 'Track gold'];
export const spoilers = ['Standard', 'Lip wing', 'High wing'];
export const accents = ['Crimson', 'Cobalt', 'Hazard', 'Lagoon', 'Iris', 'Frost'];
export const hexes = ['#d0152b', '#346cd5', '#ffab2b', '#20a19c', '#9456da', '#c5cbd3'];
export const viewList = [
  ['car', 'Bay'],
  ['motor', 'Engine'],
  ['wheel', 'Wheels'],
  ['lift', 'Underside'],
  ['parts', 'Exploded'],
  ['bench', 'Bench'],
  ['test', 'Dyno'],
  ['car', 'Drive'],
  ['rotate', 'Showcase'],
  ['xr', 'Walk around'],
  ['wrench', 'Tool rack'],
  ['pin', 'Yard'],
  ['pin', 'Salvage'],
  ['tune', 'Bodywork'],
];
export const classIcon = (i) =>
  [
    'car',
    'motor',
    'diag',
    'motor',
    'settings',
    'wheel',
    'wheel',
    'lift',
    'tool',
    'wrench',
    'settings',
    'diag',
  ][i] || 'cube';
export const toolIcon = (i) =>
  [
    'focus',
    'wrench',
    'tool',
    'wrench',
    'tool',
    'tool',
    'lift',
    'lift',
    'diag',
    'diag',
    'tool',
    'tune',
    'wheel',
    'wheel',
    'bench',
    'test',
    'tool',
    'tool',
    'bench',
    'plus',
    'test',
  ][i];
export const nameStep = {
  SCAN: 'Run diagnostic scan',
  TEST: 'Test component',
  LIFT: 'Raise vehicle',
  REMOVE: 'Loosen fastener',
  PULL: 'Remove component',
  FIX: 'Repair component',
  REPLACE: 'Replace component',
  SEAT: 'Refit component',
  TIGHTEN: 'Tighten fastener',
  PIN: 'Repair wiring',
  BALANCE: 'Balance wheel',
  WELD: 'Weld damaged metal',
  SAND: 'Sand and prime',
  SPRAY: 'Apply finish',
  POLISH: 'Polish brightwork',
  DYNO: 'Run dyno test',
  FINISH: 'Complete job',
  TUNE: 'Tune engine',
  SELECT: 'Find the fault',
  FILL: 'Fill reservoir',
  WASH: 'Wash part',
  DRIVE: 'Proving ground',
};
export const workTime = {
  SCAN: 670,
  TEST: 520,
  LIFT: 300,
  REMOVE: 415,
  TIGHTEN: 535,
  PULL: 360,
  SEAT: 340,
  FIX: 750,
  REPLACE: 340,
  WELD: 1090,
  SAND: 980,
  SPRAY: 1170,
  POLISH: 910,
  FILL: 845,
  WASH: 740,
};
export const bodySteps = ['WELD', 'SAND', 'SPRAY', 'POLISH', 'FILL', 'WASH', 'FIX'];
export function serviceLabel(s, step, i = s.selected, bolt = s.selectedBolt) {
  const noun = label(s, i);
  const open = i === partId.hood;
  const text = {
    TEST: (parts[i].test === 0 ? 'Inspect ' : 'Test ') + noun,
    REMOVE:
      (parts[i].tool === toolId.pliers
        ? 'Release clip'
        : parts[i].tool === toolId.driver
          ? 'Remove screw'
          : 'Loosen bolt') + (s.station > 1 ? ' ' + (bolt + 1) : ''),
    TIGHTEN: (parts[i].nm ? 'Torque bolt' : 'Secure fastener') + (s.station > 1 ? ' ' + (bolt + 1) : ''),
    PULL: open ? 'Open ' + noun : parts[i].tool === toolId.drain ? 'Drain ' + noun : 'Remove ' + noun,
    SEAT: (open ? 'Close ' : 'Install ') + noun,
    SPRAY: 'Spray ' + paintName(s),
    REPLACE: s.mode === 1 || s.current.stock ? 'Fit new part' : 'Buy & replace · ' + money(s.price),
    WASH: s.current.work ? 'Finish repair' : 'Wash & refurbish',
    FINISH:
      s.mode === 1 ? 'Save build' : s.mode === 7 || s.mode === 8 ? 'Keep in collection' : 'Complete job',
    LIFT: 'Raise lift',
    DRIVE: 'Start road test',
    DYNO: 'Start dyno',
  };
  return text[step] || nameStep[step] || 'Inspect';
}
export function hint(s, step) {
  const p = s.part;
  const what = label(s).toLowerCase();
  const help = {
    SCAN: 'Connect the scan computer to read stored fault codes.',
    TEST:
      p.id === partId.battery && s.fresh && s.mode === 0
        ? 'Clicks and dim lamps suggest low voltage. Test the battery against ' + instrument(s).spec + '.'
        : p.test === toolId.meter
          ? 'Compare the meter reading with ' + instrument(s).spec + '.'
          : tools[p.test].help,
    SELECT: 'Choose a component and test it. Each new test reduces your diagnostic bonus.',
    LIFT: 'Lift the vehicle to clear the underside and unload the wheels.',
    REMOVE: p.socket
      ? 'Turn counterclockwise with a ' + p.socket + ' mm socket. Release every marked bolt.'
      : tools[p.tool].help,
    TIGHTEN: p.nm
      ? 'Tighten to ' + p.nm + ' Nm with a ' + p.socket + ' mm socket. Follow the numbered pattern.'
      : tools[p.tool].help,
    PULL:
      p.tool === toolId.drain
        ? 'Position the drain pan and release the plug.'
        : s.selected === 0
          ? 'Lift the front edge to expose the service bay.'
          : 'Pull the ' + what + ' clear of its mount.',
    SEAT:
      s.selected === 0
        ? 'Lower the lid and engage the latch.'
        : 'Align the ' + what + ' with its mount and push it home.',
    REPLACE: s.current.stock
      ? 'One compatible spare is ready in inventory.'
      : 'Fit a new part or refurbish the original at the bench.',
    WASH: s.current.work
      ? 'The part is clean. Finish the surfaces and inspect the seals.'
      : 'Lift off the oil and grit before the final repair.',
    WELD: 'Run an even bead over the split metal.',
    SAND: 'Strip loose paint and apply a layer of primer.',
    SPRAY: 'Choose a finish and spray in overlapping passes.',
    POLISH: 'Buff the tarnished chrome until it shines.',
    TUNE: 'Reach ' + s.powerGoal + ' hp. Fit a performance kit and adjust the map to find peak power.',
    DYNO: 'All parts seated. Verify output with a controlled run.',
    DRIVE: 'Pass at least four of six gates on the 360 m course.',
    FINISH:
      s.mode === 7
        ? 'Keep the project or sell it at its restored value.'
        : 'All required checks passed. Sign off the work order.',
    PIN: 'Match each lead to a terminal using the voltage reading.',
    BALANCE: 'Choose a counterweight opposite the heavy spot.',
    FILL: 'Fill to the service mark before closing the system.',
  };
  return help[step] || tools[s.selectedTool].help;
}
export function stateOf(s, i) {
  const p = s.parts[i];
  if (!p.health) return 'Absent';
  if (p.state === 1) return i === 0 ? 'Open' : 'On bench';
  if (p.loose) return p.state === 2 ? 'Refitting' : 'Loose';
  if (p.known === 2) return parts[i].code;
  if (p.known === 0) return 'Untested';
  if (!p.balanced) return 'Unbalanced';
  return p.health + '%';
}
export function complaint(s) {
  if (s.commission) return commissions[s.vehicle].orders[s.commission - 1].note;
  const id = s.mode === 3 && s.parts[s.target]?.known === 1 ? s.lastFault : s.target;
  if (s.mode === 5) return 'Give it a new finish and bring it up to ' + s.powerGoal + ' hp.';
  if (s.mode === 8 && id >= parts.length) return 'This vehicle belongs to your collection.';
  if (id >= parts.length)
    return s.mode === 1
      ? 'Choose a component, try a full rebuild or introduce a fault.'
      : 'Verify the vehicle before delivery.';
  return parts[id].clue || 'Check the ' + label(s, id).toLowerCase() + '.';
}
// Status carries thousandths so the specification and the live meter
// come from the same place, independent of display and language.
const instruments = [
  ['Condition', '%', 0],
  ['Voltage', ' V', 2],
  ['Resistance', ' Ω', 3],
  ['Compression', ' psi', 0],
  ['Plug gap', ' mm', 2],
  ['Valve lift', ' mm', 2],
  ['Bearing play', ' mm', 3],
  ['Tread depth', ' mm', 2],
  ['Pad thickness', ' mm', 2],
  ['Disc thickness', ' mm', 2],
  ['Fluid level', ' L', 3],
  ['Gear backlash', ' mm', 2],
];
export function instrument(s) {
  const [title, unit, n] = instruments[s.unitKind] || instruments[0];
  const format = (raw) => (raw / 1000).toFixed(n);
  const spec = format(s.limitMin) + '–' + format(s.limitMax) + unit;
  const value = s.measured >= 1e9 ? 'OL' : format(s.measured) + unit;
  return { title, spec, value };
}
export function reading(s) {
  if (s.current.known !== 1) return '';
  const { title, value } = instrument(s);
  const fail = s.current.health < 55;
  if (s.unitKind === 0) return (fail ? 'Wear detected' : 'Serviceable') + ' · ' + s.current.health + '%';
  if (s.unitKind === 10 && s.current.state === 1) return '0.00 L · Drained';
  if (s.measured >= 1e9) return 'OL · Open circuit';
  const message =
    s.unitKind === 1
      ? fail
        ? 'Low voltage'
        : 'Nominal'
      : s.unitKind === 2
        ? fail
          ? s.measured < s.limitMin
            ? 'Low resistance'
            : 'High resistance'
          : 'Within limits'
        : s.unitKind === 3
          ? fail
            ? 'Pressure loss'
            : 'Holding'
          : title + ' · ' + (fail ? 'Outside limit' : 'Within limits');
  return value + ' · ' + message;
}
// The case requires a lift. Its contents are reached through the same
// opening even though they have no lift requirement of their own.
export const underneath = (s) =>
  s.part.lift || (s.selected >= partId.selector && s.selected <= partId.flywheel);
export function viewFor(s, step) {
  if (['SCAN', 'DYNO', 'FINISH', 'DRIVE', 'TUNE', 'SAND', 'SPRAY', 'POLISH', 'SELECT'].includes(step))
    return 0;
  if (isOpen(s.current) && s.selected !== 0) return 5;
  if (
    s.selected >= 100 &&
    s.selected < 136 &&
    (s.selected - 100) % 9 === 1 &&
    isOpen(s.parts[s.selected - 1])
  )
    return 5;
  if (s.selected === 0) return 0;
  if (s.selected >= 100 && s.selected < 136) return 2;
  if (underneath(s)) return 3;
  return 1;
}
export function describeLock(q) {
  if (!q.lock) return '';
  if (q.lock === 96) return 'Prior delivery';
  if (q.lock === 97) return 'Find a project key first';
  if (q.lock === 99) return 'Rank ' + Math.max(vehicles[q.vehicle].rank, q.commission || 1);
  return q.lock === 98 ? 'Already owned' : upgradeList[q.lock - 1]?.[0] || 'Locked';
}
export const binName = (i) => keys[Math.floor(i / 3)] + ((i % 3) + 1);
export function recovered(s) {
  if (s.loot === 257 && vehicles[s.yardProject])
    return 'Found keys to a ' + carName(vehicles[s.yardProject]) + '.';
  if (s.loot === 256) return 'Found $95.';
  if (s.loot >= parts.length) return 'Nothing usable in this bin.';
  return 'Recovered ' + parts[s.loot].name + '.';
}
