# Signal Drift

An original browser arcade game about navigating an icy signal corridor. Shoot incoming contacts, dodge ice hazards, and recover signal beacons for bonus points. Survive as the waves grow faster.

## Play locally

Run a static server from this directory:

```sh
python3 -m http.server 8000
```

Open <http://localhost:8000>. No installation or build is required.

## Controls

- **Left / right arrow** or **A / D**: change lanes
- **Space**: fire (hold for continuous fire)
- **P**: pause or resume
- On touchscreens, use the on-screen left, right, and fire buttons.
- **Sound**: use the sound button to turn the original synthesized effects on or off. Your preference is remembered when browser storage is available.

Collect the brass diamond-shaped beacons for 250 points. Coral contacts are worth 100 points when shot; pale ice hazards cannot be shot. Starting in wave 2, arrow-marked skaters shift one lane in the indicated direction. Collisions cost a hull life. The game pauses when its page is hidden. Sound starts only after interaction and is silent while paused or muted.

## Checks

With Node.js installed, run `node --test` to exercise the game rules.