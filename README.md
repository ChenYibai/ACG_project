# Surface Shift

A third-person Three.js prototype for ACG Topic 2. Walk around the faces of a cube to reach the amber beacon.

## Run

Requires Node.js 20 or later.

```sh
npm install
npm run dev
```

Open the local URL printed by Vite. Click **Begin Level** to capture the mouse. Use **WASD** or arrow keys to move, the **mouse** to orbit the view, and **Space** to jump. Walking over any edge rotates gravity and the view onto the adjacent face. Jumping over an edge sends the character falling; falling out of the world ends the level. Reach the beacon to finish. Press **Escape** to pause and release the mouse; the circular arrow in the pause menu restarts the level.

The scene, beacon animation, player movement, and edge transitions are implemented in `src/main.js`. Edit `CUBE_LAYOUT` to change the cube centers; each cube has edge length 4. Set `SPAWN` and `BEACON` to a zero-based cube index and one of `+x`, `-x`, `+y`, `-y`, `+z`, or `-z`. Both are placed at the center of the selected face. Choose exposed faces so they are accessible. All geometry is generated in code.
