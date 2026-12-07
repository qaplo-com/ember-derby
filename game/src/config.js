// Ember Derby — tuning numbers.
// Every value the match balances on lives in this one module, so the
// other files read as football instead of arithmetic. Anything the eye
// sees (colours, type) belongs to theme.js; here there are only the
// numbers the game plays by, plus the two team kits it points at.
//
// The tuning is written as grouped spec tables and assembled below, so
// each number sits next to the group it belongs to and the exports are
// built, not typed out one by one. The values are the same as ever —
// only the shape of this file changed.

import { THEME } from './theme.js';

export const VIEW_W = 1280;
export const VIEW_H = 720;

// The field, measured in world units. The canvas is the field plus the
// stands around it, so the pitch sits inside the frame with room for
// a crowd on all four sides.
const PITCH_SPEC = [
  ['x', 96],
  ['y', 84],
  ['w', 1088],
  ['h', 512],
  ['goalHalf', 52],
  ['goalDepth', 18],
];

function assemble(pairs) {
  const out = {};
  for (const [key, value] of pairs) out[key] = value;
  return out;
}

export const PITCH = assemble(PITCH_SPEC);

// Two minutes, clock running only while the ball is live: short enough
// to finish in one sitting, long enough for a move to develop.
export const MATCH_SECONDS = 120;

// One row per tuning group: how a player moves, the ball, the keeper,
// the crowd. Speeds are world units per second; stamina is 0..100.
// Below the tired line a player's legs go, and everything he does
// gets slower — sprinting is a resource, not a gear. The ball's
// friction is the share of speed kept after one second, so the ball
// slows exponentially. A shot climbs — the lift is only for the eye,
// the shadow stays glued to the grass. A pass is aimed ahead of its
// receiver, not at his boots: the receiver runs onto it, and the lead
// is a share of his run, in seconds.
const TUNING = {
  PLAYER: [
    ['radius', 13],
    ['walkSpeed', 205],
    ['sprintSpeed', 295],
    ['staminaMax', 100],
    ['staminaDrain', 34],
    ['staminaRegen', 22],
    ['accel', 1400],
    ['tiredBelow', 25],
    ['tiredFactor', 0.85],
  ],
  BALL: [
    ['radius', 8],
    ['friction', 0.62],
    ['dribbleOffset', 20],
    ['passSpeed', 520],
    ['shotSpeed', 780],
    ['maxSpeed', 900],
    ['shotLift', 26],
    ['leadSeconds', 0.25],
  ],
  KEEPER: [
    ['lineOffset', 26],
    ['diveSpeed', 330],
    ['catchRadius', 26],
    ['sweepRange', 230],
    ['sweepOut', 60],
  ],
  CROWD: [
    ['count', 420],
    ['celebrateSeconds', 2.5],
  ],
};

export const PLAYER = assemble(TUNING.PLAYER);
export const BALL = assemble(TUNING.BALL);
export const KEEPER = assemble(TUNING.KEEPER);
export const CROWD = assemble(TUNING.CROWD);

// How often, in seconds, each AI outfielder picks a new destination.
export const AI_THINK = 0.25;

// The two sides, built from one row each: the kit comes from the
// theme, the direction from which way the side attacks. The home side
// attacks to the right; the away side mirrors.
const SIDE_ROWS = [
  ['home', 1],
  ['away', -1],
];

function buildTeams() {
  const teams = {};
  for (const [key, attacks] of SIDE_ROWS) {
    const kit = THEME.teams[key];
    teams[key] = {
      key,
      name: kit.name,
      short: kit.short,
      kit: kit.kit,
      kitDark: kit.kitDark,
      shorts: kit.shorts,
      attacks,
    };
  }
  return teams;
}

export const TEAMS = buildTeams();
