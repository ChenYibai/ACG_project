import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';

const source = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
const faces = source.match(/const FACE_NORMALS = (.*);/)[1];
const location = source.slice(source.indexOf('function faceLocation('), source.indexOf('const spawn ='));
const resolve = new Function('THREE', `const FACE_NORMALS = ${faces}; const HALF = 2; const cubes = [{center: new THREE.Vector3(3, 4, 5)}]; ${location} return faceLocation;`)(THREE);

test('all face settings produce a face center and upright orientation', () => {
  for (const face of ['+x', '-x', '+y', '-y', '+z', '-z']) {
    const result = resolve({ cube: 0, face });
    assert.ok(result.position.clone().sub(result.cube.center).equals(result.normal.clone().multiplyScalar(2)));
    const rotation = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), result.normal);
    assert.ok(new THREE.Vector3(0, 1, 0).applyQuaternion(rotation).distanceTo(result.normal) < 1e-10);
    assert.ok(Math.abs(new THREE.Vector3(0, 0, -1).applyQuaternion(rotation).dot(result.normal)) < 1e-10);
  }
  assert.throws(() => resolve({ cube: 3, face: '+y' }), /Invalid cube or face/);
  assert.throws(() => resolve({ cube: 0, face: 'top' }), /Invalid cube or face/);
});
