# Contributing to Mechanic VR

A good first contribution might be a new service clue, a test for a tricky assembly, an accessible control, or a vehicle that fits one of the current body classes. Start with the [player manual](docs/player-manual.md), [architecture](docs/architecture.md) and [content recipes](docs/content.md).

## Local development

Install Node.js 22+, npm, Git, Clang and LLD. On Ubuntu 24.04 use `clang-19` and `lld-19` and put `/usr/lib/llvm-19/bin` on your PATH. On Apple Silicon, install LLVM and LLD and make `wasm-ld` available. From a clone or fork, run the following.

```sh
npm ci
.github/install-blood.sh
export PATH="$HOME/.blood/bin:$PATH"
blood pkg fetch
npm run build
npm start
```

The [local site](http://127.0.0.1:4173/) and [game](http://127.0.0.1:4173/play.html) read from `dist/`. Rebuild after edits. Close old tabs after a worker update, or use DevTools' bypass option during local iteration. No backend, paid service, cloud credential or headset is required to develop the game.

## Submit a change

1. Branch from `main`. Keep the change focused and include a test that exercises the public behavior.
2. Keep game logic and validation in Blood. Use the same action records for desktop, touch and XR. A new operation should be reachable without walking or holding two buttons simultaneously.
3. Edit the catalog sources and run `npm run generate`. Include any change to `game/tables.blood`. Keep IDs stable and migrate older backups if layouts change.
4. Use original, redistributable vehicle designs and media. Record the author, source and terms for new assets. Keep uncompressed intermediate captures, build output, signing keys and device recordings containing personal data out of Git.
5. Run `npm run format` for JavaScript, styles and HTML. Run `npm run build`, `blood test game` and `npm test`. Run the relevant [browser, XR and native suites](docs/testing.md). Refresh only the affected gallery images if the models have changed.
6. Open a pull request with the behavior, reason for the change, steps to exercise it, tests run, and screenshots or a short capture for visual changes. Identify the actual device or emulator used.

By contributing, you agree to release your contribution under the [project license](LICENSE). Respect the [third-party notices](NOTICE.md) when editing the engine or redistributing fonts.

## Report a bug

Use [GitHub Issues](https://github.com/nearbycoder/mechanic-vr/issues). Include the vehicle, game mode, tool, repair step, input method, browser and platform. Describe what happened, the expected result and the smallest sequence that reproduces the behavior. Report any tracking loss, discomfort or inaccessible controls with the seat and reach settings. Review exports for personal information before sharing them.

Use constructive language, focus on behavior, and help make the workshop welcoming to first-time mechanics and experienced builders.
