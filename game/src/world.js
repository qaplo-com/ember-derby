// Ember Derby — what a match is.
// This module owns the match state (players, ball, score, clock, the
// phase a match is in) and the ways it is set up or reset. It draws
// nothing and reads no input; physics and the renderer work on the
// state it builds here.
//
// The formation is a table of slots and the state is built by small
// named steps, so the shape of a team and the shape of a match are
// each readable in one place. The order the seeded draws happen in
// never changes: a slot's jitter, then the next slot, home team first
// — a seed always lines the teams up the same way.

import { MATCH_SECONDS, PITCH, PLAYER, TEAMS } from './config.js';

// Where each shirt stands, as fractions across the pitch. The home side
// attacks to the right; the away side mirrors. The forward starts a
// touch off-centre (0.44, mirrored to 0.56) so the two forwards are
// not standing on the same spot at kick-off. One row per shirt: role,
// shirt number, and the fraction across and down the pitch.
const FORMATION = [
  { role: 'keeper', number: 1, fx: 0.04, fy: 0.5 },
  { role: 'defender', number: 4, fx: 0.26, fy: 0.22 },
  { role: 'defender', number: 5, fx: 0.26, fy: 0.78 },
  { role: 'midfield', number: 8, fx: 0.5, fy: 0.38 },
  { role: 'forward', number: 10, fx: 0.44, fy: 0.62 },
];

// One slot's spot, with a breath of jitter so the formation never
// looks stamped out. The jitter is drawn from the match's own rng, in
// the same order every time.
function slotSpot(slot, mirror, rng) {
  const along = mirror ? 1 - slot.fx : slot.fx;
  const jitterX = (rng() - 0.5) * 6;
  const jitterY = (rng() - 0.5) * 6;
  return {
    x: PITCH.x + along * PITCH.w + jitterX,
    y: PITCH.y + slot.fy * PITCH.h + jitterY,
  };
}

// One shirt on the pitch: identity and kit from the slot, position
// from the slot's spot, and the per-player state a match starts with.
function dressSlot(slot, index, team, spot, centre) {
  return {
    id: `${team.key}-${index}`,
    team: team.key,
    role: slot.role,
    number: slot.number,
    x: spot.x,
    y: spot.y,
    vx: 0,
    vy: 0,
    facing: team.attacks,
    stamina: PLAYER.staminaMax,
    sprinting: false,
    hasBall: false,
    // Where the AI is running to, re-picked every AI_THINK seconds.
    targetX: centre.x,
    targetY: centre.y,
    thinkIn: 0,
  };
}

function lineUp(team, mirror, rng) {
  const centre = { x: PITCH.x + PITCH.w / 2, y: PITCH.y + PITCH.h / 2 };
  return FORMATION.map((slot, i) => dressSlot(slot, i, team, slotSpot(slot, mirror, rng), centre));
}

// A ball at rest on the centre spot, going nowhere.
function freshBall() {
  const cx = PITCH.x + PITCH.w / 2;
  const cy = PITCH.y + PITCH.h / 2;
  return {
    x: cx,
    y: cy,
    vx: 0,
    vy: 0,
    height: 0,
    owner: null,
    lastTouch: 'home',
    trail: [],
  };
}

// The untouched state of a fresh match: kick-off phase, a full clock,
// no score, both teams lined up, and the captain on the ball.
function freshState(rng) {
  const foxes = lineUp(TEAMS.home, false, rng);
  const herons = lineUp(TEAMS.away, true, rng);
  return {
    phase: 'kickoff',
    phaseTime: 0,
    clock: MATCH_SECONDS,
    score: { home: 0, away: 0 },
    players: [...foxes, ...herons],
    ball: freshBall(),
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

export function newMatch(seed) {
  return freshState(seed);
}

// The players of one side, and the two lookups the loop needs: the
// player the human drives, and the player holding the ball.
function sidePlayers(match, teamKey) {
  return match.players.filter((p) => p.team === teamKey);
}

export function foxes(match) {
  return sidePlayers(match, 'home');
}

export function herons(match) {
  return sidePlayers(match, 'away');
}

export function controlled(match) {
  return match.players.find((p) => p.id === match.controlledId);
}

export function withBall(match) {
  const owner = match.ball.owner;
  if (!owner) return null;
  return match.players.find((p) => p.id === owner) ?? null;
}

// The ball back on the centre spot, at rest, going nowhere.
function centreBall(ball) {
  const cx = PITCH.x + PITCH.w / 2;
  const cy = PITCH.y + PITCH.h / 2;
  ball.x = cx;
  ball.y = cy;
  ball.vx = 0;
  ball.vy = 0;
  ball.height = 0;
  ball.trail = [];
}

// The forward taking it starts with the ball at his feet: stand him
// just beside the spot, on the side the ball dribbles from.
function placeKickoffTaker(match, kickingOff) {
  const taker = match.players.find(
    (p) => p.team === kickingOff && p.role === 'forward',
  );
  const ball = match.ball;
  ball.owner = taker ? taker.id : null;
  if (!taker) return;
  taker.hasBall = true;
  taker.x = PITCH.x + PITCH.w / 2 - taker.facing * 24;
  taker.y = PITCH.y + PITCH.h / 2 + 24;
}

// Everyone back to formation for a kick-off. The side that conceded
// takes it.
export function resetForKickoff(match, kickingOff, rng) {
  const foxes = lineUp(TEAMS.home, false, rng);
  const herons = lineUp(TEAMS.away, true, rng);
  match.players = [...foxes, ...herons];
  centreBall(match.ball);
  placeKickoffTaker(match, kickingOff);
  match.ball.lastTouch = kickingOff;
  match.goalScorer = null;
  match.holdTime = 0;
  match.holdCarrier = null;
  match.phase = 'kickoff';
  match.phaseTime = 0;
}

// One piece of confetti, born at the goal mouth and thrown up into
// the air. The draws come from the match's own rng, in a fixed order,
// so a goal always bursts the same way for a given seed.
function confettiPiece(goalX, cy, palette, rng) {
  const spread = (rng() - 0.5);
  return {
    x: goalX + spread * 48,
    y: cy + (rng() - 0.5) * 140,
    vx: (rng() - 0.5) * 280,
    vy: -70 - rng() * 240,
    rot: rng() * Math.PI * 2,
    vr: (rng() - 0.5) * 12,
    color: palette[Math.floor(rng() * palette.length)],
    life: 1.8 + rng() * 0.9,
  };
}

// A burst of confetti from the mouth that just conceded.
export function burstConfetti(match, scoringTeam, rng) {
  const goalX = scoringTeam === 'home' ? PITCH.x + PITCH.w : PITCH.x;
  const cy = PITCH.y + PITCH.h / 2;
  const palette = ['#f2c14e', '#e5484d', '#1f9d94', '#f5f0e1', '#7fb3ff', '#ff9d6c'];
  const pieces = [];
  for (let i = 0; i < 110; i++) {
    pieces.push(confettiPiece(goalX, cy, palette, rng));
  }
  match.confetti = pieces;
}

// The shared tail of a phase change: the ball dead, the phase set,
// its timer at zero.
function settlePhase(match, phase) {
  match.phase = phase;
  match.phaseTime = 0;
  match.ball.vx = 0;
  match.ball.vy = 0;
}

export function awardGoal(match, scoringTeam, rng) {
  match.score[scoringTeam] += 1;
  match.goalScorer = scoringTeam;
  match.crowdExcite = 1;
  burstConfetti(match, scoringTeam, rng ?? Math.random);
  const name = scoringTeam === 'home' ? TEAMS.home.name : TEAMS.away.name;
  match.log.push(`${name} strike — ${match.score.home} : ${match.score.away}`);
  settlePhase(match, 'goal');
  match.ball.owner = null;
}

export function blowFullTime(match) {
  settlePhase(match, 'fulltime');
}
