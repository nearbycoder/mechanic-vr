# How the workshop works

## One simulation, three ways to play

[game/main.blood](../game/main.blood) drives the same world for the desktop, phone and headset. A Blood XR experience boots with `WANT_VR | WANT_HANDS` and a target of 90 Hz. The browser maps device input to the public ABI, uploads changed meshes and materials, and draws the returned instance batches. An Android or desktop native process can pass the same frames to the shared library.

| Layer | Source | Responsibility |
| --- | --- | --- |
| Mechanical model | [manual](../game/manual.blood), [repairs](../game/repairs.blood) | Prerequisites, tools, torque sequence, repair state, diagnosis and performance |
| Business | [contracts](../game/contracts.blood), [economy](../game/economy.blood) | Seeded jobs, fees, inventory, ranks, collection, upgrades and sale prices |
| Coordinates | [car](../game/car.blood), [staging](../game/staging.blood), [contacts](../game/contacts.blood) | Mounts, local pivots, clearance, bench travel, picking and exploded offsets |
| Bodywork | [finishing](../game/finishing.blood), [workshop shader](../vendor/blood-xr/host/gl/workshop.js) | Panel sampling, indexed tool sweeps, partial primer, clear coat and pearls |
| Geometry | [coachwork](../game/coachwork.blood), [engine](../game/engine.blood), [transmission](../game/transmission.blood), [running](../game/running.blood), [electrical](../game/electrical.blood), [bike](../game/bike.blood) | Vehicle shapes and components |
| Workshop fixtures | [tire machines](../game/machines.blood), [electrical jig](../game/harness.blood), [socket rail](../game/socket_rack.blood) | The same contact positions drive rendering and selection on flat screens and in stereo |
| Environment | [garage](../game/garage.blood), [equipment](../game/equipment.blood), [tooling](../game/tooling.blood) | Workshop expansion, lights, equipment, work strokes, released tool physics |
| Driving | [testing](../game/testing.blood), [course](../game/course.blood), [scenery](../game/scenery.blood), [cockpit](../game/cockpit.blood) | Power band, traction, suspension, rolling course, miniature table and driver station |
| XR | [visor](../game/visor.blood), [gloves](../game/gloves.blood), [tool strokes](../game/strokes.blood), [headset](../web/headset.js) | Room transforms, finger articulation, direct and distant contact, locomotion, grip, ratchet travel and haptics |
| Hands and instructor | [workcell](../game/workcell.blood), [grasp](../game/grasp.blood), [coach](../game/coach.blood), [hands](../web/hands.js), [coach](../web/coach.js), [script](../content/lesson.mjs) | Tool cart, grabbing, walking, fit to the player, the first lesson and guidance |
| Bridge | [exports](../game/exports.blood), [simulation](../web/simulation.js) | Versioned state transfer, actions, quotes, frame and mesh access |
| User interface | [controller](../web/controller.js), [screens](../web/screens.js), [display](../web/display.js), [tablet](../web/tablet.js) | Shared work order and action records, DOM, touch and the in-world panel |

## Dependency model

The content compiler evaluates the fitting predicate for every part on every model and checks each graph for cycles. `APPLIES` marks installed components. `START[p]..START[p+1]` is the slice of the `EDGE` array that must be removed before part `p` can come out. `MASK` selects which vehicles use each edge. An engine lid is a prerequisite on a car. A bike may use the seat instead.

Fasteners use a loose-bit mask. An installed part blocks anything below it until fully removed. A removed part can be repaired on the bench, replaced from inventory, balanced or wired. Refitting is legal only after every dependent part is installed and tightened. The last torque stroke changes a refitted component to seated. The tire follows its rim until the tire machine separates it. Consumables follow the drain and refill procedure.

The planner walks to the first accessible prerequisite of a known fault. It can also choose a scan, a test, bench work, reverse assembly, tuning, the dyno or a road test. The guide and manual controls submit the same commands. The game validates the selected vehicle, order, tool, clearance, socket, torque and target before mutation. Mechanical work invalidates a prior test result. Verification and settlement are separate operations.

These rules are intentionally a playable abstraction. Fasteners represent service points, gear sets and wiring are simplified assemblies, and the road is a controlled test strip. Rigid bodies are used for tool release, with explicit constraints and swept movement for service operations. The game avoids requiring a falling screw to be retrieved from outside the player's reach.

## Data flow

1. [tools/generate.mjs](../tools/generate.mjs) compiles [content](../content) into [game/tables.blood](../game/tables.blood). Keep that file checked in. Regeneration is deterministic.
2. [tools/build.mjs](../tools/build.mjs) compiles `game` to a Wasm dynamic library, bundles the browser host and writes the offline manifest. [web/play.js](../web/play.js) creates one `Simulation` and renderer.
3. `shop_action` returns a numeric result. The bridge reads durable and derived fields using `shop_read`. `shop_quote` previews a ticket. `shop_meter` returns a small frame buffer of instrumentation, interaction targets and hand poses. `shop_probe` is a ray query. `shop_pose` and `shop_stroke` describe presentation and motion. `shop_fixture` selects a lead or a counterweight. `shop_patch` tracks a temporary cable while the player drags. Only a successful service command changes the circuit.
4. The desktop camera produces the same head and ray inputs as a flat Blood XR frame. In headset mode Blood applies the player rig to tracked poses. `world.finish` writes batched instance, draw and event arrays. Both render paths consume the same geometry.
5. The game uses metres, local +Z toward the vehicle nose and +Y up. An entity's authored pivot, service normal and transformed center determine the tool pose, UI marker and hit region. A focus effect uses an instance parameter so shared materials stay batched.

## Storage and distribution

[web/storage.js](../web/storage.js) stores a versioned array of integer fields per slot. The schema in [content/schema.mjs](../content/schema.mjs) defines the order. Derived telemetry, device poses and current day are reconstructed. Imports validate the outer JSON, field bounds and the fitted model before replacing the active data. Treat field order, catalog indices and action IDs as stable. Add a migration and a fixture when changing save dimensions.

Version 2 appends a wear table in vehicle-major order after the fleet records. The storage key remains stable. The [version 1 fixture](../tests/fixtures/v1-career.json) is a first-release save with an open ticket and a purchased vehicle. The importer copies its shop, inventory and vehicle settings, then applies the former vehicle-wide condition to every fitted part. Subsequent service visits preserve each individual part's condition.

Version 3 keeps the model, part and fleet dimensions. The importer expands the 76-word v2 header and preserves the existing assembly and vehicle records. The [version 2 fixture](../tests/fixtures/v2-career.json) has an earned manufacturer stamp and the next commission in progress. Four eight-bit masks record sanding, spraying, welding and polishing. An eighth valid sample completes the step and clears its mask. Leaving the view or reloading the save preserves incomplete work.

Version 4 appends five ledger fields to the 85-word v3 header and a ninth word to each component. A test of a healthy part rules out the first-test bonus. The closed order records the bonus and road tip actually paid. The order keeps the highest kit level available and any required Sport kit fee due at delivery. The component records the purchase price of a spare reserved for that order until it is used. Importing versions 1–3 sets the reservation to zero because those versions charged the job at purchase. The [version 3 fixture](../tests/fixtures/v3-v12.json) has a loose coolant pump and a paid camshaft on the third Cassini commission. The shop export also carries the per-order stars and incoming wear used for the comparison run. Neither changes settlement.

In view 13, meter words 16 through 39 contain eight XYZ contact centers. The probe returns targets 80 through 87. A successful `BRUSH` updates the coverage mask. The panel shader reads a body-space projection and mask from previously unused environment words 28 through 31. Bit 8 means the underlying surface has already been primed. Motorcycle coverage follows a shorter span centered on the tank. The drawing uses one shared material across body pressings.

## Working a fastener

[Fasteners](../game/fasteners.blood) reuse six sets of heads and spring clips and one active threaded shank. The pick targets stay fixed. Tool travel controls thread exposure, socket height and the rate of load buildup. The service step still validates the socket, torque and order before it changes the bit mask. Load values model the feel of the fictional fastener. They do not measure real hand force.

[Tool handling](../game/handling.blood) defines the contact origin, handle offset and Blood XR compound rigid body for each grip. A loose tool interacts with the workbench and floor. A held socket can contact the mount directly. A trigger press at contact latches the plane through the bolt head, so moving the grip in an arc drives the ratchet. For distance selection, the signed rotation around the initial aim direction controls travel. Both routes and pointer dragging use [the same one-way stroke](../game/strokes.blood).

Outside instrument views, words 130–137 hold bolt index, refit flag, rise in metres, shaft and handle angles, load in Nm, stroke progress and tool validation. Words 138–149 are XYZ triples for seat, engaged tip, drawn working end and handle. Words 150–153 give the drop timeout, gripping hand, latch state and extension length. [The headset display](../web/turn.js) and flat controls share the measurement.

## Electrical diagnosis and test values

[Service readings](../game/readings.blood) calculate each component's measurement and its reference interval. Integer status fields use thousandths. The public UI receives a zero measurement until a test, inspection or repair identifies that part. These fields are derived from the vehicle and have no effect on save length.

`METER` selects view 16. [The circuit](../game/circuit.blood) has eight test points. DC mode uses the series resistances of the battery, fuse, harness and fixture. Selecting load adds a test resistor. A break stops current through the entire circuit. At G/H, a closed fixture reports supply voltage for passive loads, a scaled test signal for an inverter, or the calibrated output from the selected voltage source. In the two resistance modes the contactors open, isolating each pair. Only the correct pair and range with a stable reading may `RECORD` a test. A repeated reading of a known component does not increment the test count.

`LOAD_BANK` chooses a component. `RANGE` sets DC, load, ohms or continuity. `PROBE` clips one lead to a terminal. `UNCLIP` releases either or both. The host sends `shop_trace` while moving either lead. Both can be in flight. Releasing off the board or losing tracking restores that lead’s previous connection. Direct contacts and rays share [the panel geometry](../game/multimeter.blood). Probe IDs 229–236 select the terminals, 237–238 select the leads and 239–242 turn the dial.

Meter words 130–134 identify range, black and red terminals, target and accessory. Words 135–144 describe the signed measured value, connection, paired component, settled fraction, overload, loaded supply, recorded component, validation result, failure and expected range. Words 145–155 describe the reference interval, current, next lead, continuity, target terminals, moving probes and component availability. Results are formatted by [the meter face](../web/circuit.js).

## Closed-loop fluid service

[Fluid rules](../game/fluids.blood) calculate a capacity for each fitted reservoir and move fluid in time steps of at most 1/120 second. Outflow varies with valve opening and the square root of the remaining head. A moving jug must clear its lip angle before it pours. Fluid grade changes the rate. A mixed charge requires a flush. Leaving the fill band resets the pump count. [Dispenser geometry](../game/dispenser.blood) and [the instrument](../web/transfer.js) use this same state.

`TRANSFER` starts a drain or a refill in view 15. `VALVE` modes 0 and 1 set drain and jug travel from 0 to 100. Modes 2 and 3 meter a withdrawal or addition of up to five percentage points. `CARTRIDGE` selects a grade, `BLEED` strokes the pump and `CLOSE_LINE` commits the operation. Only a successful close mutates the assembly. A drained circuit uses its existing bench state, so compatible saves need no extra fields. A host must send zero travel when a held control loses contact.

The 160-word meter multiplexes the instrument-specific tail. View 15 returns grade, direction, capacity in ml, level fraction, valve and jug position in words 130–135. Words 136–140 hold cartridge, contamination, completed and required pump strokes and return time. Words 141–152 hold drain rate, pour rate, collected fraction, validation result, requested travel, limits, initial level, stopped, in-band and dose flags. Probe results 222–223 carry travel percentage in the low byte. Result 224 is the bleeder and 225–228 select cartridges.

## Powertrain inspection

The `RIG` action puts an active vehicle into view 14. [The analyzer](../game/analyzer.blood) tracks a two-revolution cycle and drive speed independently of the vehicle’s service state. `CHANNEL` selects a cylinder, gear, or EV test circuit. `SECTION` isolates a single unit. `SPIN` sets the animation speed. `HANDWHEEL` accepts an absolute cycle angle, a physical single-turn angle tracked through wraparound, or a request to index the selected cylinder to compression TDC. `SAMPLE` starts a measurement. Leaving, timing out or reloading cancels an incomplete measurement. A successful test records the measured part as known and counts it once, even if another channel later exposes the same fault.

The [cutaway](../game/cutaway.blood) uses a finite [slider and connecting rod](../game/reciprocating.blood) with an offset crank pin. Each cam turns at half speed. Teeth on the [gear pairs](../game/rotor.blood) have a common pitch and complementary tooth counts. A constant sum holds the center distance fixed. Mesh handles are reused across gearboxes. The display is an explanatory model with simplified angles, valve lift and hydraulic losses. It is independent of the high-speed driving integrator.

The extended meter returns the following words for view 14. The original 130-word prefix still works with a host that does not display the stand.

| Words | Measurements |
| --- | --- |
| 130–133 | Fixture kind, number of channels, active channel and speed setting |
| 134–141 | Crank angle, channel phase, firing angle, signed distance to TDC, piston fraction, inlet and exhaust lift, indexing flag |
| 142–147 | Test progress, completed mask, readiness result, reported part or 255, instrument reading and fault flag |
| 148–155 | RPM, output angle, selector position, ratio, tooth counts, fitted part and accumulated degrees |
| 156–159 | Last measured part, isolation flag, incomplete assembly and bank |

The physical strip uses probe channels 200–211. On the wheel, result 221 carries half the single-turn angle in the low byte. The rig appears only while in use. Native tests measure entity counts after dismantling the fixture for each car.

## Power runs

`game/curves.blood` models a full-load test. A cubic power profile has a zero derivative at peak output. A clutch ramp and turbo spool modify the low end. Electric motors use a constant-torque region with a rounded transition into field weakening. These are fictional performance curves. Torque in newton metres is proportional to horsepower divided by shaft RPM. The stationary EV limit is evaluated separately.

`shop_curve` fills a caller-supplied buffer with interleaved power and torque pairs from zero to redline. The browser requests 65 pairs at the start of each run and shares the resulting graph between the HUD and world. In view 6, meter words 19–25 report idle speed, peak torque, its RPM, peak power RPM, highest speed fraction reached, rated power and the start of the peak power region. Probe results 96–196 map to 0–100 percent on the physical throttle slider. The roller assembly is created on first use and reused across wheelbases.

## Road tests

The same fixed-length strip drives chase, cockpit and miniature views. Integration splits long frames into steps of at most 16 ms. The motor supplies wheel power, limited by speed, vehicle mass and grip. Tread and surface determine traction. The front brake split affects yaw response, while wheelbase and damper condition govern lateral response. The wing adds speed-dependent grip and drag. A gate is sampled once when the front of the simulation reaches its mark. The finish time subtracts the last step's overshoot. The v3 header stores a best time in milliseconds and vehicle index per surface, plus a clean finish count.

In view 7, meter words 19–23 are grip, brake factor, damping, steering response and load. Words 24–31 give 0–100 time, barrier contacts, scrub, record flag, start flag, gate mask, brake and route. Words 32–34 are the stationary eye datum. Setting bit 11 selects the cockpit. Bit 7 takes precedence in a headset for tabletop play. Both use the same measured road position.

## Vehicle details and lighting

The front fascia is a curved sheet sampled against the shoulder and deck profile. The nose, tail, wheel center and fork assemblies follow their own mount frames. The exhaust outlets leave with the muffler. Stock wheels, touring centers, six-spoke and crossed-wire centers share the same service targets. The off-road chassis use all six fasteners. Meter words 24–41 include the complete set of six XYZ positions. Headset state occupies words 64–127. Optional words 128–129 report lamp state and visible model. Older hosts can continue requesting a 128-word meter.

The workshop shader has no shadow maps. [depth.blood](../game/depth.blood) describes the engine bay and the cabin of the current vehicle as two boxes, and the shader darkens surfaces by how deep they sit inside one. It also darkens a body near the floor, and draws the back face of a body panel as trim. This adds no draw calls.

The lamp state follows the 12 V battery, terminal bolts, fuse, harness and brake switch. A broken circuit reads 0, a weak battery 1, running lights 2 and braking 3. [Lamps](../game/lighting.blood) switch shared materials on transitions. The renderer reuses texture slots 34–37 for the current vehicle's registration, script, emblem and tire lettering. The two additional meshes for the Basin landscape stay empty until that route loads.

## Distribution

The static host needs to serve `.wasm` as `application/wasm`, `.mjs` as JavaScript, and video with range support. All runtime assets are local to the deployment. [tools/offline.mjs](../tools/offline.mjs) hashes game files at build time. The worker installs a complete versioned cache before activation. A waiting update takes over after old tabs close. Art galleries and the movie stay out of the game cache.

The showroom creates a separate Wasm instance only when the viewer approaches the viewport. It uses no save adapter. It draws on demand and stops when out of view. The film uses the same simulation with a deterministic camera path in [tools/sequence.mjs](../tools/sequence.mjs).
