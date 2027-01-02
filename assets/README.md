# assets

Source art lives in `assets/src/`. `npm run assets` builds it into `public/assets/`, which is what the game loads. Both are committed; CI never builds assets.

The production build wraps each GLB in gzip as `.glb.bin` and serves the packed `.bin` sky for each lighting condition. Development and the asset pipeline keep the original GLB paths. The renderer decompresses each response before parsing, using the browser’s DecompressionStream or the bundled fflate fallback. Keep the licence entries on the source and `public/` files. The transport format preserves their contents.

## Setup

Nothing beyond `npm ci`. The pipeline is Node only (glTF Transform, meshoptimizer, sharp). It does not use Blender or any other installed tool, by the owner's decision on issue #7.

## Adding or changing an asset

1. Put the source in `assets/src/<area>/<name>.glb` (or `.gltf`). Sources are glTF, in metres, Y up, facing +Z. Keep the source as authored: uncompressed geometry, PNG or JPEG textures.
2. Run `npm run assets` (or `npm run assets -- <part of the path>` for one file). The output is `public/assets/<area>/<name>.glb`, and the script prints the size before and after and the triangle count.
3. Add a row to `ASSETS.md` for the source and one for the built file. `npm run check` fails without them, or if the licence is not CC0, public domain or CC BY 4.0.
4. Load it with `loadModel('<area>/<name>.glb')` from `src/render/assets.ts` and look at it in the lab.

## What the build does

Removes duplicate and unused data, welds vertices, resamples animation, resizes most textures to at most 1024 px and converts them to WebP, then compresses geometry and animation with meshopt.

Textures are WebP, not KTX2: the KTX2 encoder is a separately installed command-line tool. WebP is smaller to download but is held uncompressed in GPU memory, so texture memory on phones needs watching when the hero characters arrive (issue #58 enforces budgets).

## The sample

`assets/src/equipment/cricket-ball.glb` is written by `node tools/assets/make-sample.ts`. It proves the pipeline end to end and is viewable at `/lab/?scene=asset-sample`.

## Base body and equipment

`node tools/assets/make-body.ts` writes `assets/src/characters/base-body.glb` (the shared skeleton, three levels of detail and the equipment sockets) and `node tools/assets/make-equipment.ts` writes the equipment under `assets/src/equipment/`. Pass a name such as `cricket-boots` or `umpire-hat` to rebuild one source. Load the body with `loadCharacter()` from `src/render/character.ts`. See `docs/skeleton.md`.

For the two cheer squads, run `node tools/assets/make-equipment.ts pom-pom` followed by `npm run assets -- pom-pom`. Both hand sockets share one folded foil mesh.

### 2027 candidate body fits

The [male](https://grab3d.com/models/characters/man-base-character/) and [female](https://grab3d.com/models/characters/woman-base-character/) fits for #48 use Grab3D’s CC0 rigged GLB downloads with the #19 skeleton. Select **Rigged** and **Full quality** on each source page and save the GLBs outside the repo. Rebuild the fits and runtime assets with:

```sh
node tools/assets/fit-2027-body.ts /path/to/male.glb assets/src/characters/2027-male-fit.glb
node tools/assets/fit-2027-body.ts /path/to/female.glb assets/src/characters/2027-female-fit.glb
node tools/assets/fit-practice-trousers.ts
node tools/assets/fit-2027-accessories.ts /path/to/baseball-cap.glb
npm run assets -- 2027-
```

Players and officials use skinned MakeHuman portraits at close and middle distances. Each squad assigns thirteen distinct primary sculpts and blends in a secondary sculpt by shirt. The initial close heads have about 5,100 triangles with the lid margins protected during simplification. Field heads use up to 560 triangles and the far body uses its original head. The 2304 × 1152 atlases combine the source skin, brow hair and high-poly eye UVs. The eye material supplies the corneal reflection. The shoulder and upper sleeve slope is baked into JerseyFit on both rigs.

To reproduce the heads, use revision `a8bc2d54ff0ac92e78ff71431b1023eda42bf482` of the [MakeHuman data repository](https://github.com/makehumancommunity/makehuman/tree/a8bc2d54ff0ac92e78ff71431b1023eda42bf482/makehuman/data). Put `3dobjs/base.obj` and the referenced files from `targets/{macrodetails,head,nose,chin,mouth,eyebrows,eyes,cheek}/` and `targets/expression/units/caucasian/` together in a directory, retaining each file's basename. Put the unpacked CC0 system pack in a second directory. Run `node tools/assets/fit-player-heads.ts <geometry-and-targets> <system-pack>`, followed by `npm run assets -- 2027-heads`. Compare ten teammates with the same skin, pose, camera and lighting at `/lab/?scene=2027-face-identities`. The dressed comparison with reactions is at `/lab/?scene=2027-player-faces`.

Both exports bake short-range occlusion and combine the base complexion with fine luminance detail from the corresponding `old_*` skin in the CC0 pack. The transfer is limited to the face and fades across the forehead. The hm08 cheek, age, eye and brow targets vary the shape of the lower face and the two brows independently. Upper and lower teeth follow their respective jaw helpers.

For the optional close view, rerun `node tools/assets/fit-player-heads.ts <geometry-and-targets> <system-pack> --close` and `npm run assets -- 2027-portraits`. The 3072 × 1536 atlases and roughly 9,000 triangles per head retain more eyelid, lip and ear detail. This export fits the upper roots from `eyelashes01` into the same mesh and atlas, so they follow the lid through a blink without a separate draw. The optional file adds normal deltas for the seven expressions so the lids, lips and cheeks shade as they deform. Compare with `npm run capture -- --scenario 2027-close-portraits`.

Review both on the shared authored `Idle_Loop` at `/lab/?scene=hero-rig`. The staged 15-body view at `/lab/?scene=hero-field` shows the projected triangle and draw-call load with the slice ground. The trousers refit smooths the original shorts silhouette on each LOD while preserving the skin weights. The practice kit covers the feet with separately fitted boots and gives the officials long sleeves.

The accessories step fits the CC0 Grab3D cap, makes the hat brim surfaces visible from either side and adds longer ponytails, jersey fit, headwear and facial shape keys to the fitted bodies. The women's jersey follows the fitted chest shape and the men's jersey tapers toward the collar and armholes across all three levels of detail. The step also extracts the digit-weighted hands from the shared base body and fits them as batting gloves for both body variants. Run `node tools/assets/fit-2027-accessories.ts --bodies-only` followed by `npm run assets -- -fit.glb` to rebuild the body and glove fit. Use `--male-only` and `npm run assets -- 2027-male-fit.glb` to rebuild only the male fit. Rebuild the distant player cards with `node tools/assets/make-outfield-cards.ts http://localhost:5173` while the dev server is running. Rebuild the on-field voice with `node tools/assets/make-player-appeal.ts /path/to/en_GB-vctk-medium.onnx /path/to/piper`.

The male source corrects reversed triangle winding on the thighs at all three detail levels. If replacing it from the base mesh, align faces in the 0.59–0.71 m band with their average vertex normals before rebuilding. The optional `DhotiFit` shape adds cloth over `JerseyFit` using the original leg weights. The folded pagri and wraparound sunglasses both attach to `socket_helmet`. To rebuild these two meshes, run `node tools/assets/make-local-headwear.ts` followed by `npm run assets -- 2027-local-headwear`.

Rebuild the 2027 opening, over-change, wicket and closing commentary and the first-name callouts with `node tools/assets/make-broadcast-voices.ts /path/to/en_GB-vctk-medium.onnx /path/to/piper --transitions`. For a roster addition use `--append-transitions` to render only missing first names in both voices and preserve the existing recordings.

The build applies [the final player fit](../tools/assets/finish-players.ts) to the committed source meshes before meshopt compression. Run `npm run assets -- -fit.glb`, `npm run assets -- over-officials.glb` and `npm run assets -- 2027-hairstyles.glb` to reproduce it. Only the two near body levels receive new elbow and digit weights, wrist and fingertip smoothing and baked shadows between adjacent fingers. The clearance morph subtracts the fingertip adjustment and the glove binding returns those vertices to the wrist. The officials pack borrows only the finger rotation tracks from the CC0 `OverhandThrow` take, scaled to the duration of `Player_Celebration`. The two clips use the same rest skeleton. The six hair meshes store coverage in vertex alpha along the forehead. Inspect `2027-field-reactions` and `2027-close-portraits` in the capture harness.

Rebuild the six hairstyles with `node tools/assets/fit-player-hair.ts /path/to/hair` using the MakeHuman system pack. Extract the head and arm tracks with `node tools/assets/fit-player-reactions.ts /path/to/UAL2_Standard.glb /path/to/UAL1_Standard.glb`. Run `npm run assets -- 2027-` to compress them.

## Ground

The eleven terraced grounds use the stand geometry for stair rails and visible openings. The ten tower venues have lattice supports and banks of 40 individual lamps. Ahmedabad retains its continuous rim lighting. Check the stands with `npm run capture -- --scenario 2027-stands-horizon` or substitute another stadium suffix.

Regenerate a stadium source with `node tools/assets/make-practice-arena.ts horizon`, substituting the venue filename suffix for other grounds. Then run `npm run assets -- ground/venue-`. The venue build preserves the texture coordinates used by the live score and LED boards and uses high meshopt compression. Check the scoreboard, spectator sections and canopy from the outfield in `/lab/?scene=crowd-six`.

Use the suffixes `dharamshala` and `ahmedabad` for the open mountain ground and the two-tier bowl. These sources bake static surface colours into vertices to share draw calls. Keep the lamps, scoreboard and perimeter displays separate. Inspect both with `npm run capture -- --scenario venue-dharamshala --scenario venue-ahmedabad`.

`node tools/assets/make-ground.ts` writes `assets/src/ground/slice-ground.glb` (outfield, pitch and creases in the sim's frame). Run `npm run assets -- slice-ground` to rebuild it. Mown strips share both edge vertices to avoid cracks at low camera angles. `addSliceGround()` in `src/render/slice.ts` puts it in a scene with both wickets, the sun and the sky. See `/lab/?scene=bowled`.

## Recorded stadium crowd

The four `audio/stadium-crowd-*.flac` sources come from the CC0 cricket field recording credited in [ASSETS.md](../ASSETS.md). Run `node tools/assets/make-stadium-crowd.ts` with FFmpeg to regenerate the runtime MP3 and cue timings. The original score sting is copied from the existing `stadium-sound.wav` build.

## Clips from an animation library

Do not commit a whole library. Cut out the clips in use with `node tools/assets/extract-clips.ts <library.glb> assets/src/clips/<set>.glb --clips Name_One,Name_Two` (or `--mesh` to keep only the character), then build as above. Clips bind by bone name, so a clip file drives any character on the same skeleton; load them with `loadClips()` from `src/render/assets.ts`. See `docs/decisions/0003-animation-source.md`.

For the #29 fielding locomotion subset, use the in-place `UAL1_Standard.glb` from the publisher’s [Standard archive](https://quaternius.itch.io/universal-animation-library):

```sh
node tools/assets/extract-clips.ts /path/to/UAL1_Standard.glb assets/src/clips/ual1-fielding.glb --clips Walk_Loop,Jog_Fwd_Loop,Sprint_Loop,Crouch_Idle_Loop
npm run assets -- ual1-fielding
```

Review each clip in `/lab/?scene=clip-<name>` at normal and quarter speed. The raw viewer plays these in place. The animation runtime viewer at `/lab/?scene=anim&state=walk&clip=<name>` lets the gait move along the ground before foot planting is reviewed. Cricket-specific keeping takes, throws, stops and gathers still need their matching clips and sim events.

The right-handed batting stance layers an original bat-grip track in `assets/src/clips/batting-stance-grip.json` onto Quaternius's planted `Sword_Idle` performance. The track sets the hip height, torso lean and both hand orientations. The bake preserves the source foot positions and writes the grip and adjusted bat socket into the stance clip. The viewer and match mirror the grip for left-handed batters. The [Batting Essentials coaching photos](https://www.programandconcepts.online/essential-skill-grip-establishment) provide a visual reference. Run `node tools/assets/fit-batting-stance.ts` and then `npm run assets -- batting-stance`. Review the clip with the bat attached at `/lab/?scene=anim&state=bat`.

Delegated review for #92 covered the `anim-bat` and `anim-bat-quarter` Chromium captures. Both contact sheets show the batter watching down the pitch with two planted feet and both hands on the handle. The whole-loop test samples raw and runtime playback at 240 Hz and checks less than 2 cm of foot drift and less than 1 cm from each wrist to its grip reference. This review covers the ready stance on the shared rig. Match strokes and final kit fit have their own acceptance checks.

The #21 backlift shares the planted base and the original guard's grip. `batting-backlift-grip.json` supplies the rearward lift and timing. Build with `node tools/assets/fit-batting-stance.ts batting-backlift` and `npm run assets -- batting-backlift`. The asset test checks that the blade rises above the wrists and both wrists stay within 1 cm of their grip references.

The #21 keeper guard blends two CC0 Quaternius idles and bakes both foot plants and glove positions on the shared rig. Build with `node tools/assets/fit-keeper-stance.ts` and `npm run assets -- keeper-ready`. The asset test samples the full 2.5-second loop at 120 Hz and checks both foot plants and both wrists within 1 cm of their guard references.

The #21 leave raises the bat away from the line, holds it during the leave marker and settles back to guard. Build with `node tools/assets/fit-batting-stance.ts batting-leave` and `npm run assets -- batting-leave`. The raw clip test samples at 120 Hz and finds both wrists within 1 cm of their references and both feet within 2 cm of their anchors. The leave marker is at 0.56 s. This is an authored batting take for the lab. The match's ball path and any decision to leave belong to the sim and its presentation adapter.

For umpire idle, reuse Quaternius's CC0 `Idle_Loop` from `ual1-candidates.glb`. It has relaxed hands and both feet planted across the 2.5-second loop. A 120 Hz source clip probe measured less than 0.1 mm of foot drift.

The shared skeleton already has unit scale. The fielding idle and overhand throw omit 65 redundant scale tracks each, using the same tolerance as the locomotion clips. Rebuild the live and lab copies with `npm run assets -- ual1-idle`, `npm run assets -- ual2-throw`, `npm run assets -- ual1-candidates` and `npm run assets -- ual2-candidates`. Keep translation, rotation and any scale variation larger than the export tolerance.

The practice pitch uses stationary attention poses for the waiting bowler and officials. The officials’ take directs the fingers down beside the thighs. Rebuild with `node tools/assets/fit-match-attention.ts` and `npm run assets -- match-attention`. The helicopter stroke has its own authored bat path on the shared drive footwork. Rebuild it with `node tools/assets/fit-batting-stance.ts batting-helicopter` and `npm run assets -- batting-helicopter`.

For the pace run-up loop, use the CC0 `Jog_Fwd_Loop` with the stitched ball in the right-hand socket. The lab plays the loop at the source ground speed with both foot plants marked. The `pace-run-up` and `pace-run-up-quarter` captures show the ball held through the stride. The gather, release and follow-through need a separate cricket delivery take.

The regulation take uses the keeper guard's planted base. The glove track brings the palms together at the 0.36 s catch marker and gives towards the body. Build with `node tools/assets/fit-keeper-stance.ts keeper-regulation-take` and `npm run assets -- keeper-regulation-take`. The raw clip check measures less than 2 cm of foot drift and less than 1 cm from each palm reference to the surface of the ball in the settled grip. Delegated Chromium review used the full and quarter-speed captures with a reference ball and fitted gloves. In-match contact checks belong to the delivery and fielding presentation work.

The front-foot defence and cover drive use the browser-authored footwork and body motion in `batting-footwork.glb`. Refit the matching bat tracks with `node tools/assets/fit-batting-stance.ts batting-front-foot-defence` and `node tools/assets/fit-batting-stance.ts batting-cover-drive`, then run `npm run assets -- batting-` to rebuild the batting clips. The handed variants in the animation lab mirror the same three-dimensional action. The contact markers are at 0.527 s for the defence and 0.635 s for the drive.

The browser-authored pace delivery starts with a gather and includes the front-foot block, release and follow-through. Build the source take with `npm run assets -- bowling-pace-delivery`. Its release is at frame 17 on the authoring timeline at 30 fps. The animation lab carries a reference ball in the bowling hand until that marker.

Delegated Chromium review covers all clip-set A actions at full and quarter speed. The two batting capture pairs are `batting-front-foot-defence` and `batting-cover-drive` with their `-quarter` variants. The pace pair is `clip-Bowling_Pace_Delivery` and `pace-delivery-quarter`. The batting and bowling captures show the authored footwork, grip and release pose. The integrated ball and hand alignment gates are tracked in #22 and #23.

## Full-over clip set

The `over-*.glb` sources hold the authored keys for movement, fielding, keeping, umpire signals, spin and batting footwork. They are editable glTF takes on the shared skeleton. The Quaternius UAL2 Standard slide uses `Slide_Start,Slide_Loop,Slide_Exit` from `UAL2_Standard.glb`, cut with the extraction command above. The eight additional batting takes each have a matching grip track. Rebuild each one with `node tools/assets/fit-batting-stance.ts batting-<name>`. After replacing the running source takes, run `node tools/assets/fit-running-bat.ts` to restore the baked bat constraint. Build the touched GLBs with `npm run assets -- over-` and `npm run assets -- batting-`.

Open `/lab/` for the `clip-<name>` scenes. Each shows the front and side and exposes the lab's pause, scrub and playback controls. The contact markers from `src/anim/over-clips.ts` are shared with the runtime. The umpire actions follow [MCC's signals](https://lawsofcricket.lords.org/umpire-signals).

### 2027 batting and delivery variations

Run `node tools/assets/fit-technique.ts` then `npm run assets -- 2027-technique`.
The script retimes and blends existing CC0 upper-body tracks for the hook, flick, loft, pace, off-spin and leg-spin. The samples around contact or release follow the base take. The runtime keeps its lower body and event times. These are edits of the listed performances, without additional motion capture.

### Full-body club cricket

Run `node tools/assets/fit-club-cricket.ts` then `npm run assets -- 2027-club-cricket` from the repository root. The input is anonymous markerless tracking of [PattmanSport's club match](https://commons.wikimedia.org/wiki/File:USC_v_Palmwoods_%E2%80%93_2021-22_Sunshine_Coast_Cricket_Association_Division_6_Semi_Final_(1).webm) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Only the landmark data and rotations ship in the repository. The game downloads only the compressed clip file.

The extract in `assets/src/capture/club-cricket.json` uses the lab's 33-landmark MediaPipe Pose Heavy format at 50 frames per second. Frame zero is 33.287 s into the recording. World coordinates are millimetres with Y up and Z toward camera. Visibility is scaled by 1000. Unused landmarks are zeroed.

| Action | Frames | Event |
| --- | --- | --- |
| Pace gather to follow-through | 440–528 | Release at 485 |
| Straight bat | 477–563 | Contact at 519 |
| Ground pickup | 586–675 | Gather at 620 |

The fielding take fits both stationary and moving gathers. Source depth and hidden limbs are estimates. The offline fitter smooths the observations, aligns each action to the rig and uses visibility to weight the limb corrections. It preserves equipment rotation, toe plants, root travel and the original pose at the simulation marker. The browser does no pose inference.

The second extract, `assets/src/capture/club-actions.json`, contains 770 samples from 22 additional windows of the same match. It uses the same landmark layout at 25 Hz, taking every second frame of the 480p transcode. `first` and `event` use that 25 Hz timeline. Frame zero is at 0.027 s. Divide the index by 25 and add the offset to locate a frame. The event is an alignment cue for the motion, never a gameplay outcome.

`tools/assets/fit-club-cricket.ts` lists the source window for each clip. The second set supplies 14 batting windows and eight fielding windows. Each window records a weight shift, turn and recovery. These are movement references blended with the existing actions. A source label describes its intended use in the game. It does not classify the shot or dismissal in the footage.

- The 15 scoring and defensive strokes each have their own fitted clip. The leave also has a take. Cover and square share the cover timing with separate captures. The hook, flick and loft preserve their technique layers.
- The sweep pair fits a low cross-bat action, mirrored for the reverse. The kneeling footwork and grip come from the original sweeps. A high finish supplies the helicopter follow-through with the original wrist roll.
- The high and low catches adapt glove reaches. One diving performance supplies the keeper and both outfield directions with a mirrored left stop. A received return supplies the regulation take and stumping, preserving both the catch and wicket markers. The underarm and overarm throws use separate actions.

For sweeps, the overarm pivot and the two-part stumping the fitter samples the filtered tracking at the original joint keys and the event times. This avoids skipping a foot pivot or the wicket break when the sample rate changes. The first four actions retain their 50 Hz input.

The third extract, `assets/src/capture/club-support.json`, contains another 386 frames from 12 windows on the same 25 Hz timeline. It supplies 14 full-body fits.

- Two short-approach deliveries drive the off-spin and leg-spin weight transfers. The single view cannot establish how the fingers turned the ball. The base delivery preserves the technique and the existing measured wrist-spin layer supplies the leg spinner's arm action.
- Distinct approaches use the jog and walk cycles with the timing of a quick run and a compact approach respectively. At full knee extension the fitter keeps the planted leg's original bend plane. Each loop retains its source pose at the seam.
- A batter running with the bat supplies a stride and a separate run supplies the reach to ground it. The presentation retimes the planted part of each step using the source ankle travel. Height scales the stride length. The simulation owns the crease crossing.
- Six umpire observations supply the body movement for eight calls. The raised arm is shared by out, bye and six. The two-arm reach for six and wide mirrors one observed arm. The side sweep, extension, step and chest movement support four, no-ball, leg bye and dead ball. The original clips retain the meaning of each signal, including the pointing finger and knee contact.

The fourth extract, `assets/src/capture/club-reactions.json`, contains 261 frames from nine more windows at 25 Hz. Ten new fits bring the pack to 54 actions.

- The keeper sets, then takes a lateral step towards a wide ball. The same step plays backwards for the opposite direction. The take still reaches the original contact frame.
- The bowler's raised finger and the arms-up response to a wicket supply separate appeal and celebration references. One keeper glove lift supplies both keeper actions. Some arms disappear behind another player or the gloves. The fitter mirrors the clearer shoulder-to-wrist direction for those raises. It filters the arm rotations before export.
- The striker watches a shot or bows over the bat after a wicket. A waiting partner and a departing batter supply the other two reactions. The recorded walk supplies changes in posture while the runner stays at the crease. Match outcomes and travel remain under simulation control.

The fifth extract, `assets/src/capture/club-routines.json`, contains 245 frames from eight 25 Hz windows in the same match. Seven new fits bring the deferred pack to 61 clips. The eighth, `Walk_In`, uses the batter's approach to the crease for the opening players and replacements. Build this small separate clip with `node tools/assets/fit-club-cricket.ts --opening` then `npm run assets -- 2027-entrance`.

- Two batters supply the compact and upright stances. The guard uses the measured shoulder bend and wrist drop. The fitter constrains the toe to the pitch and solves both arms to the shared handle. The striker's recovery between deliveries supplies the lower bat carry.
- The bowler's return uses a walking sequence. A stationary player and the batting partner supply two waiting poses. The capture is from one camera, so the fitter preserves the base foot plants and adapts depth and reach to the rig.

The sixth extract, `assets/src/capture/club-runups.json`, uses four full-rate 50 Hz runs from the same recording. Relative to the same 0.027 s origin as the 25 Hz support takes, keep inclusive frame ranges 25068–25098, 96324–96348, 7456–7492 and 102317–102351. The third partially overlaps the earlier short approach. Events mark the opposite step. The first pair uses the shared sprint, the second pair the jog. The grip does not identify the style from this angle. The game assigns the short runs to the two spin families. Rebuild with `node tools/assets/fit-club-cricket.ts` and `npm run assets -- 2027-club-cricket`.

The seventh extract, `assets/src/capture/club-deliveries.json`, uses the same 50 Hz timebase. The inclusive start, observed release and end frames are 25208/25245/25283 and 96379/96416/96454 for the pace alternatives, 8764/8806/8844 and 9705/9747/9785 for the off-spin alternatives, and 3136/3173/3211 and 94057/94094/94132 for the leg-spin alternatives. These are body motion references. The game supplies the grip and delivery type. The fitter transfers the recorded shoulder turn, free-arm path and recovery around the base contact frames. The same club build command includes these six clips.

The build removes only constant unit-scale tracks from the fielding, batting stance and leave files. The first-ball idle and throw retain every channel from the original animation libraries.

### Measured wrist spin

Run `node tools/assets/fit-wrist-spin.ts` followed by `npm run assets -- 2027-wrist-spin`.
The source is a small extract from [Nipun Lakshan's dataset, version 1](https://doi.org/10.17632/dh2997483c.1), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). In the Good sheet, use Ball IDs 39, 45 and 49. For each take, keep frames BR − 39 through BR + 31 inclusive at 100 Hz. Record the frame numbers for BFC, FFC and BR. Subtract each shoulder from its elbow and each elbow from its wrist in XYZ order, right arm first, then left. Round the differences to millimetres. No missing markers are filled.

The fitter uses a three-sample symmetric filter, aligns BR with the leg-spin release marker and eases into the measured swing from the rig's gather. A chest-space limit keeps the lowered elbows clear. Only the four arm segments are measured. Finger grip, hand rotation, lower body and release come from the existing clip. The foot events are retained for reference, not used to move the simulation clock.

## Clips captured from video

`lab/capture.html` (run `npm run dev`) turns a video of a person into pose landmarks in `assets/src/capture/<name>.json`. `node tools/assets/retarget-capture.ts <name> --level` turns those into `assets/src/clips/capture-<name>.glb`. Then build as above. The landmark file is the source of the clip and is committed; the video is not. See `docs/decisions/0003-animation-source.md` for what this can and cannot capture.

Build the four hairstyle meshes by passing the MakeHuman CC0 system pack’s extracted `hair/` directory to `tools/assets/fit-player-hair.ts`. Fit the gesture tracks with `node tools/assets/fit-player-reactions.ts UAL2_Standard.glb UAL1_Standard.glb`. Run `npm run assets` after fitting.

## Beyond the stadium

Run `node tools/assets/make-special-grounds.ts` to author all six source GLBs, or add one key such as `offshore`. Build a single runtime copy with `npm run assets -- venue-offshore`. Lagaan's fallow fields and dry channel are built in `grounds-local.ts`, with shade trees in `village-grove.ts`. The scorer's `assets/src/ground/village-scorer.json` uses centimetres. Each row specifies height, the two radii, optional horizontal and depth offsets and a fold tilt. Flat panels use four points.

For Lagaan, `village-scorer.ts` and `village-people.ts` bake one placard holder and the villagers into the ground. Their positions come from `stadiumSeats('lagaan', false)`. The two triangles named `slate` carry a chalk texture updated by the confirmed match score. Check `npm run capture -- --scenario 2027-village-score` for a real six and the next delivery. Use `tools/assets/grounds-local.ts` for the village and street, `grounds-sea.ts` for coastal scenery and `make-special-grounds.ts` for the roof deck, dome and shared boundary. The offline helpers in `grounds-shapes.ts` use metres from the centre of the ground and export vertex colours for one static material. The score, LED, sea and lamp surfaces stay separate.

Use `npm run capture -- --scenario venue-lagaan --scenario venue-rooftop --scenario venue-dome --scenario venue-offshore --scenario venue-beach --scenario venue-gully` to inspect the opening camera and both ends. In a real match also check the skip button, reduced motion, the fielding circle, the sky behind the ball and any contact with the displayed rope. Buildings outside the rope are scenery. In Aurora Dome a roof deflection stays in play.

The 2027 match uses white leather with a contrasting stitched seam to keep the ball readable against the indoor roof. Regenerate it with `node tools/assets/make-sample.ts --white` and `npm run assets -- white-ball`. The default sample and retro loader retain red leather.
