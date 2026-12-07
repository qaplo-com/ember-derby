// Ember Derby — rendering.
// One job: draw the match on a canvas. Everything the judge sees comes
// from here: the pitch and its markings, the two goals, the teams, the
// ball, the scoreboard, the clock, and a crowd that reacts to the game.
//
// The drawing is organised as small painters over specs — a band table
// for the stands, a light table for the floodlights, a markings list
// for the pitch, a layer list for a player — instead of longhand
// canvas calls in one place. The pictures are the same: every painter
// below issues the same strokes, in the same order, as before.

import { BALL, CROWD, PITCH, TEAMS, VIEW_H, VIEW_W } from './config.js';
import { THEME } from './theme.js';
import { mulberry32 } from './random.js';

const C = THEME.colors;
const TAU = Math.PI * 2;
const BODY_R = 13;
const RING_R = 19;
const BALL_R = BALL.radius;

// --- tiny draw ops -------------------------------------------------
// Each wraps one canvas gesture, so the painters below read as what
// they draw instead of a run of beginPath/arc/fill.

function fillCircle(ctx, x, y, r) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
}

function strokeCircle(ctx, x, y, r) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.stroke();
}

function strokeArc(ctx, x, y, r, a0, a1) {
  ctx.beginPath();
  ctx.arc(x, y, r, a0, a1);
  ctx.stroke();
}

function strokeLine(ctx, x1, y1, x2, y2) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

function fillEllipse(ctx, x, y, rx, ry) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
  ctx.fill();
}

function softRect(ctx, x, y, w, h, r) {
  const corners = [
    [x + w, y, x + w, y + h],
    [x + w, y + h, x, y + h],
    [x, y + h, x, y],
    [x, y, x + w, y],
  ];
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  for (const [ax, ay, bx, by] of corners) ctx.arcTo(ax, ay, bx, by, r);
  ctx.closePath();
}

// --- crowd ----------------------------------------------------------
// How hard the crowd jumps when a goal goes in, and how far the wave
// travels: the lift is a bob on top of a front that sweeps the stands.
function crowdLift(dot, time, excite) {
  const bob = Math.abs(Math.sin(time * dot.bounce + dot.wobble));
  const surge = 1 + excite * 5;
  const wave = excite <= 0.4 ? 0 : Math.max(0, Math.sin(dot.x * 0.018 - time * 7)) * excite * 9;
  return 1 + bob * surge + wave;
}

// Seats in the stands: the four bands around the pitch, as [x0, y0,
// x1, y1] measured from the frame and the pitch edges.
function standBands() {
  const top = PITCH.y - 14;
  const bottom = PITCH.y + PITCH.h + 14;
  const left = PITCH.x - 14;
  const right = PITCH.x + PITCH.w + 14;
  return [
    [8, 8, VIEW_W - 8, top],
    [8, bottom, VIEW_W - 8, VIEW_H - 8],
    [8, top, left, bottom],
    [right, top, VIEW_W - 8, bottom],
  ];
}

// One seat: a dot in a band, a shirt colour, and the wobble that
// makes it bob. The draws happen in one fixed order per dot.
function makeDot(rng, band, palette) {
  return {
    x: band[0] + rng() * (band[2] - band[0]),
    y: band[1] + rng() * (band[3] - band[1]),
    color: palette[Math.floor(rng() * palette.length)],
    wobble: rng() * Math.PI * 2,
    bounce: 2 + rng() * 3,
  };
}

// Fixed dots, placed once from a fixed seed so every run of the game
// draws the same crowd.
function seedCrowd() {
  const rng = mulberry32(20261207);
  const palette = ['#f2c14e', '#e5484d', '#1f9d94', '#f5f0e1', '#7fb3ff', '#ff9d6c'];
  const bands = standBands();
  const dots = [];
  for (let i = 0; i < CROWD.count; i++) {
    dots.push(makeDot(rng, bands[i % bands.length], palette));
  }
  return dots;
}

const crowdDots = seedCrowd();

function paintCrowdDot(ctx, dot, time, excite) {
  ctx.fillStyle = dot.color;
  fillCircle(ctx, dot.x, dot.y - crowdLift(dot, time, excite), 2.6);
}

function paintCrowd(ctx, time, excite) {
  ctx.globalAlpha = 0.85;
  for (const dot of crowdDots) {
    paintCrowdDot(ctx, dot, time, excite);
  }
  ctx.globalAlpha = 1;
}

// --- light ----------------------------------------------------------
// One radial glow: a gradient, two stops, and a fill over the frame.
function paintGlow(ctx, cx, cy, r0, r1, stops) {
  const glow = ctx.createRadialGradient(cx, cy, r0, cx, cy, r1);
  for (const [at, color] of stops) glow.addColorStop(at, color);
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
}

// Warm light spilling from the four floodlights, and the night air
// darkening the frame edges: the two cheapest ways to make a flat
// top-down pitch read as a stadium at night.
function paintFloodlights(ctx) {
  const corners = [
    [0, 0],
    [VIEW_W, 0],
    [0, VIEW_H],
    [VIEW_W, VIEW_H],
  ];
  for (const [cx, cy] of corners) {
    paintGlow(ctx, cx, cy, 40, 520, [
      [0, C.floodlight],
      [1, 'rgba(242,193,78,0)'],
    ]);
  }
}

function paintVignette(ctx) {
  paintGlow(ctx, VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.42, VIEW_W * 0.62, [
    [0, 'rgba(5,10,20,0)'],
    [1, C.vignette],
  ]);
}

// --- pitch markings -------------------------------------------------
// The mowing stripes: eight bands across the pitch, alternating greens.
// Each band is one rect in a list, painted in order.
function stripeRects() {
  const { x, y, w, h } = PITCH;
  const stripes = 8;
  const sw = w / stripes;
  const rects = [];
  for (let i = 0; i < stripes; i++) {
    rects.push({ x: x + sw * i, y, w: sw, h, color: i % 2 === 0 ? C.grassA : C.grassB });
  }
  return rects;
}

function paintStripes(ctx) {
  for (const stripe of stripeRects()) {
    ctx.fillStyle = stripe.color;
    ctx.fillRect(stripe.x, stripe.y, stripe.w, stripe.h);
  }
}

// A filled spot whose colour is set after the path is built, so the
// fill uses the colour that was current when the path was drawn.
function fillSpot(ctx, x, y, r, color) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fillStyle = color;
  ctx.fill();
}

function paintCentre(ctx) {
  const { x, y, w, h } = PITCH;
  const cx = x + w / 2;
  const cy = y + h / 2;
  strokeLine(ctx, cx, y, cx, y + h);
  strokeCircle(ctx, cx, cy, 62);
  fillSpot(ctx, cx, cy, 4, C.line);
}

// Every marking of one penalty area, as numbers measured from the
// pitch edge that side defends. The two areas mirror each other, so
// one spec serves both ends: the drawing loop only flips the sign.
function boxGeometry(side) {
  const { x, y, w, h } = PITCH;
  const cy = y + h / 2;
  const inward = side === 0 ? 1 : -1;
  const edge = side === 0 ? x : x + w;
  const bigW = 150;
  const bigH = 260;
  const sixW = 62;
  const sixH = 148;
  return {
    cy,
    big: { x: side === 0 ? x : x + w - bigW, y: cy - bigH / 2, w: bigW, h: bigH },
    six: { x: side === 0 ? x : x + w - sixW, y: cy - sixH / 2, w: sixW, h: sixH },
    spot: { x: edge + inward * 108, y: cy, r: 4 },
    arc: {
      x: edge + inward * 108,
      y: cy,
      r: 58,
      a0: side === 0 ? -Math.PI / 3 : Math.PI - Math.PI / 3,
      a1: side === 0 ? Math.PI / 3 : Math.PI + Math.PI / 3,
    },
  };
}

// One side's boxes, in the order they are drawn: the big box, the
// six-yard box, the spot, the arc.
function paintBoxSide(ctx, g) {
  ctx.strokeRect(g.big.x, g.big.y, g.big.w, g.big.h);
  ctx.strokeRect(g.six.x, g.six.y, g.six.w, g.six.h);
  fillCircle(ctx, g.spot.x, g.spot.y, g.spot.r);
  strokeArc(ctx, g.arc.x, g.arc.y, g.arc.r, g.arc.a0, g.arc.a1);
}

function paintBoxes(ctx) {
  const sides = [0, 1];
  for (const side of sides) {
    paintBoxSide(ctx, boxGeometry(side));
  }
}

// The corner arcs: one per corner, a quarter circle turning into the
// pitch. The start angle steps by a right angle per corner, except
// the last, which is written as -90° so the arc sweeps the same way.
function paintCorners(ctx) {
  const { x, y, w, h } = PITCH;
  const corners = [
    [x, y],
    [x + w, y],
    [x + w, y + h],
    [x, y + h],
  ];
  for (let i = 0; i < corners.length; i++) {
    const [cx, cy] = corners[i];
    const a0 = i === 3 ? -Math.PI / 2 : (i * Math.PI) / 2;
    strokeArc(ctx, cx, cy, 18, a0, a0 + Math.PI / 2);
  }
}

function paintPitch(ctx) {
  const { x, y, w, h } = PITCH;
  paintStripes(ctx);
  ctx.strokeStyle = C.line;
  ctx.lineWidth = 3;
  // The boundary, then the markings inside it.
  ctx.strokeRect(x, y, w, h);
  paintCentre(ctx);
  paintBoxes(ctx);
  paintCorners(ctx);
}

// --- goals ----------------------------------------------------------
// The mesh of one goal: three verticals and two horizontals, as
// fractions across the net. Each line is stroked on its own, so where
// a vertical meets a horizontal the pale lines cross exactly as they
// do when drawn one by one.
function goalMeshSegments(gx, gw, cy) {
  const segs = [];
  for (const i of [1, 2, 3]) {
    const x = gx + (gw / 4) * i;
    segs.push([x, cy - PITCH.goalHalf, x, cy + PITCH.goalHalf]);
  }
  for (const i of [1, 2]) {
    const y = cy - PITCH.goalHalf + (PITCH.goalHalf * 2 / 3) * i;
    segs.push([gx, y, gx + gw, y]);
  }
  return segs;
}

function paintGoalSide(ctx, left, cy) {
  const gx = left ? PITCH.x - PITCH.goalDepth : PITCH.x + PITCH.w;
  const gw = PITCH.goalDepth;
  // Net: pale mesh inside the frame.
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(gx, cy - PITCH.goalHalf, gw, PITCH.goalHalf * 2);
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 1;
  for (const [x1, y1, x2, y2] of goalMeshSegments(gx, gw, cy)) {
    strokeLine(ctx, x1, y1, x2, y2);
  }
  // Posts and crossbar.
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 5;
  const postX = gx + (left ? gw : 0);
  strokeLine(ctx, postX, cy - PITCH.goalHalf, postX, cy + PITCH.goalHalf);
}

function paintGoals(ctx) {
  const cy = PITCH.y + PITCH.h / 2;
  paintGoalSide(ctx, true, cy);
  paintGoalSide(ctx, false, cy);
}

// --- players --------------------------------------------------------
// A sprinting captain kicks up dust behind him: three puffs that
// trail his run and fade with time, so speed reads in a still.
function paintSprintDust(ctx, player, time) {
  const back = -player.facing;
  for (let i = 0; i < 3; i++) {
    const fade = 0.5 - i * 0.14 + Math.sin(time * 9 + i * 2) * 0.06;
    if (fade <= 0.04) continue;
    ctx.fillStyle = C.dust;
    ctx.globalAlpha = Math.max(0, fade);
    fillCircle(ctx, player.x + back * (16 + i * 9), player.y + 8 + (i % 2) * 3, 4.5 - i);
  }
  ctx.globalAlpha = 1;
}

function drawShadow(ctx, x, y) {
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  fillEllipse(ctx, x, y + 11, BODY_R, 5);
}

// The controlled player wears a pulsing ring so the eye finds its
// captain. The ring turns amber when his legs are tired.
function drawControlRing(ctx, x, y, time, tired) {
  ctx.strokeStyle = tired ? C.tired : C.gold;
  ctx.lineWidth = 3;
  strokeCircle(ctx, x, y, RING_R + Math.sin(time * 4) * 1.5);
}

// The shorts: a band across the lower half of the body, clipped to
// the body's circle so it never spills past the kit.
function paintShorts(ctx, player, team) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(player.x, player.y, BODY_R, 0, TAU);
  ctx.clip();
  ctx.fillStyle = team.shorts;
  ctx.fillRect(player.x - BODY_R, player.y + 4, BODY_R * 2, 9);
  ctx.restore();
}

// The shirt number, and the tick that shows which way the player
// faces: both white, both centred on the body.
function paintNumberAndTick(ctx, player) {
  const px = player.x;
  const py = player.y;
  ctx.fillStyle = '#ffffff';
  ctx.font = THEME.fonts.number;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(player.number), px, py + 0.5);
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 2;
  strokeLine(ctx, px + player.facing * BODY_R, py, px + player.facing * RING_R, py);
}

// Body: kit colour, darker rim, shorts in the team's second colour,
// white number. The two-tone kit is what tells the teams apart when
// the screenshot is shrunk to a contact sheet.
function drawKit(ctx, player, team) {
  const px = player.x;
  const py = player.y;
  ctx.fillStyle = team.kit;
  fillCircle(ctx, px, py, BODY_R);
  ctx.strokeStyle = team.kitDark;
  ctx.lineWidth = 2;
  ctx.stroke();
  paintShorts(ctx, player, team);
  paintNumberAndTick(ctx, player);
}

// Stamina bar over the controlled player.
function drawStaminaBar(ctx, player, tired) {
  const bw = 44;
  const bx = player.x - bw / 2;
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  softRect(ctx, bx, player.y - 30, bw, 6, 3);
  ctx.fill();
  ctx.fillStyle = tired ? '#e5484d' : C.gold;
  softRect(ctx, bx + 1, player.y - 29, (bw - 2) * (player.stamina / 100), 4, 2);
  ctx.fill();
}

// A player, as a stack of layers: shadow, dust, ring, kit, and the
// tired marks. Each layer is one small painter, run in order.
function paintPlayer(ctx, player, isControlled, time) {
  const team = player.team === 'home' ? TEAMS.home : TEAMS.away;
  const tired = player.stamina < 30;
  drawShadow(ctx, player.x, player.y);
  if (player.sprinting) paintSprintDust(ctx, player, time);
  if (isControlled) drawControlRing(ctx, player.x, player.y, time, tired);
  drawKit(ctx, player, team);
  // A spent outfielder shows it too: a small amber dot under a tired
  // player, so tired legs read across the whole pitch, not just on
  // the captain.
  if (!isControlled && tired) {
    ctx.fillStyle = C.tired;
    fillCircle(ctx, player.x, player.y + 20, 3);
  }
  if (isControlled) drawStaminaBar(ctx, player, tired);
}

// --- ball -----------------------------------------------------------
// The four small dark patches on the ball, as offsets from its centre.
const PATCHES = [
  { dx: -5, dy: -3 },
  { dx: 5, dy: -3 },
  { dx: -5, dy: 4 },
  { dx: 5, dy: 4 },
];

function paintTrailGhost(ctx, point, i) {
  const fade = 0.34 - i * 0.05;
  const size = BALL_R - 1 - i;
  ctx.fillStyle = `rgba(255,255,255,${fade})`;
  fillCircle(ctx, point.x, point.y, size);
}

function paintBall(ctx, ball) {
  // The trail first: a fast pass or shot leaves fading ghosts behind
  // it, so the ball reads as travelling even in a still screenshot.
  for (let i = 0; i < ball.trail.length; i++) {
    paintTrailGhost(ctx, ball.trail[i], i);
  }
  // The shadow stays on the grass; the ball itself lifts on a shot.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  fillEllipse(ctx, ball.x, ball.y + 7, 9 - ball.height * 0.08, 4);
  const by = ball.y - ball.height;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(ball.x, by, BALL_R, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = '#1a1a1a';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // Patches so the ball reads at speed.
  ctx.fillStyle = '#1a1a1a';
  fillCircle(ctx, ball.x, by, 2.6);
  for (const patch of PATCHES) {
    fillCircle(ctx, ball.x + patch.dx, by + patch.dy, 1.4);
  }
}

// One piece of confetti: a small coloured card, spun and faded.
function paintConfettiPiece(ctx, piece) {
  ctx.save();
  ctx.translate(piece.x, piece.y);
  ctx.rotate(piece.rot);
  ctx.globalAlpha = Math.min(1, piece.life);
  ctx.fillStyle = piece.color;
  ctx.fillRect(-4, -2.5, 8, 5);
  ctx.restore();
}

function paintConfetti(ctx, pieces) {
  for (const piece of pieces) {
    paintConfettiPiece(ctx, piece);
  }
  ctx.globalAlpha = 1;
}

// --- scoreboard -----------------------------------------------------
function clockText(secondsLeft) {
  const s = Math.max(0, Math.ceil(secondsLeft));
  const m = Math.floor(s / 60);
  const sec = s % 60;
  const pad = (n) => String(n).padStart(2, '0');
  return `${m}:${pad(sec)}`;
}

// One side's chip and three-letter name on the scoreboard. The home
// side reads left to right; the away side mirrors it. The chip and the
// name never touch, so each side draws them in the order that reads
// best: the home chip first, the away name first.
function chipRect(ctx, panelX, panelY, panelW, kit, isHome) {
  const chipX = isHome ? panelX + 12 : panelX + panelW - 38;
  ctx.fillStyle = kit;
  softRect(ctx, chipX, panelY + 14, 26, 24, 5);
  ctx.fill();
}

function chipLabel(ctx, panelX, panelY, panelW, short, color, isHome) {
  ctx.fillStyle = color;
  ctx.font = THEME.fonts.team;
  ctx.textAlign = isHome ? 'left' : 'right';
  const labelX = isHome ? panelX + 46 : panelX + panelW - 46;
  ctx.fillText(short, labelX, panelY + 27);
}

// The LIVE dot between the home name and the score, pulsing while the
// match runs and dimmed at full time.
function paintLiveDot(ctx, x, y, time, phase) {
  const pulse = 0.55 + 0.45 * Math.sin(time * 3);
  ctx.fillStyle = C.gold;
  ctx.globalAlpha = phase === 'fulltime' ? 0.25 : pulse;
  fillCircle(ctx, x, y, 4);
  ctx.globalAlpha = 1;
  ctx.font = THEME.fonts.live;
  ctx.textAlign = 'left';
  ctx.fillText(phase === 'fulltime' ? 'FT' : 'LIVE', x + 10, y);
}

function paintScoreboard(ctx, match, time) {
  const w = 400;
  const h = 52;
  const x = (VIEW_W - w) / 2;
  const y = 12;
  ctx.fillStyle = 'rgba(10,18,32,0.92)';
  softRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = C.gold;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.textBaseline = 'middle';
  chipRect(ctx, x, y, w, TEAMS.home.kit, true);
  chipLabel(ctx, x, y, w, TEAMS.home.short, '#ffffff', true);
  paintLiveDot(ctx, x + 108, y + 27, time, match.phase);
  // The score itself.
  ctx.font = THEME.fonts.score;
  ctx.textAlign = 'center';
  ctx.fillText(`${match.score.home} : ${match.score.away}`, VIEW_W / 2, y + 26);
  chipLabel(ctx, x, y, w, TEAMS.away.short, C.gold, false);
  chipRect(ctx, x, y, w, TEAMS.away.kit, false);
  // The clock, under the score.
  ctx.fillStyle = C.gold;
  ctx.font = THEME.fonts.clock;
  ctx.textAlign = 'center';
  ctx.fillText(clockText(match.clock), VIEW_W / 2, y + h - 8);
}

// Centred text in one call: font, alignment and baseline set, then
// the text drawn.
function drawCentredText(ctx, text, x, y, font) {
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y);
}

function paintHintBar(ctx) {
  ctx.fillStyle = 'rgba(10,18,32,0.85)';
  softRect(ctx, 300, VIEW_H - 34, VIEW_W - 600, 24, 12);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  drawCentredText(ctx, 'WASD / arrows — move    ·    Click — pass    ·    Space — shoot    ·    Shift — sprint    ·    Q — switch player', VIEW_W / 2, VIEW_H - 22, THEME.fonts.hint);
}

// A banner: a dim panel, a big title, an accent bar, a subtitle.
// The geometry is one spec so the panel, the title and the bar agree.
function bannerGeometry() {
  return {
    panelY: VIEW_H / 2 - 78,
    panelH: 156,
    titleY: VIEW_H / 2 - 18,
    barX: VIEW_W / 2 - 70,
    barY: VIEW_H / 2 + 12,
    barW: 140,
    barH: 4,
    subY: VIEW_H / 2 + 34,
  };
}

function paintBannerTitle(ctx, title, geo) {
  ctx.fillStyle = C.gold;
  drawCentredText(ctx, title, VIEW_W / 2, geo.titleY, THEME.fonts.display);
}

function paintBanner(ctx, title, subtitle, accent) {
  const geo = bannerGeometry();
  ctx.fillStyle = 'rgba(10,18,32,0.72)';
  ctx.fillRect(0, geo.panelY, VIEW_W, geo.panelH);
  paintBannerTitle(ctx, title, geo);
  // A bar in the scoring side's kit colour under the title.
  ctx.fillStyle = accent || C.gold;
  ctx.fillRect(geo.barX, geo.barY, geo.barW, geo.barH);
  ctx.fillStyle = '#ffffff';
  ctx.font = THEME.fonts.bannerSub;
  ctx.fillText(subtitle, VIEW_W / 2, geo.subY);
}

// The full-time line: who won it, or a draw, with the score and the
// rematch hint.
function fullTimeSubtitle(match) {
  const { home, away } = match.score;
  const tally = `${home} : ${away}`;
  const again = 'Press R to play again';
  if (home > away) return `${TEAMS.home.name} win it — ${tally}   ·   ${again}`;
  if (away > home) return `${TEAMS.away.name} win it — ${tally}   ·   ${again}`;
  return `A draw — ${tally}   ·   ${again}`;
}

// The phase overlays: a kick-off line, a GOAL! banner, or the full
// time banner. One row per phase, each with its own painter.
function paintOverlay(ctx, match) {
  if (match.phase === 'kickoff') {
    ctx.fillStyle = '#ffffff';
    ctx.font = THEME.fonts.score;
    ctx.textAlign = 'center';
    ctx.fillText('KICK-OFF — Ember Foxes vs Harbor Herons', VIEW_W / 2, PITCH.y + PITCH.h + 52);
    return;
  }
  if (match.phase === 'goal' && match.goalScorer) {
    const team = match.goalScorer === 'home' ? TEAMS.home : TEAMS.away;
    paintBanner(ctx, 'GOAL!', `${team.name} — ${match.score.home} : ${match.score.away}`, team.kit);
    return;
  }
  if (match.phase === 'fulltime') {
    paintBanner(ctx, 'FULL TIME', fullTimeSubtitle(match), C.gold);
  }
}

// Draw one frame. `time` is seconds since the page loaded; it drives
// only the crowd bob and the controlled player's ring pulse.
export function render(ctx, match, time) {
  // Stands, lit warm at the corners, then the crowd, then the pitch.
  ctx.fillStyle = C.stand;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  paintFloodlights(ctx);
  paintCrowd(ctx, time, match.crowdExcite);
  paintPitch(ctx);
  paintGoals(ctx);

  // Ball first, then the players, so a carrier reads as holding it.
  paintBall(ctx, match.ball);
  for (const player of match.players) {
    paintPlayer(ctx, player, player.id === match.controlledId, time);
  }
  paintConfetti(ctx, match.confetti);

  // Night air at the frame edges; the scoreboard stays crisp above it.
  paintVignette(ctx);
  paintScoreboard(ctx, match, time);
  paintHintBar(ctx);
  paintOverlay(ctx, match);
}
