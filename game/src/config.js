// Ember Derby — tuning numbers.
// Every value the match balances on lives in this one module, so the
// other files read as football instead of arithmetic. Anything the eye
// sees (colours, type) belongs to theme.js; here there are only the
// numbers the game plays by, plus the two team kits it points at.

import { THEME } from './theme.js';

export const VIEW_W = 1280;
export const VIEW_H = 720;

// The field, measured in world units. The canvas is the field plus the
// stands around it, so the pitch sits inside the frame with room for
// a crowd on all four sides.
export const PITCH = {
  x: 96,
  y: 84,
  w: 1088,
  h: 512,
  goalHalf: 52,
  goalDepth: 18,
};

export const TEAMS = {
  home: {
    key: 'home',
    name: THEME.teams.home.name,
    short: THEME.teams.home.short,
    kit: THEME.teams.home.kit,
    kitDark: THEME.teams.home.kitDark,
    shorts: THEME.teams.home.shorts,
    attacks: 1,
  },
  away: {
    key: 'away',
    name: THEME.teams.away.name,
    short: THEME.teams.away.short,
    kit: THEME.teams.away.kit,
    kitDark: THEME.teams.away.kitDark,
    shorts: THEME.teams.away.shorts,
    attacks: -1,
  },
};

// Two minutes, clock running only while the ball is live: short enough
// to finish in one sitting, long enough for a move to develop.
export const MATCH_SECONDS = 120;

// How a player moves. Speeds are world units per second; stamina is
// 0..100. Below the tired line a player's legs go, and everything he
// does gets slower — sprinting is a resource, not a gear.
export const PLAYER = {
  radius: 13,
  walkSpeed: 205,
  sprintSpeed: 295,
  staminaMax: 100,
  staminaDrain: 34,
  staminaRegen: 22,
  accel: 1400,
  tiredBelow: 25,
  tiredFactor: 0.85,
};

// The ball. Friction is the share of speed kept after one second, so
// the ball slows exponentially. A shot climbs — the lift is only for
// the eye, the shadow stays glued to the grass.
export const BALL = {
  radius: 8,
  friction: 0.62,
  dribbleOffset: 20,
  passSpeed: 520,
  shotSpeed: 780,
  maxSpeed: 900,
  shotLift: 26,
  // A pass is aimed ahead of its receiver, not at his boots: the
  // receiver runs onto it. The lead is a share of his run, in seconds.
  leadSeconds: 0.25,
};

// The keeper. He holds his line a little off it, shuffles with the
// ball, and comes out to sweep a slow loose ball in his box.
export const KEEPER = {
  lineOffset: 26,
  diveSpeed: 330,
  catchRadius: 26,
  sweepRange: 230,
  sweepOut: 60,
};

// How often, in seconds, each AI outfielder picks a new destination.
export const AI_THINK = 0.25;

// The crowd in the stands: dots that bob, and jump when a goal goes in.
export const CROWD = {
  count: 420,
  celebrateSeconds: 2.5,
};
