# Resume a Cricket 2027 match with the keyboard

Use the same browser profile and site address throughout. With a save, press **Tab** twice from the freshly loaded lobby to reach **Resume match**, then **Enter**. Check the score before pressing **Enter** on **Start batting**.

## Make a save and check the empty lobby

1. Open the lobby in a fresh profile. **Tab** should reach **Quick Play**, then **Set up match**. There should be no **Resume match** link.
2. Press **Enter** on **Set up match**. Leave Cricket 2027 selected. Tab to **Continue** (two presses), then press **Enter**. Keep the default two-over India v Australia match. Tab to **Play match** (ten presses) and press **Enter**.
3. Tab to **Flip coin** (two presses) and press **Enter**. For the batting example, India bats first. A live toss can change the starting role. Use the control names if the tab counts differ.
4. Press **Enter** on **Start batting**, then **Right Arrow** to skip the introduction. Leave the first ball. As soon as the score shows one legal ball, press **Escape** to pause before the next delivery.
5. From **Resume match**, press **Tab** three times through sound and cheerleader camera to **Home**, then **Enter**. Leave the save in place.

## Check the next delivery

1. Tab past **Quick Play** to **Resume match**. Press **Enter** and compare the scorecard with the one before leaving. Focus should move to **Start batting**.
2. Press **Enter**. During the run-up, press **Escape**. **Resume match** should have focus. Press **Enter** to continue the same ball. The pitch should regain focus and the legal ball count should still be one.
3. Press **Escape**, **Tab** three times and **Enter** on **Home**. Check that **Resume match** is still in the lobby.

## Observed on macOS

Chromium 158.0.8127.18 at 1100 × 680, on both the local development server and production build at `82181e2`. Playwright sent keyboard input with a controlled clock and a fixed toss for India to bat. The game created the save through normal play. Service workers were blocked for this test.

India started at 0/0. Before leaving and after returning, India were 0/0 at 0.1 of 2 overs, Smriti on strike at 0 (1), Vaibhav 0 (0) and Kim 0/0 (0.1). The next run-up resumed without counting another ball. Each decision had a visible 3 px focus outline, including the lobby link and pause buttons. A lime border marked the active pitch. No step was blocked.

Firefox, Safari, Edge and mobile browsers were not tested on this route.
