# Discovery review for Cricket: Then. Now. Always.

Review against [the release game](https://mohitkale.github.io/cricket97-and-2027/) at `97b988b`. The recommendations below need owner approval before changing settings, posting, or contacting anyone.

## What visitors encounter

- **Players** can follow the links in the README, but the [repository](https://github.com/mohitkale/cricket97-and-2027) has no About website. The published lobby returns an empty app container before JavaScript and lacks a canonical URL, game schema and sharing card.
- **Fans** have to open video files to see a match. An edition comparison, touch controls and the Mitti Cup give them specific things to try.
- **Developers** see a shared-engine claim in About. The [release architecture](ARCHITECTURE.md) documents a separate preserved runtime for the Retro Edition. The latest [tagged release](releases/v1.1.0.md) predates the 17 special venues.
- **Contributors** have existing issue forms and a `good first issue` label. The first task should have a short reproduction path, a named file or screen, and an observable finish. Discussions are disabled. The reviewed branch lacked both `CODE_OF_CONDUCT.md` and `SECURITY.md`. The draft adds conduct guidance and a fallback for requesting a private reporting channel.

Three useful examples informed the changes. [2048](https://github.com/gabrielecirulli/2048#readme) puts a play link near the top. [pmndrs racing-game](https://github.com/pmndrs/racing-game#readme) pairs a live demo with a short source map and clear art requirements. [Lichess](https://github.com/lichess-org/lila#readme) links individual features and gives non-programmers a way to help. These patterns offer useful starting points. Their effect on this project still needs measurement.

## Settings for owner review

- Keep the repository name and existing links. Use **Cricket: Then. Now. Always.** in search titles and **Then. Now. Always.** as the in-game tagline.
- **About** — Play free, open-source 3D cricket in your browser. Try the Retro Edition or Cricket 2027 with touch batting, bowling and replays on phone or desktop.
- **Website** — [Match lobby](https://mohitkale.github.io/cricket97-and-2027/).
- **[Topics](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/classifying-your-repository-with-topics)** — retain `cricket`, `sports-game`, `browser-game`, `threejs` and `webgl`. Add `cricket-game`, `3d-cricket`, `open-source-game`, `mobile-game`, `retro-gaming`, `typescript`, `pwa` and `game-development`. That uses 13 of 20 slots. Omit multiplayer.
- **[Social preview](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/customizing-your-repositorys-social-media-preview)** — upload the [1280 × 640 match card](../public/cricket.jpg) to GitHub separately from the website’s Open Graph tags.
- **Search** — once released, verify the public image response and inspect the canonical lobby in Search Console. Submit [the sitemap](../public/sitemap.xml) from the project URL. GitHub Pages hosts this project below a path. [Robots rules apply at the host root](https://developers.google.com/crawling/docs/robots-txt/create-robots-txt), so a project-level robots.txt would be ineffective.
- **Community** — choose a monitored private reporting channel or enable private vulnerability reports in [Security](https://github.com/mohitkale/cricket97-and-2027/security). Open Discussions only when a maintainer can moderate it.

## Pre-release checks

Lighthouse 12.8.2, one mobile run per lobby, with default simulated throttling. The candidate used a production build served locally under `/cricket97-and-2027/`.

| Lobby | Performance | Accessibility | Best practices | SEO | LCP | CLS |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Live at `97b988b` | 100 | 100 | 96 | 100 | 1.5 s | 0 |
| Local candidate | 100 | 100 | 100 | 100 | 1.2 s | 0 |

Chrome requested `/favicon.ico` on the live host and received a 404. The candidate points to the existing install icon in the project directory. Different network paths preclude a speed comparison. The SEO score already reached 100 on live, despite missing social tags and static play links. This test says nothing about search position, real-device gameplay or third-party preview caches.

Chromium and WebKit checked the lobby, both edition links, fixture presets and controls at phone and desktop sizes. The browser made no request for the social card during lobby loading. To refresh the card and lab stills, start `npm run dev` and run `node tools/capture/discovery.ts` with Chromium installed. Add `--card-only` to refresh just the sharing card. The desktop lab renders the actual cover drive. The gameplay stills use frames from the linked clips, with sources in [the asset register](../ASSETS.md).

## A small public playtest

1. Before inviting players, verify the build on an actual phone, record a clean delivery, and write a short release note covering one change players can try, the controls and any known device limits. Separate shipped changes from work in draft. Match the release to the correct tag.
2. Prepare two tasks from the [starter list](../CONTRIBUTING.md#starter-tasks). Check dependencies, assign the earliest applicable milestone, and combine `good first issue` with the relevant area and `status:ready` only when the checks are clear. Link a real example and reply to the first contributor.
3. With owner approval, share one short, captioned clip and a concrete question in a relevant community that allows project showcases. Disclose project affiliation. For cricket players ask about shot timing. For Three.js developers, share a reproducible measurement of a delivery on a named device. Respect each community’s rules.
4. Review GitHub Traffic referrers, unique visits and clones weekly alongside actionable play reports, first-time PRs and search impressions. Compare with the week before the post. Without gameplay analytics, these numbers cannot measure matches played. Publish a follow-up only when a reported problem has a verified fix.

### Player invitation draft for review

> We’re building a free, open-source browser game called *Cricket: Then. Now. Always.* [Try two overs](https://mohitkale.github.io/cricket97-and-2027/play/?quick=1) and use the left ring to aim a drive on your phone. Could you tell when to swing? [Tell us](https://github.com/mohitkale/cricket97-and-2027/issues/new?template=bug.yml) which phone and browser you used and what happened on the first ball.
