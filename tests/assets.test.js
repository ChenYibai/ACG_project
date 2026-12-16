import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';

test('the HDR environment is a Radiance RGBE panorama at 1k', () => {
  const path = new URL('../public/env/studio_small_08_1k.hdr', import.meta.url);
  const header = readFileSync(path).subarray(0, 200).toString('ascii');
  assert.ok(header.startsWith('#?RADIANCE'));
  assert.match(header, /FORMAT=32-bit_rle_rgbe/);
  assert.match(header, /-Y 512 \+X 1024/);
  assert.ok(statSync(path).size > 500_000);
});

test('the skinned glTF is a version 2 binary with skins and animations', () => {
  const path = new URL('../public/models/RobotExpressive.glb', import.meta.url);
  const data = readFileSync(path);
  assert.equal(data.subarray(0, 4).toString('ascii'), 'glTF');
  const version = data.readUInt32LE(4);
  assert.equal(version, 2);
  const jsonLength = data.readUInt32LE(12);
  const json = JSON.parse(data.subarray(20, 20 + jsonLength).toString('utf8'));
  assert.ok(json.skins.length >= 1);
  const names = json.animations.map(animation => animation.name);
  for (const name of ['Idle', 'Walking', 'Jump']) assert.ok(names.includes(name));
});

test('asset sources and licenses are documented', () => {
  const credits = readFileSync(new URL('../public/licenses/README.md', import.meta.url), 'utf8');
  assert.match(credits, /CC0 1\.0/);
  assert.match(credits, /studio_small_08/);
  assert.match(credits, /RobotExpressive/);
});
