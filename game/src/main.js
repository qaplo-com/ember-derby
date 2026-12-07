// Ember Derby — the game loop.
// One job: wire input, AI, physics and rendering together, and run the
// states of a match (kick-off, play, goal, full time). This is the file
// index.html loads; everything else is a module it imports.

import { VIEW_H, VIEW_W } from './config.js';
import { controlled, newMatch } from './world.js';
import { drainQueued, listenForInput, wantedDirection, wantsSprint } from './input.js';
import { refreshAI } from './ai.js';
import { advanceMatch, leadPoint, strikeBall, takeShot } from './physics.js';
import { render } from './render.js';
import { stageScene } from './shots.js';
import { mulberry32 } from './random.js';

// The boot state: the canvas, the match seed, and the scene the URL
// asks for. The seed is stretched (×7919+13) so seed 1 and seed 2
// play different matches.
function bootState() {
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  canvas.width = VIEW_W;
  canvas.height = VIEW_H;
  const params = new URLSearchParams(window.location.search);
  const shot = params.get('shot');
  const seed = Number(params.get('seed') ?? '1') || 1;
  return { canvas, ctx, shot, seed, rng: mulberry32(seed * 7919 + 13) };
}

const { canvas, ctx, shot, seed, rng } = bootState();

const match = newMatch(rng);
const input = listenForInput(canvas);
let paused = false;
let lastTime = performance.now();
// Restarts draw their seed from a counter, so a rematch is a fresh
// draw rather than the same match twice.
let restartSeed = seed * 7919 + 13;
// In shot mode the scene is frozen: the frame is the same on every
// load, so a screenshot catches the game exactly as staged.
const staging = shot !== null;
if (staging) stageScene(match, shot, rng);

// The closest of a list to a point, by distance.
function closestBy(players, x, y) {
  let best = null;
  let bestD = Infinity;
  for (const p of players) {
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

// The nearest Fox outfielder to a point: the switch target, and the
// pass target when the player clicks. Keepers are never picked, and
// the passer himself is skipped when a point is given to exclude.
function nearestFox(match, x, y, excludeId) {
  const candidates = match.players.filter(
    (p) => p.team === 'home' && p.role !== 'keeper' && p.id !== excludeId,
  );
  return closestBy(candidates, x, y);
}

// One queued action, as a handler. Each returns true when it has
// spent the queue, so the first action that fires ends the frame's
// handling — a press does exactly one thing. Pause and restart are
// handled before the table (they work outside play, the table does not).
const QUEUE_HANDLERS = [
  {
    when: (queued) => queued.switchPlayer,
    run: () => {
      const next = nearestFox(match, match.ball.x, match.ball.y);
      if (next) match.controlledId = next.id;
      return true;
    },
  },
  {
    when: (queued) => queued.shoot,
    run: () => {
      const me = controlled(match);
      if (me && me.hasBall) takeShot(match, me);
      return true;
    },
  },
  {
    when: (queued) => queued.click,
    run: () => {
      const me = controlled(match);
      if (!me || !me.hasBall) return true;
      // Pass toward the click: to the teammate nearest where you
      // pointed, leading him on his run so the ball arrives where
      // he is going.
      const best = nearestFox(match, queued.click.x, queued.click.y, me.id);
      if (best) {
        const lead = leadPoint(best);
        strikeBall(match, me, lead.x, lead.y, 520);
      }
      return true;
    },
  },
];

function applyQueued(queued) {
  if (queued.pause) paused = !paused;
  if (paused) return;
  if (queued.restart && match.phase === 'fulltime') {
    restartSeed += 7919;
    const fresh = newMatch(mulberry32(restartSeed));
    Object.assign(match, fresh);
    return;
  }
  if (match.phase !== 'play') return;
  for (const handler of QUEUE_HANDLERS) {
    if (handler.when(queued) && handler.run()) return;
  }
}

function updateStatusLine() {
  const el = document.getElementById('status');
  if (match.phase === 'fulltime') {
    el.textContent = `Full time — Ember Foxes ${match.score.home} · Harbor Herons ${match.score.away}. Press R for a rematch.`;
  } else {
    el.textContent = `Ember Foxes ${match.score.home}, Harbor Herons ${match.score.away}. ${Math.ceil(match.clock)} seconds left.`;
  }
}

// One frame of the live match: AI, physics, and the steal-back rule —
// when the Herons win the ball, control jumps to the Fox nearest it.
function stepLive(dt) {
  const before = match.ball.lastTouch;
  const dir = wantedDirection(input);
  refreshAI(match, dt);
  advanceMatch(match, { vx: dir.x, vy: dir.y, sprint: wantsSprint(input) }, dt, rng);
  if (before === 'home' && match.ball.lastTouch === 'away' && match.phase === 'play') {
    const next = nearestFox(match, match.ball.x, match.ball.y);
    if (next) match.controlledId = next.id;
  }
}

function tick(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  const queued = drainQueued(input);
  applyQueued(queued);

  if (!staging && !paused && match.phase !== 'fulltime') {
    stepLive(dt);
  }

  // Shot scenes render at a fixed moment, so the crowd is caught mid-bounce.
  const time = staging ? 1.2 : now / 1000;
  render(ctx, match, time);
  updateStatusLine();
  requestAnimationFrame(tick);
}

// Expose the match for play-testing from the console.
window.__emberDerby = { match };
requestAnimationFrame(tick);
