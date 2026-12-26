# src/render

three.js helpers shared by both editions for asset loading, quality tiers and captures.

The broadcast sky uses per-panorama exposure and rolls off bright clouds and sunlight before bloom. Desktop reflections retain the original HDR light. Phones reuse the sky buffer. The display sky rolls off to a peak of 0.78 in linear light. The white ball has a dark sightscreen and Ahmedabad’s closely spaced lamps stay below the desktop bloom threshold. These display limits leave the pitch lights and the desktop environment map alone. Venue previews follow the same exposure settings as gameplay.

### Cricket 2027 stroke review

The 2027 hook, flick and lofted drive use different upper-body takes from `2027-technique.glb` for preparation and follow-through. They share the original stroke’s footwork and contact pose. The same file supplies a second gather and finish for each bowling discipline. The 1997 edition skips it. The rig fits both arms to the handle and keeps the guard clip's closed grip as the wrists roll. It stabilises the feet around the contact marker while allowing the pivot foot to lift. A step down the pitch keeps the running clip's stride. The simulation still supplies the collision point and timing.

The striker, keeper and nearby fielders follow the live ball with bounded head IK. The adjustment fades when the ball passes the face. It is removed before sampling the next animation frame so a replay seek cannot compound the turn. Reduced motion and the 1997 edition keep their original head tracks.

Run `npm run capture -- --scenario bat-contact-hook --scenario bat-contact-flick --scenario bat-contact-advance`. The lab slows the delivery to quarter speed and holds the collision frame. The overlay reports the distance from the simulated sweet spot and the greater of the two wrist errors.

`ball-view.ts` displays the stitched ball, its seam orientation, a contact shadow and an optional trajectory trail. The #22 lab scene at `/lab/?scene=delivery-ball` takes its positions and angular velocity from the ball simulation. The `bowler=1` view adds the authored pace action to the sim flight and the `release=1` view holds the release marker. The pace slice uses a tall bowler calibrated to the sim's release height and advances at the authored jog's ground speed until the gather. Delegated Chromium review used `delivery-ball`, `delivery-ball-trail`, `pace-bowler-flight` and `pace-sim-release`. The release readout covers the ball centre at the bowling-hand socket. It measured 0.00 cm in the capture, with the leading foot established before release.

`batter-stroke.ts` plays the authored stance, defence, drive or leave and matches the impact marker to the simulation. At impact it fits the blade to the collision frame and the hands to the bat. The 30 seeded checks cover both batting hands and verify face orientation, blade offsets and a face-plane residual under 5 mm on the animated rig. Delegated Chromium review of `bat-contact-clean`, `bat-contact-late`, `bat-contact-edge` and `bat-contact-miss` follows the moving batter and sim trajectory through the outcome. The grazing edge uses the simulation's radius allowance at the rim of the blade.

`practice-camera.ts` frames the run-up, release, bounce and contact from behind the bowler. After contact it pans to the sim ball at a fixed lens and position. The three `pace-practice` captures cover 16:9, 20:9 and 9:19.5. The projection test checks that the release, pitching point, bat contact and stumps remain in frame and that the camera follows a played shot with the same lens.

### Broadcast framing regression checks

The delivery lens preserves the lower edge of the run-up and reserves the far roofline before applying the approach dolly. Touch controls and graphics quality are independent. Check coarse input even when the graphics tier matches desktop.

Run `npm run capture -- --scenario 2027-stands-day --scenario 2027-stands-dusk --scenario 2027-stands-night` to inspect Horizon on touch screens and the Ahmedabad light band on desktop. The fixtures sample the central upper part of the final frame for lost dark detail and excessive highlights. The camera test also projects stadium landmarks across quick and configured matches at release and during the approach. Deliberately open grounds, flyovers and reaction close-ups can show less of the roof.
