## Current owner-approved design direction

The target is a noticeable **premium modern reading-app redesign**, inspired by Webnovel/Audible-quality UI and the uploaded Alandal reference: near-black/plum surfaces, rose/coral actions, vivid cover-led cards, and simple navigation. See [the current visual direction](docs/GLITR_PREMIUM_READING_APP_DESIGN.md) and [the implementation prompt](docs/GLITR_PREMIUM_UI_APPLY_PROMPT.md). These supersede earlier understated blue/gray editorial mockups. Do not build a generic dashboard or giant cinematic hero.

## Current visual direction (latest owner decision)

The accepted target is a **literary aesthetic with dense-but-readable information density that preserves GL:ITR's existing layout and navigation**. Read `docs/GLITR_LAYOUT_PRESERVING_VISUAL_UPGRADE.md` first, then use `docs/GLITR_AI_STUDIO_VISUAL_UPGRADE_PROMPT.md` in Google AI Studio. These documents supersede earlier experimental layouts where they conflict. Do not build the rejected full-width hero / sidebar dashboard.

# GL:ITR — Google AI Studio Start Here

The GL:ITR redesign instructions are stored in this repository.

## Read these documents in order

1. [Visual redesign specification](docs/GLITR_VISUAL_REDESIGN_SPEC.md) — the target look, design tokens, information architecture, navigation, page layouts, accessibility, and completion criteria.
2. [Product feature blueprint](docs/GLITR_FEATURE_BLUEPRINT.md) — what already exists, what should be preserved, missing workflows, manual source/novel approval, and feature priorities.
3. [Google AI Studio implementation prompt](docs/GOOGLE_AI_STUDIO_REDESIGN_PROMPT.md) — copy the entire prompt into Google AI Studio Build mode after inspecting the currently active workspace.

## Important source-version warning

The uploaded Google AI Studio export dated 2026-12-12 is newer than this repository's `main` branch in at least `src/components/TopBar.tsx`. The ZIP export, not an older version on GitHub, may contain the latest app code. Do not overwrite newer workspace files with older repository files. Reconcile versions first.

## Safe implementation approach

- Work from a new feature branch.
- Do not rewrite the backend, database schema, or API contracts as part of a visual refresh.
- Preserve reader progress, bookmarks, translations, taxonomy, community, creator, wallet, admin, and accessibility features.
- Start with the design foundation and navigation, then Home / Discover / Library.
- Run type checks, tests, and production builds after each phase.

The design brief is requirements documentation only; it does not itself change the application's source code.
