// FALLWARD — the 9 golden sunshards: fixed placements across both islands
// and the gap between them, pickup, and the win check. The sun only rises
// when every shard is gathered.

import { CFG } from './config.js';

// y is the shard's centre. Home island top is y=0 (shards hover at ~1.2);
// the sky island's grass underside is y=14 (shards hang below at ~12.8);
// two shards float in the open gap, reachable only by building or by
// flipping gravity mid-fall; one waits on top of the sky island.
const PLACEMENTS = [
  { x: 5.5, y: 1.4, z: 3.5 },   // home, by the boulders
  { x: -6.5, y: 1.4, z: -4.5 }, // home, by the plank stubs
  { x: 0.5, y: 1.4, z: -7.5 },  // home, far edge
  { x: -3.5, y: 1.4, z: 5.5 },  // home, south edge
  { x: 3.5, y: 12.8, z: -1.5 }, // under the sky island, by the lantern
  { x: -4.5, y: 12.8, z: -4.5 },// under the sky island, far side
  { x: 0.5, y: 7.0, z: -2.5 },  // mid-gap — build a bridge or flip mid-fall
  { x: 4.5, y: 10.0, z: 1.5 },  // high in the gap
  { x: 0.5, y: 18.6, z: -2.5 }, // on top of the sky island
];

export class Shards {
  constructor() {
    this.reset();
  }

  reset() {
    this.list = PLACEMENTS.map((p, i) => ({
      ...p, taken: false, phase: i * 0.9,
    }));
    this.collected = 0;
  }

  // Returns the shards picked up this step (usually 0 or 1).
  update(playerPos) {
    const got = [];
    for (const s of this.list) {
      if (s.taken) continue;
      const d = Math.hypot(s.x - playerPos.x, s.y - playerPos.y, s.z - playerPos.z);
      if (d < CFG.shardPickup) {
        s.taken = true;
        this.collected++;
        got.push(s);
      }
    }
    return got;
  }

  get won() {
    return this.collected >= CFG.shardTotal;
  }

  get remaining() {
    return CFG.shardTotal - this.collected;
  }
}
