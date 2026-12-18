// Shared gameplay constants. Distances are in world units.
export const CUBE_SIZE = 2;
export const HALF = CUBE_SIZE / 2;
export const WORLD_MARGIN = 8;

export const FACE_NORMALS = Object.freeze({
  '+x': [1, 0, 0],
  '-x': [-1, 0, 0],
  '+y': [0, 1, 0],
  '-y': [0, -1, 0],
  '+z': [0, 0, 1],
  '-z': [0, 0, -1],
});

export const MOVE_SPEED = 3.2;
export const GRAVITY = 15;
export const JUMP_SPEED = 8.4;
export const TURN_DURATION = 0.42;
export const TURN_OVERSHOOT_LIMIT = 0.1;

// The skinned character is scaled to roughly two metres. The collider is a
// deliberately smaller torso-sized box so wide arms do not make narrow routes
// unplayable; it still gives the old point collider real thickness and height.
export const PLAYER_RADIUS = 0.36;
export const PLAYER_HEIGHT = 1.95;

export const CAMERA_DISTANCE = 4.4;
export const CAMERA_PITCH_MIN = -0.2;
export const CAMERA_PITCH_MAX = 1.15;
export const CAMERA_PITCH_START = 0.22;
