<img src="assets/icon.svg" width="56" alt="">

# Mechanic VR

**[Play in your browser](https://nearbycoder.github.io/mechanic-vr/play.html)** · [Explore the garage](https://nearbycoder.github.io/mechanic-vr/) · [Watch 47 seconds of gameplay](https://nearbycoder.github.io/mechanic-vr/media/workshop.mp4) · [Contribute](CONTRIBUTING.md)

A driver brings in a 1971 Morrow Raven 440. Turn the key, and the starter only clicks. Listen, test the suspects and name the fault. Swing the ratchet until the bolt cracks loose, seat the new part, and turn the key again. Then race the ghost of the same car as it came in.

![A gloved hand bringing a ratchet to the Raven's battery, seen from inside the headset](public/media/cover.webp)

Mechanic VR is a single-player, open-source automotive workshop. The simulation, assemblies, shop, road physics, tool poses, parts picking and headset rig run in [Blood](https://github.com/anomalyco/blood) on [Blood XR](https://github.com/nearbycoder/blood-xr). The browser loads the game as WebAssembly. WebGL 2 draws the same scene on flat screens and in stereo. No account, external game service or installation is required.

## Choose a bay

| Where to start | What to try |
| --- | --- |
| [Career](https://nearbycoder.github.io/mechanic-vr/play.html?mode=0) | Start with $850. Fulfill work orders to buy equipment, hire help, expand and earn certifications. |
| [Sandbox](https://nearbycoder.github.io/mechanic-vr/play.html?mode=1&vehicle=7) | Open a mid-engine V12, try an exploded view, or introduce a fault. Parts and equipment are free. |
| [Restoration](https://nearbycoder.github.io/mechanic-vr/play.html?mode=2) | Track down mechanical failures, weld metal, prepare the paint and polish trim. |
| [Diagnostic challenge](https://nearbycoder.github.io/mechanic-vr/play.html?mode=3) | Diagnose from the complaint and individual tests. Every distinct test costs a little of your bonus. |
| [Speed mechanic](https://nearbycoder.github.io/mechanic-vr/play.html?mode=4) | Complete a repair and hold the dyno in its target band on the clock. |
| [Custom builds](https://nearbycoder.github.io/mechanic-vr/play.html?mode=5) | Pick the finish, wheels, trim, aero, performance kit and map for a power target. |
| [Daily jobs](https://nearbycoder.github.io/mechanic-vr/play.html?mode=6) | Tackle a deterministic contract shared by players on the same UTC day. |
| [Junkyard explorer](https://nearbycoder.github.io/mechanic-vr/play.html?mode=7) | Search the salvage lot, recover spares, acquire a project and keep or sell your restoration. |

There are 18 fictional vehicles in nine body classes, from a vintage pickup and a street twin to an electric grand tourer. The parts catalog has 141 entries shared across these vehicles. Each vehicle uses the subset that fits its mechanical layout. There are 20 tools and pieces of equipment plus bare hands. The workbench supports physical interaction and a guided alternative for every operation.

Open **Tools → Powertrain stand** to turn the crank through a full four-stroke cycle, isolate a cylinder, measure leakage, check gear backlash or inspect an electric rotor. Completed measurements identify real parts on the order. Run the dynamometer to compare horsepower and torque across the rev range.

In a headset, repairs are done with your hands: bolts, parts, paint, welding, fluids and circuit probes. The instructor marks each step, and the green button on the cart confirms it.

In **Parts → Fluids**, pull the drain lever, match the cartridge, tilt the jug to fill the sight glass and pump out trapped air. The [fluid service guide](docs/player-manual.md#change-a-fluid) covers the controls and how to recover from a wrong grade or an overfill.

Open **Tools → Circuit tester** to [trace an electrical fault](docs/player-manual.md#trace-an-electrical-fault). Connect both probes, compare live voltage under load, isolate a branch, check continuity and log a diagnosis.

In **Jobs → Manufacturer jobs**, 72 individually written orders tell the stories of the vehicles. Take a courier’s bike through a top-end rebuild, trace a sagging electric pack or rebuild a farm truck for the county fair. Four deliveries earn a model medal. Each series ends with a specified paint color, power target and road test.

You can also buy an imperfect vehicle at auction or uncover a project key in the salvage yard. The collection remembers wear on every fitted component, the money you put into each project and the distance it has covered.

Take the wheel at Cinder port or on the wet gravel at Basin crossing. Hit four gates for a road certificate or all six without scraping a barrier to set a personal best. Choose a cockpit, chase camera or seated tabletop track in XR.

The [player manual](docs/player-manual.md) covers the controls, your first invoice, diagnosis, the workbench and saving. All names, measurements, electrical procedures and service specifications are fictional and simplified for play. Use a vehicle’s official service information for real repairs.

## Browser and headset support

- Use a current WebGL 2 browser with WebAssembly. On a desktop, drag to orbit and scroll to zoom. On a phone, drag, pinch and tap. Guided work starts enabled.
- On a Meta Quest 3, Quest 3S or Android XR headset, open the [game](https://nearbycoder.github.io/mechanic-vr/play.html) in a compatible WebXR browser. Choose **Enter VR**. A guided first repair teaches you to pick up tools, turn bolts, change a part and walk the bay with controllers or bare hands. It measures your arm and sets your height. No menus are needed for guided repairs.
- The game saves locally after actions. Career and sandbox use separate slots. Export a JSON backup under **Settings** before changing browser or device. Once the service worker finishes caching the game, the same play URL can reopen locally without a connection on supporting browsers.
- Browser play, synthetic WebXR sessions and native ABI replays are automated. Physical headset comfort, thermal behavior and sustained 90 Hz still need device measurements. The Android build is a portable game library and a replay executable. [Native investigation and device test plan](docs/xr.md).

## Build from source

Use Node.js 22 or later, npm, Git, the pinned Blood 0.0.19 compiler, Clang and LLD with `wasm-ld`. Use LLVM 19 or later on Linux. The installer supports Linux x86-64 and ARM64, and macOS Apple Silicon.

```sh
git clone https://github.com/nearbycoder/mechanic-vr.git
cd mechanic-vr
npm ci
.github/install-blood.sh
export PATH="$HOME/.blood/bin:$PATH"
blood pkg fetch
npm run build
npm start
```

Open [the local site](http://127.0.0.1:4173/) or [the local workshop](http://127.0.0.1:4173/play.html). For WebXR on another device use a trusted HTTPS origin. The build generates the Blood content tables and writes all deployable files to `dist/`. The local server serves this directory without a bundler. Rebuild after edits.

## Verify

```sh
blood test game
npm test
npm run test:all
npm run test:native
# Optional cross-build with an installed Android NDK
ANDROID_NDK_HOME=/path/to/android-ndk-r28c npm run test:android
```

`npm test` drives the compiled Wasm module and the service tablet. `test:all` adds browser, touchscreen, offline, marketing site, controller and hand tracking checks. It needs Chrome or Chromium. Set `CHROME_PATH` if the executable is in a custom location. On a Linux GPU with working Vulkan drivers, set `CHROME_GPU=vulkan` for hardware acceleration. See [testing and publishing](docs/testing.md) for the full matrix and local tools.

## Inside the project

| Source | Purpose |
| --- | --- |
| [game](game) | Blood rules, procedural modeling, repair procedures, workshop, physics and XR |
| [content](content) | Editable vehicles, parts, dependencies, tools, labels and ABI schema |
| [web](web) | Input, WebXR session, accessible UI, audio, local storage and website |
| [vendor/blood-xr](vendor/blood-xr) | Pinned Blood XR packages and host with local rendering extensions |
| [native](native) | Linux replay comparison and Android ARM64 build |
| [tools](tools) | Content compiler, build, static server and gameplay capture |
| [public](public) | Original artwork, in-game materials, sampled effects, film and galleries |

Read the [architecture notes](docs/architecture.md) and [content recipes](docs/content.md) to add a car, a tool, a fault or a workshop. Bug reports and pull requests are welcome.

## License

[MIT](LICENSE) for this project and its original assets. Retain the [Blood XR license](vendor/blood-xr/LICENSE) and the font notices. [Asset provenance and third-party notices](NOTICE.md) include generation prompts and instructions for reproducing the captured media.
