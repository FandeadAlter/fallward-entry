// FALLWARD — constants: tuning, block types, palette, world layout.
// Every number the rest of the game uses lives here, so a balance pass
// touches one file.

export const CFG = {
  // World: two islands, home below (normal gravity), inverted above.
  homeCenter: { x: 0, z: 0 },
  homeRadius: 8,
  homeTopY: 0, // top face of the home island's grass layer
  skyCenter: { x: 0, z: -2 },
  skyRadius: 7,
  skyBottomY: 14, // underside face of the inverted island (grass-down)
  skyTopY: 17,
  worldKillY: -24, // below this (or above +34) the player has fallen out
  worldKillTopY: 34,

  // Player.
  playerEye: 1.62,
  playerHalf: 0.3,
  playerHeight: 1.8,
  walkSpeed: 5.2,
  accel: 42,
  friction: 11,
  jumpSpeed: 7.4,

  // Physics.
  gravity: 22, // blocks / s^2
  terminal: 30,
  bodyRestSpeed: 0.6,
  bouncePower: 13,

  // Tether: drains while gravity is flipped, faster airborne;
  // refills on solid ground under normal gravity.
  tetherMax: 100,
  tetherDrainFlip: 7, // per second, standing on flipped ground
  tetherDrainAir: 13, // per second, airborne while flipped
  tetherRefill: 26, // per second, on ground under normal gravity

  // Goal.
  shardTotal: 9,
  shardPickup: 1.6,
  scorePerShard: 100,
  scorePerBlock: 5,
  winBonus: 500,

  // Camera / render.
  fov: 78, // degrees, vertical
  viewDistance: 46,
  maxPlaceDistance: 7, // how far the crosshair can reach to place/remove
  flipRollTime: 0.9, // seconds the camera takes to roll 180 degrees
  shakeDecay: 3.2,
};

// Block types, in hotbar order (keys 1-6). `faces` are the flat colours the
// renderer shades per face direction; `solid` blocks collide, `heavy`
// blocks are the ones that sag and tumble when unsupported.
export const BLOCKS = {
  grass: {
    name: 'Grass', key: '1', solid: true, heavy: true,
    faces: { top: '#69b53f', side: '#7a5a34', bottom: '#5d4426' },
  },
  stone: {
    name: 'Stone', key: '2', solid: true, heavy: true,
    faces: { top: '#8d8d96', side: '#78787f', bottom: '#5f5f66' },
  },
  wood: {
    name: 'Plank', key: '3', solid: true, heavy: true,
    faces: { top: '#b98a4e', side: '#a1763f', bottom: '#8a6334' },
  },
  glass: {
    name: 'Glass', key: '4', solid: true, heavy: false,
    faces: { top: '#bfe8f2', side: '#a5d8e8', bottom: '#8fc8da' },
  },
  glow: {
    name: 'Glowstone', key: '5', solid: true, heavy: false,
    faces: { top: '#ffe9a0', side: '#ffd75e', bottom: '#e8b93a' },
  },
  bounce: {
    name: 'Bounce', key: '6', solid: true, heavy: false, pad: true,
    faces: { top: '#ff7ab8', side: '#e85a9e', bottom: '#b83a78' },
  },
};

export const HOTBAR = ['grass', 'stone', 'wood', 'glass', 'glow', 'bounce'];

// Dawn sky: gradient stops the renderer paints top to bottom.
export const SKY = {
  top: '#2a1650',
  mid: '#b65a8a',
  low: '#ff9e5e',
  horizon: '#ffd9a0',
  sun: '#fff3c4',
};

// Deterministic random: mulberry32, seeded per shot so screenshots repeat.
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
