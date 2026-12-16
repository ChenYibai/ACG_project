# External asset credits

All external assets used by Surface Shift are CC0 or MIT. The shader code,
collision code, procedural canvas texture, procedural audio and all level
geometry were written for this project.

## Environment map

- **File:** `public/env/studio_small_08_1k.hdr`
- **Source:** Poly Haven, *Studio Small 08* (1k HDR)
  <https://polyhaven.com/a/studio_small_08>
- **License:** CC0 1.0 Universal (public domain)
- **Use:** loaded at runtime by `RGBELoader`, converted to a PMREM prefiltered
  environment with `PMREMGenerator`, and applied as `scene.environment`.
- **Downloaded:** 2026-12-16

## Skinned character

- **File:** `public/models/RobotExpressive.glb`
- **Model:** *RobotExpressive* by Tomás Laulhé
  <https://www.patreon.com/quaternius>
- **Modifications:** Don McCurdy (facial morph targets, FBX2GLTF conversion,
  duplicate materials removed and metalness reduced)
- **Source:** Three.js examples
  <https://github.com/mrdoob/three.js/tree/dev/examples/models/gltf/RobotExpressive>
- **License:** CC0 1.0 Universal (public domain)
- **Use:** imported with `GLTFLoader`; the scene contains skinned meshes and the
  clips `Idle`, `Walking` and `Jump` are blended by the character controller.
- **Downloaded:** 2026-12-16

## Libraries

- **Three.js** `0.170.0` — MIT — <https://threejs.org/>
- **Vite** `6.x` — MIT — <https://vite.dev/>
- **DM Sans** and **Space Grotesk** — SIL Open Font License 1.1
  - Distributed source: <https://github.com/fontsource/font-files/tree/main/fonts/google/dm-sans>
    and <https://github.com/fontsource/font-files/tree/main/fonts/google/space-grotesk>
  - Self-hosted `woff2` files live in `src/assets/fonts/` so the UI works
    offline and in a clean browser without a third-party font request.

The WebAudio footsteps, jump and landing effects are synthesized at runtime from
noise and oscillators; there are no audio files or audio licenses to track.
