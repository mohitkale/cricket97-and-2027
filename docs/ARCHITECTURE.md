# Architecture

The lobby is a Vite entry in `index.html` and `src/main.ts`. The edition selector opens one of two playable entry points.

| Entry point | Runtime |
| --- | --- |
| `/legacy/?era=97` | The original Retro Edition in `legacy/`. Its match logic, Three.js rendering, and supporting modules are preserved together. |
| `/play/` | Cricket 2027. `src/editions/2027/pace-practice.ts` presents practice, Quick Play and two-innings matches over the current simulation. |
| `/lab/` | Development scenes for assets, animation, fielding and deliveries. The capture harness drives those scenes and live pages with a controlled clock. |

## Cricket 2027

- `src/sim/` owns fixed-step ball physics, contact, fielding, running, scoring, AI and seeded randomness. It has no renderer, timer or browser dependency.
- `src/game/` turns player commands into deliveries and match state. It records broadcast data and persists matches in the current browser.
- `src/render/` and `src/anim/` turn the simulation trace into the scene and authored motion. They use real contact events to position the bat, ball and fielders.
- `src/editions/2027/` owns the modern venue assembly, cameras, captions and score strip. `src/ui/` and `src/platform/` cover setup, accessibility, input, settings and the offline worker.
- `src/audio/` plays locally bundled effects, a recorded crowd, and captioned synthetic commentary. `assets/src/` holds sources and `public/assets/` holds runtime outputs.

Use `npm run check` for the normal verification path and `npm run determinism` to compare simulation outcomes across Node, Chromium, Firefox and WebKit. The detailed budgets and roadmap are in [PLAN.md](PLAN.md).
