# src/audio

The shared Web Audio mixer has effects, crowd, commentary and music buses. Commentary ducks the crowd and music until all active lines end. The game opens audio after a trusted input, pauses the graph while hidden or in a pause dialog, and stops its sources when an innings ends.

The CC0 starter sprite combines bat contact, pitch impact, stump impact and stereo crowd ambience. Rebuild it with `node tools/assets/make-cricket-audio.ts` after editing `assets/src/audio/cricket-fx.json`. The 2027 live pitch plays those transients when its simulation clock crosses the corresponding contact timestamps.
