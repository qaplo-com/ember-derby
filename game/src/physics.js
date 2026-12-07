// Ember Derby — physics.
// One job: move the players and the ball, and decide when the ball has
// crossed a goal line. No drawing, no input, no AI choices here — only
// motion, collisions with the walls, and the rules of the ball.

import { BALL, PITCH, PLAYER } from './config.js';
import { awardGoal, blowFullTime, resetForKickoff, withBall } from './world.js';
import { chaseVelocity, decideOnBall, pickReceiver } from './ai.js';

function limit(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function shiftPlayer(player, vx, vy, dt) {
  player.x = limit(player.x + vx * dt, PITCH.x - 30, PITCH.x + PITCH.w + 30);
  player.y = limit(player.y + vy * dt, PITCH.y - 30, PITCH.y + PITCH.h + 30);
  if (Math.hypot(vx, vy) > 10) player.facing = vx >= 0 ? 1 : -1;
}

// Where a pass should be aimed: ahead of the receiver, on his run, so
// he meets the ball instead of waiting for it. The lead follows the
// destination the receiver is already running toward.
export function leadPoint(receiver) {
  const f = BALL.leadSeconds * 1.4;
  return {
    x: receiver.x + (receiver.targetX - receiver.x) * f,
    y: receiver.y + (receiver.targetY - receiver.y) * f,
  };
}

// Strike the ball from `from` toward a point, at a given pace.
export function strikeBall(match, from, targetX, targetY, speed) {
  const dx = targetX - from.x;
  const dy = targetY - from.y;
  const d = Math.hypot(dx, dy) || 1;
  const ball = match.ball;
  ball.vx = (dx / d) * speed;
  ball.vy = (dy / d) * speed;
  ball.owner = null;
  from.hasBall = false;
  ball.lastTouch = from.team;
  return ball;
}

// A shot is placed, not blasted down the middle: aim at the corner
// furthest from where the keeper is standing.
export function takeShot(match, shooter) {
  const goalX = shooter.team === 'home' ? PITCH.x + PITCH.w : PITCH.x;
  const cy = PITCH.y + PITCH.h / 2;
  const keeper = match.players.find(
    (p) => p.team !== shooter.team && p.role === 'keeper',
  );
  const keeperY = keeper ? keeper.y : cy;
  const farCorner = cy + (keeperY < cy ? 1 : -1) * (PITCH.goalHalf - 10);
  const ball = strikeBall(match, shooter, goalX, farCorner, BALL.shotSpeed);
  ball.height = BALL.shotLift;
  return ball;
}

function insideMouth(y) {
  return Math.abs(y - (PITCH.y + PITCH.h / 2)) <= PITCH.goalHalf;
}

// The goal celebration: players freeze, the crowd jumps, confetti
// falls, then the conceding side kicks off again.
function runCelebration(match, dt, rng) {
  match.phaseTime += dt;
  match.crowdExcite = Math.max(0, match.crowdExcite - dt * 0.4);
  for (const piece of match.confetti) {
    piece.vy += 300 * dt;
    piece.x += piece.vx * dt;
    piece.y += piece.vy * dt;
    piece.rot += piece.vr * dt;
    piece.life -= dt;
  }
  match.confetti = match.confetti.filter(
    (p) => p.life > 0 && p.y < PITCH.y + PITCH.h + 40,
  );
  if (match.phaseTime >= 2.5) {
    const conceding = match.goalScorer === 'home' ? 'away' : 'home';
    resetForKickoff(match, conceding, rng);
    match.phase = 'play';
  }
}

// The kick-off beat: a short pause so the scene reads, then play.
function runKickoff(match, dt) {
  match.phaseTime += dt;
  if (match.phaseTime >= 0.9) {
    match.phase = 'play';
    match.phaseTime = 0;
  }
}

// The ball at a carrier's feet: it rides just ahead of him.
function dribbleBall(match, carrier, dt) {
  const ball = match.ball;
  ball.x = carrier.x + carrier.facing * BALL.dribbleOffset;
  ball.y = carrier.y;
  ball.vx = 0;
  ball.vy = 0;
  ball.height = 0;
  ball.trail = [];
  // Hold-time safety: however the carrier got the ball, nobody may sit
  // on it forever. Two seconds is enough to shape a move.
  if (match.holdCarrier === carrier.id) {
    match.holdTime += dt;
  } else {
    match.holdCarrier = carrier.id;
    match.holdTime = 0;
  }
}

// A loose ball: friction, a trail when it flies, and the first player
// it touches gathers it.
function rollLooseBall(match, dt) {
  const ball = match.ball;
  match.holdTime = 0;
  match.holdCarrier = null;
  const decay = Math.pow(BALL.friction, dt);
  ball.vx *= decay;
  ball.vy *= decay;
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  if (ball.height > 0) ball.height = Math.max(0, ball.height - 34 * dt);
  // A fast ball leaves ghosts behind it, so a pass or a shot reads as
  // travelling instead of teleporting.
  if (Math.hypot(ball.vx, ball.vy) > 300) {
    ball.trail.unshift({ x: ball.x, y: ball.y - ball.height });
    if (ball.trail.length > 6) ball.trail.pop();
  } else if (ball.trail.length > 0) {
    ball.trail.pop();
  }
  for (const player of match.players) {
    const d = Math.hypot(player.x - ball.x, player.y - ball.y);
    const catchR = player.role === 'keeper' ? 26 : PLAYER.radius + BALL.radius + 2;
    const driven = Math.hypot(ball.vx, ball.vy) >= 640;
    // A keeper may smother even a driven shot when he is right on it;
    // an outfielder can only gather a ball that has slowed enough.
    if (d < catchR && (player.role === 'keeper' || !driven)) {
      ball.owner = player.id;
      player.hasBall = true;
      ball.lastTouch = player.team;
      ball.vx = 0;
      ball.vy = 0;
      break;
    }
  }
}

// Side walls bounce the ball back in (arcade rules, no throw-ins — the
// game never stalls), except through a goal mouth, which is a goal.
function bounceWalls(match, rng) {
  const ball = match.ball;
  const cy = PITCH.y + PITCH.h / 2;
  if (ball.x < PITCH.x) {
    if (insideMouth(ball.y) && ball.owner === null) {
      awardGoal(match, 'away', rng);
      return true;
    }
    ball.x = PITCH.x;
    ball.vx = Math.abs(ball.vx) * 0.55;
  }
  if (ball.x > PITCH.x + PITCH.w) {
    if (insideMouth(ball.y) && ball.owner === null) {
      awardGoal(match, 'home', rng);
      return true;
    }
    ball.x = PITCH.x + PITCH.w;
    ball.vx = -Math.abs(ball.vx) * 0.55;
  }
  if (ball.y < PITCH.y) {
    ball.y = PITCH.y;
    ball.vy = Math.abs(ball.vy) * 0.55;
  }
  if (ball.y > PITCH.y + PITCH.h) {
    ball.y = PITCH.y + PITCH.h;
    ball.vy = -Math.abs(ball.vy) * 0.55;
  }
  return false;
}

// One slice of open play.
function runPlay(match, human, dt, rng) {
  match.clock -= dt;
  if (match.clock <= 0) {
    match.clock = 0;
    blowFullTime(match);
    return;
  }

  // The human's player. Sprinting drains stamina; tired legs are
  // slower at every pace, so a sprint has to be spent wisely.
  const controlled = match.players.find((p) => p.id === match.controlledId);
  if (controlled) {
    const sprinting = human.sprint && controlled.stamina > 1;
    const tired = controlled.stamina < PLAYER.tiredBelow ? PLAYER.tiredFactor : 1;
    const speed = (sprinting ? PLAYER.sprintSpeed : PLAYER.walkSpeed) * tired;
    controlled.stamina = limit(
      controlled.stamina +
        (sprinting ? -PLAYER.staminaDrain : PLAYER.staminaRegen) * dt,
      0,
      PLAYER.staminaMax,
    );
    controlled.sprinting = sprinting;
    shiftPlayer(controlled, human.vx * speed, human.vy * speed, dt);
  }

  // Everyone else chases their AI destination.
  for (const player of match.players) {
    if (player.id === match.controlledId) continue;
    player.sprinting = false;
    const v = chaseVelocity(player, dt);
    shiftPlayer(player, v.x, v.y, dt);
  }

  // The ball: dribbled, or loose and rolling.
  const carrier = withBall(match);
  if (carrier) {
    dribbleBall(match, carrier, dt);
  } else {
    rollLooseBall(match, dt);
  }

  if (bounceWalls(match, rng)) return;

  // An AI carrier may pass or shoot. Past two seconds of holding, the
  // carrier is made to pass: the backstop that keeps the match moving
  // even when every probabilistic choice above says no.
  const currentCarrier = withBall(match);
  if (currentCarrier && currentCarrier.id !== match.controlledId) {
    let decision = decideOnBall(match, currentCarrier, rng);
    if (!decision && match.holdTime > 2.0) {
      const target = pickReceiver(match, currentCarrier);
      if (target) decision = { type: 'pass', target };
    }
    if (decision && decision.type === 'pass' && decision.target) {
      const lead = leadPoint(decision.target);
      strikeBall(match, currentCarrier, lead.x, lead.y, BALL.passSpeed);
    } else if (decision && decision.type === 'shoot') {
      takeShot(match, currentCarrier);
    }
  }
}

// Step the whole match forward by dt seconds. `human` carries the
// controlled player's wanted velocity and sprint flag; `rng` is the
// match's seeded generator (AI choices only).
export function advanceMatch(match, human, dt, rng) {
  if (match.phase === 'fulltime') return;
  if (match.phase === 'goal') {
    runCelebration(match, dt, rng);
    return;
  }
  if (match.phase === 'kickoff') {
    runKickoff(match, dt);
    return;
  }
  runPlay(match, human, dt, rng);
}
