// Ember Derby — screenshot scenes.
// One clear job: put the match into a fixed, readable state for each
// screenshot, the same way every time for a given seed. This is the
// kit's own pattern (the starter's shots.json drives ?shot=…&seed=…):
// the scenes are real renders of the game's own code, frozen mid-play
// so a screenshot catches the game at its best.

import { PITCH } from './config.js';
import { controlledPlayer, resetKickoff, spawnConfetti } from './world.js';

// In shot mode nothing steps the match, so confetti spawned at the goal
// mouth would sit in one tight clump. Advance it by hand so the
// screenshot catches it mid-air, spread over the goal.
function settleConfetti(pieces, seconds) {
  for (const piece of pieces) {
    piece.x += piece.vx * seconds;
    piece.y += piece.vy * seconds + 0.5 * 300 * seconds * seconds;
    piece.rot += piece.vr * seconds;
    piece.life -= seconds;
  }
}

// Spread the outfield players around a point, for a mid-play scene.
function scatter(match, rng, cx, cy, spreadX, spreadY) {
  for (const player of match.players) {
    if (player.role === 'keeper') continue;
    player.x = PITCH.x + PITCH.w / 2 + (rng() - 0.5) * spreadX + (cx - (PITCH.x + PITCH.w / 2)) * 0.4;
    player.y = PITCH.y + PITCH.h / 2 + (rng() - 0.5) * spreadY + (cy - (PITCH.y + PITCH.h / 2)) * 0.4;
    player.x = Math.max(PITCH.x + 20, Math.min(PITCH.x + PITCH.w - 20, player.x));
    player.y = Math.max(PITCH.y + 20, Math.min(PITCH.y + PITCH.h - 20, player.y));
  }
}

export function applyShot(match, shot, rng) {
  const cy = PITCH.y + PITCH.h / 2;
  if (shot === 'start') {
    // Kick-off: both teams in formation, 0-0, the clock untouched.
    resetKickoff(match, 'home', rng);
    match.clock = 120;
    return;
  }
  if (shot === 'play') {
    // Mid-match: Ember lead 1-0, 1:12 left, and the move is on — the
    // captain has just released a pass upfield to the No. 8, the ball
    // travelling between them with its trail behind it, Herons pressing.
    resetKickoff(match, 'home', rng);
    match.phase = 'play';
    match.phaseTime = 0;
    match.clock = 72;
    match.score = { home: 1, away: 0 };
    const captain = controlledPlayer(match);
    captain.x = PITCH.x + PITCH.w * 0.55;
    captain.y = cy + 40;
    captain.hasBall = false;
    const target = match.players.find((p) => p.id === 'home-3');
    target.x = PITCH.x + PITCH.w * 0.8;
    target.y = cy - 70;
    match.ball.owner = null;
    match.ball.x = (captain.x + target.x) / 2;
    match.ball.y = (captain.y + target.y) / 2;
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
    scatter(match, rng, captain.x, captain.y, 700, 340);
    captain.x = PITCH.x + PITCH.w * 0.55;
    captain.y = cy + 40;
    target.x = PITCH.x + PITCH.w * 0.8;
    target.y = cy - 70;
    return;
  }
  if (shot === 'goal') {
    // The moment after a goal: the ball in the Herons' net, the crowd
    // on its feet, GOAL! across the screen, 1-0 to the Foxes.
    resetKickoff(match, 'home', rng);
    match.phase = 'goal';
    match.phaseTime = 0.4;
    match.clock = 96;
    match.score = { home: 1, away: 0 };
    match.goalScorer = 'home';
    match.crowdExcite = 1;
    match.ball.owner = null;
    match.ball.x = PITCH.x + PITCH.w - 4;
    match.ball.y = cy + 10;
    match.ball.vx = 0;
    match.ball.vy = 0;
    spawnConfetti(match, 'home', rng);
    settleConfetti(match.confetti, 0.45);
    match.log.push('Ember Foxes score — 1 : 0');
    scatter(match, rng, PITCH.x + PITCH.w - 200, cy, 500, 300);
    return;
  }
  if (shot === 'end') {
    // Full time: 2-1 to the Foxes, the final whistle blown.
    resetKickoff(match, 'home', rng);
    match.phase = 'fulltime';
    match.phaseTime = 0;
    match.clock = 0;
    match.score = { home: 2, away: 1 };
    match.goalScorer = null;
    match.crowdExcite = 0.4;
    match.ball.owner = null;
    match.ball.x = PITCH.x + PITCH.w / 2;
    match.ball.y = cy;
    match.log.push('Ember Foxes score — 1 : 0');
    match.log.push('Harbor Herons score — 1 : 1');
    match.log.push('Ember Foxes score — 2 : 1');
    return;
  }
  // Unknown shot name: leave the match as a fresh kick-off.
  resetKickoff(match, 'home', rng);
}
