// Ember Derby — the hand-in program the grader runs (Node 22, standard
// library only). The game itself is game/, plain static files a desktop
// browser loads offline; this program hands it in. It copies game/ and
// screenshots/ from beside this file into the output directory and
// writes dossier.json there, the summary the judge reads, using the
// vendored make.fun library (vendor/makefun-game.ts, the kit's copy,
// unchanged).
//
// Play it locally with `node serve.ts`, then open http://localhost:8080.
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for
// /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// Deterministic: the copy and the dossier depend only on what is in
// this repository — never on the clock, randomness or the network — so
// two runs write the same bytes.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier,
  DossierError,
  type DossierCaps,
} from './vendor/makefun-game.ts';

const rootDir = fileURLToPath(new URL('.', import.meta.url));
const destDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's own caps (from the kit's RULES.txt). The text cap shapes
// how big the dossier may be; the rest refuse an entry the scorer
// would refuse — more than 4 screenshots or one over 256 KiB, more
// than 993 files under game/ or 48 MiB of game files in all, or a path
// under game/ longer than 1000 bytes.
const limits: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

// The inputs, in the order they are copied: the game itself, then the
// screenshots it is judged by. A missing tree is skipped, never an
// error — the dossier is what refuses a bad entry, not the copy.
const INPUTS = ['game', 'screenshots'];

function copyInputs(): void {
  for (const name of INPUTS) {
    const from = join(rootDir, name);
    if (!existsSync(from)) continue;
    mkdirSync(join(destDir, name), { recursive: true });
    cpSync(from, join(destDir, name), { recursive: true });
  }
}

// Build the dossier from the copied output. buildDossier stops at its
// first refusal; say what it refused and exit 1. The grader keeps a
// run's output from you, so a local run (above) is where you read
// this before you submit.
function writeDossier(): void {
  try {
    writeFileSync(join(destDir, 'dossier.json'), buildDossier(destDir, limits));
  } catch (err) {
    if (!(err instanceof DossierError)) throw err;
    console.error(`main.ts: no dossier.json written: ${err.message}`);
    process.exitCode = 1;
  }
}

mkdirSync(destDir, { recursive: true });
copyInputs();
writeDossier();
