import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { WORLD_MARGIN } from '../src/core/constants.js';
import { faceLocation } from '../src/core/faces.js';
import { Player } from '../src/core/player.js';
import { LEVELS, levelCubes } from '../src/members/studentB/levels.js';

function makeWorld(level) {
  const cubes = levelCubes(level);
  const spawn = faceLocation(cubes, level.spawn);
  const goalFace = faceLocation(cubes, level.beacon);
  const worldBounds = new THREE.Box3();
  for (const cube of cubes) worldBounds.union(cube.box);
  worldBounds.expandByScalar(WORLD_MARGIN);
  return {
    cubes,
    spawn,
    goalFace,
    goal: goalFace.position.clone(),
    worldBounds,
  };
}

function runRoute(level, controller, maxFrames = 60 * 30) {
  const world = makeWorld(level);
  const input = {
    keys: new Set(['KeyW']),
    jumpQueued: false,
    consumeJump() {
      if (!this.jumpQueued) return false;
      this.jumpQueued = false;
      return true;
    },
    consumeMouseDelta() {
      return { x: 0, y: 0 };
    },
  };
  let result = null;
  const player = new Player({
    camera: { position: new THREE.Vector3(), up: new THREE.Vector3(), lookAt() {} },
    scene: null,
    character: null,
    input,
    events: {
      onFinish: outcome => {
        result = outcome;
      },
    },
  });
  // The route test exercises physics; camera ray casting is not needed.
  player.updateCamera = () => {};
  player.setWorld(world);

  for (let frame = 0; frame < maxFrames && !result; frame++) {
    controller({
      player,
      input,
      cubes: world.cubes,
      setHeading: (x, y, z) => player.heading.set(x, y, z),
    });
    player.update(1 / 60);
  }
  return { result, player, world };
}

test('level 1 follows the connected tops and the final gravity turn', () => {
  let phase = 0;
  const run = runRoute(LEVELS[0], ({ player, cubes, setHeading }) => {
    if (player.support === cubes[1] && player.feet.z < -3.2 && phase === 0) {
      setHeading(1, 0, 0);
      phase = 1;
    }
    if (player.support === cubes[2] && player.feet.x > 3.2 && phase === 1) {
      setHeading(0, 0, -1);
      phase = 2;
    }
  });
  assert.equal(run.result, 'won');
  assert.equal(run.player.support, run.world.cubes[2]);
});

test('level 2 clears both one-unit gaps before turning down the last face', () => {
  let phase = 0;
  let jumpedFirst = false;
  let jumpedSecond = false;
  const run = runRoute(LEVELS[1], ({ player, input, cubes, setHeading }) => {
    if (phase === 0) {
      setHeading(1, 0, 0);
      phase = 1;
    }
    if (!jumpedFirst && player.support === cubes[0] && player.feet.x > 1.55) {
      jumpedFirst = true;
      input.jumpQueued = true;
    }
    if (player.support === cubes[1] && phase === 1) {
      setHeading(0, 0, -1);
      phase = 2;
    }
    if (player.support === cubes[2] && phase === 2) phase = 3;
    if (player.support === cubes[2] && phase === 3 && player.feet.z < -3.8) {
      setHeading(1, 0, 0);
      phase = 4;
    }
    if (!jumpedSecond && player.support === cubes[2] && phase === 4 && player.feet.x > 6.55) {
      jumpedSecond = true;
      input.jumpQueued = true;
    }
  });
  assert.equal(run.result, 'won');
  assert.equal(jumpedFirst, true);
  assert.equal(jumpedSecond, true);
  assert.equal(run.player.normal.x, 1);
});

test('level 3 uses a jump and then walks into the concave wall', () => {
  let phase = 0;
  let jumped = false;
  const run = runRoute(LEVELS[2], ({ player, input, cubes, setHeading }) => {
    if (phase === 0) {
      setHeading(1, 0, 0);
      phase = 1;
    }
    if (!jumped && player.support === cubes[0] && player.feet.x > 1.55) {
      jumped = true;
      input.jumpQueued = true;
    }
  });
  assert.equal(run.result, 'won');
  assert.equal(run.player.support, run.world.cubes[2]);
  assert.deepEqual(run.player.normal.toArray(), [-1, 0, 0]);
});

test('level 4 traverses a stacked tower and finishes on its underside', () => {
  let phase = 0;
  const run = runRoute(LEVELS[3], ({ setHeading }) => {
    if (phase === 0) {
      setHeading(1, 0, 0);
      phase = 1;
    }
  });
  assert.equal(run.result, 'won');
  assert.equal(run.player.support, run.world.cubes[0]);
  assert.deepEqual(run.player.normal.toArray(), [0, -1, 0]);
});
