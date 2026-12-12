# Google AI Studio implementation prompt — GL:ITR visual uplift

Work on the existing GL:ITR project in this workspace. First read `docs/GLITR_LAYOUT_PRESERVING_VISUAL_UPGRADE.md` (or the attached copy of that specification) and use the attached desktop/mobile reference screenshots as the visual target.

The owner wants a visual upgrade, not a new product layout. Preserve the existing screen structure, section order, route destinations, and functional behavior. The preferred visual target is the earlier compact editorial design: centered content, restrained charcoal surfaces, cobalt-blue accents, serif book titles, large authentic book-cover artwork, compact book cards and lists, and a clean header plus existing mobile bottom navigation.

**Do not recreate the rejected experimental mockup.** In particular, do not add a large cinematic hero, permanent left/right rails, a three-column dashboard, a giant Continue Reading banner, or a new navigation structure. Keep the current `HomeView` content sequence and page composition from the active project. Do not invent or rename books, authors, ratings, wallet balances, or stats.

## Work sequence

1. Inspect the full active workspace before editing. Identify the current component and route structure, shared styles/tokens, book-card variants, header, mobile navigation, Home, Discover, Library, Reader, Community, Profile, Settings, and Admin entry points.
2. Compare the current workspace with GitHub only as a diagnostic. The active Google AI Studio export may contain newer files; never overwrite it with a stale GitHub branch.
3. Make a visual-only baseline: capture the current UI screenshots at mobile 390×844 and desktop 1440×900.
4. Define/reuse semantic design tokens for the preferred restrained dark editorial look while preserving Light, Sepia, Dark, high-contrast, and accessibility themes.
5. Refine the shared header and mobile bottom navigation first. Keep the existing route IDs and exact destination mapping. Make active state, spacing, hit targets, and menu grouping more polished.
6. Refine the shared book-cover/card and section-heading components. Use authentic catalog covers and existing assets; maintain 2:3 aspect ratio, stable image dimensions, readable titles, author, language/tags, status, and progress where currently supported.
7. Refine Home without changing its section order or data behavior: New & Popular Spotlight, Followed Traditions, Recommended For You, the existing non-intrusive sponsored placement when enabled, and Popular & Trending plus New Releases. Retain the existing horizontal showcase and responsive grid/list behavior.
8. Apply the same shared visual system to Discover and Library. Keep catalog, source scouting/leads, publishers, e-books, filters, bookmarks, shelves, progress, and history workflows separate and functional.
9. Keep Reader focused and immersive. Do not apply dashboard density to chapter text. Preserve continuous scroll, pagination, original/translated/compare, glossary interactions, comments, page-turn direction, bookmarks, accessibility tools, and exact resume position.
10. Refine Community, Profile, Settings, and admin/creator surfaces without removing their existing modules or role permissions. Keep the floating chat widget outside critical content and navigation areas.
11. Run the existing typecheck, lint, and relevant tests. Fix regressions without broad backend refactors.
12. Capture screenshots at 320×720, 390×844, 768×1024, and 1440×900 for Home, Discover, Library, Reader, Community, Profile, and Settings. Check for overflow, clipping, overlap, unreadable metadata, distorted covers, dead controls, and state loss.

## Non-negotiable constraints

- No backend/API/schema/auth/database/Firestore/payment/translation-provider changes for this visual task.
- Do not replace real data with fixtures or placeholders.
- Do not remove features because they are visually difficult.
- Do not add a new persistent side rail, a new mega-menu, or more bottom-navigation destinations.
- Preserve the current five mobile navigation routes in their existing order and mapping.
- Preserve the current primary desktop destinations and secondary menus.
- Keep all existing accessibility and theme behavior.

Implement incrementally in the active project. Report the exact files changed, tests run, screenshot sizes checked, and any remaining visual issues. Do not claim that screenshots or tests passed unless they were actually run.
