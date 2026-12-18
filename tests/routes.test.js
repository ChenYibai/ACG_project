import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { WORLD_MARGIN, CUBE_SIZE } from '../src/core/constants.js';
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
  return { cubes, spawn, goalFace, goal: goalFace.position.clone(), worldBounds };
}

test('every current level can initialize a player at its configured spawn', () => {
  for (const level of LEVELS) {
    const world = makeWorld(level);
    const player = new Player({
      camera: { position: new THREE.Vector3(), up: new THREE.Vector3(), lookAt() {} },
      scene: null,
      character: null,
      input: null,
    });
    player.updateCamera = () => {};
    player.setWorld(world);
    assert.equal(player.support, world.spawn.cube);
    assert.ok(player.feet.distanceTo(world.spawn.position) < 1e-9, level.id);
    assert.ok(world.worldBounds.containsPoint(player.feet), level.id);
  }
});

test('high-low keeps its mandatory equal-height two-cell gap after the approach', () => {
  const level = LEVELS[3];
  const cubes = levelCubes(level);
  const source = cubes[0].center;
  const target = cubes[1].center;
  assert.deepEqual(level.layout.slice(0, 2), [[0, 1, 0], [0, 1, 3]]);
  assert.equal(source.y, target.y);
  assert.equal(Math.abs(source.z - target.z) - CUBE_SIZE, 4);
  assert.equal(level.spawn.cube, 0);
  assert.equal(level.spawn.face, '+y');
});
