import * as THREE from 'three';
import { HALF, PLAYER_HEIGHT, PLAYER_RADIUS } from '../../core/constants.js';
import { signAlong, upAxisOf } from '../../core/faces.js';

const EPS = 1e-5;

/**
 * A box collider that follows the player's gravity frame.
 *
 * `feet` is always the centre of the surface the character is standing on.
 * Along the gravity normal the body occupies only the positive side of that
 * point (up to PLAYER_HEIGHT). In the two tangent directions it occupies a
 * square footprint of PLAYER_RADIUS. The box is axis aligned whenever the
 * grounded gravity normal is one of the six cube-face normals, which is the
 * only time collisions are evaluated.
 */
export function playerExtents(normal, radius = PLAYER_RADIUS, height = PLAYER_HEIGHT) {
  const upAxis = upAxisOf(normal);
  const sign = signAlong(normal, upAxis);
  const min = new THREE.Vector3(-radius, -radius, -radius);
  const max = new THREE.Vector3(radius, radius, radius);
  if (sign > 0) {
    min.setComponent(upAxis, 0);
    max.setComponent(upAxis, height);
  } else {
    min.setComponent(upAxis, -height);
    max.setComponent(upAxis, 0);
  }
  return { min, max, upAxis, sign };
}

export function playerBox(feet, normal, radius = PLAYER_RADIUS, height = PLAYER_HEIGHT) {
  const extents = playerExtents(normal, radius, height);
  return new THREE.Box3(
    feet.clone().add(extents.min),
    feet.clone().add(extents.max),
  );
}

function overlapsOtherAxes(playerMin, playerMax, cubeBox, axis) {
  for (let a = 0; a < 3; a++) {
    if (a === axis) continue;
    if (playerMax.getComponent(a) <= cubeBox.min.getComponent(a) + EPS) return false;
    if (playerMin.getComponent(a) >= cubeBox.max.getComponent(a) - EPS) return false;
  }
  return true;
}

/**
 * Sweeps the player box against every cube, one world axis at a time.
 *
 * Returns every contact that stopped (or exactly touched) the box. Contacts
 * include all cubes tied at the limiting distance, which is what makes
 * two-cube seams and corner contacts observable to callers and tests.
 */
export function sweepPlayer(feet, normal, delta, cubes, dimensions = {}) {
  const position = feet.clone();
  const contacts = [];
  const blocked = [0, 0, 0];
  const radius = dimensions.radius ?? PLAYER_RADIUS;
  const height = dimensions.height ?? PLAYER_HEIGHT;
  const extents = playerExtents(normal, radius, height);

  for (let axis = 0; axis < 3; axis++) {
    const amount = delta.getComponent(axis);
    if (Math.abs(amount) < 1e-12) continue;
    const direction = Math.sign(amount);
    const intended = Math.abs(amount);
    const min = position.clone().add(extents.min);
    const max = position.clone().add(extents.max);
    let allowed = intended;
    const hits = [];

    for (const cube of cubes) {
      if (!overlapsOtherAxes(min, max, cube.box, axis)) continue;

      const playerNear = min.getComponent(axis);
      const playerFar = max.getComponent(axis);
      const cubeNear = cube.box.min.getComponent(axis);
      const cubeFar = cube.box.max.getComponent(axis);
      let distance;

      if (direction > 0) {
        if (playerFar <= cubeNear + EPS) {
          distance = cubeNear - playerFar;
        } else if (playerNear < cubeFar - EPS) {
          // Already overlapping. Resolve at zero rather than tunnelling.
          distance = 0;
        } else {
          continue;
        }
      } else if (playerNear >= cubeFar - EPS) {
        distance = playerNear - cubeFar;
      } else if (playerFar > cubeNear + EPS) {
        distance = 0;
      } else {
        continue;
      }

      if (distance > intended + EPS) continue;
      hits.push({ cube, distance });
      if (distance < allowed) allowed = distance;
    }

    const moved = direction * Math.max(0, allowed);
    if (Math.abs(moved) < intended - EPS) blocked[axis] = intended - Math.abs(moved);
    position.setComponent(axis, position.getComponent(axis) + moved);

    for (const hit of hits) {
      if (hit.distance > allowed + 1e-4) continue;
      const faceNormal = new THREE.Vector3().setComponent(axis, -direction);
      contacts.push({
        cube: hit.cube,
        axis,
        direction,
        distance: hit.distance,
        faceNormal,
        point: position.clone(),
      });
    }
  }

  return { position, contacts, blocked };
}

/** Finds a cube face that can carry the feet at this point. */
export function findSupport(feet, normal, cubes, preferred = null) {
  const axis = upAxisOf(normal);
  const sign = signAlong(normal, axis);
  const candidates = [];
  for (const cube of cubes) {
    const plane = cube.center.getComponent(axis) + sign * HALF;
    if (Math.abs(feet.getComponent(axis) - plane) > 5e-4) continue;
    let inBounds = true;
    for (let a = 0; a < 3; a++) {
      if (a === axis) continue;
      if (Math.abs(feet.getComponent(a) - cube.center.getComponent(a)) > HALF + 5e-4) {
        inBounds = false;
        break;
      }
    }
    if (inBounds) candidates.push({ cube, axis, sign });
  }
  if (!candidates.length) return null;
  if (preferred) {
    const same = candidates.find(candidate => candidate.cube === preferred);
    if (same) return same;
  }
  // A point on a shared edge belongs to more than one cube. Choose the face
  // whose centre is nearest so the transition is stable frame to frame.
  candidates.sort((a, b) => {
    const da = Math.hypot(
      ...([0, 1, 2].filter(axisIndex => axisIndex !== axis)
        .map(axisIndex => feet.getComponent(axisIndex) - a.cube.center.getComponent(axisIndex))),
    );
    const db = Math.hypot(
      ...([0, 1, 2].filter(axisIndex => axisIndex !== axis)
        .map(axisIndex => feet.getComponent(axisIndex) - b.cube.center.getComponent(axisIndex))),
    );
    return da - db;
  });
  return candidates[0];
}

/** Describes which face edge the feet have crossed while walking. */
export function findEdgeExit(feet, support, normal) {
  const axisUp = upAxisOf(normal);
  let best = null;
  for (let axis = 0; axis < 3; axis++) {
    if (axis === axisUp) continue;
    const offset = feet.getComponent(axis) - support.center.getComponent(axis);
    const overshoot = Math.abs(offset) - HALF;
    if (overshoot <= 5e-4) continue;
    if (!best || overshoot > best.overshoot) {
      best = { axis, sign: Math.sign(offset), overshoot };
    }
  }
  return best;
}

/** A wall contact is any contact whose face normal is tangent to gravity. */
export function wallContacts(contacts, normal) {
  return contacts.filter(contact => Math.abs(contact.faceNormal.dot(normal)) < 0.5);
}

/** A landing contact is a contact on the face pointing against gravity. */
export function groundContacts(contacts, normal) {
  return contacts.filter(contact => contact.faceNormal.dot(normal) > 0.5);
}

export function ceilingContacts(contacts, normal) {
  return contacts.filter(contact => contact.faceNormal.dot(normal) < -0.5);
}

export { faceIsExposed } from '../../core/faces.js';

export function chooseWallContact(contacts, normal, delta) {
  const walls = wallContacts(contacts, normal);
  if (!walls.length) return null;
  walls.sort((a, b) => {
    const aIntent = Math.abs(delta.getComponent(a.axis));
    const bIntent = Math.abs(delta.getComponent(b.axis));
    if (Math.abs(aIntent - bIntent) > 1e-6) return bIntent - aIntent;
    return a.distance - b.distance;
  });
  return walls[0];
}

export { EPS };
