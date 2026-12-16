import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { FACE_NORMALS, HALF } from '../src/core/constants.js';
import { faceLocation, normalFromFace, tangentUnitHeading } from '../src/core/faces.js';

const cubes = [
  {
    center: new THREE.Vector3(3, 4, 5),
    box: new THREE.Box3(new THREE.Vector3(1, 2, 3), new THREE.Vector3(5, 6, 7)),
  },
];

test('all six face settings produce a face centre and a tangent heading', () => {
  for (const face of Object.keys(FACE_NORMALS)) {
    const result = faceLocation(cubes, { cube: 0, face });
    assert.ok(
      result.position.clone().sub(result.cube.center).equals(result.normal.clone().multiplyScalar(HALF)),
    );
    const heading = tangentUnitHeading(result.normal);
    assert.ok(Math.abs(heading.dot(result.normal)) < 1e-10);
    assert.ok(Math.abs(heading.length() - 1) < 1e-10);
    const rotation = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), result.normal);
    assert.ok(new THREE.Vector3(0, 1, 0).applyQuaternion(rotation).distanceTo(result.normal) < 1e-10);
  }
});

test('invalid cube indices and face names are rejected', () => {
  assert.throws(() => faceLocation(cubes, { cube: 3, face: '+y' }), /Invalid cube or face/);
  assert.throws(() => faceLocation(cubes, { cube: 0, face: 'top' }), /Invalid cube or face/);
  assert.throws(() => normalFromFace('side'), /Unknown face/);
});
