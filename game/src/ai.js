// Ember Derby — the other twenty legs.
// One job: decide where every player who is not human-controlled should
// run, and what they should do when the ball is at their feet. The
// human's player is never touched here; physics moves everyone.

import { AI_THINK, KEEPER, PITCH, PLAYER } from './config.js';
import { withBall } from './world.js';

function limit(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function gap(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

// The x of the goal a side attacks, and the middle of the mouth.
export function targetGoalX(teamKey) {
  return teamKey === 'home' ? PITCH.x + PITCH.w : PITCH.x;
}

function defendGoalX(teamKey) {
  return teamKey === 'home' ? PITCH.x : PITCH.x + PITCH.w;
}

function mouthMiddleY() {
  return PITCH.y + PITCH.h / 2;
}

// How open a passing lane is: the closest an opponent gets to the
// straight line from passer to receiver. A lane is shut when someone
// stands on it.
function laneGap(match, from, mate) {
  const dx = mate.x - from.x;
  const dy = mate.y - from.y;
  const len2 = dx * dx + dy * dy || 1;
  let closest = Infinity;
  for (const foe of match.players) {
    if (foe.team === from.team) continue;
    const t = limit(((foe.x - from.x) * dx + (foe.y - from.y) * dy) / len2, 0, 1);
    const px = from.x + t * dx;
    const py = from.y + t * dy;
    closest = Math.min(closest, gap(foe.x, foe.y, px, py));
  }
  return closest;
}

// The teammate best placed to take a pass: furthest upfield, open (no
// opponent near him or on the lane), and close to goal.
export function pickReceiver(match, from) {
  const mates = match.players.filter(
    (p) => p.team === from.team && p.id !== from.id && p.role !== 'keeper',
  );
  if (mates.length === 0) return null;
  const dir = from.team === 'home' ? 1 : -1;
  const goalX = targetGoalX(from.team);
  let best = null;
  let bestScore = -Infinity;
  for (const mate of mates) {
    const upfield = (mate.x - from.x) * dir;
    let nearestFoe = Infinity;
    for (const foe of match.players) {
      if (foe.team === from.team) continue;
      nearestFoe = Math.min(nearestFoe, gap(mate.x, mate.y, foe.x, foe.y));
    }
    const lane = laneGap(match, from, mate);
    const goalCloseness = Math.max(0, 420 - gap(mate.x, mate.y, goalX, mouthMiddleY()));
    const score =
      upfield * 1.0 +
      Math.min(nearestFoe, 220) * 0.9 +
      Math.min(lane, 120) * 0.6 +
      goalCloseness * 0.25;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

// Where an AI player should be running right now.
function chooseDestination(match, player) {
  const ball = match.ball;
  const carrier = withBall(match);
  const myGoalX = defendGoalX(player.team);
  const theirGoalX = targetGoalX(player.team);
  const cy = mouthMiddleY();

  // Keeper: hold the line and shuffle with the ball, but sweep out for
  // a slow loose ball inside his box — a keeper who never leaves his
  // line watches through balls roll past him.
  if (player.role === 'keeper') {
    const guardX = myGoalX + (player.team === 'home' ? KEEPER.lineOffset : -KEEPER.lineOffset);
    const sweepX = myGoalX + (player.team === 'home' ? KEEPER.sweepOut : -KEEPER.sweepOut);
    const ballNear = Math.abs(ball.x - myGoalX) < KEEPER.sweepRange && Math.abs(ball.y - cy) < 160;
    const slowBall = Math.hypot(ball.vx, ball.vy) < 260;
    if (ball.owner === null && ballNear && slowBall) {
      return { x: ball.x, y: ball.y };
    }
    if (ball.owner === null && ballNear) {
      return {
        x: sweepX,
        y: limit(ball.y, cy - PITCH.goalHalf - 10, cy + PITCH.goalHalf + 10),
      };
    }
    return {
      x: guardX,
      y: limit(ball.y, cy - PITCH.goalHalf - 14, cy + PITCH.goalHalf + 14),
    };
  }

  const myTeamHasBall = carrier !== null && carrier.team === player.team;
  const iHaveBall = carrier !== null && carrier.id === player.id;

  if (iHaveBall) {
    // Dribble at the goal, steering away from the nearest opponent.
    let foe = null;
    let foeD = Infinity;
    for (const p of match.players) {
      if (p.team === player.team) continue;
      const d = gap(player.x, player.y, p.x, p.y);
      if (d < foeD) {
        foeD = d;
        foe = p;
      }
    }
    let y = player.y;
    if (foe && foeD < 90) y += player.y < foe.y ? -46 : 46;
    return { x: theirGoalX, y: limit(y, PITCH.y + 30, PITCH.y + PITCH.h - 30) };
  }

  if (myTeamHasBall) {
    // Support: push upfield into space. A forward runs diagonally at
    // the far post, away from the ball's side, so a cross or a through
    // ball finds him behind the defence.
    const dir = player.team === 'home' ? 1 : -1;
    if (player.role === 'forward') {
      const farSide = ball.y < cy ? 1 : -1;
      return {
        x: theirGoalX - dir * 130,
        y: limit(cy + farSide * (PITCH.h / 2 - 70), PITCH.y + 40, PITCH.y + PITCH.h - 40),
      };
    }
    const spread = player.role === 'midfield' ? 0.55 : 0.4;
    return {
      x: PITCH.x + PITCH.w / 2 + dir * spread * (PITCH.w / 2),
      y:
        player.role === 'defender'
          ? limit(ball.y, PITCH.y + 60, PITCH.y + PITCH.h - 60)
          : limit(player.y + (ball.y - player.y) * 0.3, PITCH.y + 40, PITCH.y + PITCH.h - 40),
    };
  }

  // Defending: the closest outfielder presses the carrier; the next
  // one cuts the lane to the most dangerous forward; the rest drop
  // goal-side, between the ball and their own goal.
  const foes = match.players.filter((p) => p.team === player.team && p.role !== 'keeper');
  const sorted = [...foes].sort(
    (a, b) => gap(a.x, a.y, ball.x, ball.y) - gap(b.x, b.y, ball.x, ball.y),
  );
  if (sorted[0] && sorted[0].id === player.id) {
    return { x: ball.x, y: ball.y };
  }
  if (sorted[1] && sorted[1].id === player.id) {
    const danger = match.players
      .filter((p) => p.team !== player.team && p.role === 'forward')
      .sort((a, b) => gap(a.x, a.y, theirGoalX, cy) - gap(b.x, b.y, theirGoalX, cy))[0];
    if (danger) {
      return {
        x: limit((ball.x + danger.x) / 2, PITCH.x + 20, PITCH.x + PITCH.w - 20),
        y: limit((ball.y + danger.y) / 2, PITCH.y + 30, PITCH.y + PITCH.h - 30),
      };
    }
  }
  const t = 0.35;
  return {
    x: limit(ball.x + (myGoalX - ball.x) * t, PITCH.x + 20, PITCH.x + PITCH.w - 20),
    y: limit(ball.y + (cy - ball.y) * t * 0.5, PITCH.y + 30, PITCH.y + PITCH.h - 30),
  };
}

// Give every non-human player that needs one a fresh destination.
export function refreshAI(match, dt) {
  for (const player of match.players) {
    if (player.id === match.controlledId) continue;
    player.thinkIn -= dt;
    if (player.thinkIn > 0) continue;
    player.thinkIn = AI_THINK;
    const target = chooseDestination(match, player);
    player.targetX = target.x;
    player.targetY = target.y;
  }
}

// The velocity an AI player wants, chasing its current destination.
// Tired legs are slower: below the tired line a player loses pace.
export function chaseVelocity(player, dt) {
  const dx = player.targetX - player.x;
  const dy = player.targetY - player.y;
  const d = Math.hypot(dx, dy);
  if (d < 6) return { x: 0, y: 0 };
  const base = player.role === 'keeper' ? KEEPER.diveSpeed : PLAYER.walkSpeed * 0.94;
  const tired = player.stamina < PLAYER.tiredBelow ? PLAYER.tiredFactor : 1;
  const speed = base * tired;
  return { x: (dx / d) * speed, y: (dy / d) * speed };
}

// Should an AI carrier pass or shoot right now?
// Returns { type: 'pass', target } | { type: 'shoot' } | null.
export function decideOnBall(match, carrier, rng) {
  // A keeper never dribbles out: the moment he gathers the ball he
  // sends it to the best-placed teammate. Without this a keeper who
  // saves a shot stands on his line holding the ball forever, because
  // none of the shoot/pass conditions below ever fires for him.
  if (carrier.role === 'keeper') {
    const target = pickReceiver(match, carrier);
    if (target) return { type: 'pass', target };
  }
  const theirGoalX = targetGoalX(carrier.team);
  const cy = mouthMiddleY();
  const goalDist = gap(theirGoalX, cy, carrier.x, carrier.y);
  const inRange = goalDist < 300;
  const angle = Math.abs(Math.atan2(cy - carrier.y, theirGoalX - carrier.x));
  const central = angle < 0.6;

  // Shoot when close and central, or when a defender is closing in.
  let nearestFoe = Infinity;
  for (const p of match.players) {
    if (p.team === carrier.team) continue;
    nearestFoe = Math.min(nearestFoe, gap(carrier.x, carrier.y, p.x, p.y));
  }
  if (inRange && central && rng() < 0.55) return { type: 'shoot' };
  if (nearestFoe < 46 && rng() < 0.7) {
    const target = pickReceiver(match, carrier);
    if (target) return { type: 'pass', target };
  }
  if (goalDist < 210 && rng() < 0.2) return { type: 'shoot' };
  return null;
}
