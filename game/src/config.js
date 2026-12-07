// Ember Derby — configuration.
// One clear job: every number the game tunes lives here, so the rest of
// the code reads like the rules of soccer, not a pile of magic constants.
// Visual tokens live in theme.js ("Floodlit Night"); this file holds
// only gameplay numbers, and the team kits below point at the theme.

import { THEME } from './theme.js';

export const VIEW_W = 1280;
export const VIEW_H = 720;

// The pitch, in world units (the canvas is the pitch plus stands).
export const PITCH = {
  x: 96,
  y: 84,
  w: 1088,
  h: 512,
  goalHalf: 52, // half the width of a goal mouth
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
    attacks: 1, // attacks the right-hand goal
  },
  away: {
    key: 'away',
    name: THEME.teams.away.name,
    short: THEME.teams.away.short,
    kit: THEME.teams.away.kit,
    kitDark: THEME.teams.away.kitDark,
    shorts: THEME.teams.away.shorts,
    attacks: -1, // attacks the left-hand goal
  },
};

// A match is a 2-minute sprint: short enough to finish, long enough to
// build a move. The clock only runs while the ball is in play.
export const MATCH_SECONDS = 120;

// Player movement, in world units per second.
export const PLAYER = {
  radius: 13,
  walkSpeed: 205,
  sprintSpeed: 295,
  staminaMax: 100,
  staminaDrain: 34, // per second while sprinting
  staminaRegen: 22, // per second while not sprinting
  accel: 1400,
};

export const BALL = {
  radius: 8,
  friction: 0.62, // velocity kept per second (exponential decay)
  dribbleOffset: 20, // ball sits this far ahead of its carrier
  passSpeed: 520,
  shotSpeed: 780,
  maxSpeed: 900,
  // A shot rises: the ball's drawn height peaks mid-flight, its shadow
  // stays on the ground. Height is purely visual.
  shotLift: 26,
};

// Goalkeeper behaviour.
export const KEEPER = {
  lineOffset: 26, // how far off the goal line the keeper stands
  diveSpeed: 330,
  catchRadius: 26,
};

// AI reaction: how often (seconds) each outfield AI re-picks its target.
export const AI_THINK = 0.25;

// Crowd: dots in the stands. They bob gently, and jump on a goal.
export const CROWD = {
  count: 420,
  celebrateSeconds: 2.5,
};

