import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import {
  CharacterController,
  createFallbackCharacter,
} from '../src/members/studentA/character.js';

async function loadRobot() {
  const buffer = readFileSync(new URL('../public/models/RobotExpressive.glb', import.meta.url));
  return new Promise((resolve, reject) => {
    new GLTFLoader().parse(
      buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength),
      '',
      resolve,
      reject,
    );
  });
}

test('the imported character is skinned and carries idle, walk and jump clips', async () => {
  const gltf = await loadRobot();
  const names = gltf.animations.map(clip => clip.name);
  for (const name of ['Idle', 'Walking', 'Jump']) assert.ok(names.includes(name), `missing ${name}`);
  const scene = new THREE.Scene();
  const character = new CharacterController({ gltf, scene });
  assert.ok(character.skinnedMeshes.length >= 1);
  assert.ok(character.meshes.length > character.skinnedMeshes.length);
  assert.equal(character.state, 'Idle');
  assert.ok(character.height > 1.5);
  assert.ok(character.root.children.length === 1);

  // Switching to walking uses animation-driven footstep events.
  let steps = 0;
  for (let i = 0; i < 90; i++) {
    if (character.update(1 / 60, { moving: true, airborne: false })) steps++;
  }
  assert.equal(character.state, 'Walking');
  assert.ok(steps >= 2, `expected at least two footsteps, got ${steps}`);

  character.update(1 / 60, { moving: true, airborne: true });
  assert.equal(character.state, 'Jump');
  character.update(1 / 60, { moving: false, airborne: false });
  assert.equal(character.state, 'Idle');
  character.reset();
  assert.equal(character.state, 'Idle');
  character.setSkeletonVisible(true);
});

test('the fallback character keeps the same controller surface', () => {
  const scene = new THREE.Scene();
  const fallback = createFallbackCharacter(scene);
  assert.equal(fallback.fallback, true);
  assert.ok(fallback.root instanceof THREE.Group);
  assert.equal(fallback.update(1 / 60, { moving: true, airborne: false }), false);
  fallback.reset();
  fallback.setSkeletonVisible(true);
});
