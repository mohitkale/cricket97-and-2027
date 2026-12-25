# Cricket 2027 realism playtest and performance

## What to try

Start with the [Mitti Cup](https://mohitkale.github.io/cricket97-and-2027/?fixture=mitti#match-setup). Check Team NGP against Team Champaneer at Lagaan Ground. Change the opponent to India to try Sadar, then choose a ground manually. In a chase, play a push, call a second run and stop at the crease. Watch the throw and the verdict together.

| Work | What to watch |
| --- | --- |
| [Batting feedback](https://github.com/mohitkale/cricket97-and-2027/pull/138) | The verdict separates timing, contact and outcome. The risk estimate changes as the field closes in. |
| [M11 • Player movement](https://github.com/mohitkale/cricket97-and-2027/pull/140) | Compare hook, flick and loft with both batting hands. Watch the grip, supporting foot and gaze through contact. The variants blend existing licensed clips. |
| [M12 • Fielding](https://github.com/mohitkale/cricket97-and-2027/pull/142) | Watch the chaser accelerate, the choice of wicket on a second run and a safe direct hit that stays live. Test a manual override. |
| [M13 • Broadcast](https://github.com/mohitkale/cricket97-and-2027/pull/144) | Replay a close return. Check the receiving crease, the chase equation in captions, crowd response and cutaway opt-out. Audio checks covered decoded levels, mute and spacing of musical stings. |
| [M14 • Venues](https://github.com/mohitkale/cricket97-and-2027/pull/146) | Compare a square and straight shot at different grounds. Check the visible rope, replay, score and wagon wheel. The 17 tested models use dimensions fitted to the art. See [balance results](../BALANCE.md). |
| [M15 • Input and loading](https://github.com/mohitkale/cricket97-and-2027/issues/147) | Hold a shot button, cancel and try again. Press two arrows within 34 ms. The first key gives feedback immediately and sets the timing for the combined stroke. |

## Local production and simulation checks

The largest first-ball setup fell from 7,989,984 to **7,522,851 bytes** against the 8 MB limit. The build measured 328,805 bytes of gzipped 2027 JavaScript. Live play now loads the idle and throw clips individually. Source and compressed clip tests compare every key time, value, interpolation and track with the candidate files.

| Night capture in software Chromium | Peak draws | Peak triangles | Median frame work | 95th percentile |
| --- | ---: | ---: | ---: | ---: |
| Phone tier, 844 × 390 | 116 | 223,604 | 4.6 ms | 7.8 ms |
| Desktop tier, 960 × 540 | 140 | 309,614 | 5.1 ms | 8.4 ms |

- Each night run measured 58 frames including WebGL completion. Both fit the [geometry budgets](../PLAN.md#5-budgets). The phone scene has four draw calls to spare.
- Chromium updated the feedback state within 0.6 ms of each of eight synthetic arrow presses and eight button clicks. The next native animation callback arrived within 17.2 ms. In a separate emulated touch test, the drive outline was present at the first callback 8.2 and 10.3 ms after pointer-down. The first press was cancelled and left no shot queued. The second queued a shot on release. The game clock was controlled separately from the browser clock. These measurements exclude device input and display latency.
- For a local delivery benchmark, repeat 24 casual deliveries with six rotating strokes after 36 warmups. Across 240 timed calls to `practiceDelivery`, median simulation cost fell from 1.46 to 1.26 ms while the 95th percentile rose from 2.34 to 2.68 ms. This small sample shows a mixed timing result. All 24 replay hashes matched the previous build.
- A repeat of the 200-match hard-pitch run reproduced every reported M12 score, dismissal and chase statistic. Node, Chromium, Firefox and WebKit returned identical simulation fingerprints. The 2027 and legacy editions both started a delivery after going offline.

## Repeat the checks

```sh
npm run check
npm run determinism
npm run sim -- --matches 200 --rules 2027-t20 --pitch hard --seed 0
npm run capture -- --scenario 2027-touch-input --scenario 2027-shot-input --scenario 2027-light-night-phone --scenario 2027-light-night-desktop
```

Run `npm run preview` and use `npm run offline:check -- http://127.0.0.1:4173/` in a second terminal, adjusting the address to match the server. Inspect the sheets and video in `captures/`. On the published site, repeat the Mitti Cup check above with the browser cache disabled.

## Still needs hardware

Play both innings on Android, iPhone and integrated desktop graphics. Measure sustained frame rate, heat, memory, input-to-display time and the first celebration cut. Listen through headphones and a phone speaker during a quiet over and a close chase. Software rendering and digital signal levels cannot establish these results.
