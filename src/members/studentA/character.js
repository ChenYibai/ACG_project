import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const ROBOT_SCALE = 0.42;
const WALK_SPEED_SCALE = 1.18;
const FADE = 0.18;
const JUMP_FADE = 0.1;

export function loadCharacter(url, onProgress) {
  return new Promise((resolve, reject) => {
    const loader = new GLTFLoader();
    loader.load(
      url,
      gltf => resolve(gltf),
      event => {
        if (onProgress && event.total) onProgress(event.loaded / event.total);
      },
      error => reject(error),
    );
  });
}

/**
 * Wraps the CC0 RobotExpressive glTF. The imported mesh is a skinned mesh
 * driven by an AnimationMixer; Idle/Walking/Jump are cross-faded by player
 * state. The parent group is the feet frame whose basis is owned by Player,
 * so the skeleton follows gravity changes without editing bone transforms.
 */
export class CharacterController {
  constructor({ gltf, scene }) {
    this.scene = scene;
    this.root = new THREE.Group();
    scene.add(this.root);

    this.model = gltf.scene;
    this.model.scale.setScalar(ROBOT_SCALE);
    this.model.rotation.y = Math.PI; // the asset faces +Z; gameplay forward is -Z

    this.model.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(this.model);
    this.model.position.y -= bounds.min.y;
    this.height = (bounds.max.y - bounds.min.y);
    this.root.add(this.model);

    this.meshes = [];
    this.skinnedMeshes = [];
    this.model.traverse(object => {
      if (!object.isMesh) return;
      this.meshes.push(object);
      if (object.isSkinnedMesh) {
        this.skinnedMeshes.push(object);
        object.frustumCulled = false;
      }
      object.castShadow = true;
      object.receiveShadow = true;
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      for (const material of materials) {
        if (material && 'envMapIntensity' in material) material.envMapIntensity = 0.85;
      }
    });

    this.mixer = new THREE.AnimationMixer(this.model);
    this.actions = {};
    for (const clip of gltf.animations) {
      const action = this.mixer.clipAction(clip);
      this.actions[clip.name] = action;
    }
    for (const name of ['Idle', 'Walking']) {
      if (this.actions[name]) {
        this.actions[name].setLoop(THREE.LoopRepeat, Infinity);
        this.actions[name].setEffectiveTimeScale(name === 'Walking' ? WALK_SPEED_SCALE : 1);
      }
    }
    if (this.actions.Jump) {
      this.actions.Jump.setLoop(THREE.LoopOnce, 1);
      this.actions.Jump.clampWhenFinished = true;
    }

    this.state = 'Idle';
    this.activeAction = this.actions.Idle || null;
    if (this.activeAction) {
      this.activeAction.setEffectiveWeight(1).play();
    }
    this.lastWalkPhase = 0;
    this.pendingFirstStep = false;

    this.skeletonHelper = new THREE.SkeletonHelper(this.model);
    this.skeletonHelper.visible = false;
    this.skeletonHelper.renderOrder = 20;
    scene.add(this.skeletonHelper);
  }

  fadeTo(name) {
    const next = this.actions[name];
    if (!next || next === this.activeAction) return;
    const previous = this.activeAction;
    const duration = name === 'Jump' ? JUMP_FADE : FADE;
    next.reset();
    next.setEffectiveWeight(1);
    next.setEffectiveTimeScale(name === 'Walking' ? WALK_SPEED_SCALE : 1);
    next.fadeIn(duration).play();
    if (previous) previous.fadeOut(duration);
    this.activeAction = next;
    this.state = name;
    if (name === 'Walking') {
      this.lastWalkPhase = 0;
      this.pendingFirstStep = true;
    }
  }

  update(dt, { moving, airborne }) {
    const target = airborne ? 'Jump' : moving ? 'Walking' : 'Idle';
    if (target !== this.state) this.fadeTo(target);

    const walking = this.state === 'Walking';
    const before = walking ? this.actions.Walking.time / this.actions.Walking.getClip().duration : 0;
    this.mixer.update(dt);

    let stepped = false;
    if (walking) {
      const action = this.actions.Walking;
      const after = (action.time / action.getClip().duration) % 1;
      if (this.pendingFirstStep) {
        stepped = true;
        this.pendingFirstStep = false;
      } else if (after < before) {
        stepped = true;
      } else if (before < 0.5 && after >= 0.5) {
        stepped = true;
      }
      this.lastWalkPhase = after;
    }
    return stepped;
  }

  reset() {
    this.mixer.stopAllAction();
    this.state = 'Idle';
    this.activeAction = this.actions.Idle || null;
    if (this.activeAction) {
      this.activeAction.reset().setEffectiveWeight(1).play();
    }
    this.lastWalkPhase = 0;
    this.pendingFirstStep = false;
  }

  dropMixer() {
    this.mixer?.stopAllAction();
  }

  setSkeletonVisible(visible) {
    if (this.skeletonHelper) this.skeletonHelper.visible = Boolean(visible);
  }
}

/**
 * Last-resort proxy if the glTF cannot be loaded. It keeps the game playable
 * (camera, collisions, audio and levels all still work), but it is clearly
 * marked as a fallback for the report and console.
 */
export function createFallbackCharacter(scene) {
  const root = new THREE.Group();
  scene.add(root);
  const coat = new THREE.MeshStandardMaterial({ color: 0xd36e4c, roughness: 0.8, envMapIntensity: 0.8 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x273f40, roughness: 0.85, envMapIntensity: 0.8 });
  const skin = new THREE.MeshStandardMaterial({ color: 0xf0cb9d, roughness: 0.9, envMapIntensity: 0.8 });
  const make = (geometry, material, x, y, z, parent = root) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };
  make(new THREE.BoxGeometry(0.55, 0.68, 0.32), coat, 0, 1.05, 0);
  make(new THREE.SphereGeometry(0.23, 16, 12), skin, 0, 1.62, 0);
  make(new THREE.BoxGeometry(0.48, 0.12, 0.45), dark, 0, 1.83, 0);
  make(new THREE.BoxGeometry(0.34, 0.25, 0.15), dark, 0, 1.1, 0.23);
  make(new THREE.BoxGeometry(0.28, 0.09, 0.05), dark, 0, 1.66, -0.22);

  const limb = (x, y, material, length, width) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, 0);
    root.add(pivot);
    make(new THREE.BoxGeometry(width, length, width), material, 0, -length / 2, 0, pivot);
    return pivot;
  };
  const leftArm = limb(-0.36, 1.32, coat, 0.55, 0.17);
  const rightArm = limb(0.36, 1.32, coat, 0.55, 0.17);
  const leftLeg = limb(-0.15, 0.72, dark, 0.7, 0.22);
  const rightLeg = limb(0.15, 0.72, dark, 0.7, 0.22);

  let phase = 0;
  return {
    root,
    height: 2,
    fallback: true,
    update(dt, { moving, airborne }) {
      if (moving && !airborne) phase += dt * 10;
      const swing = moving && !airborne ? Math.sin(phase) * 0.55 : 0;
      leftLeg.rotation.x = airborne ? -0.35 : swing;
      rightLeg.rotation.x = airborne ? 0.35 : -swing;
      leftArm.rotation.x = airborne ? -0.8 : -swing;
      rightArm.rotation.x = airborne ? -0.8 : swing;
      return false;
    },
    reset() {
      phase = 0;
      leftArm.rotation.x = 0;
      rightArm.rotation.x = 0;
      leftLeg.rotation.x = 0;
      rightLeg.rotation.x = 0;
    },
    setSkeletonVisible() {},
  };
}
