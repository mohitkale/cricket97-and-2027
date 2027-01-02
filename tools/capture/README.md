# Capture harness

Turns a named scenario into `captures/<name>/sheet.png` (12 frames, deterministic on one machine) and `clip.webm`.

```sh
npx playwright-core install chromium-headless-shell   # once
npm run capture -- --list
npm run capture -- --scenario pitch-plan
```

Two kinds of scenario, both declared in `scenarios.ts`:

- **lab**: a scene from `src/lab/scenes`. The harness calls `renderAt(t)`; fast, and the kind all new work should use.
- **page**: any page, driven under a virtual clock (`virtual-time.ts` replaces time, animation frames, timers and `Math.random`). Used for the prototype under `/legacy/`. Slow, about three minutes each, because every virtual frame renders in software; run these locally, not in CI.

The browser renders with SwiftShader so that WebGL output does not vary from run to run. Sheets from different machines may differ by a few pixels; compare hashes only on the same machine.

## Cold downloads

Run `npm run build` with the default root path, then `node tools/capture/cold-load.ts`. Add `VERBOSE=1` to see each request. The local server gzips text and serves binary files as built. Each run uses a fresh Chromium profile at 844 × 390, waits for offline installation, then opens Quick Play or the Retro Edition and starts a match. The totals include the lobby, background requests and opening audio. They count response bodies and exclude HTTP headers and later deliveries.

The check flags a lobby above 65 kB, game assets fetched on the menu, duplicate model transfers, premature portrait or motion downloads, and either edition exceeding its first-ball budget. Use `npm run offline:check` against a running production preview to exercise the next visit without a network connection.
