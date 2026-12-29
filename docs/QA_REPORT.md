# Waka 3.0 — QA Report & Acceptance Checklist

## Automated Test Summary

| Suite | Command | Result | Coverage |
| :--- | :--- | :--- | :--- |
| TypeScript Strict Check | `npm run typecheck` / `tsc -b` | **PASS** (0 errors) | Full `src/` + Vite/Vitest/Playwright configs |
| Production Build | `npm run build` | **PASS** (`dist/` generated) | React 19 + Vite 6 bundle + PWA assets |
| Vitest Unit & Integration | `npm test` | **PASS** (20/20 tests across 3 files) | Autocomplete, directional router, filters, commute calculator, IndexedDB, JSON/CSV export/import, guided trip, community workflow, Verified Mode |
| Playwright E2E | `PLAYWRIGHT_CHROME=/usr/bin/google-chrome npm run test:e2e` | **PASS** (9/9 across `mobile-390`, `mobile-320`, `desktop`) | Zero horizontal overflow, Plan → Detail → Guided Trip → reload persistence, navigation across all 5 tabs |

---

## Feature Acceptance Checklist

- [x] **Origin/destination search & alternate names**: Verified in `src/tests/router.test.ts` (`Gwarimpa`, `CBD`, `Area 1`, `PW`, district & landmark disambiguation).
- [x] **Reversed & directional routes**: Verified (`Gwarinpa → Berger` direct bus does not imply `Berger → Gwarinpa` direct bus).
- [x] **Unsupported areas & Verified Mode**: Verified (`Mpape` returns `no_coverage`; Verified Mode returns `no_verified_data` with zero invented routes).
- [x] **Same origin & destination**: Verified (`same_location` honest prompt).
- [x] **Direct & multi-transfer journeys**: Verified (`Lugbe → Garki Area 1` direct Bus/Shuttle; `Lugbe → Wuse Market` with explicit Area 1 walking transfer).
- [x] **Cheapest, Fastest, Easiest, Balanced**: Independently computed and labelled with both badge text and colour.
- [x] **Mode, budget, transfer, walking filters & all-disabled state**: Verified (`no_modes_selected`, `filtered_out`, and Reset filters).
- [x] **Per-person vs per-vehicle fare handling**: Verified (`Lugbe → Garki Area 1` car-hailing card explicitly labelled per-vehicle; Waka does not book rides).
- [x] **Fare-range & time-range calculations**: Peak vs off-peak ranges verified; directional Commute Cost Calculator evaluates outward and return independently.
- [x] **Stale data handling**: Verified (`isStale` flagged when > 90 days since last verified date).
- [x] **Interactive schematic map**: Explicitly labelled schematic topology, zoom controls, legend, route highlight, clickable stop departures, mobile Map/List toggle.
- [x] **Manual Guided Trip Mode & reload resume**: Verified in both Vitest and Playwright (manual step buttons, IndexedDB persistence across page reload, no simulated GPS).
- [x] **Saving, reopening, reversing, deleting trips**: Verified in Vitest and Playwright.
- [x] **Community observations, validation, export & import**: Validated JSON import rejects malformed rows, deduplicates, and blocks auto-approval; CSV escaping verified; local Pilot Review Workspace transitions verified.
- [x] **No Supabase / No Okada / Shuttle terminology**: Zero Supabase dependencies, zero Okada references, Shuttle used consistently.
- [x] **Accessibility & touch targets**: >= 44px touch targets, visible focus outlines, skip link, ARIA roles/live regions, `prefers-reduced-motion`.

## Explicitly Not Yet Tested (Requires Human / Field Testing)

- **Physical iOS Safari & Android Chrome device testing**: Automated Playwright tests ran in Chromium desktop/mobile viewports (320px, 390px, 1280px); real physical iOS Safari / Android Chrome PWA install & touch ergonomics should be verified during the private pilot.
- **Live field route verification in Abuja**: All current routes in Demo Mode are fictional test fixtures; Verified Mode remains intentionally empty until Abuja commuters submit and review field observations.
- **Real offline cellular drop on physical devices**: Service Worker (`public/sw.js`) and IndexedDB persistence are implemented and production-built, and should be spot-checked in Airplane Mode on pilot testers' phones.

---

## Pilot Polish & Feature Expansion Pass (2026-12-29)

### Additions Verified
- **Community → Verified promotion pipeline**: Stop-linked observations explicitly marked `approved` (with paid fare & ride time) aggregate into directional Verified Mode route segments via `src/engine/verifiedPromotion.ts`. Unapproved drafts never enter Verified Mode; incomplete approved drafts report explicit blockers.
- **Pilot acceptance telemetry & post-trip feedback**: IndexedDB v2 (`pilot_events` and `trip_feedback` stores) tracks median time-to-route, guided trip start/completion/exit rates, step clarity (1–5), and fare accuracy, with a 1-tap Pilot Metrics Pack JSON export in the Review Workspace.
- **Abuja Fare Check ("Is this fare fair?")**: Roadside quote checker in Explore comparing driver quotes against recorded peak/off-peak ranges with visual gauge and honest empty state.
- **Abuja Callout Phrasebook & Guided Flashcard**: Searchable documented destination calls with high-contrast full-screen flashcard modal for noisy roadside stops.
- **Share Journey (WhatsApp / Copy)**, **Off-Peak vs Peak side-by-side fare breakdown**, **Bolt/Uber/inDrive live-quote links**, **boarding-complexity Easiest ranking**, **Night Commuter dark mode**, **reduced-motion override**, **maxWalkMinutes preference wiring**, **PWA install prompt**, **full local backup restore**, **first-run illustrated onboarding**, **PNG/maskable/apple-touch icons**, and **`noindex, nofollow` + `robots.txt`**.
- **Accessibility**: Fixed ARIA combobox/listbox structure in `LocationAutocomplete` (`aria-activedescendant`, single interactive `li[role="option"]`).

### Automated Test Results
- `npm run build` (`tsc -b && vite build`): **PASS**
- `npm test` (Vitest): **24 / 24 passed** across 4 test files (`router.test.ts`, `storage.test.ts`, `app.integration.test.tsx`, `promotion.test.tsx` including storage failure resilience).
- `PLAYWRIGHT_CHROME=/usr/bin/google-chrome npm run test:e2e`: **12 / 12 passed** across `mobile-390`, `mobile-320`, and `desktop` (overflow check, Plan→Detail→Guided→Reload, Fare Check, Callout Phrasebook, Night Commuter dark mode, and offline banner).
