# Adding content

Run `npm run generate` after changing [content](../content). It writes the derived Blood tables. Run `npm run build` before testing. Start new work in [sandbox](https://nearbycoder.github.io/mechanic-vr/play.html?mode=1&vehicle=0) where parts are free and the fault injector can target a component.

The source catalogs are plain ECMAScript modules with stable numeric IDs. Keep old entries in order and keep the generated table in the patch. Save versions include fixed-size arrays. If a change adds entries to a persisted array, include an importer for the previous dimensions and a round-trip test. Keep a backup before trying a different catalog.

## Add a vehicle

Append a row to `cars` in [vehicles.mjs](../content/vehicles.mjs). For example, this front-engine V8 uses the existing muscle body press.

```js
[
  'Keel', 'Northport', 1974, 'muscle', 'V', 8, 262, 1490,
  4630, 1875, 1284, 2740, 343, 7, 2, 9500,
  ['belt', 'pump', 'ignition'],
  'A short-deck cruiser with a small-block eight and a tired cooling circuit.'
]
```

The fields are make, model, year, body key, layout, cylinder count, horsepower, mass in kg, body length, width, height, wheelbase and tire radius in mm, paint index, shop rank, value in dollars, three fitted weak parts and the service description. Use an existing layout and shape first. Check induction, gears, driven wheels and the rank or certificate gate in the profile mapping.

`profile` in [car.blood](../game/car.blood) computes the wheelbase, engine station, glass, hood hinge and silhouette. Body panels are generated in [coachwork.blood](../game/coachwork.blood). Powertrain geometry is authored once and transformed around the engine center. The example reuses an existing layout. For a new one, update the physical packaging, part fitting and dependencies together. Check the hood arc, wheel arches, underbody clearance, clips, reflections and the view through the driver's side.

For a distinct model, customize [the nose](../game/nose.blood), [rear lights and trim](../game/tail.blood) and [stock wheel](../game/wheels.blood). Use the accessory circuit's `HEAD` and `TAIL` materials so faults, loose terminals and braking affect the new lamps. [Badge artwork](../web/badges.js) uses the catalog name, year and engine details. A new make gets a neutral crest until you add an entry to the `makers` table.

The current masks allow 32 vehicle definitions. The generator checks that each weak component is fitted to the specified car and walks that vehicle's graph to reject cycles.

## Add or change a component

An `add` record in [parts.mjs](../content/parts.mjs) has a key, label, system, price, covering parts and service parameters. Here is an example of a hypothetical removable part for non-electric cars.

```js
add('regulator', 'Voltage regulator', 'Electrical', 68, ['battery'], {
  on: v => !v.electric && !v.bike,
  bolts: 2, socket: 10, nm: 9, test: 'meter',
  clue: 'The lamps pulse whenever I blip the throttle.',
  code: 'E347'
});
```

- Define the geometry on an entity returned by `mount(mut car, P_REGULATOR, center, radius, serviceDepth, normal)`. The center and radius are in metres. The normal points away from the work surface and must be normalized. Shapes under that entity move as one assembly. New geometry belongs in the appropriate body, engine, electrical, transmission or running-gear constructor.
- The first generated constants are `P_*` IDs. Some systems use contiguous ranges, including the four nine-part corners and the three bodywork operations. Update the range guards and sentinels in the Blood code when inserting a new mechanical part. Resolve the matching IDs by key in web code and migrate affected saves.
- `requires` lists the parts that have to come off first. The inverse rule protects reassembly. Use `prerequisites` to express a layout-specific exception. A missing mount fails `blood test game`.
- Supply a `test` instrument, a repair tool and a plausible driver complaint. If the part cannot fail independently, set `fault: false`. Use at most six fasteners per service face. Add a tightening pattern if an unusual sequence is needed.
- Run the teardown and one-fault tests. Check the part's appearance on the car and bench, both on a small screen and in a stereo session.

## Add a tool or machine

1. Add a key, short name and instruction to [tools.mjs](../content/tools.mjs). The order determines `T_*` IDs. Add a small icon mapping in [jobs.js](../web/jobs.js).
2. Author the tool in [tooling.blood](../game/tooling.blood). The contact point is the origin, +Y is the surface normal and +X follows the handle. Permanent fixtures and hydraulic arms live in [equipment.blood](../game/equipment.blood).
3. Set the removal, test or bench repair tool on compatible parts. Use `tool_for` and `procedure` in [manual.blood](../game/manual.blood) for a new operation. Validate it in [repairs.blood](../game/repairs.blood).
4. For a new command or result append a stable ID to [schema.mjs](../content/schema.mjs). Add the control in [screens.js](../web/screens.js) and route it in [controller.js](../web/controller.js) so the headset and flat UI stay in sync. Include both a physical stroke and a seated alternative.
5. Choose a sound cue with distribution rights. Add it to [sound.js](../web/sound.js) and update the provenance record. Capture the gallery with `npm run capture -- --stills`.

## Change faults and contract types

For a written manufacturer series, add an entry keyed by the model name in [commissions.mjs](../content/commissions.mjs). Use a paint index and four records in order for intake, running gear, powertrain and concours. Each record contains a short title, the customer’s description and a space-separated list of up to twelve distinct repairable keys. A model without its own record gets a default series. Check the customer’s description against the car’s actual layout.

The generator checks every part for fit and repair eligibility. It compiles the parts into chapter offsets and leaves titles in the presentation layer. The [campaign test](../tests/commissions.test.mjs) advances a fresh shop through the entire catalog, checks each set of defects, services every order and verifies that medal bonuses cannot be collected twice.

`ticket` in [contracts.blood](../game/contracts.blood) uses a deterministic Blood XR random stream. `eligible_fault` filters by complexity and fitting. `include_fault` deduplicates the ticket and updates its estimate. Start with existing service steps. For example, a brake contract can include a caliper and its pads on one corner with a required road check. Validate that the model has that corner, and that every necessary tool is available at the offered rank.

Keep the dispatcher quote and the accepted job on the same seed. Use a separate day seed for daily challenges. A distinct mode may require updates to the mode list, web entry links, work-order instructions, completion checks, payment and test coverage. Preserve the reserved collection mode.

## Build a garage environment

[garage.blood](../game/garage.blood) creates the room and its visibility groups. Add a prop to the correct parent. For example, use `box(mut w,bay.second,ACCENT,WHITE,v(0.0,0.84,-4.5),v(1.1,0.05,0.55))` for a worktop in the expansion. Place the prop in that group's local coordinates. `ACCENT` follows the user's cabinet finish.

Use [staging.blood](../game/staging.blood) to tie a room change to upgrades or sandbox options. Keep the bench pivot, collision surfaces, teleport floor, camera limits and walkways consistent. Reuse existing mesh and material IDs for repeated hardware. Add new material styles to the documented [Blood XR extension](../vendor/blood-xr/README.md). Check standing, seated, wide and portrait views. Update the preview cameras and any changed stills after a visual change.
