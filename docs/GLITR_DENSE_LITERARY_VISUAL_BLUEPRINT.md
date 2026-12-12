# GL:ITR Dense Literary Visual Blueprint

**Design decision:** Literary aesthetic + dense information density  
**Reference:** The uploaded 90-second mobile walkthrough and the generated GL:ITR desktop/mobile concept board.  
**Purpose:** Turn the design direction into measurable screen and component requirements. The generated board is a visual direction reference, not an instruction to copy its fictional book titles, authors, covers, wallet balance, or sample statistics.

## 1. Design intent

GL:ITR should feel like an international literary library for serious readers of translated fantasy, cultivation, martial arts, science fiction, and related fiction. Its visual identity should combine editorial typography, curated book art, precise metadata, and a compact information-rich interface.

Dense does not mean cramped. It means showing more useful information per viewport through deliberate grids, compact metadata, predictable alignment, and progressive disclosure—not by shrinking text or stacking unstructured controls.

The uploaded walkthrough shows an existing dark mobile application with a top utility bar, bottom navigation, book/catalog views, reader settings, profile/settings, and community messaging. Retain the useful functionality and recognizable route model, but substantially improve hierarchy, spacing, grouping, and visual consistency.

## 2. Visual system

### Palette

Use design tokens, not component-specific hard-coded colors.

| Token | Value | Use |
|---|---|---|
| `--glitr-bg` | `#080F1C` | Main app canvas |
| `--glitr-surface` | `#101B2D` | Primary panels |
| `--glitr-surface-raised` | `#172640` | Cards, menus, sheets |
| `--glitr-surface-soft` | `#0D1728` | Inset panels and fields |
| `--glitr-border` | `#2A3A55` | Dividers and subtle outlines |
| `--glitr-text` | `#F3F0E8` | Main text |
| `--glitr-text-muted` | `#B1BDCE` | Supporting text |
| `--glitr-text-subtle` | `#8292A8` | Timestamps and secondary metadata |
| `--glitr-blue` | `#4D91F7` | Primary action and active state |
| `--glitr-cyan` | `#62C9D5` | Secondary highlight, translation state |
| `--glitr-gold` | `#D8B66E` | Literary ornament, coins, milestones |
| `--glitr-success` | `#54B889` | Completed/verified state |
| `--glitr-danger` | `#E47777` | Errors and destructive actions |

Use gold sparingly. Do not turn every icon, border, and button gold. Blue remains the primary interaction color. Use gradients only for featured book artwork or a restrained hero overlay, never as the default card background.

### Light and Sepia

Keep the current Light, Sepia, and Dark theme choices. Map the same semantic tokens to light and sepia variants. Preserve high contrast, color-vision-deficiency modes, Atkinson Hyperlegible, OpenDyslexic, font scaling, and reduced motion.

### Typography

- UI: Plus Jakarta Sans.
- Editorial headings and book titles: Source Serif 4.
- Reader body: preserve the user's chosen reader font; default to a comfortable serif.
- Dense metadata must remain readable. Avoid using tiny uppercase text for author, chapter, language, source, status, or tag information.
- Desktop page title: 26–32px; section heading: 16–19px; card title: 14–16px.
- Mobile page title: 22–26px; section heading: 15–17px; card title: 14–16px.
- Mobile metadata should normally remain at least 12px; reader text is user-configurable and should not be constrained by UI typography.

### Geometry and density

- 4px base spacing unit.
- Desktop gutters: 24px; tablet: 18–22px; mobile: 14–16px.
- Desktop panel radius: 12–16px; mobile card radius: 12–14px.
- Compact controls: minimum 40px height on mobile, and 44px for primary touch targets.
- Dense book-card grids should show cover, title, author, one or two tags, and status/progress without forcing a large card height.
- Use thin borders and tonal surfaces, not thick outlines around every nested element.
- Keep a consistent cover ratio (approximately 2:3) and reserve stable cover dimensions to avoid layout shifts.

## 3. Desktop Home — 1440px reference

Use a three-zone composition beneath a 64px top header:

1. **Left navigation rail:** 200–220px, with genre shortcuts and followed traditions. It can collapse.
2. **Main content:** flexible 1fr column, approximately 700–850px.
3. **Right rail:** 270–310px for reading activity, followed traditions, and community spotlight.

Header:
- Left: GL:ITR wordmark and small expansion/subtitle.
- Center: Home, Discover, Library, Community.
- Right: global search, coin purse, notifications, avatar.
- Keep the active route visible; no duplicate navigation menus.

Main column order:
1. **Continue Reading** featured panel, 190–220px high. Cover on the left, title/author/chapter and progress in the middle, short synopsis or atmospheric art panel on the right, with a prominent Resume action. Use actual saved reading data.
2. **New & Popular** compact horizontal row or six-column grid depending on width. Each card includes cover, title, author, one taxonomy tag.
3. **Recommended for You** three compact horizontal book rows/cards with cover, title, author, current chapter/progress, and reason/tag.
4. **Trending / New Releases** compact tabs or two clearly separated sections.

Right rail:
- Reading Activity: three recent works with cover, title, chapter, and relative time.
- Followed Traditions: compact icon/label grid, only for followed terms.
- Community feature: one small contextual panel, not a giant promotional billboard.

Left rail:
- Browse Genres with 6–8 high-use entries and a More link.
- Followed Traditions list; never dump the entire taxonomy in the rail.
- Search and filters remain available in Discover.

Do not reproduce the generated board's fictional titles, authors, cover images, or wallet values as production data.

## 4. Mobile Home — 390px reference

Use a 56px top app bar plus a five-item bottom navigation bar. Respect safe-area insets.

Top bar:
- Menu or compact navigation affordance, GL:ITR wordmark, coin balance, notification indicator, avatar.
- Global search should be a clear, easily reachable row directly below the header or a search icon opening a full-screen search surface.
- Avoid squeezing every utility into a tiny cluster; hide secondary actions in Profile or a utility sheet.

Content order:
1. **Continue Reading** compact featured card: horizontal cover (approximately 88×128px), title, author, chapter, progress bar, Resume button. Keep this above the fold.
2. **New & Popular** horizontal swipe row with 3–4 visible partial cards; no forced auto-scroll.
3. **Recommended for You** compact list or two-column grid, depending on available width.
4. **Trending** and **New Releases** as separate compact sections.
5. Followed Traditions should be a compact horizontal chip/icon row, not a large block.

At 390px, the reader should see the Continue Reading card and the beginning of New & Popular without excessive scrolling. At 320px, preserve all actions and prevent horizontal page overflow; allow horizontal book carousels to scroll inside their own container.

Bottom navigation:
- Home, Discover, Library, Community, Profile.
- Fixed, safe-area aware, with icon and short label.
- Active item indicated by blue accent and clear label, not color alone.
- Never cover the last content row; add matching bottom content padding.
- Reader may use a contextual compact reader toolbar instead of the site-wide bottom navigation, but a reliable way back to the app must remain.

## 5. Discover

### Mobile

- Header and search.
- Four clear entry tiles: Novel Catalog, E-books, Publishers, Source Scout.
- Filters below as horizontally scrollable compact chips: Region, Language, Genre, Status.
- Active filters appear as removable chips and a Clear all action.
- Advanced filters open in a full-height bottom sheet with grouped accordions: region/country, original language, genres, traditions/power systems, completion/status, source/publisher.
- Results use a two-column compact card grid at 390px, changing to a single-column list only when accessibility text scaling or narrow width requires it.
- Each card: cover, title, author, 1–2 tags, status and chapter count where known.
- Do not mix source discovery controls into the normal novel filter panel. Source Scout is a separate destination.

### Desktop

- Search at top.
- Main catalog results with a 220–250px filter rail.
- Results use a 3–4 column grid or compact list switch.
- Keep source candidates, e-books, and publishers as separate sub-destinations.

## 6. Library

Library tabs:
- Continue Reading
- Saved / Bookmarks
- Reading Lists
- History
- Completed

Mobile:
- Compact horizontal tabs or segmented control.
- Continue Reading list uses compact rows with cover, title, author, last chapter, progress, and resume action.
- Bookmarks must distinguish whole-book saves from passage/paragraph anchors.
- Reading lists show user-defined shelves and item counts.
- History rows show last-read date and exact resume action.
- Do not create nested horizontal scrolling containers.

Desktop:
- Tabs across top; use a left shelf rail only if there are enough user-created shelves.
- List/grid density toggle.
- Search and sort remain visible.
- Empty states provide one relevant next action.

## 7. Reader

The reader is a distinct, low-distraction environment. Do not use the dense dashboard composition here.

Mobile reader layout:
- Top row: back, compact title/chapter, bookmark, settings.
- Secondary row: Original / Translated / Compare segmented control.
- Body text centered in a readable measure, with configurable font, line height, and width.
- Glossary popovers appear near selected text and are dismissible.
- Bottom compact controls: Previous, Chapter List, Next; progress indicator below or above the control row.
- Advanced controls open a bottom sheet with separate groups:
  - Appearance: theme, font, size, line height, reading width.
  - Translation: provider/model and translation display mode.
  - Navigation: continuous scroll or pagination.
  - Page-turn gestures: left-to-right, right-to-left, bottom-to-top, strictly as paginated swipe directions.
  - Glossary: tap/selection behavior and personal/community glossary choices.
- Never place all advanced controls permanently on the reading screen.
- Ensure floating chat does not overlap text or reader controls.

Desktop reader:
- Narrow centered reading column (roughly 680–820px, user-adjustable).
- Quiet top toolbar and optional chapter sidebar.
- No dashboard side rails while reading.
- Preserve scroll and paginated modes, auto-resume, original/translated/compare, glossary, and bookmark anchors.

## 8. Community and Profile

Community mobile:
- Separate Feed, Groups, Messages, Discussions, Notifications.
- Use top tabs or a secondary segmented control; do not show every sub-view at once.
- Messages show conversation list first, then full-screen conversation.
- Floating chat is not a second navigation system and must not obscure bottom navigation.
- Guild moderation and governance controls remain role-gated.

Profile mobile:
- Compact identity header.
- Reading statistics in a concise 2×2 metric grid.
- Followed tags/traditions in a compact editable section.
- Wallet/coins as a visible but secondary panel.
- Settings, accessibility, privacy, notifications, and content preferences in grouped list rows.
- Creator/translator tools appear only when relevant/enabled.
- Admin Studio is visible only to authorized roles and should not dominate the ordinary profile.

## 9. Component behavior and states

Create consistent variants for:
- Book cards: featured, compact grid, horizontal row, library list.
- Section headers with optional “See all”.
- Filter chips and grouped filter sheets.
- Primary/secondary/quiet/destructive buttons.
- Search and form controls.
- Tabs and segmented controls.
- Toasts, popovers, drawers, bottom sheets.
- Translation/source/publication status indicators.

Every interactive component must support loading, disabled, empty, error, success, and permission-denied states as appropriate. Provide keyboard focus, screen-reader labels, and reduced-motion behavior. No hover-only actions.

## 10. Implementation constraints

- Treat the uploaded 90-second walkthrough as the evidence of the current mobile experience; do not assume a generic mockup accurately represents existing routes or state.
- Preserve existing route identifiers, data contracts, API behavior, Firebase boundaries, permissions, and persisted reader progress.
- Inspect the active AI Studio workspace before applying changes because it may be newer than GitHub main.
- Reuse existing functional components and data. Refactor presentation incrementally.
- Do not introduce fictional demo books, authors, statistics, coin balances, or publishers into production data.
- Do not make new art assets a blocker: use the existing legitimate cover artwork and fallback covers. New decorative artwork is optional and should not obscure actual book content.
- Do not enable payment processing or payouts as part of the visual redesign.

## 11. Required visual acceptance checks

Capture screenshots at:
- Mobile: 320×720, 390×844, and 430×932.
- Tablet: 768×1024.
- Desktop: 1440×900.

Review Home, Discover, Library, Reader, Community, Profile, and Settings at those breakpoints.

Pass criteria:
- No horizontal page overflow.
- Bottom navigation and floating widgets do not overlap essential content.
- Continue Reading is visible near the top of mobile Home.
- Dense content remains readable and scannable.
- Search, filters, and source discovery have distinct purposes and destinations.
- Reader settings are grouped, not a long undifferentiated panel.
- Exact resume position and passage bookmarks still work.
- No functionality has been replaced by mock data.
- Light, Sepia, Dark, high contrast, dyslexia fonts, and enlarged text still work.
