# M8 browser QA

Tested the production build at `a65162b` in Chromium headless
158.0.8127.18 on macOS 26.7.3 (x86_64), using Playwright. The 2027
test used the Performance graphics tier. The phone-sized browser
contexts emulated touch.

| Layout | CSS viewport |
| --- | --- |
| Phone portrait | 390 × 844 |
| Phone landscape | 844 × 390 |
| Desktop | 1280 × 800 |

## Layout and input

Both editions loaded from their normal entry points and accepted touch input
for match setup. At `a65162b`, the lobby opened 2027 at `/play/` and 1997
at `/legacy/?era=97`. The pitch canvas stayed within the horizontal viewport
through portrait, landscape, desktop, and a return to portrait. Neither
document showed horizontal overflow at those sizes.

## Five-over matches

Each run selected five overs per side through the match setup. After the
layout and first-control checks, the scripts advanced the browser clock
and used game controls to progress through deliveries. Draw calls were
suppressed during some scripted gameplay steps.

| Edition | Playthrough |
| --- | --- |
| 1997 | India made 3/1 in 5.0 overs. Australia reached 4/0 in 0.1 overs and won by ten wickets. Both innings appeared in the final scorecard. |
| 2027 | India made 38/3 in 5.0 overs. Australia reached 39/0 in 3.3 overs and won by ten wickets. The match result showed the winning margin. |

## Owner review

The owner confirmed verification on 3 December 2026 and approved closing
issue #60 under its browser-only scope. The scripted run above covers one
browser engine. Physical device benchmarking is deferred. Handset frame
pacing, safe-area insets, thermal behaviour, and browser gesture conflicts
require separate evidence.
