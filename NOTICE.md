# Credits and reuse

Mechanic VR is distributed under the [MIT license](LICENSE), including the original vehicle and tool designs, game content, website, brand artwork, textures, sound effects, original music, dialogue and gameplay captures, to the extent those rights are held by the contributors. Vehicle names and service data are fictional. The project has no affiliation with a vehicle manufacturer, headset vendor or platform operator. Product names and platform marks identify compatibility targets or links to their services. Their owners retain their rights.

## Blood XR

The game includes a source snapshot of [Blood XR at 5dfcc100](https://github.com/nearbycoder/blood-xr/tree/5dfcc100f41668ed5d7a519832dc43625283fdbc), copyright 2026 Josh Hamilton, under its [MIT license](vendor/blood-xr/LICENSE). The notice covers the selected [engine packages](vendor/blood-xr/engine), browser host, derived native host and build helpers, including the installer in `.github`. The [local extensions](vendor/blood-xr/README.md) are documented alongside the source.

The Blood compiler and the math package come from [anomalyco/blood](https://github.com/anomalyco/blood/tree/v0.0.19). The compiler is installed separately. Its version and the math source commit are pinned in [workspace.blood](workspace.blood) and [package.lock](package.lock).

## Fonts and development tools

The site self-hosts Latin subsets of Anton, Barlow, Barlow Condensed, IBM Plex Mono and Inter via [Fontsource](https://fontsource.org/). They are released under the SIL Open Font License. The build copies the individual licenses into `dist/fonts/` with the fonts. Preserve them when hosting or redistributing the build. The package manager lockfile records the versions.

[Playwright](https://github.com/microsoft/playwright) and [IWER](https://github.com/meta-quest/immersive-web-emulation-runtime) are used for testing only. FFmpeg encodes the game film. No external game engine or advertising, analytics or sign-in SDK is shipped.

## Original media

- The game models are procedural geometry authored in the Blood source. The site uses original promotional artwork created with OpenAI image generation. [Art directions and exact prompts](docs/art-direction.md) document the key art and texture inputs. The slider compares two promotional views of the same truck.
- The [sound cue sheet](docs/foley.json) contains the generation prompts for original nonmusical effects from the Sound plugin. The MP3s in [public/audio](public/audio) are the distributed source samples. The vehicle and workshop listeners use these recordings.
- The [pit cue sheet](docs/pit.json) documents the original **Bay One** instrumental, six engineer calls and four sets of mechanical effects in [public/audio/pit](public/audio/pit). The music and effects were generated with Sound. The dialogue uses one adult Voicecaster catalog voice through Sound. Mack’s existing tutorial takes are listed in [voice.json](docs/voice.json).
- [tools/sequence.mjs](tools/sequence.mjs) runs the built game with scripted cameras. [tools/capture.mjs](tools/capture.mjs) records the 3D gallery, equipment, garage configurations and two exterior shots. [tools/film.mjs](tools/film.mjs) films the rest of the trailer through an emulated headset, with the game's own sound mix and the instructor's recorded lines. Captures are reproducible with the commands in [testing](docs/testing.md#useful-captures) after a build. Color and antialiasing may differ across GPUs.
