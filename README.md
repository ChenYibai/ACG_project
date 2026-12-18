# Surface Shift

A third-person Three.js gravity-walking game for ACG Topic 2 (Interactive Game).
The player walks around the faces of cubes, turns gravity at exposed edges,
jumps over gaps, and reaches an amber beacon. The final build adds all optional
items from the midterm plan, split between the two team members.

## Run it

Requires Node.js 20 or later.

```sh
npm install
npm run dev
```

Open the URL Vite prints, normally <http://localhost:5173>. Click **Begin
Level** to lock the pointer and start. Use **WASD** or arrow keys to move, the
**mouse** to look, **Space** to jump, and **Esc** to pause. If pointer lock is
unavailable or denied, click-drag on the scene still rotates the camera.

Production bundle:

```sh
npm run build
npm run preview
```

The deployment workflow and public-host steps are in
[DEPLOYMENT.md](DEPLOYMENT.md). The current production bundle builds
successfully; a public URL has not been published from this workspace (see
that file).

## Controls and rules

| Input | Action |
| --- | --- |
| `WASD` / arrow keys | Move on the current surface |
| Mouse / click-drag | Orbit the third-person camera |
| `Space` | Jump; a jump queued during a gravity turn starts after the turn |
| `Esc` | Pause, release the pointer, show the pause menu |

Walking over a shared seam between coplanar cubes transfers support and keeps
gravity. Walking over an exposed edge rotates gravity and the camera 90° onto
the adjacent face. Walking into a concave wall turns the character onto that
wall. Jumping over an edge does not rotate gravity; the character keeps the old
gravity and may land on another cube or fall out of the world. Falling outside
the expanded world bounds ends the level.

## Optional features implemented

The work follows the midterm division. Points are the rubric targets, not a
claim that they have been awarded.

### Member A — 10 point target

- **Environment lighting (2):** loads the CC0 `studio_small_08_1k.hdr` Radiance
  panorama with `RGBELoader`, pre-filters it with `PMREMGenerator`, assigns it
  to `scene.environment` and balances it against the authored directional key
  light, hemisphere fill and shadows. The settings panel can toggle the HDR
  contribution for comparison. Rendering uses ACES filmic tone mapping.
- **Synchronized audio (2):** a procedural WebAudio system generates footsteps,
  jump, landing, win and lose sounds. Footsteps are driven by the `Walking`
  animation clip's phase; a landing sound is emitted only on the airborne →
  grounded transition (with an additional short audio throttle). Volume and
  mute are available in settings and persist in the save record.
- **Articulated objects (3):** imports the CC0 `RobotExpressive.glb` (19
  meshes, 4 skinned meshes, 2 skins, 14 animation clips) with `GLTFLoader`.
  An `AnimationMixer` cross-fades `Idle`, `Walking` and `Jump` from player
  state; the root group is aligned to the current gravity basis every frame.
  The settings panel can show the skeleton overlay. A primitive fallback keeps
  the game playable if the glTF fails to load.
- **Collision handling (3):** replaces the point/one-sample collider with a
  swept axis-aligned body box (`radius 0.36`, `height 1.95`). The solver reports
  all contacts, supports multi-cube seams and coplanar support transfer, handles
  wall sliding, ceilings, wall-turn lifts, edge turns and multiple contacts.
  Unit tests cover all six gravity faces, seams, walls and ceilings.

### Member B — 12 point target, capped at 10

- **Auxiliary interfaces (3):** loading, start, pause, settings, level-select,
  win and lose panels; level cards with locks, completion and best times; a
  level timer; in-game level banner; toast feedback; a two-click clear-progress
  confirmation; keyboard focus management.
- **Increasing difficulty (3):** four ordered levels — The Turn, Concave, Under,
  High / Low — with longer routes, flipped tower geometry, and a required
  gravity-directed high-to-low jump. Each level is route-tested through the
  real player physics, not only validated as data.
- **Save and load (3):** versioned browser-storage record (`version: 1`) with
  unlocked levels, completion flags, best times, last level and settings.
  Loading validates and repairs corrupt/partial records; a wrong version resets
  safely. `Clear progress` resets unlocks/completion/best times but preserves
  settings.
- **Online access (3):** relative-base Vite build, local production preview,
  GitHub Pages workflow and Netlify configuration, plus a verification
  checklist in `DEPLOYMENT.md`. The production build and clean-browser run are
  verified locally; the public URL itself requires the repository owner's
  account/Pages setting (the repository is currently private).

## Levels

| # | Name | New idea | Layout (grid units) | Spawn | Beacon |
| --- | --- | --- | --- | --- | --- |
| 1 | THE TURN | Longer approach, jump and exposed edge | `[0,0,0] [0,0,-1] [0,0,-2] [2,0,-2] [2,0,-3] [3,0,-3]` | cube 0 `+y` | cube 5 `-z` |
| 2 | CONCAVE | Two jumps, climb and concave wall turn | `[0,0,0] [0,0,-1] [0,0,-2] [2,0,-2] [3,1,-2] [3,2,-2] [5,2,-2]` | cube 0 `+y` | cube 6 `-x` |
| 3 | UNDER | Flipped tower climb and upper return | `[0,0,0] [0,-3,6] [1,-3,6] [1,-3,4] [1,-3,3] [0,-1,2] [0,0,2]` | cube 1 `+y` | cube 0 `+y` |
| 4 | HIGH / LOW | High-to-low jump route | `[0,1,0] [0,1,3] [4,1,4] [4,0,4] [4,-1,4] [4,-1,6] [6,-1,6] [6,-1,8]` | cube 0 `+y` | cube 7 `-y` |

Cube centres are the grid coordinates multiplied by 2. Adjacent grid steps
touch, while a two-step separation produces a two-unit jump gap. Level validation rejects
overlapping cubes and hidden spawn/beacon faces. The four levels collectively
exercise all six gravity faces.

## Tests

```sh
npm test
```

The suite currently has 32 passing tests across:

- `tests/collision.test.js` — six-face collider extents, landings, two-cube
  seams, walls/radius, sliding, ceilings, vertical support transfer, edge exits
  and exposed faces.
- `tests/levels.test.js` — progression data, exposed spawn/beacon, overlap and
  hidden-face rejection, increasing-difficulty flags.
- `tests/routes.test.js` — scripted playthroughs of all four levels through the
  real `Player`/collision/gravity code, including both jumps, the concave wall
  turn and the underside finish.
- `tests/storage.test.js` — versioning, unlock/best-time logic, corrupt-record
  repair, unavailable storage, persistence round trip, clear-progress rules and
  time formatting.
- `tests/character.test.js` — GLB loading, skinned meshes, animation clips,
  idle/walk/jump blending and animation-driven footstep events.
- `tests/placement.test.js` — all six face settings, tangent headings and
  invalid face handling.
- `tests/assets.test.js` — HDR header/resolution, binary glTF structure and
  asset credits.

The browser side was additionally verified with Playwright: HDR and character
loads, audio context/sound events, footstep/jump/landing counts, settings
toggles, save persistence across reload, win/lose panels, lock/unlock behavior
and clear-progress. Screenshots were taken for the final implementation report.

## Code map

```
src/
  main.js                    bootstrap + inspection hook
  fonts.css                  self-hosted SIL OFL fonts
  style.css                  UI and HUD styling
  core/
    constants.js             shared gameplay constants
    faces.js                 face centres, normals, headings
    input.js                 keyboard, pointer lock, drag fallback
    player.js                gravity movement, turns, camera, events
    world.js                 procedural cubes, grids, beacon, bounds
    game.js                  renderer, asset loading, state machine, save flow
  members/studentA/
    environment.js           HDR load + PMREM + light balancing
    audio.js                 procedural WebAudio effects
    character.js             skinned character controller + fallback
    collision.js             swept body box, supports, edges, contacts
  members/studentB/
    levels.js                four-level progression + validation
    storage.js               versioned save, sanitization, best times
    ui.js                    panels, level cards, settings, toasts, focus
public/
  env/studio_small_08_1k.hdr
  models/RobotExpressive.glb
  licenses/README.md
tests/                       32 node:test cases
```

The original monolith was split along the midterm ownership boundary: Member A
owns lighting, audio, the skinned rig and collision; Member B owns progression,
storage and UI. `core/` contains the shared input/player/world/state-machine
glue.

## Save data

Key: `surface-shift.save`. Example version 1 record:

```json
{
  "version": 1,
  "unlockedLevels": 2,
  "completed": [true, false, false, false],
  "bestTimes": { "the-turn": 12.34 },
  "lastLevel": 1,
  "settings": { "volume": 0.8, "muted": false, "hdr": true, "showSkeleton": false }
}
```

Invalid records are repaired field by field; a missing/wrong version resets to
a fresh record. Storage failures are shown in the settings panel instead of
crashing the game.

## Inspection hook

`window.SurfaceShift` exposes the live `game`, current `state`, `levelIndex`
and `save` for the course demo and automated verification. Gameplay still goes
through the normal UI and input path.

## Assets and licenses

All external assets are CC0 or MIT; full details are in
[`public/licenses/README.md`](public/licenses/README.md).

- **Environment:** Poly Haven *Studio Small 08* (1k HDR), CC0.
- **Character:** *RobotExpressive* by Tomás Laulhé, modified by Don McCurdy,
  CC0.
- **Code:** Three.js 0.170 (MIT), Vite 6 (MIT).
- **Fonts:** DM Sans and Space Grotesk, SIL OFL 1.1. They are self-hosted from
  the fontsource font-files repository rather than fetched from Google Fonts at
  runtime, which keeps the clean-browser and online builds independent of a
  third-party request. The families are the same ones named in the midterm
  report.

The stone texture, grid, beacon, audio, collision and level geometry are
generated in code.

## Provenance

As stated in the midterm report, AI coding assistance was used for
implementation and report preparation. The team is responsible for reviewing
the code and being able to explain every component in the oral report. The
midterm wrote this as "Codex was used"; the final work was continued with an AI
coding agent under the same disclosure.
