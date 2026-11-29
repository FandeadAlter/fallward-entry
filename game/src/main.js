// FALLWARD — the game loop and state machine: title -> play -> win / lose,
// wiring input, physics, shards, renderer, HUD and sounds together.
// Shot mode (?shot=cover|collapse|toolbar|result&seed=1) stages a fixed
// scene for screenshots instead of starting at the title screen.

import { BLOCKS, CFG, HOTBAR } from './config.js';
import { VoxelWorld } from './voxels.js';
import { Physics } from './physics.js';
import { Player } from './player.js';
import { Shards } from './shards.js';
import { Renderer } from './render.js';
import { Input } from './input.js';
import { AudioFX } from './audio.js';
import { applyShot } from './shots.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const shotName = params.get('shot');
const seed = Number(params.get('seed') ?? 1) || 1;

const canvas = $('game');
const world = new VoxelWorld(seed);
const physics = new Physics(world);
const player = new Player(world);
const shards = new Shards();
const renderer = new Renderer(canvas);
const audio = new AudioFX();

// A few loose crates and boulders scattered on the home island to play with.
function scatterProps() {
  physics.spawnBody(3.5, 1.5, 5.5, 'wood');
  physics.spawnBody(-2.5, 1.5, 6.5, 'stone');
  physics.spawnBody(6.5, 1.5, -1.5, 'wood');
  physics.spawnBody(-5.5, 1.5, 1.5, 'stone');
}

let state = 'title'; // title | play | win | lose
let score = 0;
let toastTimer = 0;
let ghost = null;

function toast(msg, secs = 2.2) {
  const el = $('toast');
  el.textContent = msg;
  toastTimer = secs;
}

function buildHotbar() {
  const bar = $('hotbar');
  bar.innerHTML = '';
  HOTBAR.forEach((type, i) => {
    const slot = document.createElement('div');
    slot.className = 'slot';
    slot.id = `slot-${i}`;
    const sw = document.createElement('div');
    sw.className = 'swatch';
    sw.style.background = BLOCKS[type].faces.side;
    slot.appendChild(sw);
    const label = document.createElement('div');
    label.textContent = `${i + 1} ${BLOCKS[type].name}`;
    slot.appendChild(label);
    bar.appendChild(slot);
  });
}

function updateHUD() {
  $('score').textContent = `SCORE ${score}`;
  $('shards').textContent = `SUNSHARDS ${shards.collected} / ${CFG.shardTotal}`;
  const g = $('gravity');
  g.textContent = player.flip ? 'GRAVITY UP' : 'GRAVITY DOWN';
  g.classList.toggle('flipped', player.flip);
  const fill = $('tether-fill');
  fill.style.width = `${player.tether}%`;
  fill.classList.toggle('low', player.tether < 30);
  HOTBAR.forEach((_, i) => {
    $(`slot-${i}`).classList.toggle('selected', i === input.selected);
  });
  if (toastTimer > 0) $('toast').style.opacity = '1';
  else $('toast').style.opacity = '0';
}

function showOnly(id) {
  for (const o of ['title', 'win', 'lose']) $(o).classList.toggle('hidden', o !== id);
  $('hud').classList.toggle('hidden', id !== null && id !== 'play' && state !== 'play');
}

function startGame() {
  audio.ensure();
  state = 'play';
  showOnly('play');
  $('hud').classList.remove('hidden');
  input.enabled = true;
  input.lock();
}

function restart() {
  world.clear();
  world.buildIslands();
  physics.bodies.length = 0;
  scatterProps();
  player.reset();
  shards.reset();
  score = 0;
  state = 'play';
  showOnly('play');
  $('hud').classList.remove('hidden');
  input.enabled = true;
}

function endWin() {
  state = 'win';
  audio.win();
  score += CFG.winBonus;
  $('win-score').textContent = `Score ${score} — ${shards.collected} shards, ${world.count()} blocks standing`;
  showOnly('win');
  input.enabled = false;
  input.unlock();
}

function endLose(reason) {
  state = 'lose';
  audio.lose();
  $('lose').querySelector('h1').textContent =
    reason === 'tether' ? 'THE TETHER SNAPPED' : 'LOST TO THE SKY';
  showOnly('lose');
  input.enabled = false;
  input.unlock();
}

// --- actions ---------------------------------------------------------------
function target() {
  return world.raycast(player.eye, player.lookDir, CFG.maxPlaceDistance);
}

function doPlace() {
  if (state !== 'play' || !ghost || !ghost.visible) return;
  const type = input.selectedType;
  if (world.place(ghost.x, ghost.y, ghost.z, type)) {
    score += CFG.scorePerBlock;
    audio.place();
    renderer.burst(ghost.x + 0.5, ghost.y + 0.5, ghost.z + 0.5, BLOCKS[type].faces.side, 6, 1.6);
    physics.releaseUnsupported(player.dir);
  }
}

function doRemove() {
  if (state !== 'play') return;
  const hit = target();
  if (!hit) return;
  const type = world.remove(hit.block.x, hit.block.y, hit.block.z);
  if (type !== null) {
    audio.remove();
    renderer.burst(hit.block.x + 0.5, hit.block.y + 0.5, hit.block.z + 0.5, BLOCKS[type].faces.side, 8, 2);
    physics.releaseUnsupported(player.dir);
  }
}

const input = new Input(canvas, {
  onFlip: () => {
    if (state !== 'play') return;
    player.flipGravity();
    audio.flip();
    toast(player.flip ? 'GRAVITY FLIPPED — falling UP!' : 'Gravity normal');
    renderer.addShake(0.35);
    physics.releaseUnsupported(player.dir);
  },
  onQuake: () => {
    if (state !== 'play') return;
    physics.quake(player.dir, Math.random);
    audio.quake();
    renderer.addShake(0.9);
    toast('QUAKE!');
  },
  onRestart: () => { if (state === 'play' || state === 'lose') restart(); },
  onPlace: doPlace,
  onRemove: doRemove,
});

// --- main loop ---------------------------------------------------------------
let last = performance.now();
let time = 0;

function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  time += dt;
  toastTimer -= dt;

  if (state === 'play' && !shotName) {
    player.update(dt, input);
    physics.step(dt, player.dir);
    physics.releaseUnsupported(player.dir);
    for (const ev of physics.events) {
      if (ev.kind === 'land') { renderer.burst(ev.x, ev.y, ev.z, '#cbb98a', 8, 2); audio.land(); renderer.addShake(0.25); }
      if (ev.kind === 'bounce') { audio.bounce(); renderer.addShake(0.2); }
      if (ev.kind === 'snap') renderer.burst(ev.x, ev.y, ev.z, '#cbb98a', 5, 1.4);
    }
    const got = shards.update(player.pos);
    for (const s of got) {
      score += CFG.scorePerShard;
      audio.shard(shards.collected);
      renderer.burst(s.x, s.y, s.z, '#ffd75e', 16, 3);
      toast(`Sunshard ${shards.collected} / ${CFG.shardTotal}!`);
    }
    if (shards.won) { endWin(); }
    else if (player.dead) { endLose(player.tetherOut ? 'tether' : 'fall'); }

    // Ghost preview: the cell the crosshair's ray would place into.
    const hit = target();
    if (hit && world.get(hit.placeAt.x, hit.placeAt.y, hit.placeAt.z) === null) {
      ghost = { ...hit.placeAt, type: input.selectedType, visible: true };
    } else {
      ghost = null;
    }
  } else if (shotName && state === 'play') {
    // Shot mode freezes the player and physics (the scene is staged), but
    // the ghost preview still tracks the crosshair ray, as in play.
    const hit = target();
    if (hit && world.get(hit.placeAt.x, hit.placeAt.y, hit.placeAt.z) === null) {
      ghost = { ...hit.placeAt, type: input.selectedType, visible: true };
    } else {
      ghost = null;
    }
  }

  updateHUD();
  renderer.draw(
    { world, player, physics, shards, ghost, win: state === 'win' || shotName === 'result' },
    dt, time,
  );
}

// --- boot ----------------------------------------------------------------------
buildHotbar();
scatterProps();
$('start-btn').addEventListener('click', startGame);
$('again-btn').addEventListener('click', restart);
$('retry-btn').addEventListener('click', restart);

if (shotName) {
  // Screenshot mode: skip the title, stage the scene, keep rendering.
  state = 'play';
  showOnly('play');
  $('hud').classList.remove('hidden');
  input.enabled = true;
  score = applyShot(shotName, { world, player, physics, shards, renderer, seed });
  // Let the staged physics settle for a beat so bodies are visibly mid-air.
  for (let i = 0; i < 24; i++) physics.step(1 / 60, player.dir);
} else {
  showOnly('title');
}

requestAnimationFrame(frame);
