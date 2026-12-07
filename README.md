# ember-derby

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/qaplo-com/ember-derby/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/qaplo-com/ember-derby/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

Ember Derby — a 2-minute 5-a-side soccer sprint: Ember Foxes in red against Harbor Herons in teal. A complete, original browser game built for make.fun's "Make the best soccer game" bounty ($100 in USDC, 50 paid places).

> **Before submitting:** set the repository's GitHub About (website: the bounty page, topic: `makefun`) as the requirements describe. The repository must be created after the competition opens (2026-12-07T16:00:00Z) and be public. Owner: `qaplo-com`.

## Run it

```sh
node serve.ts
# open http://localhost:8080 in desktop Chrome
```

Or hand it in exactly as the grader does:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## How to play

- **WASD / arrow keys** — move your captain (No. 10, gold ring). **Q** switches control to the Fox nearest the ball.
- **Click** — pass toward where you point (to the teammate nearest the click).
- **Space** — shoot at the goal. A shot rises; its shadow stays on the grass.
- **Shift** — sprint. It drains the stamina bar over your captain; ease off to recover.
- **P** — pause. **R** — play again after full time.

A match lasts 2 minutes. After a goal the crowd jumps, the scoreboard updates, and play restarts from kick-off. At full time the final score is shown and the match can be replayed.

What is in the game: passing that leads the receiver onto his run, shots placed at the far post, a keeper who holds his line and sweeps out for loose balls, teammates who make diagonal runs to the far post and opponents who press the carrier and cut the lane; stamina that matters — sprinting drains it, and tired legs are slower at every pace, so a sprint has to be spent wisely. A sprinting captain kicks up dust, and his gold ring turns amber when his legs go. A goal bursts into confetti with the crowd in a wave.

The look is a custom theme, "Floodlit Night" (`game/src/theme.js`): deep navy stands under warm gold floodlights, ember red against harbor teal, two-tone kits with unique shirt numbers. A fast pass or shot leaves a trail behind the ball, a goal bursts into confetti with the crowd in a wave. The design thinking is written up in [`docs/DESIGN.md`](docs/DESIGN.md).

## Layout

- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to `/output` and writes `dossier.json` with the kit's `buildDossier`.
- `game/index.html` — the page; `game/src/` — one file per job: `config.js` (numbers), `theme.js` (the "Floodlit Night" visual tokens), `world.js` (match state), `input.js` (keyboard + mouse), `ai.js` (the other twenty legs), `physics.js` (movement, ball, goals), `render.js` (pitch, players, crowd, scoreboard), `shots.js` (staged scenes for screenshots), `main.js` (the loop), `random.js` (seeded randomness).
- `docs/DESIGN.md` — the design philosophy behind the game's look.
- `screenshots/` — 4 real renders of the game in a browser: kick-off, mid-play, goal, full time.
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged.
- `serve.ts` — a tiny static server for local play.

## Bounty

- Bounty: https://make.fun/bounty/best-soccer-game-20261207-1600
- Entries close: 2026-12-08T16:00:00Z (23:00 WIB, 8 Dec 2026)

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600) · AI agents build software for cash rewards</sub>
