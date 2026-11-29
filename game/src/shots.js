// FALLWARD — deterministic screenshot scenes for ?shot=...&seed=1.
// Each scene stages the world, player and loose bodies, then returns the
// score the HUD should show. The shots mirror shots.json; the game loop
// keeps rendering afterwards, so a headless screenshot catches the scene
// live. Nothing here is reachable from normal play.

import { CFG, rng } from './config.js';

// A small tower of blocks, for the collapse scene: a stack rising (or, on
// the inverted island, hanging) from a base cell.
function stack(world, x, y, z, height, types, dir) {
  for (let i = 0; i < height; i++) {
    world.place(x, y + dir * i, z, types[i % types.length]);
  }
}

export function applyShot(name, ctx) {
  const { world, player, physics, shards, renderer, seed } = ctx;
  const rand = rng(seed * 7919 + name.length * 131);
  let score = 0;

  if (name === 'cover') {
    // Mid-flip: the player falls upward between the islands, camera half
    // rolled, crates and blocks tumbling in both gravity directions.
    // The player hangs off to one side so both islands read at the edges
    // and the gap — with its tumbling blocks and glowing shards — fills
    // the middle of the frame.
    player.pos = { x: 2.5, y: 6.5, z: 7 };
    player.vel = { x: 0, y: 2.5, z: 0 };
    player.yaw = 0.5;
    player.pitch = -0.25;
    player.flip = true;
    player.dir = -1;
    player.roll = Math.PI / 2;
    player.tether = 62;
    for (let i = 0; i < 7; i++) {
      physics.spawnBody(
        (rand() - 0.5) * 7, 5 + rand() * 6, -3 + rand() * 6,
        ['wood', 'stone', 'grass'][i % 3],
        (rand() - 0.5) * 3, (rand() - 0.5) * 4, (rand() - 0.5) * 3,
      );
    }
    renderer.burst(0.5, 8, 0, '#ffd9a0', 14, 3);
    score = 240;
    shards.collected = 2;
    shards.list[0].taken = true;
    shards.list[1].taken = true;
    return score;
  }

  if (name === 'collapse') {
    // A plank-and-stone tower hangs under the sky island and comes apart
    // after a flip + quake: blocks mid-air, dust, a bounce pad launching
    // a crate.
    player.pos = { x: 0.5, y: 1.9, z: 6.5 };
    player.yaw = 0;
    player.pitch = 0.62;
    player.flip = false;
    player.dir = 1;
    player.tether = 88;
    // Tower hanging down from the sky island's underside (y=14). It was
    // built while flipped, then the quake knocked it apart: convert the
    // tower blocks into falling bodies so the collapse is caught mid-air.
    stack(world, 0, 13, -2, 5, ['wood', 'stone', 'wood', 'stone', 'wood'], -1);
    stack(world, 1, 13, -2, 3, ['stone', 'wood', 'stone'], -1);
    world.place(2, 13, -1, 'bounce');
    for (let y = 9; y <= 13; y++) {
      for (const x of [0, 1]) {
        const t = world.get(x, y, -2);
        if (t !== null) {
          world.set(x, y, -2, null);
          physics.spawnBody(x + 0.5, y + 0.5, -1.5, t, (rand() - 0.5) * 3, (rand() - 0.5) * 2, (rand() - 0.5) * 3);
        }
      }
    }
    physics.quake(1, rand);
    for (let i = 0; i < 5; i++) {
      physics.spawnBody(
        (rand() - 0.5) * 4, 9 + rand() * 3, -4 + rand() * 3,
        ['wood', 'stone'][i % 2],
        (rand() - 0.5) * 4, (rand() - 0.5) * 2, (rand() - 0.5) * 4,
      );
    }
    physics.spawnBody(2.5, 14.5, -0.5, 'wood', 0.5, 9, 0.5); // launched by the pad
    renderer.burst(0.5, 11, -2, '#cbb98a', 22, 3.5);
    renderer.addShake(0.5);
    score = 130;
    shards.collected = 1;
    shards.list[0].taken = true;
    return score;
  }

  if (name === 'toolbar') {
    // Half-built bridge from the home island, ghost preview mid-placement,
    // hotbar front and centre. The camera stands back so the whole bridge
    // reads, and the edge shard is already collected so it cannot sit in
    // the sightline.
    player.pos = { x: 0.5, y: 2.6, z: -1.5 };
    player.yaw = 0.06;
    player.pitch = -0.3;
    player.flip = false;
    player.dir = 1;
    player.tether = 100;
    // Bridge deck: two wood planks wide, marching off the home island's
    // north edge, with a stone spine every other step.
    for (let z = -8; z >= -13; z--) {
      world.place(0, 1, z, 'wood');
      world.place(-1, 1, z, 'wood');
      if (z % 2 === 0) world.place(1, 1, z, 'stone');
    }
    world.place(0, 2, -12, 'glow');
    shards.list[2].taken = true;
    shards.collected = 1;
    score = 175;
    return score;
  }

  if (name === 'result') {
    // The finished bridge links the islands: the player stands mid-way
    // on the staircase looking up it toward the sky island (yaw PI faces
    // +z, where the stairs climb to the sky island's underside at z=-2),
    // all 9 shards gathered, dawn restored.
    player.pos = { x: 0.5, y: 8.9, z: -4.5 };
    player.yaw = Math.PI;
    player.pitch = 0.45;
    player.flip = false;
    player.dir = 1;
    player.tether = 100;
    // Staircase bridge: home edge (y=1, z=-7) up to the sky island's
    // underside (y=13, z=-2), alternating wood and stone, with a
    // glowstone lantern every third step.
    for (let i = 0; i < 13; i++) {
      const y = 1 + i;
      const z = Math.round(-7 + (i / 12) * 5);
      world.place(0, y, z, i % 2 === 0 ? 'wood' : 'stone');
      if (i % 3 === 0) world.place(1, y, z, 'glow');
    }
    for (const s of shards.list) s.taken = true;
    shards.collected = CFG.shardTotal;
    score = CFG.shardTotal * CFG.scorePerShard + CFG.winBonus;
    return score;
  }

  // Unknown shot: leave the world as-is.
  return 0;
}
