import * as THREE from 'three';
import { CUBE_SIZE, FACE_NORMALS, HALF } from '../../core/constants.js';
import { faceIsExposed, faceLocation, normalFromFace } from '../../core/faces.js';

/**
 * Ordered level set (member B, increasing difficulty).
 *
 * Layout entries are cube centres in grid units; the world builder multiplies
 * them by CUBE_SIZE. Fractional coordinates are intentional: a 1.25 step is a
 * one-unit gap that the player must jump.
 */
export const LEVELS = Object.freeze([
  {
    id: 'the-turn',
    name: 'THE TURN',
    difficulty: 'INTRO',
    summary: 'Walk the connected slabs, then let the last edge turn gravity.',
    hint: 'Shared tops carry you across. Only the exposed edge turns gravity.',
    layout: [[0, 0, 0], [0, 0, -1], [1, 0, -1]],
    spawn: { cube: 0, face: '+y' },
    beacon: { cube: 2, face: '-z' },
  },
  {
    id: 'the-gap',
    name: 'THE GAP',
    difficulty: 'JUMP',
    summary: 'Two open seams interrupt the route. Jump both.',
    hint: 'Hold forward and press SPACE to clear each gap.',
    layout: [[0, 0, 0], [1.25, 0, 0], [1.25, 0, -1], [2.5, 0, -1]],
    spawn: { cube: 0, face: '+y' },
    beacon: { cube: 3, face: '+x' },
  },
  {
    id: 'concave',
    name: 'CONCAVE',
    difficulty: 'INNER EDGE',
    summary: 'Jump the gap, then walk into a tall wall and let it become the floor.',
    hint: 'Walk into the tall wall; gravity will rotate onto it.',
    layout: [[0, 0, 0], [1.25, 0, 0], [2.25, 1, 0]],
    spawn: { cube: 0, face: '+y' },
    beacon: { cube: 2, face: '-x' },
  },
  {
    id: 'under',
    name: 'UNDER',
    difficulty: 'UNDERSIDE',
    summary: 'Go around a tower and finish on the bottom of its foundation.',
    hint: 'Take the side of the tower all the way around to the underside.',
    layout: [[0, 0, 0], [0, 1, 0]],
    spawn: { cube: 1, face: '+y' },
    beacon: { cube: 0, face: '-y' },
  },
]);

function validateEntry(entry, index) {
  if (!entry || typeof entry !== 'object') throw new Error(`Level ${index} is not an object.`);
  if (!entry.id || typeof entry.id !== 'string') throw new Error(`Level ${index} has no id.`);
  if (!entry.name) throw new Error(`Level ${index} has no name.`);
  if (!Array.isArray(entry.layout) || !entry.layout.length) {
    throw new Error(`Level ${index} has no cube layout.`);
  }
  for (const point of entry.layout) {
    if (!Array.isArray(point) || point.length !== 3 || point.some(value => !Number.isFinite(value))) {
      throw new Error(`Level ${entry.id} has an invalid cube centre.`);
    }
  }
  if (!entry.spawn || !entry.beacon) throw new Error(`Level ${entry.id} is missing a spawn or beacon.`);
}

/** A lightweight cube representation used by validation and route tests. */
export function levelCubes(level) {
  const cubes = level.layout.map(point => {
    const center = new THREE.Vector3(...point).multiplyScalar(CUBE_SIZE);
    return {
      center,
      box: new THREE.Box3(center.clone().addScalar(-HALF), center.clone().addScalar(HALF)),
    };
  });
  return cubes;
}

export function validateLevel(level, index = 0) {
  validateEntry(level, index);
  const cubes = levelCubes(level);
  for (let i = 0; i < cubes.length; i++) {
    for (let j = i + 1; j < cubes.length; j++) {
      const a = cubes[i].box;
      const b = cubes[j].box;
      const overlap = new THREE.Vector3(
        Math.min(a.max.x, b.max.x) - Math.max(a.min.x, b.min.x),
        Math.min(a.max.y, b.max.y) - Math.max(a.min.y, b.min.y),
        Math.min(a.max.z, b.max.z) - Math.max(a.min.z, b.min.z),
      );
      if (overlap.x > 1e-6 && overlap.y > 1e-6 && overlap.z > 1e-6) {
        throw new Error(`Level ${level.id} has overlapping cubes ${i} and ${j}.`);
      }
    }
  }
  for (const [label, config] of [['spawn', level.spawn], ['beacon', level.beacon]]) {
    if (!Number.isInteger(config.cube) || config.cube < 0 || config.cube >= cubes.length) {
      throw new Error(`Level ${level.id} has an invalid ${label} cube index.`);
    }
    if (!Object.hasOwn(FACE_NORMALS, config.face)) {
      throw new Error(`Level ${level.id} has an invalid ${label} face ${config.face}.`);
    }
    const face = faceLocation(cubes, config);
    if (!faceIsExposed(face.cube, face.normal, cubes)) {
      throw new Error(`Level ${level.id} ${label} face is not exposed.`);
    }
  }
  return true;
}

export function validateLevels(levels = LEVELS) {
  const ids = new Set();
  levels.forEach((level, index) => {
    validateLevel(level, index);
    if (ids.has(level.id)) throw new Error(`Duplicate level id: ${level.id}`);
    ids.add(level.id);
  });
  return true;
}

validateLevels();

export function levelIndexById(id) {
  return LEVELS.findIndex(level => level.id === id);
}

export function faceNormalFor(face) {
  return normalFromFace(face);
}
