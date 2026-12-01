# src/platform

Input (keyboard, touch, gamepad), storage, PWA, device tier detection.

`batting-input.ts` turns keys and canvas gestures into the same shot commands. In `/play/`, the left, up and right arrows drive, down defends, and Space lofts a straight drive. A tap defends on touch. A swipe chooses the direction and a longer swipe lofts. The practice gives timing feedback after each ball and uses the selected assist mode for the cue and simulation.

The live pitch consumes named actions. Change keyboard bindings under **Settings → Keyboard controls**. Tab and the focused control's native activation keys remain available for menus.
The live shot labels and shortcut announcements reflect the saved bindings.

An arrow plays on the key press, including when held. Press Up with Left or
Right for a diagonal drive, or combine M with Left, Right or Up to steer the
helicopter. M on its own plays the stock helicopter.
The four labelled arrow buttons also play those shots when selected by touch
or pointer. The match cue follows the timing window of the arrow shots.

On a standard gamepad, the D-pad or left stick aims and chooses a shot direction. A starts play, plays a straight shot or releases the ball. X lofts, Y calls or cancels a run, Start pauses Quick Play, and B goes back or closes a dialog. The bumpers move focus between the game's controls. Open menus use the D-pad to move focus and A to activate. While a menu select has focus, Left and Right cycle its options.

Touch uses the same batting and bowling commands through the pitch and visible buttons. Bat contact gives a short pulse on supported controllers or devices with browser vibration.

During a batting delivery, the gamepad shoulder buttons cycle through shots
and A plays the selected shot. X lofts a straight drive. In menus, directions
and shoulder buttons move focus. During bowling, touch players can drag the
aim marker, release from the timing button, and tap a dive when the ball is hit.
