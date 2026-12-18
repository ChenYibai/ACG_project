import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS, levelCubes, validateLevel, validateLevels } from '../src/members/studentB/levels.js';
import { faceLocation } from '../src/core/faces.js';

test('the four-level progression validates and has a unique ordered id set', () => {
  assert.equal(validateLevels(), true);
  assert.equal(LEVELS.length, 4);
  assert.equal(new Set(LEVELS.map(level => level.id)).size, LEVELS.length);
  assert.deepEqual(LEVELS.map(level => level.id), ['the-turn', 'concave', 'under', 'high-low']);
});

test('each spawn and beacon is an exposed face at the configured cube index', () => {
  for (const level of LEVELS) {
    const cubes = levelCubes(level);
    for (const config of [level.spawn, level.beacon]) {
      const face = faceLocation(cubes, config);
      assert.ok(face.position.distanceTo(face.cube.center) > 0);
      assert.equal(face.normal.length(), 1);
    }
  }
});

test('overlapping cubes and hidden spawn/beacon faces are rejected', () => {
  const overlapping = {
    id: 'overlap',
    name: 'OVERLAP',
    layout: [[0, 0, 0], [0, 0, 0]],
    spawn: { cube: 0, face: '+y' },
    beacon: { cube: 0, face: '-y' },
  };
  assert.throws(() => validateLevel(overlapping), /overlapping cubes/);

  const hiddenFace = {
    id: 'hidden',
    name: 'HIDDEN',
    layout: [[0, 0, 0], [1, 0, 0]],
    spawn: { cube: 0, face: '+x' },
    beacon: { cube: 0, face: '+y' },
  };
  assert.throws(() => validateLevel(hiddenFace), /spawn face is not exposed/);
});

test('the current progression preserves the edited gravity targets and high-low setup', () => {
  assert.equal(LEVELS[1].beacon.face, '-x');
  assert.equal(LEVELS[2].beacon.face, '+y');
  assert.equal(LEVELS[3].beacon.face, '-y');
  assert.deepEqual(LEVELS[3].layout.slice(0, 2), [[0, 1, 0], [0, 1, 3]]);
  assert.deepEqual(LEVELS[3].spawn, { cube: 0, face: '+y' });
});
