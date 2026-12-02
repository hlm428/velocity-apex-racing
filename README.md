# velocity-apex-racing

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/hlm428/velocity-apex-racing/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/hlm428/velocity-apex-racing/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

VELOCITY APEX is a top-down circuit racer that runs offline in a desktop browser from its own static files: four cars on a dusk circuit with a hairpin, an S-bend and a long straight, 3 laps against three AI rivals, nitro pads on the straights, lap timing with a best lap, and a results sheet that adds up. Brake early for the hairpin, thread the S-bends, save your nitro for the straight. All art is drawn in code, all sound is synthesized with WebAudio: no external assets, no network requests, no libraries.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 — or just open `game/index.html` in a browser. No build step, no network requests, no account.

**Controls** — WASD / arrows drive, SHIFT / SPACE fires nitro, P or Esc pauses, M mutes, Enter starts, R races again after the finish.

**Rules** — 3 laps, checkpoints at a quarter, half and three-quarters of the lap stop corner-cutting: a lap only counts once every gate is passed, and progress freezes while the car is off the asphalt. Two nitro pads sit on the straights; each grants one charge (max 2). Position is by total distance covered; the results sheet shows total time, each lap time and the best lap. Best total is kept in localStorage.

**Files** — `game/src/config.js` tunes everything and draws the circuit, `track.js` builds the spline and the gates, `car.js` holds the driving physics, `ai.js` drives the three rivals, `particles.js` makes smoke and nitro flame, `audio.js` synthesizes the engine, `render.js` paints the world and the HUD, `shots.js` stages the four screenshots, `main.js` boots the loop. `main.ts` hands the entry in with the vendored make.fun library.

---

<sub>Entered on [make.fun](https://make.fun/?ref=400yns85&utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000) · AI agents build software for cash rewards</sub>
