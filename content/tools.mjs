export const sockets = [8, 10, 12, 13, 14, 16, 17, 19, 22, 24, 27, 30];
export const tools = [
  ['hands', 'Hands', 'Grip a loose part and pull it away. Align it with its seat to refit.'],
  ['ratchet', 'Ratchet', 'Select the right socket. Turn counterclockwise to release each fastener.'],
  ['impact', 'Impact wrench', 'Break seized fasteners free in a short burst.'],
  ['torque', 'Torque wrench', 'Set the specified torque. Tighten in the marked sequence.'],
  ['driver', 'Screwdriver', 'Back out a screw or close up a cover.'],
  ['pliers', 'Pliers', 'Squeeze a retaining clip to disconnect a lead or hose.'],
  ['lift', 'Hydraulic lift', 'Raise the vehicle for access to the running gear and underside.'],
  ['hoist', 'Engine hoist', 'Move a heavy power unit between its cradle and the engine stand.'],
  ['scanner', 'Scan computer', 'Read system fault codes and compare them to the customer complaint.'],
  ['meter', 'Multimeter', 'Probe a circuit for voltage and continuity, then match the pins.'],
  ['welder', 'MIG welder', 'Trace the seam to close a crack and restore structural strength.'],
  ['spray', 'Paint sprayer', 'Spray even overlapping passes in your chosen color.'],
  ['changer', 'Tire changer', 'Break the bead and fit a serviceable tire to the rim.'],
  ['balancer', 'Wheel balancer', 'Counter the heavy spot with the correct weight opposite it.'],
  ['washer', 'Parts washer', 'Degrease and refurbish a removed component on the bench.'],
  ['dyno', 'Dynamometer', 'Feed in throttle and hold the engine in the test band.'],
  ['sander', 'Sander', 'Strip oxidation and key the surface for primer.'],
  ['polish', 'Polisher', 'Buff the surface until the clearcoat shines.'],
  ['drain', 'Drain pan', 'Drain spent fluid before opening a sump or a cooler.'],
  ['funnel', 'Fill kit', 'Meter fresh fluid to the indicated level.'],
  ['gauge', 'Compression gauge', 'Measure cylinder pressure to isolate a mechanical fault.'],
].map(([key, name, help], id) => ({ key, id, name, help }));
export const toolId = Object.fromEntries(tools.map((t) => [t.key, t.id]));
export const modes = [
  [
    'Career',
    'Build a repair business from your first job. Earn cash, gain shop ranks and take on harder work.',
  ],
  ['Sandbox', 'Every vehicle, tool and finish. Unlimited parts, no invoices. Try a complete teardown.'],
  [
    'Restoration',
    'Bring a neglected vehicle back to life. Rebuild the mechanicals, weld, sand and refinish.',
  ],
  [
    'Diagnostic challenge',
    'Read the complaint and test individual parts. No scan shortcuts. Each test counts.',
  ],
  ['Speed mechanic', 'Beat the shop clock. Finish the repair and pass the dyno before time runs out.'],
  ['Custom builds', 'Choose a car and meet a power target with performance parts, tuning and a new finish.'],
  ['Daily jobs', 'A shared, seeded contract for today. One payout per UTC day.'],
  [
    'Junkyard explorer',
    'Search salvage lots for parts, pay for a derelict and decide whether to keep it or sell it.',
  ],
];
export const systems = [
  'Body',
  'Engine',
  'Electrical',
  'Cooling',
  'Transmission',
  'Wheels',
  'Brakes',
  'Suspension',
  'Exhaust',
  'Fluids',
  'Drive',
  'High voltage',
];
export const ranks = ['Apprentice', 'Technician', 'Specialist', 'Master builder', 'Workshop legend'];
export const upgradeList = [
  ['Air compressor', 'Unlock the impact wrench for all hex bolts.', 380, 1],
  ['Ultrasonic bath', 'Faster bench work and stronger refurbished parts.', 640, 1],
  ['Second lift bay', 'Expand the garage and earn more labor per ticket.', 1250, 2],
  ['Engine lab', 'Unlock race tuning and a higher power ceiling.', 1900, 3],
  ['Detail booth', 'Install light arches and unlock pearl finishes.', 2500, 3],
  ['Showroom', 'Open the display area and improve resale prices.', 4200, 4],
  ['Parts buyer', 'Hire Mara to negotiate a 20% parts discount.', 850, 2],
  ['Junior mechanic', 'Hire Ren to service walk-ins between contracts.', 1750, 3],
  ['Master mechanic', 'Hire Lou for quicker tool work and more job income.', 3100, 4],
  ['Electrical certificate', 'Qualify for electric powertrain contracts.', 1000, 2],
  ['Competition license', 'Qualify for supercar and racing contracts.', 2900, 4],
  ['Coachbuilding certificate', 'Qualify for rare vintage commissions.', 1550, 3],
];
