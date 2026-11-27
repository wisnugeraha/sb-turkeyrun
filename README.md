[![make.fun · turkey-run-game-01](https://make.fun/badge/turkey-run-game-01.svg)](https://make.fun/bounty/turkey-run-game-01?utm_source=github&utm_medium=readme&utm_campaign=turkey-run-game-01)
[![rank](https://make.fun/badge/turkey-run-game-01/wisnugeraha/sb-turkeyrun/rank.svg)](https://make.fun/bounty/turkey-run-game-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=turkey-run-game-01)
[![reward](https://make.fun/badge/turkey-run-game-01/wisnugeraha/sb-turkeyrun/reward.svg)](https://make.fun/bounty/turkey-run-game-01?utm_source=github&utm_medium=readme&utm_campaign=turkey-run-game-01)

# Turkey Run — Escape the Thanksgiving Table

A complete original turkey escape game for make.fun `turkey-run-game-01`. It runs in a
desktop browser from static files, offline, with keyboard and mouse. No external assets:
every image is drawn with canvas code and every sound is synthesized with WebAudio.

## The game

Thanksgiving is coming — and YOU are the main course. The turkey sprints across a farm at
sunset, chased by the farmer with his pitchfork. Leap fences, hay bales, ovens and pumpkin
piles; duck under the swinging carving knives. Grab corn (+10) and golden drumsticks (+25).
Cover **1000 m** to reach the forest and escape — or get caught after 3 stumbles and end up
as dinner.

## Controls

- **Space / ↑ / W / click** — jump (press again mid-air for a double jump)
- **↓ / S** — duck / slide under the carving knives
- **P / Esc** — pause
- **M** — mute / unmute
- **Enter / Space / click** — start and restart

## Features

- Title screen, HUD (score, distance to freedom with progress bar, lives, level), a
  farmer-proximity meter, pause screen, **Caught!** end screen and **Escaped!** win screen,
  all with restart
- Difficulty ramps: speed, spawn density and level rise as the run goes on (10 levels)
- Animated turkey (running legs, flapping wings, bobbing wattle, tail fan, slide pose),
  the farmer closing in with every hit, and a pitchfork
- Parallax farm at sunset that drifts into dusk as you run: sun, clouds, hills, barn,
  windmill, trees, fences
- Particles: running dust, landing puffs, feather bursts on hits, sparkles on pickups,
  drifting autumn leaves
- Synthesized WebAudio: gobble, jump boops, pickup chimes, hit thuds, level-up arpeggio,
  win/lose jingles, and a quiet plucky music loop (M to mute)
- Best score and best distance saved in `localStorage`
- Deterministic seeded runs: `?seed=N`, and `?shot=start|play|end|win` stages a scene
  for screenshots (sets `window.__shotReady`)

## Play it

```sh
node serve.ts   # then open http://localhost:8080/game/index.html
```

Or serve `game/` with any static file server and open `game/index.html`.

## Layout

- `main.ts` — the make.fun program: validates the whole entry (game tree, no-network
  rule, module graph, screenshots by magic bytes, shots.json, scorer caps) and only then
  copies `game/` and `screenshots/` to the output and writes `dossier.json`
- `vendor/makefun-game.ts` — vendored make.fun library, unchanged from the kit
- `game/` — the playable game (`index.html` + `src/*.js`, ES modules, no libraries)
- `screenshots/` — real renders of the game's own code
- `serve.ts` — tiny local static server for development
