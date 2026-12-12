# GL:ITR Premium Reading App — Current Visual Direction

**Owner-approved direction:** Modern, immersive reading app in the style category of Webnovel and Audible, using the uploaded Alandal mobile screens as the visual reference.  
**Information density:** Dense but scannable.  
**Application source of truth:** The December 12, 2026 Google AI Studio export, which is newer than GitHub `main` in several feature modules.

## Visual target

GL:ITR should feel like a polished fantasy reading marketplace, not an admin dashboard or a generic SaaS application.

- Near-black and deep-plum surfaces.
- Rose-pink and coral gradient primary actions.
- Vivid, large, consistent book-cover artwork.
- Compact, image-led book cards and reading lists.
- Clear section headings and concise metadata.
- Refined rounded surfaces, fine borders, careful shadows, and responsive interactions.
- Familiar, simple navigation without overlapping bars, cramped popups, or oversized empty panels.

The reference images in the current refresh package are style guidance only. Do not copy the Alandal logo or brand, nor any sample title, author, book cover, rating, statistic, or wallet balance from a generated concept image.

## Navigation

**Desktop primary destinations:** Home, Discover, Library, Community.  
**Desktop utility group:** search, theme selection, wallet balance when enabled, Submit Novel, Profile menu.

**Mobile primary destinations:** Home, Discover, Library, Community, Profile.  
**Mobile header:** compact brand, search, and profile/menu controls. Do not pack theme, submit, coin balance, and sign-in controls into the mobile header; keep secondary actions in the profile menu or Settings.

Settings remains accessible through the Profile menu and does not disappear as a feature. Admin/creator tools remain permission-gated.

## Home composition

Keep GL:ITR's current information architecture and real catalog logic, but present it more like a premium reading app:

1. Compact **Last Read / Continue Reading** card when real reading progress exists, with cover, title, author, chapter, progress, and resume action.
2. **New & Popular Spotlight** horizontal cover-led cards.
3. **Followed Traditions** as compact chips.
4. **Recommended For You** cover grid.
5. Existing sponsored placement and preferences, where enabled.
6. **Popular & Trending** and **New Releases** compact lists.

Do not replace the Home page with a giant cinematic hero, permanent left/right sidebars, or a multi-column analytics dashboard.

## Shared visual system

Dark theme:
- Canvas #09070D
- Surface #15101B
- Raised surface #1D1624
- Border #38273C
- Main text #F8F2F7
- Muted text #B6A8B8
- Rose accent #F43F8B
- Coral accent #FF6548
- Primary gradient: rose to coral

Use the existing Plus Jakarta Sans and Source Serif 4 fonts. Covers should use a stable 2:3 ratio without distortion.

Keep Light, Sepia, Dark, accessibility, high-contrast, color-vision-deficiency, dyslexia-font, font-scale, and reduced-motion behavior.

## Existing feature preservation

Preserve all real catalog, source discovery, publishers, e-book, novel scout, coin purse, creator studio, marketplace, community, admin, translation, glossary, comments, user settings, bookmarks, exact reader progress, and permissions logic.

**Do not change** Express routes, API contracts, database schemas, Firestore rules, authentication, payments, wallet accounting, translation providers, or reading-progress persistence for a visual refresh.

## Implementation guidance

Use the current AI Studio export as the source when it is newer than GitHub. Inspect the active workspace before merging. Apply visual changes incrementally and preserve newer workspace work. Run typecheck/tests/build and inspect Home, Discover, Library, Reader, Community, Profile, and Settings at 320px, 390px, 768px, and 1440px.
