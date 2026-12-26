# Test and publish

Build first. `npm run build` replaces `dist/`, generates the content tables and compiles the Blood XR experience. Run one compiler invocation at a time so the Wasm and native runs use the same source.

| Command | Coverage |
| --- | --- |
| `blood test game` | Fit, service bounds, mesh slot reuse and teardown of every modeled vehicle |
| `npm test` | Compiled simulation, service controls, full teardowns, each type of fault, all 72 commissions, payments, migrations, direct contact, pose changes, both courses for all 18 vehicles and distribution checks |
| `npm run test:browser` | Guided starter through invoice, reload between bolts, manual ratchet and torque strokes, EV customization, exploded view, tools, throttle chart and presets, road controls, export, portrait and landscape touch controls |
| `node --test tests/scene.test.mjs` | Pick targets, moving hardware, physical socket contact, handle swing, torque buildup, tool drops, light states, orientation, fixture geometry and bodywork |
| `node --test tests/inspection.test.mjs` | Four-stroke kinematics, 178 cylinder, gearbox and EV channels, cutaway isolation, bank-specific repairs, measurements across saves and mesh reuse |
| `node --test tests/fluids.test.mjs` | All 66 fluid circuits, wrong grade, overfill, air purge, cancellation, missing parts, save boundaries and flow consistency at three frame rates |
| `node --test tests/circuit.test.mjs` | 1,594 fitted fault cases, 230 electrical combinations, reversed polarity, current and voltage drops, open circuits, range selection, two independent leads and interruption |
| `npm run test:bench` | Physical coolant change, cylinder and gear checks, bodywork sweeps with a mid-pass reload, continuity jig, wheel markers, socket changes, salvage shutters and project purchase |
| `node --test tests/reassembly.test.mjs` | Migrate a mid-repair Cassini V12, verify installed condition and inspection readings, check stock and payments, and round-trip the arrival history and receipt. |
| `npm run test:drive` | Use the lane indicator and keyboard to get a clean time. Finish the saved V12 transmission, run the dyno and slalom, reopen the receipt and take the next job. Drive a motorcycle using multitouch in both orientations. |
| `npm run test:site` | Hero, film duration and chapters, all vehicles, live 3D and paint, equipment, shop finishes, mode links, viewport sizes, separate sandbox |
| `npm run test:hands` | A robot in an emulated headset plays the complete first lesson with controllers and again with tracked hands, then a fuse, wiring, spark plug, exhaust, tire, brake, traction, chain, coolant, brake fluid, welding and paint job, a circuit on the test panel, a paid order with a wrong first call, a saved V12 commission through the next customer, and two more drives. It follows only the instructor's marker, so a wrong or unreachable marker fails. Also walking, solid objects, the cart, height and reach. |
| `npm run test:xr` | The older laser and tablet controls, in three Chromium sessions with synthetic IWER input. Complete the first order by controller, physical wrist and grip movements, and hand tracking alone. Check bodywork, the physical throttle, two-handed steering, braking and tabletop recall. Exit back to flat mode. |
| `npm run test:offline` | Load a ticket, disconnect the browser context, reopen and continue |
| `npm run test:all` | Node and all browser suites in sequence |
| `npm run test:native` | 300 stereo frames in native code and Wasm with identical output and mesh checksums on the build host |
| `npm run test:android` | Native comparison followed by Android aarch64 builds using `ANDROID_NDK_HOME` |

`node tests/hands.mjs tire` runs one hands scenario, and `PAGES=1` runs them one at a time on a small machine.

The browser runner starts a temporary loopback server for the test and closes it afterwards. It uses an installed Chrome or Chromium executable, configurable with `CHROME_PATH`. Software WebGL is the portable default. If you have a working Vulkan driver on Linux, try `CHROME_GPU=vulkan npm run test:all`. The automated XR tests are input emulations. Follow the [device checklist](xr.md) on real hardware.

## Useful captures

```sh
node tests/visual.mjs '0,0.75,0.19,5.35' '1,0.75,0.23,6,0.85'
npm run capture -- --stills
npm run capture -- --film
node tools/film.mjs battery coolant probes paint drive
node tools/film.mjs --edit
```

Visual arguments are vehicle ID, yaw, pitch, distance, look-at Y, look-at Z, hood open flag and view ID. Captures go to `.work/shots`. The still command updates `public/media`. The film command writes the exterior clips to `.work/reel`.

[film.mjs](../tools/film.mjs) shoots the rest of the reel from inside an emulated headset, played by the test robot. Picture and sound run on one virtual clock, and the sound is the game's own mix rendered offline. `--edit` cuts the takes together, adds the instructor's lines and saves the website stills. It needs FFmpeg with WebP, H.264 and AAC support. The cut list is in the same file. If you change it, update the captions, the chapter times in `index.html` and the length in `tests/site.mjs`. Takes are ignored by Git.

## Pages deployment

[The release workflow](../.github/workflows/release.yml) uses read-only build permissions, installs the pinned compiler and LLVM, checks generated content, runs tests, cross-compiles, exercises the desktop repair in Chrome and uploads the tested static directory. Only the protected deployment job on the main branch gets Pages and OIDC write access. Pull requests never run the deployment job. There are no custom deployment secrets.

For a fork, choose GitHub Actions as the Pages publishing source, change the repository links and social image URL in the HTML and documentation, then push to `main`. See [GitHub’s custom Pages workflow documentation](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages). You can also serve the contents of `dist/` under another secure origin with the correct MIME types.

To exercise a deployed version without touching your own saves, use a new browser context with a base URL.

```sh
BASE_URL=https://nearbycoder.github.io/mechanic-vr/ npm run test:site
BASE_URL=https://nearbycoder.github.io/mechanic-vr/ npm run test:browser
BASE_URL=https://nearbycoder.github.io/mechanic-vr/ npm run test:bench
BASE_URL=https://nearbycoder.github.io/mechanic-vr/ npm run test:xr
BASE_URL=https://nearbycoder.github.io/mechanic-vr/ npm run test:offline
```

Check the public page, Wasm response and work order after deployment. A cached browser may keep the previous release until existing game tabs close. The service worker only handles a fixed list of game requests. It never caches the movie or sends a backup to a server.
