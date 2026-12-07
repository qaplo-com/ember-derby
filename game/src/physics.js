// Ember Derby — physics.
// One job: move the players and the ball, and decide when the ball has
// crossed a goal line. No drawing, no input, no AI choices here — only
// motion, collisions with the walls, and the rules of the ball.
//
// The match steps through a table of phase handlers, and the walls are
// one spec walked in order, so the flow of a frame is readable in one
// place instead of spread over branches.

import { BALL, PITCH, PLAYER } from './config.js';
import { awardGoal, blowFullTime, resetForKickoff, withBall } from './world.js';
import { chaseVelocity, decideOnBall, pickReceiver } from './ai.js';

function limit(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

// Move a player, clamped to the pitch plus a margin, and turn him to
// face the way he is running when he is actually moving.
function shiftPlayer(player, vx, vy, dt) {
  player.x = limit(player.x + vx * dt, PITCH.x - 30, PITCH.x + PITCH.w + 30);
  player.y = limit(player.y + vy * dt, PITCH.y - 30, PITCH.y + PITCH.h + 30);
  const moving = Math.hypot(vx, vy) > 10;
  if (moving) player.facing = vx >= 0 ? 1 : -1;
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

// Strike the ball from `from` toward a point, at a given pace. The
// direction is the unit vector from the striker to the target.
export function strikeBall(match, from, targetX, targetY, speed) {
  const dx = targetX - from.x;
  const dy = targetY - from.y;
  const d = Math.hypot(dx, dy) || 1;
  const ux = dx / d;
  const uy = dy / d;
  const ball = match.ball;
  ball.vx = ux * speed;
  ball.vy = uy * speed;
  ball.owner = null;
  from.hasBall = false;
  ball.lastTouch = from.team;
  return ball;
}

// The corner a shot is placed in: the one furthest from where the
// keeper is standing, ten units off the post. A shot is placed, not
// blasted down the middle.
function farCornerY(keeperY) {
  const cy = PITCH.y + PITCH.h / 2;
  const awayFromKeeper = keeperY < cy ? 1 : -1;
  return cy + awayFromKeeper * (PITCH.goalHalf - 10);
}

export function takeShot(match, shooter) {
  const attackingRight = shooter.team === 'home';
  const goalX = attackingRight ? PITCH.x + PITCH.w : PITCH.x;
  const keeper = match.players.find(
    (p) => p.team !== shooter.team && p.role === 'keeper',
  );
  const keeperY = keeper ? keeper.y : PITCH.y + PITCH.h / 2;
  const ball = strikeBall(match, shooter, goalX, farCornerY(keeperY), BALL.shotSpeed);
  ball.height = BALL.shotLift;
  return ball;
}

// Is this height inside the goal mouth? A ball crossing a goal-side
// wall within half the mouth's height of its centre is in.
function insideMouth(y) {
  const cy = PITCH.y + PITCH.h / 2;
  return Math.abs(y - cy) <= PITCH.goalHalf;
}

// The goal celebration: players freeze, the crowd jumps, confetti
// falls, then the conceding side kicks off again.
function runCelebration(match, dt, rng) {
  match.phaseTime += dt;
  match.crowdExcite = Math.max(0, match.crowdExcite - dt * 0.4);
  // Walk the confetti backwards so a spent piece can be cut out
  // without shifting the pieces still to fall.
  for (let i = match.confetti.length - 1; i >= 0; i--) {
    const piece = match.confetti[i];
    piece.vy += 300 * dt;
    piece.x += piece.vx * dt;
    piece.y += piece.vy * dt;
    piece.rot += piece.vr * dt;
    piece.life -= dt;
    if (piece.life <= 0 || piece.y >= PITCH.y + PITCH.h + 40) {
      match.confetti.splice(i, 1);
    }
  }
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

// Drag on a loose ball: the pace fades exponentially, and a shot's
// lift settles back to the grass.
function applyDrag(ball, dt) {
  const decay = Math.pow(BALL.friction, dt);
  ball.vx *= decay;
  ball.vy *= decay;
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  if (ball.height > 0) ball.height = Math.max(0, ball.height - 34 * dt);
}

// A fast ball leaves ghosts behind it, so a pass or a shot reads as
// travelling instead of teleporting.
function updateTrail(ball) {
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > 300) {
    ball.trail.unshift({ x: ball.x, y: ball.y - ball.height });
    while (ball.trail.length > 6) ball.trail.pop();
  } else if (ball.trail.length > 0) {
    ball.trail.pop();
  }
}

// Who gathers a loose ball: the closest player who can take it. A
// keeper may smother even a driven shot when he is right on it; an
// outfielder can only gather a ball that has slowed enough.
function gatherLooseBall(match) {
  const ball = match.ball;
  const speed = Math.hypot(ball.vx, ball.vy);
  const driven = speed >= 640;
  let taker = null;
  let takerD = Infinity;
  for (const player of match.players) {
    if (player.role !== 'keeper' && driven) continue;
    const reach = player.role === 'keeper' ? 26 : PLAYER.radius + BALL.radius + 2;
    const d = Math.hypot(player.x - ball.x, player.y - ball.y);
    if (d < reach && d < takerD) {
      takerD = d;
      taker = player;
    }
  }
  if (!taker) return false;
  ball.owner = taker.id;
  taker.hasBall = true;
  ball.lastTouch = taker.team;
  ball.vx = 0;
  ball.vy = 0;
  return true;
}

// A loose ball: friction, a trail when it flies, and the first player
// it touches gathers it.
function rollLooseBall(match, dt) {
  const ball = match.ball;
  match.holdTime = 0;
  match.holdCarrier = null;
  applyDrag(ball, dt);
  updateTrail(ball);
  gatherLooseBall(match);
}

// One wall of the pitch: which axis it sits on, where it is, and which
// way a ball that hits it is sent back. The two goal-side walls carry
// a mouth: a ball that crosses there with no owner is a goal, not a
// bounce. Walking the table keeps the four walls in one place instead
// of four near-identical branches.
function wallSpecs() {
  const { x, y, w, h } = PITCH;
  return [
    { axis: 'x', at: x, send: 1, mouth: 'away' },
    { axis: 'x', at: x + w, send: -1, mouth: 'home' },
    { axis: 'y', at: y, send: 1, mouth: null },
    { axis: 'y', at: y + h, send: -1, mouth: null },
  ];
}

// Has the ball crossed this wall, on the side the wall sends it back from?
function crossedWall(ball, wall) {
  const at = wall.axis === 'x' ? ball.x : ball.y;
  return wall.send === 1 ? at < wall.at : at > wall.at;
}

// Bounce the ball off one wall, back into the pitch at a little over
// half its pace.
function bounceOff(ball, wall) {
  const speed = wall.axis === 'x' ? Math.abs(ball.vx) : Math.abs(ball.vy);
  const away = wall.send * speed * 0.55;
  if (wall.axis === 'x') {
    ball.x = wall.at;
    ball.vx = away;
  } else {
    ball.y = wall.at;
    ball.vy = away;
  }
}

// Side walls bounce the ball back in (arcade rules, no throw-ins — the
// game never stalls), except through a goal mouth, which is a goal.
function bounceWalls(match, rng) {
  const ball = match.ball;
  for (const wall of wallSpecs()) {
    if (!crossedWall(ball, wall)) continue;
    if (wall.mouth && insideMouth(ball.y) && ball.owner === null) {
      awardGoal(match, wall.mouth, rng);
      return true;
    }
    bounceOff(ball, wall);
  }
  return false;
}

// The human's player, moved by the wanted velocity. Sprinting drains
// stamina; tired legs are slower at every pace, so a sprint has to be
// spent wisely.
function moveControlled(match, human, dt) {
  const controlled = match.players.find((p) => p.id === match.controlledId);
  if (!controlled) return;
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
function moveAI(match, dt) {
  for (const player of match.players) {
    if (player.id === match.controlledId) continue;
    player.sprinting = false;
    const v = chaseVelocity(player, dt);
    shiftPlayer(player, v.x, v.y, dt);
  }
}

// What an AI carrier does with the ball: pass, shoot, or hold it.
function actWithBall(match, carrier, rng) {
  let decision = decideOnBall(match, carrier, rng);
  if (!decision && match.holdTime > 2.0) {
    const target = pickReceiver(match, carrier);
    if (target) decision = { type: 'pass', target };
  }
  if (!decision) return;
  if (decision.type === 'pass' && decision.target) {
    const lead = leadPoint(decision.target);
    strikeBall(match, carrier, lead.x, lead.y, BALL.passSpeed);
    return;
  }
  if (decision.type === 'shoot') takeShot(match, carrier);
}

// One slice of open play.
function runPlay(match, human, dt, rng) {
  match.clock -= dt;
  if (match.clock <= 0) {
    match.clock = 0;
    blowFullTime(match);
    return;
  }

  moveControlled(match, human, dt);
  moveAI(match, dt);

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
    actWithBall(match, currentCarrier, rng);
  }
}

// The phase handlers: full time stops everything, a goal celebrates,
// a kick-off waits, and play runs the match.
const PHASE_STEPS = {
  fulltime: () => {},
  goal: (match, _human, dt, rng) => runCelebration(match, dt, rng),
  kickoff: (match, _human, dt) => runKickoff(match, dt),
  play: (match, human, dt, rng) => runPlay(match, human, dt, rng),
};

// Step the whole match forward by dt seconds. `human` carries the
// controlled player's wanted velocity and sprint flag; `rng` is the
// match's seeded generator (AI choices only).
export function advanceMatch(match, human, dt, rng) {
  const step = PHASE_STEPS[match.phase];
  if (step) step(match, human, dt, rng);
}
