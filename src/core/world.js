import * as THREE from 'three';
import { CUBE_SIZE, HALF, WORLD_MARGIN } from './constants.js';
import { faceLocation } from './faces.js';

function makeSurfaceTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const context = canvas.getContext('2d');
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, 256, 256);
  let seed = 19;
  for (let i = 0; i < 4200; i++) {
    seed = (seed * 16807) % 2147483647;
    const x = seed % 256;
    seed = (seed * 16807) % 2147483647;
    const y = seed % 256;
    context.fillStyle = i % 2 ? 'rgba(50,75,65,0.08)' : 'rgba(255,255,255,0.12)';
    context.fillRect(x, y, 2, 2);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/**
 * Builds one level's renderable world. All geometry is procedural: the cube
 * stone texture is a deterministic canvas, the grid is generated line segments,
 * and the beacon is primitive meshes plus one point light.
 */
export function createWorld(scene, level) {
  const objects = [];
  const geometries = new Set();
  const materials = new Set();
  const textures = new Set();
  const add = object => {
    scene.add(object);
    objects.push(object);
    return object;
  };
  const trackGeometry = geometry => {
    geometries.add(geometry);
    return geometry;
  };
  const trackMaterial = material => {
    materials.add(material);
    return material;
  };
  const trackTexture = texture => {
    textures.add(texture);
    return texture;
  };

  const surfaceTexture = trackTexture(makeSurfaceTexture());
  const cubeGeometry = trackGeometry(new THREE.BoxGeometry(CUBE_SIZE, CUBE_SIZE, CUBE_SIZE));
  const cubeMaterial = trackMaterial(new THREE.MeshStandardMaterial({
    color: 0x55766e,
    map: surfaceTexture,
    roughness: 0.86,
    envMapIntensity: 0.8,
  }));
  const edgeGeometry = trackGeometry(new THREE.EdgesGeometry(cubeGeometry));
  const edgeMaterial = trackMaterial(new THREE.LineBasicMaterial({
    color: 0xd6e8d5,
    transparent: true,
    opacity: 0.7,
  }));

  const cubes = level.layout.map(point => {
    const center = new THREE.Vector3(...point).multiplyScalar(CUBE_SIZE);
    const mesh = add(new THREE.Mesh(cubeGeometry, cubeMaterial));
    mesh.position.copy(center);
    mesh.receiveShadow = true;
    mesh.castShadow = true;
    const edges = add(new THREE.LineSegments(edgeGeometry, edgeMaterial));
    edges.position.copy(center);
    return {
      center,
      mesh,
      box: new THREE.Box3(center.clone().addScalar(-HALF), center.clone().addScalar(HALF)),
    };
  });

  // Fine grids on all six faces make the gravity rotation legible.
  const gridMaterial = trackMaterial(new THREE.LineBasicMaterial({
    color: 0xc2d8c8,
    transparent: true,
    opacity: 0.22,
  }));
  const gridPoints = [];
  for (let i = -1; i <= 1; i++) {
    gridPoints.push(new THREE.Vector3(i, HALF + 0.012, -HALF), new THREE.Vector3(i, HALF + 0.012, HALF));
    gridPoints.push(new THREE.Vector3(-HALF, HALF + 0.012, i), new THREE.Vector3(HALF, HALF + 0.012, i));
  }
  const gridGeometry = trackGeometry(new THREE.BufferGeometry().setFromPoints(gridPoints));
  const rotations = [
    [0, 0, 0], [Math.PI, 0, 0],
    [0, 0, Math.PI / 2], [0, 0, -Math.PI / 2],
    [Math.PI / 2, 0, 0], [-Math.PI / 2, 0, 0],
  ];
  for (const cube of cubes) {
    for (const rotation of rotations) {
      const grid = add(new THREE.LineSegments(gridGeometry, gridMaterial));
      grid.rotation.set(...rotation);
      grid.position.copy(cube.center);
    }
  }

  const spawn = faceLocation(cubes, level.spawn);
  const goalFace = faceLocation(cubes, level.beacon);
  const worldBounds = new THREE.Box3();
  for (const cube of cubes) worldBounds.union(cube.box);
  worldBounds.expandByScalar(WORLD_MARGIN);

  const beacon = add(new THREE.Group());
  beacon.position.copy(goalFace.position).addScaledVector(goalFace.normal, 0.03);
  beacon.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), goalFace.normal);

  const baseMaterial = trackMaterial(new THREE.MeshStandardMaterial({ color: 0x263f3b, roughness: 0.7 }));
  const gold = trackMaterial(new THREE.MeshStandardMaterial({
    color: 0xf4bd5f,
    emissive: 0xe99b32,
    emissiveIntensity: 0.65,
    metalness: 0.2,
    roughness: 0.35,
  }));
  const beamMaterial = trackMaterial(new THREE.MeshBasicMaterial({
    color: 0xffd17a,
    transparent: true,
    opacity: 0.12,
    side: THREE.DoubleSide,
    depthWrite: false,
  }));

  const baseGeometry = trackGeometry(new THREE.CylinderGeometry(0.75, 0.85, 0.12, 32));
  const base = new THREE.Mesh(baseGeometry, baseMaterial);
  base.position.y = 0.06;
  beacon.add(base);

  const ringGeometry = trackGeometry(new THREE.TorusGeometry(0.53, 0.055, 12, 48));
  const ring = new THREE.Mesh(ringGeometry, gold);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.15;
  beacon.add(ring);

  const crystalGeometry = trackGeometry(new THREE.OctahedronGeometry(0.32));
  const crystal = new THREE.Mesh(crystalGeometry, gold);
  crystal.position.y = 0.8;
  beacon.add(crystal);

  const beamGeometry = trackGeometry(new THREE.CylinderGeometry(0.04, 0.4, 3.5, 24, 1, true));
  const beam = new THREE.Mesh(beamGeometry, beamMaterial);
  beam.position.y = 1.9;
  beacon.add(beam);

  const beaconLight = new THREE.PointLight(0xffc46d, 12, 8);
  beaconLight.position.y = 1;
  beacon.add(beaconLight);

  const startMaterial = trackMaterial(new THREE.MeshBasicMaterial({
    color: 0xe5eee2,
    side: THREE.DoubleSide,
  }));
  const startGeometry = trackGeometry(new THREE.RingGeometry(0.5, 0.58, 32));
  const startDisc = add(new THREE.Mesh(startGeometry, startMaterial));
  startDisc.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), spawn.normal);
  startDisc.position.copy(spawn.position).addScaledVector(spawn.normal, 0.02);

  return {
    level,
    cubes,
    spawn,
    goalFace,
    goal: goalFace.position.clone(),
    worldBounds,
    beacon,
    crystal,
    ring,
    beaconLight,
    startDisc,
    update(time) {
      crystal.rotation.y = time * 0.9;
      crystal.position.y = 0.8 + Math.sin(time * 2) * 0.12;
      ring.rotation.z = time * 0.3;
      beaconLight.intensity = 10 + Math.sin(time * 2) * 2;
    },
    dispose() {
      for (const object of objects) scene.remove(object);
      for (const geometry of geometries) geometry.dispose();
      for (const material of materials) material.dispose();
      for (const texture of textures) texture.dispose();
      objects.length = 0;
      geometries.clear();
      materials.clear();
      textures.clear();
    },
  };
}
