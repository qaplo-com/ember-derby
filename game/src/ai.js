// Ember Derby — the other twenty legs.
// One job: decide where every player who is not human-controlled should
// run, and what they should do when the ball is at their feet. The
// human's player is never touched here; physics moves everyone.
//
// Each situation is its own strategy — keeper, carrier, support,
// defence — picked by one dispatcher, so the shape of each decision
// reads on its own instead of buried in one long branch.

import { AI_THINK, KEEPER, PITCH, PLAYER } from './config.js';
import { withBall } from './world.js';

// Geometry helpers: clamping a value, and the distance between two
// points. The goal geometry is one table — the x each side attacks
// and the x it defends — plus the middle of the mouth.
function limit(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function gap(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return Math.hypot(dx, dy);
}

const GOAL_X = {
  attack: { home: PITCH.x + PITCH.w, away: PITCH.x },
  defend: { home: PITCH.x, away: PITCH.x + PITCH.w },
};

// The x of the goal a side attacks, and the middle of the mouth.
export function targetGoalX(teamKey) {
  return GOAL_X.attack[teamKey];
}

function defendGoalX(teamKey) {
  return GOAL_X.defend[teamKey];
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

// How good a teammate is as a pass target, as one number. The parts:
// how far upfield he is, how much room he has, how open the lane to
// him is, and how close he is to goal. Each part is capped so one
// huge number cannot drown the rest.
function scoreReceiver(match, from, mate, dir, goalX) {
  let nearestFoe = Infinity;
  for (const foe of match.players) {
    if (foe.team === from.team) continue;
    nearestFoe = Math.min(nearestFoe, gap(mate.x, mate.y, foe.x, foe.y));
  }
  const parts = [
    { value: (mate.x - from.x) * dir, weight: 1.0 },
    { value: Math.min(nearestFoe, 220), weight: 0.9 },
    { value: Math.min(laneGap(match, from, mate), 120), weight: 0.6 },
    { value: Math.max(0, 420 - gap(mate.x, mate.y, goalX, mouthMiddleY())), weight: 0.25 },
  ];
  let total = 0;
  for (const part of parts) total += part.value * part.weight;
  return total;
}

// The best of a list by a scorer: walk it once, keep the highest.
// The teammate best placed to take a pass is the best by the receiver
// score: furthest upfield, open (no opponent near him or on the
// lane), and close to goal.
export function pickReceiver(match, from) {
  const mates = match.players.filter(
    (p) => p.team === from.team && p.id !== from.id && p.role !== 'keeper',
  );
  if (mates.length === 0) return null;
  const dir = from.team === 'home' ? 1 : -1;
  const goalX = targetGoalX(from.team);
  let best = mates[0];
  let bestScore = scoreReceiver(match, from, mates[0], dir, goalX);
  for (let i = 1; i < mates.length; i++) {
    const score = scoreReceiver(match, from, mates[i], dir, goalX);
    if (score > bestScore) {
      bestScore = score;
      best = mates[i];
    }
  }
  return best;
}

// Players of one side, nearest first to a point on the pitch.
function nearestTo(players, x, y) {
  return [...players].sort(
    (a, b) => gap(a.x, a.y, x, y) - gap(b.x, b.y, x, y),
  );
}

// Halfway between the ball and a forward: the spot that cuts the lane.
function laneMidpoint(ball, danger) {
  return {
    x: limit((ball.x + danger.x) / 2, PITCH.x + 20, PITCH.x + PITCH.w - 20),
    y: limit((ball.y + danger.y) / 2, PITCH.y + 30, PITCH.y + PITCH.h - 30),
  };
}

// A third of the way from the ball toward the goal the side defends,
// dropped goal-side so the defence stays between ball and goal.
function goalSidePoint(ball, myGoalX, cy) {
  const t = 0.35;
  return {
    x: limit(ball.x + (myGoalX - ball.x) * t, PITCH.x + 20, PITCH.x + PITCH.w - 20),
    y: limit(ball.y + (cy - ball.y) * t * 0.5, PITCH.y + 30, PITCH.y + PITCH.h - 30),
  };
}

// Keeper: hold the line and shuffle with the ball, but sweep out for
// a slow loose ball inside his box — a keeper who never leaves his
// line watches through balls roll past him. Three stances, one
// destination: collect a slow ball at his feet, step out to cut a fast
// one, or hold the line and track it.
function keeperDestination(match, player, myGoalX, cy) {
  const ball = match.ball;
  const side = player.team === 'home' ? 1 : -1;
  const guardX = myGoalX + side * KEEPER.lineOffset;
  const sweepX = myGoalX + side * KEEPER.sweepOut;
  const loose = ball.owner === null;
  const nearBox = Math.abs(ball.x - myGoalX) < KEEPER.sweepRange && Math.abs(ball.y - cy) < 160;
  const slowBall = Math.hypot(ball.vx, ball.vy) < 260;
  const stance = loose && nearBox && slowBall
    ? 'collect'
    : loose && nearBox
      ? 'advance'
      : 'guard';
  if (stance === 'collect') return { x: ball.x, y: ball.y };
  const lineX = stance === 'advance' ? sweepX : guardX;
  const slack = stance === 'advance' ? 10 : 14;
  return {
    x: lineX,
    y: limit(ball.y, cy - PITCH.goalHalf - slack, cy + PITCH.goalHalf + slack),
  };
}

// Carrier: dribble at the goal, steering away from the nearest
// opponent.
function carrierDestination(match, player, theirGoalX, cy) {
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

// Support: push upfield into space. A forward runs diagonally at the
// far post, away from the ball's side, so a cross or a through ball
// finds him behind the defence.
function supportDestination(match, player, theirGoalX, cy) {
  const ball = match.ball;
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

// Defending: the closest outfielder presses the carrier; the next one
// cuts the lane to the most dangerous forward; the rest drop
// goal-side, between the ball and their own goal.
function defenceDestination(match, player, myGoalX, theirGoalX, cy) {
  const ball = match.ball;
  const outfield = match.players.filter((p) => p.team === player.team && p.role !== 'keeper');
  const byBall = nearestTo(outfield, ball.x, ball.y);
  const pressRank = byBall.findIndex((p) => p.id === player.id);
  if (pressRank === 0) {
    return { x: ball.x, y: ball.y };
  }
  if (pressRank === 1) {
    const forwards = match.players.filter((p) => p.team !== player.team && p.role === 'forward');
    const danger = nearestTo(forwards, theirGoalX, cy)[0];
    if (danger) return laneMidpoint(ball, danger);
  }
  return goalSidePoint(ball, myGoalX, cy);
}

// Where an AI player should be running right now. The keeper has his
// own strategy; an outfielder's depends on who has the ball — himself,
// a teammate, or the other side — and the dispatcher picks the one
// that fits.
function chooseDestination(match, player) {
  const ball = match.ball;
  const carrier = withBall(match);
  const myGoalX = defendGoalX(player.team);
  const theirGoalX = targetGoalX(player.team);
  const cy = mouthMiddleY();

  if (player.role === 'keeper') {
    return keeperDestination(match, player, myGoalX, cy);
  }

  const strategies = [
    {
      fits: carrier !== null && carrier.id === player.id,
      run: () => carrierDestination(match, player, theirGoalX, cy),
    },
    {
      fits: carrier !== null && carrier.team === player.team,
      run: () => supportDestination(match, player, theirGoalX, cy),
    },
    {
      fits: true,
      run: () => defenceDestination(match, player, myGoalX, theirGoalX, cy),
    },
  ];
  for (const strategy of strategies) {
    if (strategy.fits) return strategy.run();
  }
  return defenceDestination(match, player, myGoalX, theirGoalX, cy);
}

// One player's thinking step: count the think timer down, and when it
// runs out, pick a fresh destination and reset the timer.
function thinkStep(match, player, dt) {
  player.thinkIn -= dt;
  if (player.thinkIn > 0) return;
  player.thinkIn = AI_THINK;
  const target = chooseDestination(match, player);
  player.targetX = target.x;
  player.targetY = target.y;
}

// Give every non-human player that needs one a fresh destination.
export function refreshAI(match, dt) {
  for (const player of match.players) {
    if (player.id === match.controlledId) continue;
    thinkStep(match, player, dt);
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
  const ux = dx / d;
  const uy = dy / d;
  return { x: ux * speed, y: uy * speed };
}

// One decision rule: when it holds, the dice decide. The carrier's
// options are walked best first; a pass that finds no receiver simply
// falls through to the next rule.
function tryRule(match, carrier, rng, rule) {
  if (!rule.when) return null;
  if (rng() >= rule.chance) return null;
  if (rule.kind === 'shoot') return { type: 'shoot' };
  const target = pickReceiver(match, carrier);
  return target ? { type: 'pass', target } : null;
}

// The closest opponent to a carrier, and how far away he is.
function nearestOpponent(match, carrier) {
  let nearest = Infinity;
  for (const p of match.players) {
    if (p.team === carrier.team) continue;
    nearest = Math.min(nearest, gap(carrier.x, carrier.y, p.x, p.y));
  }
  return nearest;
}

// A keeper releasing the ball: he never dribbles out, he sends it to
// the best-placed teammate the moment he gathers it. Without this a
// keeper who saves a shot stands on his line holding the ball forever,
// because none of the shoot/pass conditions below ever fires for him.
function keeperRelease(match, carrier) {
  if (carrier.role !== 'keeper') return null;
  const target = pickReceiver(match, carrier);
  return target ? { type: 'pass', target } : null;
}

// Should an AI carrier pass or shoot right now?
// Returns { type: 'pass', target } | { type: 'shoot' } | null.
export function decideOnBall(match, carrier, rng) {
  const release = keeperRelease(match, carrier);
  if (release) return release;
  const theirGoalX = targetGoalX(carrier.team);
  const cy = mouthMiddleY();
  const goalDist = gap(theirGoalX, cy, carrier.x, carrier.y);
  const inRange = goalDist < 300;
  const angle = Math.abs(Math.atan2(cy - carrier.y, theirGoalX - carrier.x));
  const central = angle < 0.6;
  // Shoot when close and central, or when a defender is closing in.
  const nearestFoe = nearestOpponent(match, carrier);
  const options = [
    { kind: 'shoot', when: inRange && central, chance: 0.55 },
    { kind: 'pass', when: nearestFoe < 46, chance: 0.7 },
    { kind: 'shoot', when: goalDist < 210, chance: 0.2 },
  ];
  for (const option of options) {
    const decision = tryRule(match, carrier, rng, option);
    if (decision) return decision;
  }
  return null;
}
