import * as THREE from 'three';
import { FACE_NORMALS, HALF } from './constants.js';

export function normalFromFace(face) {
  const components = FACE_NORMALS[face];
  if (!components) throw new Error(`Unknown face: ${face}`);
  return new THREE.Vector3(...components);
}

export function faceLocation(cubes, config) {
  const cube = cubes[config.cube];
  if (!cube || !Object.hasOwn(FACE_NORMALS, config.face)) {
    throw new Error(`Invalid cube or face: ${JSON.stringify(config)}`);
  }
  const normal = normalFromFace(config.face);
  return {
    cube,
    normal,
    position: cube.center.clone().addScaledVector(normal, HALF),
  };
}

export function upAxisOf(normal) {
  for (let axis = 0; axis < 3; axis++) {
    if (Math.abs(normal.getComponent(axis)) > 0.5) return axis;
  }
  throw new Error('Gravity normal must be axis aligned.');
}

export function signAlong(normal, axis) {
  return Math.sign(normal.getComponent(axis));
}

export function tangentUnitHeading(normal) {
  return new THREE.Vector3(0, 0, -1).applyQuaternion(
    new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), normal),
  );
}

export function faceIsExposed(cube, normal, cubes) {
  const point = cube.center.clone().addScaledVector(normal, HALF + 0.02);
  return !cubes.some(other => other !== cube && other.box.containsPoint(point));
}
