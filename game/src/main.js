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

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW_W;
canvas.height = VIEW_H;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seed = Number(params.get('seed') ?? '1') || 1;
const rng = mulberry32(seed * 7919 + 13);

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

function closestFoxToBall() {
  const ball = match.ball;
  let best = null;
  let bestD = Infinity;
  for (const p of match.players) {
    if (p.team !== 'home' || p.role === 'keeper') continue;
    const d = Math.hypot(p.x - ball.x, p.y - ball.y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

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
  if (queued.switchPlayer) {
    const next = closestFoxToBall();
    if (next) match.controlledId = next.id;
    return;
  }
  const me = controlled(match);
  if (!me || !me.hasBall) return;
  if (queued.shoot) {
    takeShot(match, me);
    return;
  }
  if (queued.click) {
    // Pass toward the click: to the teammate nearest where you pointed,
    // leading him on his run so the ball arrives where he is going.
    let best = null;
    let bestD = Infinity;
    for (const p of match.players) {
      if (p.team !== 'home' || p.id === me.id || p.role === 'keeper') continue;
      const d = Math.hypot(p.x - queued.click.x, p.y - queued.click.y);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    if (best) {
      const lead = leadPoint(best);
      strikeBall(match, me, lead.x, lead.y, 520);
    }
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

function tick(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  const queued = drainQueued(input);
  applyQueued(queued);

  if (!staging && !paused && match.phase !== 'fulltime') {
    // When the Herons win the ball, control jumps to the Fox nearest it.
    const before = match.ball.lastTouch;
    const dir = wantedDirection(input);
    refreshAI(match, dt);
    advanceMatch(match, { vx: dir.x, vy: dir.y, sprint: wantsSprint(input) }, dt, rng);
    if (before === 'home' && match.ball.lastTouch === 'away' && match.phase === 'play') {
      const next = closestFoxToBall();
      if (next) match.controlledId = next.id;
    }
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
