// Ember Derby — the other twenty legs.
// One clear job: decide where every player who is not human-controlled
// should run, and what they should do when they have the ball. The
// human's player is never touched here; physics moves everyone.

import { AI_THINK, KEEPER, PITCH, PLAYER } from './config.js';
import { ballCarrier } from './world.js';

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

// The goal a team attacks, as an x coordinate and a centre y.
export function attackGoalX(teamKey) {
  return teamKey === 'home' ? PITCH.x + PITCH.w : PITCH.x;
}

function ownGoalX(teamKey) {
  return teamKey === 'home' ? PITCH.x : PITCH.x + PITCH.w;
}

function goalCenterY() {
  return PITCH.y + PITCH.h / 2;
}

// Pick the teammate best placed to receive a pass from `from`:
// furthest upfield, open (no opponent close), in the direction of attack.
export function choosePassTarget(match, from) {
  const mates = match.players.filter(
    (p) => p.team === from.team && p.id !== from.id && p.role !== 'keeper',
  );
  if (mates.length === 0) return null;
  const dir = from.team === 'home' ? 1 : -1;
  let best = null;
  let bestScore = -Infinity;
  for (const mate of mates) {
    const upfield = (mate.x - from.x) * dir;
    let nearestFoe = Infinity;
    for (const foe of match.players) {
      if (foe.team === from.team) continue;
      nearestFoe = Math.min(nearestFoe, dist(mate.x, mate.y, foe.x, foe.y));
    }
    const score = upfield * 1.0 + Math.min(nearestFoe, 220) * 0.9;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

// Where an AI player should run right now.
function thinkTarget(match, player) {
  const ball = match.ball;
  const carrier = ballCarrier(match);
  const myGoalX = ownGoalX(player.team);
  const theirGoalX = attackGoalX(player.team);
  const cy = goalCenterY();

  // Goalkeeper: hold the line, shuffle with the ball, come out for a
  // slow ball close to the goal.
  if (player.role === 'keeper') {
    const guardX = myGoalX + (player.team === 'home' ? KEEPER.lineOffset : -KEEPER.lineOffset);
    const ballNear = Math.abs(ball.x - myGoalX) < 190 && Math.abs(ball.y - cy) < 150;
    if (ball.owner === null && ballNear && Math.hypot(ball.vx, ball.vy) < 260) {
      return { x: ball.x, y: ball.y };
    }
    return {
      x: guardX,
      y: clamp(ball.y, cy - PITCH.goalHalf - 14, cy + PITCH.goalHalf + 14),
    };
  }

  const myTeamHasBall = carrier !== null && carrier.team === player.team;
  const iHaveBall = carrier !== null && carrier.id === player.id;

  if (iHaveBall) {
    // Dribble at the goal, veering away from the nearest opponent.
    let foe = null;
    let foeD = Infinity;
    for (const p of match.players) {
      if (p.team === player.team) continue;
      const d = dist(player.x, player.y, p.x, p.y);
      if (d < foeD) {
        foeD = d;
        foe = p;
      }
    }
    let y = player.y;
    if (foe && foeD < 90) y += player.y < foe.y ? -46 : 46;
    return { x: theirGoalX, y: clamp(y, PITCH.y + 30, PITCH.y + PITCH.h - 30) };
  }

  if (myTeamHasBall) {
    // Support: push upfield into space, away from the carrier's marker.
    const dir = player.team === 'home' ? 1 : -1;
    const spread = player.role === 'forward' ? 0.72 : player.role === 'midfield' ? 0.55 : 0.4;
    return {
      x: PITCH.x + PITCH.w / 2 + dir * spread * (PITCH.w / 2),
      y: player.role === 'defender'
        ? clamp(ball.y, PITCH.y + 60, PITCH.y + PITCH.h - 60)
        : clamp(player.y + (ball.y - player.y) * 0.3, PITCH.y + 40, PITCH.y + PITCH.h - 40),
    };
  }

  // Defending: the closest outfield player presses the carrier; the
  // rest fall back goal-side, between the ball and their own goal.
  const foes = match.players.filter((p) => p.team === player.team && p.role !== 'keeper');
  const sorted = [...foes].sort(
    (a, b) => dist(a.x, a.y, ball.x, ball.y) - dist(b.x, b.y, ball.x, ball.y),
  );
  if (sorted[0] && sorted[0].id === player.id) {
    return { x: ball.x, y: ball.y };
  }
  const t = 0.35;
  return {
    x: clamp(ball.x + (myGoalX - ball.x) * t, PITCH.x + 20, PITCH.x + PITCH.w - 20),
    y: clamp(ball.y + (cy - ball.y) * t * 0.5, PITCH.y + 30, PITCH.y + PITCH.h - 30),
  };
}

// Run one AI tick for every non-human player that needs a new target.
export function updateAI(match, dt) {
  for (const player of match.players) {
    if (player.id === match.controlledId) continue;
    player.thinkIn -= dt;
    if (player.thinkIn > 0) continue;
    player.thinkIn = AI_THINK;
    const target = thinkTarget(match, player);
    player.targetX = target.x;
    player.targetY = target.y;
  }
}

// Desired velocity for an AI player chasing its current target.
export function aiVelocity(player, dt) {
  const dx = player.targetX - player.x;
  const dy = player.targetY - player.y;
  const d = Math.hypot(dx, dy);
  if (d < 6) return { x: 0, y: 0 };
  const speed = player.role === 'keeper' ? KEEPER.diveSpeed : PLAYER.walkSpeed * 0.94;
  return { x: (dx / d) * speed, y: (dy / d) * speed };
}

// Decide whether an AI ball carrier should pass or shoot this tick.
// Returns { type: 'pass', target } | { type: 'shoot' } | null.
export function aiBallDecision(match, carrier, rng) {
  // A keeper never dribbles out: the moment he gathers the ball he
  // distributes it to the best-placed teammate. Without this rule a
  // keeper who saves a shot stands on his line holding the ball
  // forever, because no shoot/pass condition below ever fires for him.
  if (carrier.role === 'keeper') {
    const target = choosePassTarget(match, carrier);
    if (target) return { type: 'pass', target };
  }
  const theirGoalX = attackGoalX(carrier.team);
  const cy = goalCenterY();
  const goalDist = Math.hypot(theirGoalX - carrier.x, cy - carrier.y);
  const inRange = goalDist < 300;
  const angle = Math.abs(Math.atan2(cy - carrier.y, theirGoalX - carrier.x));
  const central = angle < 0.6;

  // Shoot when close and central, or when the carrier is being closed down.
  let nearestFoe = Infinity;
  for (const p of match.players) {
    if (p.team === carrier.team) continue;
    nearestFoe = Math.min(nearestFoe, dist(carrier.x, carrier.y, p.x, p.y));
  }
  if (inRange && central && rng() < 0.55) return { type: 'shoot' };
  if (nearestFoe < 46 && rng() < 0.7) {
    const target = choosePassTarget(match, carrier);
    if (target) return { type: 'pass', target };
  }
  if (goalDist < 210 && rng() < 0.2) return { type: 'shoot' };
  return null;
}
