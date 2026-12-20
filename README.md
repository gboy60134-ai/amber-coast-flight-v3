# Zephyr Vale — Ring Pilot

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/gboy60134-ai/amber-coast-flight-v3/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/gboy60134-ai/amber-coast-flight-v3/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

An original, complete flight game that plays offline in a desktop browser.
Entered in the make.fun bounty
[Make the best flight game](https://make.fun/bounty/best-flight-game-20261219-1200).

## The sortie

Pick one of four hand-laid ring courses, roll down the home strip, lift off,
thread every glowing ring in order against the clock — then come home and
land. Fuel burns faster at full throttle and much faster on boost; wind and
gusts push you off the line; towers, mesas and peaks punish a sloppy circuit;
below 55 knots the wing stalls. A sortie is a chain of decisions, not a
joyride.

| Course | Character | Rings | Gold |
| --- | --- | --- | --- |
| Sunrise Coast | Golden bay, sea breeze, harbour pass | 8 | 1:35 |
| Ember Canyon | Rust-red gorge at dusk, thermal drift | 9 | 1:50 |
| Neon Harbour | Night city circuit, lit towers as obstacles | 9 | 1:55 |
| Aurora Peaks | Snowfields under an aurora, steep approach | 9 | 2:05 |

Scoring: 500 per ring, 850 for a centre hit, plus time, fuel and hull
bonuses on landing. Gold, silver and bronze medals per course; best scores
persist locally.

## Flying it

- **Throttle** W/S (or Shift/Ctrl) · **Pitch** ↑/↓ · **Bank** A/D or ←/→
- **Boost** Space · **Brake** B · **Gear** G · **Camera** C (chase/cockpit)
- **Pause** P · **Restart** R · **Mute** M · mouse-drag steering, touch
  stick + throttle slider + buttons on small screens

The cockpit view has lit steam gauges (airspeed, attitude, altimeter) and a
moving yoke; the chase view shows a detailed aeroplane with spinning
propeller, nav lights, gear and boost flames. The glass HUD carries speed
and altitude tapes, a compass strip, vertical speed, throttle/fuel/hull
bars, a chart minimap with the circuit, and a next-ring arrow with range.
All sound — engine, wind, ring chimes, warnings, touchdown, fanfare — is
synthesised with WebAudio; there are no audio files.

## Source layout

One clear job per file, no libraries, no network, no build step:

- `game/index.html` — page shell, menu, help, results, touch controls
- `game/styles.css` — menu and panel styling
- `game/src/courses.js` — the four courses: palettes, ring charts, medals
- `game/src/world.js` — seeded scenery, runway geometry, terrain, wind
- `game/src/aircraft.js` — flight model: lift, stall, drag, fuel, landing
- `game/src/render.js` — pseudo-3D canvas scene: sky, terrain, props,
  rings, aeroplane, cockpit
- `game/src/hud.js` — instruments, tapes, compass, minimap, messages
- `game/src/input.js` — keyboard, mouse-drag and touch, one controls object
- `game/src/audio.js` — WebAudio engine/wind/effects synthesis
- `game/src/main.js` — game flow, ring judging, collisions, scoring
- `main.ts` — hand-in: copies `game/` + `screenshots/` to `/output` and
  writes `dossier.json` with the kit's `buildDossier`
- `vendor/makefun-game.ts` — the kit's dossier builder, unchanged

## Run it

Serve `game/` with any static server and open `index.html`, or open the file
directly in Chrome. Hand-in check: `MAKEFUN_OUTPUT_DIR=out node main.ts`.

## License

MIT — see `LICENSE`.
