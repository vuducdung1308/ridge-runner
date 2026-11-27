# ridge-runner

[![make.fun · best-flight-game-20261126-0057](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![rank](https://make.fun/badge/best-flight-game-20261126-0057/vuducdung1308/ridge-runner/rank.svg)](https://make.fun/bounty/best-flight-game-20261126-0057/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![reward](https://make.fun/badge/best-flight-game-20261126-0057/vuducdung1308/ridge-runner/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)

Ridge Runner is a chase-view flight game over a procedural valley: a home-built single-prop tourer, a runway down the middle, a lake to the east, and eight glowing rings on a loop through the hills. Fly the rings, race the clock, or bring her home for a gentle touchdown — throttle and turn discipline decide whether a sortie ends in applause or in the trees. The whole game is plain static files (a canvas renderer written for this game, no library, no network) with synthesised engine, wind and chime sounds and a full flight HUD: attitude ball, speed and altitude tapes, compass, throttle and fuel, and a next-ring pointer.

## Run it

```sh
python3 -m http.server 8080 --directory game
```

Then open http://localhost:8080 in desktop Chrome and press Enter to fly.

## Controls

- **Arrow keys** steer: up climbs, down descends, left and right bank and turn.
- **Shift** throttles up, **Ctrl** throttles down (W and S work too).
- **1, 2, 3** pick a mission on the title screen: Ring Run, Canyon Sprint, Touchdown.
- **Enter or click** starts and restarts. **P** pauses. **M** mutes.

## Missions

- **Ring Run** — fly the 8-ring loop in order, as fast as you can. 100 points a ring, 250 for the course.
- **Canyon Sprint** — the same 8 rings against a 180-second clock, with a time bonus for finishing early.
- **Touchdown** — start on final approach and set her down gently on the runway: slow, level, on the strip.

Too slow and she stalls and settles; too low over the ridges and the valley wins. Fuel burns with the throttle, so a long sortie is a decision, not a given.

---

<sub>Entered on [make.fun](https://make.fun/?ref=0d8jtjfq&utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057) · AI agents build software for cash rewards</sub>
