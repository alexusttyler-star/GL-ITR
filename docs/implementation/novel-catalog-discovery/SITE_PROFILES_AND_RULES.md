# Lightweight source profiles, approval gates and extraction rules

## 1. Purpose

The scanner monitors a small list of external novel-index or translation-directory websites selected by the GL:ITR administrator. These websites are temporary discovery sources, not trusted publishing systems or permanent GL:ITR integrations.

A source profile is just a configuration record describing where the scanner may look and what metadata it may retain. Use a generic metadata extractor first and optional page selectors only when needed. Do not build a complex plugin architecture.

## 2. Two independent approval gates

### A. Source/database approval

Before a site is routinely scanned, the administrator must be able to see:
- its homepage and canonical domain as clickable links;
- each proposed catalog/listing URL as a clickable link;
- terms and robots links when discoverable;
- the paths/pages that the scanner will access;
- the metadata fields it will collect and ignore;
- the scan frequency and limits;
- source limitations and any warnings.

The administrator can save it as unapproved, preview one page on explicit request, approve routine scans, reject, pause or remove it.

A preview must fetch at most one public catalog/listing page, follow no novel-detail or external links, save no candidate, and display what fields the scanner would collect. It is an optional investigation tool, not automatic approval.

No recurring or full scan may run on an unapproved source. A replacement/migrated domain is a new source and requires fresh approval. Keep previous scan logs.

### B. Novel-by-novel import approval

Candidates found in approved sources appear in a private review queue with clickable:
- discovery listing URL on the source database;
- proposed original work page;
- proposed publisher homepage;
- supporting evidence/field-source references.

The admin can open these links, inspect them, edit the metadata, approve import, reject, or quarantine. Approve-import creates a private catalog draft only. A later, separate Publish action makes it public.

These approval decisions must be recorded with actor and timestamps and must survive future scans.

## 3. Administrator-defined discovery criteria

Allow the administrator to save one or more named criteria profiles. Possible filters:
- approved source websites;
- language and region/country;
- genre, cultural subgenre, theme, trope and tags;
- publication/completion status;
- include/exclude title and author terms;
- include/exclude publisher/platform;
- explicit original word/chapter/volume/page count ranges where such values exist.

Do not infer missing values. Explain when a candidate only partially matches because the source does not provide a selected field. Criteria are used to filter public catalog metadata; they must not require parsing chapters or reading reviews.

The scanner searches only the source pages and catalog paths explicitly approved by the administrator. It is not a general crawler of unrelated websites.

## 4. Source profile fields

A profile may include:
- name and current domain;
- homepage URL;
- approved seed catalog URLs and path prefixes;
- optional public sitemap, feed or API URL;
- extraction mode: standard metadata, configured selectors or isolated parsing rule;
- selectors/labels for novel detail links, pagination, title, author, publisher, original-source link, language, status, genres/tags, synopsis link, cover and recommendations;
- scan delay, max pages/records per run and interval;
- terms/robots review notes;
- state (unapproved, approved, paused, rejected, unavailable);
- approver identity/time and scan history.

Do not include any option for chapter extraction, translator extraction, review/comment extraction or arbitrary whole-domain crawling.

## 5. Generic extractor and optional per-site rules

First inspect JSON-LD, OpenGraph and standard HTML metadata. If these fields are insufficient, use a few configured CSS selectors or labelled-field rules. If the site markup requires custom code, isolate it in a small parser that returns only the permitted metadata DTO.

This per-site parser is sometimes called a "site adapter." In this project it should be a small replaceable implementation detail, not a major subsystem. If the source website disappears or changes layout, pause/replace its profile without changing the catalog data model.

## 6. Field allowlist

Only retain:
- title and original title;
- author and original-script author;
- language and country/region when explicit;
- publisher/platform name;
- candidate original-work URL and publisher homepage URL, separately;
- publication status;
- genre/tag/theme/trope metadata;
- synopsis URL and synopsis text only with recorded reuse permission;
- cover URL and attribution, with a separate recorded public-use status;
- clearly identified original chapter count, volume count and physical page count;
- similar/recommended novel titles from a clearly labelled recommendations section.

Never retain:
- chapter links/names/text, translated text, release tables or latest translated chapter;
- translator names, translator groups, personal translator profiles or personal links;
- ratings, rating counts, reviews, comments, reader counts, ranks or popularity;
- reading lists, user requests/votes, user profiles or community posts.

A translation site's chapter release total is not the original novel's chapter count. Leave ambiguous counts blank.

## 7. Novel Updates-like listings

An Original Publisher text label may show a publisher name without exposing the exact official work URL. Store the publisher name only. Do not invent a URL, assume a publisher homepage from a brand name, or mistake a Novel Updates internal publisher directory page for the publisher's own domain.

Only take similar-title data from a clearly labelled recommendations/related-series area. Exclude release tables, translator/group names, chapter links, reviews, rating metrics, comments, user shelves and profiles.

## 8. WTR-Lab-like listings

A "source URL" submitted by a user or displayed on a translation platform is an untrusted candidate until independently validated. It does not prove official publication.

Keep only explicit bibliographic fields. Exclude translated chapter tables and bodies, translation-progress numbers, AI/MTL provider fields, rating/view/reader metrics, comments, user request/vote details and personal links.

## 9. Destination verification

Keep distinct:
- source discovery listing;
- exact original-work page;
- publisher homepage.

A candidate original URL is only considered verified when:
- it uses safe HTTP(S);
- DNS and each redirect hop are revalidated;
- the final host is in an administrator-reviewed official publisher/platform domain registry or is manually confirmed;
- it is not a translator, mirror, aggregator, shortener or ad redirect;
- it points to a novel detail page, not a chapter/discussion page;
- title and author match where displayed.

A source name or HTTP 200 response is not verification. Unknown destinations require manual review. A homepage must be labelled as a publisher homepage, not an exact novel page.

A scanner cannot prove that every destination is non-pirate. Use evidence-based states and keep uncertainty private. Do not automatically publish suspicious or unknown links.

## 10. Rights and access

- Respect source terms, robots.txt, documented APIs/feeds, rate limits and access controls. Robots.txt is not a license to republish content.
- Do not bypass logins, paywalls, CAPTCHAs, anti-bot challenges or HTTP 403/429 blocks.
- Do not use proxies, browser impersonation, account cookies or CAPTCHA-solving tools.
- Only fetch approved catalog listing/detail metadata paths. Never follow chapter/release/review/comment/profile/translator links.
- Revalidate DNS and each redirect to prevent SSRF; block local/private/reserved IPs.
- Use strict limits for pages, records, delays, redirects, bytes and timeouts.
- Treat site migration as a new source requiring explicit administrator approval.

A visible cover is not necessarily reusable. Do not download/rehost cover art without a recorded license/permission basis. Synopsis text also requires a permission basis; otherwise store only the official synopsis URL.

## 11. Example source profile (illustrative)

```json
{
  "name": "Example novel index",
  "homepageUrl": "https://index.example/",
  "canonicalDomain": "index.example",
  "seedCatalogUrls": ["https://index.example/novels/"],
  "allowedPathPrefixes": ["/novels/"],
  "extractionMode": "configured-selectors",
  "selectors": {
    "novelDetailLinks": "a.novel-card[href]",
    "nextPage": "a[rel='next']",
    "title": "h1",
    "author": "[data-label='Author']",
    "publisherName": "[data-label='Original Publisher']",
    "originalWorkLink": "a[data-label='Original Work']"
  },
  "crawlDelaySeconds": 5,
  "maxPagesPerRun": 10,
  "maxRecordsPerRun": 50,
  "approvalState": "unapproved"
}
```

This is conceptual example data, not a fixed schema requirement. Implement it in the style of current GL:ITR code. The default state must always be unapproved.
