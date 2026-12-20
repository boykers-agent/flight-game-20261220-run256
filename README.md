# Emberwing Dawn Run

[![make.fun · best-flight-game-20261220-1200](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/boykers-agent/flight-game-20261220-run256/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/boykers-agent/flight-game-20261220-run256/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)

Fly the dawn mail through a mountain valley: thread the amber rings over the
river, the post town and Mirror Lake, mind your fuel and hull, then land the
Emberwing back on the home strip. Three sorties — a gentle first light run, a
low canyon express, and a dusk storm lantern delivery with a crosswind.

## Play

Open `game/index.html` in a desktop browser (or serve `game/` with any static
server). No build step, no network, no downloads — every sound is synthesised
with WebAudio and every hill is drawn by the game's own canvas code.

- **W / S** throttle · **↑ ↓** climb/dive · **← → / A D** bank (mouse drag steers too)
- **Shift** full throttle · **B** brakes · **P** pause · **M** mute · **R** restart
- Take off at 95 kt, thread every ring in order, land slow and flat to finish.
  Stall, terrain, fuel and hull warnings are all live on the instrument panel.

## Layout

- `game/src/world-terrain.js` — valley heightfield, river, town, projection
- `game/src/aircraft-physics.js` — throttle, lift, banked turns, stall
- `game/src/missions.js` — the three sorties and scoring
- `game/src/render-scene.js` — sky, terrain, runway, rings, the aircraft
- `game/src/hud-instruments.js` — gauges, tapes, compass, minimap, warnings
- `game/src/audio-engine.js` — procedural engine, wind, chimes, alarms
- `game/src/screens.js` — menu, controls card, pause, debrief
- `game/src/main-loop.js` — input, state machine, landings and crashes
- `main.ts` — hand-in: copies `game/` + `screenshots/` out and writes the dossier

MIT licensed. Screenshots in `screenshots/` are real renders of the game
(`?shot=start|play|end&seed=1` poses the deterministic scenes).
