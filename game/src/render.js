// FALLWARD — the renderer: a small custom voxel projector on Canvas 2D.
// No engine, no images: sky gradient, sun, painter-sorted cube faces with
// per-face shading and edge lines, shard glints, dust particles, ghost
// preview. Everything is drawn from the world state each frame.

import { BLOCKS, CFG, SKY } from './config.js';

// 6 faces: outward normal, the 4 corner offsets of the face, shade factor.
const FACES = [
  { n: [0, 1, 0], c: [[0, 1, 0], [1, 1, 0], [1, 1, 1], [0, 1, 1]], shade: 1.0 },
  { n: [0, -1, 0], c: [[0, 0, 1], [1, 0, 1], [1, 0, 0], [0, 0, 0]], shade: 0.5 },
  { n: [1, 0, 0], c: [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]], shade: 0.78 },
  { n: [-1, 0, 0], c: [[0, 0, 1], [0, 1, 1], [0, 1, 0], [0, 0, 0]], shade: 0.66 },
  { n: [0, 0, 1], c: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], shade: 0.86 },
  { n: [0, 0, -1], c: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]], shade: 0.6 },
];

function shadeHex(hex, f) {
  const r = Math.min(255, Math.round(parseInt(hex.slice(1, 3), 16) * f));
  const g = Math.min(255, Math.round(parseInt(hex.slice(3, 5), 16) * f));
  const b = Math.min(255, Math.round(parseInt(hex.slice(5, 7), 16) * f));
  return `rgb(${r},${g},${b})`;
}

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const norm = (a) => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.w = canvas.width;
    this.h = canvas.height;
    this.focal = (this.h / 2) / Math.tan((CFG.fov * Math.PI / 180) / 2);
    this.shake = 0;
    this.particles = [];
  }

  addShake(amount) {
    this.shake = Math.min(1, this.shake + amount);
  }

  burst(x, y, z, color, n = 10, spread = 2.4) {
    for (let i = 0; i < n; i++) {
      this.particles.push({
        x, y, z,
        vx: (Math.random() - 0.5) * spread,
        vy: (Math.random() - 0.5) * spread + 0.8,
        vz: (Math.random() - 0.5) * spread,
        life: 0.5 + Math.random() * 0.5,
        max: 1,
        size: 0.12 + Math.random() * 0.16,
        color,
      });
    }
  }

  updateParticles(dt) {
    for (const p of this.particles) {
      p.life -= dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      p.vy -= 3 * dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
  }

  // Camera basis from the player's eye, look direction and roll.
  basis(player) {
    const eye = player.eye;
    const fwd = norm([player.lookDir.x, player.lookDir.y, player.lookDir.z]);
    const worldUp = [0, 1, 0];
    let right = norm(cross(fwd, worldUp));
    let up = cross(right, fwd);
    const cr = Math.cos(player.roll);
    const sr = Math.sin(player.roll);
    const r2 = [right[0] * cr + up[0] * sr, right[1] * cr + up[1] * sr, right[2] * cr + up[2] * sr];
    const u2 = [-right[0] * sr + up[0] * cr, -right[1] * sr + up[1] * cr, -right[2] * sr + up[2] * cr];
    return { eye: [eye.x, eye.y, eye.z], fwd, right: r2, up: u2 };
  }

  project(p, cam) {
    const v = sub(p, cam.eye);
    const cx = dot(v, cam.right);
    const cy = dot(v, cam.up);
    const cz = dot(v, cam.fwd);
    if (cz < 0.15) return null;
    const s = this.focal / cz;
    return { x: this.w / 2 + cx * s, y: this.h / 2 - cy * s, z: cz, s };
  }

  draw(state, dt, time) {
    const { ctx, w, h } = this;
    const { world, player, physics, shards, ghost } = state;
    this.shake = Math.max(0, this.shake - CFG.shakeDecay * dt);
    this.updateParticles(dt);

    // --- dawn sky -------------------------------------------------------
    const sunRise = state.win ? 1 : shards.collected / CFG.shardTotal;
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, SKY.top);
    grad.addColorStop(0.45, SKY.mid);
    grad.addColorStop(0.75, SKY.low);
    grad.addColorStop(1, SKY.horizon);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Sun: low at dawn, risen when the shards are all gathered.
    const sunY = h * (0.72 - 0.5 * sunRise);
    const sunX = w * 0.72;
    const glow = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 130);
    glow.addColorStop(0, 'rgba(255,243,196,0.95)');
    glow.addColorStop(0.25, 'rgba(255,214,120,0.55)');
    glow.addColorStop(1, 'rgba(255,214,120,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sunX - 140, sunY - 140, 280, 280);
    ctx.fillStyle = SKY.sun;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 26 + 8 * sunRise, 0, Math.PI * 2);
    ctx.fill();

    // --- camera (with screen shake) --------------------------------------
    const cam = this.basis(player);
    if (this.shake > 0.01) {
      const a = this.shake * 0.12;
      cam.eye[0] += (Math.random() - 0.5) * a;
      cam.eye[1] += (Math.random() - 0.5) * a;
      cam.eye[2] += (Math.random() - 0.5) * a;
    }

    // --- collect faces ----------------------------------------------------
    const faces = [];
    const ex = cam.eye[0]; const ey = cam.eye[1]; const ez = cam.eye[2];
    const vd2 = CFG.viewDistance * CFG.viewDistance;
    for (const [k, type] of world.blocks) {
      const [bx, by, bz] = k.split(',').map(Number);
      const dx = bx + 0.5 - ex; const dy = by + 0.5 - ey; const dz = bz + 0.5 - ez;
      if (dx * dx + dy * dy + dz * dz > vd2) continue;
      // Behind the camera?
      if (dx * cam.fwd[0] + dy * cam.fwd[1] + dz * cam.fwd[2] < -1.5) continue;
      const def = BLOCKS[type];
      for (const f of FACES) {
        const nx = bx + f.n[0]; const ny = by + f.n[1]; const nz = bz + f.n[2];
        if (world.isSolid(nx, ny, nz)) continue; // hidden by a neighbour
        const fc = [bx + 0.5 + f.n[0] * 0.5, by + 0.5 + f.n[1] * 0.5, bz + 0.5 + f.n[2] * 0.5];
        const toFace = [fc[0] - ex, fc[1] - ey, fc[2] - ez];
        if (dot(f.n, toFace) >= 0) continue; // back face
        const depth = dot(toFace, cam.fwd);
        if (depth < 0.2) continue;
        const kind = f.n[1] === 1 ? 'top' : f.n[1] === -1 ? 'bottom' : 'side';
        faces.push({ bx, by, bz, f, depth, color: def.faces[kind], glow: type === 'glow', glass: type === 'glass' });
      }
    }
    // Loose bodies are cubes too.
    for (const b of physics.bodies) {
      const bx = Math.floor(b.x - 0.5); const by = Math.floor(b.y - 0.5); const bz = Math.floor(b.z - 0.5);
      const def = BLOCKS[b.type];
      for (const f of FACES) {
        const fc = [b.x + f.n[0] * 0.5, b.y + f.n[1] * 0.5, b.z + f.n[2] * 0.5];
        const toFace = [fc[0] - ex, fc[1] - ey, fc[2] - ez];
        if (dot(f.n, toFace) >= 0) continue;
        const depth = dot(toFace, cam.fwd);
        if (depth < 0.2) continue;
        const kind = f.n[1] === 1 ? 'top' : f.n[1] === -1 ? 'bottom' : 'side';
        faces.push({ bx, by, bz, f, depth, color: def.faces[kind], glow: b.type === 'glow', body: b, glass: b.type === 'glass' });
      }
    }
    faces.sort((a, b) => b.depth - a.depth);

    // --- draw faces --------------------------------------------------------
    ctx.lineWidth = 1;
    for (const face of faces) {
      const pts = [];
      let ok = true;
      for (const c of face.f.c) {
        const wp = face.body
          ? [face.body.x - 0.5 + c[0], face.body.y - 0.5 + c[1], face.body.z - 0.5 + c[2]]
          : [face.bx + c[0], face.by + c[1], face.bz + c[2]];
        const p = this.project(wp, cam);
        if (!p) { ok = false; break; }
        pts.push(p);
      }
      if (!ok) continue;
      const fog = Math.min(0.55, face.depth / CFG.viewDistance * 0.7);
      const fill = shadeHex(face.color, face.f.shade * (face.glow ? 1.25 : 1));
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.closePath();
      ctx.globalAlpha = face.glass ? 0.55 : 1;
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      ctx.stroke();
      if (fog > 0.02) {
        ctx.fillStyle = `rgba(255,217,160,${fog * 0.5})`;
        ctx.fill();
      }
    }

    // --- ghost preview -------------------------------------------------------
    if (ghost && ghost.visible) {
      const def = BLOCKS[ghost.type];
      ctx.globalAlpha = 0.45;
      for (const f of FACES) {
        const fc = [ghost.x + 0.5 + f.n[0] * 0.5, ghost.y + 0.5 + f.n[1] * 0.5, ghost.z + 0.5 + f.n[2] * 0.5];
        const toFace = [fc[0] - ex, fc[1] - ey, fc[2] - ez];
        if (dot(f.n, toFace) >= 0) continue;
        const pts = [];
        let ok = true;
        for (const c of f.c) {
          const p = this.project([ghost.x + c[0], ghost.y + c[1], ghost.z + c[2]], cam);
          if (!p) { ok = false; break; }
          pts.push(p);
        }
        if (!ok) continue;
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
        ctx.closePath();
        ctx.fillStyle = shadeHex(def.faces.side, 0.9);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      ctx.lineWidth = 1;
    }

    // --- sunshards: spinning golden diamonds --------------------------------
    for (const s of shards.list) {
      if (s.taken) continue;
      const bob = Math.sin(time * 2 + s.phase) * 0.15;
      const p = this.project([s.x, s.y + bob, s.z], cam);
      if (!p) continue;
      const r = Math.max(4, 16 * p.s * 0.06);
      const pulse = 0.75 + Math.sin(time * 3 + s.phase) * 0.25;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(Math.sin(time * 1.5 + s.phase) * 0.25);
      const g2 = ctx.createRadialGradient(0, 0, 1, 0, 0, r * 2.2);
      g2.addColorStop(0, `rgba(255,220,100,${0.85 * pulse})`);
      g2.addColorStop(1, 'rgba(255,220,100,0)');
      ctx.fillStyle = g2;
      ctx.fillRect(-r * 2.2, -r * 2.2, r * 4.4, r * 4.4);
      ctx.fillStyle = '#ffe27a';
      ctx.strokeStyle = '#b8860b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -r); ctx.lineTo(r * 0.62, 0); ctx.lineTo(0, r); ctx.lineTo(-r * 0.62, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // --- dust particles -------------------------------------------------------
    for (const pt of this.particles) {
      const p = this.project([pt.x, pt.y, pt.z], cam);
      if (!p) continue;
      const r = Math.max(1, pt.size * p.s * 0.35);
      ctx.globalAlpha = Math.max(0, pt.life / pt.max) * 0.8;
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // --- win banner, drawn in-world so screenshots carry it ------------------
    if (state.win) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.font = 'bold 64px Trebuchet MS, Verdana, sans-serif';
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(0, h * 0.3, w, 110);
      ctx.fillStyle = '#ffd75e';
      ctx.shadowColor = '#ff9e00';
      ctx.shadowBlur = 24;
      ctx.fillText('DAWN RESTORED', w / 2, h * 0.3 + 74);
      ctx.restore();
    }
  }
}
