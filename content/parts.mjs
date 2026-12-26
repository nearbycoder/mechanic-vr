// The order of these records is also the save ID. Add new parts at the end.
// Each prerequisite must come off before its dependent can come out. Missing
// equipment (e.g. a carburetor on an EV) is filtered out for each vehicle.
import { systems, toolId } from './tools.mjs';
export const parts = [];
// Bolt numbers around the mounting face, in tightening order. The service
// card and the simulation both use these zero-based indices.
export const tightening = [[], [0], [0, 1], [0, 1, 2], [0, 2, 1, 3], [0, 2, 4, 1, 3], [0, 3, 1, 4, 2, 5]];
const ice = (v) => !v.electric,
  car = (v) => !v.bike,
  road = (v) => car(v) && ice(v),
  twin = (v) => v.bike,
  ev = (v) => v.electric;
const banks = (v) => ice(v) && v.layout !== 1;
const four = (v) => v.shape === 5,
  truck = (v) => v.shape === 1;
function add(key, name, system, price, requires = [], options = {}) {
  const {
    on = () => true,
    bolts = 2,
    socket = 12,
    nm = 28,
    tool = 'ratchet',
    repair = 'washer',
    fault = true,
    lift = false,
    code,
    clue,
    test = 'hands',
    ...extra
  } = options;
  parts.push({
    id: parts.length,
    key,
    name,
    system: systems.indexOf(system),
    price,
    requires,
    on,
    bolts,
    socket,
    nm,
    tool: toolId[tool],
    repair: toolId[repair],
    fault,
    lift,
    code: code || 'M' + String(100 + parts.length),
    clue,
    test: toolId[test],
    ...extra,
  });
}
const bare = { bolts: 0, tool: 'hands', socket: 0, nm: 0 };
const clip = { bolts: 1, tool: 'pliers', socket: 0, nm: 0 };
const screw = { bolts: 2, tool: 'driver', socket: 0, nm: 0 };
const under = { lift: true };
add('hood', 'Hood', 'Body', 240, [], { ...bare, on: car, fault: false });
add('seat', 'Seat', 'Body', 95, [], { ...bare, on: twin, fault: false });
add('battery', '12 V battery', 'Electrical', 95, ['hood', 'seat'], {
  socket: 10,
  nm: 8,
  test: 'meter',
  clue: 'The starter clicks. The lights go dim as soon as I turn the key.',
  code: 'E011',
});
add('fuse', 'Main fuse', 'Electrical', 16, ['hood', 'seat'], {
  ...clip,
  test: 'meter',
  clue: 'I have power at the battery but the dash stays dark.',
});
add('wiring', 'Wiring harness', 'Electrical', 145, ['battery', 'fuse'], {
  ...clip,
  repair: 'meter',
  test: 'meter',
  clue: 'The lights flicker over bumps. Sometimes the gauges drop out.',
});
add('starter', 'Starter motor', 'Electrical', 118, ['battery'], {
  on: ice,
  test: 'meter',
  clue: 'The dash lights are bright but the motor will barely turn.',
});
add('ignition', 'Ignition coil', 'Electrical', 76, ['hood', 'seat'], {
  on: ice,
  ...clip,
  test: 'meter',
  clue: 'It cuts out when it gets hot, then starts again once it cools.',
});
add('air', 'Air cleaner', 'Engine', 35, ['hood'], {
  on: ice,
  bolts: 1,
  socket: 10,
  nm: 9,
  clue: 'It feels like it cannot breathe when I put my foot down.',
});
add('carb', 'Carburetor', 'Engine', 142, ['air'], {
  on: (v) => v.carb,
  bolts: 4,
  clue: 'The motor stumbles when I open the throttle from idle.',
});
add('injectors', 'Fuel rail', 'Engine', 190, ['air'], {
  on: (v) => ice(v) && !v.carb,
  ...clip,
  test: 'meter',
  clue: 'It idles unevenly and the exhaust smells rich.',
});
add('turbo', 'Turbocharger', 'Engine', 360, ['air', 'exhaust'], {
  on: (v) => v.turbo,
  bolts: 3,
  socket: 14,
  nm: 42,
  clue: 'It whistles at high revs, then the boost falls away.',
});
add('plenum', 'Intake manifold', 'Engine', 170, ['carb', 'injectors', 'turbo'], {
  on: ice,
  bolts: 4,
  nm: 24,
  clue: 'The idle hunts. I can hear a hiss under the intake.',
});
add('belt', 'Accessory belt', 'Engine', 45, ['hood'], {
  on: road,
  bolts: 1,
  socket: 14,
  nm: 35,
  clue: 'There is a sharp squeal just after startup.',
});
add('alternator', 'Alternator', 'Electrical', 158, ['belt', 'battery'], {
  on: road,
  test: 'meter',
  clue: 'The charging lamp stays on even after a long run.',
});
add('coolant', 'Coolant', 'Fluids', 23, ['hood'], {
  ...bare,
  on: (v) => !v.bike,
  tool: 'drain',
  repair: 'funnel',
  clue: 'The reservoir is low and the fluid looks cloudy.',
});
add('radiator', 'Radiator', 'Cooling', 155, ['coolant'], {
  on: car,
  bolts: 2,
  socket: 10,
  nm: 15,
  clue: 'There is a sweet smell and a green puddle under the nose.',
});
add('pump', 'Water pump', 'Cooling', 112, ['belt', 'coolant'], {
  on: road,
  bolts: 3,
  nm: 20,
  clue: 'The engine runs hot in traffic, with a grinding sound near the belt.',
});
add('oil', 'Engine oil', 'Fluids', 34, [], {
  ...bare,
  on: ice,
  tool: 'drain',
  repair: 'funnel',
  lift: true,
  clue: 'The oil light flickers at idle. The dipstick is almost dry.',
});
add('filter', 'Oil filter', 'Engine', 22, ['oil'], {
  ...bare,
  on: ice,
  lift: true,
  clue: 'Oil is dripping down the side of the filter canister.',
});
add('sump', 'Oil pan', 'Engine', 110, ['oil'], {
  on: ice,
  bolts: 4,
  socket: 10,
  nm: 14,
  lift: true,
  repair: 'welder',
  clue: 'I hit a curb and the bottom of the engine is leaking.',
});
add('timing', 'Timing cover', 'Engine', 84, ['belt', 'pump'], { on: ice, bolts: 3, nm: 18, fault: false });
add('chainTime', 'Timing chain', 'Engine', 145, ['timing'], {
  on: ice,
  bolts: 1,
  socket: 14,
  nm: 38,
  clue: 'It rattles on cold starts and the timing keeps drifting.',
});
for (let i = 1; i <= 12; i++)
  add('plug' + i, 'Spark plug ' + i, 'Engine', 17, ['ignition'], {
    on: (v) => v.cyl >= i,
    bolts: 1,
    socket: 16,
    nm: 22,
    clue: 'A cylinder misses under load. Check the ignition on cylinder ' + i + '.',
    test: 'gauge',
  });
for (const side of ['L', 'R']) {
  const on = side === 'L' ? ice : banks,
    label = side === 'L' ? 'A' : 'B';
  const plugs = Array.from({ length: 12 }, (_, i) => 'plug' + (i + 1)).filter(
    (_, i) => side === 'L' || i % 2 === 1,
  );
  add('cover' + side, 'Valve cover ' + label, 'Engine', 89, ['hood', 'ignition'], {
    on,
    bolts: 4,
    socket: 10,
    nm: 12,
    clue: 'There is fresh oil along the edge of valve bank ' + label + '.',
  });
  add('rocker' + side, 'Rocker assembly ' + label, 'Engine', 154, ['cover' + side], {
    on,
    bolts: 2,
    nm: 24,
    test: 'gauge',
    clue: 'A regular tapping comes from valve bank ' + label + '.',
  });
  add('cam' + side, 'Camshaft ' + label, 'Engine', 235, ['rocker' + side, 'chainTime'], {
    on,
    bolts: 3,
    socket: 14,
    nm: 38,
    test: 'gauge',
    clue: 'There is a slow metallic knock from the top of bank ' + label + '.',
  });
  add('valves' + side, 'Valve train ' + label, 'Engine', 195, ['cam' + side], {
    on,
    ...clip,
    test: 'gauge',
    clue: 'The motor pops through the intake on bank ' + label + '.',
  });
  add(
    'head' + side,
    'Cylinder head ' + label,
    'Engine',
    320,
    ['valves' + side, 'plenum', 'coolant', ...plugs],
    {
      on,
      bolts: 6,
      socket: 17,
      nm: 80,
      test: 'gauge',
      clue: 'Bank ' + label + ' loses compression and there is white exhaust smoke.',
    },
  );
  add('gasket' + side, 'Head gasket ' + label, 'Engine', 48, ['head' + side], {
    on,
    ...bare,
    test: 'gauge',
    clue: 'The oil looks milky and there are bubbles in the coolant.',
  });
}
for (let i = 1; i <= 12; i++) {
  const on = (v) => v.cyl >= i;
  add('rod' + i, 'Connecting rod ' + i, 'Engine', 118, ['sump'], {
    on,
    socket: 14,
    nm: 46,
    test: 'gauge',
    clue: 'A knock from the bottom end follows cylinder ' + i + '.',
    lift: true,
  });
  add(
    'piston' + i,
    'Piston ' + i,
    'Engine',
    93,
    ['rod' + i, 'gasketL', ...(i % 2 === 0 ? ['gasketR'] : [])],
    { on, ...bare, test: 'gauge', clue: 'Blue smoke at speed. Cylinder ' + i + ' is losing compression.' },
  );
}
add(
  'crank',
  'Crankshaft',
  'Engine',
  450,
  ['chainTime', 'flywheel', ...Array.from({ length: 12 }, (_, i) => 'rod' + (i + 1))],
  {
    on: ice,
    bolts: 5,
    socket: 19,
    nm: 90,
    lift: true,
    test: 'gauge',
    clue: 'A deep rumble rises from the main bearings under load.',
  },
);
add(
  'block',
  'Engine block',
  'Engine',
  640,
  [
    'crank',
    'starter',
    'alternator',
    'filter',
    'gasketL',
    'gasketR',
    'exhaust',
    ...Array.from({ length: 12 }, (_, i) => 'piston' + (i + 1)),
  ],
  { on: ice, tool: 'hoist', bolts: 2, socket: 0, nm: 0, repair: 'welder', fault: false },
);
add('exhaust', 'Exhaust manifold', 'Exhaust', 154, ['hood'], {
  on: ice,
  bolts: 4,
  socket: 14,
  nm: 40,
  repair: 'welder',
  clue: 'A sharp exhaust tick is loudest close to the motor.',
});
add('muffler', 'Muffler', 'Exhaust', 87, [], {
  on: ice,
  ...under,
  bolts: 2,
  socket: 13,
  nm: 25,
  repair: 'welder',
  clue: 'There is a loud hollow rattle out by the tailpipe.',
});
add('pipe', 'Exhaust pipe', 'Exhaust', 113, ['muffler'], {
  on: ice,
  ...under,
  repair: 'welder',
  clue: 'A low roar comes from under the middle of the vehicle.',
});
add('shaft', 'Driveshaft', 'Drive', 208, [], {
  on: (v) => road(v) && !v.mid && v.shape !== 3,
  ...under,
  bolts: 4,
  socket: 14,
  nm: 58,
  clue: 'There is a vibration through the floor at road speed.',
});
add('chain', 'Drive chain', 'Drive', 84, [], {
  on: twin,
  ...clip,
  clue: 'The chain jumps when I accelerate.',
});
add('diff', 'Differential', 'Drive', 300, ['shaft'], {
  on: car,
  ...under,
  bolts: 4,
  socket: 17,
  nm: 66,
  clue: 'The final drive howls in corners.',
});
add('transfer', 'Transfer case', 'Drive', 370, ['shaft'], {
  on: four,
  ...under,
  bolts: 4,
  socket: 17,
  nm: 60,
  clue: 'Low range slips out when climbing in four-wheel drive.',
});
add('transOil', 'Gear oil', 'Fluids', 39, [], {
  on: car,
  ...bare,
  ...under,
  tool: 'drain',
  repair: 'funnel',
  clue: 'The transmission runs hot. Its fluid smells burnt.',
});
add('gearbox', 'Transmission case', 'Transmission', 285, ['shaft', 'transfer', 'chain', 'transOil'], {
  on: ice,
  ...under,
  bolts: 4,
  socket: 17,
  nm: 62,
  repair: 'welder',
  clue: 'There is oil around a crack in the transmission casing.',
});
add('selector', 'Selector forks', 'Transmission', 128, ['gearbox'], {
  on: ice,
  ...clip,
  clue: 'The lever jams when I try to change gears.',
});
for (let i = 1; i <= 7; i++)
  add('gear' + i, 'Gear pair ' + i, 'Transmission', 93 + i * 10, ['selector'], {
    on: (v) => ice(v) && v.gears >= i,
    ...clip,
    clue: 'There is a whine only in gear ' + i + '.',
  });
add('sync', 'Synchronizer set', 'Transmission', 120, ['selector'], {
  on: ice,
  ...clip,
  clue: 'It crunches when I shift quickly, even with the clutch down.',
});
add(
  'input',
  'Input shaft',
  'Transmission',
  183,
  ['sync', ...Array.from({ length: 7 }, (_, i) => 'gear' + (i + 1))],
  { on: ice, bolts: 1, socket: 19, nm: 85, fault: false },
);
add('clutch', 'Clutch pack', 'Transmission', 169, ['gearbox'], {
  on: ice,
  bolts: 4,
  socket: 13,
  nm: 31,
  clue: 'The revs climb but the vehicle barely gains speed.',
});
add('flywheel', 'Flywheel', 'Transmission', 238, ['clutch'], {
  on: ice,
  bolts: 4,
  socket: 17,
  nm: 72,
  fault: false,
});
add('port', 'Charge port', 'High voltage', 125, ['battery'], {
  on: ev,
  ...screw,
  test: 'meter',
  clue: 'The plug locks but the charging light stays dark.',
});
add('isolate', 'Service disconnect', 'High voltage', 85, ['battery'], { on: ev, ...bare, fault: false });
add('inverter', 'Inverter', 'High voltage', 420, ['isolate'], {
  on: ev,
  bolts: 4,
  test: 'meter',
  clue: 'The car displays a power-conversion warning under acceleration.',
});
add('pack', 'Battery enclosure', 'High voltage', 355, ['isolate', 'coolant'], {
  on: ev,
  ...under,
  bolts: 6,
  socket: 17,
  nm: 58,
  repair: 'welder',
  clue: 'The pack cover was struck by road debris.',
});
add('cells', 'Traction modules', 'High voltage', 640, ['pack'], {
  on: ev,
  tool: 'hoist',
  bolts: 2,
  socket: 0,
  nm: 0,
  test: 'meter',
  clue: 'My available range has dropped by half.',
});
add('reducer', 'Reduction gears', 'Drive', 227, ['transOil', 'isolate'], {
  on: ev,
  ...under,
  bolts: 3,
  socket: 14,
  nm: 37,
  clue: 'The final reduction gear whines under regeneration.',
});
add('motor', 'Drive motor', 'High voltage', 525, ['inverter', 'reducer'], {
  on: ev,
  ...under,
  bolts: 4,
  socket: 17,
  nm: 63,
  test: 'meter',
  clue: 'Power delivery pulses. One motor winding has a fault.',
});
for (const [corner, label] of [
  ['FL', 'Front left'],
  ['FR', 'Front right'],
  ['RL', 'Rear left'],
  ['RR', 'Rear right'],
]) {
  const on = (v) => !v.bike || corner[1] === 'L';
  const d = (key, name, system, price, requires, opt) =>
    add(
      key + corner,
      label + ' ' + name,
      system,
      price,
      requires.map((k) => k + corner),
      { on, ...under, ...opt },
    );
  d('wheel', 'wheel', 'Wheels', 120, [], { bolts: 5, socket: 19, nm: 110, fault: false });
  d('tire', 'tire', 'Wheels', 89, ['wheel'], {
    ...bare,
    tool: 'changer',
    repair: 'balancer',
    clue: 'The ' + label.toLowerCase() + ' tire loses air over a few days.',
  });
  d('caliper', 'caliper', 'Brakes', 117, ['wheel'], {
    socket: 14,
    nm: 46,
    clue: 'The ' + label.toLowerCase() + ' wheel gets hot even on short runs.',
  });
  d('brake', 'brake pads', 'Brakes', 52, ['caliper'], {
    ...clip,
    clue: 'The ' + label.toLowerCase() + ' brake squeals when I slow down.',
  });
  d('rotor', 'rotor', 'Brakes', 103, ['caliper'], {
    ...screw,
    clue: 'The pedal pulses. The ' + label.toLowerCase() + ' disc feels uneven.',
  });
  d('hub', 'hub', 'Wheels', 106, ['rotor'], {
    bolts: 1,
    socket: 22,
    nm: 145,
    clue: 'A drone comes from the ' + label.toLowerCase() + ' corner at speed.',
  });
  d('shock', 'damper', 'Suspension', 94, ['wheel'], {
    socket: 17,
    nm: 62,
    clue: 'It keeps bouncing on the ' + label.toLowerCase() + ' after bumps.',
  });
  d('spring', 'spring', 'Suspension', 74, ['shock'], {
    ...bare,
    clue: 'The ' + label.toLowerCase() + ' corner sits lower than the others.',
  });
  d('arm', 'control arm', 'Suspension', 125, ['hub', 'shock'], {
    on: car,
    socket: 17,
    nm: 97,
    clue: 'There is a clunk at the ' + label.toLowerCase() + ' under braking.',
  });
}
add('leaf', 'Rear leaf springs', 'Suspension', 134, ['wheelRL', 'wheelRR'], {
  on: truck,
  ...under,
  bolts: 4,
  socket: 19,
  nm: 105,
  clue: 'The bed sags even when it is empty.',
});
add('brakeFluid', 'Brake fluid', 'Fluids', 19, ['hood'], {
  ...bare,
  tool: 'drain',
  repair: 'funnel',
  clue: 'The brake lever feels soft and the reservoir is low.',
});
add('rail', 'Frame rails', 'Body', 230, [], {
  ...bare,
  ...under,
  repair: 'welder',
  clue: 'The frame has rusted through under the floor.',
});
add('finish', 'Paintwork', 'Body', 175, [], {
  ...bare,
  repair: 'sander',
  clue: 'The clearcoat is peeling. I would love a new finish.',
});
add('detail', 'Brightwork', 'Body', 50, [], {
  ...bare,
  repair: 'polish',
  clue: 'The trim has oxidized and lost its shine.',
});
export const partId = Object.fromEntries(parts.map((p) => [p.key, p.id]));
export function prerequisites(p, v) {
  return p.requires
    .map((k) => partId[k])
    .filter((id) => {
      if (!parts[id]) throw Error('Unknown dependency of ' + p.key);
      // Even cylinders sit under the right head on a two-bank engine.
      // An inline engine only has the left (single) bank record.
      if (
        banks(v) &&
        p.key.startsWith('piston') &&
        Number(p.key.slice(6)) % 2 === 0 &&
        parts[id].key === 'gasketL'
      )
        return false;
      if (
        p.key === 'headL' &&
        banks(v) &&
        parts[id].key.startsWith('plug') &&
        Number(parts[id].key.slice(4)) % 2 === 0
      )
        return false;
      return parts[id].on(v);
    });
}
export function partName(id, v) {
  const p = parts[id];
  if (v.bike) return p.name.replace(' left', '').replace('12 V', '12 V');
  if (p.key === 'hood' && v.mid) return 'Rear engine lid';
  if (p.key === 'hood' && v.electric) return 'Front service lid';
  return p.name;
}
