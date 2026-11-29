// FALLWARD — loose-body physics: blocks that sag, tumble and fall in
// whichever direction gravity points, plus bounce pads and the quake.
// A body is a 1x1x1 cube with a centre, a velocity and a rest flag. When a
// body comes to rest on a free grid cell it snaps back into the voxel grid.

import { BLOCKS, CFG } from './config.js';

// True when the voxel grid has a solid block on the gravity side of `b`.
function supportedByGrid(world, b, dir) {
  const cx = Math.floor(b.x);
  const cy = Math.floor(b.y - dir * 0.5);
  const cz = Math.floor(b.z);
  return world.isSolid(cx, cy, cz);
}

export class Physics {
  constructor(world) {
    this.world = world;
    this.bodies = [];
    this.events = []; // {kind:'land'|'bounce'|'snap', x,y,z, type} for dust + sound
  }

  // A loose crate / boulder the world starts with, or one a collapse drops.
  spawnBody(x, y, z, type, vx = 0, vy = 0, vz = 0) {
    const b = { x, y, z, vx, vy, vz, type, rest: false, spin: 0, spinV: (Math.random() - 0.5) * 3 };
    this.bodies.push(b);
    return b;
  }

  // A heavy voxel that lost its support becomes a falling body.
  releaseUnsupported(dir) {
    for (const u of this.world.unsupportedHeavy(dir)) {
      this.world.set(u.x, u.y, u.z, null);
      this.spawnBody(u.x + 0.5, u.y + 0.5, u.z + 0.5, u.type);
    }
  }

  // Q: shake every loose body and knock the most exposed tower blocks free.
  quake(dir, rand) {
    for (const b of this.bodies) {
      b.rest = false;
      b.vx += (rand() - 0.5) * 7;
      b.vz += (rand() - 0.5) * 7;
      b.vy += (rand() - 0.5) * 3;
    }
    const exposed = [];
    for (const [k, type] of this.world.blocks) {
      if (!BLOCKS[type].heavy) continue;
      if (this.world.anchored.has(k)) continue;
      const [x, y, z] = k.split(',').map(Number);
      let neighbours = 0;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (this.world.isSolid(x + dx, y, z + dz)) neighbours++;
      }
      if (neighbours < 2 && !this.world.isSupported(x, y, z, dir)) continue;
      if (neighbours < 2) exposed.push({ x, y, z, type });
    }
    for (let i = 0; i < 6 && exposed.length > 0; i++) {
      const u = exposed.splice(Math.floor(rand() * exposed.length), 1)[0];
      this.world.set(u.x, u.y, u.z, null);
      this.spawnBody(u.x + 0.5, u.y + 0.5, u.z + 0.5, u.type, (rand() - 0.5) * 4, 0, (rand() - 0.5) * 4);
    }
  }

  step(dt, dir) {
    this.events.length = 0;
    const g = CFG.gravity;
    for (const b of this.bodies) {
      if (b.rest) {
        // A resting body whose floor vanished wakes up and falls again.
        if (!supportedByGrid(this.world, b, dir) && !this.restingOnBody(b, dir)) b.rest = false;
        else continue;
      }
      // Gravity pulls along -dir: normal gravity (dir +1) pulls -y.
      b.vy -= dir * g * dt;
      if (b.vy > CFG.terminal) b.vy = CFG.terminal;
      if (b.vy < -CFG.terminal) b.vy = -CFG.terminal;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.z += b.vz * dt;
      b.spin += b.spinV * dt;
      this.collide(b, dir);
    }
    // A body resting on another body is fine; a body resting on nothing
    // but the grid cell it overlaps snaps into the grid. A body that has
    // fallen out of the world is dropped.
    for (let i = this.bodies.length - 1; i >= 0; i--) {
      const b = this.bodies[i];
      if (b.y < CFG.worldKillY - 6 || b.y > CFG.worldKillTopY + 6) {
        this.bodies.splice(i, 1);
        continue;
      }
      if (b.rest) continue;
      const speed = Math.abs(b.vx) + Math.abs(b.vy) + Math.abs(b.vz);
      if (speed > CFG.bodyRestSpeed) continue;
      if (!supportedByGrid(this.world, b, dir) && !this.restingOnBody(b, dir)) continue;
      const cx = Math.floor(b.x);
      const cy = Math.floor(b.y);
      const cz = Math.floor(b.z);
      if (this.world.get(cx, cy, cz) === null) {
        this.world.set(cx, cy, cz, b.type);
        this.bodies.splice(i, 1);
        this.events.push({ kind: 'snap', x: cx + 0.5, y: cy + 0.5, z: cz + 0.5, type: b.type });
      } else {
        b.rest = true;
      }
    }
  }

  restingOnBody(b, dir) {
    for (const o of this.bodies) {
      if (o === b || !o.rest) continue;
      if (Math.abs(o.x - b.x) < 0.95 && Math.abs(o.z - b.z) < 0.95) {
        if (dir === 1 && Math.abs(o.y + 1 - b.y) < 0.2) return true;
        if (dir === -1 && Math.abs(o.y - 1 - b.y) < 0.2) return true;
      }
    }
    return false;
  }

  // AABB (0.9 cube) against the voxel grid, axis by axis. The box is
  // inset by an epsilon so a face exactly touching a block does not count
  // as overlapping it (see player.js moveAxis for why this matters).
  collide(b, dir) {
    const h = 0.45;
    const e = 0.001;
    const hit = (axis, sign) => {
      const minX = Math.floor(b.x - h + e); const maxX = Math.floor(b.x + h - e);
      const minY = Math.floor(b.y - h + e); const maxY = Math.floor(b.y + h - e);
      const minZ = Math.floor(b.z - h + e); const maxZ = Math.floor(b.z + h - e);
      for (let x = minX; x <= maxX; x++) {
        for (let y = minY; y <= maxY; y++) {
          for (let z = minZ; z <= maxZ; z++) {
            if (!this.world.isSolid(x, y, z)) continue;
            if (axis === 'y') {
              if (sign > 0) b.y = y - h - 0.001;
              else b.y = y + 1 + h + 0.001;
              if (this.world.get(x, y, z) === 'bounce' && Math.abs(b.vy) > 2) {
                b.vy = -dir * CFG.bouncePower;
                this.events.push({ kind: 'bounce', x: b.x, y: b.y, z: b.z, type: b.type });
              } else {
                if (Math.abs(b.vy) > 6) {
                  this.events.push({ kind: 'land', x: b.x, y: b.y, z: b.z, type: b.type });
                }
                b.vy = 0;
                b.vx *= 0.6; b.vz *= 0.6;
              }
            } else if (axis === 'x') {
              if (sign > 0) b.x = x - h - 0.001;
              else b.x = x + 1 + h + 0.001;
              b.vx = -b.vx * 0.3;
            } else {
              if (sign > 0) b.z = z - h - 0.001;
              else b.z = z + 1 + h + 0.001;
              b.vz = -b.vz * 0.3;
            }
            return true;
          }
        }
      }
      return false;
    };
    if (b.vx !== 0) hit('x', Math.sign(b.vx));
    if (b.vz !== 0) hit('z', Math.sign(b.vz));
    if (b.vy !== 0) hit('y', Math.sign(b.vy));
  }
}
