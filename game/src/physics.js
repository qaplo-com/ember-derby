// Ember Derby — physics.
// One clear job: move the players and the ball, and decide when the ball
// crosses a goal line. No drawing, no input, no AI decisions here.

import { BALL, PITCH, PLAYER } from './config.js';
import { ballCarrier, endMatch, registerGoal, resetKickoff } from './world.js';
import { aiBallDecision, aiVelocity, choosePassTarget } from './ai.js';

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function movePlayer(player, vx, vy, dt) {
  player.x = clamp(player.x + vx * dt, PITCH.x - 30, PITCH.x + PITCH.w + 30);
  player.y = clamp(player.y + vy * dt, PITCH.y - 30, PITCH.y + PITCH.h + 30);
  if (Math.hypot(vx, vy) > 10) player.facing = vx >= 0 ? 1 : -1;
}

// Kick the ball from `from` toward a point, at a given speed.
export function kickBall(match, from, targetX, targetY, speed) {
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

export function shootBall(match, shooter) {
  const goalX = shooter.team === 'home' ? PITCH.x + PITCH.w : PITCH.x;
  const goalY = PITCH.y + PITCH.h / 2;
  const ball = kickBall(match, shooter, goalX, goalY, BALL.shotSpeed);
  ball.height = BALL.shotLift;
  return ball;
}

function goalMouthContains(y) {
  return Math.abs(y - (PITCH.y + PITCH.h / 2)) <= PITCH.goalHalf;
}

// Step the whole match forward by dt seconds. `human` carries the
// controlled player's requested velocity and queued actions; `rng` is
// the match's seeded generator (AI decisions only).
export function stepMatch(match, human, dt, rng) {
  if (match.phase === 'fulltime') return;

  // Goal celebration: freeze the players, let the crowd jump and the
  // confetti fall, then kick off.
  if (match.phase === 'goal') {
    match.phaseTime += dt;
    match.crowdExcite = Math.max(0, match.crowdExcite - dt * 0.4);
    for (const piece of match.confetti) {
      piece.vy += 300 * dt;
      piece.x += piece.vx * dt;
      piece.y += piece.vy * dt;
      piece.rot += piece.vr * dt;
      piece.life -= dt;
    }
    match.confetti = match.confetti.filter((p) => p.life > 0 && p.y < PITCH.y + PITCH.h + 40);
    if (match.phaseTime >= 2.5) {
      const conceding = match.goalScorer === 'home' ? 'away' : 'home';
      resetKickoff(match, conceding, rng);
      match.phase = 'play';
    }
    return;
  }

  // Kickoff: a short beat so the screenshot reads, then play begins.
  if (match.phase === 'kickoff') {
    match.phaseTime += dt;
    if (match.phaseTime >= 0.9) {
      match.phase = 'play';
      match.phaseTime = 0;
    }
    return;
  }

  // --- play ---
  match.clock -= dt;
  if (match.clock <= 0) {
    match.clock = 0;
    endMatch(match);
    return;
  }

  // Human-controlled player.
  const controlled = match.players.find((p) => p.id === match.controlledId);
  if (controlled) {
    const sprinting = human.sprint && controlled.stamina > 1;
    const speed = sprinting ? PLAYER.sprintSpeed : PLAYER.walkSpeed;
    controlled.stamina = clamp(
      controlled.stamina + (sprinting ? -PLAYER.staminaDrain : PLAYER.staminaRegen) * dt,
      0,
      PLAYER.staminaMax,
    );
    movePlayer(controlled, human.vx * speed, human.vy * speed, dt);
  }

  // AI players chase their targets.
  for (const player of match.players) {
    if (player.id === match.controlledId) continue;
    const v = aiVelocity(player, dt);
    movePlayer(player, v.x, v.y, dt);
  }

  // The ball: carried (dribble) or loose (physics).
  const ball = match.ball;
  const carrier = ballCarrier(match);
  if (carrier) {
    const ahead = carrier.facing;
    ball.x = carrier.x + ahead * BALL.dribbleOffset;
    ball.y = carrier.y;
    ball.vx = 0;
    ball.vy = 0;
    ball.height = 0;
    ball.trail = [];
    // Hold-time safety: however the carrier got the ball, nobody may
    // sit on it forever. Two seconds is enough to shape a move.
    if (match.holdCarrier === carrier.id) {
      match.holdTime += dt;
    } else {
      match.holdCarrier = carrier.id;
      match.holdTime = 0;
    }
  } else {
    match.holdTime = 0;
    match.holdCarrier = null;
    const decay = Math.pow(BALL.friction, dt);
    ball.vx *= decay;
    ball.vy *= decay;
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    if (ball.height > 0) ball.height = Math.max(0, ball.height - 34 * dt);
    // A fast loose ball leaves a trail behind it, so a pass or shot
    // reads as travelling, not teleporting.
    if (Math.hypot(ball.vx, ball.vy) > 300) {
      ball.trail.unshift({ x: ball.x, y: ball.y - ball.height });
      if (ball.trail.length > 6) ball.trail.pop();
    } else if (ball.trail.length > 0) {
      ball.trail.pop();
    }
    // A loose ball is caught by the first player it touches.
    for (const player of match.players) {
      const d = Math.hypot(player.x - ball.x, player.y - ball.y);
      const catchR = player.role === 'keeper' ? 26 : PLAYER.radius + BALL.radius + 2;
      if (d < catchR && Math.hypot(ball.vx, ball.vy) < 640) {
        ball.owner = player.id;
        player.hasBall = true;
        ball.lastTouch = player.team;
        ball.vx = 0;
        ball.vy = 0;
        break;
      }
    }
  }

  // Ball out of the pitch: side walls bounce it back in play (arcade
  // rules, no throw-ins — the game never stalls), except through a goal.
  const cy = PITCH.y + PITCH.h / 2;
  if (ball.x < PITCH.x) {
    if (goalMouthContains(ball.y) && ball.owner === null) {
      registerGoal(match, 'away', rng);
      return;
    }
    ball.x = PITCH.x;
    ball.vx = Math.abs(ball.vx) * 0.55;
  }
  if (ball.x > PITCH.x + PITCH.w) {
    if (goalMouthContains(ball.y) && ball.owner === null) {
      registerGoal(match, 'home', rng);
      return;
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

  // An AI carrier may pass or shoot. Past two seconds of holding, the
  // carrier is forced to pass: this is the backstop that keeps the
  // match moving even if every probabilistic decision above says no.
  const currentCarrier = ballCarrier(match);
  if (currentCarrier && currentCarrier.id !== match.controlledId) {
    let decision = aiBallDecision(match, currentCarrier, rng);
    if (!decision && match.holdTime > 2.0) {
      const target = choosePassTarget(match, currentCarrier);
      if (target) decision = { type: 'pass', target };
    }
    if (decision && decision.type === 'pass' && decision.target) {
      kickBall(match, currentCarrier, decision.target.x, decision.target.y, BALL.passSpeed);
    } else if (decision && decision.type === 'shoot') {
      shootBall(match, currentCarrier);
    }
  }
}
