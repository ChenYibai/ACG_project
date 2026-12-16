import * as THREE from 'three';
import {
  CAMERA_DISTANCE,
  CAMERA_PITCH_MAX,
  CAMERA_PITCH_MIN,
  CAMERA_PITCH_START,
  GRAVITY,
  HALF,
  JUMP_SPEED,
  MOVE_SPEED,
  PLAYER_RADIUS,
  TURN_DURATION,
  TURN_OVERSHOOT_LIMIT,
} from './constants.js';
import { tangentUnitHeading } from './faces.js';
import {
  ceilingContacts,
  chooseWallContact,
  findEdgeExit,
  findSupport,
  groundContacts,
  sweepPlayer,
} from '../members/studentA/collision.js';

const LOOK_X = 0.0022;
const LOOK_Y = 0.002;
const RIGHT = new THREE.Vector3();
const WISH = new THREE.Vector3();

/**
 * Character movement, gravity and camera. The player state is a single feet
 * point plus the current frame (normal/heading). Keeping the feet explicit
 * makes jumps, landings and multi-cube support transfer simple to reason about.
 */
export class Player {
  constructor({ camera, scene, character, input, events = {} }) {
    this.camera = camera;
    this.scene = scene;
    this.character = character;
    this.input = input;
    this.events = events;

    this.cubes = [];
    this.worldBounds = new THREE.Box3();
    this.spawn = null;
    this.goalFace = null;
    this.goal = new THREE.Vector3();

    this.feet = new THREE.Vector3();
    this.normal = new THREE.Vector3(0, 1, 0);
    this.heading = new THREE.Vector3(0, 0, -1);
    this.pitch = CAMERA_PITCH_START;
    this.support = null;
    this.verticalSpeed = 0;
    this.airborne = false;
    this.falling = false;
    this.moving = false;
    this.transition = null;
    this.jumpQueued = false;

    this.basis = new THREE.Matrix4();
    this.characterRight = new THREE.Vector3();
    this.characterBack = new THREE.Vector3();
    this.cameraRay = new THREE.Raycaster();
  }

  setWorld(world) {
    this.cubes = world.cubes;
    this.worldBounds = world.worldBounds;
    this.spawn = world.spawn;
    this.goalFace = world.goalFace;
    this.goal.copy(world.goal);
    this.reset();
  }

  reset() {
    if (!this.spawn) return;
    this.normal.copy(this.spawn.normal);
    this.heading.copy(tangentUnitHeading(this.normal));
    this.feet.copy(this.spawn.position);
    this.pitch = CAMERA_PITCH_START;
    this.support = this.spawn.cube;
    this.verticalSpeed = 0;
    this.airborne = false;
    this.falling = false;
    this.moving = false;
    this.transition = null;
    this.jumpQueued = false;
    this.character?.reset?.();
    this.updateVisuals();
  }

  get grounded() {
    return !this.airborne && !this.transition;
  }

  startJump() {
    this.airborne = true;
    this.falling = false;
    this.verticalSpeed = JUMP_SPEED;
    this.jumpQueued = false;
    this.events.onJump?.();
  }

  beginTurn({ nextNormal, edge, wall, overshoot = 0, supportAfter, startFeet }) {
    const oldNormal = this.normal.clone();
    const rotationAxis = new THREE.Vector3().crossVectors(oldNormal, nextNormal).normalize();
    // A wall turn changes the body's half-width into a tangent along the old
    // "up" direction. Lifting by that radius keeps the box from intersecting
    // the platform whose edge the wall meets.
    const endFeet = edge.clone().addScaledVector(
      oldNormal,
      wall ? overshoot + PLAYER_RADIUS : -overshoot,
    );
    this.transition = {
      oldNormal,
      nextNormal: nextNormal.clone(),
      rotationAxis,
      oldHeading: this.heading.clone(),
      startFeet: (startFeet || this.feet).clone(),
      endFeet,
      edge: edge.clone(),
      elapsed: 0,
      overshoot,
      wall,
      supportAfter: supportAfter || this.support,
    };
    this.events.onTurnStart?.({ wall: Boolean(wall) });
  }

  beginWallTurn(contact, delta, sweep) {
    const axis = contact.axis;
    const edge = this.feet.clone();
    edge.setComponent(
      axis,
      contact.cube.center.getComponent(axis) + contact.faceNormal.getComponent(axis) * HALF,
    );
    this.beginTurn({
      nextNormal: contact.faceNormal.clone(),
      edge,
      wall: contact.cube,
      overshoot: Math.min(sweep.blocked[axis] || 0, TURN_OVERSHOOT_LIMIT),
      supportAfter: contact.cube,
      startFeet: this.feet.clone(),
    });
  }

  beginEdgeTurn(exit) {
    const nextNormal = new THREE.Vector3().setComponent(exit.axis, exit.sign);
    const edge = this.feet.clone();
    edge.setComponent(exit.axis, this.support.center.getComponent(exit.axis) + exit.sign * HALF);
    this.beginTurn({
      nextNormal,
      edge,
      wall: null,
      overshoot: Math.min(exit.overshoot, TURN_OVERSHOOT_LIMIT),
      supportAfter: this.support,
      startFeet: this.feet.clone(),
    });
  }

  advanceTransition(dt) {
    const t = this.transition;
    t.elapsed += dt;
    const f = Math.min(t.elapsed / TURN_DURATION, 1);
    const eased = f * f * (3 - 2 * f);
    const q = new THREE.Quaternion().setFromAxisAngle(t.rotationAxis, eased * Math.PI * 0.5);
    this.normal.copy(t.oldNormal).applyQuaternion(q);
    this.heading.copy(t.oldHeading).applyQuaternion(q);
    this.feet.copy(t.startFeet).lerp(t.endFeet, eased);
    if (f === 1) {
      this.normal.copy(t.nextNormal);
      this.heading.copy(t.oldHeading).applyQuaternion(
        new THREE.Quaternion().setFromAxisAngle(t.rotationAxis, Math.PI * 0.5),
      );
      this.feet.copy(t.endFeet);
      this.support = t.supportAfter;
      this.transition = null;
      this.events.onTurnEnd?.({ wall: Boolean(t.wall) });
      if (this.jumpQueued) {
        this.jumpQueued = false;
        this.startJump();
      }
    }
  }

  land(contacts, impact) {
    const support = findSupport(this.feet, this.normal, this.cubes, this.support)
      || (contacts[0] ? { cube: contacts[0].cube } : null);
    if (support) this.support = support.cube;
    this.airborne = false;
    this.falling = false;
    this.verticalSpeed = 0;
    this.events.onLand?.({ impact });
  }

  update(dt) {
    if (!this.spawn) return;
    if (this.input) this.applyLook();

    if (this.input?.consumeJump()) {
      if (this.transition) this.jumpQueued = true;
      else if (!this.airborne) this.startJump();
    }

    if (this.transition) {
      this.advanceTransition(dt);
    } else {
      const right = RIGHT.crossVectors(this.heading, this.normal).normalize();
      WISH.set(0, 0, 0);
      const keys = this.input?.keys ?? new Set();
      if (keys.has('KeyW') || keys.has('ArrowUp')) WISH.add(this.heading);
      if (keys.has('KeyS') || keys.has('ArrowDown')) WISH.sub(this.heading);
      if (keys.has('KeyD') || keys.has('ArrowRight')) WISH.add(right);
      if (keys.has('KeyA') || keys.has('ArrowLeft')) WISH.sub(right);
      this.moving = WISH.lengthSq() > 1e-8;
      const delta = this.moving
        ? WISH.normalize().multiplyScalar(MOVE_SPEED * dt)
        : new THREE.Vector3();
      if (this.airborne) {
        this.verticalSpeed -= GRAVITY * dt;
        delta.addScaledVector(this.normal, this.verticalSpeed * dt);
      }

      const sweep = sweepPlayer(this.feet, this.normal, delta, this.cubes);
      this.feet.copy(sweep.position);
      const ground = groundContacts(sweep.contacts, this.normal);
      const ceilings = ceilingContacts(sweep.contacts, this.normal);

      if (this.airborne) {
        if (ceilings.length && this.verticalSpeed > 0) this.verticalSpeed = 0;
        if (ground.length) {
          this.land(ground, Math.abs(this.verticalSpeed));
        } else {
          this.falling = true;
        }
      }

      if (!this.airborne) {
        this.falling = false;
        const wall = chooseWallContact(sweep.contacts, this.normal, delta);
        if (wall && wall.cube !== this.support) {
          this.beginWallTurn(wall, delta, sweep);
        } else {
          const support = findSupport(this.feet, this.normal, this.cubes, this.support);
          if (support) {
            this.support = support.cube;
          } else {
            const exit = findEdgeExit(this.feet, this.support, this.normal);
            if (exit) {
              this.beginEdgeTurn(exit);
            }
          }
        }
      }

      if (!this.worldBounds.containsPoint(this.feet)) {
        this.events.onFinish?.('lost');
      } else if (
        !this.airborne
        && !this.transition
        && this.support
        && this.support === this.goalFace.cube
        && this.normal.dot(this.goalFace.normal) > 0.99
        && this.feet.distanceTo(this.goal) < 0.9
      ) {
        this.events.onFinish?.('won');
      }
    }

    if (this.character) {
      const step = this.character.update(dt, {
        moving: this.moving,
        airborne: this.airborne,
      });
      if (step) this.events.onFootstep?.();
    }
    this.updateVisuals();
  }

  applyLook() {
    const mouse = this.input.consumeMouseDelta();
    if (!mouse || this.transition) return;
    if (mouse.x) this.heading.applyAxisAngle(this.normal, -mouse.x * LOOK_X).normalize();
    if (mouse.y) {
      this.pitch = THREE.MathUtils.clamp(
        this.pitch + mouse.y * LOOK_Y,
        CAMERA_PITCH_MIN,
        CAMERA_PITCH_MAX,
      );
    }
  }

  updateVisuals() {
    if (!this.spawn) return;
    if (this.character) {
      this.character.root.position.copy(this.feet);
      this.characterRight.crossVectors(this.heading, this.normal).normalize();
      this.characterBack.copy(this.heading).negate();
      this.basis.makeBasis(this.characterRight, this.normal, this.characterBack);
      this.character.root.quaternion.setFromRotationMatrix(this.basis);
    }
    this.updateCamera();
  }

  updateCamera() {
    const target = this.feet.clone().addScaledVector(this.normal, 1.15);
    const offset = this.heading.clone().multiplyScalar(-CAMERA_DISTANCE * Math.cos(this.pitch))
      .addScaledVector(this.normal, CAMERA_DISTANCE * Math.sin(this.pitch) + 1.1);
    this.cameraRay.set(target, offset.clone().normalize());
    this.cameraRay.far = offset.length();
    const hit = this.cameraRay.intersectObjects(this.cubes.map(cube => cube.mesh))[0];
    if (hit) offset.setLength(Math.max(0.2, hit.distance - 0.15));
    this.camera.position.copy(target).add(offset);
    this.camera.up.copy(this.normal);
    this.camera.lookAt(target);
  }

  updateIdle(dt) {
    this.character?.update(dt, { moving: false, airborne: false });
    this.updateVisuals();
  }
}
