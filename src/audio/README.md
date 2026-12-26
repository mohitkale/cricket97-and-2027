# src/audio

In the last twelve balls of a 2027 chase the caption adds the runs required and legal balls remaining after the decision. The extra text is visual and uses the existing recorded line for the play. Phrase selection checks the last three calls as well as line IDs. The crowd can rise again on the next ball, but the music sting has 24 seconds of audio time between starts. Mute, pause and hidden-page settings still apply.

The shared Web Audio mixer has effects, crowd, commentary and music buses. Commentary ducks the crowd and music until all active lines end. The game opens audio after a trusted input, pauses the graph while hidden or in a pause dialog, and stops its sources when an innings ends.

The CC0 starter sprite combines bat contact, pitch impact, stump impact and stereo crowd ambience. Rebuild it with `node tools/assets/make-cricket-audio.ts` after editing `assets/src/audio/cricket-fx.json`. The live pitch schedules bat contact against the audio device clock using the predicted impact time. It cancels the pending sound on pause and plays pitch and stump sounds as their events occur.

## Commentary authoring

The line bank in `commentary-lines.json` groups short, original lines by cricket outcome. Use a bank specific to an event only when the sentence is true of every outcome in that group. The regular bank supplies context-neutral alternatives when many balls in a row have the same outcome. Keep at least 31 regular lines available so the 30-ball exclusion works even during a long run of dot balls.

Use `{batter}` and `{bowler}` for name segments and `{runs}`, `{ball}` and `{score}` for number segments. `{result}` inserts the outcome phrase. The engine returns these segments in reading order for voice packs and displays their joined text as a live caption. Edition voice assets are supplied separately. Verify event timing against the rope-crossing timestamp, including when another caption is already visible.

A wide that reaches the rope uses the existing wide recording. The live cue and caption show the total from the umpire’s ruling. The capture `2027-five-wides` checks that a wide plus a boundary adds five extras and leaves the ball count unchanged.

## Stadium and music

Cricket 2027 plays a stereo field recording of a cricket crowd. A high or
deep ball lifts the bed towards the nearest section while the ball is live.
The mix settles on a save. Applause and cheers wait for the boundary or a
confirmed wicket, then return to centre. Commentary ducks these layers. Pad
impacts trigger a gasp. The menu theme follows the Sound setting.

The effects bus adds short stereo reflections to bat, pitch, stump and
appeal sounds. The dry signal stays in sync with the picture. Open grounds
have a quieter crowd, a big bowl has stronger reflections, and the indoor
profile adds a closer return from above. These are designed acoustic
profiles. The same venue and audio sample rate give the same impulse
response. The room disconnects at match end. Music and commentary bypass
the room. The practice oval and 1997 edition keep their own mixes.

Run `node tools/assets/make-stadium-crowd.ts` to rebuild the crowd and commentary MP3s and crowd timings. The new Sound recordings are in `assets/src/audio/terrace.flac` and `match-calls.flac`. Village and street matches play small groups at the rope without the stadium sting. Large venues alternate reactions to confirmed decisions.

Cricket 2027 uses one lead voice across 34 English ball calls. The second session continues the original recording. When a repeat would be too close, the caption carries the result over the crowd. The opening lineups, over changes and closing announcements use the separate roster announcer. At a wicket, the commentator calls the decision and the incoming name appears on screen.

The stadium track blends grandstand conversation into the continuous murmur. Five overlapping takes from two performers form the group appeal. It plays from the preloaded stadium buffer, with the same chorus in `team-appeal.mp3` if the bed is unavailable.

## 2027 commentary voices

The original script under `assets/src/audio/broadcast-script.json` provides
576 context lines across play-by-play and analyst roles. The corresponding
MP3 sprite files are loaded on demand. Both voices cover the default player
names, and captions use the registered text even when audio is off.

See [decision 0004](../../docs/decisions/0004-commentary-voices.md) for sources
and licence. With Piper 1.8 and FFmpeg installed, rebuild the clips and indices
with `node tools/assets/make-broadcast-voices.ts /path/to/en_GB-vctk-medium.onnx`.
Keep the pinned model configuration next to the model file.
