import * as THREE from 'three';
import './style.css';

const viewport = document.querySelector('#viewport');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
viewport.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9ab7b0);
scene.fog = new THREE.Fog(0x9ab7b0, 28, 85);
const camera = new THREE.PerspectiveCamera(66, innerWidth / innerHeight, 0.05, 150);
scene.add(new THREE.HemisphereLight(0xeaf4e5, 0x506b69, 2.2));
const sun = new THREE.DirectionalLight(0xffe7bb, 2.8);
sun.position.set(12, 22, 14); sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20, near: 1, far: 60 });
sun.shadow.normalBias = 0.03; scene.add(sun);

// The six faces share the same half extent, so an edge crossing is a 90-degree rotation around that edge.
const CUBE_SIZE = 4, HALF = CUBE_SIZE / 2, WORLD_MARGIN = 8;
// Cube centers in world coordinates. Cubes may touch or be separated.
const CUBE_LAYOUT = [[0, 0, 0], [0, 0, -1], [1, 0, -1]];
const SPAWN = { cube: 0, face: '+y' };
const BEACON = { cube: 2, face: '-z' };
const FACE_NORMALS = { '+x': [1, 0, 0], '-x': [-1, 0, 0], '+y': [0, 1, 0], '-y': [0, -1, 0], '+z': [0, 0, 1], '-z': [0, 0, -1] };
const textureCanvas = document.createElement('canvas');
textureCanvas.width = textureCanvas.height = 256;
const textureContext = textureCanvas.getContext('2d');
textureContext.fillStyle = '#ffffff'; textureContext.fillRect(0, 0, 256, 256);
// Deterministic flecks give the stone a subtle texture without external assets.
let seed = 19;
for (let i = 0; i < 4200; i++) {
  seed = (seed * 16807) % 2147483647; const x = seed % 256;
  seed = (seed * 16807) % 2147483647; const y = seed % 256;
  textureContext.fillStyle = i % 2 ? 'rgba(50,75,65,0.08)' : 'rgba(255,255,255,0.12)';
  textureContext.fillRect(x, y, 2, 2);
}
const surfaceTexture = new THREE.CanvasTexture(textureCanvas);
surfaceTexture.colorSpace = THREE.SRGBColorSpace;
const cubeGeometry = new THREE.BoxGeometry(CUBE_SIZE, CUBE_SIZE, CUBE_SIZE);
const cubeMaterial = new THREE.MeshStandardMaterial({ color: 0x55766e, map: surfaceTexture, roughness: 0.86 });
const cubes = CUBE_LAYOUT.map(position => {
  const center = (new THREE.Vector3(...position)).multiplyScalar(CUBE_SIZE);
  const mesh = new THREE.Mesh(cubeGeometry, cubeMaterial);
  mesh.position.copy(center); mesh.receiveShadow = true; mesh.castShadow = true; scene.add(mesh);
  const edges = new THREE.LineSegments(new THREE.EdgesGeometry(cubeGeometry), new THREE.LineBasicMaterial({ color: 0xd6e8d5, transparent: true, opacity: 0.7 }));
  edges.position.copy(center); scene.add(edges);
  return { center, mesh, box: new THREE.Box3(center.clone().addScalar(-HALF), center.clone().addScalar(HALF)) };
});
function faceLocation(config) {
  if (!cubes[config.cube] || !Object.hasOwn(FACE_NORMALS, config.face)) throw new Error(`Invalid cube or face: ${JSON.stringify(config)}`);
  const normal = new THREE.Vector3(...FACE_NORMALS[config.face]);
  return { cube: cubes[config.cube], normal, position: cubes[config.cube].center.clone().addScaledVector(normal, HALF) };
}
const spawn = faceLocation(SPAWN), goalFace = faceLocation(BEACON);
const worldBounds = new THREE.Box3();
for (const cube of cubes) worldBounds.union(cube.box);
worldBounds.expandByScalar(WORLD_MARGIN);

// A fine grid gives each face scale and makes rotation over the edge easy to perceive.
const gridMaterial = new THREE.LineBasicMaterial({ color: 0xc2d8c8, transparent: true, opacity: 0.22 });
const gridPoints = [];
for (let i = -1; i <= 1; i++) {
  gridPoints.push(new THREE.Vector3(i, HALF + 0.012, -HALF), new THREE.Vector3(i, HALF + 0.012, HALF));
  gridPoints.push(new THREE.Vector3(-HALF, HALF + 0.012, i), new THREE.Vector3(HALF, HALF + 0.012, i));
}
const gridGeometry = new THREE.BufferGeometry().setFromPoints(gridPoints);
for (const cube of cubes) for (const rotation of [[0,0,0],[Math.PI,0,0],[0,0,Math.PI/2],[0,0,-Math.PI/2],[Math.PI/2,0,0],[-Math.PI/2,0,0]]) {
  const grid = new THREE.LineSegments(gridGeometry, gridMaterial); grid.rotation.set(...rotation); grid.position.copy(cube.center); scene.add(grid);
}

const goal = goalFace.position;
const beacon = new THREE.Group(); beacon.position.copy(goal).addScaledVector(goalFace.normal, 0.03);
beacon.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), goalFace.normal); scene.add(beacon);
const gold = new THREE.MeshStandardMaterial({ color: 0xf4bd5f, emissive: 0xe99b32, emissiveIntensity: 0.65, metalness: 0.2, roughness: 0.35 });
const base = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.85, 0.12, 32), new THREE.MeshStandardMaterial({ color: 0x263f3b, roughness: 0.7 })); base.position.y = 0.06; beacon.add(base);
const ring = new THREE.Mesh(new THREE.TorusGeometry(0.53, 0.055, 12, 48), gold); ring.rotation.x = Math.PI / 2; ring.position.y = 0.15; beacon.add(ring);
const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.32), gold); crystal.position.y = 0.8; beacon.add(crystal);
const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.4, 3.5, 24, 1, true), new THREE.MeshBasicMaterial({ color: 0xffd17a, transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false })); beam.position.y = 1.9; beacon.add(beam);
const beaconLight = new THREE.PointLight(0xffc46d, 12, 8); beaconLight.position.y = 1; beacon.add(beaconLight);

const startDisc = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.58, 32), new THREE.MeshBasicMaterial({ color: 0xe5eee2, side: THREE.DoubleSide }));
startDisc.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), spawn.normal);
startDisc.position.copy(spawn.position).addScaledVector(spawn.normal, 0.02); scene.add(startDisc);

// Local +Y is up and local -Z is forward. Limbs pivot at their shoulders and hips.
const character = new THREE.Group(); scene.add(character);
const coat = new THREE.MeshStandardMaterial({ color: 0xd36e4c, roughness: 0.8 });
const dark = new THREE.MeshStandardMaterial({ color: 0x273f40, roughness: 0.85 });
const skin = new THREE.MeshStandardMaterial({ color: 0xf0cb9d, roughness: 0.9 });
function part(geometry, material, parent, x, y, z) {
  const mesh = new THREE.Mesh(geometry, material); mesh.position.set(x, y, z); mesh.castShadow = true; parent.add(mesh); return mesh;
}
part(new THREE.BoxGeometry(0.55, 0.68, 0.32), coat, character, 0, 1.05, 0);
part(new THREE.SphereGeometry(0.23, 16, 12), skin, character, 0, 1.62, 0);
part(new THREE.BoxGeometry(0.48, 0.12, 0.45), dark, character, 0, 1.83, 0);
part(new THREE.BoxGeometry(0.34, 0.25, 0.15), dark, character, 0, 1.1, 0.23);
function limb(x, y, material, length, width) {
  const pivot = new THREE.Group(); pivot.position.set(x, y, 0); character.add(pivot);
  part(new THREE.BoxGeometry(width, length, width), material, pivot, 0, -length / 2, 0);
  return pivot;
}
const leftArm = limb(-0.36, 1.32, coat, 0.55, 0.17), rightArm = limb(0.36, 1.32, coat, 0.55, 0.17);
const leftLeg = limb(-0.15, 0.72, dark, 0.7, 0.22), rightLeg = limb(0.15, 0.72, dark, 0.7, 0.22);
const basis = new THREE.Matrix4(), characterRight = new THREE.Vector3(), characterBack = new THREE.Vector3();
const cameraRay = new THREE.Raycaster();
let surface, normal, heading, height, verticalSpeed, pitch, airborne, falling, support, jumpQueued = false, walkTime = 0, moving = false, state = 'start', transition = null;
const keys = new Set();
const up = new THREE.Vector3(), forward = new THREE.Vector3(), right = new THREE.Vector3();
const overlay = document.querySelector('#overlay'), startPanel = document.querySelector('#start-panel'), endPanel = document.querySelector('#end-panel'), losePanel = document.querySelector('#lose-panel');
const hud = document.querySelector('#hud'), crosshair = document.querySelector('#crosshair'), hint = document.querySelector('#hint');
function reset() {
  support = spawn.cube; surface = spawn.position.clone(); normal = spawn.normal.clone();
  heading = new THREE.Vector3(0, 0, -1).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), normal));
  height = 0; verticalSpeed = 0; pitch = 0.22; airborne = false; falling = false; moving = false; jumpQueued = false; transition = null; keys.clear();
  updateCamera();
}
function updateCamera() {
  const feet = surface.clone().addScaledVector(normal, height);
  character.position.copy(feet);
  characterRight.crossVectors(heading, normal).normalize(); characterBack.copy(heading).negate();
  basis.makeBasis(characterRight, normal, characterBack); character.quaternion.setFromRotationMatrix(basis);
  const target = feet.clone().addScaledVector(normal, 1.15);
  const offset = heading.clone().multiplyScalar(-4.4 * Math.cos(pitch)).addScaledVector(normal, 4.4 * Math.sin(pitch) + 1.1);
  cameraRay.set(target, offset.clone().normalize()); cameraRay.far = offset.length();
  const hit = cameraRay.intersectObjects(cubes.map(c => c.mesh))[0];
  if (hit) offset.setLength(Math.max(0.2, hit.distance - 0.15));
  camera.position.copy(target).add(offset); camera.up.copy(normal); camera.lookAt(target);
}
function start() {
  reset(); state = 'playing'; overlay.hidden = true; hud.hidden = false; crosshair.hidden = false; hint.hidden = false; document.querySelector('#restart').hidden = true;
  renderer.domElement.requestPointerLock();
}
function pause() {
  if (state !== 'playing') return;
  state = 'paused'; keys.clear(); jumpQueued = false; overlay.hidden = false; startPanel.hidden = false; endPanel.hidden = true; losePanel.hidden = true;
  document.querySelector('#restart').hidden = false;
  document.querySelector('#start').innerHTML = 'RESUME LEVEL <span>→</span>';
}
function resumeOrStart() {
  if (state === 'paused') { state = 'playing'; overlay.hidden = true; renderer.domElement.requestPointerLock(); }
  else { document.querySelector('#start').innerHTML = 'BEGIN LEVEL <span>→</span>'; start(); }
}
document.querySelector('#start').addEventListener('click', resumeOrStart);
document.querySelector('#again').addEventListener('click', start);
document.querySelector('#retry').addEventListener('click', start);
document.querySelector('#restart').addEventListener('click', start);
document.addEventListener('pointerlockchange', () => { if (document.pointerLockElement !== renderer.domElement && state === 'playing') pause(); });
document.addEventListener('mousemove', e => {
  if (state !== 'playing' || document.pointerLockElement !== renderer.domElement || transition) return;
  heading.applyAxisAngle(normal, -e.movementX * 0.0022).normalize(); pitch = THREE.MathUtils.clamp(pitch + e.movementY * 0.002, -0.2, 1.15);
});
document.addEventListener('keydown', e => {
  if (['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code)) e.preventDefault();
  keys.add(e.code);
  if (e.code === 'Space' && !e.repeat && state === 'playing' && !airborne) {
    if (transition) jumpQueued = true;
    else { verticalSpeed = 5.8; airborne = true; }
  }
});
document.addEventListener('keyup', e => keys.delete(e.code));
window.addEventListener('blur', () => { keys.clear(); if (state === 'playing') { document.exitPointerLock(); pause(); } });

function beginTurn(axis, sign, overshoot, wall = null) {
  const oldNormal = normal.clone();
  const nextNormal = new THREE.Vector3().setComponent(axis, wall ? -sign : sign);
  const edge = surface.clone().setComponent(axis, wall ? wall.center.getComponent(axis) - sign * HALF : support.center.getComponent(axis) + sign * HALF);
  const rotationAxis = new THREE.Vector3().crossVectors(oldNormal, nextNormal).normalize();
  transition = { edge, oldNormal, nextNormal, rotationAxis, oldHeading: heading.clone(), elapsed: 0, overshoot, wall };
  surface.copy(edge);
}
// Sweep the feet (or a point above them for walls) along each world axis.
// Axis-aligned cubes and small frame steps let us resolve contacts without tunneling.
function moveWithCollisions(feet, delta) {
  let landed = null, wall = null;
  for (let axis = 0; axis < 3; axis++) {
    const amount = delta.getComponent(axis);
    if (!amount) continue;
    const alongGravity = Math.abs(normal.getComponent(axis)) > 0.5;
    let allowed = amount;
    for (const cube of cubes) {
      const sample = feet.clone().addScaledVector(normal, alongGravity ? 0 : 0.4);
      if (![0, 1, 2].every(a => a === axis || (alongGravity && amount * normal.getComponent(axis) < 0
        ? sample.getComponent(a) >= cube.box.min.getComponent(a) - 1e-5 && sample.getComponent(a) <= cube.box.max.getComponent(a) + 1e-5
        : sample.getComponent(a) > cube.box.min.getComponent(a) + 1e-5 && sample.getComponent(a) < cube.box.max.getComponent(a) - 1e-5))) continue;
      const boundary = amount > 0 ? cube.box.min.getComponent(axis) : cube.box.max.getComponent(axis);
      const distance = boundary - sample.getComponent(axis);
      if ((amount > 0 && distance >= -1e-5 && distance < allowed) || (amount < 0 && distance <= 1e-5 && distance > allowed)) {
        allowed = distance;
        if (alongGravity && amount * normal.getComponent(axis) < 0) landed = cube;
        if (!alongGravity) wall = { cube, axis, sign: Math.sign(amount), overshoot: Math.abs(amount - distance) };
      }
    }
    feet.setComponent(axis, feet.getComponent(axis) + allowed);
    if (alongGravity && allowed !== amount) verticalSpeed = 0;
  }
  return { landed, wall };
}
function supports(point, cube) {
  const axis = [0, 1, 2].find(a => Math.abs(normal.getComponent(a)) > 0.5);
  const plane = cube.center.getComponent(axis) + normal.getComponent(axis) * HALF;
  return Math.abs(point.getComponent(axis) - plane) < 0.001 &&
    [0, 1, 2].every(a => a === axis || Math.abs(point.getComponent(a) - cube.center.getComponent(a)) <= HALF + 1e-6);
}
function update(dt) {
  if (state !== 'playing') return;
  if (transition) {
    const t = transition; t.elapsed += dt;
    const f = Math.min(t.elapsed / 0.42, 1); const eased = f * f * (3 - 2 * f);
    const q = new THREE.Quaternion().setFromAxisAngle(t.rotationAxis, eased * Math.PI / 2);
    normal.copy(t.oldNormal).applyQuaternion(q); heading.copy(t.oldHeading).applyQuaternion(q);
    surface.copy(t.edge);
    if (f === 1) {
      normal.copy(t.nextNormal); surface.addScaledVector(t.oldNormal, t.wall ? t.overshoot : -t.overshoot);
      if (t.wall) support = t.wall;
      transition = null;
      if (jumpQueued) { jumpQueued = false; verticalSpeed = 5.8; airborne = true; }
    }
  } else {
    right.crossVectors(heading, normal).normalize();
    const move = new THREE.Vector3();
    if (keys.has('KeyW') || keys.has('ArrowUp')) move.add(heading);
    if (keys.has('KeyS') || keys.has('ArrowDown')) move.sub(heading);
    if (keys.has('KeyD') || keys.has('ArrowRight')) move.add(right);
    if (keys.has('KeyA') || keys.has('ArrowLeft')) move.sub(right);
    moving = move.lengthSq() > 0;
    const feet = surface.clone().addScaledVector(normal, height);
    const delta = moving ? move.normalize().multiplyScalar(3.2 * dt) : new THREE.Vector3();
    if (airborne) { verticalSpeed -= 15 * dt; delta.addScaledVector(normal, verticalSpeed * dt); }
    const { landed, wall } = moveWithCollisions(feet, delta);
    if (landed) { support = landed; airborne = false; falling = false; height = 0; surface.copy(feet); }
    else if (airborne) { height = feet.clone().sub(surface).dot(normal); surface.copy(feet).addScaledVector(normal, -height); }
    else surface.copy(feet);
    if (airborne) falling = !cubes.some(c => supports(surface, c));
    if (!airborne) support = cubes.find(c => supports(surface, c)) || support;
    if (!airborne && wall && !supports(surface, wall.cube)) beginTurn(wall.axis, wall.sign, wall.overshoot, wall.cube);
    for (let axis = 0; axis < 3; axis++) {
      if (airborne || transition) break;
      if (Math.abs(normal.getComponent(axis)) > 0.5) continue;
      const value = surface.getComponent(axis) - support.center.getComponent(axis);
      if (Math.abs(value) > HALF) { beginTurn(axis, Math.sign(value), Math.min(Math.abs(value) - HALF, 0.1)); break; }
    }
    if (!worldBounds.containsPoint(feet)) {
      finish('lost');
    } else if (!falling && normal.dot(goalFace.normal) > 0.99 && surface.distanceTo(goal) < 0.9 && height < 1) {
      finish('won');
    }
  }
  if (moving && !airborne) walkTime += dt * 10;
  const swing = moving && !airborne ? Math.sin(walkTime) * 0.55 : 0;
  leftLeg.rotation.x = airborne ? -0.35 : swing; rightLeg.rotation.x = airborne ? 0.35 : -swing;
  leftArm.rotation.x = airborne ? -0.8 : -swing; rightArm.rotation.x = airborne ? -0.8 : swing;
  updateCamera();
}
function finish(result) {
  state = result; document.exitPointerLock(); overlay.hidden = false; startPanel.hidden = true;
  endPanel.hidden = result !== 'won'; losePanel.hidden = result !== 'lost';
  hud.hidden = true; crosshair.hidden = true; hint.hidden = true;
}
reset();
const clock = new THREE.Clock();
function animate() {
  requestAnimationFrame(animate); const dt = Math.min(clock.getDelta(), 0.05); const time = clock.elapsedTime;
  crystal.rotation.y = time * 0.9; crystal.position.y = 0.8 + Math.sin(time * 2) * 0.12; ring.rotation.z = time * 0.3;
  beaconLight.intensity = 10 + Math.sin(time * 2) * 2;
  update(dt); renderer.render(scene, camera);
}
animate();
window.addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });
