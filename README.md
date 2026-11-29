[![make.fun](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/c/best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/FandeadAlter/fallward-entry/rank.svg)](https://make.fun/c/best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/FandeadAlter/fallward-entry/reward.svg)](https://make.fun/c/best-physics-sandbox-game-20261129-0300)

# FALLWARD — the sky is the floor

Entry for the make.fun bounty: https://make.fun/bounty/best-physics-sandbox-game-20261129-0300

A first-person voxel physics sandbox. Two islands hang in a dawn sky: a
green home island below (normal gravity) and an inverted rock island
floating above it, grass-down. Press **G** to flip gravity and fall
*upward* onto the inverted island while the camera rolls 180°. Build
with blocks, watch unsupported builds sag, tumble and collapse, and
gather all 9 golden sunshards to restore the dawn.

## How to play

- **WASD** move, **mouse** look (click the game to capture the mouse)
- **Click** place block, **right-click / X** remove block
- **1–6** choose block: Grass, Stone, Plank, Glass, Glowstone, Bounce pad
- **G** flip gravity, **Q** quake, **R** restart
- **Space** jump

Blocks have weight: unsupported blocks sag, tumble and fall in whichever
direction gravity points. Loose crates and boulders stack, roll, topple
and collapse. Bounce pads launch blocks and the player. A quake shakes
loose structures apart.

A **tether** meter drains while gravity is flipped (faster airborne) and
refills on solid ground under normal gravity. Tether zero, or falling
out of the world, ends the run — shards collected are kept for the score.

## Goal

Collect all 9 golden sunshards scattered across both islands and the gap
between them. Some are only reachable by building a bridge or flipping
gravity mid-fall. All 9 → **DAWN RESTORED**, the sun rises, score tallied.

## Run it

Static files, no build step, zero network requests:

```
node serve.ts        # serves game/ on http://localhost:8080
```

Open `game/index.html` in desktop Chrome and play. Screenshots are real
renders of this code via `?shot=cover|collapse|toolbar|result&seed=1`
(see `shots.json`).

## Layout

- `main.ts` — hand-in program: copies `game/` + `screenshots/` to the
  output directory and writes `dossier.json`
- `game/src/config.js` — tuning, block types, palette
- `game/src/voxels.js` — voxel world: two islands, place/remove, raycast
- `game/src/physics.js` — falling bodies, bounce pads, quake
- `game/src/player.js` — first-person movement, gravity flip, tether
- `game/src/shards.js` — sunshard placement, pickup, win check
- `game/src/render.js` — Canvas 2D voxel projector, sky, particles
- `game/src/input.js` — keyboard + mouse, hotbar
- `game/src/audio.js` — WebAudio synth sounds (no audio files)
- `game/src/shots.js` — deterministic screenshot scenes
- `game/src/main.js` — game loop, title / play / win / lose
- `vendor/makefun-game.ts` — make.fun dossier library (kit copy, unchanged)

MIT licensed. All names, art and sounds are original and procedural.
