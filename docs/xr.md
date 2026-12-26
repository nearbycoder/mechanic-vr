# Quest and Android XR

## What ships

The public build runs over HTTPS. Open [Mechanic VR](https://nearbycoder.github.io/mechanic-vr/play.html) in a WebXR browser and press **Enter VR**. Desktop and touchscreen play use the same save schema and Blood simulation. The manifest and service worker allow supported browsers to install the site or load the game from cache.

| Target | Runtime | Verification so far |
| --- | --- | --- |
| Meta Quest 3 | WebXR immersive VR, Touch controllers, optional hands | Quest 3 input profile emulated in Chromium, including walking, reach, height and a range of repairs done by hand |
| Meta Quest 3S | Same browser path, runtime capability detection | Synthetic 3S profile based on IWER’s Quest 3 input layout. The complete first lesson is played by a robot that sees only the instructor's marker. The older laser controls run separately. |
| Android XR | Chrome WebXR, tracked hands or supported gamepads | Hand-only profile emulated through the complete first lesson and a brake job, with pinch input, fallback stereo and return to flat mode |
| Desktop and mobile browsers | Wasm and WebGL 2 | Chromium keyboard, mouse, touch emulation, portrait and landscape |
| Native ARM64 | Blood dynamic library and replay runner | NDK build and ELF inspection. Execution parity tested on the development host. |

The browser probes the WebXR session features at runtime. No headset has been connected for hardware validation. The project makes no store approval or physical frame-rate claim.

## Hands first

In a headset the workshop is played with hands, and the tablet is put away. [workcell.blood](../game/workcell.blood) owns the tool cart, its buttons, the part mat and box, the clipboards, eye height, reach and walking. [grasp.blood](../game/grasp.blood) decides what each hand picks up, touches and lets go of. [coach.blood](../game/coach.blood) draws the instructor's marker, ghost glove and card. They report events such as "right hand seated the socket on bolt 2" through the live meter. [hands.js](../web/hands.js) turns each event into the same work-order command a tablet button would send, so prices, prerequisites and saves have one implementation. [coach.js](../web/coach.js) looks at the car and both hands and picks one situation from [lesson.mjs](../content/lesson.mjs), which has the card, the spoken line and the wording for tracked hands. The first lesson runs through the same situations. It only holds back controls that it has not taught yet.

A returning player keeps their shop. The lesson uses its own copy of the starter order and puts the saved shop back when it ends or is skipped.

The instructor's lines are recorded offline by `node tools/voice.mjs`, which needs the local `sfx` command. [voice.json](voice.json) stores the words, seed and length of every take. A test fails if the script and the recordings differ.

## Height, reach and walking

- The bay sets the player's eye at a comfortable level for each job from the room height of the headset, then adds the player's own trim. The cart's purple buttons and the Comfort page change the same setting.
- Reach is measured from one stretched arm, or set as a length. It scales the distance to the cart, the board and the work.
- The left stick walks. Solid boxes around the car, lift posts, hoist and machines stop the body. Standing near a job eases the eye to that job's height, and walking off stands up again.
- If a connected controller loses both grip and aim, walking and work with that controller stop. A briefly hidden tool stays in hand. Either pose restores tracking, and a fresh stroke can finish the fastener.
- Stations still move a seated player to every job, so walking is never required.

## Seated design

A tracked head is independent of the car. The rig can move to the hood, a wheel, underneath, the workbench or the selected component while the player stays in place. Use **Settings → Headset & comfort** to adjust reach and seat height. The player can pin the tablet by its rim, recall it, move it to the other side and work through the same controls from a chair. Toggle the tabletop road test to keep the workshop in view, shrink the car to 7.1% scale and move it laterally over a stationary track. The same speed, gate and steering calculations feed both presentations.

Walking on the left stick, teleportation and snap turning are on from the start. The walk can be switched off, and smooth turn and a comfort vignette are configurable. Station changes move the rig while keeping tracked head orientation. To test, start in a clear seated area inside the configured boundary.

Driver view fits a seat datum to each chassis. Head position remains tracked relative to that point, independent of the suspension and steering animation. The tablet sits above the center console in this view. With both controller grips pressed, the angle between the hands supplies steering. Releasing either grip returns control to the sticks. Hand tracking retains separate steering and pedal targets on the tablet. The finish screen recalls the tablet automatically.

## Performance targets

`bxr_boot` requests 90 Hz. That is roughly 11.1 ms per frame including compositor overhead. The browser decides the available refresh rates. [Blood XR adaptive quality](../vendor/blood-xr/host/xr/adapt.js) adjusts render quality to the session. [The WebGL backend](../vendor/blood-xr/host/gl/renderer.js) supports multiple views and can render each eye separately if the layer or multiview path is unavailable.

The workshop instances repeated geometry, reuses the same mesh slots on a vehicle change, hides unexposed internals, computes service targets in the simulation and shares a reflection probe and grime map across the vehicles. Flat rendering caps the pixel count and can reduce resolution under load. Gameplay does not load the site film or galleries. The site preview stops rendering when off screen.

### Seated repair measurements

The [stereo scene and hand tests](testing.md) use Chromium and IWER. Compared with `ee5c8c6`, the open Cassini bay dropped from 148,240 to 121,620 triangles per eye by skipping the covered valve springs. Exposing one bank restores its springs, and the exploded view retains both banks. The expanded shop held at 105 draws and 120,612 triangles per eye.

During the 90 Hz replay of the seventh gear clip, the instructor card went from 83 texture uploads to one and the stowed tablet from 11 to zero. The small gauge still updated 81 times. The 119-frame action sent 20.66 MiB of RGBA panel pixels, down from 151.08 MiB, counting source width × height × four bytes for each texture update. A full tarmac run previously uploaded the stowed tablet 130 times and now skips those updates until recall. These counts measure rendering work. Actual frame times depend on the device and driver.

### Device checks

To take a headset measurement, record the device, OS, browser version, input type, actual negotiated refresh rate, quality setting and session length. Enable the performance overlay and check the GPU compositor with the vendor's device tools. Test separately for at least ten minutes each in the opening bay, an exposed V12, the expanded workshop and a moving road course. Record frame-time percentiles, dropped frames, thermal changes and legibility of the in-world tablet. A replay hash or a desktop frame count says nothing about headset thermals.

## Native investigation

The same game compiles to `android-arm64` using Blood and an Android NDK. Run the following after the web build on Linux.

```sh
export ANDROID_NDK_HOME=/path/to/android-ndk-r28c
npm run test:android
```

The runner builds the host shared library, generates a C ABI header, writes 300 two-eye input frames, executes them in Wasm and the native host, compares mesh and frame checksums, then cross-compiles the library and replay executable. The NDK wrapper handles undeclared LLVM rotate intrinsics in the pinned compiler's output. [Android's page-size guidance](https://developer.android.com/guide/practices/page-sizes) explains the 16 KiB alignment requirement. Use `llvm-readelf -lW` on both ELF files.

To replay on a connected developer device with an authorized adb shell, copy just the generated runner, library and input recording into a temporary directory.

```sh
adb shell mkdir -p /data/local/tmp/mechanic-vr
adb push .work/native/host.arm64 .work/native/libshop.arm64.so .work/native/input.bin /data/local/tmp/mechanic-vr/
adb shell 'cd /data/local/tmp/mechanic-vr && chmod 755 host.arm64 && ./host.arm64 ./libshop.arm64.so input.bin'
```

Compare the JSON with the host run for the same commit. The command executes a replay without opening a display.

### Shipping paths

- **Quest web app.** Meta documents [launching immersive WebXR PWAs](https://developers.meta.com/horizon/documentation/web/pwa-webxr/) and [packaging a PWA](https://developers.meta.com/horizon/documentation/web/pwa-packaging/). A packaged build needs a dedicated immersive start flow, an Android application ID, a signing identity and host ownership verification. The project Pages path cannot provide a signing association at the origin root by itself. The website deliberately uses an explicit entry button.
- **Android XR web app.** [Chrome on Android XR supports WebXR](https://developer.android.com/develop/xr/web). Test session entry, hand input, controller profiles, audio unlock and resume in the device browser. Packaging as an Android activity requires a separate integration test.
- **Native app.** Both [Meta's OpenXR documentation](https://developers.meta.com/horizon/documentation/native/android/mobile-openxr) and [Google's Android XR setup](https://developer.android.com/develop/xr/openxr/get-started) describe an OpenXR path. The arm64 library is the simulation half. A shipping app also needs an Activity, OpenXR loader and session lifecycle, reference spaces, actions and tracked joints, swapchains, a renderer for the Blood XR draw and material ABI, the tablet host, audio, haptics, local files, suspension and platform-specific manifests. There is no signed native game APK in this release.

## Device checklist

- [ ] Enter, exit, re-enter, take the headset off and resume. Verify both views and audio position.
- [ ] Finish a career ticket entirely seated with controllers. Repeat with hands where available.
- [ ] Play the first lesson standing and seated, with a tall and a short player. Check that every tool on the cart is easy to reach and that the instructor's card is never behind something.
- [ ] Walk around the car. Check that the stop at the bodywork is not unpleasant and that the cart never rolls through the player.
- [ ] Move the tablet left and right, pin it, recenter it, grip and rotate an object and release a tool.
- [ ] Verify the underside, each wheel, engine, close focus and bench stations on both short and long vehicles.
- [ ] Turn, teleport and move smoothly, with and without the vignette. Check seated height and reach at their limits.
- [ ] Complete both road surfaces and a tabletop road test. Confirm input stops when tracking is lost.
- [ ] Export, reload and import a shop. Record performance and comfort observations separately for every device.
