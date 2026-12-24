// Four orders per model. Titles and customer notes stay on the tablet.
// The build compiles the part keys and the final paint spec into Blood tables.
import { vehicles } from './vehicles.mjs';

export const chapters = ['Intake', 'Running gear', 'Powertrain', 'Concours'];
const books = {
  'Raven 440': [
    7,
    [
      'Closing time',
      'When the drive-in lets out the starter drags. The charge lamp stays on all the way home.',
      'battery belt alternator',
    ],
    [
      'Northbound',
      'Pulls left at the first hard stop. I can feel a pulse through the pedal and a shake at speed.',
      'brakeFR rotorFR tireFL brakeFluid',
    ],
    [
      'Saturday strip',
      'Number eight is down on compression. Second gear jumps out under load.',
      'piston8 gasketR gear2 sync clutch',
    ],
    [
      'Blackbird',
      'We have one of the last big blocks. Rebuild the bottom end, save the steel and match our cherry lacquer.',
      'crank rod3 camL wiring carb rail finish detail',
    ],
  ],
  Orchard: [
    8,
    [
      'Apple run',
      'There is a tick under the hood and a sweet smell after I haul a full load up the hill.',
      'exhaust pump coolant',
    ],
    [
      'Heavy harvest',
      'The back end sags with an empty bed. A rear tire goes bald on one side.',
      'leaf shockRR tireRR hubRL',
    ],
    [
      'Farm lane',
      'It knocks under load, slips in first and clunks when I lift off the gas.',
      'rod5 piston5 gear1 shaft diff',
    ],
    [
      'County fair',
      'Three generations worked this pickup. Keep the old straight six and give the cab a sage finish for the parade.',
      'crank valvesL gear3 wiring muffler rail finish detail',
    ],
  ],
  Mica: [
    5,
    ['City route', 'It misses at idle, smells rich and keeps blowing the same fuse.', 'plug1 air fuse'],
    [
      'Cobblestones',
      'A pothole caught the right front. Now the wheel shudders and knocks over the smallest bumps.',
      'tireFR shockFR armFR springFR',
    ],
    [
      'School run',
      'Third is noisy and the idle never settled after it ran hot in traffic.',
      'gasketL headL gear3 selector radiator',
    ],
    [
      'One-owner special',
      'It was the first one our dealer sold. We want to display it in petrol blue and run it at the hill climb.',
      'piston2 camL gear5 wiring injectors rail finish detail',
    ],
  ],
  'Veloce S': [
    10,
    ['Whistle stop', 'It whistles on boost and leaves oil on the paddock floor.', 'turbo oil sump'],
    [
      'Hairpin',
      'Brake judder and a low hum from the inside front ruined the last downhill stint.',
      'tireFL caliperFL rotorFL hubFL',
    ],
    [
      'Boxer blues',
      'There is a knock deep in the flat four and sixth refuses to hold.',
      'piston4 rod4 gear6 clutch transOil',
    ],
    [
      'Frost line',
      'Rebuild our winter test mule in ice blue. Chase the last few horsepower out of the flat four.',
      'crank turbo gasketR gear4 wiring rail finish detail',
    ],
  ],
  Pioneer: [
    9,
    [
      'Boat ramp',
      'The truck stopped charging after a muddy crossing. Now it growls when I engage four-wheel drive.',
      'alternator belt transfer',
    ],
    [
      'Rock shelf',
      'The front right took a hard hit. The left rear chirps when the axle unloads.',
      'springFR armFR tireFR shockRL brakeRL',
    ],
    [
      'Low range',
      'The engine rattles when it gets hot. In low gear I get a crunch from the rear.',
      'chainTime camR gear1 diff shaft',
    ],
    [
      'Trail marshal',
      'Our rescue team needs a bright tangerine truck with a stronger driveline and fresh steel under the cab.',
      'piston6 headL transfer clutch wiring rail finish detail',
    ],
  ],
  'Arrow 900': [
    0,
    [
      'Night courier',
      'The drive skips and the lights cut out when I hit a bump. Have a look under the seat.',
      'chain fuse battery',
    ],
    [
      'Apex school',
      'The front chatters at corner entry. The rear slides far too easily in the wet.',
      'tireRL rotorFL brakeFL springFL',
    ],
    [
      'Redline twin',
      'The rear cylinder smokes and the clutch slips before I can select sixth.',
      'piston2 valvesR gear6 clutch chainTime',
    ],
    [
      'Pit lane',
      'Give the team bike a fresh oxide red tank. We need a strong twin for its last demonstration lap.',
      'crank camR gear2 chain wiring rail finish detail',
    ],
  ],
  Flux: [
    6,
    [
      'Curbside charge',
      'The plug takes a few tries to latch. Sometimes the instrument panel goes dark too.',
      'port fuse battery',
    ],
    [
      'Quiet cabin',
      'At low speed all I hear is a rumble and a faint scrape on the right. Then the steering starts to shake.',
      'hubFR rotorRR tireFR caliperRR',
    ],
    [
      'Commuter pack',
      'Our range collapsed in one month. It derates on the bypass and whines when it coasts.',
      'pack cells reducer coolant inverter',
    ],
    [
      'Electric violet',
      'The design studio wants its lilac concept back. Recommission the motor and pack for the launch run.',
      'motor cells inverter wiring diff rail finish detail',
    ],
  ],
  'Serra 12': [
    4,
    [
      'Twelve voices',
      'Two cylinders cut out above idle. There is a hiss behind the seats.',
      'plug11 plug12 plenum',
    ],
    [
      'Late braking',
      'The back steps out under braking. Check both rear corners before the next run.',
      'rotorRL brakeRR tireRL shockRR brakeFluid',
    ],
    [
      'Seventh heaven',
      'The right bank went quiet on the long straight and seventh started to grind.',
      'camR piston12 gasketR gear7 sync clutch',
    ],
    [
      'Sunburst',
      'Return the works V12 to its saffron show color. The museum wants a running car, complete with a dyno slip.',
      'crank rod9 valvesR gear5 injectors wiring rail finish detail',
    ],
  ],
  Dustbowl: [
    1,
    [
      'First breath',
      'We moved it out of a shed yesterday. It leaks green water and the starter barely turns.',
      'radiator coolant battery',
    ],
    [
      'Field tracks',
      'It stood on the same two tires for years. Now the rear wheel binds and the pedal sinks.',
      'tireFL tireRL caliperRL brakeFluid',
    ],
    [
      'Old three-speed',
      'It coughs through the carb and grinds when I shift out of first. The top end ticks away.',
      'carb valvesL gear2 clutch rockerL',
    ],
    [
      'Blue ribbon',
      'This was our county doctor’s car. Match the deep sea enamel still visible inside the glove box.',
      'crank piston1 gear3 wiring pipe rail finish detail',
    ],
  ],
  Horizon: [
    2,
    [
      'Sunrise start',
      'Runs fine once warm. From cold it sneezes, stalls and leaves a strong fuel smell.',
      'carb ignition air',
    ],
    [
      'Turnpike',
      'It floats over the expansion joints, then shakes like mad when I slow for the toll booth.',
      'shockFL shockFR tireRR rotorRR',
    ],
    [
      'Long gears',
      'A sharp tap from the left bank gets louder with revs. Third gear is nearly gone.',
      'rockerL camL gear3 sync piston7',
    ],
    [
      'Salt white',
      'Our old record car lost a rod on the flats. Bring it back in alpine white for the anniversary.',
      'rod8 crank headR gear4 wiring rail finish detail',
    ],
  ],
  'Mesa HD': [
    3,
    [
      'Tow duty',
      'A loud clunk taking up drive, exhaust hanging low, a puddle of oil wherever I park.',
      'shaft muffler oil',
    ],
    [
      'Axle weight',
      'A full trailer pushed the rear into the stops. The brakes started dragging on the way down.',
      'leaf tireRL brakeRR shockRR rotorRR',
    ],
    [
      'Loaded climb',
      'There is a knock from the bottom of the V8. It jumps out of low gear with a load.',
      'rod6 piston6 gear1 diff clutch',
    ],
    [
      'Iron works',
      'The mill wants its old hauler back at the gate. Graphite paint, a straight frame and enough power to tow again.',
      'crank gasketR gear2 wiring radiator rail finish detail',
    ],
  ],
  'Kite R': [
    11,
    [
      'Boost creep',
      'The straight six surges as boost comes in. Fuel economy is down and there is smoke on overrun.',
      'turbo injectors filter',
    ],
    [
      'Drift practice',
      'Two rear tires gone in a weekend. I clipped a curb and the left rear is steering on its own.',
      'tireRL tireRR armRL hubRL',
    ],
    [
      'Five alive',
      'Compression is low at the back of the engine. The box crunches going into fourth.',
      'piston6 gasketL gear4 sync chainTime',
    ],
    [
      'Midnight express',
      'Bring back our midnight street car with a fresh turbo and a bottom end that will take the extra power.',
      'crank rod3 turbo clutch wiring rail finish detail',
    ],
  ],
  Piccolo: [
    0,
    [
      'Bakery stop',
      'By the third delivery the engine will not turn over. It smells of fuel and idles high.',
      'starter carb plug3',
    ],
    [
      'Piazza',
      'A sharp curb bent something on the front left. It squeals and bounces down the lane.',
      'tireFL shockFL armFL brakeFL',
    ],
    [
      'Tiny four',
      'White smoke and a rattling head. The little gearbox has lost second.',
      'headL gasketL gear2 selector pump',
    ],
    [
      'Rosso',
      'Our first city racer deserves its oxide red bodywork back. Get every horse you can out of the little four.',
      'piston4 camL gear4 carb wiring rail finish detail',
    ],
  ],
  'Nomad X': [
    8,
    [
      'Dust storm',
      'After the sand stage boost disappeared, the temperature rose and the intake sounded blocked.',
      'air turbo radiator',
    ],
    [
      'Ravine',
      'I dropped the right rear into a rut. It crab-walks on gravel and one brake will not release.',
      'armRR tireRR shockRR caliperRR springRR',
    ],
    [
      'Summit push',
      'It clatters under boost and the transfer case shudders when the climb gets steep.',
      'piston3 valvesL gear2 transfer diff',
    ],
    [
      'Ranger green',
      'The survey crew wants a sage expedition build with a reinforced frame and enough power for a high pass.',
      'crank headL turbo gear6 wiring rail finish detail',
    ],
  ],
  'Salt 650': [
    2,
    [
      'Coastal mist',
      'It bogs off idle. The final drive is rusted tight and the oil is full of grit.',
      'carb chain oil',
    ],
    [
      'Boardwalk',
      'It wanders on the grooved pavement. The rear wheel howls whenever I use the brake.',
      'tireFL hubRL brakeRL springRL',
    ],
    [
      'Desert twin',
      'The front pot has lost compression. It rattles on the way into top gear.',
      'piston1 valvesL gear4 clutch chainTime',
    ],
    [
      'Sea foam',
      'An alpine white tank and a fully rebuilt twin will make this old beach racer the star of our reunion.',
      'crank gasketR gear1 chain wiring rail finish detail',
    ],
  ],
  'Vector GT': [
    9,
    [
      'Fast charge',
      'It refuses a charge when warm. The cooling loop is dry and the drive warning flashes.',
      'port coolant inverter',
    ],
    [
      'Heavy feet',
      'The front brakes fade at the end of a run. There is a vibration through the floor under regen.',
      'rotorFL rotorFR tireRL brakeFluid hubRL',
    ],
    [
      'Full current',
      'Power cuts out at high load. There is a whine from the drive unit and range is down by half.',
      'cells pack motor reducer transOil',
    ],
    [
      'High voltage',
      'Restore the tangerine development car and prove its output under load. Every connection needs to be sound.',
      'inverter cells motor radiator wiring rail finish detail',
    ],
  ],
  'Corsa 88': [
    7,
    [
      'Heat soak',
      'The gauge climbs as soon as the second turbo spools. It squeals on startup.',
      'belt turbo pump',
    ],
    [
      'Chicane',
      'It clouted the curb as the brakes went away. The right front is pointing out and the left rear is flat.',
      'armFR tireRL brakeFL rotorFR hubFR',
    ],
    [
      'Behind the seats',
      'There is oil down the left bank. Fourth is noisy and the clutch bites late.',
      'headL gasketL camL gear4 clutch',
    ],
    [
      'After hours',
      'Recreate our black cherry motor show car for a night run. Start at the crank and work your way out.',
      'crank piston8 turbo gear5 wiring rail finish detail',
    ],
  ],
  'Mercury Bay': [
    10,
    [
      'Flood damage',
      'The lake came up through the floor. The harness is green and the engine refuses to fire.',
      'wiring ignition battery',
    ],
    [
      'Dry dock',
      'Both front tires have split along the sidewall. It rides low at the back and will not hold pressure.',
      'tireFL tireFR springRL brakeFluid',
    ],
    [
      'Harbor road',
      'Water got into the engine and box. It thumps once per turn and locks up in reverse.',
      'crank rod4 gear1 sync transOil',
    ],
    [
      'Silver tide',
      'Save the original steel and match the old ice blue paint. We want to hear all eight cylinders on the pier again.',
      'piston7 valvesR diff gear3 carb wiring rail finish detail',
    ],
  ],
};

export const commissions = vehicles.map((v) => {
  // New community models are playable before custom commissions are written.
  const [paint, ...rows] = books[v.name] ?? [
    (v.paint + 1) % 12,
    ['First service', v.story, v.weak.join(' ')],
    [
      'Road holding',
      'Inspect the tires and brakes before the next run.',
      'tireFL rotorRL brakeFL brakeFluid',
    ],
    [
      'Rebuild',
      'Trace the loss of power all the way through the driveline.',
      v.electric ? 'motor cells reducer inverter' : 'piston1 camL clutch gear2',
    ],
    [
      'Exhibition',
      'Prepare a running show car in our house color.',
      (v.electric ? 'inverter pack' : 'crank gear1') + ' wiring rail finish detail',
    ],
  ];
  return { paint, orders: rows.map(([name, note, keys]) => ({ name, note, parts: keys.split(' ') })) };
});
