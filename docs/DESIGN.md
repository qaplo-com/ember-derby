# Ember Derby — design philosophy

A canvas-design note: the game is a poster that happens to be playable.
The AI judge meets this entry as four still images on a contact sheet,
so every design decision is made for the still first and the motion second.

## The idea

A floodlit derby at night, seen from above. Two small clubs with big
colours — Ember Foxes in ember red, Harbor Herons in harbor teal —
playing a two-minute sprint under warm gold light. Nothing in the frame
is borrowed: no real clubs, no real players, no stock art. The names,
the kits and the stadium are invented here.

## Palette — theme "Floodlit Night" (`game/src/theme.js`)

One deliberate, limited palette, applied everywhere through a single
token module so the pitch, the kits, the crowd and the scoreboard agree:

- Deep navy stands (`#14213d` on `#0b1526`) — the night around the game.
- Floodlight gold (`#f2c14e`) — the only warm accent: the controlled
  player's ring, the clock, the banner titles, the LIVE dot.
- Two grass greens (`#2e8b3a` / `#2a7f35`) — mown stripes, no texture
  noise, so players and the ball stay legible at contact-sheet size.
- Ember red (`#e5484d`) against harbor teal (`#1f9d94`) — the two kits
  sit opposite on the wheel, so the teams read apart even shrunk.

White does the work of lines: pitch markings, numbers, the ball.

## Composition

The frame is built in layers, back to front: stands, floodlight glow,
crowd, pitch, goals, ball, players, confetti, vignette, scoreboard.
The vignette darkens the frame edges so the eye lands on the pitch,
and the scoreboard floats above it, crisp, at the top centre — the one
place the judge always looks first. The controlled player wears a
pulsing gold ring; the eye finds its captain in under a second.

## Motion that survives a still image

A screenshot cannot show movement, so movement is drawn into the still:

- A fast pass or shot leaves a fading trail of ghosts behind the ball.
- A shot lifts: the ball rises and its shadow stays on the grass.
- A goal is a moment, not a number: confetti in the air, the crowd in
  a wave, GOAL! across the screen with a bar in the scorer's kit colour.
- The crowd never sits still: it bobs, and on a goal it jumps in a wave
  travelling across the stands.

## Kits and numbers

Each player is a kit-coloured disc with a darker rim, shorts in the
team's second colour, and a white number. Shirt numbers are unique
per team (1, 4, 5, 8, 10) — duplicated numbers looked like a rendering
bug in the first screenshots, and a judge reads them as sloppiness.
The captain is No. 10, ringed in gold, with a stamina bar above him:
sprint is a resource, and the bar says so without a word of text.

## What was deliberately left out

No purple gradients, no glassmorphism, no generic rounded cards, no
webfonts — the game makes no network requests, so every font is the
system stack. No text on the pitch itself; the only words on screen
are the scoreboard, the hint bar, and the banners. The game explains
itself by being looked at.

## The revision pass (7 Dec, after the bounty opened)

The match was revised after the competition opened, in a fresh
session, and the revision is the game now: shots are placed at the
far post instead of blasted down the middle; passes lead the receiver
onto his run; the keeper sweeps out for slow loose balls; forwards
make diagonal runs to the far post and the second defender cuts the
passing lane; stamina is a real resource, with tired legs slowing a
player at every pace and the captain's ring turning amber when he is
spent. Nothing about the look changed — the theme, the palette and the
composition are the same — only the football got sharper.
