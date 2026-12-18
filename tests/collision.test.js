import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { HALF, PLAYER_HEIGHT, PLAYER_RADIUS } from '../src/core/constants.js';
import { normalFromFace } from '../src/core/faces.js';
import {
  ceilingContacts,
  faceIsExposed,
  findEdgeExit,
  findSupport,
  groundContacts,
  playerBox,
  sweepPlayer,
  wallContacts,
} from '../src/members/studentA/collision.js';

const UP = new THREE.Vector3(0, 1, 0);

function cube(x, y, z) {
  const center = new THREE.Vector3(x, y, z);
  return {
    center,
    box: new THREE.Box3(center.clone().addScalar(-HALF), center.clone().addScalar(HALF)),
  };
}

function close(actual, expected, epsilon = 1e-6) {
  assert.ok(Math.abs(actual - expected) < epsilon, `${actual} is not within ${epsilon} of ${expected}`);
}

test('the collider carries real radius and height on every gravity face', () => {
  for (const face of ['+x', '-x', '+y', '-y', '+z', '-z']) {
    const normal = normalFromFace(face);
    const box = playerBox(new THREE.Vector3(), normal);
    for (let axis = 0; axis < 3; axis++) {
      const n = normal.getComponent(axis);
      if (Math.abs(n) > 0.5) {
        if (n > 0) {
          close(box.min.getComponent(axis), 0);
          close(box.max.getComponent(axis), PLAYER_HEIGHT);
        } else {
          close(box.min.getComponent(axis), -PLAYER_HEIGHT);
          close(box.max.getComponent(axis), 0);
        }
      } else {
        close(box.min.getComponent(axis), -PLAYER_RADIUS);
        close(box.max.getComponent(axis), PLAYER_RADIUS);
      }
    }
  }
});

test('falling onto a cube reports one ground contact and stops on its top', () => {
  const ground = cube(0, 0, 0);
  const result = sweepPlayer(new THREE.Vector3(0, 3, 0), UP, new THREE.Vector3(0, -2, 0), [ground]);
  close(result.position.y, 1);
  assert.equal(result.contacts.length, 1);
  assert.equal(groundContacts(result.contacts, UP).length, 1);
  assert.equal(result.contacts[0].faceNormal.x, 0);
  assert.equal(result.contacts[0].faceNormal.y, 1);
  assert.equal(findSupport(result.position, UP, [ground]).cube, ground);
});

test('landing on a two-cube seam reports both contacts', () => {
  const cubes = [cube(0, 0, 0), cube(2, 0, 0)];
  const result = sweepPlayer(new THREE.Vector3(1, 2, 0), UP, new THREE.Vector3(0, -2, 0), cubes);
  close(result.position.y, 1);
  assert.equal(result.contacts.length, 2);
  assert.equal(groundContacts(result.contacts, UP).length, 2);
  assert.ok(findSupport(result.position, UP, cubes));
});

test('a wall stops the body by its radius, then a tangent move slides', () => {
  const ground = cube(0, 0, 0);
  const wall = cube(2, 2, 0);
  const first = sweepPlayer(
    new THREE.Vector3(0.5, 1, 0),
    UP,
    new THREE.Vector3(1, 0, 0),
    [ground, wall],
  );
  close(first.position.x, 1 - PLAYER_RADIUS);
  assert.equal(first.contacts.length, 1);
  assert.equal(wallContacts(first.contacts, UP).length, 1);
  assert.equal(first.contacts[0].faceNormal.x, -1);

  const slide = sweepPlayer(
    first.position.clone(),
    UP,
    new THREE.Vector3(0, 0, -0.5),
    [ground, wall],
  );
  close(slide.position.z, -0.5);
  assert.equal(slide.contacts.length, 0);
});

test('a ceiling contact is distinct from a ground contact', () => {
  const ceiling = cube(0, 6, 0);
  const result = sweepPlayer(
    new THREE.Vector3(0, 3, 0),
    UP,
    new THREE.Vector3(0, 1, 0),
    [ceiling],
  );
  close(result.position.y, 3.05);
  assert.equal(result.contacts.length, 1);
  assert.equal(ceilingContacts(result.contacts, UP).length, 1);
  assert.equal(groundContacts(result.contacts, UP).length, 0);
  assert.equal(result.contacts[0].faceNormal.y, -1);
});

test('support transfers between stacked coplanar side faces', () => {
  const lower = cube(0, 0, 0);
  const upper = cube(0, 2, 0);
  const side = new THREE.Vector3(1, 0, 0);
  assert.equal(findSupport(new THREE.Vector3(1, 2, 0), side, [lower, upper]).cube, upper);
  assert.equal(findSupport(new THREE.Vector3(1, 0, 0), side, [lower, upper]).cube, lower);
  assert.equal(
    findSupport(new THREE.Vector3(1, 1, 0), side, [lower, upper], upper).cube,
    upper,
  );
});

test('all six faces support the player and report the correct edge exit', () => {
  for (const face of ['+x', '-x', '+y', '-y', '+z', '-z']) {
    const normal = normalFromFace(face);
    const block = cube(0, 0, 0);
    const faceCentre = normal.clone().multiplyScalar(HALF);
    const support = findSupport(faceCentre, normal, [block]);
    assert.equal(support.cube, block);

    const upAxis = [0, 1, 2].find(axis => Math.abs(normal.getComponent(axis)) > 0.5);
    const tangent = [0, 1, 2].find(axis => axis !== upAxis);
    const feet = faceCentre.clone();
    feet.setComponent(tangent, HALF + 0.1);
    const exit = findEdgeExit(feet, block, normal);
    assert.equal(exit.axis, tangent);
    assert.equal(exit.sign, 1);
    close(exit.overshoot, 0.1);
  }
});

test('a neighbour hides its shared face while other faces remain exposed', () => {
  const block = cube(0, 0, 0);
  const neighbour = cube(2, 0, 0);
  assert.equal(faceIsExposed(block, new THREE.Vector3(1, 0, 0), [block, neighbour]), false);
  assert.equal(faceIsExposed(block, new THREE.Vector3(0, 1, 0), [block, neighbour]), true);
});
