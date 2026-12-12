# Google AI Studio prompt — implement the GL:ITR premium reading-app visual direction

Apply the new GL:ITR premium reading-app visual direction described in `docs/GLITR_PREMIUM_READING_APP_DESIGN.md`. Use the owner-provided Alandal reference image and the GL:ITR visual concept as style references.

The owner wants a noticeable visual redesign closer to Webnovel and Audible: sleek, modern, cover-art-led, dark near-black/plum surfaces, rose-pink and coral gradient primary actions, polished book cards, and clear navigation. The current app looks too plain and clunky; do not make another minor color-only refresh.

**Keep GL:ITR's real product structure and all working features.** Do not recreate a generic dashboard, giant cinematic hero, permanent sidebars, or the previously rejected blue/gold layout.

Navigation:
- Desktop: Home, Discover, Library, Community; Profile and Settings in the profile/account menu.
- Mobile: Home, Discover, Library, Community, Profile. Keep Settings reachable from the profile menu.
- Mobile top bar: brand, search, profile/menu. Move secondary actions into menus/settings instead of crowding the header.

Home:
- Add a compact real-data Last Read / Continue Reading card when saved progress exists.
- Present New & Popular as image-led cards.
- Keep Followed Traditions, Recommended, sponsored content when enabled, Popular & Trending, and New Releases.
- Preserve the current data, handlers, section behavior, and source/copyright constraints.

Use authentic book covers, never fictional production data. Keep the Reader screen immersive and uncluttered. Preserve Light/Sepia/Dark themes and all accessibility options. Preserve all existing routes, APIs, Firebase data, reading progress, bookmarks, and permissions. Do not modify backend or persistence.

First inspect the active AI Studio workspace and compare it with GitHub. The December 12 AI Studio export may be newer than GitHub main. Never replace newer workspace files with older GitHub versions. Make the UI changes in the current source, then run typecheck, tests, production build, and screenshot checks at 320px, 390px, 768px, and 1440px. Report actual files changed and actual verification results.
