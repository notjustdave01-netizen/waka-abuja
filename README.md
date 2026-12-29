# Waka 3.0 — Abuja Public Transport Journey Planner

> **Your city. Your route. Your move.**

Waka 3.0 is a mobile-first, local-first React + TypeScript public transport journey planner for Abuja, Nigeria. It is designed as a private pilot test application focused on real Abuja commuting pain points: exact boarding landmarks, road sides, driver destination calls, observed fare ranges, transfers, and manual step-by-step trip guidance.

## Key Capabilities

- **Progressive Journey Planner (`/`)**: Autocomplete with Abuja districts, markets, junctions, landmarks, and alternate spellings (e.g. *Area 1*, *Gwarimpa*, *CBD*, *PW*), departure period selection, mode/budget/transfer/walking filters, and independent **Cheapest**, **Fastest**, **Easiest**, and **Balanced** recommendations.
- **Directional Graph Routing Engine (`src/engine/router.ts`)**: GTFS-inspired directed weighted graph. `A → B` never implies `B → A`. Never fabricates routes or computes fares from hashes/multipliers. Preserves separate per-vehicle car-hailing comparison on `Lugbe → Garki Area 1`.
- **Strict Demo vs Verified Mode**: Demo fixtures are visibly labelled everywhere. Verified Mode shows an honest empty state until pilot fieldwork observations are approved.
- **Guided Trip Mode (`/guided`)**: Manual step-by-step progression (`"I'm at this landmark"` → `"I'm on the right side"` → `"I've boarded"` → `"I've arrived"`) persisted in IndexedDB so trips survive reloads. Zero simulated GPS.
- **Interactive Abuja Schematic Network Map (`/explore` & desktop side column)**: Explicitly labelled schematic transit topology with zoom controls, route highlighting, legend, clickable stop departure sheets, and transparent coverage indicators — no invented lines over real streets.
- **Abuja Street-Smart Guide (`/explore`)**: Practical cards and custom diagrams covering boarding points, confirming fares, transfer hubs, Bus vs Shuttle vs Keke (Okada removed), and local vocabulary.
- **Saved Journeys & Directional Commute Calculator (`/saved`)**: Offline journey snapshots, "Plan again" / "Reverse journey", favourites, recents, and a weekly/monthly calculator evaluating outward and return fares independently.
- **Community Fieldwork & Pilot Review Workspace (`/community`)**: Local-first observation logging, issue reporting, JSON/CSV export, validated JSON import (deduplicating and blocking auto-approval), and pilot review statuses.
- **Local-First & Offline-Capable PWA**: Zero Supabase, zero cloud auth, zero API keys. Uses IndexedDB (`WakaRepository` interface ready for a future API), LocalStorage for lightweight preferences, and a Service Worker (`public/sw.js`) for offline app shell caching.

## Project Structure

```text
src/
├── components/         # AppShell, custom SVG line Icons
├── data/               # Abuja locations, demoNetwork, verifiedNetwork, streetGuide
├── engine/             # search, directional router, guidedSteps, commuteCalculator, format
├── features/
│   ├── map/            # AbujaSchematicMap
│   └── planner/        # LocationAutocomplete, JourneyDetail
├── pages/              # PlanPage, ExplorePage, SavedPage, CommunityPage, ProfilePage, GuidedTripPage
├── storage/            # WakaRepository interface, IndexedDB implementation, preferences, exportImport, WakaContext
├── styles/             # tokens.css, app.css
├── tests/              # Vitest unit & integration tests
└── types/              # GTFS-inspired transport TypeScript entities
e2e/                    # Playwright mobile (320px, 390px) & desktop E2E tests
docs/                   # Product critique, redesign rationale, QA report
```

## Development Commands

```bash
npm install          # Install dependencies
npm run dev          # Start local Vite dev server
npm run typecheck    # Run strict TypeScript check
npm run build        # Build production bundle to dist/
npm run preview      # Preview production bundle locally
npm test             # Run Vitest unit & integration tests
npm run test:e2e     # Run Playwright E2E tests (320px, 390px, desktop)
```

## Separate Private Test Deployment on Netlify

To preserve the existing live `waka-abuja.netlify.app` site during the private pilot:

1. Create a **new, separate Netlify site** (e.g., `waka-abuja-pilot` or a password-protected / unlisted Netlify site) connected to the `waka-3.0` branch of this repository.
2. Netlify will automatically read `netlify.toml`:
   - **Build command:** `npm run build`
   - **Publish directory:** `dist`
   - **SPA fallback:** `/* -> /index.html (200)`
3. Do **not** deploy this branch over the existing `waka-abuja` production site until pilot acceptance criteria are met.

## Documentation

- [Product Critique, Redesign Rationale & Pilot Strategy](docs/CRITIQUE_AND_REDESIGN.md)
- [QA Report & Acceptance Checklist](docs/QA_REPORT.md)
