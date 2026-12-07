// Ember Derby — the game loop.
// One clear job: wire input, AI, physics and rendering together, and run
// the states of a match (kick-off, play, goal, full time). This is the
// file index.html loads; everything else is a module it imports.

import { VIEW_H, VIEW_W } from './config.js';
import { createMatch, controlledPlayer } from './world.js';
import { createInput, isSprinting, moveDirection, takeQueued } from './input.js';
import { updateAI } from './ai.js';
import { kickBall, shootBall, stepMatch } from './physics.js';
import { render } from './render.js';
import { applyShot } from './shots.js';
import { mulberry32 } from './random.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW_W;
canvas.height = VIEW_H;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seed = Number(params.get('seed') ?? '1') || 1;
const rng = mulberry32(seed * 7919 + 13);

const match = createMatch(rng);
const input = createInput(canvas);
let paused = false;
let lastTime = performance.now();
// In shot mode the scene is frozen: the frame is the same every load,
// so a screenshot catches the game exactly as staged.
const shotMode = shot !== null;
if (shotMode) applyShot(match, shot, rng);

function nearestHomeToBall() {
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

function handleQueued(queued) {
  if (queued.pause) paused = !paused;
  if (paused) return;
  if (queued.restart && match.phase === 'fulltime') {
    const fresh = createMatch(mulberry32((Math.random() * 1e9) | 0));
    Object.assign(match, fresh);
    return;
  }
  if (match.phase !== 'play') return;
  if (queued.switchPlayer) {
    const next = nearestHomeToBall();
    if (next) match.controlledId = next.id;
    return;
  }
  const me = controlledPlayer(match);
  if (!me || !me.hasBall) return;
  if (queued.shoot) {
    shootBall(match, me);
    return;
  }
  if (queued.click) {
    // Pass toward the click: to the teammate nearest where you pointed.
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
    if (best) kickBall(match, me, best.x, best.y, 520);
  }
}

function frame(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  const queued = takeQueued(input);
  handleQueued(queued);

  if (!shotMode && !paused && match.phase !== 'fulltime') {
    // When the Herons win the ball, control jumps to the Fox nearest it.
    const before = match.ball.lastTouch;
    const dir = moveDirection(input);
    updateAI(match, dt);
    stepMatch(match, { vx: dir.x, vy: dir.y, sprint: isSprinting(input) }, dt, rng);
    if (before === 'home' && match.ball.lastTouch === 'away' && match.phase === 'play') {
      const next = nearestHomeToBall();
      if (next) match.controlledId = next.id;
    }
  }

  // Shot scenes render at a fixed moment, so the crowd is caught mid-bounce.
  const time = shotMode ? 1.2 : now / 1000;
  render(ctx, match, time);
  document.getElementById('status').textContent =
    match.phase === 'fulltime'
      ? `Full time: Ember Foxes ${match.score.home}, Harbor Herons ${match.score.away}. Press R to play again.`
      : `Ember Foxes ${match.score.home}, Harbor Herons ${match.score.away}. ${Math.ceil(match.clock)} seconds left.`;
  requestAnimationFrame(frame);
}

// Expose the match for play-testing from the console.
window.__emberDerby = { match };
requestAnimationFrame(frame);
