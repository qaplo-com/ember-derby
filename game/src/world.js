// Ember Derby — what a match is.
// This module owns the match state (players, ball, score, clock, the
// phase a match is in) and the ways it is set up or reset. It draws
// nothing and reads no input; physics and the renderer work on the
// state it builds here.

import { MATCH_SECONDS, PITCH, PLAYER, TEAMS } from './config.js';

// Where each shirt stands, as fractions across the pitch. The home side
// attacks to the right; the away side mirrors. The forward starts a
// touch off-centre (0.44, mirrored to 0.56) so the two forwards are
// not standing on the same spot at kick-off.
// Each row is [role, x fraction, y fraction, shirt number].
const SHAPE = [
  ['keeper', 0.04, 0.5, 1],
  ['defender', 0.26, 0.22, 4],
  ['defender', 0.26, 0.78, 5],
  ['midfield', 0.5, 0.38, 8],
  ['forward', 0.44, 0.62, 10],
];

function lineUp(team, mirror, rng) {
  const midX = PITCH.x + PITCH.w / 2;
  const midY = PITCH.y + PITCH.h / 2;
  return SHAPE.map(([role, fx, fy, number], i) => {
    const along = mirror ? 1 - fx : fx;
    return {
      id: `${team.key}-${i}`,
      team: team.key,
      role,
      number,
      x: PITCH.x + along * PITCH.w + (rng() - 0.5) * 6,
      y: PITCH.y + fy * PITCH.h + (rng() - 0.5) * 6,
      vx: 0,
      vy: 0,
      facing: team.attacks,
      stamina: PLAYER.staminaMax,
      sprinting: false,
      hasBall: false,
      // Where the AI is running to, re-picked every AI_THINK seconds.
      targetX: midX,
      targetY: midY,
      thinkIn: 0,
    };
  });
}

export function newMatch(seed) {
  const rng = seed;
  const foxes = lineUp(TEAMS.home, false, rng);
  const herons = lineUp(TEAMS.away, true, rng);
  return {
    phase: 'kickoff',
    phaseTime: 0,
    clock: MATCH_SECONDS,
    score: { home: 0, away: 0 },
    players: [...foxes, ...herons],
    ball: {
      x: PITCH.x + PITCH.w / 2,
      y: PITCH.y + PITCH.h / 2,
      vx: 0,
      vy: 0,
      height: 0,
      owner: null,
      lastTouch: 'home',
      trail: [],
    },
    // The Fox the human drives: No. 10, the forward, by default.
    controlledId: 'home-4',
    goalScorer: null,
    crowdExcite: 0,
    holdTime: 0,
    holdCarrier: null,
    confetti: [],
    log: [],
  };
}

export function foxes(match) {
  return match.players.filter((p) => p.team === 'home');
}

export function herons(match) {
  return match.players.filter((p) => p.team === 'away');
}

export function controlled(match) {
  return match.players.find((p) => p.id === match.controlledId);
}

export function withBall(match) {
  if (!match.ball.owner) return null;
  return match.players.find((p) => p.id === match.ball.owner) ?? null;
}

// Everyone back to formation for a kick-off. The side that conceded
// takes it.
export function resetForKickoff(match, kickingOff, rng) {
  const foxes = lineUp(TEAMS.home, false, rng);
  const herons = lineUp(TEAMS.away, true, rng);
  match.players = [...foxes, ...herons];
  const ball = match.ball;
  ball.x = PITCH.x + PITCH.w / 2;
  ball.y = PITCH.y + PITCH.h / 2;
  ball.vx = 0;
  ball.vy = 0;
  ball.height = 0;
  ball.trail = [];
  // The forward taking it starts with the ball at his feet: stand him
  // just beside the spot, on the side the ball dribbles from.
  const taker = match.players.find(
    (p) => p.team === kickingOff && p.role === 'forward',
  );
  ball.owner = taker ? taker.id : null;
  if (taker) {
    taker.hasBall = true;
    taker.x = PITCH.x + PITCH.w / 2 - taker.facing * 24;
    taker.y = PITCH.y + PITCH.h / 2 + 24;
  }
  ball.lastTouch = kickingOff;
  match.goalScorer = null;
  match.holdTime = 0;
  match.holdCarrier = null;
  match.phase = 'kickoff';
  match.phaseTime = 0;
}

// A burst of confetti from the mouth that just conceded.
export function burstConfetti(match, scoringTeam, rng) {
  const goalX = scoringTeam === 'home' ? PITCH.x + PITCH.w : PITCH.x;
  const cy = PITCH.y + PITCH.h / 2;
  const palette = ['#f2c14e', '#e5484d', '#1f9d94', '#f5f0e1', '#7fb3ff', '#ff9d6c'];
  match.confetti = [];
  for (let i = 0; i < 110; i++) {
    match.confetti.push({
      x: goalX + (rng() - 0.5) * 48,
      y: cy + (rng() - 0.5) * 140,
      vx: (rng() - 0.5) * 280,
      vy: -70 - rng() * 240,
      rot: rng() * Math.PI * 2,
      vr: (rng() - 0.5) * 12,
      color: palette[Math.floor(rng() * palette.length)],
      life: 1.8 + rng() * 0.9,
    });
  }
}

export function awardGoal(match, scoringTeam, rng) {
  match.score[scoringTeam] += 1;
  match.goalScorer = scoringTeam;
  match.crowdExcite = 1;
  burstConfetti(match, scoringTeam, rng ?? Math.random);
  const name = scoringTeam === 'home' ? TEAMS.home.name : TEAMS.away.name;
  match.log.push(`${name} strike — ${match.score.home} : ${match.score.away}`);
  match.phase = 'goal';
  match.phaseTime = 0;
  match.ball.vx = 0;
  match.ball.vy = 0;
  match.ball.owner = null;
}

export function blowFullTime(match) {
  match.phase = 'fulltime';
  match.phaseTime = 0;
  match.ball.vx = 0;
  match.ball.vy = 0;
}
