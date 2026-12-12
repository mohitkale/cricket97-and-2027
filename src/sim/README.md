# src/sim

The cricket simulation. Pure TypeScript: no three.js, no DOM, no timers, no `Date.now()`, no `Math.random()`. Imports nothing outside this folder. Deterministic for a given seed and input log. Enforced by `src/architecture.test.ts`.

Modules planned: clock, prng, ball, contact, agents, fielding, running, rules, ai, match, events.

Relative imports inside `sim` end in `.ts` so the same files run under plain Node (`node file.ts`) for headless matches and tools.

Floating point: use only `+ - * /` and `Math.sqrt` in code that affects match state. `Math.sin`, `Math.pow`, `Math.hypot` and similar are not guaranteed to give the same bits in every browser; see `docs/decisions/0001-physics.md`.

## Ground conditions

The pitch and the surrounding surface are separate choices. Pass a ground profile to `groundEnvironment` or the headless match setup to replay a venue. `sand`, `dust`, `deck` and `paving` use tuned resistance and rebound values outside the prepared strip. The standard profile keeps mown grass.

For `dome`, the inner panels follow the height in `ball/dome.ts` around the pitch midpoint. The integrator sweeps the ball centre against the radius-offset surface, applies a damped normal impulse and friction with spin, then integrates the remainder of the tick. The normal restitution of 0.48 and friction coefficient of 0.18 are game tuning. The venue's house rule allows a catch after a roof strike. Only the actual flight publishes a roof event. The fielding probe uses the same geometry, and fielders update their pursuit at contact. The capture `2027-dome-rebound` shows a live strike before the rope.
