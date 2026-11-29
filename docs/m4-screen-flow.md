# M4 screen flow

The pitch fills the viewport. Menus float over it in one centered panel. In short landscape layouts, the heading and controls sit side by side. The live HUD keeps the score at the top and the main action near the bottom, inside the device safe area.

| Screen | Layout and primary action |
| --- | --- |
| Home | Quick Play is the largest action. Match setup, settings and practice sit below it. |
| Quick Play | Show the actual pitch as it loads. Start batting begins a two-over innings. |
| Edition | Choose 2027 or 1997, preview the theme, then continue. |
| Match setup | Teams, Male/Female/Mixed and overs stay in view. Continue to toss. |
| Toss | Show the toss decision. Start innings after the choice of batting or bowling. |
| HUD | Show score, overs and striker at the top. Place the batting or bowling action at the bottom. |
| Pause | Show the score over the frozen pitch. Resume returns to the same moment. |
| Innings break | Show first-innings score and chase target. Start the second innings. |
| Result | Show each score and the result. Play again returns to the starting flow. |
| Settings | Group assist, camera, sound and replay preferences. Done returns to the previous screen. |

The shared screen tokens live in `src/ui/theme.css`. Both editions use 48 px targets, common spacing and type sizes. The 2027 theme uses green accents and a system sans serif. The 1997 theme uses amber, a monospaced face and tighter corners.

Quick Play and practice use the same 2027 pitch, stadium, players, umpire equipment, positions and delivery code. Quick Play at `/play/?quick=1` starts a two-over innings and adds pause and result screens. The edition picker links to the existing edition setup until #36, and full toss-to-result match flow and save/resume are tracked in #37.
