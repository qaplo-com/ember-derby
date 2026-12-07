// Ember Derby — the match state.
// One clear job: what a match *is* (players, ball, score, clock, phase)
// and how it is set up or reset. No drawing and no input here.

import { BALL, MATCH_SECONDS, PITCH, PLAYER, TEAMS } from './config.js';

// Formation slots, as fractions of the pitch, for a 5-a-side team.
// The home team attacks right; the away team's slots are mirrored.
// The forward stands slightly off-centre (x 0.44, mirrored to 0.56) so
// the two forwards do not stand on top of each other at kick-off.
const FORMATION = [
  { role: 'keeper', x: 0.04, y: 0.5, number: 1 },
  { role: 'defender', x: 0.26, y: 0.22, number: 4 },
  { role: 'defender', x: 0.26, y: 0.78, number: 5 },
  { role: 'midfield', x: 0.5, y: 0.38, number: 8 },
  { role: 'forward', x: 0.44, y: 0.62, number: 10 },
];

function placeTeam(team, mirror, rng) {
  const cx = PITCH.x + PITCH.w / 2;
  const cy = PITCH.y + PITCH.h / 2;
  return FORMATION.map((slot, i) => {
    const fx = mirror ? 1 - slot.x : slot.x;
    return {
      id: `${team.key}-${i}`,
      team: team.key,
      role: slot.role,
      number: slot.number,
      x: PITCH.x + fx * PITCH.w + (rng() - 0.5) * 6,
      y: PITCH.y + slot.y * PITCH.h + (rng() - 0.5) * 6,
      vx: 0,
      vy: 0,
      facing: team.attacks,
      stamina: PLAYER.staminaMax,
      hasBall: false,
      // AI state, re-picked every AI_THINK seconds.
      targetX: cx,
      targetY: cy,
      thinkIn: 0,
    };
  });
}

export function createMatch(seed) {
  const rng = seed;
  const home = placeTeam(TEAMS.home, false, rng);
  const away = placeTeam(TEAMS.away, true, rng);
  return {
    phase: 'kickoff', // kickoff | play | goal | fulltime
    phaseTime: 0, // seconds spent in this phase
    clock: MATCH_SECONDS, // seconds left in the match
    score: { home: 0, away: 0 },
    players: [...home, ...away],
    ball: {
      x: PITCH.x + PITCH.w / 2,
      y: PITCH.y + PITCH.h / 2,
      vx: 0,
      vy: 0,
      height: 0, // visual lift of a shot, 0 = on the grass
      owner: null, // player id dribbling the ball, or null when loose
      lastTouch: 'home',
      trail: [], // recent positions of a fast loose ball, for the trail
    },
    // The player the human controls (home team's No. 10 by default).
    controlledId: 'home-4',
    goalScorer: null, // 'home' | 'away' | null, set while celebrating
    crowdExcite: 0, // 0..1, how wildly the crowd is reacting
    holdTime: 0, // seconds the current carrier has held the ball
    holdCarrier: null, // id of the carrier holdTime is measured for
    confetti: [], // goal-celebration pieces, spawned by registerGoal
    log: [], // short event lines for the full-time screen
  };
}

export function homeTeamPlayers(match) {
  return match.players.filter((p) => p.team === 'home');
}

export function awayTeamPlayers(match) {
  return match.players.filter((p) => p.team === 'away');
}

export function controlledPlayer(match) {
  return match.players.find((p) => p.id === match.controlledId);
}

export function ballCarrier(match) {
  if (!match.ball.owner) return null;
  return match.players.find((p) => p.id === match.ball.owner) ?? null;
}

// Put everyone back for a kickoff. The team that conceded kicks off.
export function resetKickoff(match, kickingOff, rng) {
  const home = placeTeam(TEAMS.home, false, rng);
  const away = placeTeam(TEAMS.away, true, rng);
  match.players = [...home, ...away];
  match.ball.x = PITCH.x + PITCH.w / 2;
  match.ball.y = PITCH.y + PITCH.h / 2;
  match.ball.vx = 0;
  match.ball.vy = 0;
  match.ball.height = 0;
  match.ball.trail = [];
  // The kickoff taker (a forward) starts with the ball at his feet:
  // stand him just beside the spot so the ball reads as his.
  const taker = match.players.find(
    (p) => p.team === kickingOff && p.role === 'forward',
  );
  match.ball.owner = taker ? taker.id : null;
  if (taker) {
    taker.hasBall = true;
    // Stand just beside the spot, on the side the ball dribbles from.
    taker.x = PITCH.x + PITCH.w / 2 - taker.facing * 24;
    taker.y = PITCH.y + PITCH.h / 2 + 24;
  }
  match.ball.lastTouch = kickingOff;
  match.goalScorer = null;
  match.holdTime = 0;
  match.holdCarrier = null;
  match.phase = 'kickoff';
  match.phaseTime = 0;
}

// Spawn a burst of confetti from the goal mouth that just conceded.
export function spawnConfetti(match, scoringTeam, rng) {
  const goalX = scoringTeam === 'home' ? PITCH.x + PITCH.w : PITCH.x;
  const cy = PITCH.y + PITCH.h / 2;
  const palette = ['#f2c14e', '#e5484d', '#1f9d94', '#f5f0e1', '#7fb3ff', '#ff9d6c'];
  match.confetti = [];
  for (let i = 0; i < 90; i++) {
    match.confetti.push({
      x: goalX + (rng() - 0.5) * 40,
      y: cy + (rng() - 0.5) * 120,
      vx: (rng() - 0.5) * 260,
      vy: -60 - rng() * 220,
      rot: rng() * Math.PI * 2,
      vr: (rng() - 0.5) * 12,
      color: palette[Math.floor(rng() * palette.length)],
      life: 1.6 + rng() * 0.9,
    });
  }
}

export function registerGoal(match, scoringTeam, rng) {
  match.score[scoringTeam] += 1;
  match.goalScorer = scoringTeam;
  match.crowdExcite = 1;
  spawnConfetti(match, scoringTeam, rng ?? Math.random);
  const name = scoringTeam === 'home' ? TEAMS.home.name : TEAMS.away.name;
  match.log.push(
    `${name} score — ${match.score.home} : ${match.score.away}`,
  );
  match.phase = 'goal';
  match.phaseTime = 0;
  match.ball.vx = 0;
  match.ball.vy = 0;
  match.ball.owner = null;
}

export function endMatch(match) {
  match.phase = 'fulltime';
  match.phaseTime = 0;
  match.ball.vx = 0;
  match.ball.vy = 0;
}
