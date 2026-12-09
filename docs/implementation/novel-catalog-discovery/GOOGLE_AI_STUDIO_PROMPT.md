# Google AI Studio implementation instructions: GL:ITR approved-source novel discovery

Implement this feature in the existing GL:ITR repository. Work from the latest checked-out code. Do not treat the uploaded `novel-info-sync.zip` as a ready-to-apply patch.

Read:
- `docs/implementation/novel-catalog-discovery/README.md`
- `docs/implementation/novel-catalog-discovery/SITE_PROFILES_AND_RULES.md`

## Core user workflow

The administrator must control **both which websites may be scanned and which novels may be imported**.

### Gate 1 — Approve a catalog/source website before routine scanning

The admin must be able to add a source website by URL and investigate it before allowing recurring scans.

For every proposed source, show a review card with:
- site/database display name, canonical domain and direct clickable homepage URL;
- clickable link(s) to the exact proposed catalog/list pages that would be scanned;
- clickable terms-of-service and robots.txt links when discoverable;
- source type (novel catalog, translation index, directory, etc.) and a short explanation of why it is being proposed;
- allowed scan scope (seed URLs, permitted path prefixes and pagination path);
- list of metadata fields the scanner intends to retain and fields it will ignore;
- requested scan frequency, crawl limits and any known limitations;
- current source approval state and administrator notes.

The homepage and catalog URLs must be ordinary, visible links so the administrator can open them and investigate independently. Do not conceal the originating site behind a generic label. Distinguish the site's own official URL from source URLs submitted by users.

Provide distinct actions:
1. **Save as unapproved** — stores the proposed source details without scanning.
2. **Preview one page** — only when the administrator explicitly clicks it; fetch no more than one configured public catalog/list page, show which metadata fields would be extracted, save no candidate records, and do not follow novel links or external links during preview.
3. **Approve source for scanning** — enables scheduled/manual scans only within the approved scope and limits.
4. **Reject / Pause / Remove** — prevents any future scan. Keep audit history for prior scans.

No source may be scanned on a recurring basis until an administrator explicitly approves it. A newly suggested domain or a changed/migrated domain is unapproved by default. Do not assume that a migration notice or redirect makes the replacement domain trustworthy.

### Gate 2 — Approve individual novel records for import

After an approved source is scanned, show a private **Discovery Results** queue of novel candidates that match the administrator's catalog criteria.

Each result card/detail page must display:
- title and original title, where found;
- author and original-script author, where found;
- language and country/region when explicit;
- publisher name, if present;
- publication status;
- genres, tags, themes and tropes;
- permitted synopsis or a link to the official synopsis;
- cover preview only if its rights status allows admin preview; keep public-use approval separate;
- original chapter count, volume count or physical page count only when the source clearly identifies these measures;
- similar-title candidates from a clearly labelled recommendations section;
- why the record matched the administrator's filters;
- **clickable discovery listing URL** on the source website;
- proposed direct original-work URL and publisher homepage URL as separate clickable links;
- verification status and warnings for each proposed destination;
- private provenance (which approved source/profile and scan found the record).

The admin must be able to open the source listing and proposed original destination in order to investigate before deciding. Clearly label links as "Discovery listing", "Proposed original work page" and "Proposed publisher website"; do not present an unverified destination as official.

Each novel candidate has separate actions:
- **Approve metadata import** — imports the permitted bibliographic metadata into GL:ITR's private/unpublished catalog as a draft; it does not publish it publicly or create chapters.
- **Reject** — records that the candidate should not be imported and prevents routine scans from repeatedly re-adding it.
- **Quarantine / Needs investigation** — keeps it private and marks the reason for follow-up.
- **Edit before import** — permits the administrator to correct title, author, tags, publisher and link fields before approval.

An approved metadata import must never include chapter content, translated text, reviews, ratings, comments, translator names/links, release-group links or reader/community content. A candidate whose original destination is unknown or suspicious can still be reviewed as metadata, but its public external link must remain disabled until verified.

### Public publishing remains a separate action

After metadata import, the record is a private draft. The administrator later chooses whether to publish it in GL:ITR's public catalog. No background scan, source approval or candidate import may publish a book automatically.

## Search and catalog criteria

Provide an Admin settings area for the administrator to define what kinds of translated-novel records the scanner should surface. Support configurable filters such as:
- source website(s) selected from the approved-source list;
- original/source language;
- country or region of origin where explicit;
- genres, cultural subgenres, themes, tropes and tags;
- publication status (ongoing, completed, hiatus, dropped, unknown);
- include keywords and exclude keywords;
- minimum/maximum word, chapter, volume or page counts only when a catalog source explicitly provides that specific measure;
- title/author search terms;
- optional include/exclude lists for publishers/platforms.

Filters must be editable by the administrator and may be saved as named scan profiles. Do not bake the user's personal genre preferences into code. Support multiple profiles in case the administrator later wants different discovery interests.

For sources that offer their own catalog search filters, use those public filters only when accessible without logging in or bypassing controls. Otherwise, scan the approved catalog listing/detail pages within the approved limits and apply the user's criteria to extracted metadata. Clearly show when a source does not expose enough metadata to test a criterion; mark the match as partial/needs review rather than pretending it matched.

This is **not** an unrestricted crawler or search engine for the whole internet. It scans only the source sites and catalog paths that the administrator has reviewed and approved.

## Architecture: lightweight and replaceable

Do not build a large plugin or permanent integration for every source site.

Use:
1. one reusable catalog scanning engine;
2. admin-managed source profiles with explicit seed URLs and scan scope;
3. a generic metadata extractor for JSON-LD, OpenGraph and standard metadata;
4. optional per-source selectors/labels/pagination rules or a small isolated parser only when a page layout requires it.

A source profile is simple configuration that explains how to find catalog records on one particular site. This is sometimes called an adapter, but it is not a core business integration. Keep it isolated and disposable so that if a website disappears or changes domains, the administrator can pause/replace the profile without changing GL:ITR's core catalog.

## Repository compatibility

The existing project uses `Book` / `BookSummary`, `GlobalSourceRecord`, an Express API and a repository persistence layer. It does **not** contain the old prototype's `CatalogLeadRecord`, `BulkMetadataLeadInput`, `listCatalogLeads()`, `bulkImportCatalogLeads()` or `CatalogLeadsPanel.tsx`.

Before editing, inspect the actual current versions of:
- `shared/types.ts`
- `server/db/repository.ts`
- `server/routes/adminRoutes.ts`
- `server/routes/api.ts`
- `src/services/api.ts`
- `src/components/admin/AdminSourcesSection.tsx`
- `src/components/AdminStudioView.tsx`
- `src/components/LibraryView.tsx`
- `shared/webSourceExtractor.ts`
- `server/sources/webFetcher.ts`
- existing RBAC, audit-log, tests and scheduler conventions.

Preserve the current Express/repository architecture. Do not move the catalog to Firestore or replace the existing storage system for this feature. Do not assume paths, methods or types from an older snapshot.

## Metadata allowlist

Stage only:
- title and original-language/original-script title;
- author and original-script author name;
- original language and country/region when explicit;
- publisher/platform name;
- direct original-work URL candidate and publisher homepage URL candidate (separate);
- publication status;
- genres, tags, themes and tropes;
- synopsis text only with a recorded permission basis; otherwise synopsis URL only;
- cover URL/attribution with separate public-use approval;
- original chapter count, volume count and physical page count as separate measures, only when the source labels each clearly;
- similar/recommended-work titles from clearly labelled recommendation sections.

Never extract/store:
- original chapter bodies or translated chapters/text;
- chapter names, chapter URLs, release pages, latest translated chapter or translation progress;
- translator names, translator teams, personal translator links or release-group identities/links;
- reviews, ratings, rating totals, comments, discussions, user profiles, reading lists, reader/view counts or rankings;
- private or login-protected information.

Do not mistake the translation site's release count for original chapter count. If ambiguous, leave the field blank.

## Original publisher URL verification

Keep three separate URL concepts:
1. discovery listing URL (private provenance);
2. direct original-work page URL;
3. official publisher/platform homepage URL.

A publisher name does not establish a URL. A source URL displayed by a translation directory or submitted by a user is only a candidate. Never assume it is official.

For every proposed destination:
- permit only safe HTTP(S) links;
- reject credentials, private/local/reserved IPs, unsafe redirects, shorteners and ad redirectors;
- revalidate DNS and each redirect hop to prevent SSRF;
- use strict limits for redirects, response bytes, timeout and request count;
- check relevant terms and robots guidance before fetching;
- fetch only small public metadata, never chapter or release content;
- compare candidate title and author against the destination when available;
- require admin-reviewed official-domain registry membership or explicit manual verification for new domains;
- flag translation/mirror/aggregator domains and personal translator sites;
- save final URL, redirect chain, host, evidence, timestamp and warnings.

Verification states: verified exact work page, verified publisher homepage, needs manual review, unverified, suspected unauthorized, rejected. A homepage is not an exact work page. A successful HTTP response is not proof of an official publisher.

A heuristic cannot prove that a site is non-pirate. Unknown/suspicious destinations stay private and are not rendered as official links.

## Covers and synopsis rights

Public visibility is not permission to republish. Store cover URL and attribution separately. Do not download/rehost covers unless the recorded license or explicit permission allows it. Do not copy synopsis text without a recorded permission basis. When unsure, keep the cover hidden and store/link to the official synopsis page instead of copying the text.

## Scan engine rules

- Crawl only approved source profiles and their approved seed/catalog paths.
- Never follow arbitrary external links as crawl targets. Validate proposed original-work links separately and narrowly.
- Do not follow chapters, translation pages, reviews, comments, profiles or translator links.
- Respect terms, robots.txt, APIs/feeds, rate limits and access controls. Robots.txt is not a license.
- Do not bypass logins, paywalls, CAPTCHAs, Cloudflare/anti-bot challenges, 403 or 429 responses.
- Do not use proxy rotation, browser impersonation, cookies or CAPTCHA solving.
- Start with one request at a time, at least five seconds between requests, conservative per-run page/record limits and strict time/size caps.
- Back off on 429/5xx and pause after repeated failures.
- Use ETag/Last-Modified when available.
- A changed/new domain requires new admin approval.
- When a source disappears, mark it unavailable and pause it; existing GL:ITR records must remain unaffected.
- Reuse safe URL/DNS validation patterns in the current project, but do not use a content extractor that returns article/chapter body text.

## Data model and persistence

Create a separate private source-profile model and private candidate staging model, or adapt current types only if cleanly compatible. Keep:
- source approval state, approved URLs/scope, approval actor/time and audit trail;
- scan criteria profiles;
- candidate metadata, field evidence, source listing URL, proposed original URLs and verification evidence;
- match reasons and partial-match warnings;
- import/review/reject/quarantine/publish states;
- dedupe key and source-content fingerprint;
- timestamps and admin notes.

Use migrations/defaults so existing JSON database files remain readable. Do not overwrite administrator edits or decisions during future scans. Rejected candidates should be remembered so the next scan does not re-create them.

## Admin UI and server authorization

Extend existing Admin Sources/Admin Studio patterns. All actions must be server-authorized using current RBAC; hiding buttons in the frontend is not security. Add audit-log events for source additions/approvals/pauses/removals, preview scans, scheduled scans, criteria changes, candidate imports, rejections, quarantine, link verification and public publishing.

Provide views for:
- source proposals/unapproved sources;
- approved/paused sources;
- scan criteria profiles;
- discovery results grouped by scan/source;
- candidate details/evidence;
- imported private drafts;
- scan history and errors.

## Scheduler

Use an existing server-side scheduler if appropriate. Do not scan from the browser.
- Scheduler disabled by default.
- Only approved source profiles can be scheduled.
- Manual and scheduled scans use the same allowlist and limits.
- Scheduled scans may create/update private candidates only.
- No automatic metadata import from scheduled scans unless the user explicitly approves each candidate.
- No automatic public publishing.
- Prevent overlapping scans for one profile.
- Provide global pause and per-profile pause.

## Tests and acceptance criteria

Add tests proving:
- unapproved source cannot be scanned on schedule or by ordinary scan endpoint;
- preview requires an explicit admin action, fetches one page maximum and persists no candidate;
- approved source is scanned only within approved paths and page limits;
- changed domain requires new approval;
- filters match allowed metadata and mark missing metadata as partial;
- candidate cards provide discovery listing URL and proposed original/publisher URLs;
- publisher name without a URL does not invent one;
- WTR-Lab/Novel Updates style records exclude chapter/release/translator/review/rating/comment data;
- mirror/pirate-like and personal translator URLs are never auto-published;
- new/unknown original domains require manual review;
- a candidate import requires an explicit administrator action;
- import creates private metadata-only draft and no chapters;
- public publish is a separate action;
- rejected candidates remain rejected on future scans;
- existing reader/library/source/RSS functionality still works.

Definition of done:
- TypeScript/lint and relevant tests pass.
- User can add a source URL, open and investigate it, preview one page and explicitly approve it before routine scanning.
- User can edit search/discovery criteria.
- Scanner finds candidate translated novels only in approved sources and displays clickable evidence links.
- User approves each candidate before metadata import.
- Imported record stays private until explicit public publication.
- No chapters, translations, reviews, ratings, comments or translator/personal links are collected.
- Admin can pause/remove a profile without affecting GL:ITR.
- Do not deploy or publish automatically.

Implement incrementally: inspect code, propose schemas, implement source approval, criteria, private discovery queue, source verification, per-candidate import, separate publication, scheduler and tests. Summarize changed files, schema decisions, tests run and limitations. Preserve unrelated work.
