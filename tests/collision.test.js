import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';

// Exercise the actual collision functions without creating a WebGL renderer.
const source = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
const functions = source.slice(source.indexOf('function beginTurn('), source.indexOf('function update(dt)'));
const createHarness = new Function('THREE', `
  const HALF = 2;
  let cubes, normal, support, surface, heading, transition, verticalSpeed = 5.8;
  ${functions}
  return {
    setup(list, up, ground, point) { cubes = list; normal = up; support = ground; surface = point; heading = new THREE.Vector3(0, 0, -1); },
    move: moveWithCollisions, turn: beginTurn, getTransition() { return transition; }
  };
`);
function cube(x, y, z) {
  const center = new THREE.Vector3(x, y, z);
  return { center, box: new THREE.Box3(center.clone().addScalar(-2), center.clone().addScalar(2)) };
}

test('jump at a wall edge is not blocked by its underside', () => {
  const h = createHarness(THREE), ground = cube(0, 0, 0), wall = cube(0, 4, -4);
  h.setup([ground, wall], new THREE.Vector3(0, 1, 0), ground, new THREE.Vector3(0, 2, -2));
  const feet = new THREE.Vector3(0, 2, -2);
  h.move(feet, new THREE.Vector3(0, 0.2, -0.1));
  assert.ok(feet.y > 2);
  assert.equal(feet.z, -2);
});

test('falling into a wall slides onto the ground at its boundary', () => {
  const h = createHarness(THREE), ground = cube(0, 0, 0), wall = cube(0, 4, -4);
  h.setup([ground, wall], new THREE.Vector3(0, 1, 0), ground, new THREE.Vector3(0, 2, -2));
  const feet = new THREE.Vector3(0, 2.1, -2);
  const hit = h.move(feet, new THREE.Vector3(0, -0.2, -0.1));
  assert.equal(hit.landed, ground);
  assert.equal(hit.wall.cube, wall);
  assert.equal(feet.y, 2);
  h.turn(hit.wall.axis, hit.wall.sign, hit.wall.overshoot, wall);
  assert.deepEqual(h.getTransition().nextNormal.toArray(), [0, 0, 1]);
});
