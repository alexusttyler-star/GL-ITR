# GL:ITR — Consolidated Action Plan and Google AI Studio Copy/Paste Pack

This pack consolidates the recent GL:ITR requirements and the current project-export review. It is an addendum to the existing project instructions, not a replacement for the application or its earlier requirements.

## What to do first

1. Open the existing GL:ITR project in Google AI Studio Build. Do not start a new app.
2. Create a checkpoint/backup first. Keep a copy of the current project ZIP or confirm that the project is synced to a repository you can restore.
3. Confirm that the project still contains these documents and ask the builder to read them:
   - `public/assets/aistudio/GLITR_Google_AI_Studio_Master_Instructions_5284813b.md`
   - `public/assets/aistudio/GLITR_Google_AI_Studio_Start_Prompt_71510f5f.txt`
   - `README.md`
   - `security_spec.md`
4. Paste Prompt 0. It is audit-only. Do not let the builder implement anything until it has reported the current state and proposed sequence.
5. Then paste one phase prompt at a time. Review the preview and test the result before moving on.
6. Do not paste API keys into the AI Studio conversation. Add keys through the project's Settings > Secrets panel, as explained below.

## Priority order

**First:** separate the major pages and fix mobile navigation. This is the foundation for the rest of the experience.

**Second:** improve Home, Discover, Library, Profile and Community layouts.

**Third:** repair reader page-turning and accessibility. Preserve Infinite Scroll.

**Fourth:** fix private-community security, then expand chat, book sharing, gifts and guilds.

**Fifth:** expand the international genre taxonomy.

**Sixth:** make translation provider status honest and implement only the integrations that are actually needed.

**Seventh:** verify rights, ads, coin behavior, privacy and launch readiness.

---

# PROMPT 0 — AUDIT THE EXISTING PROJECT ONLY

Paste this first. It must not change code.

```text
We are continuing the existing GL:ITR project. Do not create a new app, rebuild the application, replace the current architecture, or modify code yet.

First read the existing project instructions and specifications:
- public/assets/aistudio/GLITR_Google_AI_Studio_Master_Instructions_5284813b.md
- public/assets/aistudio/GLITR_Google_AI_Studio_Start_Prompt_71510f5f.txt
- README.md
- security_spec.md

Treat these as existing product requirements. This request adds to them; it does not cancel them. Preserve all working functionality and all existing user data.

Audit the current source code against the existing documents and the following newer requirements:
1. Separate Home, Discover, Library, Community and Profile into real destinations. Buttons for major destinations must navigate to their own pages/routes, not scroll to sections of another page.
2. Mobile Home and Discover need a substantial usability and visual redesign. The site is too dense and cluttered.
3. Bookmarks should become a section of Library, and opening a book from Library should resume at that user's saved reading position.
4. The persistent compact chat bubble must remain. Its tabs are Group Chat, Page Comments, Direct Messages and Site Notifications. Its expanded experience must be a separate full Community/chat page, not merely a larger popup.
5. The full chat should feel like a modern version of old-school live chat rooms, with familiar room lists, active conversations, participants and a fixed message composer. Do not copy another service's branding or exact design.
6. Add book sharing and virtual gifts in chat, then private guilds with elected leadership, council, administrators, a shared treasury and cosmetic/community-space unlocks.
7. Expand the genre system beyond fantasy. Separate universal genres, country/cultural subgenres, tropes/themes and country of origin.
8. Repair reader page-turning gestures exactly as defined in the existing master instructions. Preserve Infinite Scroll.
9. Expand accessibility, including color-blind assistance, high contrast, dyslexia-friendly reading, screen-reader compatibility, reduced motion and reading controls.
10. Correct translation provider integrations and API-key status. Do not claim a provider works merely because an API key exists.
11. Preserve non-intrusive advertising, coin display, source-rights safeguards and all security requirements in the existing master instructions.

Inspect the actual code. Report:
- What is already implemented and working.
- What exists but is incomplete or misleading.
- What is missing.
- Which existing components, routes, data models and APIs can be reused.
- Any data migrations required.
- Any security, copyright, payment-provider, API, cost or hosting dependencies.
- A phased implementation sequence with tests and rollback points.

Pay special attention to these known issues from the current export and verify whether they still exist in the current project:
- Home and Discover were implemented inside the same HomeView and Discover navigation used scrollIntoView rather than a separate route.
- The mobile navigation showed Home, Discover, Library, Bookmarks and Glossary, leaving Community out of the five primary destinations.
- The translation provider catalog listed several providers, but the translation engine had a live Gemini adapter and a custom OpenAI-compatible endpoint while several other listed providers fell back to Mock Translation.
- The provider test could report a provider as ready based on detecting a key without actually contacting that provider.
- Private group-message retrieval did not visibly enforce membership in the route/repository call. Audit this carefully and confirm whether it has been fixed.

Do not assume these findings are still true without checking the current code. Do not invent completed functionality. Do not change code during this audit. Return the audit and proposed implementation plan, then wait for my next instruction.
```

---

# PROMPT 1 — FIX NAVIGATION AND REDESIGN THE MOBILE EXPERIENCE

Use after reviewing the audit. This is the first implementation phase.

```text
Implement the navigation and mobile UX phase only. Do not rebuild GL:ITR or change unrelated backend systems. Preserve existing data and working features.

PRIMARY NAVIGATION
Create five distinct primary destinations:
- Home
- Discover
- Library
- Community
- Profile

On mobile, show these five destinations in the bottom navigation with clear icons and readable labels. Community must be directly accessible from this navigation. Keep the persistent chat bubble independent from the Community destination.

Home, Discover, Library, Community and Profile must each have their own route/page component. Do not implement major navigation by scrolling to a section of another page. Remove scrollIntoView navigation between Home and Discover. Use real navigation, support browser back/forward, direct URL loading and page refresh. Keep internal scrolling only for sections within a page where it is appropriate.

Every visible button must have a real action. A button that is only decorative must not look interactive. Do not create buttons that merely scroll when their label implies opening another destination. Do not leave dead links, placeholder actions or duplicate navigation controls.

HOME
Make Home a simple personalized reading dashboard. Prioritize:
1. Continue Reading (most prominent, with cover, progress and Resume action).
2. Recently Read.
3. My Library/reading shelves.
4. Recommendations.
5. Popular and Trending.
6. New Releases.
7. Optional Community Activity.

Remove large discovery filter panels from Home. Do not duplicate the entire catalog on the Home page.

DISCOVER
Build a dedicated Discover page with search, Popular, Trending, New Releases and For You sections; genre browsing; country of origin; original language; translation language; completion status; and advanced filters in an accessible collapsible panel or bottom sheet. Use consistent book cards, prominent covers and readable metadata. Use a responsive two-column book grid on typical phones and wider layouts on larger screens. Do not place every filter permanently above the results.

LIBRARY
Make Library the home for the user's collection. Organize it into Currently Reading, Want to Read, Completed, Collections, Saved Passages and Reading History. Move existing bookmarks into Saved Passages without deleting or resetting bookmark records. Opening a book from Library must resume at that user's actual last reading position.

PROFILE
Create a proper Profile destination. Organize account details, reading preferences, language settings, accessibility, translation settings, notifications, coins and other personal settings into clear subsections. Do not make the user navigate a long, cluttered account/tools drawer to reach basic settings. Administration remains separate and visible only to authorized staff.

VISUAL DESIGN
The mobile site currently feels dense and cluttered. Establish a coherent design system with consistent typography, spacing, page headings, touch targets, book-cover sizing, card layouts and button hierarchy. Reduce nested bordered containers, excessive decorative borders and competing controls. Retain the existing warm-neutral and blue-accent identity unless the audit identifies a concrete reason to adjust it. Aim for familiar, intuitive consumer reading-app navigation, not a futuristic dashboard or generic admin interface.

RESPONSIVE TESTING
Test small and large mobile screens, portrait and landscape, tablet and desktop. Verify navigation, browser back/forward, direct page loading, refresh, reading resume, chat bubble access and all major buttons. Do not move on to other feature phases until this phase builds and its tests pass. Report changed files, tests and remaining issues.
```

---

# PROMPT 2 — REPAIR READER PAGE TURNING AND ACCESSIBILITY

This preserves the exact page-swipe meaning previously clarified.

```text
Implement the reader and accessibility phase. Do not alter the reader's meaning or silently replace one reading mode with another. Preserve working Infinite Scroll behavior.

CRITICAL PAGE-TURNING DEFINITION
The user means the direction of the page-turning gesture performed by swiping directly across the reading surface, including the center of the page. This is not bottom navigation, on-screen arrows, edge-only gestures, ordinary scrolling or text direction.

For paginated reading:
- Left-to-Right page progression: swipe left to advance; swipe right to go back.
- Right-to-Left page progression: swipe right to advance; swipe left to go back.
- Bottom-to-Top page progression: swipe up to advance; swipe down to go back.

The entire page surface must detect deliberate swipes. Do not restrict detection to screen edges. Provide accessible alternative controls for users who cannot swipe. Distinguish deliberate page-turn gestures from taps, text selection, link activation and ordinary scrolling. Include a small interactive preview of the selected page-turning direction in settings.

Keep these concepts separate:
- Page-turning direction controls gesture and page progression.
- Text direction controls the direction of text glyphs and paragraph layout.
- Vertical writing/typesetting is a separate typography option.
- Infinite Scroll is a separate reading mode and must retain its existing behavior.

Do not set dir="rtl" merely because the user selected Right-to-Left page progression. Do not reverse the paragraph array to simulate Bottom-to-Top page turning. Do not scroll the entire browser window to implement a reader page turn.

Paginated layout must adapt to screen dimensions, font size, line spacing and user settings. Do not group exactly three paragraphs per page as a fixed rule. Maintain paragraph order and content. Preserve bookmark anchors, reading progress, saved offsets and resume position when users change reading settings or page layout.

ACCESSIBILITY CENTER
Create organized accessibility settings with user-adjustable controls and presets. Include:
- Color-vision assistance presets for protanopia, deuteranopia and tritanopia.
- High-contrast light and dark modes with clear focus indicators and stronger boundaries.
- Larger text, magnification and readable layout options.
- Dyslexia-friendly font options, including standard readable sans-serif options and optional specialist fonts where licensing permits.
- Adjustable letter, word, line and paragraph spacing.
- Left-aligned reading as an option; do not force full justification.
- Background tint choices and a reading ruler/focus highlight.
- Screen-reader labels, semantic reading structure and keyboard navigation.
- Reduced motion and simpler/reduced-distraction presentation.
- Captions/transcripts for audio and visual notification alternatives.
- Larger touch targets and alternatives to swipe-only controls.
- Text-to-speech controls and independent narration speed/volume.

Do not communicate important information through color alone. Personal accessibility preferences must override book themes, guild themes and decorative customizations.

BRAILLE AND HAPTICS
Prioritize compatibility with Android TalkBack, iOS VoiceOver and supported external refreshable Braille displays. An ordinary phone vibration motor cannot reproduce a true six-dot tactile Braille cell. Treat any timed-vibration Braille-like mode as an experimental, user-configurable prototype, not a replacement for screen readers or refreshable Braille hardware. Clearly explain its limitations.

VOICE CONTROL
Treat push-to-talk voice commands as a future or optional feature. Do not make the app continuously listen by default. Provide commands only when speech recognition is available and disclose when audio may be processed by an external service.

TEST all three page-turn directions across the center of the reading page, both directions of travel, text selection, taps, links, Infinite Scroll, bookmarks, saved offsets, screen readers and narrow mobile screens. Report exact results.
```

---

# PROMPT 3 — COMMUNITY, CHAT, BOOK SHARING, GIFTS AND GUILDS

Do the security repair before adding private guild functionality.

```text
Implement the Community expansion in stages, reusing the existing messaging system. Do not remove or replace existing group chat, page comments, DMs, notifications, bots or the persistent chat bubble.

FIRST: PRIVATE COMMUNITY SECURITY
Audit every private-group and guild read/write API. Require a verified signed-in identity and enforce current membership and role permissions on the server for every private resource. A hidden button or unpredictable group ID is not security.

The current export showed a group-message retrieval route that called the repository using only groupId and did not pass the requesting user's identity into the message lookup. Verify whether this is still present. If so, fix it before adding new private group features. Audit messages, member rosters, invitations, council channels, meetings, ballots, treasury records and private bookshelf data. Add tests proving that a non-member cannot read or modify private resources.

PERSISTENT CHAT BUBBLE
Preserve the compact floating chat bubble and its side tabs:
- Group Chat
- Page Comments
- Direct Messages
- Site Notifications

Do not convert the bubble into the whole Community experience. It remains quick access.

FULL COMMUNITY EXPERIENCE
The expanded experience must be a separate full-page Community destination, not simply a larger popup. It should have an old-school live chat room atmosphere inspired by the usability of MocoSpace and Telegram, without copying their branding or exact screens.

On mobile, use a full-screen active conversation, room selector/drawer, room title and description, member count/online indicator, chronological message stream, readable avatars and timestamps, replies/reactions, pinned messages, spoiler controls and a composer anchored at the bottom. Include clear actions for sharing a book or sending a gift.

On desktop, use a room/conversation list on the left, active conversation in the center and participants/room details/shared books on the right. Keep moderation, block, report and anti-spam tools.

BOOK SHARING
Allow a user to share a novel into a group, guild or DM as an interactive book card containing cover, title, author, genre/tags, language, completion status, optional message and an Open Book action.

When a recipient opens a shared book, resume their own saved position if they already read it. If the sender shares a specific chapter or passage, open that shared location only with an appropriate spoiler warning. If the recipient has no saved position, open the shared chapter if specified or the normal book introduction otherwise.

VIRTUAL GIFTS
Add individual virtual gifts and group gifts inspired by social reading communities. Support a gift catalog, sender/recipient, optional message, animation/presentation, gift history and a user setting to reduce or disable animations. Consider group Gift Envelopes as a later sub-phase.

Use the existing Gold and Silver coin economy. Show the exact cost and require confirmation before spending. Validate balances and execute deductions/transfers atomically on the server. Use idempotency so retries cannot double-charge. Keep a permanent transaction ledger. Do not add cash withdrawal, gambling, random monetary payouts or cash conversion.

GUILDS
Add Guilds as persistent communities more structured than ordinary reading groups. A guild has a name, emblem, banner, description, charter, visibility/membership settings, member roster, announcements, channels, meetings, elections, shared bookshelves, treasury and customization workshop.

Governance positions:
- Elected Guild Leader.
- Elected Council members.
- Elected Guild Administrators.
- Optional operational roles such as Treasurer, Moderator, Event Organizer and Bookshelf Curator.

Support candidate nominations, defined terms, secret ballots, one eligible member/one vote, election dates, quorum, tie/runoff handling, published results, leadership succession, proposals, confidence votes and recall procedures. Coin contributions must never grant extra votes, elected office, moderation power or immunity from rules. A Founder recognition badge may be retained without giving permanent unelected control.

Keep governance authority separate from chat moderation. The platform's staff retain platform-wide safety and policy authority.

GUILD TREASURY AND UNLOCKS
Members may voluntarily contribute Gold or Silver Coins to a shared guild treasury. Provide a balance, contribution history, transaction ledger, spending proposals, approval rules and auditable spending history. Substantial spending should require the configured council/member approvals. A guild leader or treasurer must not transfer treasury coins into a personal wallet.

Members can collectively unlock guild-wide cosmetics and features such as emblems, banners, chat backgrounds, message bubble styles, color themes, announcement designs, additional shared bookshelves, extra channels and guild-page templates. Individuals may also earn or unlock cosmetic items such as icons, nameplates, frames, badges, titles and personal bookshelf styles.

These are social/cosmetic privileges, not political privileges. Contributions must not purchase votes or authority. Clearly define what happens to unused treasury balances when a guild closes or a member leaves before activating contributions.

GUILD HALL AND SHELVES
Provide a dedicated Guild Hall with identity, charter, leaders/council, member roster, announcements, channels, meeting calendar, proposals, treasury, customization and shared bookshelves. Meetings should support one-time or recurring schedules, descriptions, agendas, reminders, attendance and minutes/notes; voice/video calls are not required for the first version. Shelves may include Guild Favorites, Currently Reading, Completed, Recommendations, Monthly Reading Lists and Member Suggestions.

Link shelf items to catalog entries; do not copy or republish book text. Allow selected shelves to be public while the guild and its discussions remain private. Use approved layout components and themes only; never execute arbitrary user-uploaded HTML, JavaScript or CSS. A member's accessibility settings always override guild decoration.

Build this in stages: security, full Community page, book sharing, gifts, Guild Hall/governance, treasury, then cosmetic customization. Test each stage before continuing.
```

---

# PROMPT 4 — EXPAND THE INTERNATIONAL GENRE SYSTEM

```text
Expand the GL:ITR genre and discovery taxonomy. Do not simply add a long flat list of fantasy labels. Inspect the existing genre, category, country, region and tag models first, then propose a safe migration.

SEPARATE FOUR CLASSIFICATION LAYERS
1. Universal genres: categories that can apply to works from any country.
2. Country/cultural subgenres: traditions and market categories associated with particular countries or literary ecosystems.
3. Tropes and themes: narrative devices and recurring elements.
4. Country of origin: the actual country associated with a work, stored separately from its genres.

UNIVERSAL GENRE STARTER SET
Romance, Fantasy, Science Fiction, Mystery, Thriller, Crime, Horror, Historical Fiction, Contemporary Fiction, Drama, Comedy, Adventure, Action, Slice of Life, Literary Fiction, Family Saga, Coming of Age, Supernatural/Paranormal, War/Military, Political Fiction, Sports, Workplace/Professional, School/Academy, Survival/Post-Apocalyptic, Dystopian, GameLit/LitRPG, Spiritual/Religious Fiction, Poetry and Essays.

COUNTRY/CULTURAL STARTER EXAMPLES
Use the following as candidate subgenres to research and seed, not as claims that each item is equally popular:

China: Xianxia, Wuxia, Xuanhuan, urban fiction, historical fiction, ancient/modern romance, game fiction, science fiction, mystery and supernatural fiction.
Japan: Isekai, light novel, high/low fantasy, contemporary fantasy, romantic comedy, historical/period fiction, human drama, mystery, horror, science fiction and VR/game fiction.
South Korea: Regression/Return, Reincarnation, Hunter/Gate, Academy Fantasy, Murim, Tower/Dungeon, Romance Fantasy, Historical Romance, Profession/Workplace Fiction and Game-System Fiction.
Vietnam: Romance, historical fiction, martial-arts fiction, cultivation fantasy, school life, urban fantasy, mystery, horror and family/social drama.
Indonesia: School/Campus Romance, religious romance, teen fiction, family drama, horror, paranormal, suspense, thriller and fantasy.
Malaysia: Romance, historical fiction, family/social drama, crime, thriller, fantasy and religious/spiritual fiction.
Thailand: Romance, fantasy, BL, GL, historical romance, supernatural fiction, horror and mystery.
Philippines: Romance, teen/school drama, family drama, fantasy, horror, mystery, thriller and historical fiction.
India: Romance, family/social drama, suspense, thriller, crime, fantasy, mythology, horror, historical fiction, spiritual/devotional fiction and comedy.
Iran: Persian historical fiction, romance, literary fiction, family/social drama, mystery, crime, political fiction and fantasy.
Turkey: Adventure, science fiction, fantasy, crime, psychological fiction, historical fiction and short stories.
Nigeria and Ghana: Romance, contemporary/family drama, crime, thriller, historical fiction, folklore-inspired fantasy, urban fiction and speculative fiction.
South Africa and Zimbabwe: Contemporary fiction, social/political drama, romance, family saga, crime, thriller, historical fiction, psychological fiction and speculative fiction.
Ethiopia and other Horn of Africa markets: Historical fiction, family/social drama, romance, literary fiction, poetry, mystery, spiritual/religious fiction and folklore-inspired speculative fiction.
Poland and Ukraine: Fantasy, historical fiction, crime/detective fiction, horror, romance, science fiction, war/military fiction and psychological/literary fiction.
Kazakhstan and Mongolia: Historical fiction, epic/adventure fiction, romance, social drama, crime and folklore-inspired speculative fiction.
Myanmar: Romance, historical fiction, family/social drama, horror, mystery/crime, fantasy and contemporary fiction.
Nepal and Bhutan: Historical fiction, spiritual/philosophical fiction, folklore, adventure, romance, drama, mystery and contemporary fiction.

Expand beyond this starter list based on the countries and languages represented in the catalog, including relevant European, North American, Latin American, Middle Eastern, African and South Asian markets. Do not stop at the examples above.

DATA RULES
- Store country using a normalized country record/code (prefer ISO 3166-1 codes) and do not confuse regions with countries.
- “Arab countries” is a regional/cultural grouping, not a country. Tibet is a region, not a sovereign country. Model regions separately where relevant.
- Do not imply that a subgenre is exclusive to one country.
- A novel can have multiple universal genres, multiple subgenres, multiple tropes and one or more properly represented origin/context values where needed.
- Keep BL and GL as genre/relationship classifications where appropriate; do not automatically classify them as adult or explicit.
- Keep explicit-content rating separate from genre.
- Preserve and map all existing genre records during migration. Do not delete categories or strand books with unmapped genre IDs.
- Add admin tools to create, edit, merge, translate and deactivate genre/subgenre records and country mappings.
- Allow localized display names while preserving stable IDs.
- In Discover, allow global genre browsing and filters for country of origin, original language and translation language.

POPULARITY AND RESEARCH
Do not invent popularity rankings or represent guesses as researched facts. Seed proposed country-specific subgenres as “editorial candidate” until verified. Where reliable catalog or market data exists, show the source or basis. Later, GL:ITR's own usage data may inform ordering, but do not allow a small sample to erase less-represented traditions. Provide an administrative way to revise the taxonomy as the catalog grows.

After implementation, report the schema, migration map, number of existing records preserved, sample country/subgenre mappings and tests.
```

---

# PROMPT 5 — FIX TRANSLATION PROVIDERS AND KEY CONFIGURATION

```text
Correct the translation-provider system. Inspect the actual current source before changing it, especially:
- server/translation/engine.ts
- server/translation/types.ts
- server/translation/bookTranslator.ts
- server/translation/mockProvider.ts
- provider configuration and connection-test API routes
- the Translation/AI settings screen
- .env.example

CURRENT EXPORT FINDINGS TO VERIFY
The exported engine had a live Gemini adapter for two catalogued Gemini model IDs and a working custom OpenAI-compatible endpoint path. OpenAI, Anthropic, DeepL, Mistral, Cohere and Qwen were listed in the catalog but did not have their own provider-specific live translation adapters; several fell back to Mock Translation. The provider status catalog mainly checked whether an environment variable existed. For non-Gemini providers, testConnection could report success merely because a key was detected, without making a real provider request.

Do not assume the listed model names or IDs are still valid. Verify each model ID and provider API against the provider's current official documentation before implementing or claiming it is supported. Do not invent model IDs, endpoints, request shapes or capabilities.

REQUIRED STATUS MODEL
The UI and backend must distinguish:
- Adapter not implemented.
- Secret missing.
- Secret present but not verified.
- Connection verified by an actual request.
- Model unavailable/retired.
- Invalid credential.
- Quota/billing limit.
- Provider outage/network error.
- Live translation active.
- Mock translation active.

Presence of a key is not proof that a provider works. A provider must not be labelled “connected” or “ready” until a real minimal test request succeeds.

IMPLEMENTATION
- Keep the Gemini adapter operational using a current supported model ID and the server-side Gemini secret.
- Keep the custom OpenAI-compatible endpoint only when its URL/model/secret configuration is valid and its connection test succeeds.
- Implement other providers only when their official API and model are verified and there is an actual provider-specific adapter. If not implemented, label them “Not integrated yet” and disable selection rather than pretending they are live.
- Do not silently fall back to Mock Translation when a user selected a real provider. Make fallback explicit and visible in the translation result, and give the user a setting to disable fallback.
- Mock Translation must be labelled as a demo/test service, never as real AI translation.
- A connection test should run only when the user requests it, use a minimal harmless test payload, and report the actual result and latency. Do not automatically send billable test calls every time the app starts.
- Show which provider is selected for a translation and whether the result was live or mock.

API KEY SECURITY AND STARTUP BEHAVIOR
- Keep provider secrets exclusively in the server-side environment and read them through process.env.
- Never expose secret values to the frontend, Firestore, logs, analytics or error messages.
- The frontend may receive only safe booleans/status labels such as “secret configured” and “connection verified”.
- The app must not repeatedly ask the developer to paste the same key at every daily development session. Read the existing server secret at runtime and show a stable configuration status. Ask for action only when a required secret is genuinely missing or a connection test fails.
- Do not ask the user to paste keys into this AI Studio conversation or into source code.
- Keep .env.example as a template with variable names and blank values. Never insert real keys into it.
- Do not invent credentials or use dummy keys that could be mistaken for real ones.

Use the exact environment variable names already present in the project unless the audit finds and documents a reason to change them. The current export included:
GEMINI_API_KEY
OPENAI_API_KEY
ANTHROPIC_API_KEY
DEEPL_API_KEY
MISTRAL_API_KEY
COHERE_API_KEY
DASHSCOPE_API_KEY
CUSTOM_TRANSLATION_API_KEY (optional, depending on custom endpoint configuration)

Do not require all of these keys. Only require the key for a provider the user actually chooses to enable. Explain the cost/billing implications before recommending that the user subscribe to additional providers.

After changes, test a real translation through each enabled adapter, test missing/invalid keys, test provider failure, test explicit mock mode and verify no real keys appear in browser bundles or logs. Report which providers genuinely work.
```

---

# PROMPT 6 — ADS, COINS, RIGHTS, PRIVACY AND LEGAL SAFEGUARDS

Much of this is already in the older master document. Use this prompt to verify the behavior in the current code and close gaps, not to duplicate existing features.

```text
Audit and improve the current GL:ITR advertising, coin display, rights, payment and privacy safeguards. Preserve existing functionality and do not claim third-party integrations work unless they are implemented and tested.

NON-INTRUSIVE ADVERTISING
Use restrained placements such as sponsored book cards in Discover, small banners on Home/Discover and optional desktop sidebar inventory. Never insert ads between novel paragraphs, use forced interstitials during reading or autoplay audio ads. Do not attempt to defeat ad blockers. Clearly label sponsored content. Radio, if retained, is optional entertainment and not an ad-impression workaround. Paused or muted playback must not be represented as an audible ad impression.

COIN DISPLAY AND ENTITLEMENTS
Replace confusing “Paid Tier” wording with clear coin artwork/balances only when the UI is actually referring to Gold/Silver Coins. Do not imply coins grant a subscription benefit when the backend is checking a paidTier or subscription entitlement. If an actual subscription tier controls access, represent it separately with an honest membership/plan indicator. Preserve server-side entitlement checks.

FINANCIAL INTEGRITY
Keep purchased and earned coin balances distinguishable. All purchases, gifts, group contributions and spending must use server-side validation, atomic ledger updates, idempotency and auditable transaction history. Do not trust client balances. Do not implement cash-out, gambling or random cash-equivalent payouts. Do not let group/guild contributions buy moderation power or voting weight.

PAYMENT PROVIDERS
Do not label Stripe, PayPal, Patreon or other payment providers as integrated unless there is a working provider checkout, verified webhook handling, correct transaction reconciliation and real provider-side refund handling where applicable. Local database balance adjustments are not proof of an actual payment or refund. Confirm provider policy approval for the specific digital-content business model before enabling monetization. Do not assume adult-content sales are permitted by a payment provider.

COPYRIGHT AND SOURCE RIGHTS
A public website URL or RSS feed does not grant permission to download, translate, store or redistribute copyrighted chapters. Maintain work-level rights information, not merely source-level labels. Distinguish public domain/open license, author/publisher-authorized uses, metadata-only sources, private user-provided material and disabled/under-review sources. For metadata-only or unauthorized sources, do not fetch or store full chapters; show only permitted metadata and official links. Do not automate translation or public redistribution of works without the necessary rights. User uploads must not automatically become public catalog content; keep them private unless the user has the necessary rights and the appropriate approval process is complete. Preserve copyright complaint and takedown workflows.

ADULT CONTENT AND DISCOVERY
Keep adult-content controls separate from genre. BL and GL are not automatically explicit. Keep explicit material hidden from general discovery by default and use clear content labels and the approved access controls. A self-attestation is not a guarantee of legal age-verification compliance; flag any jurisdiction/provider-specific obligations for review rather than claiming the control alone is sufficient.

PRIVACY AND SECURITY
Review Firebase Authentication verification, server-side authorization, Firestore rules, account deletion, personal data retention, chat privacy and audit logs. Sensitive wallet, payment, entitlement, moderation and role changes must be server-controlled. Verify that account deletion removes or schedules deletion of the Firebase Auth account and associated user data as required, not merely the visible profile. Do not claim end-to-end encryption unless it has actually been implemented and independently tested.

Return a findings table showing implemented, incomplete and missing behavior, plus tests and external legal/provider decisions still required. Do not make unsupported claims of legal compliance.
```

---

# PROMPT 7 — FINAL REGRESSION AND RELEASE-READINESS CHECK

```text
Perform a release-readiness audit of the current GL:ITR project after the approved phases. Do not add new features during this audit. Fix only defects directly related to the completed phases and ask before broad architectural changes.

TEST ALL OF THE FOLLOWING:

NAVIGATION AND UI
- Home, Discover, Library, Community and Profile are independent destinations.
- No major destination button merely scrolls to a section of another page.
- Browser back, forward, refresh and direct URLs work.
- Every visible button has a real, verified action.
- Layout works on small and large phones, portrait and landscape, tablet and desktop.
- Mobile navigation is readable, uncluttered and touch-friendly.
- Persistent chat bubble remains available without replacing the Community page.

LIBRARY AND READER
- Existing bookmarks and reading history were preserved.
- Opening a Library book resumes the correct user position.
- LTR, RTL and Bottom-to-Top swipe directions work across the page center and in both directions.
- Text direction is independent from page-turn direction.
- Infinite Scroll retains its prior behavior.
- Text selection, taps, links and ordinary scrolling are not mistaken for page turns.
- Font/spacing changes do not corrupt progress or bookmarks.

ACCESSIBILITY
- High contrast, color-vision assistance, dyslexia options, text size, reduced motion and screen-reader labels work.
- Keyboard and touch alternatives exist for swipe actions.
- User accessibility preferences override decorative themes.

COMMUNITY AND SECURITY
- Existing DMs, comments, notifications and group messages still work.
- The chat bubble and full Community page work independently.
- Non-members cannot read private group or guild messages, rosters or private resources.
- Council-only resources are inaccessible to ordinary members.
- Blocking, reporting, moderation and spoiler boundaries work.
- Book cards open the recipient's own saved position or the correctly shared location.
- Gifts and treasury operations cannot double-charge or create negative balances.
- Election rules enforce one eligible member/one vote and prevent coin-based voting power.

GENRES
- Existing genre records and book mappings were preserved or safely migrated.
- Universal genres, country-specific subgenres, tropes and origin are separate.
- Country and region records are not conflated.
- Books can have multiple genres/subgenres/tropes.
- BL/GL are not automatically treated as explicit.
- Discover filters return correct results.

TRANSLATION
- Each enabled provider has a genuine working adapter.
- A configured key alone does not show a provider as connected.
- Missing/invalid keys, unsupported models, quota failures and outages are reported accurately.
- Mock translations are clearly marked.
- No real API key appears in browser assets, logs or Firestore.
- The app does not repeatedly ask for the same existing secret during normal startup.

RIGHTS, MONETIZATION AND PRIVACY
- Unauthorized RSS sources cannot trigger full chapter ingestion or translation.
- Metadata-only sources remain metadata-only.
- Coin, payment and membership entitlements are not conflated.
- Payment/refund status reflects actual provider events.
- Account deletion and private-data handling are tested.

Run the build, type checking, unit tests, integration tests and relevant mobile/browser checks. Report actual pass/fail results, changed files, known limitations, migration status, external keys/providers still required, and any remaining release blockers. Do not claim production readiness if a required test was not run.
```

---

## API keys: what you personally need to do

### In Google AI Studio Build

1. Open the existing GL:ITR project.
2. Open the project's Settings and find **Secrets**.
3. Check whether `GEMINI_API_KEY` is already present. Google AI Studio Build currently documents automatic server-side setup for Gemini-enabled web apps. Do not create a duplicate if it is already configured.
4. For any additional provider that you decide to use, obtain the key directly from that provider and add a new Secret with the exact environment-variable name used by the app.
5. Save/apply the secret. The server reads it through `process.env`.
6. Ask the app to run its actual **Test Connection** action for that provider. Do not paste the value into the chat prompt.

### Secret names used in the current export

| Provider | Secret name | Do you need it now? |
|---|---|---|
| Google Gemini | `GEMINI_API_KEY` | Check existing secret first |
| OpenAI | `OPENAI_API_KEY` | Only after its adapter is implemented and you choose it |
| Anthropic | `ANTHROPIC_API_KEY` | Only after its adapter is implemented and you choose it |
| DeepL | `DEEPL_API_KEY` | Only after its adapter is implemented and you choose it |
| Mistral | `MISTRAL_API_KEY` | Only after its adapter is implemented and you choose it |
| Cohere | `COHERE_API_KEY` | Only after its adapter is implemented and you choose it |
| Qwen / Alibaba Cloud | `DASHSCOPE_API_KEY` | Only after its adapter is implemented and you choose it |
| Custom endpoint | `CUSTOM_TRANSLATION_API_KEY` | Only if your custom endpoint requires it |

You do **not** need to obtain every key. Start with the Gemini integration that is actually supported in your code, then decide whether another translation provider is worth the additional account, billing and maintenance.

Google's current Build-mode documentation: https://ai.google.dev/gemini-api/docs/aistudio-build-mode

It states that Gemini-enabled web apps receive a server-side `GEMINI_API_KEY` secret automatically, and that API keys are not exposed to the browser. If you download/deploy the application outside AI Studio, configure the environment variable in that hosting environment instead.

### Important: the repeated key prompts

The coding agent should not repeatedly ask you to re-enter a key that is already saved. The application should read its existing server-side secret at runtime and show a safe status such as “Secret configured” or “Connection verified.” It must never display the key itself. It should ask for action only when the secret is genuinely missing, rejected or no longer valid.

---

## What is not a task for right now

Do not ask Google AI Studio to implement all of these expansions in one pass. The full guild treasury, elections, animated gifts, all third-party translation adapters, radio monetization and external voice-assistant integrations are larger projects. The priority is to make the existing reader and site easy to use, secure and reliable first.

Do not buy additional API subscriptions until the builder has implemented and tested the matching provider adapter and you have decided that the provider offers a meaningful benefit.
