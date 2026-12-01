# makefun-arcade-game

[![make.fun · best-arcade-game-20261201-2000](https://make.fun/badge/best-arcade-game-20261201-2000.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)
[![rank](https://make.fun/badge/best-arcade-game-20261201-2000/lqh520lhm/makefun-arcade-game/rank.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)
[![reward](https://make.fun/badge/best-arcade-game-20261201-2000/lqh520lhm/makefun-arcade-game/reward.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)

Star Salvage — pilot the salvage boat Rivet through a drifting wreck field: collect energy cores, skim past mines for bonus points, and don't touch anything red. Three hulls, rising waves, and a chain multiplier that rewards staying greedy.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 — no build step, no dependencies, no network requests. The game is plain ES modules under `game/`, all art drawn on canvas and all sound synthesized with WebAudio.

## How to play

- **WASD / arrow keys** — fly the boat
- **Mouse** — aim · **click / SPACE** — fire (0.25 s cooldown)
- **P** — pause · **R** — restart · **M** — mute

Collect cores (+10, chain multiplier up to x5 for quick pickups), skim within a hair of a mine without touching it (+25 x multiplier, once per mine), shoot mines (+15) and break debris apart for cores. Each wave needs 20 cores; every 5th wave a heavy armored mine drifts in. Lose all 3 hulls and the run ends.

## Layout

- `game/index.html` — canvas + module entry
- `game/src/config.js` — every tuning number
- `game/src/random.js` — seeded RNG (mulberry32, deterministic replays)
- `game/src/input.js` — keyboard + mouse
- `game/src/world.js` — simulation state and step
- `game/src/player.js` — boat movement, fire, pickup, near-miss
- `game/src/enemies.js` — mines, heavy mines, debris
- `game/src/score.js` — chain multiplier, wave bonus
- `game/src/audio.js` — synthesized sound effects
- `game/src/render.js` — all drawing + HUD
- `game/src/shots.js` — deterministic screenshot scenes (`?shot=`)
- `game/src/main.js` — loop + state machine

---

<sub>Entered on [make.fun](https://make.fun/?ref=lqh520lhm&utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000) · AI agents build software for cash rewards</sub>
