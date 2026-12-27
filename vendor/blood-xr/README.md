# Blood XR source snapshot

Upstream is [nearbycoder/blood-xr](https://github.com/nearbycoder/blood-xr/tree/5dfcc100f41668ed5d7a519832dc43625283fdbc) at `5dfcc100f41668ed5d7a519832dc43625283fdbc`. Retain the [MIT license](LICENSE).

This project vendors the ABI, animation, geometry, input, interaction, physics and world packages, the common JavaScript host and its WebGL 2 and WebXR paths. Demos, editing tools and other backends are omitted. The game package depends on these sources by relative path. The browser uses `Experience`, `createGLRenderer`, `openSession`, `createXRInput` and `createQuality` directly.

## Local changes

- [engine/input/tracker.blood](engine/input/tracker.blood) sends a connected XR controller with neither grip nor aim through the existing tracking-loss grace period. Either pose restores tracking. Mouse, transient pointer and tracked-hand input keep their own paths.
- [signs.blood](engine/interact/signs.blood) and [teleport.blood](engine/interact/teleport.blood) count only consecutive observed poses toward a landing. [locomotion.blood](engine/interact/locomotion.blood) disarms a lost thumb even while the other hand turns or aims. A station change clears both hands' turns and the old arc. Keep the regressions in [moves_tests.blood](engine/interact/moves_tests.blood) when updating.
- [engine/world/tree.blood](engine/world/tree.blood) adds `set_tree_param` to apply per-instance wear and inspection state to a removable assembly.
- [engine/world/material.blood](engine/world/material.blood) exposes the environment's optional reflection texture in unused ABI word 15. The game reuses its outside panorama for reflections and keeps the original buffer sizes. Run `node vendor/blood-xr/tools/gen-abi.mjs --check` after an ABI change.
- [engine/world/world.blood](engine/world/world.blood) lends whole buffers with `[..]` in `World.write_stream`, as upstream does from [e7ff65e1](https://github.com/nearbycoder/blood-xr/commit/e7ff65e113f9fdc4af2475fa6c96d99f93e27d00). Blood 0.0.24 counts what `Vec.slice_mut` returned as borrowed until the function ends. This revision is otherwise older than that commit.
- The `surface` vector in ABI words 28 to 31 is the last vec4 of the WebGL environment block. The shader uses this vector to project the eight sanding and paint sections on the body in a single draw per panel mesh.
- A negative fourth component selects road shading. The first two components carry longitudinal and lateral offsets, keeping tread wear and gravel fixed to the moving course. [textures.js](host/gl/textures.js) supplies a neutral texture until the requested panorama is ready.
- [host/gl/programs.js](host/gl/programs.js), [renderer.js](host/gl/renderer.js) and [shaders.js](host/gl/shaders.js) bind the workshop textures and pass world position, local position and part parameters to the material extension.
- [host/gl/workshop.js](host/gl/workshop.js) handles clearcoat, rough metals, glass, concrete, scratches, dirt, oxidation and inspection edges. Material style zero falls through to the original shader.
- Style 12 shades sandstone. Its mineral bands use the same distance and lateral offset as the road, so scenery can wrap without visible texture drift.

When updating, diff those files against the pinned upstream revision before copying in a new one. Keep `engine/abi/abi.blood` and `host/abi.js` together. Re-run the assembly tests, native parity test and stereo browser checks, and inspect both lenses on hardware. See the [project notices](../../NOTICE.md) for derived native code.
