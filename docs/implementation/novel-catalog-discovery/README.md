# Novel Catalog Discovery — GL:ITR

**Status:** implementation specification only. These documents instruct Google AI Studio how to implement the feature in the existing GL:ITR project. They do not mean a scanner is already installed.

## What this feature does

GL:ITR will have a small, replaceable scanner that checks a handful of external novel-index and translation-directory websites for records that match administrator-defined novel discovery criteria.

Examples of possible sources include Novel Updates, WTR-Lab, Asura-related sites and other sites the administrator chooses. They are temporary discovery sources only, not trusted authorities, reading providers or permanent GL:ITR integrations. A site may disappear, change domains or change its page layout without affecting GL:ITR's core catalog.

## Two approval gates

1. **Approve the source website first.** Add its URL, inspect clickable links to the homepage, catalog pages, terms and robots instructions, optionally preview one page, then explicitly approve the source for routine scans. No recurring scans of an unapproved source.
2. **Approve each novel record for import.** The scanner displays matching candidates with clickable discovery-listing and proposed original-publisher links. The administrator inspects and approves or rejects each item. Approving import creates a private catalog draft only.
3. **Publish separately.** The administrator later chooses which private drafts become public GL:ITR catalog entries. No automated scan or import can publish publicly.

The scanner only examines the approved source websites and paths. It is not an unrestricted crawler of the internet.

## Required documents

- `GOOGLE_AI_STUDIO_PROMPT.md` — English implementation instructions to paste into Google AI Studio.
- `SITE_PROFILES_AND_RULES.md` — explanation of source approval, lightweight site profiles, criteria, allowed metadata and verification.

## Why not apply the uploaded prototype directly?

The uploaded `novel-info-sync.zip` is a reference only. It assumes types and methods such as `CatalogLeadRecord`, `BulkMetadataLeadInput`, `listCatalogLeads()`, and `bulkImportCatalogLeads()` that do not exist in the current GL:ITR `main` branch. It targets `src/components/CatalogLeadsPanel.tsx`, which is also absent.

It reads individual URLs from a manual watchlist rather than offering the desired source-approval and catalog-discovery workflow. Its original-publisher URL handling is not sufficiently verified, and it lacks proper cover-rights handling and source migration controls. Rebuild the useful concept against the current project rather than applying the patch unchanged.

## Metadata that may be staged

Title, original title, author, language, country/region, publisher/platform name, publication status, genres/tags/themes/tropes, permitted synopsis, cover URL with rights status, clearly labelled original chapter/volume/page counts, and similar-title suggestions.

Do not import chapters, translated text, release lists, translator names or links, reviews, ratings, comments, reading lists, user profiles, reader counts or popularity metrics.

Keep separate:
- the discovery listing URL (private provenance);
- the direct original-work page URL;
- the official publisher homepage URL.

Never treat a publisher name as a URL or an unverified source link as official.

## Rights, access and safety

Respect site terms, robots.txt, documented APIs/feeds, rate limits and access controls. Robots.txt is not a license. Do not bypass logins, paywalls, CAPTCHAs, anti-bot controls, 403/429 responses or similar restrictions.

A public cover or synopsis is not automatically reusable. Do not rehost cover art or republish synopsis text without a recorded permission/license basis. Where unclear, keep it private or omit it.

A scanner cannot guarantee that a destination is non-pirate. Unknown or suspicious links remain private and require administrator investigation.

## Current GL:ITR integration points

Inspect the latest versions of:
- `shared/types.ts`
- `server/db/repository.ts`
- `src/components/admin/AdminSourcesSection.tsx`
- `src/components/AdminStudioView.tsx`
- `src/components/LibraryView.tsx`
- `server/routes/adminRoutes.ts`
- `server/routes/api.ts`
- `src/services/api.ts`
- `shared/webSourceExtractor.ts`
- `server/sources/webFetcher.ts`

The project uses `Book` / `BookSummary`, `GlobalSourceRecord`, Express routes and its existing repository layer. Do not assume the prototype's types/components exist. Preserve the current data architecture and existing reader/source/RSS behavior.
