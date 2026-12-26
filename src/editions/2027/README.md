# src/editions/2027

The 2027 Edition: modern renderer, stadium, crowd, cameras, broadcast graphics, audio set, and its rules and tuning data. Presentation and data only; no game logic.

The opening lineup uses the shared-rig player fits, existing team primary colours and team-specific shoulder and side trim. It renders the two opening batters and opening bowler in the selected match with a blend of the Quaternius idle and the attention pose. The opening bowler also nods using the head and neck tracks from the acknowledgement clip. Player names and numbers share a projected atlas with the team name across the chest. The front also carries the original MOHIT mark below the V-neck. An incoming batter gets a head-and-shoulders shot after a wicket. The intro runs on the match renderer and hands back to the current camera when it ends or the player skips it.

`legacy-2027-lineup-mixed` and `legacy-2027-lineup-female` capture the front and back of this presentation. The materials are projected for the lineup. Tailored garment geometry, cricket equipment, the active delivery rigs and the full-match player budget remain in #48.

The nine outfielders render with the same kits during a regular 2027 match. The match supplies position, heading and velocity. The renderer blends the authored idle and forward gaits using the displacement and duration of the publisher’s corresponding root-motion clips. It chooses among the three body LODs by camera distance. Unsupported directions, ball-contact actions and replays use their current match pose. The keeper, bowler and batters remain part of #48 in that match.

The shared-sim practice at `/play/` shows the tracked fielder and keeper motions through the whole ball. The adapter samples agent movement and aligns the appropriate authored clip to catch, gather, throw, take and stumping events. It holds the rendered ball in the appropriate hand between sim events. The keeper's starting mark follows the bowler type in the sim.

`legacy-2027-live-outfield` plays a regular Mixed match and starts the capture on a shared-rig forward chase. With `?era=2027&debug=1` the dev game reports the active and moving shared bodies and their triangle ceiling. These counts cover the outfield rendering slice before the full-match budget check.

The modern kits use matte fabric with a close-range weave in base colour and
surface normals. The weave fades at gameplay distances. A player's team and
jersey number keep their complexion and presentation stature stable across
roster name edits. An optional roster skin tone overrides the default. The fitted
head and arms share one albedo reference so a dark portrait texture does not
receive a second tint. Short hair follows the asset's scalp mask. The same identity also sets jaw shape, cheekbones, eye spacing, nose projection and mouth width across all three skinned detail levels. Uncovered players wear fitted coils, a fringe, a swept cut, a ponytail, a bob, a braid or their original hair, and male players can be clean-shaven or wear stubble, a short beard or a moustache. The opening lineup and outfield blend carry those profiles.
For close and middle distances, the five facial traits are baked into the two
head sculpts once per shirt. The lower neck and collar share the head and neck
joints. The throat flares below the jaw into a sloped yoke. Rolled sleeves and the contour of the shoulder blades follow the existing skinned mesh at all three body detail levels. With motion enabled, eye rotation follows the remaining angle after
head tracking. `2027-collar-fit` shows the bowler and both umpires.
After the opening ball, the regular phone and desktop tiers request higher-detail skinned faces for the on-pitch cast. They replace only the close view at the start of a later ball, keeping each player's appearance and expression controls. The low phone tier and offline fallback keep the opening faces. Both versions use finer complexion detail and updated brow and jaw shapes. The close heads carry lashes that follow the eyelids. Shared throat shading softens the transition across the collar. Compare `2027-player-faces` with `2027-close-portraits`. Use `2027-stands-mcg` for a view of the lower terraces, club floor and lighting structure.

`2027-bowling-styles` compares three pace actions, including an alternate gather and finish.
The batting card starts at number one. In 2027 matches the eligible bowling rotation starts at number eleven and works upward, respecting over limits, rest and lineup edits. A resumed over retains its current bowler.

Pace, off-spin and leg-spin vary with stock speed, release family and two persistent player traits. The first delivery uses a sprint for pace and a compact jog for spin. The streamed pack adds two sprint and two short-run captures. Distance over the supporting ankle controls clip playback, so the feet can turn over quickly through short steps. The camera pulls back early and settles before release. The gather blends two recorded actions and preserves the hand release marker. Compare the approaches in `2027-spell-pace`, `2027-spell-off` and `2027-spell-leg`.
In 2027 leg spin, the roster trait also selects one of three measured arm sequences.
Compare all three in `2027-wrist-spin`. The 1997 edition does not load these clips.

Player introductions use a separate walk-in clip with the already loaded walk cycle. The player steps into the close-up during the existing introduction. Reduced motion keeps a still portrait. Quick Play skips the introduction. An early forward loft on a suitable line and length can trigger a step down the pitch. This choice is seeded per ball and more likely against spin. Missing a delivery still requires a keeper take and an eligible ball for a stumping. On touch devices try `2027-touch-ring-left` and `2027-touch-ring-right` to see opposite directions from the same first delivery.

After the first completed ball, a 2027 innings with balls remaining requests `2027-club-cricket.glb` in the background. A new live delivery installs the entire set once it is ready. Replays and active deliveries keep their current clips. A failed fetch leaves the base actions in place and can retry after the next ball. The 1997 edition skips the request. See [the asset guide](../../../assets/README.md#full-body-club-cricket) for the tracking source.

The motion and portrait packs share a queue. It starts one preparation step per available frame between deliveries, outside replay and bowling timing. After fitting the heads it warms the shader and the bowler's face texture. A manual start can postpone remaining work to a later ball. Transfers, decoder callbacks and GPU work already in progress can still overlap play. See [the two-over benchmark and device checklist](../../../docs/qa/mobile-frame-pacing.md).

The optional pack has 71 clips for 15 strokes, the leave, nine deliveries, pace and spin approaches, the sprint and bat reach, eight umpire calls, two pickups, catches, dives, throws, keeper actions, player reactions, two batting stances, marking guard, settling between balls, the walk back and two waiting poses. The original clips are retained if any action or required joint is missing. After a stop the fielder continues the recovery while winding up the return. The simulation sets the release time and height. Each family uses the player's existing action trait to select one of three deliveries. The first ball uses the roster timing on the original clip. Later balls use the corresponding tracked variant once downloaded.

On phones the renderer checks the current camera against the bounds of each fixed stand section and its seats. Bounds include entire triangles and space for standing fans. A changed view repacks the visible sections into the existing draw calls, leaving the full seating plan available for crowd catches. The regular phone tier also asks WebGL for a high-performance context. The browser decides whether to honour it. Shared body and portrait rigs upload one set of bone matrices per player when their joints and bind data match.

Append `&fps=1` to `/play/?quick=1` to check a device. The optional counter reports animation frames over one second of live play. It resets on a new ball and after a pause. The normal game has no readout.

Phones adapt resolution in 16-frame windows during live play and restore detail after five sustained smooth windows. Pause gaps and single spikes cannot lower the scale. Projected size determines when to use a medium crease model. Skinned bounds follow the pelvis or head on every draw, avoiding a first-use scan of every animated vertex during a camera cut. The fitted shirt keeps only its four garment channels when the separate portrait is active.

Review `2027-club-entrance`, `2027-club-guard`, `2027-club-guard-left`, `2027-club-pace`, `2027-club-drive`, `2027-club-reverse-sweep`, `2027-club-dive`, `2027-club-catch`, `2027-club-short-return`, `2027-club-pickup` and `2027-club-stumping` with the capture harness. In the lab, change `club=1` to `club=0` to see the same action with its opening motion. Try `/lab/?scene=bat-contact&case=square-drive&club=1` or replace `square-drive` with any stroke ID.

Use `2027-club-off-spin`, `2027-club-leg-spin` and `2027-club-run-up` for three views of the approach and delivery. Check both sides of a run-out decision with `2027-club-running-safe` and `2027-club-running-short`. For both officials see `2027-club-boundaries`, `2027-club-extras` and `2027-club-dismissals`. For the keeper's footwork and the players' reactions, compare `2027-club-keeper-step`, `2027-club-appeal`, `2027-club-celebration`, `2027-club-beaten` and `2027-club-acknowledge`. Replace `club` with `opening` for the same scenarios before the optional pack loads.

The intro and official signals sample the blink clip. Reactions use separate
timing for brows, lips and jaw so a shout can settle into a smile. The
[character viewer](/lab/characters.html?portrait=1) freezes a portrait,
celebration or setback for any roster slot. The `2027-player-faces` capture
shows both outcomes in motion. `2027-field-reactions` pulls back to compare
a discussion gesture, folded arms and a head shake after a boundary.
`2027-face-identities` keeps the complexion,
hair and pose fixed for comparing head shapes.
The headwear fit runs only when a cap, hat or helmet is visible. The officials
stand at attention with visible hands close to their thighs. The batter and
wicketkeeper wear fitted pads with vertical ribs.
The batting guard leans forward at the waist and holds the blade at a lateral backlift of about 32° above horizontal. For a right-handed batter, the left glove grips the knob end with its little finger closest to the knob. The right forearm turns into the grip so the wrist follows the line of the arm. Near the blade, the right palm rests against the handle and the thumb closes opposite the individually curled fingers. A short strip of rubber separates the gloves. The baked pose mirrors for a left-handed batter and blends into the opening of each stroke. The character viewer has separate camera presets for each side. Both fitted bodies use a rounded shoulder cap and a continuous upper-back slope into the base of the neck, with garment normals shaped to match.
`hero-rig` previews the fitted helmets, pads and gloves on both rigs and shows
the surname atlas from behind. The helmeted material keeps upper hair inside
the shell while leaving the eyes visible above four steel grille bars. `hero-field`
checks the phone geometry limits with 15 players in the lab. The lab figures
are draw counts and triangles. Physical-device frame rate is a separate check.

The live outfield uses the three body LODs and a card for distant players
between contacts. The card atlas is baked from the actual rigs and authored
idle and jog poses, with two body options and four directions. Regenerate it
by running `node tools/assets/make-outfield-cards.ts http://127.0.0.1:4196` against
the local 2027 dev server.

The match setup includes Horizon Arena, Coastal Oval, Riverside Ground and
eight original interpretations of real venues. Dharamshala has open stands
and layered mountain scenery. Ahmedabad has two tiers and a ring of lights.
Four optional fixtures set both sides, venue, surface and lighting before the toss.
The stadium pipeline bakes terrace shadows and assembles each roof and
bowl from shared components. Stepped aisles connect neighbouring stands.
The two Nagpur grounds retain their own pavilion layouts.
Horizon Arena has a glazed upper gallery and exposed roof supports.
The scoreboard and perimeter boards show fours, sixes and wickets during
live coverage, then return to the innings score and signage. The venue captures use the phone geometry ceilings for the
shared venue meshes.

The cheerleader camera uses up to 1.15 seconds of an automatic walk back.
A four or six features the batting side. A confirmed wicket features the
fielding side. The three performers per team use the shared rigs, boots,
team kits and authored celebration clip with pom-poms at the hand sockets.
The camera skips innings endings, manual next ball, lessons, the practice
oval and reduced motion. The start and pause menus share the saved setting
with the lobby. Check `2027-cheer-boundary`, `2027-cheer-wicket` and
`2027-cheer-off` alongside the replay scenarios.

Append `renderStats=1` to a play URL to inspect the draw calls, triangles
and visible distant player cards on the `#practice` element.

On phones, batting and bowling share the raised pitch view. The bowling view
holds this angle while aiming and through the delivery until field coverage takes over.

Hard, dry and green are selectable pitch conditions. Standard uses the
established practice delivery settings. The mowing shader blends the stripes
at a distance and brings out grass detail in desktop close-ups. Pitch wear
uses completed legal balls, including previous innings when you resume a
saved match. Boundary rope, cushions and the 30-yard line also stay visible
at the open practice oval.

The local M6 review uses the `hero-rig`, `hero-field`, `venue-horizon`,
`venue-coastal`, `venue-riverside`, `pitch-wear` and `2027-day-batting`
captures. The last two show the live straw strip against the mown outfield
and the footmarks developing near the painted creases. The batting framing
and surface colours were compared with `docs/2027-art/day-batting.jpg`.
The six browser venue checks peaked at 85 draws and 153,144 triangles, with
up to six distant player cards in the mobile layout. A saved dry-pitch match
restored seven balls of wear after the first change of ends.

The stadium crowd draws one batch of authored spectator cards. The big bowl
uses 20,000 spectators in the phone layout. Smaller grounds use their own
seat positions. Fans near a deep shot rise before it reaches the rope. Their
position follows the ball in stadium coordinates, including at a change of
ends. A high ball lifts the crowd murmur even if a fielder catches it.
Batting supporters lead the cheer after a four or six. More distant bays
react a fraction later. Fielding supporters celebrate a wicket when the
umpire signals out. LBW reactions wait for the final decision.

Check `crowd-six` for the nearby section rising before the score changes.
The `2027-stand-catch-landscape` and `2027-stand-catch-portrait` captures
check anticipation during a live loft, the crowd catch and the signal.
Reduced motion keeps the seats still. The atlas is shared
between seated, clapping, standing, and cheering poses. Night crowds have
phone lights and a few supporters wave flags after big moments.

Match setup offers Day, Dusk and Night. Each uses a separate HDR sky. Four
floodlights cast soft player shadows at night. The phone layout keeps those
shadows while omitting the separate instanced boot batch from the shadow maps.
At every time of day, each player and umpire also has a soft contact shadow on the
ground (`src/render/contact-shadows.ts`, one draw call), and a struck ball far from
the camera gets a small screen marker so it stays easy to follow.
Graphics quality can be set to Auto, Performance, Balanced or High in Settings.
On a laptop, Auto starts at Balanced when the game's WebGL context identifies
Intel HD or UHD Graphics. A masked or unrecognised desktop adapter starts at
High. Sustained slow frames can reduce the resolution within the selected tier.
Auto checks desktop stalls during the first delivery. High adds dusk and night
bloom. Replays use the same sharp lens as live coverage to keep the ball, players
and wickets in focus. The `hero-night-replay` lab preview shows the night lighting.

Settings offers a high-contrast palette with a ball marker, camera motion
that follows your system preference or a manual choice, and slower playback
for Casual play. Reduced motion keeps the end camera steady and the crowd still.
Pitch, bat and stump sounds have captions alongside the commentary. Use Escape
or Pause during play, and Pause replay while watching a replay.

The `2027-light-{day,dusk,night}-{phone,desktop}` scenarios capture the same
first delivery on both layouts. The production browser check returned the same
ball result in all six cases. The phone layout peaked at 100 draws and 212,502
triangles, and desktop at 168 draws and 279,095 triangles. Initial resources
were at most 6.87 MB with 294 kB of gzipped JavaScript. The browser check covers
geometry and loading size. Physical-device frame rate still needs measurement.

In 2027 the live camera and the follow replay cut to the receiving wicket for the last few metres of a return. The director uses the recorded release, take or direct hit and the actual flight. It does not guess an end from the score. Reduced motion and fixed replay angles keep their existing views. Use `npm run capture -- --scenario 2027-return-end` for a portrait view of a chase with one run completed.

In the final two overs of a chase, the crowd responds to the runs needed and balls left. A dot rewards the fielding section and a winning single brings the batting section to its feet. Consecutive highlights for the same side leave a ball between squad cutaways. The scorer at Lagaan Ground has an independent setting.

Quick Play and Set up match cut from the bowler's end to a side angle at
contact. The live batting camera then frames both running lanes and the ball
during the run call and throw, leaving room for the controls and score strip.
The `2027-push-keyboard` and `2027-push-touch` captures exercise a single
under pressure. The director frames the catcher early or uses an elevated
outfield camera for a boundary, keeping the ball in view through the catch or
rope crossing. All live camera positions stay inside the ground.
The between-the-wickets panel shows both
batters’ positions and when each grounds the bat. During automatic play, the
pause and bowler walk-back between balls take 1.92 seconds. After a ball,
select Replay last ball to see the recorded delivery at half or full
speed. The replay offers Auto, stump, bowler, and aerial angles and can be
skipped. It leaves the live score and innings unchanged. The
`live-broadcast-replay` capture checks a desktop stump replay, the delivery
fingerprint and the restored score. The `live-broadcast-helicopter` and
`live-broadcast-straight-drive` captures cover the live cuts and running view.
The running view is also visible when fielding, with both opponents’ crease
positions available while the ball is live. The
`2027-match-bowling-slips-running` capture checks this in a saved match and
verifies that the slips stand across the wicket from the batter’s guard.

Match stats keeps the innings score visible across four tabs. Overview shows
current batters, bowler, partnership, required rate and release speed. The
other tabs show the latest over, wagon wheel and pitch map. The
`2027-match-stats-portrait` capture checks all four tabs at 390 × 844. Saved
matches keep the plotted balls from the current session.

The finished-match dialog highlights the winner and lists the innings in play
order. Each overview card pairs the batting side’s four highest scorers with
the opposition’s four best bowling figures in two compact columns. The innings tabs show the full
scorecards. Dismissal rows identify the credited
bowler and catcher or run-out fielder when available. During play the broadcast
introduces the openers, shows the outgoing batter's figures and gives each
change of over two extra seconds for the new bowler's introduction. Wicket
reactions follow the umpire signal and the completed catch or run-out, with an
on-field appeal for LBW.

When bowling a full match, **Field positions** sits beside **Pause** and is also
available in the match controls. Preview a preset on the overhead map or select
a numbered fielder and assign a named position. **Automatic** adapts the field
to the over and bowling style. The editor pauses play and changes made during a
live delivery apply from the next ball. The field is saved with the match,
mirrors for the other batting hand and stays subject to T20 fielding limits.
The playing kits use stable roster heights, builds, ponytails or caps, and
short sleeves. Bowling profiles choose the stock style, arm and tempo.
The default rotation starts with pace and brings in a left-arm spinner for
the second over. Mixed bowling offers a 130 km/h pace change, reverse-spin
variations around 130 km/h, and slower stock spin. The full-match wide guides
follow the batter's hand. Practice keeps its symmetric guides. A wide adds
an extra and leaves the legal-ball count where it was.

The delivery and fielding rigs share the bowler's roster height. Each
delivery uses the release height measured from the authored animation, and
the match end camera stays farther back during the run-up and reset. The
bowler's follow-through feeds the distance-driven fielding gait. Gather and
catch actions carry the ball in the presented palm through recovery. Outfielders
step underneath head-high catches and stay grounded. The simulation schedules a
catch once the ball is within standing reach.
Near-pitch bowler pickups lock the planted foot as the fielder moves into the
gather clip. Casual batting uses the assisted reaction clock for the incoming
ball and keeps its timing window visible across slow frames. Pro batting and user-controlled bowling use the simulated flight speed.
The four arrow controls stay visible before a shot and highlight their own
timing windows.

Eligible LBW appeals offer the team a review before adding the ball to the
score. The review panel uses the exact pitched point, pad impact and projected
flight from the sim. Pitching, impact and wides use the same leg side for
each live guard. The `2027-lbw-review` fixture bowls a real match delivery,
overturns the call, retains the review and adds one wicket and one legal ball.

Full matches use the shared rules engine's legal T20 formations and show the
current field limit, free hit, and super-over state. Practice retains seven
outfielders plus the bowler and keeper. The existing setup offers 2, 5, 10 or
20 overs. `2027-super-over` plays a scripted tie through the shared scorer and
checks the resumed super over after a no-ball. `2027-lbw-review` tests an actual
review that changes the decision and retains the fielding team's allowance.

During a delivery, close fielders settle into the authored crouch as the ball is released. The non-striker shifts weight at the crease, and the running batters blend into their sprint and bat-grounding clips using the recorded speed and distance. The live score strip and corner controls track the visible browser viewport during zoom and pan. The `2027-zoomed-match-corners` capture exercises the running panel, score and match buttons at normal and enlarged scale.

Ground pickups turn with the chase and pass through a low two-knee take before the palm meets the ball. Pitch wear, turf colour and stand weathering use the existing surfaces. Close and middle-distance players use roster-specific head geometry, individual fictional palette choices and editable skin tones. The lineup and live actors share the same fitted face for each shirt, including after a batting change. Confirmed dismissals cut to the bowler or responsible fielder after the live play and umpire signal. A batter reaching a multiple of fifty can acknowledge the crowd even from a single. The field only appeals on eligible balls with plausible LBW evidence. An outside-off impact is eligible if no shot was offered. The commentary uses the recorded maiden count, including overs with byes. The new `highlights.mp3` calls load on demand. Check `2027-maiden`, `2027-fifty`, `2027-hundred`, `2027-step-out`, `2027-lbw-review` and `2027-wicket-reaction`. A keeper who needs to field the ball prioritises that play over joining an appeal. Batters keep both feet planted and the bat follows the change in wrist orientation. Each reaction restores the previous pose before the next sample, including when seeking or changing players.

Between balls, the current batting pair takes guard at the physical ends shown by the camera. A change of over leaves them at those ends until the next delivery reverses the view. The non-striker carries the blade outside the pads. The bowler recovers over the last planted position and walks towards the approach mark. The umpire blends a standing loop into the signal, with arm IK keeping raised hands clear of the hat. The `2027-between-balls` capture checks a six, both creases during the reset and the next run-up. The portrait `2027-reset-replay` capture interrupts a walk-back after a wicket, checks that the replay shows the dismissed opener and verifies that skipping it restores the new batter.

During a four, the umpire’s elbow stays outside the shirt and the wrist sweeps in front of the torso. The `umpire-boundaries` scene uses the match bodies, kits, hats and attention clips. The `2027-male-jersey` capture checks the fitted sleeve from the front, oblique and side views.

The umpire camera checks both sides for players blocking the signal and keeps the official at full detail for the call. The `2027-wicket-reaction` capture follows a hat-trick from the delivery through the umpire signal, crowd response, celebration and incoming batter. The scorer can salute the crowd at a personal milestone, keeping the bat in the other hand. Ordinary sixes retain the original batting grip. The `2027-player-faces` and `2027-face-identities` scenes isolate the fitted heads. The `crowd-six` scene shows the boards and spectator sections at the rope.

For sixes, `standCatch` compares the descending flight beyond the rope with occupied seats at the current bowling end. The director holds the outfield view for at least 0.9 seconds. A reachable ball triggers a 1.35-second close-up before the signal. Three spectators reuse the existing models, catch and celebration clips. They replace only the nearby crowd cards during this shot. The ball follows the catcher’s palms after contact. The simulation and score remain unchanged. See `2027-stand-catch-landscape` and `2027-stand-catch-portrait`.

### Advancing lofts and skied catches

In a new 2027 match, commit to a straight loft early or queue it on touch.
A ball on a straight line, 4–6.3 m short of the stumps and at most 140 km/h,
gives the batter room to step out. The step takes an extra 140 ms of preparation
and moves the contact plane from 2.10 m to 2.84 m. A later input plays from
the crease. Shift + Up still explicitly advances on any length. A miss against
spin leaves the batter vulnerable to a stumping.

The authored run contributes the legs and the drive controls the backlift,
wrists and bat. On a late loft, a high strike on the blade can turn some
forward speed into height and leave a catch. The sim handles the flight and
fielder response. A distant high ball gets a minimum screen size that fades
out before the gather. Check `2027-step-out`, `bat-contact-advance` and
`2027-skied-catch` with the capture harness.

### Player fit and white-ball visibility

Both batting ends and the wicketkeeper wear their own team's leg guards. Bright
shirts use the trouser shade for contrast. Stitching stays darker than the
leather. The keeper's glove clearance follows the active keeper, including a
change of bowler. Check `hero-rig`, `2027-character-viewer` and `2027-day-batting`.

The fitted heads retain the width and depth of the neck through the jersey
collar on both detailed models. Review the turn at the collar in
`2027-player-faces` and `2027-face-identities`.

### Portrait materials

The fictional heads, skin, eyes, brows and hairstyles come from MakeHuman's
CC0 hm08 and system assets. The body skin uses Grab3D's CC0 albedo on the
shared Quaternius rig. See [asset credits and source links](../../../ASSETS.md)
and [the head fitting pipeline](../../../tools/assets/fit-player-heads.ts).
The shader estimates shallow relief from the existing skin atlas and tapers
it off with distance. The fitted head determines iris tint, skin roughness
and the pattern of stubble, independently of the selected complexion.
The iris highlight follows the surface as the eyes turn. The six hairstyle
textures keep their alpha masks, with smoother edges on multisampled views
and softer highlights across each lock. Short hair follows the existing
ScalpFit mask. The lower jaw blends into the same neck shading as the
torso. The jersey projects its ribbed trim in the moving head socket so
the neckline stays continuous across folded panels. Collar stitching
and gathers under the sleeves share the existing fabric normal pass.

Both close and middle-distance body meshes are fitted once in their rest pose.
The fitted shirt now broadens over the shoulder, narrows towards the waist
and ends above the elbow on short-sleeved team kits. The [asset build](../../../tools/assets/finish-players.ts)
centres the elbow weights on the shared pivot, smooths wrists and fingertips and
bakes local shadows into the spaces between fingers. The nail beds use
the same rest coordinates as the kit. Bare fingers bend from the existing digit
tracks on the shared skeleton. The wicket celebration borrows the
release and re-grip from the CC0 overhand throw. A separate wrist
binding keeps the tucked skin in place under batting and keeper gloves.
Batting gloves retain their individual weights and grip sockets. Compare `2027-field-reactions` with `hero-rig`.
The six haircuts use a feathered hairline and fine texture along the locks.

The fitted jaw now tapers with the player's chin-width trait. Cheek and chin
depth use the same socket coordinates on the initial and streamed heads.
The back of the neck blends across the texture split below the ears while
the chin retains its own shading. The existing styles sit closer to the
scalp. Compare both portrait levels in `2027-player-faces` and
`2027-close-portraits`.

The lineup reuses the warm key and cool rim lights with lower ambient fill.
The match window shades the edges of the player introduction below the
names and Skip button. See `2027-jersey-sponsor` for the walk-in, then
check that the falloff clears on the return to play. The portrait lens
frames the head and shoulders during reactions. Compare the same wicket in
`2027-wicket-reaction` on phone-low and `2027-floodlit-reaction` on desktop.
