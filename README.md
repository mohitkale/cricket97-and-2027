# Cricket: Then. Now. Always.

A free browser cricket game with two editions and fictional squads. Play on the [match lobby](https://mohitkale.github.io/cricket97-and-2027/) or open either edition directly.

| Edition | Play | Watch |
| --- | --- | --- |
| Cricket ’97 | [Start a classic match](https://mohitkale.github.io/cricket97-and-2027/legacy/?era=97) | [Gameplay clip](docs/media/cricket-1997.webm) |
| Cricket 2027 | [Quick Play](https://mohitkale.github.io/cricket97-and-2027/play/?quick=1) | [Gameplay clip](docs/media/cricket-2027.webm) |

Choose **Set up match** for two innings or **Quick Play** for a short batting session in Cricket 2027. Use **Practice batting or bowling** to try different deliveries and **Learn to play** for guided controls.

In **Set up match → Fixture**, try India v New Zealand in Dharamshala by day or India v Australia in Ahmedabad under lights. You can edit the teams, overs, surface and time before the toss. **Settings → Cheerleader camera · Cricket 2027 → Off** keeps the camera on the field during the walk back. The start and pause menus also save this choice. Reduced motion always skips these cuts.

### Play the Mitti Cup

Choose **Team NGP v Team Champaneer · Mitti Cup** under **Fixture**, or add `?fixture=mitti#match-setup` to the game URL. The innings break and result show a separate sixes tally, including super overs. Runs and wickets still decide the match.

Either side can suggest a home ground. Team NGP selects VCA Sadar in Nagpur. Team Champaneer selects Lagaan Ground and takes priority when both clubs play. Pick another venue, pitch or time before the toss to override the suggestion.

Each club has one editable XI. Change the batting order and the outfits follow the players. Look for Mohit's sunglasses in the field and Jigar's turban when he takes off his batting helmet.

## Controls

| Action | Cricket ’97 | Cricket 2027 |
| --- | --- | --- |
| Bat | Swing on **HIT NOW**. Use the arrows, Space for a sweep, or **1–5** for specialist shots. | Swing on **Play now**. Combine arrows for diagonals, add Space to loft, or press Shift+Up to advance and loft. Shift+Down plays straight behind. Down alone defends. |
| Bat on touch | Use the on-screen shot and power controls. | Tap the left ring to play, or drag to steer. Up is straight past the bowler. Tap **Loft** to lift a queued shot or **Undo** in the centre to clear it. You can still use the shot buttons and pitch swipes. |
| Bowl | Left, Down and Right choose full, good or short length. **Q**, **E** and **F** choose a yorker, bouncer or full toss. | Aim with arrows or by dragging on the pitch. Use Space or the on-screen button to start and release from the timing meter. |
| Bowl on touch | Choose a length and delivery with the on-screen controls. | Tap or drag on the pitch, or use the four aim buttons. Tap **Bowl** in Casual. In Classic or Pro, start the meter and tap **Release ball** in the green zone. |
| Run | Use **R** or the on-screen run control. Down can turn the batters back early in the run. | Up calls a run after contact, Down holds or turns back, and Shift+Down stops at the next crease. The on-screen controls show the same choices. |

In a new Cricket 2027 match, tap **Push** or press **Shift+Enter** on **Play now** to guide a softer drive into a gap. Check the field before calling a run. The bowler and infield can still cut it off.

Cricket 2027 shows specialist shot keys in the start and pause dialogs and run controls in the running panel. Right Arrow skips a broadcast intro or outro, and Escape pauses play. Use **Settings → Keyboard controls** to remap keys. Sound begins after a game interaction.

An arrow plus **Z + Space** or **M + Space** requests a directed specialist loft. The batter adjusts the stroke if the delivery is at a different height or line. Open **Match stats** between balls for batting average, strike rate and bowling economy.

## Beyond the stadium

In Cricket 2027, choose **Set up match → Venue → Beyond the stadium**. Each ground suggests a pitch and time of day. Edit either before the toss. The skippable opening shot shows the setting during the usual introduction. Reduced motion skips that flyover and holds the sea and weather still.

| Venue | Opening conditions | Look for |
| --- | --- | --- |
| Lagaan Ground | Dry, day | A drought-hit farming village with cracked clay, patches of grass and a hand-held score slate |
| Skyline XI · Rooftop | Hard, night | A high-rise playing deck, neighbouring helipads and a lit skyline |
| Aurora Dome | Green, night | An enclosed, ribbed roof with rings of floodlights |
| Ocean Float | Hard, day | A floating deck, lighthouse, yachts and a bridge at the opposite end |
| Palm Beach | Dry, day | A strip on the sand between surf and palm huts |
| Gully Cricket · India | Hard, day | A paved neighbourhood square with balconies, laundry and rickshaws |
| Himalayan Snow Bowl | Hard, day | Snow flurries, fir woods and high peaks |
| Winter Lantern Oval | Hard, night | Timber lodges and glowing windows among snowy pines |
| Thar Desert Fort | Dry, dusk | Sandstone battlements above rolling dunes |
| Monsoon Rain Park | Green, day | Slanting rain, hillside terraces and a slower outfield |
| Windmill Ridge | Green, day | Hilltop turbines and a 6 m/s crosswind |
| Thunderstorm Valley | Green, night | Storm banks, rain, forked lightning and a 5 m/s crosswind |
| Tornado Alley | Hard, dusk | A distant funnel cloud and an 8 m/s crosswind |
| Bijli Nights | Hard, night | Electric forks above a neon city skyline |
| Charminar · Hyderabad | Dry, dusk | Four minarets above the bazaar |
| Taj Mahal · Agra | Green, day | Marble arches, a reflecting pool and cypress gardens |
| La La Land | Hard, dusk | Striped balloons, floating gardens and rainbow arches |

The grounds are original settings with 62–65 m boundaries. The landmark grounds are imaginary playing fields. Lightning stays steady. Wind builds above 3 m, reaching full strength at 12 m. High catches and replays use the same wind as the shot. The selected pitch controls bounce on the strip. Away from the strip, sand slows ground shots, paving gives them extra carry and the rooftop and floating deck play quicker than grass. The gully match uses a full-size square to fit both XIs. Water and buildings beyond the rope are scenery.

Aurora Dome uses a house rule. A loft that hits the roof stays live. The deflection can be caught before the first ground bounce, and the usual boundary checks still apply. Try a full loft with a powerful batter and watch the roof on the aerial replay.

At Lagaan Ground, villagers gather at the rope. A scorer in a white dhoti shows the batting team, runs, wickets and overs. With Auto next enabled, look for him during the walk back after boundaries, wickets and completed overs. **Scorer camera** in Pause controls these cuts separately from the cheerleader setting. Reduced motion skips them. The regular controls and accessible score stay available during play.

For a direct link, add `?ground=lagaan#match-setup` to the site root. Other keys are `rooftop`, `dome`, `offshore`, `beach` and `gully`.

## Run locally and open the lab

Install Node 24, then run these commands in the repository.

```sh
npm ci
npm run dev
```

Open [the local game](http://localhost:5173/) and choose either edition. In the same development server, open [the lab](http://localhost:5173/lab/) to pick a scene, or [the asset sample](http://localhost:5173/lab/?scene=asset-sample) to try its playback controls.

Run `npm run check` for lint, type checking, tests, the production build and size budgets. To play the production build locally, stop the development server, then run `npm run build` and `npm run preview`. Open the address it prints. On a supported browser, play each edition online once so its files can be saved for offline play.

## Contribute and report problems

- [Report a bug or share play feedback](https://github.com/mohitkale/cricket97-and-2027/issues/new?template=bug.yml).
- [Read the contributor guide](CONTRIBUTING.md) for rosters, commentary, animation clips and starter tasks.
- [See how the two editions are built](docs/ARCHITECTURE.md) and [read the browser QA notes](docs/qa/m9-browser-qa.md).
- [Read the Cricket 2027 realism review, measurements and next playtests](docs/2027-realism.md).
- [View the asset credits and licences](ASSETS.md), [read the code licence](LICENSE), and [read how the game handles data](PRIVACY.md).
