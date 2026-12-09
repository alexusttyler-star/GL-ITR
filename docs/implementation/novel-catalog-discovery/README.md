# Novel Catalog Discovery & Import — GL:ITR

**Status:** implementation specification only. This folder is an instruction set for Google AI Studio to implement against the current GL:ITR repository. It is not a claim that the scraper is implemented or production-ready.

## Goal

Build an administrator-controlled catalog discovery service that continuously discovers novel metadata from approved bibliographic and translation-index sites (initially Novel Updates and WTR-Lab), follows only credible original-publisher/work links, validates those destinations, and stages metadata for the GL:ITR administrator to review and publish.

GL:ITR must import catalog information only. It must not import translated chapters, raw chapters, release lists, translator identities or links, reviews, ratings, comments, reading lists, user profiles, or other community content.

## Read this first

1. `GOOGLE_AI_STUDIO_PROMPT.md` is the implementation prompt to paste into Google AI Studio.
2. `SOURCE_ADAPTER_RULES.md` defines site-specific extraction rules, publisher verification and acceptance tests.
3. Treat the uploaded `novel-info-sync.zip` as an audited prototype/reference, **not** as a patch to apply directly.

## Why the uploaded prototype is not directly installable

The prototype assumes types and methods such as `CatalogLeadRecord`, `BulkMetadataLeadInput`, `listCatalogLeads()`, and `bulkImportCatalogLeads()`. Those names do not exist in the current `main` branch of GL:ITR. It also targets `src/components/CatalogLeadsPanel.tsx`, which is not present in the current repository. The live project has `Book` / `BookSummary`, `GlobalSourceRecord`, `AdminSourcesSection`, `LibraryView`, `server/routes/adminRoutes.ts`, `server/db/repository.ts`, and the existing web-source helpers instead.

The prototype also has important feature gaps:
- It reads individual novel URLs from a manually maintained watchlist; it does not discover catalog pages or paginate through catalog listings.
- Its Novel Updates adapter extracts publisher names but not a verified original-work URL or publisher URL.
- It assigns the index page URL to `originalPublicationUrl`, which would make an aggregator page look like the official publication destination.
- It does not extract or validate covers.
- It has no meaningful classification of official publisher sites versus translators, mirrors, pirate sites, or unknown destinations.
- It has no WTR-Lab-specific adapter.
- It stages data using a model that the current project does not have.

Do not copy the prototype patch into the current codebase without rewriting it to the current schema and routes. The purpose of this spec is to preserve the useful concept while fixing these issues.

## Import fields

Stage only the following fields when available and supported:
- Display title and original-language title
- Author name and original-script author name, if published
- Original language and country/region of origin, when reliably known
- Official publisher or publishing platform name
- Direct original-work URL and official publisher URL, kept as separate fields
- Publication status (ongoing, completed, hiatus, dropped, unknown)
- Genres, tags, themes and tropes as catalog metadata
- Summary/synopsis only where copying is permitted; otherwise retain a link to the official publisher's summary and leave the copied summary blank
- Cover image URL, source attribution and separate cover-use approval status
- Original chapter count, volume count and physical page count only when the source explicitly provides them; record the type of count and never infer one from another
- Similar-work suggestions, preferably linked to catalog records; unmatched suggestions remain title-only candidates

Do not import ratings or rating counts, reviews, comments, reader counts, rankings, release-group names, translators, translation teams, chapter URLs, chapter bodies, reading lists, community posts or profile information.

## Administrative publishing model

Discovery and publication are separate operations:
1. Scheduled or manual scans create/update **private staged candidates only**.
2. Candidate records are visible in Admin Studio and never appear in public search, recommendations, browse pages, APIs or the reader.
3. An administrator reviews source attribution, publisher verification, cover permission, metadata and duplicate matches.
4. The administrator explicitly approves and publishes each candidate (or deliberately selected batch).
5. Publishing creates/updates a public metadata-only catalog entry with no imported chapter data. Its primary call to action opens the verified original publisher/work page, not an empty GL:ITR reader.
6. Rejected, suspicious, unverified or rights-unclear candidates remain private or are discarded.
7. Recurring scans may refresh unreviewed staged records, but must never silently republish, overwrite a human-edited public listing, or reverse a moderator decision.

## Safety and rights boundary

- Respect site terms, robots.txt, documented APIs/feeds, rate limits and access controls. Robots.txt compliance is not legal permission to scrape.
- Do not bypass logins, paywalls, CAPTCHAs, anti-bot controls, Cloudflare challenges, or rate limits.
- Never fetch or parse chapter content. Do not follow chapter, release, translation, review, comment or profile links.
- Verify the *destination* of every proposed original-publisher link independently. Do not infer that a domain is official from its name, a publisher label, a Novel Updates record, or a WTR-Lab source submission.
- Maintain an administrator-reviewed registry of publisher/platform names and official domains. First-time or ambiguous destinations require manual review.
- A heuristic scanner cannot prove a site is non-pirate. Use evidence-based states and default uncertainty to private review.
- Do not download/rehost copyrighted cover art or republish synopsis text unless an appropriate permission/license basis has been recorded. Store an approved external cover URL where allowed; otherwise keep the image pending or omit it.
- Keep the importing catalog site's URL as private provenance for administrators. Never present it as the official reading destination.

## Current project integration points

The implementation must inspect and use the current versions of:
- `shared/types.ts`: `Book`, `BookSummary`, `GlobalSourceRecord`, source permission enums and book status fields.
- `server/db/repository.ts`: book persistence, source persistence, migration/defaulting and audit-log conventions.
- `src/components/admin/AdminSourcesSection.tsx`: source directory and existing catalog-only permission mode.
- `src/components/AdminStudioView.tsx` and the admin section routing.
- `src/components/LibraryView.tsx` and the public book details/navigation behavior.
- `server/routes/adminRoutes.ts`, `server/routes/api.ts` and `src/services/api.ts`: admin-authenticated route and client conventions.
- `shared/webSourceExtractor.ts` and `server/sources/webFetcher.ts`: URL validation / existing web-fetch security patterns. Do not reuse a reader extractor that returns article or chapter body text for this metadata-only task.

Do not assume code paths, types or methods from older snapshots. Re-read the repository before editing.

## External references reviewed

- Novel Updates series page example: https://www.novelupdates.com/series/submission/
- Novel Updates original-publisher index: https://www.novelupdates.com/opublisher/link/
- Novel Updates terms: https://www.novelupdates.com/terms-of-service/
- WTR-Lab home: https://wtr-lab.com/en
- WTR-Lab novel list: https://wtr-lab.com/en/novel-list
- WTR-Lab source-request FAQ: https://wtr-lab.com/en/faq/8/novel-requests

These pages are examples for adapter design, not proof of permission to crawl or republish their data. Re-check each site's current terms and access rules before enabling a source.
