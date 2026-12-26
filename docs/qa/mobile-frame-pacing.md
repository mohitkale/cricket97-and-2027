# Cricket 2027 mobile frame pacing

## Reproduce the two-over comparison

Build each revision with Node 24 and `npm ci && npm run check`. Serve one build at a time with `npm run preview`. From the checkout containing this test, run the following against each production build with other browser tests stopped.

```sh
npx playwright-core install webkit
node tools/capture/mobile-match.ts http://127.0.0.1:4173/ webkit
```

The probe uses desktop Playwright WebKit 27.2 with the iPhone 13 landscape profile, 844 × 390 at DPR 3, the regular phone tier and service workers blocked. It queues a directed loft, leaves the remaining deliveries on Auto and stops at 12 legal balls. The timer starts after the touch inputs, so it excludes startup and part of the first approach. Both runs took 13 attempts. The baseline selected phone automatically. The probe now pins that same tier so other machines can reproduce the setup.

Each callback counts at most one new rendered frame. Elapsed gaps stay in the sample even if the frame counter skips. Percentiles use nearest rank. Active play includes approach, flight, follow and return. The overall row includes resets and static presentation holds, some over three seconds. This measures browser render intervals, without measuring hardware presentation or finger-to-display latency.

| Localhost, one run per build | main `97b988b` | initial #159 `3eb0e67` |
| --- | ---: | ---: |
| All intervals / FPS | 5,842 / 52.65 | 5,894 / 53.23 |
| Active intervals / FPS | 4,482 / 58.79 | 4,534 / 59.52 |
| Active p50 / p95 / p99, ms | 17 / 19 / 30 | 17 / 18 / 20 |
| Active gaps above 50 ms | 12 | 5 |
| Longest approach / flight, ms | 231 / 118 | 93 / 58 |
| Longest follow / return, ms | 41 / 52 | 51 / 26 |
| Longest reset, ms | 259 | 180 |
| Peak calls / triangles | 98 / 136,943 | 98 / 136,943 |
| Minimum resolution scale | 1.00 | 1.00 |
| First ball with detailed heads and motion | 2 | 2 |
| Gzipped 2027 JS / first-ball peak, bytes | 345,984 / 7,943,732 | 346,538 / 7,944,291 |

A separate WebGL trace placed shader linking and a 3072 × 1536 upload at the second run-up on main. The candidate issued these on separate frames during reset. One uncompressed RGBA8 atlas plus mipmaps costs about 24 MiB. Only the bowler's atlas is warmed explicitly. Total graphics memory and GPU execution time need device profiling. We kept the existing stand culling, instancing, resolution policy and models because the spikes clustered around preparation and camera changes. No simulation or playback rates changed.

The second reset still had four gaps above 100 ms. The maximum follow gap also increased. One pair of runs cannot establish sustained 60 FPS or isolate each change. The preserved legacy bundle remains over its deferred 350,000-byte JS target at 1,918,756 bytes. [Release architecture](../ARCHITECTURE.md) describes the separate ’97 runtime.

## Follow-up after the lobby release

Profiler samples over the Mac's LAN address showed up to 144 ms for one face fit and 237 ms constructing one celebration squad. Optional fits now check the elapsed work every 256 vertices and yield between chunks. The 7 ms threshold is a scheduling target. A separate trace on the LAN address measured up to 183 ms computing normals for one head. Deferred fits now also yield after batches of triangles and while normalising vertices. Decoding and graphics driver work can still run longer. The original heads stay visible until the next delivery after all fits finish.

With automatic celebrations enabled, the first loading screen now includes dressing and drawing the two squads once to initialise their expression textures. This trades extra startup work and earlier allocation for fewer first-use costs after boundaries and wickets. Phones also skip hidden rig transforms and cull out-of-view fielders using a five-metre margin. The touch probe follows the ring when the landscape layout changes. See the [draft results](https://github.com/mohitkale/cricket97-and-2027/pull/162) for measurements on the new build.

### Second follow-up

The first-ball loader now requests gear and distant player cards alongside the stadium and shares one locomotion load with fielders. Batting uses the authored contact and leave cues without running gait analysis on each stroke. The asset build stores lossless, horizon-adjusted RGBA16F skies. The regular loader inflates one sky natively. The original HDR remains the browser fallback and the larger budget entry. Regenerate the packed copies with `npm run assets -- skies`. Tests compare both display and reflection pixels against the original decode.

The phone can defer a distant fielder’s pose until the camera selects a rig. Players making contact, tracking the ball at close range or keeping wicket still sample immediately. Bounds, boot instances and contact shadows use the rendered skeleton matrices. Face fits accumulate indexed normals directly into the output buffer.

Previously, a static change-of-over or batter notice could hold one frame for three seconds, followed by a separate 1.92-second walk. These notices now share time with the existing walk. Filmed introductions, reduced motion, manual advance and the speed of live play stay separate. The replay capture checks that frames advance behind the new-batter card and that the incoming batter returns after replay.

The last live frame used to render the reset immediately after drawing the ball. Queued shots also drew twice in one callback. The scheduled frames now handle both changes, while direct input still draws immediately. The `2027-touch-ring-right` and `2027-between-balls` captures check the render counter at those transitions. A three-ball WebKit trace showed four duplicate draws before the change and zero after it. A later approach still took 232 ms in that trace. Measure the gap before and after the handover as well as the handover itself.

### Fifth delivery and change of ends

Read `deliveries[4]` and `deliveries[6]` in the probe output. These are **attempts**, so check wides before comparing the same point in an over. Each row separates the preceding walk from live play. When a score card covers the walk, those frames count under `phases.presentation`. A null walk is not a zero-duration walk. Inspect `longest` and `portraitsBall` as well. A slow transfer can move the first detailed head to a later delivery.

The small production client starts four required animation files ahead of the play bundle. The loader consumes these bytes once and coalesces concurrent clip parses. In a cold, scoped HTTP test with 25 ms added per request, WebKit started fetching the first model at 100 ms instead of 296 ms. The Start batting button appeared at 2,018 ms instead of 2,397 ms. Both runs requested 44 GLBs. These single phone-low trials isolate request ordering on a development machine.

In a separate instrumented WebKit match, packing each new detailed head took 108–130 ms. Two heads first appeared together at the change of ends. Staging shared expression layers during resets brought that work to 5–7 ms per head in a follow-up trace. Individual eye aim, shader compilation and texture transfer still have a cost. Eight shared position and normal layers use about 1.19 MiB of CPU memory per loaded head template. A mixed lineup can upload the second 24 MiB mipmapped atlas earlier. Check memory pressure and watch the walk for upload stalls on a real device.

Three r187 exposes no hook for this packing loop. The Vite adapter in `tools/morph-layer.ts` only applies to the pinned module and a recognised loop. It preserves the native path for other data layouts. On a Three upgrade, review that loop against `tools/morph-layer.test.ts` and recheck development and production renders. The fielding test compares the reduced ankle-chain sampler with the full clips. Wickets during portrait preparation trigger a sliced fit for the incoming player.

### First celebration and second over

The probe reports `firstCelebration` from the cut into the first squad shot through the cut back to play. A missing cutaway is reported as null. Each entry in `overs` separates live approach, flight, follow and return from all intervals, including announcements. The sixth legal ball starts the handover into the second over. Wides still count as attempts. Check `longest` for stalls on either side of a cut and compare over-two p95 and long frames as well as mean FPS.

In a WebKit isolation run, loading both packs yielded 37 visible celebration frames. With the same animation pack and no detailed portraits, the browser showed 65. With portraits alone it showed 37, including three consecutive 124–135 ms gaps. Decoding the same two full-size embedded WebPs in isolation produced 225–244 ms gaps with `createImageBitmap` and 17–18 ms with asynchronous image decoding. These desktop browser samples describe where to investigate. They do not predict the frame rate of an iPhone.

Only the optional pack loader requests asynchronous image decoding, retaining Three’s normal loader on browsers without that API. The portrait file also has 108 compressed geometry buffers. Without workers, the decoder can process all of them before the browser paints again. The loader schedules at most eight of those buffers or six animations per free frame. A replay or a manual Next suspends new batches.

The pitch takes its first grounded walk pose under the cutaway and samples the current walk time on return. Phone rigs skip hidden mesh transforms. The batting guard updates the two wrist chains and the arm solver refreshes attached equipment once after the elbow settles.

Between deliveries the striker rig can retain one replacement head per detail level for its next batter. A new candidate or a change of head template cancels an obsolete fit. The visible player and the replay stay on their assigned meshes. Check the replacement and the end switch even if the first celebration is smooth. Image upload, first exposure of a different shader and driver stalls are separate from decoding.

## Score announcements and live frames

Read `deliveries[3].announcement` for the fourth attempt and `phases.presentation` for all cards. Both transitions count, including a cut to players behind a card. Compare `reset` and `active` on adjacent attempts as well. A pause can move when the optional packs arrive at a different time.

In a fresh two-over WebKit run of `67c9c09`, the fourth card had gaps of 189 and 185 ms. In a separate traced run the score update took under 2 ms. Two 3072 × 1536 portrait uploads inside WebGL took 127 and 101 ms. With the same images staged as straight RGBA during free frames the uploads took 13 and 14 ms. These are individual calls, not total frame times.

The next callback still arrived 104 ms late on the fourth card in two full runs. Separately, forcing a GPU read after a full upload without mipmaps still waited 77–78 ms. Precomputing mipmaps did not help. Reserve the shared texture storage first, send 192 rows per available frame and refresh the mip chain on the last copy. The cast stays on its old faces during transfers. A separate WebKit and Chromium check read back both completed textures and compared them with a single upload of the same bytes. The results matched exactly. Compare full runs as well as isolated upload times.

Check the alpha mask and opaque colours after browser decoding. Read one 128-row strip per available frame and retain the 18 MiB pixel buffer per atlas for context restoration. Each parallel read uses up to 1.5 MiB of scratch canvas plus the decoded image. If canvas readback fails the decoded image goes directly to Three and the upload stall can return. Monitor memory pressure on the device.

During play, compare `overs[1].active` with the first over and check its worst gap as well as FPS. The phone renderer skips hidden trail writes and delayed gait samples for distant fielders until the camera needs them. The idle and throw clips omit constant unit bone scales. Include a replay seek and a mirrored batter in checks of the shared rig.

## Verification and owner playtest

- The live desktop and phone layouts loaded. The phone profile rotated during play. The game recorded a bat position change 24 ms after the queued shot began. This excludes waiting for the batting window. The landscape HUD obscured part of the bowler early in the run-up.
- Night captures peaked at 118 calls and 124,132 triangles on phone and 142 calls and 316,739 triangles on desktop. Only two calls remain under the phone limit in this scene. Repeat these measurements before adding stadium detail.
- Use `npm run capture` with `--scenario` for `2027-light-night-phone`, `2027-light-night-desktop`, both `2027-touch-ring-*` directions, `2027-reset-replay`, both `2027-stand-catch-*` orientations and `2027-cheer-boundary`. The stand fixtures restore the left-arm opener after the bowling order change and still require anticipation, reception, the six signal and crowd settling.
- Run `npm run offline:check -- http://127.0.0.1:4173/` for both editions and `node tools/capture/update-check.ts` for a cached revision upgrade, an active play tab, a save marker and offline revisit. These fixtures cannot guarantee survival of a complete live match through deployment.
- On the same Wi-Fi, open the preview server's network address at `/play/?quick=1&fps=1`. Test normal automatic quality on Safari and Android Chrome. Record device, browser and battery mode. Try early and late swings, immediate Next, replay skip, rotation, fullscreen and resume. Compare the second delivery with the second over and repeat after ten minutes. Report heat, dropped input and any long pause with the ball number. Offline testing needs HTTPS or localhost.

## Priority order after the audit

| Work | Next evidence |
| --- | --- |
| 1. Mobile performance | Trace the second reset on a phone. Separate GLB decode, texture upload and shader waits. Compare compressed atlas memory, skin detail and cold start before changing formats. |
| 7. Discovery in parallel | Review #160 for real captures, a crawlable lobby and contributor paths. Approve settings and any outreach separately. |
| 6. Mobile usability | Clear the early bowler silhouette on short screens. Check safe areas, one-handed timing feedback, contrast, reduced motion and taps from lobby to first delivery. |
| 2. Appearance | Compare fictional identities at the crease and in replay. Prioritise eye depth, hair silhouettes, collar and elbow deformation, then gloves and fabric in day and night light. |
| 3. Motion | Review licensed cricket clips for repeatable run-ups, plants, pickup and throw transitions. Measure foot drift, release and contact before accepting new variations. |
| 4. Grounds | Check repeated crowd patterns, pitch contrast and floodlights across all 28 venues and practice. Preserve NGP at Sadar Nagpur and Champaneer at Lagaan with their local kits. |
| 5. Match and broadcast | Test shot variety and field choices on seeded innings, then compare replay readability, commentary repetition and time to skip a celebration. |
| 8. Release gate throughout | Replay both innings across an upgrade on physical devices. Recheck saves, offline use, licence records, geometry, startup bytes and CI before release. |
