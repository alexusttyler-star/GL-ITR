# Google AI Studio Implementation Prompt — GL:ITR Modern Redesign

You are working on **GL:ITR (Global Library: International Translation Reader)**, an existing React/TypeScript + Tailwind CSS v4 application with a Node/Express API and Firebase-backed user features.

## Read these requirements first

Read and follow both documents in this branch before editing any source files:

1. `docs/GLITR_VISUAL_REDESIGN_SPEC.md`
2. `docs/GLITR_FEATURE_BLUEPRINT.md`

The visual specification defines the design direction and navigation. The feature blueprint defines existing systems to preserve and the priority order for missing/improved functionality. Treat them as requirements, not as permission to rewrite the entire product.

## Critical source-version warning

The owner supplied a Google AI Studio project export dated **2026-12-12**. That export contains newer UI code than the GitHub `main` branch in at least `src/components/TopBar.tsx`. The current `main` branch is therefore not automatically the authoritative copy of the owner's active project.

Before editing:
1. Inspect the currently open Google AI Studio workspace and identify its actual project files and current branch.
2. Compare the workspace with the GitHub branch you are using.
3. Do not overwrite a newer workspace file with an older file from `main`.
4. Do not reset, force-push, or replace the user's active project.
5. If the workspace and repository disagree, preserve the workspace's newer functionality and reconcile changes deliberately. Report material conflicts before choosing a destructive resolution.

Use this branch, `design/glitr-modern-redesign-brief`, as the requirements reference. Make implementation changes on a separate working branch, not directly on `main`.

## Product and design objective

Modernize GL:ITR into a sleek, premium, editorial reading platform. Use the **Midnight Editorial** design direction: deep ink/slate surfaces, precise cool-blue accents, restrained cyan highlights, subtle warm-gold accents for coins and milestones, clear typography, disciplined spacing, and a calm, uncluttered visual hierarchy.

Keep Light, Sepia, and Dark modes. The site should not become dark-only. Keep high-contrast, color-vision-deficiency, dyslexia-friendly, keyboard, touch-target, reader, and reduced-motion accessibility behavior.

This is an incremental redesign of an existing application. It is not a rebuild.

## Start with a code and feature audit

Inspect at minimum:
- `src/App.tsx` and `shared/appRoutes.ts`
- `src/index.css`
- `src/components/TopBar.tsx` and `MobileBottomNav.tsx`
- `HomeView.tsx`, `DiscoverView.tsx`, `LibraryView.tsx`, `BookmarksView.tsx`, `ReadingHistoryView.tsx`
- `ReaderView.tsx`, `ReaderSettingsPopup.tsx`, `ReaderModeSheet.tsx`
- `CommunityView.tsx`, `FloatingChatWidget.tsx`, `PageCommentsSection.tsx`
- `ProfileView.tsx`, `SettingsView.tsx`, `BannerProfileMenu.tsx`
- `ImportSourceModal.tsx`, `NovelScoutSection.tsx`, `CatalogLeadsPanel.tsx`, `OfficialPublishersPanel.tsx`
- `AdminStudioView.tsx`, creator/marketplace/coin components, and the relevant `shared/*` modules
- The Express API routes, Firebase integration, security rules, types, and tests for any workflow you touch.

Create a short checklist of what is already implemented, what is partially implemented, what is visibly missing, and what is broken. A component file existing is not proof that the feature works. Trace its UI action to the API/persistence layer and its tests.

## Required redesign sequence

### Phase A — Design foundation and navigation

1. Establish reusable CSS variables/tokens for canvas, surface, raised surface, border, text, muted text, primary blue, cyan, and semantic status colors.
2. Map Light, Sepia, and Dark themes to those tokens.
3. Preserve accessibility overrides. Avoid adding hard-coded colors to new components.
4. Consolidate shared button, input, book-card, section-header, tabs, modal, drawer, and status components where it reduces inconsistency.
5. Redesign the desktop top bar to use Home, Discover, Library, and Community as the primary links. Keep Search, the coin/purse balance, messages/notifications if available, and Profile on the utility side.
6. Redesign mobile navigation to Home, Discover, Library, Community, and Profile. Move Settings under Profile. Do not use Settings as a primary mobile nav item.
7. Preserve route IDs, query/deep links, browser history, role gates, and feature-flag behavior.

### Phase B — Home, Discover, and Library

1. Make Continue Reading the first Home section, with exact resume position and a clear Resume button.
2. Keep New & Popular, Recommendations, Followed Traditions, Trending, and New Releases as distinct, visually consistent sections.
3. Replace any compulsory auto-scrolling/auto-advancing spotlight with manual controls and touch scrolling.
4. Turn Discover into a hub with focused destinations for Novel Catalog, E-books/Public Domain, Official Publishers, and Source Scout. Keep optional RSS/feed management secondary.
5. Use progressive disclosure for advanced filters. Do not collapse all catalog, publisher, and sourcing tools into one enormous panel.
6. Treat Library as the umbrella for Continue Reading, Bookmarks/Saved Passages, Reading Lists/Shelves, History, and Finished works.
7. Verify that a book resumes at its exact chapter and position and that saved passages reopen at their original anchor.

### Phase C — Reader and Community polish

1. Keep continuous scroll and paginated modes.
2. Preserve original, translated, and comparison modes; glossary popovers; chapter navigation; theme/font/line-height/width settings; and progress tracking.
3. The page-turn directions Left-to-Right, Right-to-Left, and Bottom-to-Top are **swipe gesture settings for paginated reading only**. Do not reinterpret them as app navigation or screen-edge controls.
4. Keep Community clearly divided into Feed, Groups/Guilds, Messages, Discussions, and Notifications where the underlying implementation supports those features.
5. Ensure FloatingChatWidget never blocks reading text, navigation, or key controls on mobile.
6. Preserve moderation, reporting, guild governance, and age/content gates.

### Phase D — Source discovery and manual approval

This is the top-priority missing workflow. Implement it only after auditing the existing catalog discovery/scout/admin code to avoid duplication.

Build a source-discovery process in which:
1. The owner chooses the source/language/genre/region criteria.
2. The app scans for candidate translated-novel sites.
3. Candidate sites appear as **clickable links** so the owner can investigate them manually.
4. The owner approves a source before its catalogue is scanned.
5. The app displays individual novel candidates with a metadata preview and original-source URL.
6. The owner approves each individual novel before import or publication.
7. The app validates and records original-source and publisher details. Unverified details must be marked unknown/pending, never fabricated.
8. Only the approved metadata whitelist is imported: title, author, page/chapter count where available, summary, tags, cover, original-source URL, and verifiable publisher name/URL.
9. Do not collect chapter bodies, full translated text, translator profiles, third-party ratings, reviews, comments, or user data.
10. Scheduled scans may refresh a private candidate queue only after the owner enables them. A candidate must never be auto-published. Public status requires an explicit owner action.

Start with a generic scanner and conservative extraction for approved sites. Do not build a permanent site-adapter framework for every candidate site. Add a dedicated adapter only when a recurring source genuinely needs specialized parsing. RSS is optional and secondary; it must obey the same approval and metadata rules.

### Phase E — Profile, coins, creator, admin, and later features

1. Give Profile a clear dashboard for account, reading stats, taste preferences, wallet, and Settings.
2. Present coins as an actual visual wallet balance/currency, not as a confusing paid-tier label.
3. Preserve guilds, DMs, page comments, gifts, book sharing, and notifications where implemented; fill verified gaps without replacing existing functionality.
4. Preserve Admin Studio permissions, moderation, audit, source/novel approvals, taxonomy, and duplicate controls.
5. Keep creator/human-translator discovery as a staged feature. Show language pair, genre, samples, and quality/feedback signals where available.
6. First-chapter previews must be available before any reader-facing paywall.
7. Do not enable real Stripe/Patreon payments, recurring subscriptions, or creator payouts during this redesign. Those are deferred until the owner explicitly requests the payment launch.

## Engineering rules

- Keep React, TypeScript, Tailwind CSS v4, Express, Firebase Auth/Firestore boundaries, and existing `/api/*` contracts.
- Do not rewrite the backend or data model for a visual change.
- Do not replace working persistence with local-only state or hard-coded sample data.
- Do not delete existing features, feature flags, permissions, or tests to simplify the interface.
- Keep secrets on the server. Never place API keys or payment credentials in client code or frontend environment variables.
- Avoid broad dependency changes unless required and justified.
- Do not use fake publisher partnerships, invented metadata, fabricated status values, or unverified ratings.
- Do not silently alter copyright, import, moderation, or rights-management behavior.

## Verification requirements

After each phase:
1. Run `npm run lint`.
2. Run `npm run build`.
3. Run the relevant existing unit tests, especially route, reader progress/bookmark, taxonomy, accessibility, source discovery, rights-management, and community tests.
4. Test responsive layouts at 320px, 390px, tablet, and desktop widths.
5. Verify keyboard navigation, screen-reader labels, high-contrast modes, reduced motion, and touch targets.
6. Verify every major action's loading, empty, error, success, and permission-denied states.
7. Report failures that existed before your changes separately from regressions introduced by your changes.

## Working method and expected output

- Work in small, logically grouped commits on a new feature branch.
- Do not make a single massive rewrite.
- Start with Phase A, then Phase B. Do not begin a payment or broad backend migration.
- Before changing a workflow, identify its existing implementation and state what will be reused.
- Keep the owner-facing UI and copy in clear English.
- When finished, provide a concise report: files changed, design decisions, preserved existing features, newly completed features, tests/build results, known gaps, and the branch/commit identifiers.
- Do not claim a feature is complete until it has been exercised end-to-end.

**Begin by auditing the active workspace and producing the implementation checklist. Then implement Phase A without disturbing the current data or backend.**
