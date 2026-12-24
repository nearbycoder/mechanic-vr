// The shared instrument meter occupies words 130–159 of the host frame.
// Only the active station uploads textures or updates its display.
import { rigInstruments, rigReadout } from './instruments.js';
import { transferDisplay, transferReadout } from './transfer.js';
import { drawCircuit, meterReadout } from './circuit.js';
const bench = {
  14: { render: rigInstruments, read: rigReadout },
  15: { render: transferDisplay, read: transferReadout },
  16: { render: drawCircuit, read: meterReadout },
};
export function benchReadout(a) {
  return bench[a.s.view].read(a.sim.meter);
}
export function updateInstruments(r, sim, display, now) {
  const current = bench[sim.s.view];
  if (!current) return;
  current.render(r, sim, now);
  display.training(now);
}
