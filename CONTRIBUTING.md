# Contributing

Thanks for helping. People and coding agents follow the same rules, which live in [AGENTS.md](AGENTS.md). The plan is in [docs/PLAN.md](docs/PLAN.md) and the task list is the issues, grouped by milestone.

## Flow

1. Pick an issue labelled `status:ready` in the earliest open milestone and comment that you are taking it.
2. Branch from `main` as `feat/<issue>-<slug>` (or `fix/`, `chore/`, `docs/`, `asset/`).
3. Open a pull request titled in Conventional Commits style, with `Closes #<issue>`. Fill in the template.
4. The `ci` check must pass. Pull requests are squash-merged; the branch is deleted on merge.

`main` cannot be pushed to directly, force-pushed or deleted.

## Labels

- `type:*` what kind of work, `area:*` which part of the game, `edition:*` which edition.
- `status:ready` can be started now. `status:blocked` waits on a dependency or a decision. `status:triage` is new and unsorted.
- `gate:owner-feel` and `gate:owner-look` are closed by the maintainer after playing a preview build.
- `human-only` needs a person (decisions, recordings, real devices).

## Assets

Only CC0 or CC BY 4.0 material, or work you made yourself and release under one of those. Record every file in `ASSETS.md`. No real players, sponsors, broadcast footage or content from other games.

Follow the [README](README.md) to run the game and the lab.

## Rosters

Players can edit the Cricket 2027 squad from **Set up match**. Roster overrides and saved matches live in the current browser. To change the built-in squads, update the fictional names and strengths in [the roster module](src/game/match-setup.ts). Keep each country’s 13 player IDs distinct and ratings between 0 and 100. The game selects an XI from that squad. Check the new squad in the setup and toss screens, and update the spoken-name list if the broadcast pack should announce a new name. The preserved Cricket ’97 roster data lives in [the legacy era module](legacy/src/eras.js).

## Commentary

- For Cricket 2027, use [the broadcast script](assets/src/audio/broadcast-script.json) and [spoken names](assets/src/audio/broadcast-names.json). Keep event IDs and placeholders in sync with [the catalogue](src/audio/broadcast-voices.ts). Rebuild with `node tools/assets/make-broadcast-voices.ts /path/to/en_GB-vctk-medium.onnx`. This requires Piper, its model configuration, and FFmpeg. Check the regenerated timing files and matching clips under `public/assets/audio/`.
- For the original Cricket ’97, edit [the recorded line list](assets/src/audio/legacy-commentary.json) and preserve the association between the displayed line and its clip name. Rebuild with `node tools/assets/make-legacy-commentary.ts` using eSpeak NG and FFmpeg.
- Use fictional commentary, check captions and sound muting in a match, and document source or output changes in [ASSETS.md](ASSETS.md).

## Animation clips

Start from the [asset pipeline](assets/README.md) and [shared skeleton](docs/skeleton.md). Put the glTF source under `assets/src/clips/`, use the shared bone names, and preserve event markers such as release, contact and catch. Use `npm run assets -- <name>` for the matching runtime build. Check the authored motion at normal and quarter speed in the lab, then check contact alignment in an integrated scenario. Record both source and runtime files in [ASSETS.md](ASSETS.md).

## Starter tasks

These are starter ideas for future contributors. Check for an existing issue before opening one.

| Task | Where to start | Verification |
| --- | --- | --- |
| Check the keyboard-only path into a saved match | `src/main.ts` and `src/platform/actions.ts` | Start, pause, resume, and return to the lobby with a keyboard. Record any lost focus or unclear control label. |
| Improve a short commentary caption | `assets/src/audio/broadcast-script.json` | Rebuild the clip, then capture a delivery that triggers the line. |
| Add a lab view of an existing movement clip | `src/lab/scenes/` and `tools/capture/scenarios.ts` | Show the authored clip at normal and quarter speed without changing live gameplay. |
