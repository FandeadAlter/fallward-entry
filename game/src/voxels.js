// FALLWARD — the voxel world: two islands in a dawn sky, a block grid,
// place/remove, support checks, and raycast targeting for the crosshair.

import { BLOCKS, CFG, rng } from './config.js';

const key = (x, y, z) => `${x},${y},${z}`;

// A block is { type } stored in a Map from "x,y,z" to type name.
// The grid is sparse: only real blocks exist, so the sky stays empty.
export class VoxelWorld {
  constructor(seed = 1) {
    this.blocks = new Map();
    // Island-core blocks are anchored: they never sag, tumble or get
    // knocked loose by a quake. Only player-placed and loose blocks move.
    this.anchored = new Set();
    this.seed = seed;
    this.buildIslands();
  }

  get(x, y, z) {
    return this.blocks.get(key(x, y, z)) ?? null;
  }

  isAnchored(x, y, z) {
    return this.anchored.has(key(x, y, z));
  }

  set(x, y, z, type) {
    if (type === null) this.blocks.delete(key(x, y, z));
    else this.blocks.set(key(x, y, z), type);
  }

  isSolid(x, y, z) {
    const t = this.get(x, y, z);
    return t !== null && BLOCKS[t].solid;
  }

  count() {
    return this.blocks.size;
  }

  // Empty the grid and its anchors (restart), ready to rebuild.
  clear() {
    this.blocks.clear();
    this.anchored.clear();
  }

  // --- islands ---------------------------------------------------------
  // Home island: a grass-topped disc with a stone belly, top face at y=0.
  // Sky island: rock above with grass on its UNDERSIDE (y=14), so when
  // gravity flips you walk on its ceiling.
  buildIslands() {
    const rand = rng(this.seed);
    this.buildDisc(CFG.homeCenter.x, CFG.homeCenter.z, CFG.homeRadius, CFG.homeTopY, false, rand);
    this.buildDisc(CFG.skyCenter.x, CFG.skyCenter.z, CFG.skyRadius, CFG.skyBottomY, true, rand);
  }

  // A disc of rock, `depth` layers deep from its grass face. `inverted`
  // grows upward from the grass face instead of downward.
  buildDisc(cx, cz, radius, grassY, inverted, rand) {
    const depth = 4;
    for (let x = -radius; x <= radius; x++) {
      for (let z = -radius; z <= radius; z++) {
        const d = Math.sqrt(x * x + z * z) + rand() * 0.9;
        if (d > radius) continue;
        const edge = d > radius - 1.2;
        const layers = edge ? 2 : depth;
        for (let i = 0; i < layers; i++) {
          const y = inverted ? grassY + i : grassY - i;
          let type = 'stone';
          if (i === 0) type = 'grass';
          else if (i === 1 && !edge && rand() < 0.6) type = 'wood';
          this.set(cx + x, y, cz + z, type);
          this.anchored.add(key(cx + x, y, cz + z));
        }
      }
    }
    // A few boulders and a stub tower on the home island to play with.
    // These are anchored too: the islands arrive whole, the player breaks them.
    if (!inverted) {
      for (const [bx, by, bz, t] of [
        [5, grassY + 1, 3, 'stone'], [6, grassY + 1, 3, 'stone'], [5, grassY + 2, 3, 'stone'],
        [-6, grassY + 1, -4, 'wood'], [-6, grassY + 2, -4, 'wood'],
      ]) {
        this.set(cx + bx, by, cz + bz, t);
        this.anchored.add(key(cx + bx, by, cz + bz));
      }
    } else {
      // A glowstone lantern hanging under the sky island.
      for (const [bx, bz] of [[3, 1], [-4, -2]]) {
        this.set(cx + bx, grassY - 1, cz + bz, 'glow');
        this.anchored.add(key(cx + bx, grassY - 1, cz + bz));
      }
    }
  }

  // --- support ---------------------------------------------------------
  // A block is supported when the cell in the gravity direction is solid
  // (normal gravity: the cell below; flipped: the cell above). `dir` is
  // +1 for normal gravity (support below) and -1 for flipped.
  isSupported(x, y, z, dir) {
    return this.isSolid(x, y - dir, z);
  }

  // Every heavy block that has lost its support, for the physics step.
  // Anchored island core never counts as unsupported.
  unsupportedHeavy(dir) {
    const out = [];
    for (const [k, type] of this.blocks) {
      if (!BLOCKS[type].heavy) continue;
      if (this.anchored.has(k)) continue;
      const [x, y, z] = k.split(',').map(Number);
      if (!this.isSupported(x, y, z, dir)) out.push({ x, y, z, type });
    }
    return out;
  }

  // --- editing ----------------------------------------------------------
  place(x, y, z, type) {
    if (this.get(x, y, z) !== null) return false;
    if (Math.abs(x) > 40 || y < -30 || y > 40 || Math.abs(z) > 40) return false;
    this.set(x, y, z, type);
    return true;
  }

  remove(x, y, z) {
    const t = this.get(x, y, z);
    if (t === null) return null;
    // Island bedrock stays: only player-placed and loose blocks come out.
    this.set(x, y, z, null);
    this.anchored.delete(key(x, y, z));
    return t;
  }

  // --- raycast -----------------------------------------------------------
  // Walk the grid along a ray (Amanatides & Woo) and return the first solid
  // block hit within `maxDist`, plus the face normal of the cell entered
  // from — the cell a new block would occupy.
  raycast(origin, dir, maxDist = 7) {
    let x = Math.floor(origin.x);
    let y = Math.floor(origin.y);
    let z = Math.floor(origin.z);
    const stepX = dir.x > 0 ? 1 : -1;
    const stepY = dir.y > 0 ? 1 : -1;
    const stepZ = dir.z > 0 ? 1 : -1;
    const tDeltaX = dir.x === 0 ? Infinity : Math.abs(1 / dir.x);
    const tDeltaY = dir.y === 0 ? Infinity : Math.abs(1 / dir.y);
    const tDeltaZ = dir.z === 0 ? Infinity : Math.abs(1 / dir.z);
    let tMaxX = dir.x === 0 ? Infinity : (dir.x > 0 ? x + 1 - origin.x : origin.x - x) * tDeltaX;
    let tMaxY = dir.y === 0 ? Infinity : (dir.y > 0 ? y + 1 - origin.y : origin.y - y) * tDeltaY;
    let tMaxZ = dir.z === 0 ? Infinity : (dir.z > 0 ? z + 1 - origin.z : origin.z - z) * tDeltaZ;
    let nx = 0; let ny = 0; let nz = 0;
    let t = 0;
    for (let i = 0; i < 128; i++) {
      if (tMaxX < tMaxY && tMaxX < tMaxZ) {
        x += stepX; t = tMaxX; tMaxX += tDeltaX; nx = -stepX; ny = 0; nz = 0;
      } else if (tMaxY < tMaxZ) {
        y += stepY; t = tMaxY; tMaxY += tDeltaY; nx = 0; ny = -stepY; nz = 0;
      } else {
        z += stepZ; t = tMaxZ; tMaxZ += tDeltaZ; nx = 0; ny = 0; nz = -stepZ;
      }
      if (t > maxDist) return null;
      if (this.isSolid(x, y, z)) {
        return {
          block: { x, y, z },
          normal: { x: nx, y: ny, z: nz },
          placeAt: { x: x + nx, y: y + ny, z: z + nz },
          dist: t,
        };
      }
    }
    return null;
  }
}
