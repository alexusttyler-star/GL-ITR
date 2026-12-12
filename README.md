> **GL:ITR redesign / Google AI Studio:** Start with [AI_STUDIO_START_HERE.md](AI_STUDIO_START_HERE.md). The full brief is in [docs/](docs/).

# Global Library: International Translation Reader (GL:ITR)

A multilingual AI-assisted novel reading web application built with **React**, **TypeScript**, **Tailwind CSS v4**, and a **Node.js / Express** backend. GL:ITR keeps the reading interface decoupled from the translation engine, pre-translates books in the background, supports personal and community glossaries via hover/selection popovers, and automatically tracks reading progress for seamless auto-resume.

---

## Key Features

- **Distraction-Free Reading Interface (`ReaderView`)**
  - Hidden slide-out **Chapter Navigation Sidebar** with book switching, chapter word counts, and Previous/Next chapter controls.
  - Simple top banner with **Chapters** sidebar toggle, **GL:ITR** Home navigation, **Title Search** modal, and **Light / Sepia / Dark** theme switching.
  - Compact pinned top-right translation toggle (`Trans` | `Orig↑` | `Trans↑`), plus full Reader Mode sheet for font size, line height, reading width, font family, and AI model selection.
  - Tap-anywhere navigation pop-up (`Terms in Book`, chapter controls, language/style selectors, `Tap Word` behavior toggle).
  - Automatic scroll & paragraph progress tracking with auto-resume (`localStorage` + backend progress persistence).
- **Interactive Hidden Glossary (`HiddenGlossaryPopover`)**
  - Hover or drag-select any word or phrase to inspect the original term, browse community alternative meanings with reader adoption counts, or apply custom translations for the current novel or all novels (with optional public publishing).
- **Discovery Home & Library (`HomeView`, `LibraryView`, `ImportSourceModal`)**
  - Popular works by category and region, new releases, search and source-language filters, reading-history-based recommendations, and authorized plain-text/chapter import.
- **Decoupled Translation Engine (`server/translation/`)**
  - Modular provider architecture starting with a clearly labeled local **Mock Translation Service** (`mock-translator`), alongside server-key-gated definitions for Gemini, OpenAI, Anthropic, and custom OpenAI-compatible server endpoints.
  - Background book pre-translation queue (`warmAllBooksTranslations`, `ensureChapterAndQueueBook`) prioritizing the active chapter.

---

## Project Structure

```text
.
├── .env.example                  # Environment variable names (no secret values)
├── index.html                    # HTML entry point & typography imports
├── metadata.json                 # Application metadata
├── package.json                  # Dependencies and npm scripts
├── server.ts                     # Express + Vite dev/production server entry point
├── tsconfig.json                 # TypeScript configuration
├── vite.config.ts                # Vite & Tailwind CSS v4 plugin configuration
├── shared/                       # Shared types, text parser, word glossary, recommendations
│   ├── types.ts                  # Book, Chapter, Glossary, Settings & API schemas
│   ├── textParser.ts             # Paragraph splitting, CJK/Latin unit counts, chapter parser
│   ├── wordGlossary.ts           # Interactive word & phrase tokenizer
│   └── recommendations.ts        # Catalog filtering, sorting & reading-history recommendations
├── server/                       # Backend API, database repository, and translation engine
│   ├── db/
│   │   ├── repository.ts         # DataRepository interface & JSON file store implementation
│   │   └── seed.ts               # Multilingual authorized sample catalog & community terms
│   ├── routes/
│   │   └── api.ts                # REST API routes (/api/books, /api/glossary, /api/settings, /api/translation)
│   └── translation/
│       ├── types.ts              # TranslationProvider interface & batch contracts
│       ├── engine.ts             # Provider registry, routing & connection test
│       ├── mockProvider.ts       # Default offline mock translation provider
│       ├── glossaryApplier.ts    # Source & target glossary replacement logic
│       └── bookTranslator.ts     # Priority-chapter + background full-book translation queue
└── src/                          # React frontend source
    ├── App.tsx                   # Top-level state, routing, theme sync & auto-resume wiring
    ├── main.tsx                  # React DOM entry point
    ├── index.css                 # Tailwind CSS v4 & custom Sepia/Dark variants
    ├── services/api.ts           # Typed frontend API client
    └── components/               # Modular UI views, modals, popovers & navigation
```

---

## Environment Variables

Copy `.env.example` to `.env` before configuring optional server-side API keys:

```bash
cp .env.example .env
```

All variables in `.env.example`:

- `GEMINI_API_KEY` — Optional server-side Google Gemini API key.
- `OPENAI_API_KEY` — Optional server-side OpenAI API key.
- `ANTHROPIC_API_KEY` — Optional server-side Anthropic API key.
- `CUSTOM_TRANSLATION_API_KEY` — Optional bearer token for custom OpenAI-compatible server proxies.
- `APP_URL` — Public base URL where the application is hosted.
- `PORT` — HTTP server port (defaults to `3000`).
- `NODE_ENV` — Set to `production` when running a built production bundle.

> **Security Note:** Never expose API keys in frontend source files or `VITE_*` variables. All translation requests and provider credentials remain strictly server-side. If no cloud provider key is configured, the app runs out of the box using the built-in Mock Translation Service.

---

## Local Development Setup

### Prerequisites
- **Node.js** `>= 20` (LTS recommended)
- **npm** (or `bun` / `pnpm`)

### Install & Run

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Start the development server** (runs Express API + Vite middleware on port `3000`)
   ```bash
   npm run dev
   ```
   Open `http://localhost:3000` in your browser. On first launch, the backend automatically seeds `data/GLITR-reader.json` from `server/db/seed.ts`.

3. **Run typechecks and unit tests**
   ```bash
   npm run lint
   npx tsx --test shared/textParser.test.ts shared/wordGlossary.test.ts shared/recommendations.test.ts server/translation/engine.test.ts
   ```

---

## Production Build & Deployment

1. **Build the frontend bundle** (outputs to `dist/`)
   ```bash
   npm run build
   ```

2. **Start the production server**
   ```bash
   NODE_ENV=production PORT=3000 npm start
   ```
   In production mode (`NODE_ENV=production`), `server.ts` serves the compiled `dist/` static assets alongside all `/api/*` endpoints on the configured `PORT`.

3. **Data Persistence**
   - Application data is stored via the `DataRepository` abstraction in `server/db/repository.ts` (defaulting to `data/GLITR-reader.json`). For multi-instance cloud deployments, replace or adapt `JsonFileRepository` with your managed database adapter implementing `DataRepository`.
