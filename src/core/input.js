/**
 * Keyboard and pointer-lock input. Pointer lock is preferred for mouse look;
 * click-drag remains available as a fallback when a browser denies or does not
 * support pointer lock (useful for automated/clean-browser verification).
 */
export class Input {
  constructor({ domElement, onPause }) {
    this.domElement = domElement;
    this.onPause = onPause;
    this.keys = new Set();
    this.jumpQueued = false;
    this.mouseDelta = { x: 0, y: 0 };
    this.enabled = false;
    this.dragging = false;
    this.pointerLocked = false;
    this._bind();
  }

  _bind() {
    document.addEventListener('keydown', event => {
      if (!this.enabled) return;
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) {
        event.preventDefault();
      }
      if (event.code === 'Escape') {
        this.onPause?.();
        return;
      }
      if (event.code === 'Space') {
        if (!event.repeat) this.jumpQueued = true;
        return;
      }
      this.keys.add(event.code);
    });
    document.addEventListener('keyup', event => {
      this.keys.delete(event.code);
    });
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.jumpQueued = false;
      this.dragging = false;
      if (this.enabled) this.onPause?.();
    });
    document.addEventListener('pointerlockchange', () => {
      const wasLocked = this.pointerLocked;
      this.pointerLocked = document.pointerLockElement === this.domElement;
      if (wasLocked && !this.pointerLocked && this.enabled) this.onPause?.();
    });
    document.addEventListener('pointerlockerror', () => {
      this.pointerLocked = false;
    });
    document.addEventListener('mousemove', event => {
      if (!this.enabled) return;
      if (this.pointerLocked || this.dragging) {
        this.mouseDelta.x += event.movementX || 0;
        this.mouseDelta.y += event.movementY || 0;
      }
    });
    this.domElement.addEventListener('mousedown', () => {
      if (!this.enabled) return;
      this.dragging = true;
      if (!this.pointerLocked) this.requestPointerLock();
    });
    window.addEventListener('mouseup', () => {
      this.dragging = false;
    });
  }

  requestPointerLock() {
    if (document.pointerLockElement === this.domElement) return;
    try {
      const result = this.domElement.requestPointerLock?.();
      if (result?.catch) result.catch(() => {});
    } catch {
      // Pointer lock is optional; drag-to-look still works.
    }
  }

  exitPointerLock() {
    if (document.pointerLockElement === this.domElement) document.exitPointerLock();
  }

  enable({ lock = false } = {}) {
    this.enabled = true;
    this.keys.clear();
    this.jumpQueued = false;
    this.mouseDelta.x = 0;
    this.mouseDelta.y = 0;
    this.dragging = false;
    if (lock) this.requestPointerLock();
  }

  disable() {
    this.enabled = false;
    this.keys.clear();
    this.jumpQueued = false;
    this.mouseDelta.x = 0;
    this.mouseDelta.y = 0;
    this.dragging = false;
    this.exitPointerLock();
  }

  consumeJump() {
    if (!this.jumpQueued) return false;
    this.jumpQueued = false;
    return true;
  }

  consumeMouseDelta() {
    const delta = { x: this.mouseDelta.x, y: this.mouseDelta.y };
    this.mouseDelta.x = 0;
    this.mouseDelta.y = 0;
    return delta;
  }
}
