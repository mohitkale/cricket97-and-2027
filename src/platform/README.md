# src/platform

Input (keyboard, touch, gamepad), storage, PWA, device tier detection.

`batting-input.ts` turns keys and canvas gestures into the same shot commands. In `/play/`, the left, up and right arrows drive, down defends, and Space lofts. A tap defends on touch. A swipe chooses the direction and a longer swipe lofts. The practice gives timing feedback after each ball and uses the selected assist mode for the cue and simulation.

The live pitch consumes named actions. Change keyboard bindings under **Settings → Keyboard controls**. Tab and the focused control's native activation keys remain available for menus.
The live shot labels and shortcut announcements reflect the saved bindings.

An arrow plays on the key press. Combine two directions for a diagonal drive
or a shot behind square, and use Shift + Down for a shot straight behind.
A direction can be held or pressed with Space or a named shot key to place
that stroke. The live cue marks the timing window. The start and pause dialog
shows the bindings and available match options.

On a standard gamepad, the D-pad or left stick aims and chooses a shot direction. A starts play, plays a straight shot or releases the ball. X lofts, Y calls or cancels a run, Start pauses Quick Play, and B goes back or closes a dialog. The bumpers move focus between the game's controls. Open menus use the D-pad to move focus and A to activate. While a menu select has focus, Left and Right cycle its options.

Touch uses the same batting and bowling commands through the pitch and visible buttons. On a phone, tap anywhere on the ring to play towards that part of the field. Drag to refine a queued direction or return to the centre to clear it. The eight arrow buttons offer accessible presets. Up goes past the bowler and down goes behind the striker. The shot follows the same screen direction for either batting hand. The delivery still determines which strokes are playable. Tap Loft, Pull or Push to apply it to the queued direction. A drive button replaces that aim. An early tap queues the shot. Casual plays the queued shot at its ideal timing, while Classic and Pro play it at the opening of the timing window. Bat contact gives a short pulse on supported controllers or devices with browser vibration.

During a batting delivery, the gamepad shoulder buttons cycle through shots
and A plays the selected shot. X lofts a straight drive. In menus, directions
and shoulder buttons move focus. During bowling, touch players can drag or nudge
the aim marker and tap a dive after a hit. Casual uses one tap to release, and
Classic and Pro use the timing meter. The next delivery waits for the bowler's input.

For production builds, the game checks for a new service worker on navigation,
when the lobby returns to the foreground or goes online, and once a minute
in a visible lobby. The new build installs a fresh shell before removing the
previous scoped cache. Menus reload on version change. An innings continues
until its next navigation. Offline devices see the last installed version.
Run `node tools/capture/update-check.ts` after a root build to exercise a
release change with a warm HTTP cache, open game and saved score.

Cricket 2027 checks the active WebGL renderer once when Auto would start on the
desktop tier. Intel HD and UHD Graphics start on Balanced based on the UHD 630
laptop measurements in decision 0002 and the December 2026 playtest. The renderer
name stays local. Masked or unsupported adapters retain the initial tier.
If 12 of 16 desktop frame gaps exceed 37 ms, Auto lowers the render scale without
changing tiers. Pauses over 400 ms reset the window. The existing 120-frame
desktop check still handles smaller misses and forced High. Settings and explicit
quality URLs take precedence over hardware detection.
