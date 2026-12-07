// Ember Derby — screenshot scenes.
// One job: put the match into a fixed, readable state for each shot,
// the same way every time for a given seed. This is the kit's own
// pattern (the starter's shots.json drives ?shot=…&seed=…): the scenes
// are real renders of the game's own code, frozen mid-play so a
// screenshot catches the game at its best.

import { PITCH } from './config.js';
import { controlled, resetForKickoff, burstConfetti } from './world.js';

// One confetti piece, aged by hand: it keeps its velocity, falls
// under gravity, spins, and burns out.
function stepConfettiPiece(piece, seconds) {
  piece.x += piece.vx * seconds;
  piece.y += piece.vy * seconds + 0.5 * 300 * seconds * seconds;
  piece.rot += piece.vr * seconds;
  piece.life -= seconds;
}

// In shot mode nothing steps the match, so confetti spawned at the goal
// mouth would sit in one tight clump. Age it by hand so the screenshot
// catches it mid-air, spread over the goal.
function ageConfetti(pieces, seconds) {
  for (const piece of pieces) stepConfettiPiece(piece, seconds);
}

// Keep a staged player inside the pitch, twenty units off the edge.
function clampToPitch(value, low, high) {
  return Math.max(low, Math.min(high, value));
}

// Spread the outfielders around a point, for a mid-play scene.
function spreadOutfield(match, rng, cx, cy, spreadX, spreadY) {
  const midX = PITCH.x + PITCH.w / 2;
  const midY = PITCH.y + PITCH.h / 2;
  for (const player of match.players) {
    if (player.role === 'keeper') continue;
    const jx = midX + (rng() - 0.5) * spreadX + (cx - midX) * 0.4;
    const jy = midY + (rng() - 0.5) * spreadY + (cy - midY) * 0.4;
    player.x = clampToPitch(jx, PITCH.x + 20, PITCH.x + PITCH.w - 20);
    player.y = clampToPitch(jy, PITCH.y + 20, PITCH.y + PITCH.h - 20);
  }
}

// The through ball of the 'play' scene: the No. 8 has just slipped
// it to the captain, who is running onto it toward the far post.
// Returns the two marks, so the scene can put the passer and captain
// back on them after the outfield is spread around them.
function stageThroughBall(match, cy) {
  const passer = match.players.find((p) => p.id === 'home-3');
  const captain = controlled(match);
  const spots = {
    passer: { x: PITCH.x + PITCH.w * 0.5, y: cy + 60 },
    captain: { x: PITCH.x + PITCH.w * 0.78, y: cy - 80 },
  };
  passer.x = spots.passer.x;
  passer.y = spots.passer.y;
  passer.hasBall = false;
  captain.x = spots.captain.x;
  captain.y = spots.captain.y;
  const ball = match.ball;
  ball.owner = null;
  ball.x = (passer.x + captain.x) / 2;
  ball.y = (passer.y + captain.y) / 2;
  ball.vx = 380;
  ball.vy = -190;
  ball.lastTouch = 'home';
  // The trail is what makes the pass read as moving in a still shot.
  ball.trail = [];
  for (let i = 1; i <= 5; i++) {
    ball.trail.push({
      x: ball.x - ball.vx * 0.03 * i,
      y: ball.y - ball.vy * 0.03 * i,
    });
  }
  return spots;
}

// The shared opening of a scene: fresh kick-off, then the scene sets
// its own phase, clock and score on top.
function stageBase(match, rng, phase, clock, home, away) {
  resetForKickoff(match, 'home', rng);
  match.phase = phase;
  match.phaseTime = 0;
  match.clock = clock;
  match.score = { home, away };
}

export function stageScene(match, shot, rng) {
  const cy = PITCH.y + PITCH.h / 2;
  if (shot === 'start') {
    // Kick-off: both teams in formation, 0-0, the clock untouched.
    resetForKickoff(match, 'home', rng);
    match.clock = 120;
    return;
  }
  if (shot === 'play') {
    // Mid-match: Ember lead 1-0, 1:12 left, and the move is on — the
    // No. 8 has just slipped a through ball to the captain, who is
    // running onto it toward the far post, the Herons pressing.
    stageBase(match, rng, 'play', 72, 1, 0);
    const spots = stageThroughBall(match, cy);
    spreadOutfield(match, rng, spots.captain.x, spots.captain.y, 700, 340);
    // spreadOutfield moves everyone; put the passer and captain back
    // on their marks so the through ball reads.
    const passer = match.players.find((p) => p.id === 'home-3');
    const captain = controlled(match);
    passer.x = spots.passer.x;
    passer.y = spots.passer.y;
    captain.x = spots.captain.x;
    captain.y = spots.captain.y;
    return;
  }
  if (shot === 'goal') {
    // The moment after a goal: the ball in the Herons' net, the crowd
    // on its feet, GOAL! across the screen, 1-0 to the Foxes.
    stageBase(match, rng, 'goal', 96, 1, 0);
    match.phaseTime = 0.4;
    match.goalScorer = 'home';
    match.crowdExcite = 1;
    match.ball.owner = null;
    match.ball.x = PITCH.x + PITCH.w - 4;
    match.ball.y = cy + 10;
    match.ball.vx = 0;
    match.ball.vy = 0;
    burstConfetti(match, 'home', rng);
    ageConfetti(match.confetti, 0.6);
    match.log.push('Ember Foxes strike — 1 : 0');
    spreadOutfield(match, rng, PITCH.x + PITCH.w - 200, cy, 500, 300);
    return;
  }
  if (shot === 'end') {
    // Full time: 2-1 to the Foxes, the final whistle blown.
    stageBase(match, rng, 'fulltime', 0, 2, 1);
    match.goalScorer = null;
    match.crowdExcite = 0.4;
    match.ball.owner = null;
    match.ball.x = PITCH.x + PITCH.w / 2;
    match.ball.y = cy;
    match.log.push('Ember Foxes strike — 1 : 0');
    match.log.push('Harbor Herons strike — 1 : 1');
    match.log.push('Ember Foxes strike — 2 : 1');
    return;
  }
  // An unknown shot name: leave the match as a fresh kick-off.
  resetForKickoff(match, 'home', rng);
}
