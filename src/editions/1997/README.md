# Cricket 1997

Choose **1997 Edition** in the edition picker or open `/play/?edition=1997&quick=1`. The route uses the shared deliveries, batting, fielding, running, scoring and input. The existing 2027 route uses its established renderer.

The 1997 view renders at 240 physical lines with nearest-neighbour enlargement. Kit colours are vertex-lit, shadows and sky effects are removed, and skinned poses step at 15 Hz while release and bat contact retain their precise poses. The 513-triangle body uses the shared skeleton and equipment sockets. Rebuild it with `node tools/assets/make-retro-body.ts` and `npm run assets -- 1997-shared-body`.

The `1997-renderer` capture exercises the live first ball at a 320 × 240 internal resolution. Desktop Chromium checks at 640 × 480, 390 × 844 and 844 × 390 saw at most 54 draw calls and 15,322 triangles through a lofted six. The phone budget also requires a measurement on a physical phone. Alder Oval's ground, crowd and scoreboard are tracked in #43.

The original mono audio sprite contains a short pulse-wave theme, downsampled crowd and effects, and 81 original commentary lines synthesized in one dry voice. Audio starts on the first trusted action. Commentary uses the shared outcome queue and ducks the crowd and theme. Rebuild the sprite with `node tools/assets/make-retro-audio.ts` using eSpeak NG and FFmpeg. It reads the existing `cricket-fx.wav`, rebuilt with `node tools/assets/make-cricket-audio.ts`.
