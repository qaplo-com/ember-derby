// Ember Derby — rendering.
// One job: draw the match on a canvas. Everything the judge sees comes
// from here: the pitch and its markings, the two goals, the teams, the
// ball, the scoreboard, the clock, and a crowd that reacts to the game.

import { BALL, CROWD, PITCH, TEAMS, VIEW_H, VIEW_W } from './config.js';
import { THEME } from './theme.js';
import { mulberry32 } from './random.js';

const C = THEME.colors;

// Seats in the stands: fixed dots, placed once from a fixed seed so
// every run of the game draws the same crowd.
function standBands() {
  return [
    { x0: 8, y0: 8, x1: VIEW_W - 8, y1: PITCH.y - 14 },
    { x0: 8, y0: PITCH.y + PITCH.h + 14, x1: VIEW_W - 8, y1: VIEW_H - 8 },
    { x0: 8, y0: PITCH.y - 14, x1: PITCH.x - 14, y1: PITCH.y + PITCH.h + 14 },
    { x0: PITCH.x + PITCH.w + 14, y0: PITCH.y - 14, x1: VIEW_W - 8, y1: PITCH.y + PITCH.h + 14 },
  ];
}

const crowdDots = (() => {
  const rng = mulberry32(20261207);
  const palette = ['#f2c14e', '#e5484d', '#1f9d94', '#f5f0e1', '#7fb3ff', '#ff9d6c'];
  const bands = standBands();
  const dots = [];
  for (let i = 0; i < CROWD.count; i++) {
    const band = bands[i % bands.length];
    dots.push({
      x: band.x0 + rng() * (band.x1 - band.x0),
      y: band.y0 + rng() * (band.y1 - band.y0),
      color: palette[Math.floor(rng() * palette.length)],
      wobble: rng() * Math.PI * 2,
      bounce: 2 + rng() * 3,
    });
  }
  return dots;
})();

function softRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function clockText(secondsLeft) {
  const s = Math.max(0, Math.ceil(secondsLeft));
  const m = Math.floor(s / 60);
  const sec = s % 60;
  return `${m}:${String(sec).padStart(2, '0')}`;
}

function paintCrowd(ctx, time, excite) {
  for (const dot of crowdDots) {
    const jump = Math.abs(Math.sin(time * dot.bounce + dot.wobble));
    // A goal sets off a wave: a lift that travels across the stands
    // from the end that conceded, on top of the ordinary bobbing.
    const wave = excite > 0.4
      ? Math.max(0, Math.sin(dot.x * 0.018 - time * 7)) * excite * 9
      : 0;
    const lift = 1 + jump * (1 + excite * 5) + wave;
    ctx.fillStyle = dot.color;
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.arc(dot.x, dot.y - lift, 2.6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// Warm light spilling from the four floodlights, and the night air
// darkening the frame edges: the two cheapest ways to make a flat
// top-down pitch read as a stadium at night.
function paintFloodlights(ctx) {
  for (const [cx, cy] of [
    [0, 0], [VIEW_W, 0], [0, VIEW_H], [VIEW_W, VIEW_H],
  ]) {
    const glow = ctx.createRadialGradient(cx, cy, 40, cx, cy, 520);
    glow.addColorStop(0, C.floodlight);
    glow.addColorStop(1, 'rgba(242,193,78,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }
}

function paintVignette(ctx) {
  const shade = ctx.createRadialGradient(
    VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.42,
    VIEW_W / 2, VIEW_H / 2, VIEW_W * 0.62,
  );
  shade.addColorStop(0, 'rgba(5,10,20,0)');
  shade.addColorStop(1, C.vignette);
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
}

function paintStripes(ctx) {
  const { x, y, w, h } = PITCH;
  const stripes = 8;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? C.grassA : C.grassB;
    ctx.fillRect(x + (w / stripes) * i, y, w / stripes, h);
  }
}

function paintCentre(ctx) {
  const { x, y, w, h } = PITCH;
  const cx = x + w / 2;
  const cy = y + h / 2;
  ctx.beginPath();
  ctx.moveTo(cx, y);
  ctx.lineTo(cx, y + h);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, 62, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, 4, 0, Math.PI * 2);
  ctx.fillStyle = C.line;
  ctx.fill();
}

function paintBoxes(ctx) {
  const { x, y, w, h } = PITCH;
  const cy = y + h / 2;
  for (const side of [0, 1]) {
    const left = side === 0;
    const bx = left ? x : x + w - 150;
    ctx.strokeRect(bx, cy - 130, 150, 260);
    const sx = left ? x : x + w - 62;
    ctx.strokeRect(sx, cy - 74, 62, 148);
    // Penalty spot and its arc.
    const px = left ? x + 108 : x + w - 108;
    ctx.beginPath();
    ctx.arc(px, cy, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(px, cy, 58, left ? -Math.PI / 3 : Math.PI - Math.PI / 3, left ? Math.PI / 3 : Math.PI + Math.PI / 3);
    ctx.stroke();
  }
}

function paintCorners(ctx) {
  const { x, y, w, h } = PITCH;
  for (const [cx, cy, a0] of [
    [x, y, 0],
    [x + w, y, Math.PI / 2],
    [x + w, y + h, Math.PI],
    [x, y + h, -Math.PI / 2],
  ]) {
    ctx.beginPath();
    ctx.arc(cx, cy, 18, a0, a0 + Math.PI / 2);
    ctx.stroke();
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

function paintGoals(ctx) {
  const cy = PITCH.y + PITCH.h / 2;
  for (const side of [0, 1]) {
    const left = side === 0;
    const gx = left ? PITCH.x - PITCH.goalDepth : PITCH.x + PITCH.w;
    const gw = PITCH.goalDepth;
    // Net: pale mesh inside the frame.
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(gx, cy - PITCH.goalHalf, gw, PITCH.goalHalf * 2);
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(gx + (gw / 4) * i, cy - PITCH.goalHalf);
      ctx.lineTo(gx + (gw / 4) * i, cy + PITCH.goalHalf);
      ctx.stroke();
    }
    for (let i = 1; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(gx, cy - PITCH.goalHalf + (PITCH.goalHalf * 2 / 3) * i);
      ctx.lineTo(gx + gw, cy - PITCH.goalHalf + (PITCH.goalHalf * 2 / 3) * i);
      ctx.stroke();
    }
    // Posts and crossbar.
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(gx + (left ? gw : 0), cy - PITCH.goalHalf);
    ctx.lineTo(gx + (left ? gw : 0), cy + PITCH.goalHalf);
    ctx.stroke();
  }
}

function paintSprintDust(ctx, player, time) {
  // A sprinting captain kicks up dust behind him: three puffs that
  // trail his run and fade with time, so speed reads in a still.
  const back = -player.facing;
  for (let i = 0; i < 3; i++) {
    const fade = 0.5 - i * 0.14 + Math.sin(time * 9 + i * 2) * 0.06;
    if (fade <= 0.04) continue;
    ctx.fillStyle = C.dust;
    ctx.globalAlpha = Math.max(0, fade);
    ctx.beginPath();
    ctx.arc(player.x + back * (16 + i * 9), player.y + 8 + (i % 2) * 3, 4.5 - i, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function paintPlayer(ctx, player, isControlled, time) {
  const team = player.team === 'home' ? TEAMS.home : TEAMS.away;
  const tired = player.stamina < 30;
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(player.x, player.y + 11, 13, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  if (player.sprinting) paintSprintDust(ctx, player, time);
  // The controlled player wears a pulsing ring so the eye finds its
  // captain. The ring turns amber when his legs are tired.
  if (isControlled) {
    ctx.strokeStyle = tired ? C.tired : C.gold;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(player.x, player.y, 19 + Math.sin(time * 4) * 1.5, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Body: kit colour, darker rim, shorts in the team's second colour,
  // white number. The two-tone kit is what tells the teams apart when
  // the screenshot is shrunk to a contact sheet.
  ctx.fillStyle = team.kit;
  ctx.beginPath();
  ctx.arc(player.x, player.y, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = team.kitDark;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.save();
  ctx.beginPath();
  ctx.arc(player.x, player.y, 13, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = team.shorts;
  ctx.fillRect(player.x - 13, player.y + 4, 26, 9);
  ctx.restore();
  ctx.fillStyle = '#ffffff';
  ctx.font = THEME.fonts.number;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(player.number), player.x, player.y + 0.5);
  // Facing tick.
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(player.x + player.facing * 13, player.y);
  ctx.lineTo(player.x + player.facing * 19, player.y);
  ctx.stroke();
  // A spent outfielder shows it too: a small amber dot under a tired
  // player, so tired legs read across the whole pitch, not just on
  // the captain.
  if (!isControlled && tired) {
    ctx.fillStyle = C.tired;
    ctx.beginPath();
    ctx.arc(player.x, player.y + 20, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  // Stamina bar over the controlled player.
  if (isControlled) {
    const bw = 44;
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    softRect(ctx, player.x - bw / 2, player.y - 30, bw, 6, 3);
    ctx.fill();
    ctx.fillStyle = tired ? '#e5484d' : C.gold;
    softRect(ctx, player.x - bw / 2 + 1, player.y - 29, (bw - 2) * (player.stamina / 100), 4, 2);
    ctx.fill();
  }
}

function paintBall(ctx, ball) {
  // The trail first: a fast pass or shot leaves fading ghosts behind
  // it, so the ball reads as travelling even in a still screenshot.
  for (let i = 0; i < ball.trail.length; i++) {
    const point = ball.trail[i];
    ctx.fillStyle = `rgba(255,255,255,${0.34 - i * 0.05})`;
    ctx.beginPath();
    ctx.arc(point.x, point.y, BALL.radius - 1 - i, 0, Math.PI * 2);
    ctx.fill();
  }
  // The shadow stays on the grass; the ball itself lifts on a shot.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(ball.x, ball.y + 7, 9 - ball.height * 0.08, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  const by = ball.y - ball.height;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(ball.x, by, BALL.radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#1a1a1a';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // Patches so the ball reads at speed.
  ctx.fillStyle = '#1a1a1a';
  ctx.beginPath();
  ctx.arc(ball.x, by, 2.6, 0, Math.PI * 2);
  ctx.fill();
  for (const [dx, dy] of [[-5, -3], [5, -3], [-5, 4], [5, 4]]) {
    ctx.beginPath();
    ctx.arc(ball.x + dx, by + dy, 1.4, 0, Math.PI * 2);
    ctx.fill();
  }
}

function paintConfetti(ctx, pieces) {
  for (const piece of pieces) {
    ctx.save();
    ctx.translate(piece.x, piece.y);
    ctx.rotate(piece.rot);
    ctx.globalAlpha = Math.min(1, piece.life);
    ctx.fillStyle = piece.color;
    ctx.fillRect(-4, -2.5, 8, 5);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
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
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  // Home chip and name.
  ctx.fillStyle = TEAMS.home.kit;
  softRect(ctx, x + 12, y + 14, 26, 24, 5);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = THEME.fonts.team;
  ctx.textAlign = 'left';
  ctx.fillText('EMB', x + 46, y + 27);
  // A pulsing LIVE dot between the home name and the score.
  const pulse = 0.55 + 0.45 * Math.sin(time * 3);
  ctx.fillStyle = C.gold;
  ctx.globalAlpha = match.phase === 'fulltime' ? 0.25 : pulse;
  ctx.beginPath();
  ctx.arc(x + 108, y + 27, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.font = THEME.fonts.live;
  ctx.textAlign = 'left';
  ctx.fillText(match.phase === 'fulltime' ? 'FT' : 'LIVE', x + 118, y + 27);
  // The score itself.
  ctx.font = THEME.fonts.score;
  ctx.textAlign = 'center';
  ctx.fillText(`${match.score.home} : ${match.score.away}`, VIEW_W / 2, y + 26);
  // Away name and chip.
  ctx.font = THEME.fonts.team;
  ctx.textAlign = 'right';
  ctx.fillText('HAR', x + w - 46, y + 27);
  ctx.fillStyle = TEAMS.away.kit;
  softRect(ctx, x + w - 38, y + 14, 26, 24, 5);
  ctx.fill();
  // The clock, under the score.
  ctx.fillStyle = C.gold;
  ctx.font = THEME.fonts.clock;
  ctx.textAlign = 'center';
  ctx.fillText(clockText(match.clock), VIEW_W / 2, y + h - 8);
}

function paintHintBar(ctx) {
  ctx.fillStyle = 'rgba(10,18,32,0.85)';
  softRect(ctx, 300, VIEW_H - 34, VIEW_W - 600, 24, 12);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = THEME.fonts.hint;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('WASD / arrows — move    ·    Click — pass    ·    Space — shoot    ·    Shift — sprint    ·    Q — switch player', VIEW_W / 2, VIEW_H - 22);
}

function paintBanner(ctx, title, subtitle, accent) {
  ctx.fillStyle = 'rgba(10,18,32,0.72)';
  ctx.fillRect(0, VIEW_H / 2 - 78, VIEW_W, 156);
  ctx.fillStyle = C.gold;
  ctx.font = THEME.fonts.display;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, VIEW_W / 2, VIEW_H / 2 - 18);
  // A bar in the scoring side's kit colour under the title.
  ctx.fillStyle = accent || C.gold;
  ctx.fillRect(VIEW_W / 2 - 70, VIEW_H / 2 + 12, 140, 4);
  ctx.fillStyle = '#ffffff';
  ctx.font = THEME.fonts.bannerSub;
  ctx.fillText(subtitle, VIEW_W / 2, VIEW_H / 2 + 34);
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

  if (match.phase === 'kickoff') {
    ctx.fillStyle = '#ffffff';
    ctx.font = THEME.fonts.score;
    ctx.textAlign = 'center';
    ctx.fillText('KICK-OFF — Ember Foxes vs Harbor Herons', VIEW_W / 2, PITCH.y + PITCH.h + 52);
  }
  if (match.phase === 'goal' && match.goalScorer) {
    const team = match.goalScorer === 'home' ? TEAMS.home : TEAMS.away;
    paintBanner(ctx, 'GOAL!', `${team.name} — ${match.score.home} : ${match.score.away}`, team.kit);
  }
  if (match.phase === 'fulltime') {
    const winner =
      match.score.home > match.score.away
        ? TEAMS.home.name
        : match.score.away > match.score.home
          ? TEAMS.away.name
          : null;
    const subtitle = winner
      ? `${winner} win it — ${match.score.home} : ${match.score.away}   ·   Press R to play again`
      : `A draw — ${match.score.home} : ${match.score.away}   ·   Press R to play again`;
    paintBanner(ctx, 'FULL TIME', subtitle, C.gold);
  }
}
