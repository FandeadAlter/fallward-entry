// FALLWARD — the first-person player: WASD + mouse-look, gravity flip with
// a 180-degree camera roll, tether drain, and voxel collision.
// `pos` is the centre of the player's AABB; `dir` is +1 under normal
// gravity and -1 while flipped (support is then the cell above the head).

import { CFG } from './config.js';

export class Player {
  constructor(world) {
    this.world = world;
    this.reset();
  }

  reset() {
    this.pos = { x: 0.5, y: CFG.homeTopY + 1.9, z: 7.5 };
    this.vel = { x: 0, y: 0, z: 0 };
    this.yaw = Math.PI; // facing the home island's centre
    this.pitch = 0;
    this.roll = 0;
    this.flip = false;
    this.dir = 1;
    this.tether = CFG.tetherMax;
    this.onGround = false;
    this.dead = false;
    this.fellOut = false;
    this.tetherOut = false;
  }

  get eye() {
    return {
      x: this.pos.x,
      y: this.pos.y + 0.72 * this.dir,
      z: this.pos.z,
    };
  }

  // Unit look direction in world space. Pitch is head-relative, so it
  // inverts when the player is upside down.
  get lookDir() {
    const cp = Math.cos(this.pitch);
    return {
      x: -Math.sin(this.yaw) * cp,
      y: Math.sin(this.pitch) * this.dir,
      z: -Math.cos(this.yaw) * cp,
    };
  }

  flipGravity() {
    if (this.dead) return;
    this.flip = !this.flip;
    this.dir = this.flip ? -1 : 1;
    this.vel.y = -this.vel.y * 0.4;
  }

  update(dt, input) {
    if (this.dead) return;
    // Camera roll eases toward 0 (normal) or PI (flipped).
    const targetRoll = this.flip ? Math.PI : 0;
    const rate = Math.PI / CFG.flipRollTime;
    if (this.roll < targetRoll) this.roll = Math.min(targetRoll, this.roll + rate * dt);
    if (this.roll > targetRoll) this.roll = Math.max(targetRoll, this.roll - rate * dt);

    // Mouse look.
    this.yaw -= input.lookDX * 0.0026;
    this.pitch -= input.lookDY * 0.0026 * this.dir;
    const lim = 1.45;
    if (this.pitch > lim) this.pitch = lim;
    if (this.pitch < -lim) this.pitch = -lim;
    input.lookDX = 0;
    input.lookDY = 0;

    // WASD in yaw space; W always walks toward what the screen shows ahead.
    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);
    let mx = 0; let mz = 0;
    if (input.forward) { mx += -sin; mz += -cos; }
    if (input.back) { mx += sin; mz += cos; }
    if (input.left) { mx += -cos; mz += sin; }
    if (input.right) { mx += cos; mz += -sin; }
    const len = Math.hypot(mx, mz);
    if (len > 0) {
      mx /= len; mz /= len;
      this.vel.x += mx * CFG.accel * dt;
      this.vel.z += mz * CFG.accel * dt;
    }
    // Friction on the ground, light drag in the air.
    const fr = this.onGround ? CFG.friction : 1.2;
    this.vel.x -= this.vel.x * Math.min(1, fr * dt);
    this.vel.z -= this.vel.z * Math.min(1, fr * dt);
    const hSpeed = Math.hypot(this.vel.x, this.vel.z);
    if (hSpeed > CFG.walkSpeed) {
      this.vel.x *= CFG.walkSpeed / hSpeed;
      this.vel.z *= CFG.walkSpeed / hSpeed;
    }

    // Gravity pulls along -dir.
    this.vel.y -= this.dir * CFG.gravity * dt;
    if (this.vel.y > CFG.terminal) this.vel.y = CFG.terminal;
    if (this.vel.y < -CFG.terminal) this.vel.y = -CFG.terminal;

    // Jump pushes against gravity, from solid ground only.
    if (input.jump && this.onGround) {
      this.vel.y = -this.dir * CFG.jumpSpeed;
      this.onGround = false;
    }

    this.moveAxis(dt, 'x');
    this.moveAxis(dt, 'z');
    this.moveAxis(dt, 'y');

    // Tether: drains while flipped (faster airborne), refills on solid
    // ground under normal gravity.
    if (this.flip) {
      const drain = this.onGround ? CFG.tetherDrainFlip : CFG.tetherDrainAir;
      this.tether -= drain * dt;
    } else if (this.onGround) {
      this.tether += CFG.tetherRefill * dt;
    }
    if (this.tether < 0) this.tether = 0;
    if (this.tether > CFG.tetherMax) this.tether = CFG.tetherMax;
    if (this.tether <= 0 && this.flip) {
      this.dead = true;
      this.tetherOut = true;
    }

    // Fell out of the world.
    if (this.pos.y < CFG.worldKillY || this.pos.y > CFG.worldKillTopY) {
      this.dead = true;
      this.fellOut = true;
    }
  }

  // Move one axis and clamp against solid voxels (AABB vs grid).
  moveAxis(dt, axis) {
    const half = CFG.playerHalf;
    const hh = CFG.playerHeight / 2;
    const p = this.pos;
    if (axis === 'x') p.x += this.vel.x * dt;
    if (axis === 'y') p.y += this.vel.y * dt;
    if (axis === 'z') p.z += this.vel.z * dt;
    // Inset the box by an epsilon: a face exactly touching a block's face
    // (feet at y=1.0 on a block top) must not count as overlapping it —
    // floating point makes 1.9 - 0.9 land just under 1.0, and without the
    // inset the ground block would shove the player sideways off the island.
    const e = 0.001;
    const minX = Math.floor(p.x - half + e); const maxX = Math.floor(p.x + half - e);
    const minY = Math.floor(p.y - hh + e); const maxY = Math.floor(p.y + hh - e);
    const minZ = Math.floor(p.z - half + e); const maxZ = Math.floor(p.z + half - e);
    for (let x = minX; x <= maxX; x++) {
      for (let y = minY; y <= maxY; y++) {
        for (let z = minZ; z <= maxZ; z++) {
          if (!this.world.isSolid(x, y, z)) continue;
          if (axis === 'x') {
            p.x = this.vel.x > 0 ? x - half - 0.001 : x + 1 + half + 0.001;
            this.vel.x = 0;
          } else if (axis === 'z') {
            p.z = this.vel.z > 0 ? z - half - 0.001 : z + 1 + half + 0.001;
            this.vel.z = 0;
          } else {
            if (this.vel.y > 0) {
              p.y = y - hh - 0.001;
              if (this.dir === -1) this.onGround = true;
              else this.onGround = false; // bumped the ceiling, now airborne
            } else {
              p.y = y + 1 + hh + 0.001;
              if (this.dir === 1) this.onGround = true;
              else this.onGround = false; // bumped the floor above, airborne
            }
            // Bounce pad under the feet (on the gravity side).
            const padY = this.dir === 1 ? y : y;
            if (this.world.get(x, padY, z) === 'bounce' && Math.abs(this.vel.y) > 1) {
              this.vel.y = -this.dir * CFG.bouncePower;
              this.onGround = false;
            } else {
              this.vel.y = 0;
            }
          }
          return;
        }
      }
    }
    if (axis === 'y') {
      // No contact this step: airborne unless a ground probe says otherwise.
      this.onGround = this.groundProbe();
    }
  }

  // Is there solid ground on the gravity side of the player right now?
  groundProbe() {
    const half = CFG.playerHalf;
    const hh = CFG.playerHeight / 2;
    const y = this.dir === 1
      ? Math.floor(this.pos.y - hh - 0.05)
      : Math.floor(this.pos.y + hh + 0.05);
    for (const dx of [-half, 0, half]) {
      for (const dz of [-half, 0, half]) {
        if (this.world.isSolid(Math.floor(this.pos.x + dx), y, Math.floor(this.pos.z + dz))) return true;
      }
    }
    return false;
  }
}
