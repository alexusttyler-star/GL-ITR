# GL:ITR — Layout-Preserving Visual Upgrade

**Status:** Authoritative visual direction, approved by the owner  
**Design preference:** Literary  
**Information density:** Dense, but readable  
**Source of truth:** The active Google AI Studio project export supplied on 2026-12-12, checked against the accompanying mobile screen recording  
**Visual references:** `GLITR_reference_desktop.png` (1440×900) and `GLITR_reference_mobile.png` (390×740), extracted from the user's latest AI Studio export. Attach these images to Google AI Studio when using the implementation prompt.

## 1. The design decision

This is a **visual upgrade of the existing GL:ITR product**, not a replacement information architecture.

The owner wants the application to retain the overall arrangement, sections, and destinations already familiar in GL:ITR. Improve the presentation: stronger book-cover imagery, more polished card surfaces, editorial typography, better alignment, clearer state indicators, and navigation that feels modern and deliberate.

The owner rejected the recent experimental mockup that introduced a large cinematic hero, a three-column dashboard, side rails, and a new arrangement of content. **Do not implement that layout.** The accepted references are the earlier restrained editorial screens: a centered content column, compact header, book cards and lists, dark surfaces, restrained blue accents, and mobile bottom navigation.

Dense means useful information is available at a glance. It does not mean tiny text, overlapping panels, or controls packed without hierarchy.

## 2. Preserve the existing information architecture

Keep the current GL:ITR destinations, route IDs, section order, and major component responsibilities. Do not rename or remove existing destinations just to fit a new concept.

### Existing global navigation

**Desktop and wide tablet**
- Keep the GL:ITR wordmark on the left.
- Keep the current horizontal primary navigation in the header.
- Keep the existing utility actions at the right: search, theme control, submit/import action where enabled, and the existing profile/menu control.
- The active route should be unmistakable using a restrained blue underline or thin active indicator.
- Keep the header compact and sticky. Do not introduce a permanent left navigation rail.

**Mobile**
- Keep the compact top bar with the wordmark and the existing search, theme, profile/menu, and overflow affordances.
- Keep the existing five-item bottom navigation and its current route mapping. Do not silently swap Profile and Settings or otherwise change which routes the tabs open.
- Keep the floating Chat entry point, but anchor it above the bottom navigation and outside text, controls, and safe-area insets.
- Use the existing menu/drawer for secondary destinations rather than adding more items to the bottom bar.

### Home content order and composition

Use the current `HomeView` implementation as the functional and structural baseline. Preserve its existing sections and their data sources. The visual target is the established editorial Home layout, not a new dashboard.

1. **New & Popular Spotlight** — keep the horizontal, manually navigable book showcase near the top of the page. Use compact landscape rows/cards with a strong cover thumbnail, title, author, and brief language/category metadata. Maintain swipe/scroll behavior on mobile and visible manual controls where room allows. Motion must respect reduced-motion preferences and pause when the user is interacting.
2. **Followed Traditions** — keep the compact open strip of the reader's followed/favorited cultural terms. Show concise names and native terms where available. Do not turn this into a large sidebar or decorative banner.
3. **Recommended For You** — keep the existing cover-led grid. Use two columns on narrow mobile, expanding to four columns on desktop. This is the main opportunity for richer cover art and more refined card styling.
4. **Sponsored content, when enabled** — preserve its current placement and dismissal/preferences behavior. Keep it visually distinct but non-intrusive; it must not look like a book recommendation or displace navigation.
5. **Popular & Trending** and **New Releases** — keep the paired sections. On desktop, display them in two balanced columns. On mobile, stack them vertically. Preserve compact list rows with small cover, title, author, language/category, and any existing verified popularity/score fields.

Do not add a full-width illustrated hero, large right-side reading-activity rail, left genre rail, or new always-visible Continue Reading panel if it is not part of the current HomeView. If a resume-reading feature already exists elsewhere, preserve it in its current location and presentation.

### Discover, Library, Reader, Community, Profile, and Settings

- **Discover:** Keep the current catalog, tabs, filtering, source scouting/leads, publisher, and e-book destinations. Improve the search/filter hierarchy and the visual consistency of result cards; do not collapse these distinct workflows into one mega-panel.
- **Library:** Keep current saved works, active/finished reading, bookmarks/passage anchors, history, shelves, search, sort, and organization workflows. Improve card/list readability without changing persistence or resume behavior.
- **Reader:** Keep the current reader-first, low-distraction layout and all existing reading modes, translation displays, glossary actions, comments, bookmarks, progress tracking, accessibility controls, and page-turn behavior. Do not apply dashboard card density to the reading text.
- **Community:** Keep existing community channels, groups, messaging, discussions, gifts, and notifications. Refine hierarchy and prevent chat overlays from covering content or navigation.
- **Profile and Settings:** Keep the existing account, wallet, reading stats, preference, accessibility, privacy, and notification controls. Group related controls more clearly but do not remove features.
- **Admin and creator tools:** Keep permission-gated access and existing functionality. They must not become prominent public navigation.

## 3. Visual language — match the preferred reference screens

### Overall tone

Use a restrained literary interface with a contemporary dark reading-library feel. It should feel polished and curated, not like a generic analytics dashboard, game HUD, or fantasy game launcher.

- Main dark canvas: `#0B0D11`
- Standard panel: `#12141A`
- Raised panel/card: `#181B22`
- Hairline border: `#262A34`
- Main text: `#F1F3F5`
- Secondary text: `#A19E95` / `#9CA3AF`
- Primary interaction blue: `#3B6CE2` or `#4F7CF6`
- Light blue interactive text: `#7FA6FF`
- Success/warning/danger colours remain semantic and restrained.

Continue supporting the existing Light, Sepia, and Dark themes. Use semantic design tokens so the same components work across themes and high-contrast modes. Do not hard-code the dark palette into components that currently support theme variants.

### Typography

- Keep Plus Jakarta Sans (or the existing UI sans stack) for navigation, controls, and metadata.
- Use Source Serif 4 for book titles and editorial section headings.
- Keep reader typography governed by the existing user preferences.
- A book title should feel literary and distinctive without becoming oversized.
- Do not render normal metadata as tiny all-caps labels.

### Book art and cards

Book covers are the primary visual identity of GL:ITR. Give them more presence and consistency:
- Preserve the cover artwork already supplied by the catalog or existing `src/assets/images`.
- Use a consistent 2:3 cover ratio, stable dimensions, rounded corners, and a subtle border/shadow.
- Improve image fit/cropping only where necessary; never distort covers.
- Use a subtle surface gradient or hover lift only as support for the cover, not as a substitute for it.
- Keep titles readable, authors visible, and 1–2 useful taxonomy/language chips present.
- Keep status/progress and chapter information where those fields already exist.
- Use small, restrained accent chips. Do not surround every element with a bright outline.

Avoid the previous rejected mockup's oversized scenic background, decorative lotus-heavy branding, vivid cyan/gold as dominant interface colours, giant featured banner, and large dashboard panels. The actual novel cover should carry the fantasy artwork.

## 4. Density and responsive measurements

### Desktop — 1440×900

- Header height: approximately 56–64px.
- Center the page in the existing max-width content container (approximately 1120–1200px); do not add side rails.
- Keep consistent 20–28px section gaps and 16–20px card gutters.
- Spotlight should show several compact items in one horizontal track.
- Recommended cover grid: four columns at 1440px.
- Popular & Trending and New Releases: two equal-width columns, preserving their current list presentation.
- Keep key actions aligned with their section headings.

### Mobile — 390×844

- Header: approximately 56px; do not cram every utility action into a single tiny row.
- Page gutters: 14–16px.
- Keep the Spotlight horizontally swipeable.
- Recommended covers: two columns, with adequate cover size and visible titles.
- Stack Popular & Trending and New Releases. Keep the rows compact but readable.
- Fixed bottom navigation: preserve five current destinations and safe-area padding. Add matching bottom page padding so content is never hidden behind it.
- Floating Chat sits above the tab bar, does not overlap a book title, and can be dismissed/minimized according to current behavior.

### Narrow mobile — 320px

- No horizontal page overflow.
- Keep the two-column grid only when each cover and title remain usable; otherwise switch the card region to a compact list.
- Search, menus, filter sheets, and navigation actions must remain reachable.
- Do not reduce body or metadata text to illegible sizes to force a desktop layout onto a narrow screen.

### Tablet — 768px

- Keep the same centered page flow.
- Use a compact grid appropriate to actual available width; do not abruptly switch to a desktop sidebar arrangement.
- The header may condense, but primary destinations must remain reachable.

## 5. Navigation polish

- Use one consistent icon family and stroke weight.
- Align icon and label baselines across the header, bottom navigation, menu, and section actions.
- The active route should use both colour and a shape/indicator, never colour alone.
- Use consistent hover, focus-visible, pressed, disabled, and loading states.
- Secondary actions should be quiet buttons or text links; reserve filled blue for primary actions.
- Menus and drawers should have clear groups and short labels. Avoid deeply nested, full-screen lists when a small grouped sheet will do.
- Preserve keyboard navigation and touch targets. Aim for 44px touch targets for primary mobile actions.

## 6. Implementation rules

1. Treat the supplied Google AI Studio export as the source of truth for implementation. The export contains newer modules than GitHub `main`, including catalog leads, e-books, publishers, novel scouting, coin-purse, and creator functionality.
2. Before editing, inspect the actual active Google AI Studio workspace and compare its files with any GitHub copy. Never replace the active project with the older GitHub `main` branch.
3. Refactor presentation incrementally. Start with shared tokens, header/navigation, book-card variants, section headers, and spacing. Then refine Home and reuse the same patterns in Discover and Library.
4. Reuse existing routes, typed props, callbacks, feature flags, catalog data, wallet data, and permission checks.
5. Do not create mock production books, authors, ratings, publishers, wallet balances, users, or reading progress.
6. Do not change backend routes, API response shapes, storage schemas, Firestore rules, authentication, translation providers, payment behavior, wallet accounting, or reading-progress persistence as part of this visual task.
7. Do not remove or fake working functionality to make a screenshot cleaner.
8. Keep the existing Light, Sepia, Dark, accessibility, reduced-motion, dyslexia-font, high-contrast, and enlarged-touch-target behavior.

## 7. QA and acceptance checks

Capture and inspect Home, Discover, Library, Reader, Community, Profile, and Settings at:
- 320×720
- 390×844
- 768×1024
- 1440×900

Pass criteria:
- The UI still follows the existing GL:ITR information architecture and content order.
- No new full-width hero dashboard or permanent sidebars appear.
- Cover artwork is more prominent, consistently cropped, and never distorted.
- The cards, labels, metadata, and section headings share one coherent visual system.
- Desktop uses the centered content layout; mobile uses the existing header and five-tab navigation pattern.
- Chat and bottom navigation do not obscure content.
- Dense metadata is still legible.
- All existing controls work and all reading progress/bookmark state remains intact.
- Light, Sepia, Dark, and accessibility overrides continue to work.
- No production data has been replaced with mock values.
