# GL:ITR — Complete Google AI Studio Product Instructions

**Purpose:** This single document replaces the multi-file ZIP handoff. It contains the product requirements and implementation guidance for the GL:ITR expansion discussed with the owner.

**How to use:** Upload this Markdown file as reference material if the current Google AI Studio interface accepts it. If it does not, copy and paste the `START PROMPT` below into Build mode, then paste the relevant specification sections in stages. Do not ask the agent to build every feature in one pass.

## Critical instruction for the implementation agent

Treat this document as a product specification, not as application source code. Inspect the existing GL:ITR project before making changes. Preserve working functionality. Extend the current application rather than rebuilding it. Verify which previously reviewed code issues still exist; do not assume the codebase is unchanged. Separate repository audit, implementation planning, and code changes. Do not claim a feature is complete until its behavior has been tested.

## Critical reader clarification

When the owner says Left-to-Right, Right-to-Left, or Bottom-to-Top reading options, they mean **the direction of the user's finger swipe across the reading page to turn a page**. This means swiping across the reading surface itself, including its center. It does **not** mean bottom navigation buttons, on-screen arrows, edge-only gesture zones, ordinary scrolling, or the direction individual text characters are displayed. In LTR mode, swipe left advances and swipe right returns. In RTL mode, swipe right advances and swipe left returns. In Bottom-to-Top mode, swipe up advances and swipe down returns. The page-turn animation must follow the selected direction.

## START PROMPT — paste this into Google AI Studio Build mode

Read the attached GL:ITR product instructions as requirements for my existing application. First inspect the current project and compare its existing code, routes, data models, Firebase configuration, security rules, and UI with these requirements. Do not modify code yet. Do not rebuild the application or replace working features. Return an audit identifying what already exists, what is incomplete, what is missing, what is only a visual placeholder, and any security, legal, cost, or external-provider dependencies. Then propose an incremental implementation plan with dependencies and tests. Pay particular attention to the reader page-turning clarification: page turning is controlled by a finger swipe across the reading surface itself, including the middle of the screen—not by bottom navigation controls, edge-only gestures, or text direction. Preserve the working Infinite Scroll mode. After I review the audit, implement one phase at a time and test each phase before proceeding.

---



# 01 MASTER PRODUCT BRIEF

# GL:ITR — Master Product Brief

## 1. Product direction

GL:ITR is intended to be a multilingual novel-reading, translation, discovery, and publishing community. It should become a complete reader and community platform, not merely a translation utility.

The product should combine:

- A reliable, configurable novel reader.
- Translation and terminology tools.
- Discovery and personal recommendations.
- Reader libraries, bookmarks, history, and progress.
- A moderated social community with live chat.
- A flexible Administration Studio.
- A sustainable but unobtrusive monetization model.
- Accessibility that works across the whole product, not just the reader.

## 2. General implementation approach

Inspect the current repository before making changes. Earlier project reviews described a React frontend, Express backend, Firebase Authentication, Firestore, and some JSON-backed catalog/community data. Treat that as historical context and verify the current code. Do not assume every file, route, service, or integration still matches an earlier export.

Extend the existing project incrementally. Preserve current user accounts, books, chapters, translations, bookmarks, reading progress, reading history, preferences, coins, and admin workflows unless a specific change is approved.

Do not undertake a broad refactor simply because it is convenient. Identify the smallest safe change that satisfies each requirement.

## 3. Product experience principles

- Reading is the central activity. Never interrupt novel text with ads or unsolicited popups.
- Users control whether chat, bots, radio, notifications, and optional overlays are enabled.
- The interface should be familiar and easy to navigate before exposing advanced features.
- Mobile and desktop are both first-class experiences.
- Accessibility settings must apply consistently throughout the application.
- Never communicate important information by color alone.
- Keep privacy controls clear and avoid exposing personal reading data to other users or bots without consent.
- Community moderation, copyright/safety decisions, and user protection must never be influenced by paid votes or gifts.

## 4. Homepage and navigation baseline

Preserve or implement the agreed hybrid homepage: personalized reading dashboard first, discovery below.

Suggested homepage sequence:
1. Continue Reading — prominent and resumes the exact reading position.
2. Recently Read.
3. My Library.
4. Bookmarks.
5. Discover — featured, recommended, popular, trending, and new releases.
6. Reading Milestones — secondary rather than dominant.

For new users with no reading history, show a welcome/discovery state and an invitation to browse or import eligible material.

Primary navigation:
- Home
- Discover
- My Library
- Bookmarks
- Glossary

Secondary destinations can include Reading History, Translation Settings, AI Provider Configuration, Account Settings, and Administration (authorized staff only).

Discovery should have distinct destinations rather than putting every category into one endless page. Potential sections include Featured, Popular, Trending, New Releases, Genres, Countries, Languages, Regions/Cultures, Fan Fiction, and Community Recommendations. Use pagination or explicit Load More where appropriate.

## 5. Core feature expansions in this package

- Administration Studio expansion.
- Rights-aware source directory and ingestion controls.
- User-generated tags and preference-driven recommendations.
- Community sentiment indicators.
- Telegram-inspired groups, direct messages, floating chat, and bots.
- Red-envelope-inspired virtual gift packages using the platform coin economy, subject to financial and legal review.
- Non-intrusive advertisements and an optional radio feature.
- A complete Accessibility Center.
- Correct page-turn gesture modes for paginated reading.
- Coin-based visual language replacing unnecessary “Paid Tier” text without changing the underlying entitlement rules by accident.

## 6. Non-negotiable quality requirements

- Server-side authorization for all sensitive actions.
- Audit trails for moderation, administrative, and financial actions.
- Database migrations must be reversible or have a documented recovery plan.
- Tests must verify behavior, not merely whether controls render.
- Do not claim features are complete when they are only mockups or configuration placeholders.
- Report browser, mobile, API, and provider limitations honestly.


# 02 ADMINISTRATION STUDIO

# GL:ITR — Administration Studio Specification

## 1. Goal

Build out the Administration Studio so authorized staff can handle routine operations through the site instead of repeatedly requiring major code changes or AI Studio rebuilds.

Inspect the current admin implementation first. Earlier project review found substantial existing areas, including user management, staff roles, moderator applications, genre management, novel approvals, duplicate detection/merging, source management, RSS monitoring, revenue settings, copyright complaints, analytics, backups, and audit logs. Preserve and extend working modules; do not recreate them unnecessarily.

## 2. Recommended admin areas

### Dashboard

- Operational overview and pending work.
- Pending novel and metadata requests.
- User reports and moderation queue.
- Moderator applications.
- Source health and failed feed checks.
- Copyright complaints and takedown requests.
- Payment and coin transaction alerts.
- Community activity and abuse alerts.
- Recent administrator actions.

### Users and Staff

- Search and inspect user accounts.
- Suspend, restrict, restore, or delete accounts according to policy.
- View account reports and moderation history with role-based access.
- Approve, reject, suspend, and revoke moderators.
- Assign narrowly scoped staff roles.
- Require server-side authorization; users must never be able to grant themselves roles.
- Complete account deletion across authentication, database records, wallet, profile, and applicable stored data, subject to legally required record retention.

### Library Management

- Review and approve novel submissions and metadata edits.
- Edit titles, aliases, summaries, authors, languages, regions, genres, and tags.
- Detect duplicates and merge records while preserving reading progress, bookmarks, translation history, and references.
- Manage chapter corrections and version history.
- Mark a work as ongoing, completed, hiatus, discontinued, or unavailable.
- Manage visibility, restrictions, and takedowns.

### Genres and Community Tags

- Add, edit, merge, retire, and localize genres.
- Review user-suggested tags.
- Detect spelling variants and duplicates.
- Maintain aliases and translations.
- Separate genres, relationship labels, themes, political/cultural topics, content warnings, fiction formats, and maturity classifications.
- Keep LGBTQ+ relationship/identity labels separate from explicit-content classifications.

### Requests and Approvals

- Novel requests.
- Metadata corrections.
- Translation requests and priority queue.
- Moderator applications.
- Tag suggestions.
- Group creation requests where approval is required.
- Appeals and moderation reviews.

### Content Safety and Moderation

- Reports for books, chapters, tags, messages, users, groups, and profile content.
- Case queue with severity, assignment, evidence, resolution, and appeal state.
- Reusable moderation reasons.
- Moderator actions and escalation.
- Spoiler and content-warning enforcement.
- Rate limits, anti-spam controls, and repeat-offender handling.
- Clear separation between content-rating policy and ordinary genre/tag preferences.

### Sources and RSS

- Global source directory with region, country, language, publisher/site identity, source status, last check, feed health, latency, error rate, and permission category.
- Search and filters by country, language, region, and source type.
- A popup/directory view for browsing approved source records.
- Permission categories must be enforced server-side and must be scoped to the permitted activity.
- RSS monitoring can process permitted metadata and links; full text ingestion requires verified work-level rights.

### Monetization

- Coin package configuration and ledger inspection.
- Existing Gold and Silver coin balances and uses, after verifying the current code.
- Membership/supporter configuration.
- Request-vote and priority rules.
- Donation/support links.
- Provider connection status.
- Checkout, webhook, payout, dispute, refund, and reconciliation status.
- Never label a provider integration “active” just because configuration fields exist.
- Refunds must call the actual payment provider API; a local database status edit is not a real refund.

### Copyright and Rights

- Rights complaints and notices.
- Work-level permissions and territory restrictions.
- Source permission records.
- Public-domain/open-license verification records.
- Publisher/author permission records.
- Takedown, counter-notice, and restoration workflow as reviewed by counsel.
- Direct official author/publisher support links.

### Analytics

- Reading activity in aggregate.
- Catalog and search trends.
- Translation feedback and correction rates.
- Community engagement.
- Ad campaign statistics.
- Chat moderation statistics.
- Accessibility feature adoption in aggregate.
- Avoid exposing sensitive individual reading histories to staff without a legitimate role-based reason.

### System Management

- Feature flags.
- Maintenance notices.
- Translation/provider configuration.
- Notification templates.
- Retention settings.
- Backups and restore operations.
- Audit logs.

## 3. Administrative controls and safety

- Every privileged operation must have server-side role checks.
- Use least-privilege roles rather than one broad staff permission.
- Sensitive actions should require a reason and be written to an append-only audit record.
- High-impact actions may require a second administrator or confirmation step.
- Record actor, target, timestamp, action, reason, and relevant before/after state, avoiding unnecessary sensitive content.
- Administrators must not be able to silently alter financial ledger history.
- Users must have a route to appeal moderation decisions where appropriate.
- Paid status, coins, popularity, and paid votes must not influence safety or copyright enforcement.


# 03 RIGHTS AND SOURCE INGESTION

# GL:ITR — Rights, Source Directory, RSS and User Contributions

## 1. Product objective

Provide international novel discovery and lawful source integrations while distinguishing metadata discovery from copying, translating, storing, and distributing protected text.

A public URL, RSS feed, or a source's permission to display metadata does not automatically grant permission to download full chapters, translate them, store them, or redistribute them.

## 2. Source permission categories

The source directory should support explicit, enforceable categories such as:

1. **Public-domain / open-license source** — permitted uses depend on the specific work and license terms, including attribution, share-alike, territory, and commercial restrictions.
2. **Publisher/author-authorized source** — record the actual scope, territory, duration, attribution, and permitted uses.
3. **Metadata-only source** — only fields and links that the source's terms and applicable law permit. Do not fetch or store full chapter text under this category.
4. **Private user-provided material** — not automatically eligible for the public catalog or public translation. Keep it private and subject to a clear user declaration and legal review.
5. **Disabled / under review** — no automated ingestion until reviewed.

Earlier code review described three source permission levels (catalog-only, authorized updates, licensed translation). Verify existing values and migrate carefully rather than silently replacing them.

## 3. Work-level rights records

A source-level permission is not enough. A single website can host works with different rights holders and terms.

For each work, where relevant, record:
- Rights basis: public domain, open license, direct permission/license, other counsel-approved basis.
- Rights holder / licensor identity or contact reference.
- Evidence reference and date reviewed.
- Territory and language scope.
- Start and expiration dates.
- Whether metadata may be listed.
- Whether source text may be fetched.
- Whether translation is permitted.
- Whether translated text may be stored.
- Whether public distribution is permitted.
- Attribution requirements.
- Commercial-use restrictions.
- Takedown or revocation state.

Do not infer that a site's general permission covers every title it hosts.

## 4. RSS and source monitoring

For non-authorized sources, support only lawfully permitted metadata polling and a link to the original source. Do not automatically download, translate, cache, or republish complete chapters from sites known not to have the necessary rights.

For rights-cleared sources, provide configurable feed polling and updates within the exact licensed scope.

Operational controls:
- Country, language, and region filters.
- Source health and last successful check.
- Rate limiting and backoff.
- Duplicate detection.
- Failure alerts.
- Manual disable switch.
- Admin review queue.
- Source terms and permission review date.
- Safe URL validation and server-side fetch restrictions to prevent SSRF and arbitrary URL retrieval.

The existing generic URL-fetch or chapter-recrawl endpoints were previously identified as potentially able to retrieve arbitrary public URLs without enforcing source permissions. Re-inspect the current code and close any such bypass before enabling more ingestion.

## 5. User uploads

Do not force users to claim they personally own every uploaded work. Use a more accurate declaration asking them to identify the lawful basis under which they are providing the material and whether it is for private personal use or proposed public sharing.

Keep these paths separate:

- Private personal import: not automatically visible to other users, not automatically added to the public catalog, and not automatically used to train or improve shared systems. Obtain counsel review for the intended model and relevant jurisdictions.
- Public submission: requires a documented basis permitting the specific hosting, translation, and distribution activities.
- Public-domain/open-license submission: capture source and license evidence and comply with its terms.

Do not use a checkbox as a substitute for rights verification or legal review.

## 6. Author and publisher support links

Where lawful and available, show official publisher/author websites, purchase pages, subscription pages, or creator-support links.

- Prefer official destinations, not pirate aggregators.
- Verify links and identify the destination clearly.
- Do not imply that an author support link authorizes translation or hosting.
- Initially send users directly to the official destination without taking a share.
- Add affiliate/referral commissions only after a real agreement exists and the commission is clearly disclosed.

## 7. Copyright operations

Provide a documented complaint and takedown workflow designed with legal counsel. Record notices, affected works, status, decisions, and communications. Do not promise that a generic safe-harbor statement automatically protects the platform.

Before launch, obtain legal review for the actual operating model, territories, private upload behavior, public translation, notices, and repeat-infringer procedures.


# 04 TAGS TASTE AND COMMUNITY SENTIMENT

# GL:ITR — Tags, Taste Profile and Community Sentiment

## 1. User-created tag system

Allow users to suggest new tags, apply existing tags to works where permitted, report incorrect tags, hide tags, and filter discovery.

Use distinct tag families:
- Genres.
- Relationships.
- Themes.
- Political and cultural topics.
- Content warnings.
- Fiction formats.
- Maturity classifications.

Examples may include NATIONALISM, BL, GL, Yaoi, Yuri, Fan-fiction, cultivation, military science fiction, and other community terms.

BL, GL, Yaoi, and Yuri are not inherently explicit. Do not classify a work as adult solely because it depicts LGBTQ+ relationships or characters.

New global tags should enter a review queue. Support aliases, localization, duplicate detection, merging, and retirement.

## 2. Optional taste mini-survey

Create an optional, skippable, repeatable experience under Profile > My Taste.

Show one tag/genre card at a time, with a brief explanation and a few popular series associated with it. Do not require onboarding completion to use the app.

Suggested gestures:
- Swipe left: dislike.
- Swipe right: like.
- Swipe up: neutral / indifferent.
- Swipe down: strong dislike / absolutely dislike.
- Double tap: favorite.

The original concept repeated a negative gesture for both left and down. Make the distinction clear in the interface and provide direct visible buttons as a complete alternative for users who cannot or do not want to gesture.

Users must be able to change or remove each preference later.

## 3. Recommendation behavior

Integrate individual tag preferences into the existing recommendation logic. Earlier code review described recommendation scoring in `shared/recommendations.ts` using reading history, category, region, language, and popularity. Verify the current implementation.

Expected effect:
- Strong dislike: exclude from normal personalized recommendations, unless the user explicitly changes the preference or requests that tag.
- Dislike: substantially reduce recommendation score or exclude according to user setting.
- Neutral: no adjustment.
- Like: increase recommendation score.
- Favorite: strongly increase recommendation score.

A disliked tag must remain discoverable through direct search and explicit browsing. Do not silently block access to books.

Explain how tags influence recommendations and let users disable personalization.

## 4. Community sentiment visualization

Display aggregated community sentiment separately from the individual's taste profile.

The user's color concept:
- Negative community sentiment: shades of red.
- Positive community sentiment: shades of blue, from darker to brighter/royal blue.
- Stronger color indicates stronger and more reliable aggregate sentiment.

Do not calculate intensity from raw vote volume alone. Consider both sample size and consistency of votes. Do not show strong colors until a minimum sample threshold is met. Display count and a plain-language sentiment label or percentage where useful.

For accessibility, color must never be the only signal. Include labels/icons and support high-contrast/color-vision-safe variants.

Guard against manipulation:
- One active vote per user per tag, editable by that user.
- Rate limits and abuse detection.
- No repeated voting for artificial amplification.
- No paid votes or gift-based influence over sentiment.
- Detect suspicious bursts and suppress untrusted activity pending review.

Community sentiment is informational only. A tag's negative score must not automatically ban the tag, hide a work globally, or prevent individual users from accessing it.

## 5. Interaction and privacy

- Keep personal preference records private to the user and authorized recommendation services.
- Publish only aggregated sentiment.
- Do not expose individual users' votes publicly by default.
- Let users reset or export their preference profile where supported.


# 05 COMMUNITY CHAT AND BOTS

# GL:ITR — Community Chat, Direct Messages and Bots

## 1. Overall experience

Build a Telegram-inspired live community system. It should be a substantial community feature but remain optional so readers can use GL:ITR without joining chats.

Provide both:
- A full Community / Messages destination.
- An optional floating chat window on desktop and mobile web.

The floating window must be closable, minimizable, expandable, repositionable where practical, and able to remember the user's preference. Do not cover reader controls or obstruct the text. On narrow screens, use a mobile-appropriate drawer or full-screen chat rather than a tiny unusable overlay.

## 2. Floating window sections

Organize the window into:
- Groups.
- Direct Messages.
- Bots.
- Notifications / Alerts.

Show unread counts and clear notification states. Allow the user to disable badges, sounds, previews, and popup notifications independently.

## 3. Groups

Support:
- Public and private groups.
- Group discovery and invitations.
- Group owner, administrator, moderator, and member roles.
- Membership approval where configured.
- Topic/channel organization where useful.
- Pinned messages and announcements.
- Replies, reactions, mentions, and message editing/deletion.
- Spoiler text and chapter spoiler boundaries.
- Mute, leave, block, report, and group-specific notification settings.
- File/image sharing only with safe type, size, and abuse controls.
- Slow mode, rate limits, and spam controls.

Useful group categories include general discussion, language/country communities, genres, individual novels, and reader-created clubs.

### Novel-specific discussion

Allow discussion groups tied to individual books. Add chapter or reading-progress spoiler boundaries so a reader at chapter 30 can avoid spoilers from chapter 400. Do not reveal a user's reading position to other members without consent.

## 4. Direct messages

Support:
- Message requests from people a user does not follow or know.
- User-configurable who-can-message-me settings.
- Block and report controls.
- Muting and archiving.
- Optional read receipts and typing indicators.
- Message edit/delete rules and retention.
- Abuse-report access for authorized moderators under a documented privacy policy.

Do not describe ordinary private messages as end-to-end encrypted unless genuine end-to-end encryption has been implemented and independently verified. Define retention, backups, and moderator access transparently.

## 5. Bots

Create distinct, opt-in bot functions:

### Platform Notification Bot
- New chapters in followed works.
- Book or metadata updates.
- Request status changes.
- Group invitations.
- Replies to user requests.
- Important account/service notices.

### Recommendation Bot
- Search and suggest novels from natural-language descriptions.
- Use the user's taste profile only when the user has enabled that personalization.
- Example queries: completed cultivation novels without harem romance; military science fiction with strong worldbuilding; Chinese novels with a particular theme.
- Explain why a book was suggested.

### Community Assistant
- Help find groups and books.
- Explain site features.
- Help users locate tags and settings.
- Direct users to reporting/help workflows.

Users must be able to mute or disable each bot independently. Bots must not send unsolicited promotional messages or expose private reading history to other users.

## 6. Moderation and safety

- Message and account rate limits.
- Spam and abuse detection with human review for consequential actions.
- Report workflows and moderator queue.
- Group-level rules and pinned guidelines.
- Role-based moderator permissions.
- Repeat-abuse escalation.
- User block and mute behavior must apply consistently.
- Keep paid status and gifts out of moderation decisions.


# 06 GIFT ENVELOPES AND COIN ECONOMY

# GL:ITR — Gift Envelopes and Coin Economy

## 1. Gift Envelope feature

Add a digital gift-envelope feature inspired by the red envelopes (hongbao) used in Chinese messaging communities. Use the product name “Gift Envelopes” unless the user later chooses a localized name.

Users may send a package of eligible GL:ITR coins to a group or selected recipients.

Initial supported forms:
- Fixed-value gift to one recipient.
- Equal-value group distribution across a chosen number of recipients.
- Private gift to selected members.
- Public group envelope.
- Optional message and visual envelope design.
- Expiration date/time.
- Unclaimed balance returns to sender where allowed by the currency rules.
- History of sent and received gifts.

Start with deterministic, transparent amounts. Do not create randomized payouts or winner-takes-all mechanics.

## 2. Coin rules

Inspect the current Gold and Silver coin system before changing it. Earlier review found coins associated with novel request voting and priority scoring. Preserve existing balances and transaction history.

All coin operations must be server-authoritative:
- Never trust a client-provided balance.
- Validate sender balance and eligible coin type on the server.
- Prevent replay, race conditions, double spending, and duplicate claims.
- Use atomic transactions or equivalent ledger-safe operations.
- Keep a complete immutable transaction ledger with actor, source, destination, amount, type, timestamp, and reference.
- Do not allow negative balances unless an explicitly designed and audited debt model exists; default is no negative balance.

## 3. Purchased versus earned coins

Keep the origin of coin balances identifiable where required by payment-provider rules and the product's accounting model. Do not assume purchased coins and earned promotional coins have identical transfer or refund rules.

Before enabling transfer of purchased coins, obtain review of payment-provider terms, consumer-protection rules, tax/accounting treatment, and applicable law. If necessary, permit envelopes only with non-purchased promotional credits or disable gifting until approved.

Coins should be platform-use-only. Do not add cash withdrawal, cash-out, conversion to real currency, gambling, wagering, or randomized monetary rewards.

## 4. Existing request voting

The earlier product model included Gold and Silver votes on novel requests and a request priority score. Preserve the existing model unless the user explicitly changes it.

Paid votes may prioritize community requests only within transparent limits. They must never affect:
- Copyright or rights decisions.
- Moderation or user appeals.
- Safety reports.
- Staff appointments.
- Community sentiment scores.
- Visibility of abuse reports.

Prevent vote manipulation and publish how priority is calculated.

## 5. Admin tools

Add controls for:
- Gift limits and eligible coin types.
- Minimum/maximum envelope sizes.
- Expiration policy.
- Abuse and fraud alerts.
- Transaction search and reconciliation.
- Reversal/adjustment workflow with reason and audit record.

Administrators must not silently rewrite ledger history. Corrections should be compensating transactions with an audit trail.


# 07 ADVERTISING AND RADIO

# GL:ITR — Non-Intrusive Advertising and Optional Radio

## 1. Advertising objective

Support revenue without damaging the reading experience. GL:ITR is a reading platform, so ads must remain visually restrained and must never interrupt novel paragraphs.

## 2. Initial ad formats

- Clearly labeled sponsored book cards in Discover.
- Small display banners on Home and selected Discover pages.
- Optional desktop sidebar placements where there is enough space.
- Clearly labeled sponsored community placements, if appropriate.
- Future audio sponsorships in an optional radio service.

Do not:
- Insert ads between paragraphs or inside chapter text.
- Autoplay sound or video.
- disguise sponsored content as organic recommendations.
- Use forced interstitials that interrupt reading.
- Shift page layout unexpectedly while a user is reading.
- Attempt to bypass ad blockers or conceal tracking.

Provide responsive placements, ad frequency caps, and user reporting controls. Respect applicable consent and privacy requirements. Clearly disclose sponsorships.

## 3. Optional radio

Create a future-compatible, user-controlled radio feature. Possible programming includes music where licensed, literary discussion, author interviews, language/culture programming, and platform announcements.

Controls:
- Play, pause, stop, mute, volume.
- Station/program selection.
- Schedule and program description.
- Background playback where supported by the browser/device.
- Accessible controls, labels, and transcripts/captions where applicable.
- Clear playing state and persistent user choice.

Radio must never autoplay. It should be possible to keep reading without audio.

## 4. Audio advertisements

Audio ads may be inserted between actual programming segments only when the station is playing and the ad arrangement is properly configured. Do not create artificial impressions from paused or muted playback. Do not claim a low-volume or silent player earns an audible impression. Follow the actual ad provider's measurement and disclosure rules.

## 5. Monetization and providers

Before choosing an ad network, validate current provider policies, eligibility, privacy requirements, geographic availability, and treatment of the platform's content categories. Do not assume a provider will accept the platform merely because the company or account is registered.

Provide a clear “sponsored” label and distinguish advertising from author/publisher support links.


# 08 ACCESSIBILITY CENTER

# GL:ITR — Accessibility Center

## 1. Goal

Create a dedicated Profile > Accessibility Center. Accessibility must apply across Home, Discover, Reader, Library, chat, settings, dialogs, and administration interfaces, not just one reader theme.

Target WCAG 2.2 AA as the baseline and verify current standards during implementation. Do not treat automated scans as sufficient; include keyboard, screen-reader, zoom/reflow, and human usability testing.

## 2. Vision and color vision

### High Contrast
- High-contrast light theme.
- High-contrast dark theme.
- Strong, visible focus outlines.
- Clear component borders and state indicators.
- Text/background combinations meeting WCAG contrast requirements.
- Do not use color as the only status signal.

### Color Vision Assistance
- Color-safe palette.
- Presets to simulate or accommodate protanopia, deuteranopia, and tritanopia.
- Replace red/green-only statuses with text, icons, patterns, or shapes.
- Test charts, tags, vote indicators, gift states, and moderation labels.
- Provide a preview and restore-default control.

A color filter is not a complete solution. The entire interface must be designed so that information remains available without color discrimination.

### Low Vision
- Adjustable text size and line height.
- Interactive magnification lens where feasible.
- Reading line/paragraph focus.
- Strong focus indicators.
- Reduced visual clutter.
- Responsive layouts that still function at high zoom.

## 3. Dyslexia and reading support

Create a configurable Dyslexia Mode. Do not force one font or assume every dyslexic reader has the same needs.

Options:
- Standard readable sans-serif fonts.
- Atkinson Hyperlegible where license and loading arrangements permit.
- Optional OpenDyslexic where appropriate; do not make it mandatory.
- Adjustable letter spacing.
- Adjustable word spacing.
- Adjustable line height.
- Adjustable paragraph spacing.
- Left-aligned text preference.
- Avoid forced full justification.
- Adjustable page/background tint, including cream, pale yellow, pale blue, gray, and custom choices.
- Reading ruler / line focus.
- Dim surrounding text or paragraphs.
- Text-to-speech for selected text, sentence, paragraph, or current page.

Provide presets such as Dyslexia Friendly, Easy Reading, Large Print, and Reduced Distraction. All settings remain independently adjustable.

## 4. Blind-reader and Braille compatibility

Support:
- Semantic HTML and logical headings.
- Correct accessible names and roles for controls.
- Screen-reader announcement of book, chapter, reading position, and navigation state.
- Navigation by heading, paragraph, sentence, word, and character where feasible.
- Keyboard operation without pointer gestures.
- Compatible operating-system screen readers (including TalkBack and VoiceOver).
- Compatible external refreshable Braille displays through platform/browser accessibility support.

Do not build a separate Braille stack that conflicts with the operating system's existing screen-reader support.

## 5. Haptic reading prototype

The user wants an optional haptic system, particularly for users with little or no vision.

Explore timed vibration patterns to encode characters or Braille-cell patterns on supported touchscreens. Treat this as an experimental supplementary interface, not as equivalent to a physical refreshable Braille display.

Requirements:
- Detect device/browser vibration support before showing the control as available.
- Explain limitations and provide a test pattern.
- Adjustable pulse strength only where hardware/browser exposes it; otherwise adjust timing and rhythm.
- Adjustable speed, pause, repeat, and training mode.
- Support user-defined patterns where feasible.
- Use an alternative audio/screen-reader path where vibration is unavailable.
- Do not promise vibration support on iOS Safari or every mobile browser.
- Do not claim a standard phone vibration motor can generate six physically distinct Braille dots.

## 6. User's preferred narration touch zones

For narration/playback mode, provide an optional configurable touch-zone layout:
- Left zone: rewind.
- Middle zone: pause/resume.
- Bottom zone: stop.
- Right zone: fast-forward.

These zones are for narration playback and must not be confused with page-turn gestures. Provide visible and assistive-technology alternatives. Users must be able to customize the map.

## 7. Hearing accessibility

- Captions and transcripts for applicable audio/video.
- Visible state changes for audio alerts.
- Independent volume controls.
- No sound-only notifications.
- Clear playback controls.

## 8. Motor accessibility

- Large, adequately spaced touch targets.
- Keyboard access.
- No required swipe-only action.
- Alternatives to drag, double-tap, long-press, and complex gestures.
- Configurable controls and touch regions.
- Avoid time-limited interactions where not essential.

## 9. Cognitive and sensory accessibility

- Reduced motion.
- Reduced animation and visual effects.
- Clear and consistent navigation.
- Plain-language labels.
- Simplified interface option.
- Adjustable notification frequency.
- No surprise audio or forced popups.
- Focus reading mode.

## 10. Voice commands and external assistants

First create an in-app user-initiated voice command system. Support commands such as:
- Open my library.
- Resume reading.
- Next chapter.
- Previous paragraph.
- Bookmark this passage.
- Read aloud.
- Pause reading.
- Find a novel.
- Open bookmarks.
- Enable magnification.
- Hide explicit content.

Use push-to-talk or an explicit listening session by default; do not continuously listen without clear consent. Disclose when speech recognition is handled by an external service and what data is sent.

Investigate separate integration paths for:
- Gemini / Android system integration.
- Apple Siri / App Intents and Shortcuts.
- Amazon Alexa / Skills.
- Samsung Bixby.

Do not claim these assistants are integrated until the relevant app, skill, permissions, API access, review, and tests exist. Some capabilities may require native companion applications and cannot be delivered by a mobile website alone. Recheck current developer documentation during implementation.


# 09 READER PAGE TURNING AND LAYOUT

# GL:ITR — Reader Layout and Page-Turning Requirements

## 1. Critical clarification from the user

When the user says “Left to Right,” “Right to Left,” or “Bottom to Top,” they mean **the direction of a page-turn gesture performed by swiping a finger across the reading page itself**.

They do NOT mean:
- Bottom navigation buttons.
- On-screen next/previous arrows.
- Edge-only swipe zones or edge controls.
- Ordinary vertical scrolling direction.
- Text direction (LTR/RTL) by itself.

The entire visible reading surface must recognize the page-turn swipe. A user must be able to swipe across the middle of the page; the gesture must not work only when starting at the screen edge.

## 2. Paginated page-turn gesture mapping

For paginated reading, implement these modes:

### Left-to-Right page progression (Western-style book)
- Swipe right-to-left (finger moves left): next page.
- Swipe left-to-right (finger moves right): previous page.

### Right-to-Left page progression
- Swipe left-to-right (finger moves right): next page.
- Swipe right-to-left (finger moves left): previous page.

### Bottom-to-Top page progression
- Swipe bottom-to-top (finger moves up): next page.
- Swipe top-to-bottom (finger moves down): previous page.

The whole reading surface is the gesture area. Do not require an edge-starting swipe. Do not substitute buttons or bottom navigation for the gesture. Buttons and keyboard shortcuts may remain as accessible alternatives, but they are not the feature requested.

## 3. Interaction details

- The page-turn animation should visually follow the selected progression direction.
- Support touch gestures on mobile.
- Distinguish an intentional page-turn swipe from a tap, text selection, link activation, or accidental movement.
- Use a reasonable movement threshold and direction lock so a diagonal movement is not interpreted unpredictably.
- Do not steal gestures from interactive controls, links, text selection, or input fields.
- Provide keyboard and screen-reader alternatives.
- Provide a small animated or interactive preview of the selected page-turn direction in settings.
- Make page-turn direction persistent per user and optionally overridable per book.

## 4. Keep separate concepts separate

The reader must keep these settings distinct:

1. **Layout mode** — continuous/infinite scroll, paginated, or vertical-column typesetting.
2. **Page-turn direction** — left-to-right, right-to-left, or bottom-to-top gesture progression.
3. **Text direction** — automatic, left-to-right, or right-to-left character/line flow.
4. **Writing mode** — horizontal, vertical right-to-left columns, or vertical left-to-right columns for supported scripts.

Selecting RTL page turning must not automatically set the text language direction to RTL. These are independent.

Traditional vertical East Asian typesetting (top-to-bottom character flow with columns progressing right-to-left) is a writing-mode option, not the same as a horizontal page-turn gesture.

## 5. Existing modes and observed problems to verify

The user reports Infinite Scroll works. Preserve it and regression-test it.

An earlier source review observed:
- LTR/RTL pagination divided a chapter into fixed groups of three paragraphs rather than calculating actual page fit.
- RTL text direction was applied to the paragraph container but did not implement proper reverse page progression.
- Bottom-to-Top reversed paragraph order and scrolled the whole browser window rather than a dedicated reader viewport.

Verify these findings against the current repository before changing code. They may have changed since the reviewed export.

## 6. Correct pagination

Pagination must respond to:
- Actual available reading viewport.
- Font family and size.
- Line height and letter/word spacing.
- Paragraph spacing.
- Reading column width.
- Mobile and desktop dimensions.
- Device rotation and browser resize.

Do not split text at fixed paragraph counts. Do not silently truncate or overflow a long paragraph. Preserve logical reading sequence and exact progress anchors.

## 7. Bottom-to-Top mode

When selected in paginated mode, a swipe up advances to the next page and a swipe down returns to the previous page. It is a page-turning mode, not a request to reverse the logical order of paragraphs or to reverse the whole page's DOM reading order.

If the product also offers a continuous bottom-up scrolling mode, label and implement that separately. Do not confuse it with the page-turn option.

## 8. Progress, bookmarks, and layout changes

Preserve:
- Chapter and paragraph identity.
- Position within a paragraph where possible.
- Bookmark anchors.
- Resume position after closing/reopening.
- Chapter completion state.

When font size, page width, theme, or layout changes, restore the reader to the same logical text position rather than the same pixel offset.

## 9. Required tests

Test the full reading surface, including swipes that begin in the center of the page. Verify correct next/previous behavior for all three page-turn modes. Include short and long paragraphs, links, selections, images, resize, rotation, and Infinite Scroll regression tests.


# 10 COIN DISPLAY AND ENTITLEMENTS

# GL:ITR — Coin Visuals and Membership Entitlements

## 1. User-facing request

Replace visible wording such as “Paid Tier” with a visual representation of the platform coins where the label is communicating coin currency or coin-based eligibility. The user prefers coin artwork rather than the literal “Paid Tier” text.

Use the existing Gold Coin and Silver Coin visual identity. Keep the design compact and consistent across the reader, request system, profile, wallet, and relevant dialogs.

## 2. Important distinction

An earlier code review found that:
- Gold and Silver coins were associated with novel request voting/priority.
- Some access or retranslation behavior appeared to depend on a `paidTier` membership flag rather than coin balance.

Re-inspect current code and every UI occurrence before changing it.

Do not make a cosmetic change that falsely implies coins unlock a feature that is actually controlled by a membership entitlement. Do not silently convert membership access into coin spending.

Where the UI is about coin balance or coin cost, use coin images plus numeric value and an accessible label. Where the underlying rule is a membership entitlement, preserve the entitlement and use a suitable visual membership/status indicator without misleading users about what coins do. The visible “Paid Tier” wording should be removed from the relevant user-facing UI as far as possible while keeping the meaning understandable through accessible labels/tooltips.

## 3. Accessibility

Coin artwork must have accessible names. Screen readers should announce the coin type and amount/cost. Do not rely on the image or color alone to distinguish Gold from Silver; use distinct shapes or labels as well.

## 4. Future decision

A possible future model is to charge coins for specific operations instead of a membership tier, but this is a separate product/economy decision. Do not implement it unless the user explicitly approves pricing, eligible operations, and conversion/earning rules.


# 11 SECURITY PRIVACY AND DATA GOVERNANCE

# GL:ITR — Security, Privacy and Data Governance

## 1. General requirement

Inspect the current security model and treat all client input as untrusted. Apply authorization, data validation, wallet updates, moderation actions, and sensitive workflows on the trusted server.

Earlier code review surfaced potential issues. Verify whether each remains present before changing it:

- Custom Firebase token verification rather than the official Firebase Admin SDK.
- Hardcoded admin identity or role checks in multiple locations.
- Firestore rules that may permit users to alter sensitive fields such as contribution tier, completion counts, streaks, or wallet values.
- Account deletion that may remove local records but leave Firebase Auth or Firestore data behind.
- Generic source-fetch/recrawl endpoints that may bypass source permission checks.
- Payment-provider configuration records that may look connected despite not implementing real checkout/webhooks/refunds.

## 2. Identity and roles

- Use Firebase Authentication or the project's verified current identity system.
- Prefer official server-side token verification (for Firebase, use the official Admin SDK).
- Store privileged role claims in server-controlled custom claims or a protected server-side role store.
- Never let a user set their own admin/moderator/staff role through client writes.
- Enforce least privilege.

## 3. Wallet and financial integrity

- All coin changes must be server-side.
- Use atomic operations/transactions to prevent double spending and race conditions.
- Keep an append-only ledger.
- Never accept a displayed client balance as the authoritative value.
- Separate payment-provider status from internal transaction status.
- Real refunds must use provider APIs and record provider references.
- Reconcile webhook events idempotently.

## 4. Account deletion and privacy

Provide a complete account-deletion workflow that considers:
- Authentication identity.
- Firestore and other database records.
- User profile and preferences.
- Bookmarks and reading progress.
- Chat messages and group content, with a documented retention/anonymization policy.
- Wallet records and legally required financial retention.
- Uploaded content and files.
- Third-party services and connected providers.

Explain any retained records and the reason. Do not promise deletion of records that law requires the platform to retain.

## 5. Chat privacy

- Restrict access to DMs and private groups.
- Define moderator access and abuse-report handling.
- Do not send private messages or personal reading history to AI bots unless the user explicitly authorizes that specific use.
- Do not claim end-to-end encryption unless implemented and audited.
- Apply retention, backup, and deletion policies consistently.

## 6. Notifications and voice

- Make browser notifications opt-in.
- Use quiet hours and category-level controls.
- Do not expose message or book titles in lock-screen previews by default without user choice.
- Voice input must be user-initiated and disclose external processing when applicable.

## 7. External services

For Stripe, PayPal, Patreon, ad networks, voice assistants, AI services, and other external systems:
- Review current terms for the exact content and business model.
- Securely store credentials as server-side secrets.
- Never place secret API keys in browser code or source-control files.
- Implement OAuth/API connections, webhooks, signature validation, retries, and error handling as required.
- Do not represent a provider as integrated until end-to-end tests prove it.

## 8. Audit trails

Record sensitive admin, moderation, rights, and financial actions with the acting user, timestamp, target, operation, reason, and reference to the affected record. Avoid placing unnecessary sensitive content into logs.


# 12 IMPLEMENTATION ROADMAP

# GL:ITR — Recommended Implementation Roadmap

Do not build every feature in one pass. The following sequence prioritizes reliability, safety, and dependencies.

## Phase 0 — Repository audit and plan

- Inventory the current code and existing UI.
- Map current routes, components, data models, services, Firebase rules, and external integrations.
- Identify which requested features already exist and what is incomplete.
- Compare the current code to the package requirements.
- Identify migrations, security risks, costs, and external approvals.
- Return an implementation plan and test plan without modifying code.

## Phase 1 — Security and administration foundations

- Verify authentication and server authorization.
- Close client-side wallet/role modification paths.
- Correct admin role management.
- Complete account deletion design.
- Enforce source permissions server-side.
- Add/repair audit logs.
- Clarify provider integration status and payment workflows.

## Phase 2 — Reader reliability

- Preserve Infinite Scroll.
- Repair paginated rendering.
- Implement full-reading-surface swipe page turning for LTR, RTL, and bottom-to-top.
- Separate page progression from text direction and writing mode.
- Preserve reading position and bookmarks.
- Add automated and manual mobile tests.

## Phase 3 — Accessibility foundation

- Semantic controls and keyboard support.
- High contrast and color-safe components.
- Dyslexia and reading presets.
- Text scaling, magnification, focus reading.
- Screen-reader and Braille compatibility.
- Reduced motion and motor-accessible controls.
- Haptic prototype only after core screen-reader support is reliable.

## Phase 4 — Administration Studio completion

- Consolidate the existing admin modules.
- Add source directory rights fields and review workflow.
- Improve tags, requests, duplicate resolution, and moderation.
- Add finance/provider status and audit reporting.
- Add operational dashboards and feature flags.

## Phase 5 — Tags and personalization

- User tag suggestions and moderation.
- Taste mini-survey and reversible preference store.
- Recommendation integration.
- Aggregated community sentiment with sample thresholds and anti-manipulation controls.

## Phase 6 — Community messaging

- Groups and membership roles.
- DMs and privacy controls.
- Floating chat experience.
- Notifications and message moderation.
- Novel-specific spoiler boundaries.
- Bots after privacy and consent controls are in place.

## Phase 7 — Coin gifting

- Review current coin ledger and coin origins.
- Obtain legal/payment-provider review of transferability.
- Implement fixed-value/equal-share Gift Envelopes only after approval.
- Add anti-fraud and reconciliation tests.

## Phase 8 — Advertising and radio

- Start with sponsored book listings and restrained display ads.
- Add campaign administration and frequency caps.
- Develop optional radio only when programming and licensing are defined.
- Add audio sponsorship only after a genuine streaming/ad measurement integration is approved.

## Phase 9 — Voice assistant integrations

- Implement in-app push-to-talk voice commands.
- Test browser/device compatibility and privacy disclosure.
- Evaluate native companion app integrations for Gemini, Siri, Alexa, and Bixby against current developer requirements.

## Phase completion rule

A phase is not complete because the UI appears. It is complete only when its functionality, permissions, data integrity, mobile behavior, accessibility, and acceptance tests have passed. Report incomplete items and known limitations.


# 13 ACCEPTANCE TEST PLAN

# GL:ITR — Acceptance Test Plan

Use this as a minimum validation checklist. Expand it as the implementation agent discovers the current architecture.

## A. Administration and security

- A normal user cannot access admin routes or admin APIs.
- A user cannot grant themselves staff/moderator status.
- Moderators can only perform actions within their assigned scope.
- Admin actions are recorded with actor, target, reason, timestamp, and result.
- Account deletion covers the applicable identity, database, profile, preference, and user-content systems; legally retained records are documented.
- Wallet balances cannot be edited by direct client requests.
- Sensitive Firestore fields cannot be altered through client writes.
- Source-fetch routes enforce work/source permission and safe URL validation.
- Payment integrations are not marked live without successful end-to-end checkout, webhook, refund, and reconciliation tests.

## B. Rights and sources

- Metadata-only sources never trigger full-text chapter fetch or storage.
- A work without a verified rights basis cannot be publicly translated or distributed by the platform.
- Work-level territorial and permitted-use restrictions are enforced.
- Expired, revoked, or suspended permissions stop the corresponding processing.
- Official author/publisher support links are clearly identified and do not imply translation rights.

## C. Tags and recommendations

- Users can suggest tags; unapproved global tags enter review.
- Duplicate tags can be merged without breaking existing references.
- BL/GL/Yaoi/Yuri labels do not automatically trigger adult classification.
- Taste survey can be skipped, repeated, and edited.
- Left/right/up/down/double-tap semantics are distinguishable and have visible button alternatives.
- Disliked tags are excluded or down-ranked according to the preference setting, but remain available through explicit search.
- Favorite tags increase recommendations.
- Community sentiment is aggregated separately from individual taste.
- Small samples do not show misleading strong colors.
- Sentiment cannot be bought or manipulated through coin payments.
- Red/blue sentiment remains understandable in high-contrast and color-vision-safe themes.

## D. Chat and bots

- Users can close, minimize, expand, and disable the floating chat.
- Mobile layout does not cover reading text or controls.
- Private groups and DMs reject unauthorized access.
- Block and report controls work.
- Group moderators cannot exceed their permissions.
- Message rate limits and spam controls work.
- Spoilers can be hidden and chapter boundaries are respected.
- Bots are individually opt-in/mutable/disableable.
- Bots cannot read private reading history or messages without explicit authorization.
- Notification preferences work by category and quiet hours.

## E. Gift Envelopes and coins

- Invalid, insufficient, expired, or duplicate claims are rejected.
- Concurrent claims cannot double spend.
- The total distribution never exceeds the envelope value.
- Unclaimed balance follows the configured expiration/refund rule.
- Ledger is complete and append-only; corrections are compensating transactions.
- Purchased and earned coin restrictions are enforced.
- No cash-out, gambling, or randomized monetary payout exists.
- Paid gifts and coins do not affect moderation or copyright decisions.

## F. Advertising and radio

- Ads are visibly labeled sponsored/advertisement.
- No ads appear between novel paragraphs.
- No audio/video autoplay.
- Frequency caps are enforced.
- Ad blockers are not circumvented.
- Radio is opt-in and user-controlled.
- Paused/muted playback is not falsely recorded as an audible ad impression.
- Sponsorships and commercial relationships are disclosed.

## G. Accessibility

- All primary navigation and reader controls work by keyboard.
- Focus is visible and follows a logical order.
- Screen readers announce control names, state, and reading position.
- High contrast meets applicable WCAG contrast requirements.
- Information is not communicated through color alone.
- Color-safe palettes preserve meaning of statuses and charts.
- Text can be enlarged and pages reflow without loss of functionality.
- Dyslexia settings are customizable and persist.
- Reduced motion suppresses unnecessary animations.
- Touch targets are sufficiently large and spaced.
- Gestures have non-gesture alternatives.
- Haptic option appears only when supported and provides a working test pattern.
- External Braille displays remain usable through platform accessibility support.

## H. Reader page turning

- Infinite Scroll still works as before.
- In LTR page-turn mode, a leftward swipe across the central reading surface advances; rightward swipe returns.
- In RTL page-turn mode, a rightward swipe across the central reading surface advances; leftward swipe returns.
- In bottom-to-top page-turn mode, an upward swipe across the reading surface advances; downward swipe returns.
- Swipes do not need to start at the screen edge.
- Buttons are not the only way to turn pages.
- Page animation follows the selected direction.
- Text direction and page-turn direction can be configured independently.
- Long paragraphs are not truncated or silently overflowed.
- Taps, text selection, links, and ordinary controls are not mistaken for page-turn gestures.
- Resume position and bookmarks remain anchored to the same logical passage after layout changes.
- Portrait/landscape rotation and viewport resizing are handled.

## I. Coin display

- User-facing “Paid Tier” wording is removed where requested and replaced with appropriate coin visuals when the underlying concept is coin-based.
- Screen readers announce coin type and amount.
- Membership entitlement labels are not visually misrepresented as coin balances.
- Existing access checks and wallet balances remain unchanged unless separately approved.


# 14 AI STUDIO EXECUTION PROMPTS

# GL:ITR — Copy-Ready Google AI Studio Prompts

Use these prompts sequentially. Do not paste all phases as a request to build everything at once.

## Prompt 0 — Audit only

Read all the GL:ITR handoff specifications provided with this project. Inspect the current repository and compare it with the requirements. Do not modify code yet.

Return:
1. Current architecture and key files.
2. Existing features that already work.
3. Features that exist partially or are only UI placeholders.
4. Features that are missing.
5. Security, privacy, rights, data-integrity, and payment risks.
6. Data-model and migration changes needed.
7. External services, approvals, credentials, and platform limitations.
8. A phased implementation plan with dependencies.
9. A test plan for each phase.

Verify all earlier code-review observations against the current code. Do not assume they still apply. Do not invent files or claim integrations exist without evidence. Preserve existing functionality. Wait for the next phase instruction after presenting the audit.

## Prompt 1 — Security and admin foundations

Implement the approved security and Administration Studio foundation requirements in `02_ADMINISTRATION_STUDIO.md` and `11_SECURITY_PRIVACY_AND_DATA_GOVERNANCE.md`.

First re-check the current code. Enforce server-side authorization, protect wallet and role fields, validate authentication, secure source-fetch routes, and make audit records reliable. Extend existing admin modules rather than rebuilding them. Do not connect live payment services unless credentials, provider approval, webhooks, and end-to-end tests are available. Add tests and report precisely what is complete and what remains.

## Prompt 2 — Reader page-turn repairs

Implement `09_READER_PAGE_TURNING_AND_LAYOUT.md` exactly.

Critical: LTR, RTL, and Bottom-to-Top refer to the direction of a finger swipe across the whole reading surface to turn the page. They do not mean bottom navigation buttons, edge gestures, or merely changing text direction.

Mapping:
- LTR: swipe left = next; swipe right = previous.
- RTL: swipe right = next; swipe left = previous.
- Bottom-to-Top: swipe up = next; swipe down = previous.

The user must be able to begin a swipe in the middle of the screen. Do not require an edge-starting gesture. Do not substitute buttons for swipe behavior. Preserve Infinite Scroll. Separate page-turn direction, text direction, writing mode, and layout. Test on actual mobile touch behavior where possible.

## Prompt 3 — Accessibility Center

Implement `08_ACCESSIBILITY_CENTER.md`. Start with semantic HTML, screen-reader support, keyboard access, high-contrast themes, color-safe design, dyslexia presets, text scaling, and reduced motion. Then implement low-vision and blind-reader features. Treat haptic Braille as an optional research prototype and test it only on supported hardware/browser combinations. Maintain compatible external Braille display operation through platform accessibility. Add non-gesture alternatives to all important controls.

## Prompt 4 — Tags and recommendations

Implement `04_TAGS_TASTE_AND_COMMUNITY_SENTIMENT.md`. Keep personal preferences separate from public community sentiment. Add moderation for user-suggested global tags, reversible preference controls, recommendation integration, sample thresholds, anti-manipulation, and accessible red/blue sentiment displays. BL, GL, Yaoi, and Yuri must not automatically be classed as explicit.

## Prompt 5 — Community messaging

Implement `05_COMMUNITY_CHAT_AND_BOTS.md`. Begin with groups, DMs, roles, privacy, reporting, rate limits, and the optional floating chat window. Add novel spoiler boundaries. Add bots only after opt-in, data-scope, and notification controls work. Do not claim ordinary DMs are end-to-end encrypted.

## Prompt 6 — Gift Envelopes

Implement `06_GIFT_ENVELOPES_AND_COIN_ECONOMY.md` only after the existing wallet ledger has been audited and transferability has been reviewed against payment-provider requirements and applicable law. Start with deterministic fixed-value/equal-share envelopes. Do not introduce gambling, cash-out, randomized rewards, or silent ledger edits. If purchased coins cannot be transferred under the applicable rules, restrict gifting to an eligible promotional balance or defer the feature.

## Prompt 7 — Advertising and radio

Implement `07_ADVERTISING_AND_RADIO.md`. Start with labeled sponsored listings and restrained display placements. Do not place ads in chapter text, autoplay media, or circumvent ad blockers. Treat radio as an optional future feature. Do not record paused/muted playback as an audible ad impression.

## Prompt 8 — Coin visual cleanup

Implement `10_COIN_DISPLAY_AND_ENTITLEMENTS.md`. Replace the requested user-facing “Paid Tier” wording with the coin visual language where it refers to coin-based functionality. Do not imply that coins unlock a membership-controlled feature. Preserve current entitlement checks and balances. Do not change the economy without explicit approval.

## Prompt 9 — Final regression and release-readiness review

Run the acceptance checklist in `13_ACCEPTANCE_TEST_PLAN.md`. Test desktop and mobile, especially page-turn swipes across the center of the reading surface, Infinite Scroll regression, screen-reader operation, high contrast, wallet integrity, chat privacy, and administration permissions.

Return:
- Files changed.
- Data migrations performed.
- Tests run and results.
- Manual tests still needed.
- External integrations not completed.
- Known browser/device limitations.
- Security and rights issues still requiring human/legal review.

Do not report a phase as complete if critical acceptance tests have not passed.


# 15 OPEN DECISIONS AND GUARDRAILS

# GL:ITR — Open Decisions and Guardrails

This file prevents the implementation agent from inventing product decisions that have not yet been made.

## Decisions that are established

- Keep the existing application; extend, do not rebuild.
- The homepage should use a familiar hybrid layout: personal reading dashboard first, discovery below.
- Preserve working Infinite Scroll.
- Page-turn direction means finger swipes across the full reading page, including the center of the screen, not edge gestures or bottom navigation.
- LTR: swipe left advances; swipe right returns.
- RTL: swipe right advances; swipe left returns.
- Bottom-to-Top: swipe up advances; swipe down returns.
- Page-turn direction is separate from text direction and vertical writing mode.
- The floating chat is optional.
- Users may opt in to groups, DMs, bots, and notifications separately.
- The user wants Chinese-inspired Gift Envelopes.
- The user wants a low-friction explicit-content switch and does not want ID, payment-card, facial, biometric, or third-party identity checks as the product's preferred approach. Legal review is still necessary; do not claim self-attestation guarantees compliance.
- BL, GL, Yaoi, and Yuri are not inherently explicit.
- The user wants high-contrast, color-blind-friendly, and dyslexia-friendly options.
- The user wants haptic patterns and external Braille-device support investigated.
- The user wants voice commands and possible Gemini, Siri, Alexa, and Bixby integrations investigated.
- The user wants the visible “Paid Tier” wording replaced by coin imagery, but that does not itself approve changing membership/coin entitlement logic.
- Ads should not interrupt novel text or autoplay.

## Decisions that still require explicit product approval

- Whether the Gift Envelope can use purchased coins, earned coins, or only a restricted promotional balance.
- Whether coin transfers between users are enabled at all.
- Whether to replace any membership-gated feature with coin-based payment. No such change is approved by this package.
- Exact coin prices, gift limits, expiry periods, and any membership benefits.
- Exact ad network, campaign rules, and radio programming/licensing.
- Exact data retention rules for chat, DMs, user uploads, and deleted accounts.
- Native companion apps and which external voice assistants to support first.
- Exact haptic encoding and tactile training design; this requires testing with blind users.

## Legal/provider reviews required before launch

- Work-level copyright permissions, private import model, translation, hosting, public distribution, and takedown operations.
- Adult-content rules by relevant territory and the limitations of self-attestation.
- Payment provider terms for the platform's content, coins, subscriptions, and gifting.
- Patreon/Stripe/PayPal or any other provider's current policies and written approval where necessary.
- Advertising consent, privacy, and measurement compliance.
- User-generated content, chat moderation, and data retention.

## Do not invent these assumptions

- Do not assume RSS grants chapter-reproduction rights.
- Do not assume a source's general permission covers every work it hosts.
- Do not assume a configured payment provider is live.
- Do not assume a conventional phone vibration motor is a physical Braille display.
- Do not assume a browser can deeply integrate with every native voice assistant.
- Do not assume coin balances and paid membership entitlements are interchangeable.
- Do not infer that every Asian book uses the same writing or page-turn direction.
