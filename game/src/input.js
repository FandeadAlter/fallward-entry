// FALLWARD — keyboard + mouse input: WASD, mouse-look with pointer lock,
// hotbar keys, and edge-triggered actions (flip, quake, restart, place,
// remove) the main loop consumes once per press.

import { HOTBAR } from './config.js';

export class Input {
  constructor(canvas, callbacks) {
    this.canvas = canvas;
    this.cb = callbacks; // {onFlip, onQuake, onRestart, onPlace, onRemove}
    this.forward = false;
    this.back = false;
    this.left = false;
    this.right = false;
    this.jump = false;
    this.lookDX = 0;
    this.lookDY = 0;
    this.locked = false;
    this.selected = 0; // hotbar index
    this.enabled = false; // only while playing
    this._wire();
  }

  _wire() {
    const canvas = this.canvas;
    document.addEventListener('keydown', (e) => {
      if (!this.enabled) return;
      switch (e.code) {
        case 'KeyW': case 'ArrowUp': this.forward = true; break;
        case 'KeyS': case 'ArrowDown': this.back = true; break;
        case 'KeyA': case 'ArrowLeft': this.left = true; break;
        case 'KeyD': case 'ArrowRight': this.right = true; break;
        case 'Space': this.jump = true; e.preventDefault(); break;
        case 'KeyG': if (!e.repeat) this.cb.onFlip(); break;
        case 'KeyQ': if (!e.repeat) this.cb.onQuake(); break;
        case 'KeyR': if (!e.repeat) this.cb.onRestart(); break;
        case 'KeyX': if (!e.repeat) this.cb.onRemove(); break;
        default: {
          const n = Number(e.key);
          if (n >= 1 && n <= HOTBAR.length) this.selected = n - 1;
        }
      }
    });
    document.addEventListener('keyup', (e) => {
      switch (e.code) {
        case 'KeyW': case 'ArrowUp': this.forward = false; break;
        case 'KeyS': case 'ArrowDown': this.back = false; break;
        case 'KeyA': case 'ArrowLeft': this.left = false; break;
        case 'KeyD': case 'ArrowRight': this.right = false; break;
        case 'Space': this.jump = false; break;
      }
    });
    document.addEventListener('mousemove', (e) => {
      if (!this.locked || !this.enabled) return;
      this.lookDX += e.movementX;
      this.lookDY += e.movementY;
    });
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === canvas;
    });
    canvas.addEventListener('click', () => {
      if (!this.enabled) return;
      if (!this.locked) canvas.requestPointerLock();
      else this.cb.onPlace();
    });
    canvas.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      if (this.enabled && this.locked) this.cb.onRemove();
    });
    // Mouse wheel cycles the hotbar.
    canvas.addEventListener('wheel', (e) => {
      if (!this.enabled) return;
      e.preventDefault();
      const n = HOTBAR.length;
      this.selected = (this.selected + (e.deltaY > 0 ? 1 : n - 1)) % n;
    }, { passive: false });
    // Losing the pointer (Esc) pauses look only; the game keeps running.
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.forward = this.back = this.left = this.right = this.jump = false;
      }
    });
  }

  get selectedType() {
    return HOTBAR[this.selected];
  }

  lock() {
    this.canvas.requestPointerLock();
  }

  unlock() {
    if (document.pointerLockElement) document.exitPointerLock();
  }
}
