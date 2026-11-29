// FALLWARD — make.fun hand-in program (Node 22, standard library only).
//
// Copies game/ and screenshots/ into the output directory and writes
// /output/dossier.json with buildDossier from vendor/makefun-game.ts.
// Running it twice over the same tree writes byte-identical output.
//
//   MAKEFUN_OUTPUT_DIR=out node main.ts
//
// With no MAKEFUN_OUTPUT_DIR set it writes to /output (the platform's path).

import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { buildDossier } from './vendor/makefun-game.ts';

// The dossier caps the bounty's gate hands to buildDossier.
const DOSSIER_CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
} as const;

const repoRoot = resolve(import.meta.dirname ?? '.');
const outDir = resolve(process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

function fail(message: string): never {
  console.error(`main.ts: ${message}`);
  process.exit(1);
}

const gameDir = join(repoRoot, 'game');
const shotsDir = join(repoRoot, 'screenshots');
if (!existsSync(gameDir)) fail('game/: no such directory');
if (!existsSync(join(gameDir, 'index.html'))) fail('game/index.html: no such file');
if (!existsSync(shotsDir)) fail('screenshots/: no such directory');
const shots = readdirSync(shotsDir).filter((f) => /\.(png|jpe?g)$/i.test(f));
if (shots.length === 0) fail('screenshots/: no image files (buildDossier needs at least one)');

// Start from a clean output directory so a second run cannot inherit
// stale files from an earlier tree (and so two runs are byte-identical).
// Clear only the directory's CONTENTS, never the directory itself:
// the grader mounts /output, and removing the mount point breaks the run.
mkdirSync(outDir, { recursive: true });
for (const entry of readdirSync(outDir)) {
  rmSync(join(outDir, entry), { recursive: true, force: true });
}

cpSync(gameDir, join(outDir, 'game'), { recursive: true });
cpSync(shotsDir, join(outDir, 'screenshots'), { recursive: true });

const dossier = buildDossier(outDir, DOSSIER_CAPS);
writeFileSync(join(outDir, 'dossier.json'), dossier);

console.log(`main.ts: wrote ${outDir} (dossier.json ${dossier.length} bytes)`);
