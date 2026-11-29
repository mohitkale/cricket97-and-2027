# Cricket 1997 · Alder Oval

Proposed visual direction for [issue #41](https://github.com/mohitkale/cricket97-and-2027/issues/41), ready for owner review.

Use hard-edged faces, flat kit colours and warm late-afternoon light. Alder Oval has a broad sight screen and a low concrete terrace with a flat crowd texture. The straw square stands apart from olive grass. Ink-blue panels, ivory lettering and amber focus states keep the score, menus and timing prompts readable against the field. Teal and terracotta distinguish the two fictional teams.

| Area | Production target |
| --- | --- |
| Image | A 320 × 240 WebGL2 viewport in the optional 4:3 mode. Nearest-neighbour enlargement, with integer scaling where it fits. Wider layouts extend the same framing. Use flat vertex light and short-distance haze. |
| Palette | A 32-colour master palette. Ink `#17273A`, ivory `#F2E5BE`, amber `#FFCB71`, olive `#66834C`, straw `#CDB079`, teal `#286787`, and terracotta `#D8754B` are the main swatches. Player colours keep their contrast in shade. |
| Geometry | Aim for 500 triangles per player body on the shared skeleton. Keep the phone view under 40,000 visible triangles and 60 draw calls. Reuse authored actions and display their poses at 15 Hz while simulation and input stay on the shared game clock. |
| Textures | 64 × 64 kit atlas, 128 × 64 repeating crowd strip, and 128 × 128 ground atlas. Keep pitch lines and the red ball crisp at native resolution. |
| Type and HUD | Project-authored 5 × 7 bitmap letters and digits, CC0. Put the score and overs in a navy strip. Use an on-demand over panel for batter scores and the six ball outcomes. Keep full-scale focus and touch targets in the DOM. |
| Camera and menus | Start behind the bowler with both wickets readable. Widen after contact using the shared ball events. Reuse M4's Quick Play, setup, practice and settings flow with the 1997 theme and the shared match engine. |

## Original mock frames

- [Batting view](1997-art/batting.png) · behind the bowler with a low terrace and an unobstructed sight screen.
- [Scoreboard overlay](1997-art/scoreboard.png) · end-of-over card with six results in sequence.
- [Main menu](1997-art/menu.png) · Quick Play leads the focus order beside the match scene.

The team names, layout, artwork and bitmap glyphs were authored for this project. The references are 320 × 240 compositions exported at 3×. Regenerate them from the repository root with `node docs/1997-art/render-mockups.mjs`. Renderer fidelity and phone performance are acceptance checks for #42.
