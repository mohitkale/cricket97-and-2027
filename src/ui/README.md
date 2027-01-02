# src/ui

Menus, match setup, tutorial, settings. DOM laid over a full-bleed canvas.

The edition picker opens the original Retro Edition at `/legacy/?era=97`. Cricket 2027
setup opens the live `/play/` route. Choose a roster mode, teams, overs, venue,
lighting and difficulty. For international squads, the first eleven play and
the last two are reserves. Team NGP and Team Champaneer each use one XI across
all player modes. The Mitti Cup hides the unused mode selector and tracks
each side's sixes in the overview. Names, ratings and batting order can be saved in the
browser or imported and exported as JSON. An XI includes a keeper and at
least five bowlers. A mixed international XI includes male and female players.

In Cricket 2027, open **Edit teams and batting order** and choose a skin tone
for each player. **Save team** retains the choice with that shirt for future
matches. **Default** removes the override. Existing roster JSON works without
the optional `tone` field, and a match already in progress keeps its starting XI.

Quick Play from the home screen starts a two-over batting innings. In a custom
Cricket 2027 match, call the toss and choose what to do if you win. After
**Flip coin**, the match start dialog shows the coin face, the winning team
and whether you bat or bowl first. Choose **Match controls and settings** to
review the controls, or press Enter or tap the start button to continue.
The result stays visible until you start, including with reduced motion.

Custom matches switch between batting and bowling at the innings break and
show the scorecards and result. The match is saved after each completed ball.
**Resume match** on the home screen skips the toss. The original 1997 game
stays on its original route.

Quick Play, **Play match** and **Practise batting** share the 2027 shot buttons,
aim ring and keyboard shortcuts. The feed defaults to Mixed attack in Quick
Play and practice. New full matches use Match tactics and show innings context
such as the target or a free hit. **Field positions** is available when bowling
in a match. Open Pause to switch practice roles or return to Match setup.

On landscape phones and short windows the score sits above the timing cue.
The ring and shot buttons stay in opposite corners. Compare `2027-hud-quick`
and `2027-hud-match` after rotation and `2027-keys-quick`, `2027-keys-match`
and `2027-keys-practice` on the keyboard.

The optional first-over guide runs three batting balls followed by three
bowling balls. It uses the same controls, assist modes and scoring as practice.
