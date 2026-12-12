# GL:ITR Visual Redesign Specification

**Project:** Global Library: International Translation Reader (GL:ITR)  
**Reference snapshot reviewed:** Google AI Studio export dated 2026-12-12  
**Purpose:** Modernize the interface while retaining the product's existing reading, translation, catalog, community, creator, administration, accessibility, and account systems.

## 1. Design objective

Make GL:ITR feel like a premium, contemporary reading platform: calm, editorial, immersive, organized, and unmistakably modern. It should feel closer to a polished digital library and reading service than a generic admin dashboard or a crowded web portal.

The redesign is an evolution of the existing product, not a replacement. Preserve current data, API contracts, permissions, feature flags, route behavior, and useful interactions unless a change is explicitly required by this specification.

## 2. Visual direction: Midnight Editorial

Use the existing dark editorial foundation, but make it more deliberate and cohesive.

### Core dark palette

- App canvas: **#0B1018** (deep ink; avoid pure black as the normal background).
- Main surface: **#121A26**.
- Raised surface: **#192536**.
- Subtle surface: **#0F1722**.
- Borders/dividers: **#273449**.
- Primary text: **#F2F5F9**.
- Secondary text: **#A7B2C2**.
- Muted text: **#7D8A9B**.
- Primary accent: **#7096FF** (clear, cool blue).
- Secondary accent: **#78D5DF** (restrained cyan for secondary highlights).
- Warm accent: **#D6B477** (coins, reading milestones, and selected editorial details only).
- Destructive/status colors: use semantic tokens, never color alone to convey meaning.

These are design targets, not permission to remove existing accessibility overrides. Check all foreground/background combinations for WCAG AA contrast.

### Light and sepia modes

Retain the existing Light, Sepia, and Dark theme options. Bring all three into one token system:
- Light: cool off-white canvas, white surfaces, slate text, blue accent.
- Sepia: warm paper canvas and warm ink, tuned for long reading.
- Dark: Midnight Editorial palette above.

Do not hard-code a new dark-only palette into individual components. Define tokens centrally and map each theme to those tokens. Existing high-contrast modes and color-vision-deficiency palettes must continue to override the normal palette correctly.

### Avoid

- Pure-black backgrounds across every surface.
- Excessive neon, glow, saturated gradients, glassmorphism, or animated background effects.
- A card around every single item.
- Tiny uppercase metadata as the only way to communicate hierarchy.
- Too many accent colors competing for attention.
- Decorative wolf, fantasy, or cultural imagery added without a separate brand-art request. Let the literary covers and content provide the visual character.

## 3. Typography and layout system

- UI typeface: keep **Plus Jakarta Sans** as the default UI family.
- Editorial/display type: use **Source Serif 4** selectively for book titles, literary headings, and the reading experience.
- Preserve Atkinson Hyperlegible and OpenDyslexic options in accessibility settings.
- Use a consistent spacing scale based on 4px/8px increments.
- Desktop content width: approximately 1200–1320px; avoid stretching reading and metadata columns to the full viewport.
- Standard content gutters: 24–32px desktop, 16–20px mobile.
- Standard card radius: 14–18px; compact controls 9–12px.
- Borders should be quiet. Use elevation and spacing to define hierarchy rather than adding outlines everywhere.
- Give headings, supporting text, controls, and metadata a clear type scale. Do not make essential text smaller just to fit more content.

## 4. Global navigation

### Desktop

Use one clean top navigation bar:
- Left: GL:ITR wordmark.
- Main links: Home, Discover, Library, Community.
- Right utilities: Search, coin balance/purse, messages or notifications when available, and Profile/avatar.
- Keep the main navigation visually quiet. Make the current destination obvious with a refined underline, subtle pill, or small accent marker.
- Keep “Submit a Novel” available as a secondary action in Discover and in the profile/action menu. It must not visually overpower the main navigation.
- Move Settings into Profile. Do not make Settings a primary destination.

### Mobile

Use a compact app header with the wordmark, search, and Profile/avatar. Keep the coin balance available without crowding the header.

Use a five-item bottom navigation:
1. Home
2. Discover
3. Library
4. Community
5. Profile

Settings must be reachable from Profile. Do not use Settings as the fifth primary navigation item. Respect device safe areas and keep all touch targets at least 44px.

### Navigation behavior

- Keep route URLs/deep links and browser back/forward behavior working.
- Do not create multiple competing ways to reach the same core destination.
- Profile should be a real destination, not only a tiny dropdown. It should hold account identity, reading stats, preferences, wallet entry, and Settings.
- Keep Admin Studio permission-gated and out of public primary navigation.

## 5. Page design requirements

### Home

Make Home an intentional dashboard, not a long collection of equally weighted rows.

Recommended order:
1. **Continue Reading** — the active book, cover, title, author, current chapter, saved position/progress, and a clear Resume button. If there is no active book, show a useful discovery action instead.
2. **New & Popular** — a compact, manually controlled horizontal spotlight. Do not auto-scroll or auto-advance. Provide visible previous/next controls and allow touch scrolling.
3. **Recommended for You** — based on the existing taste profile and reading history, with a clear explanation or filter entry point.
4. **Followed Traditions / Tags** — only when the reader follows relevant traditions or taxonomy terms.
5. **Trending** and **New Releases** — distinct sections with consistent book cards and a route to the full results.

Keep the most useful action above the fold on mobile. Avoid stacking several giant hero banners before the reader can reach their current book.

### Discover

Turn Discover into a clear discovery hub instead of presenting every catalogue type, filter system, and administrative source tool at once.

Provide distinct, clearly labeled destinations or full-page modes for:
- Novel Catalog
- E-books / Public-Domain Library
- Official Publishers
- Source Scout / Candidate Sources
- Optional feeds or RSS sources

Use large, readable navigation tiles or buttons with a concise description. Each destination should open its own focused page or route state. Do not force users through a single crowded, infinitely long filter panel.

Within Novel Catalog:
- Keep search prominent.
- Make filters progressive: show common filters first and place advanced taxonomy filters behind an explicit “More filters” control or collapsible panel.
- Organize by region, original language, work format, genre, cultivation/martial tradition, status, and followed/excluded tags.
- Preserve tap-and-hold explanations for unfamiliar cultural and power-system terms.
- Show active filters as removable chips and provide a one-action clear/reset control.
- Keep results readable on narrow screens; avoid squeezing desktop sidebars into mobile.

### Library

Library is the home for a reader's saved and active material. Organize it with clear tabs or sub-sections:
- Continue Reading
- Bookmarks / Saved Passages
- Reading Lists / Shelves
- Reading History
- Finished / Completed

A book must resume at the exact saved chapter and position, not merely open at chapter one. Passage bookmarks must restore the saved passage/anchor and provide a clear route back to its chapter. Keep reading progress synchronized with the existing account/local persistence model.

### Reader

The reader is the product's most important focused surface. Keep it immersive and remove unnecessary site chrome while a book is open.

Preserve:
- Continuous vertical scrolling.
- Paginated reading.
- Original / translated / comparison display options.
- Font, type size, line height, content width, themes, and reader layout controls.
- Chapter navigation and previous/next chapter actions.
- Translation status and glossary interaction.
- Exact progress, bookmark anchors, and auto-resume.
- Reader accessibility and reduced-motion behavior.

**Important gesture distinction:** Left-to-right, right-to-left, and bottom-to-top describe page-turn swipe directions in paginated reading. They are not navigation bars, screen-edge buttons, or site-wide navigation directions. Keep the gesture selector and swipe-test area in Reader Settings. Do not reinterpret these settings as app navigation.

Keep reading controls discoverable but quiet. On mobile, use a well-organized sheet or compact overlay rather than leaving a dense toolbar permanently on screen. Ensure glossary popovers never obstruct the selected text or become impossible to dismiss.

### Community

Organize Community into clear destinations:
- Feed / activity
- Groups and Guilds
- Messages / direct messages
- Book and chapter discussions
- Notifications
- Gifts and book sharing

Keep the reading surface clear. Floating chat must not cover chapter text, essential reader actions, or mobile navigation. Group governance, moderation, reporting, and content settings must remain permission-aware.

### Profile and Settings

Profile should contain:
- Account and sign-in status.
- Avatar/display identity.
- Reading statistics and milestones.
- Followed genres, traditions, and tags.
- Wallet / coins / perks entry.
- Creator or translator entry points when enabled.
- Privacy, content, notification, and accessibility preferences.
- A clear Settings destination.

Keep Settings categories organized and avoid duplicating profile actions in multiple places.

### Admin Studio

Keep the admin area separate from the public experience and permission-gated. Use a clear administrative information architecture:
- Overview and health
- Novel/source approvals
- Catalog and duplicate management
- Requests
- Genre and international taxonomy
- Content policy and copyright
- Users, roles, and moderation
- Creator and marketplace administration
- Revenue and payout controls
- Audit history

Prioritize queues and actions that require attention. Destructive actions must have confirmation and an audit trail.

## 6. Components and interaction rules

Create a small, consistent component system for:
- Buttons: primary, secondary, quiet/ghost, destructive.
- Inputs: search, text, select, segmented control, filter chips.
- Book cards: compact, standard, featured, and list-row variants.
- Section headers with one clear action.
- Tabs and navigation items.
- Modals, drawers, popovers, and bottom sheets.
- Status indicators for translation, publication, source verification, and workflow states.
- Toasts and empty/loading/error states.

Use subtle 120–200ms transitions for state changes. Respect `prefers-reduced-motion`. Do not use hover-only interactions. Keep focus-visible styles obvious. Include disabled, loading, empty, error, and success states for every major action.

## 7. Accessibility requirements

Do not regress any existing accessibility feature. Preserve and verify:
- Light, Sepia, and Dark themes.
- High-contrast light and dark modes.
- Color-vision-deficiency palettes.
- Dyslexia-friendly font selection and Atkinson Hyperlegible.
- Font scaling and enlarged touch targets.
- Reduced motion.
- Keyboard navigation, focus order, labels, and visible focus states.
- Reader-specific line spacing, width, and text settings.
- Haptic controls where supported.
- Screen-reader names for icon-only controls.

Never rely on color alone for errors, progress, moderation, votes, or status. Check mobile layouts at 320px and 390px as well as desktop and tablet widths.

## 8. Technical constraints

- Keep the current React + TypeScript + Tailwind CSS v4 frontend and Node/Express backend unless there is a compelling, documented reason to change them.
- Preserve the existing Express `/api/*` layer and its contracts.
- Preserve Firebase Auth / Firestore boundaries and all existing authorization rules.
- Do not move secrets or provider keys into client code or `VITE_*` variables.
- Do not replace real persisted data with placeholder/mock data.
- Do not remove features because their current UI is difficult to redesign.
- Do not rewrite the translation engine, persistence model, or database schema as part of a visual refresh.
- Prefer incremental component refactors and shared design tokens over a full rewrite.
- Keep feature flags, permission gates, tests, and existing route IDs intact unless an explicit migration is included.

## 9. Definition of done

The redesign is ready when:
- The four primary destinations are immediately understandable on desktop and all five mobile destinations are available.
- Settings is accessible from Profile and no longer occupies a primary navigation slot.
- Home prioritizes resuming the active book.
- Discover presents separate, focused destinations for catalog, e-books, publishers, and source scouting.
- Library restores precise reading position and passage bookmarks.
- Reader scroll and paginated modes both work, including the three page-turn swipe directions.
- Existing community, taxonomy, glossary, coin, creator, admin, import, and accessibility functions remain reachable.
- Mobile layouts do not overflow horizontally or hide key actions behind overlays.
- Existing type checks, tests, and production build pass, or pre-existing failures are documented separately.
