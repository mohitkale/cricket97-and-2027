# src/audio

The shared Web Audio mixer has effects, crowd, commentary and music buses. Commentary ducks the crowd and music until all active lines end. The game opens audio after a trusted input, pauses the graph while hidden or in a pause dialog, and stops its sources when an innings ends.

The CC0 starter sprite combines bat contact, pitch impact, stump impact and stereo crowd ambience. Rebuild it with `node tools/assets/make-cricket-audio.ts` after editing `assets/src/audio/cricket-fx.json`. The live pitch schedules bat contact against the audio device clock using the predicted impact time. It cancels the pending sound on pause and plays pitch and stump sounds as their events occur.

## Commentary authoring

The line bank in `commentary-lines.json` groups short, original lines by cricket outcome. Use a bank specific to an event only when the sentence is true of every outcome in that group. The regular bank supplies context-neutral alternatives when many balls in a row have the same outcome. Keep at least 31 regular lines available so the 30-ball exclusion works even during a long run of dot balls.

Use `{batter}` and `{bowler}` for name segments and `{runs}`, `{ball}` and `{score}` for number segments. `{result}` inserts the outcome phrase. The engine returns these segments in reading order for voice packs and displays their joined text as a live caption. Edition voice assets are supplied separately. Verify event timing against the rope-crossing timestamp, including when another caption is already visible.

## Stadium and music

Cricket 2027 mixes a base crowd, a higher swell and a wordless chant in stereo.
Boundaries and wickets feed the same excitement as the stadium cards, with a
pan bias towards the side celebrating. Pad impacts trigger a gasp. Big plays
add an original sting. The menu theme starts after an interaction and follows
the Sound setting.

Run `node tools/assets/make-stadium-sound.ts` to rebuild the two CC0 audio files.
The loop unit check compares each join against adjacent samples. A Chromium
OfflineAudioContext rendered the full ten-minute stereo mix with continuous
signal and a worst join smaller than 2.35 times its surrounding sample change.

## 2027 commentary voices

The original script under `assets/src/audio/broadcast-script.json` provides
576 context lines across play-by-play and analyst roles. The corresponding
MP3 sprite files are loaded on demand. Both voices cover the default player
names, and captions use the registered text even when audio is off.

See [decision 0004](../../docs/decisions/0004-commentary-voices.md) for sources
and licence. With Piper 1.8 and FFmpeg installed, rebuild the clips and indices
with `node tools/assets/make-broadcast-voices.ts /path/to/en_GB-vctk-medium.onnx`.
Keep the pinned model configuration next to the model file.
