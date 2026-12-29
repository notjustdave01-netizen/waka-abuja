# Waka 3.0 — Product Critique, Redesign Rationale & Pilot Strategy

## 1. Critique of Legacy Waka (v1 / v2 Baseline)

Reviewing the original deployed Waka application (`v1-baseline`: `index.html`, `app.js`, `accounts.js`, `config.js`) revealed six structural shortcomings that prevented it from serving as a trustworthy Abuja transit planner:

1. **Information Overload on First Screen**
   - The legacy single-page layout stacked a marketing hero, 3 stat blocks, search card, disclaimers, filter dropdowns, route cards, saved trips, and street tips onto one dense vertical screen.
   - **Waka 3.0 Fix:** Replaced the marketing landing page with a focused, mobile-first progressive flow (`Plan` → `Results` → `Detail & Fare Intelligence` → `Manual Guided Trip`). Mobile uses a 5-tab bottom bar (`Plan · Explore · Saved · Community · Profile`) designed for one-handed bus-stop use; desktop expands into a restrained left sidebar + two-column workspace with an interactive schematic map.

2. **Artificial Routes, Fares & Times**
   - Legacy `app.js` computed fares and travel times using a string hash (`hash(origin, destination)`) and fixed mode multipliers (`bus: 1`, `taxi: 1.7`, `keke: 1.45`). Every origin-destination pair produced fabricated results even where no service exists, and `A → B` was treated symmetrically.
   - **Waka 3.0 Fix:** Replaced hash generation with an explicit, GTFS-inspired directional transport graph (`src/engine/router.ts`). Stops are nodes, directional route segments and walking transfers are edges. `A → B` never implies `B → A`. Unmapped districts (e.g., Mpape, Katampe, Maitama) return an honest "no coverage yet" state, and Verified Mode returns an honest empty state until pilot fieldwork is approved.

3. **Vague Journey Instructions**
   - Legacy steps gave generic advice ("Head to a recognised bus pickup point near Lugbe") that does not help a commuter unfamiliar with Abuja know where to stand or what to call out.
   - **Waka 3.0 Fix:** Every transit leg carries explicit public boarding landmarks, side-of-road guidance, driver/conductor destination calls, transfer walking cues, and alighting landmarks. Manual **Guided Trip Mode** lets commuters step through `"I'm at this landmark"` → `"I'm on the right side"` → `"I've boarded"` → `"I've arrived"` without fake GPS tracking.

4. **Misleading Single-Number Price Comparisons**
   - Showing a single Naira figure hides Abuja's peak surges, rain adjustments, bargaining spread, and per-person vs per-vehicle distinctions.
   - **Waka 3.0 Fix:** Displays observed min–max ranges for off-peak and peak periods, quoted vs actually paid fares, per-leg breakdowns, observation counts, last-checked dates, staleness flags, and a directional **Weekly & Monthly Commute Cost Calculator** that evaluates outward and return trips independently.

5. **Generic Visual Identity & Missing Local Personality**
   - The legacy UI used a generic mint/emerald gradient landing page with minimal typographic hierarchy and emoji-heavy badges.
   - **Waka 3.0 Fix:** Built an original African urban-mobility design system ("Move with confidence") anchored in deep forest green (`#123D32`), midnight green (`#082A23`), warm off-white (`#F8F7F2`), pale sage (`#DDE9E0`), charcoal text (`#15251F`), and disciplined vibrant yellow (`#F4D84B`) reserved for primary CTAs and route highlights. Custom SVG line icons, tabular fare/time figures, 4/8px spacing, and >=44px touch targets throughout.

6. **Premature Backend & Auth Complexity**
   - Legacy `accounts.js` and `config.js` carried Supabase SDK loading, OAuth redirects, password recovery, and RLS profile syncing while `ACCOUNTS_ENABLED` was `false`.
   - **Waka 3.0 Fix:** Removed Supabase completely (SDK, URLs, publishable keys, auth UI). Implemented a clean `WakaRepository` interface backed by local **IndexedDB** (saved offline itineraries, recent searches, active guided trips, fieldwork drafts, issue reports) and **LocalStorage** (lightweight guest preferences), plus a PWA Service Worker for offline shell caching.

---

## 2. Design System Summary

| Token | Value | Role |
| :--- | :--- | :--- |
| `--waka-forest` | `#123D32` | Primary brand surface, active navigation, Bus corridor line |
| `--waka-midnight` | `#082A23` | Top bar, desktop sidebar, Guided Trip high-contrast card |
| `--waka-yellow` | `#F4D84B` | Primary CTA (`Find my way`), active route highlights (used sparingly) |
| `--waka-canvas` | `#F8F7F2` | Warm off-white page background |
| `--waka-sage` | `#DDE9E0` | Secondary buttons, soft highlights, balanced badges |
| `--waka-ink` | `#15251F` | High-contrast charcoal primary text |

- **Typography:** `Plus Jakarta Sans` (display & headings) + `DM Sans` (body & `tabular-nums` fares/durations).
- **Accessibility:** >= 44px minimum touch targets, visible 3px focus rings, skip link, ARIA combobox/tablist/live regions, never relying on colour alone, `prefers-reduced-motion` support, zero horizontal overflow down to 320px.

---

## 3. Private Pilot Strategy

### Priority Research Corridors (Candidates, Not Confirmed Services)
1. **Lugbe ↔ Garki Area 1** (including separate per-vehicle car-hailing comparison)
2. **Wuse Market ↔ Garki Area 1**
3. **Berger Junction ↔ Jabi**
4. **Utako ↔ Gwarinpa**
5. **Kubwa ↔ Central Area**

### Pilot Fieldwork Workflow
1. Small group of Abuja commuters uses the private test deployment (separate from the existing live Waka v1 site).
2. Testers log real boarding landmarks, road sides, destination calls, quoted vs paid fares, and wait/ride times in **Community → Log route observation**.
3. Entries are stored locally as `Draft` — never sent to a server or auto-published.
4. Testers export JSON/CSV packs and share them with the pilot owner, who imports and reviews them in the **Local Pilot Review Workspace** (`Draft` → `Submitted for review` → `Needs verification` → `Reviewed` → `Approved` / `Stale`).

### Measurable Pilot Acceptance Criteria
- **Time to find a route:** < 20 seconds from opening Plan to viewing a recommended option.
- **Next-step clarity:** >= 90% of testers can correctly state which landmark and side of the road to stand on without asking a bystander.
- **Fare comprehension:** Testers accurately distinguish per-person public transit ranges from per-vehicle car-hailing estimates.
- **Guided trip completion:** Testers successfully advance, pause, reload, and complete a manual journey.
- **Contribution quality:** >= 80% of submitted field observations contain usable landmarks, paid fares, and evidence types.
