# Cricket 2027 realism review

See the [M11–M15 playtest and performance report](qa/realism-m11-m15.md) for the changes since this review, the latest download and rendering measurements, and the checks that still need hardware.

## Creative direction

Aim for a broadcast you can play. A batter should be able to pick up the release, judge the bounce and steal a single. A bowler should be able to set a trap over several deliveries. The camera should stay with that contest until the ball is dead. A viewer should recognise the venue from the view behind the bowler, even with the scoreboard hidden.

## Batting feedback and running playtest

In Cricket 2027, read the feedback from left to right. The shot comes first, followed by input timing, bat contact and the umpire’s decision or runs. An on-time swing can catch the edge or miss the middle. A four or six describes a boundary. Completed runs and byes have their own labels.

Try the chase of eight from six. Play **Push** with a tap or **Shift + Enter** on the default keyboard layout. While standing, the risk indicator estimates the run you could start now. During a crossing, **Next** includes the time both batters need to finish, turn and make another run. The estimate changes as the fielders move.

- **Next run** or **↑** queues another crossing. Look for **Next run called**.
- **Stop at crease** or **Shift + ↓** cancels the extra run and finishes the current one.
- **Turn back** or **↓** sends both batters back to their starting ends.

Run `npm run capture -- --scenario 2027-shot-verdict --scenario 2027-push-call-and-stop --scenario 2027-push-keyboard` to replay the on-time helicopter six and the chase. Check that the single changes strike, the verdict leaves the next-ball control clear and the warning is readable before you decide.

## What to play locally

Open **Set up match → Fixture**. These are editable match-ups with fictional squads and the game's Twenty20 rules. The historical links explain the pairings. Overs, player mode, toss, conditions and results belong to this game. The presets do not reproduce tournament scorecards or provide a live schedule.

| Fixture | Starting conditions | What to watch |
| --- | --- | --- |
| [India v New Zealand](https://www.icc-cricket.com/tournaments/cricketworldcup/news/kohli-and-shami-star-as-india-beat-new-zealand-to-maintain-perfect-start) | Dharamshala, green, day | The [open stands and mountain setting](https://images.icc-cricket.com/image/upload/prd/qfn6kyzv3pjksghxxvx4.pdf#page=40), stepped red roofs, hills and houses. Check the white ball against the ridge. |
| [India v Australia](https://www.icc-cricket.com/tournaments/cricketworldcup/news/awesome-australia-beat-india-to-win-the-icc-mens-cricket-world-cup) | Ahmedabad, dry, night | The [two-tier bowl](https://populous.com/showcases/narendra-modi-stadium), orange and blue seating, continuous lighting, city blocks and road beyond the stands. Check the high ball against the lights. |
| [India v Pakistan](https://www.icc-cricket.com/news/the-king-lives-kohli-masterclass-helps-india-beat-pakistan-in-mcg-thriller) | Melbourne, hard, night | Play the chase. Check which supporters react and which team gets the cutaway after the change of innings. |
| [England v New Zealand](https://www.icc-cricket.com/tournaments/cricketworldcup/news/england-win-maiden-mens-world-cup-title-at-lords) | Lord’s, green, dusk | Compare the view from both ends, especially the movement from the bowler’s hand against the pavilion. |

The eight ground interpretations also include Wankhede, Eden Gardens and both Nagpur VCA grounds. Three fictional stadiums and the practice oval remain available. All use the same 65 m scoring circle. The two new exteriors are low-detail scenery visible from the ground. They lack surveyed dimensions, street-level geometry and walkable concourses.

Each team gets a three-person cheer squad in team colours. A four or six goes to the batting side and a confirmed wicket to the fielding side. A cut can occupy the first 1.15 seconds of the automatic walk back, with no extra time between balls. It waits for the decision and yields to replays and live play. Innings endings, lessons, the practice oval, manual next ball and reduced motion bypass the shot. Switch it off under **Settings → Cheerleader camera · Cricket 2027**, or use the start or pause menu. Both save the same preference in this browser.

## Gameplay evidence

Run `npm run sim -- --matches 200 --rules 2027-t20 --pitch hard --seed 0` to repeat the Pro v Pro sample. These are headless AI matches. The browser's incoming delivery selection and human decisions differ.

| Sample | Observed |
| --- | --- |
| First innings | Median 167, 10th–90th percentile 135–205 |
| Scoring and wickets | 8.41 runs per over, 5.1 wickets per innings |
| Dots, singles, twos and threes | 39.8%, 29.5%, 9.0%, 0.0% of balls |
| Fours and sixes | 13.7% and 5.0% of balls, 63.0% of runs combined |
| Chase | 59% won, no ties |

These totals sit within the [project’s balance ranges](BALANCE.md). The mix still leans towards dots and twos compared with the project's singles reference. The sample cannot tell us whether the cause is placement, field coverage, running decisions or a combination. Record the nearest fielder's time to intercept, both runners’ times and the projected return before changing any speed or timing windows.

The review also found a rules error. The live batting guard and the headless guard face opposite sides in world coordinates. LBW now uses the same off and leg convention as wides for both pitching and pad impact. Mirrored delivery tests cover both hands. The review capture checks a delivery pitching outside off, hitting the pad in line and going on to hit the stumps, with the decision overturned.

## Playtest priorities after batting feedback

1. Review player movement at quarter speed, especially neck and collar movement on head turns, planted feet, glove contact and the keeper’s gather.
2. Compare fielders’ first steps, pickups and throw choices against the two batters’ actual times to the crease. Replay a close second and a turn-back from both ends.
3. Review a full over with sound. Check commentary against the latest game state and keep the ball and the next run decision visible through camera cuts.
4. Test venue changes one at a time with matched deliveries, including a roof rebound and a rolling ball near the rope.
5. Measure phone response throughout and repeat on physical hardware over a sustained match before release.

## Related work by area

These are the original planning proposals. The [milestone report](qa/realism-m11-m15.md) lists the parts implemented and tested. Further work such as commissioning new motion takes or surveying grounds needs separate issues.

### 1. Make a single worth playing for

- Compare [seeded match deliveries](../src/game/match-feed.ts) against the [practice feeds](../src/game/practice-feed.ts) used for drills. Watch how the line, length and field respond to recent shots, the batter’s hand and the required rate.
- Extend the repeatable chase to include a late dab, a hard drive to a sweeper and a risky second. Compare where the ball went and why the runner committed. Keep all scoring, throws and run-outs in the sim.
- Compare the same 200 seeds on hard, dry and green pitches. Look for more singles and fewer dots and easy twos while keeping results inside the existing score, wicket and chase ranges. Split by powerplay, middle and death overs. Have players try the chase on touch and keyboard before accepting the change.

### 2. Give each venue a cricketing identity

- The [standard surface fallback](../src/game/pace-practice.ts) currently selects hard for pace and dry for spin. Resolve one surface at match creation, save it and use it across bowlers, ends, innings and reloads. Preserve explicit choices. Next, test wear, outfield speed and dew separately before combining them.
- Author a rope shape per layout using verified measurements when available. Record the pitch's offset and both sight lines. Feed one boundary representation to crossing tests, field placement, predicted catches, ball tracking, minimap, replay and the mesh builder. Test a rolling four, a six, a saved four and a catch at each short and long side. Keep the shared circle for old saves.
- Start with one end at Dharamshala and one at Ahmedabad. Compare reference photos from both ends at matching camera heights. Refine roof spacing, sight screens, stairs, shade, railings, entry tunnels and the skyline. Give open tiers visible trees, hillside roads and varied houses. Give urban bowls a continuous concourse, exit ramps, lighting falloff and distance haze. Stream exterior detail after the first ball. Check venue recognition with names and scores hidden before applying the process to the other six grounds.
- Add a fixture pack only after each ground passes the camera and ball tests. Record venue, teams, format, local start time, conditions, source and date separately. Keep custom games editable and historical scenarios clearly labelled. Defer additional grounds until a player can tell the current ones apart from the crease.

### 3. Fix the moments players watch in slow motion

- The shared rigs, equipment sockets and distance levels are useful. The [current clip mapping](../src/render/first-ball-assets.ts) shares hook with pull, flick with glance and lofted drive with straight drive. Commission separate original takes for these strokes, then for a yorker dig, hurried pull, keeper standing up, dive recovery and throw on the turn. Use authored motion with event markers, blending and IK.
- Inspect both batting hands, both bowling arms and body fits at quarter speed, from front and square. Enforce the [contact targets](PLAN.md) of under 2 cm planted-foot drift, 3 cm hand-to-ball distance at release and 5 cm bat sweet-spot error on clean contact. Include the non-striker backing up, bat grounding and keeper gathers. Compare rendered contact time, audio and sim events frame by frame.
- For close-ups prioritise glove grip, eyes following the ball, helmet shadows, facial variation and fabric folds. Keep original identities. Test the same player through a live delivery, a reaction and a replay for changes of body shape, kit or equipment.

### 4. Direct the broadcast around the next decision

- Keep release through contact continuous. After contact, choose a view that shows the ball, nearest fielder and relevant crease together. Hold the keeper's end for a close run-out. Test high catches under lights, edges past the keeper and deflections at short leg. Require the ball and active controls to stay clear of overlays in portrait and landscape.
- Keep the current opt-out and motion override. Add a repeat limit on consecutive boundaries and a short list of alternate shots of the partner, dugout and supporters. Record distinct team routines with an authored starting pose and recovery. The current squads reuse a player celebration with staggered timing. Review an entire over with the camera on and off, then interrupt a cut with replay. The next delivery, score and duration must agree.
- The [stadium crowd](../src/editions/2027/stadium-crowd.ts) uses an efficient instanced atlas with two looks and two frames per reaction state. Repetition is still visible close to the rope. Keep cards for the upper tier, add varied seated silhouettes and flags in the middle, then test a small pool of rigged front-row supporters only in close views. Trade off-screen draws for the extra detail.
- Layer original local ambience, brief calls, applause and venue-specific reflections. Let crowd intensity follow pressure, home support, anticipation and the confirmed outcome. Leave room for bat, pad, glove and stump sounds. Listen through a quiet over and a last-ball chase on headphones and a phone speaker. Check for repeated phrases, doubled impacts, abrupt loop seams and calls that reveal a decision early.

### 5. Measure response and sustained cost throughout

- The [keyboard adapter](../src/platform/batting-input.ts) can wait 34 ms to merge arrows. Start the response clock on the initial keydown or pointerdown. Highlight the input immediately while resolving the final direction. Measure first visible feedback against the 50 ms target and check diagonal combinations, remapped keys and touch cancellation.
- Test a full two-innings game on a mid-range Android phone, an iPhone and integrated desktop graphics. Log frame time percentiles, GPU memory behaviour, asset stalls and heat after ten minutes. Include the first cheer shot when the rigs are instantiated. The floor is 30 fps on phones, with 60 targeted, and 60 fps at 1080p on desktop.
- Keep simulation changes deterministic across Node, Chromium, Firefox and WebKit. Keep original asset sources and CC0 or CC BY 4.0 credits in [ASSETS.md](../ASSETS.md). Use local captures, a short clip and actual play feedback for each change to motion, timing or camera behaviour.

## Initial venue review measurements

Removing the renderer namespace that the benchmark passed into its character builder let the production bundler drop unused exports from the shared download. Against `a82ce7b`, the 2027 edition fell from 349,580 to 311,598 bytes of gzipped JavaScript. The largest first-ball setup fell from 7,957,373 to 7,943,940 bytes including the new hand prop. That leaves 56,060 bytes before the 8 MB ceiling. Keep future high-detail assets out of the opening download.

The two new ground models batch static paint into vertex colours. Neighbouring mowing strips now share their edges. Camera depth precision and a small turf depth bias keep grass from breaking through the pitch. Inspection covered a landscape phone view at both ends of the two new grounds, a portrait wicket, the disabled camera and the return from replay.

| Scene | Draw calls | Triangles | Measurement |
| --- | ---: | ---: | --- |
| Dharamshala day / night | 93 / 105 | 156,123 / 172,531 | Live shot at the two ends, phone tier |
| Ahmedabad night | 115 / 105 | 213,371 / 190,943 | Live shot at the two ends, phone tier |
| Boundary cut / wicket cut | 86 / 105 | 150,501 / 203,699 | Peak per sequence, landscape / portrait |
| Night benchmark, phone | 119 | 223,605 | Peak at 844 × 390, limits 120 and 250,000 |
| Night benchmark, desktop | 143 | 309,614 | Peak at 960 × 540, limits 300 and 1,000,000 |

The night benchmark leaves just one phone draw call. The visual checks ran in software-rendered Chromium. The character benchmark exercised WebGL2 and the WebGPU renderer's WebGL2 fallback. No native WebGPU adapter was available. These results do not establish physical phone performance, input latency, subjective feel or accuracy to surveyed venues.

The production browser check selected all four presets, edited a choice, played through the toss and checked the saved camera preference and reduced motion. The cutaway captures deliberately standardise the opening delivery after checking fixture selection. The boundary and disabled clips therefore show the same India v Australia delivery in Dharamshala. The keyboard path and menu accessibility scan ran in `2027-accessible-match`. Both editions started a delivery after going offline.

Run the following locally to repeat the main checks. For the offline check, run `npm run preview` separately and use the printed address if it differs. Inspect each generated `sheet.png` and `clip.webm` under `captures/`.

```sh
npm run check
npm run determinism
npm run offline:check -- http://127.0.0.1:4173/
npm run capture -- --scenario 2027-dharamshala-batting-end-1 --scenario 2027-dharamshala-batting-end-2 --scenario 2027-ahmedabad-batting-end-1 --scenario 2027-ahmedabad-batting-end-2
npm run capture -- --scenario 2027-cheer-boundary --scenario 2027-cheer-wicket --scenario 2027-cheer-off
npm run capture -- --scenario 2027-accessible-match --scenario 2027-lbw-review --scenario 2027-between-balls --scenario 2027-reset-replay
npm run capture -- --scenario 2027-light-night-phone --scenario 2027-light-night-desktop
```
