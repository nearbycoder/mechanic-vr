// What a fault gives away before anything is opened. The key lets the car
// speak, and each suspect says what it would have done. Choosing between them
// is the diagnosis. `heard` follows the order of the ailments in Blood.
import { parts } from './parts.mjs';

export const heard = [
  ['It runs sweetly', 'A clean start and a steady idle.'],
  ['Dead silence', 'No click and no lamps. No power reaches the starter.'],
  ['Fast clicking', 'The relay chatters and the lamps fade out.'],
  ['A slow, heavy crank', 'It barely turns, but the lamps stay bright.'],
  ['It starts, then dies', 'It catches, runs rough and cuts out.'],
  ['One beat is missing', 'It runs, but a cylinder drops out of step.'],
  ['The idle hunts', 'The revs rise and fall on their own.'],
  ['A deep knock', 'A heavy knock from low inside the engine.'],
  ['A light tapping', 'Quick, regular taps from the top of the engine.'],
  ['A sharp squeal', 'Something slips at the front of the engine.'],
  ['A rattle at startup', 'Loose metal rattles until the oil comes up.'],
  ['A sharp tick', 'Gas escapes in ticks right beside the engine.'],
  ['A loud roar', 'The exhaust is open somewhere underneath.'],
  ['A steady hiss', 'Air is getting past a seal at the top.'],
  ['A lamp stays on', 'It runs, but the red charge lamp never goes out.'],
  ['The needle climbs', 'It runs, but it gets hot in seconds.'],
  ['The oil lamp flickers', 'It runs, but oil is low or leaking.'],
  ['A rising whine', 'The whine follows the speed of the motor.'],
  ['It sounds healthy', 'So the trouble only shows on the road.'],
  ['Not ready yet', 'Something is still off the car.'],
];

/** One family for the four corners, both banks and every cylinder. */
export const family = (key) => key.replace(/(FL|FR|RL|RR|[LR]|\d+)$/, '');

// The sign of each family, then the parts it is easily mistaken for.
const signs = {
  battery: ['Relay clicks fast. Lamps fade as you turn the key.', 'starter', 'fuse', 'alternator'],
  fuse: ['Dead silence. No lamps, though the battery is good.', 'battery', 'wiring', 'ignition'],
  wiring: ['Everything drops out over bumps, then comes back.', 'fuse', 'alternator', 'battery'],
  starter: ['Cranks slow and heavy. Lamps stay bright.', 'battery', 'ignition', 'fuse'],
  ignition: ['Starts, then dies as it warms up.', 'injectors', 'starter', 'plug'],
  air: ['Chokes when you open it up. The idle hunts.', 'carb', 'injectors', 'turbo', 'plenum'],
  carb: ['Stumbles as the throttle opens. The idle hunts.', 'air', 'plenum', 'ignition'],
  injectors: ['Uneven idle and a strong smell of fuel.', 'plug', 'air', 'plenum', 'ignition'],
  turbo: ['Whistles at high revs, then loses its push.', 'plenum', 'exhaust', 'belt'],
  plenum: ['A steady hiss. The idle hunts.', 'injectors', 'air', 'turbo'],
  belt: ['A sharp squeal just after startup.', 'alternator', 'pump', 'chainTime'],
  alternator: ['Starts fine. The charge lamp never goes out.', 'battery', 'belt', 'wiring'],
  coolant: ['Runs hot. The reservoir is low and cloudy.', 'radiator', 'pump', 'gasket'],
  radiator: ['Runs hot. A sweet smell and a green puddle.', 'coolant', 'pump', 'sump'],
  pump: ['Runs hot, with a grind near the belt.', 'radiator', 'belt', 'coolant'],
  oil: ['The oil lamp flickers. The dipstick is dry.', 'filter', 'sump', 'pump'],
  filter: ['Oil runs down the outside of the canister.', 'sump', 'oil', 'cover'],
  sump: ['Oil drips from the lowest point after a hit.', 'filter', 'transOil', 'oil'],
  chainTime: ['Rattles for a second on every cold start.', 'rocker', 'belt', 'cam'],
  plug: ['One cylinder misses, worst under load.', 'injectors', 'ignition', 'valves'],
  cover: ['Fresh oil along the top edge of the engine.', 'filter', 'gasket', 'sump'],
  rocker: ['Light, quick taps from the top end.', 'cam', 'chainTime', 'valves'],
  cam: ['A slow metal knock from the top end.', 'rocker', 'chainTime', 'rod'],
  valves: ['Pops back through the intake.', 'plug', 'injectors', 'gasket'],
  head: ['White smoke and low compression.', 'gasket', 'piston', 'valves'],
  gasket: ['Milky oil and bubbles in the coolant.', 'head', 'coolant', 'oil'],
  rod: ['A deep knock that follows one cylinder.', 'piston', 'crank', 'cam'],
  piston: ['Blue smoke at speed.', 'rod', 'valves', 'plug'],
  crank: ['A deep rumble that grows under load.', 'rod', 'oil', 'clutch'],
  exhaust: ['A sharp tick beside the engine.', 'muffler', 'rocker', 'plug'],
  muffler: ['A hollow rattle out by the tailpipe.', 'pipe', 'exhaust', 'shock'],
  pipe: ['A low roar under the middle of the car.', 'muffler', 'exhaust', 'shaft'],
  shaft: ['A vibration through the floor at speed.', 'diff', 'hub', 'tire'],
  chain: ['Jumps and snatches as you accelerate.', 'clutch', 'gear', 'selector'],
  diff: ['Howls through every corner.', 'shaft', 'hub', 'gear'],
  transfer: ['Slips out of low range on a climb.', 'selector', 'clutch', 'diff'],
  transOil: ['The box runs hot and smells burnt.', 'gearbox', 'clutch', 'sync'],
  gearbox: ['Oil weeps from a crack in the casing.', 'transOil', 'sump', 'clutch'],
  selector: ['The lever jams between gears.', 'sync', 'clutch', 'gear'],
  gear: ['Whines in one gear only.', 'sync', 'diff', 'selector'],
  sync: ['Crunches on a quick shift.', 'clutch', 'selector', 'gear'],
  clutch: ['Revs climb, but the car does not.', 'sync', 'selector', 'gear'],
  port: ['The plug locks, but charging never starts.', 'inverter', 'cells', 'fuse'],
  inverter: ['A power warning when you accelerate.', 'motor', 'cells', 'port'],
  pack: ['Scars on the cover from road debris.', 'cells', 'inverter', 'reducer'],
  cells: ['Full charge, but half the range.', 'pack', 'inverter', 'port'],
  reducer: ['Whines as the car slows itself down.', 'motor', 'hub', 'inverter'],
  motor: ['Power arrives in pulses.', 'inverter', 'reducer', 'cells'],
  tire: ['Goes soft over a few days.', 'hub', 'spring', 'rotor'],
  caliper: ['The wheel runs hot after a short drive.', 'brake', 'rotor', 'hub'],
  brake: ['Squeals as the car slows down.', 'rotor', 'caliper', 'hub'],
  rotor: ['The pedal pulses under your foot.', 'brake', 'caliper', 'tire'],
  hub: ['Drones louder and louder with speed.', 'tire', 'brake', 'shaft'],
  shock: ['Keeps bouncing after a bump.', 'spring', 'arm', 'tire'],
  spring: ['That corner sits lower than the rest.', 'shock', 'tire', 'arm'],
  arm: ['Clunks when you brake.', 'shock', 'hub', 'spring'],
  leaf: ['The bed sags with nothing in it.', 'shock', 'spring', 'tire'],
  brakeFluid: ['The lever goes soft.', 'caliper', 'brake', 'rotor'],
};
export const signOf = (id) => signs[family(parts[id].key)]?.[0] ?? '';
/** Look-alikes on the same corner, bank or cylinder where there is one. */
export function lookAlikes(id, fitted) {
  const { key } = parts[id];
  const tail = key.slice(family(key).length);
  const pick = (name) => {
    const near = [name + tail, name, name + 'L', name + '1', name + 'FL', name + 'RL'];
    return parts.find((p) => near.includes(p.key) && fitted(p.id) && p.id !== id)?.id;
  };
  const found = (signs[family(key)] ?? []).slice(1).map(pick);
  return [...new Set(found.filter((p) => p !== undefined))];
}
