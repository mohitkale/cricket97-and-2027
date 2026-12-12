# src/sim

The cricket simulation. Pure TypeScript: no three.js, no DOM, no timers, no `Date.now()`, no `Math.random()`. Imports nothing outside this folder. Deterministic for a given seed and input log. Enforced by `src/architecture.test.ts`.

Modules planned: clock, prng, ball, contact, agents, fielding, running, rules, ai, match, events.

Relative imports inside `sim` end in `.ts` so the same files run under plain Node (`node file.ts`) for headless matches and tools.

Floating point: use only `+ - * /` and `Math.sqrt` in code that affects match state. `Math.sin`, `Math.pow`, `Math.hypot` and similar are not guaranteed to give the same bits in every browser; see `docs/decisions/0001-physics.md`.

## Fielding and running

The fielding planner projects a moving player's velocity along the chase and charges for braking when moving away. Replanning uses the outstanding reaction delay and the earliest legal pickup after a fumble. A manual dive checks the low ball's predicted path on the requested side. The live tick still decides whether the ball reaches the hands.

Throw selection compares the lead over the runner at each wicket, including a transfer or a slower long throw. A manual choice persists through a relay. When a direct hit finds the batter safe, the ball rebounds from the wicket and someone has to collect it. The next-run warning waits for both batters to turn and compares each runner with the throw to their destination.

## Ground conditions

New 2027 matches store the venue's square and straight radii, outfield pace and air drag at the toss. The rope is an ellipse about the pitch centre. Both the forecast and the live ball cross it using the same test. The field editor, 3D rope, wagon wheel and replay continuation use the same saved dimensions. Old saves and the 1997 edition retain a circular 65 m field. The dimensions fit the authored grounds and are gameplay approximations.

The values in `src/game/venues.ts` scale outfield resistance and air drag independently. A faster outfield has less friction and rolling resistance. Lower air drag increases carry. The selected pitch type controls contact on the strip.

The pitch and the surrounding surface are separate choices. Pass a ground profile to `groundEnvironment` or the headless match setup to replay a venue. `sand`, `dust`, `deck` and `paving` use tuned resistance and rebound values outside the prepared strip. The standard profile keeps mown grass.

For `dome`, the inner panels follow the height in `ball/dome.ts` around the pitch midpoint. The integrator sweeps the ball centre against the radius-offset surface, applies a damped normal impulse and friction with spin, then integrates the remainder of the tick. The normal restitution of 0.48 and friction coefficient of 0.18 are game tuning. The venue's house rule allows a catch after a roof strike. Only the actual flight publishes a roof event. The fielding probe uses the same geometry, and fielders update their pursuit at contact. The capture `2027-dome-rebound` shows a live strike before the rope.
