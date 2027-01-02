# v1.0 browser QA

The release checks cover the preserved Retro Edition entry point and Cricket 2027’s normal match setup. Each scripted match used two overs per side and reached its final scorecard after batting and bowling. The scripts exercised the first controls and checked portrait, landscape and desktop layout. During the long portions they advanced the browser clock and suppressed some rendering calls. These playthroughs establish match completion and browser compatibility for the tested configurations. They provide no frame-rate benchmark.

| Browser or engine | Retro Edition | Cricket 2027 |
| --- | --- | --- |
| Chrome 158.0.8127.107, macOS | Both innings and final result passed | Both innings and final result passed |
| Firefox 159.0, Playwright build on macOS | Both innings and final result passed | Both innings and final result passed |
| WebKit 27.2, Playwright build on macOS | Both innings and final result passed | Both innings and final result passed |
| Safari 27.0, macOS | Covered by the desktop WebKit run. Native Safari’s automation session did not open on this host. | Same coverage |
| Edge 158.0.4370.45, macOS | Both innings and final result passed | Both innings and final result passed |
| Safari for iOS | Owner verification | Owner verification |
| Chrome for Android | Owner verification | Owner verification |

The desktop runs above finished on 3 December 2026. Edge passed after switching the test harness to software rendering and keyboard control activation.

The owner confirmed the requested device verification and authorized release preparation. The iPhone 12 Pro Max was identified in an earlier review of the Retro Edition. The mobile browser versions and Android device model were not supplied. Results marked owner verification are sign-off records rather than automated captures.

The 2027 release candidate also passed a Chromium playback check for the score strip at release, left-arrow off-side contact after a simulated slow frame, and pause/resume. The actual leftward ball motion was checked both before and after the first over. The start and pause controls were checked at desktop and phone viewport widths.

Run `npm run check` for code, asset and budget checks and `npm run determinism` for identical simulation outputs across Node, Chromium, Firefox and WebKit. See the [earlier M8 baseline](m8-browser-qa.md) for the five-over Chromium runs. Report any new browser failures through the [play feedback form](https://github.com/mohitkale/cricket97-and-2027/issues/new?template=bug.yml).
