# Experimental 1997 renderer

The edition picker opens the original 1997 game at `/legacy/?era=97`. The shared-engine version below is deferred. In the development server, open `/?edition=1997&preview=1997#match-setup` to review it.

The development preview can set up a 5-, 10-, 20- or 50-over match under the 1997 one-day rules. Set Picture to **4:3 with borders** to play at a 320 × 240 internal resolution. Casual and Classic provide wider contact windows. The edition uses the shared deliveries, batting, fielding, running, scoring and input.

The 1997 view renders at 240 physical lines with nearest-neighbour enlargement. Kit colours are vertex-lit, shadows and sky effects are removed, and skinned poses step at 15 Hz while release and bat contact retain their precise poses. The 513-triangle body uses the shared skeleton and equipment sockets. Rebuild it with `node tools/assets/make-retro-body.ts` and `npm run assets -- 1997-shared-body`.

The `1997-renderer` capture exercises the live first ball at a 320 × 240 internal resolution. The 640 × 480 desktop Chromium capture peaked at 48 draw calls and 14,120 triangles during the lofted drive. The owner reported smooth play on an iPhone 12 Pro Max and approved #42 with frame rate unmeasured. Alder Oval's ground, crowd and scoreboard are tracked in #43.

The 1997 soundtrack includes an original pulse-wave theme, a lo-fi crowd bed and effects, and 81 original lines delivered by one offline synthesised voice. The score results choose the lines through the shared commentary engine. Rebuild the sprite with `node tools/assets/make-retro-audio.ts` using eSpeak NG and FFmpeg.
