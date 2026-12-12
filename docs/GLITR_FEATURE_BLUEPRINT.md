# GL:ITR Product Feature Blueprint

**Reference:** GL:ITR project export dated 2026-12-12 and the product decisions recorded for this project.  
**Use:** A build-order guide for Google AI Studio. This is not a claim that every existing component is fully production-ready.

## 1. Current project inventory

The supplied source export already contains a substantial product surface. The following systems are represented in the current codebase and should be audited and preserved rather than rebuilt from scratch:

| System | Evidence in the supplied export |
|---|---|
| Home and recommendations | `HomeView.tsx`, `shared/homeDashboard.ts`, `shared/recommendations.ts` |
| Discovery and taxonomy | `DiscoverView.tsx`, `shared/genreTaxonomy.ts`, `shared/internationalTaxonomy.ts`, `shared/communityTags.ts` |
| Reader and reading preferences | `ReaderView.tsx`, `ReaderSettingsPopup.tsx`, `ReaderModeSheet.tsx`, `shared/readingStyles.ts` |
| Library, bookmarks, and history | `LibraryView.tsx`, `BookmarksView.tsx`, `ReadingHistoryView.tsx`, `shared/bookmarkAnchor.ts` |
| Glossary and terminology | `GlossaryView.tsx`, `HiddenGlossaryPopover.tsx`, `shared/personalGlossary.ts`, `shared/wordGlossary.ts` |
| Community, guilds, chat, comments, gifts | `CommunityView.tsx`, `FloatingChatWidget.tsx`, `PageCommentsSection.tsx`, `community/GuildsPanel.tsx`, `community/VirtualGiftModal.tsx`, `shared/liveChat.ts`, `shared/guildGovernance.ts` |
| Catalog sourcing and publisher workflows | `ImportSourceModal.tsx`, `NovelScoutSection.tsx`, `CatalogLeadsPanel.tsx`, `OfficialPublishersPanel.tsx`, `shared/catalogDiscovery.ts`, `shared/officialPublishersDatabase.ts`, `shared/sourcesRss.ts` |
| Requests and administration | `RequestQueueView.tsx`, `AdminStudioView.tsx`, `src/components/admin/*`, `shared/libraryAdmin.ts`, `shared/adminRbac.ts` |
| Coins, marketplace, and creator tools | `CoinPursePanel.tsx`, `MarketplacePanel.tsx`, `CreatorStudioPanel.tsx`, `shared/financialLedger.ts`, `shared/marketplace.ts`, `shared/creatorPortal.ts` |
| Accessibility and platform controls | `AccessibilityCenterPanel.tsx`, `shared/accessibility.ts`, `shared/platformCompliance.ts` |

**Important:** File presence does not prove every workflow is complete or reliable. For each feature, inspect the implementation, backend route, persistence, authorization, and tests before labeling it complete.

## 2. Priority 0 — redesign the core experience

### 2.1 Navigation and information architecture

- Desktop primary navigation: Home, Discover, Library, Community.
- Mobile primary navigation: Home, Discover, Library, Community, Profile.
- Move Settings under Profile.
- Make Profile a full destination on mobile as well as a desktop avatar/menu entry.
- Keep Admin Studio permission-gated.
- Keep a visible, compact coin/purse indicator when the wallet is available.
- Preserve deep links, browser history, feature flags, and existing route state.

### 2.2 Home

- Promote Continue Reading to the first and most useful Home section.
- Show the active book, current chapter, exact saved position/progress, and one-tap resume.
- Keep recommendations personalized but clearly separated from Trending and New Releases.
- Make spotlight content manually navigable; do not force auto-scrolling.
- Provide obvious paths into Discover and Library without making the page an endless wall of cards.

### 2.3 Discover as a hub

Provide focused destinations rather than combining every tool into one large page:
- Novel Catalog.
- E-books / Public-Domain Library.
- Official Publishers.
- Source Scout / Candidate Sources.
- Optional RSS/feed management.

The catalog can still have robust filters, but expose common filters first and advanced filters on demand. Cultural taxonomy entries should provide a concise explanation on tap-and-hold, including the term, region/tradition, and how it is used as a novel tag.

### 2.4 Library and reader continuity

- Use Library as the umbrella for ongoing reading, bookmarks/saved passages, lists/shelves, history, and finished books.
- Store enough location information to reopen the same chapter and paragraph/page position.
- Keep passage bookmarks anchored to the original chapter content.
- Preserve continuous scroll and paginated reading.
- Treat left-to-right, right-to-left, and bottom-to-top strictly as paginated page-turn swipe directions.

## 3. Priority 0 — source discovery and manual approval

This is the highest-priority new workflow from the product requirements. It takes precedence over older RSS-focused instructions.

### Goal

Allow the owner to discover translated-novel websites and candidate works, inspect the sources as clickable links, and approve each source/work before the platform imports metadata.

### Workflow

1. **Choose discovery scope.** The owner chooses the languages, regions, genres/tags, and candidate-source categories to search.
2. **Scan for candidate sources.** Search for public websites that host translated novels or maintain translated-novel catalogues. The first version should be a temporary, general-purpose discovery scanner, not a permanent integration for every website.
3. **Show source candidates as links.** Each result must include the site name, official domain, direct clickable URL, language/region, a short explanation of why it matched, and a verification/review status. The owner must be able to open the site and investigate it manually.
4. **Owner approves a source.** Do not crawl deeply or treat it as trusted until the owner approves it.
5. **Scan the approved source for novel candidates.** Show each novel as an individually inspectable candidate with its original source URL and metadata preview.
6. **Owner approves each novel.** No candidate becomes public or enters the live catalogue without explicit approval.
7. **Validate provenance.** Confirm the original source/publisher information and retain the source URL, discovery date, and verification status. If the original source or rights context cannot be verified, flag it for review rather than presenting it as verified.
8. **Import metadata only.** Import only the fields listed below.
9. **Publish only by explicit owner action.** A scheduled scan may refresh private candidate queues, but it must never silently publish or expose newly discovered items. Recurring scans should run only after the owner deliberately enables the schedule for approved sources and selects which approved items are public.

### Allowed metadata fields

The initial import whitelist is:
- Novel title.
- Author name.
- Page/chapter count, where available and clearly labeled by its source.
- Synopsis/summary.
- Genre and tag metadata.
- Cover-art URL or permitted cover image.
- Original-source URL.
- Publisher name and publisher URL, when verifiable.

Retain provenance for each imported field where possible. Clearly distinguish original-source/publisher details from a translation site's own listing.

### Do not import

Do not scrape or import:
- Chapter text, full translated text, or a replacement copy of the novel.
- Translator profiles, biographies, contact details, or translator-account metadata.
- Third-party ratings, reviews, comments, reader discussions, or vote counts.
- User account information or private content.
- Data that the source's access restrictions or rights terms prohibit collecting.

Do not silently transform or summarize prohibited fields into another imported field. Keep the first workflow metadata-only.

### Site adapters

Do **not** make a large set of permanent site adapters a prerequisite for the first version. Start with a general web-discovery and metadata-extraction workflow that:
- returns candidate URLs for human inspection;
- uses a conservative parser for pages the user has approved;
- records which fields were actually found and where;
- reports missing/uncertain fields rather than inventing them.

Use a dedicated site adapter only when a recurring source has a stable, unusual structure, requires a specialized parser, or proves unreliable with the generic extractor. Keep any such adapters small and optional.

### RSS priority

RSS/feed ingestion may remain available as an optional discovery input for approved sources. It is secondary to the source-candidate and per-novel approval workflow. RSS must follow the same metadata whitelist, provenance checks, and manual publication controls.

## 4. Priority 1 — complete the reader's personal library

- Clear shelves and reading states: Want to Read, Reading, Paused, Completed, Dropped (if the existing data model supports them).
- Allow user-created reading lists.
- Make filters and sort order understandable and persistent per user.
- Make bookmarks visibly distinct from book-level reading progress.
- Keep cross-device progress merging conflict-safe.
- Provide clear empty states and recovery when progress cannot be restored.

Do not introduce a new shelf schema without first checking `shared/types.ts`, `shared/syncMerge.ts`, existing API handlers, and tests.

## 5. Priority 1 — personal discovery and international taxonomy

- Preserve the existing taste survey and followed/excluded tag model.
- Add short tap-and-hold descriptions to unfamiliar cultural and power-system terms.
- Display region, language, tradition, and genre as distinct taxonomy dimensions.
- Keep the classification source and any uncertainty visible to administrators.
- Let readers like, dislike, or favorite taxonomy terms and adjust recommendations accordingly.
- Do not mislabel a cultural tradition as a whole country's universal writing system. Be precise about region and historical context.

## 6. Priority 1 — community experience

The desired Community experience includes:
- Public and private groups.
- Guilds with owner-defined themes, icons, and shared book shelves.
- Direct messages and group chat.
- Book-linked and chapter-linked discussions.
- Page/paragraph comments.
- Notifications and activity feeds.
- Book sharing cards.
- Virtual coin gifts and red-envelope-style gifts linked to a book or conversation.
- Moderation tools, reporting, and role-based controls.

Keep explicit content hidden by default. A reader must deliberately enable the relevant profile setting and pass an age-warning/confirmation flow before explicit sections are shown. Keep the default feed safe and uncluttered.

## 7. Priority 1 — translation and terminology

- Keep the translation engine decoupled from the reader UI.
- Provider credentials must stay server-side.
- Show clear states for each translation provider/tool: ready, missing key, unavailable, testing, or error.
- Do not show a provider as operational merely because its UI control exists.
- Do not prompt for secret keys at application startup. Explain missing configuration in the relevant Settings section and let the owner configure it deliberately.
- Retain original/translated/side-by-side reading and glossary application.
- Preserve first-occurrence explanations and reader/community glossary distinctions.

## 8. Priority 2 — creator and human-translation ecosystem

- Provide creator/translator profiles only for creators who explicitly choose to publish them.
- Human translator discovery should distinguish language pair, genre familiarity, sample quality, editor/reader feedback, and verified experience.
- Allow a prospective reader to inspect a first-chapter sample before any reader-facing paywall.
- Allow translation costs to be funded by the author or through reader coin contributions where the owner later enables that business model.
- Keep creator earnings and monthly or minimum-threshold payout preferences as future platform controls.

## 9. Priority 2 — coins and monetization

- Present coins as a clear wallet balance and visual currency, not as a confusing “paid tier.”
- Support the product concept of gifts, red envelopes, and priority votes where the relevant features are enabled.
- Vote priority is not the same thing as early access; do not convert priority votes into early-chapter access.
- Do not activate real payment processing, Patreon integrations, recurring billing, or creator payouts as part of this redesign. Those integrations are deferred until the owner explicitly requests them.
- Keep any existing billing or Stripe code gated and testable; do not delete it or make it live as an incidental design change.

## 10. Priority 3 — outbound reading and publisher partnerships

Longer-term model:
- Provide outbound links to the original publisher or legitimate reading source when a work is hosted elsewhere.
- Add direct publisher integrations only when an agreement or approved integration is available.
- Keep platform-hosted reading, external reading, and publisher-provided metadata clearly distinguished.
- Do not represent an external source as an official partner without verification.

## 11. Admin and governance requirements

- Give the owner control over source approval, novel approval, duplicate merging/deletion, genres and taxonomy, user requests, publisher verification, and content policy.
- Keep a review queue for unverified metadata.
- Use role-based access and auditable destructive actions.
- Make scheduled scanning opt-in and configurable. The scheduler can refresh private candidate data; public catalogue changes require explicit approval.
- Keep administrator-only actions off the public-facing navigation.

## 12. Non-negotiable implementation rules

1. Audit the current implementation before adding a second version of any feature.
2. Preserve working functions and data. Do not replace functionality with visual placeholders.
3. Do not scrape or import chapter bodies or third-party reviews/ratings/comments.
4. Do not auto-publish scraped candidates.
5. Do not expose API keys, Firebase secrets, payment secrets, or provider tokens in frontend code.
6. Keep the current API/database/security boundaries unless a separately justified migration is approved.
7. Build and test one coherent phase at a time.
