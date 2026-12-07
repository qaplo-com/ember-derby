// Ember Derby — screenshot scenes.
// One job: put the match into a fixed, readable state for each shot,
// the same way every time for a given seed. This is the kit's own
// pattern (the starter's shots.json drives ?shot=…&seed=…): the scenes
// are real renders of the game's own code, frozen mid-play so a
// screenshot catches the game at its best.

import { PITCH } from './config.js';
import { controlled, resetForKickoff, burstConfetti } from './world.js';

// In shot mode nothing steps the match, so confetti spawned at the goal
// mouth would sit in one tight clump. Age it by hand so the screenshot
// catches it mid-air, spread over the goal.
function ageConfetti(pieces, seconds) {
  for (const piece of pieces) {
    piece.x += piece.vx * seconds;
    piece.y += piece.vy * seconds + 0.5 * 300 * seconds * seconds;
    piece.rot += piece.vr * seconds;
    piece.life -= seconds;
  }
}

// Spread the outfielders around a point, for a mid-play scene.
function spreadOutfield(match, rng, cx, cy, spreadX, spreadY) {
  const midX = PITCH.x + PITCH.w / 2;
  const midY = PITCH.y + PITCH.h / 2;
  for (const player of match.players) {
    if (player.role === 'keeper') continue;
    player.x = midX + (rng() - 0.5) * spreadX + (cx - midX) * 0.4;
    player.y = midY + (rng() - 0.5) * spreadY + (cy - midY) * 0.4;
    player.x = Math.max(PITCH.x + 20, Math.min(PITCH.x + PITCH.w - 20, player.x));
    player.y = Math.max(PITCH.y + 20, Math.min(PITCH.y + PITCH.h - 20, player.y));
  }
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
    const passer = match.players.find((p) => p.id === 'home-3');
    passer.x = PITCH.x + PITCH.w * 0.5;
    passer.y = cy + 60;
    passer.hasBall = false;
    const captain = controlled(match);
    captain.x = PITCH.x + PITCH.w * 0.78;
    captain.y = cy - 80;
    match.ball.owner = null;
    match.ball.x = (passer.x + captain.x) / 2;
    match.ball.y = (passer.y + captain.y) / 2;
    match.ball.vx = 380;
    match.ball.vy = -190;
    match.ball.lastTouch = 'home';
    // The trail is what makes the pass read as moving in a still shot.
    match.ball.trail = [];
    for (let i = 1; i <= 5; i++) {
      match.ball.trail.push({
        x: match.ball.x - match.ball.vx * 0.03 * i,
        y: match.ball.y - match.ball.vy * 0.03 * i,
      });
    }
    spreadOutfield(match, rng, captain.x, captain.y, 700, 340);
    passer.x = PITCH.x + PITCH.w * 0.5;
    passer.y = cy + 60;
    captain.x = PITCH.x + PITCH.w * 0.78;
    captain.y = cy - 80;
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
