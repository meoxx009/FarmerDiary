# FARMERDIARY — Phased Implementation Plan

**Governing Specs:** [AGENTS.md](../AGENTS.md) & [DESIGN.md](../DESIGN.md)

---

## Architecture Principles (Cross-Cutting)
- **Strict TypeScript:** `strict: true`, zero `any`, small single-responsibility components.
- **Single-Shape Data Layer:** Every data function returns a typed interface (e.g., `DataResult<T>` with `isDemo`, `lastUpdated`, `source`) so mock and live adapters share the exact same contract.
- **Hindi-First i18n:** Default locale `hi` (Hindi in `Noto Sans Devanagari`), toggleable to `en` (English), with 100% of UI strings stored in i18n dictionary files.
- **Compliance by Construction:** Shared reusable primitives for the AI disclaimer banner, "Demo data" chip, "Last updated: <date, time>" + source caption, consent gates, and delete controls.

---

## Phases

### P1 — Foundation
- Initialize Next.js (App Router) + TypeScript (`strict: true`, no `any`, ESLint strict rules) + Tailwind CSS.
- Configure fonts: `Inter Tight` (800 headlines), `Inter` (body), and `Noto Sans Devanagari` (Hindi).
- Define CSS custom properties restricted strictly to the 7 tokens in `DESIGN.md` (`--ivory`, `--white`, `--ink`, `--blue`, `--blue-soft`, `--lime`, `--warn`).
- Set up i18n framework (`hi` default, `en` toggle) with typed message keys and helper hooks.
- Configure project metadata (`FARMERDIARY`) and baseline test/typecheck scripts.

### P2 — `/design`
- Build the `/design` living design-system showcase route to verify visual & compliance primitives before app screens:
  - Token swatches & usage rules (verifying max 5% lime budget, ink-on-lime contrast, no forbidden colors/dark mode/black blocks).
  - Smoky `--ivory` background canvas + Liquid Glass panel surfaces + subtle diary ruling/margin accents.
  - Typography specimens (sentence-case `Inter Tight` 800 headline ending with small `--lime` dot, `16px+` body, `32px+` key metrics, `11–12px` uppercase eyebrows, Hindi Devanagari rendering).
  - Radii (`24px` cards, `999px` pills), `44px+` touch targets, spring transitions, and `prefers-reduced-motion` toggle/check.
  - Canonical compliance components: `"Demo data"` chip, `"Last updated: <date, time>"` + source footer, exact AI disclaimer banner, and `--warn` risk indicator.

### P3 — Shell
- Build responsive application shell:
  - Mobile-first bottom navigation bar + compact top bar (`44px+` touch targets).
  - Desktop/tablet responsive sidebar/header layout floating on the smoky ivory field.
  - Persistent `HI / EN` language toggle, current location pill (showing auto-detected or manual state/district + consent status), and quick access to Chatbot & Diary.
  - Global error boundary, toast/tooltip layer (`--ink` tiny tooltips/toasts), and reduced-motion provider.

### P4 — Data+Engine
- Define all strict TypeScript domain interfaces (`MandiPrice`, `PriceHistoryPoint`, `NearbyMandiComparison`, `BuyerOfferBoardState`, `ProfitInput`, `ProfitResult`, `DiaryEntry`, `SellingAdvice`, `TrendAnalysis`, `DiseaseAssessment`, `WarehouseListing`, `WarehouseEnquiry`, `WeatherAdvisory`, `ChatMessage`, `DataEnvelope<T>`).
- Build deterministic calculation & logic engines:
  - Net-profit calculator engine (current city vs. target city, manual km + transport cost + mandi charges).
  - Trend & 7-day / 1m / 6m / 1y analysis engine outputting strictly `{ minPrice, maxPrice, confidence: 'High' | 'Medium' | 'Low', reason, lastUpdated, source }`.
  - Tool-grounded query layer for chat/advice returning `"Abhi data nahi mila"` when a commodity/mandi has no record.
- Implement Mock/Demo data provider (`isDemo: true`) and local persistence adapter (Diary entries, consent flags, saved crops, uploaded photo references) with explicit delete/clear functions.

### P5 — Landing
- Build public landing page (`/`) in "Kisan ka khata x Liquid Glass" aesthetic:
  - Hero headline in `Inter Tight` 800 ending with a `--lime` dot, concise Hindi-first value proposition, primary `--lime` CTA (`--ink` text) to Onboarding/Home.
  - Feature preview cards (`24px` radius glass panels) covering Mandi Prices, Profit Calculator, Khata Diary, AI Advice, Disease Scan, Warehouses, Weather, and Voice/Text Chat.
  - Strictly real/transparent copy: zero invented user counts, revenue, testimonials, or awards, with a language toggle.

### P6 — Onboarding
- Build guided Hindi-first onboarding flow (`/onboarding`):
  - Step 1: Language confirmation (`हिन्दी` / `English`).
  - Step 2: Location setup with explicit consent prompt for browser geolocation AND manual State/District fallback selector (with option to revoke/delete location later).
  - Step 3: Select primary crop(s) and preferred local mandi.
  - Persist preferences locally and route cleanly to `/home`.

### P7 — Home
- Build the Farmer Home dashboard (`/home`):
  - Khata-style header with greeting, active location, and primary crop filter.
  - **Latest Daily Mandi Price** card (`32px+` key figure, `"Latest daily"` label—never "live", `"Last updated: <date, time>"`, source, and `"Demo data"` chip when mock).
  - **7-Day Selling Advice** summary card (range + confidence + one-line reason + exact AI disclaimer banner).
  - **Season Expense Diary** summary (total expenses, revenue, net balance + quick-add button).
  - **Weather Snapshot** card + quick-action grid (`44px+` targets) for Disease Check, Profit Calculator, Warehouses, and Voice/Text Chat.

### P8 — Prices
- Build Mandi Prices & Market Intelligence module (`/prices`):
  - Latest daily mandi price lookup by crop, state, and district (with `"Last updated: <date, time>"` + source + `"Demo data"` chip if mock).
  - Nearby mandi comparison view (price spread, mandi metadata).
  - 6-month price history chart using `--blue` fills/strokes and `--lime` latest-point marker (`prefers-reduced-motion` safe).
  - **Verified Buyer Offer Board**: separate section clearly stating private/corporate prices have no open feed; MVP renders empty state + `"Register interest"` action/form (never fabricated offers).

### P9 — Profit
- Build Net-Profit Calculator (`/profit`):
  - Compare selling in **Current City** vs. **Another City / Mandi**.
  - Pulls latest daily mandi rates via the typed data layer (with `"Last updated"` & source).
  - **Manual inputs** by user for distance (km), transport cost (`₹`), loading/unloading or mandi fees, and quantity (quintals)—no hidden auto-estimated distance/freight.
  - Side-by-side net realization breakdown (`32px+` net figure) showing which mandi yields higher net profit after transport.

### P10 — Diary
- Build Season Expense Diary ("Kisan ka khata") (`/diary`):
  - Record season entries: category (`Seed`, `Fertilizer`, `Pesticide`, `Labour`, `Irrigation`, `Transport`, `Other`, `Sale/Income`), crop, amount, date, and optional note.
  - Season summary cards (`--blue` data cards) showing Total Cost, Total Income, and Net Balance.
  - Filter by crop/season/type, edit/delete individual entries, and bulk-clear user diary data.

### P11 — Advice
- Build Selling Advice & Price Trend Analysis (`/advice`):
  - **7-Day Selling Advice** + **1-Month / 6-Month / 1-Year** analytical view.
  - Every forecast strictly renders a **price range** (`₹X – ₹Y / quintal`), **confidence** (`High` / `Medium` / `Low`), and **one-line reason**—never a single promised price.
  - Mandatory exact AI disclaimer banner prominently displayed on every output:
    `"AI can be wrong. Advice is based on past data and trends and is not guaranteed. Confirm the rate at the mandi before selling."`
  - Uses data-layer tools only; displays `"Abhi data nahi mila"` when supporting data is absent.

### P12 — Disease
- Build Crop Disease Detection (`/disease`):
  - Explicit user consent checkbox/modal before accessing camera or uploading a photo.
  - Image preview with prominent **Delete photo** button (removes from state & storage immediately).
  - Diagnostic card displaying: mandatory exact AI disclaimer banner, detected condition, confidence (`High` / `Medium` / `Low`), safe management guidance.
  - **Safety locks**: Zero pesticide dosages from AI; always states `"follow the product label / confirm with KVK"`. Low confidence explicitly displays `"Please consult your KVK / agriculture expert."`

### P13 — Warehouse
- Build Warehouse Directory & Enquiry (`/warehouse`):
  - Searchable/filterable directory (district, storage type: cold storage / dry warehouse, crop suitability) marked with `"Demo data"` chip while on mock data.
  - Detail view with capacity/contact info and **Enquiry Form** (farmer name, phone, crop, approximate quantity, message).
  - Strictly directory + enquiry only—zero booking flows, zero pricing locks, zero payments.

### P14 — Weather
- Build Weather Advice (`/weather`):
  - Uses consented location (or manual State/District fallback).
  - 7-day forecast cards (`--blue` data cards) with temperature, rain probability, humidity, and wind.
  - Risk callouts (heavy rain, heatwave, high wind) styled exclusively with `--warn` tiny icons and risk text.
  - Actionable farming advice (irrigation, spraying window, harvest timing) accompanied by the mandatory exact AI disclaimer banner.

### P15 — Chat
- Build Hindi/English Voice + Text Chatbot (`/chat`):
  - Text input + browser voice input (Web Speech API `hi-IN` / `en-IN` with graceful text fallback) and optional read-aloud toggle.
  - Tool-calling architecture: all mandi price queries invoke data-layer tools (never model memory); missing data returns `"Abhi data nahi mila"`.
  - Every AI message displays the exact AI disclaimer banner.
  - Loan / KCC / Crop Insurance queries strictly provide factual program information + official partner referral links only—never personalized financial advice.

### C1 — Settings menu (replaces P16 — About)
- Remove the standalone `/about` ("Sources & About") page per `AGENTS.md` Rule 18; source attribution and `"Last updated"` stamps remain inline on every data block.
- Move privacy and app controls (HI/EN language switch, Lite visuals toggle, location consent status/revoke, and `"Delete my data"`) into a header Settings menu (portal popover on desktop, bottom sheet on mobile) preserving Rule 11.

### P17 — Live data
- Implement live service adapters behind the P4 TypeScript interfaces:
  - Government/open mandi daily price feed adapter (e.g., Agmarknet / data.gov.in) preserving `"Last updated: <date, time>"` and exact source attribution.
  - Live weather API adapter.
  - Server-side AI routes (Gemini text/vision + tool-calling) enforcing the data-layer tool contract, disease safety rules, and disclaimer metadata.
  - Optional persistent storage for diary/enquiries/buyer-interest registration.
- Toggle `isDemo: false` per live-connected endpoint while keeping `"Demo data"` chips on any module still using fallback/demo data.

### P18 — Polish
- Full compliance audit against all 13 rules in `AGENTS.md`:
  - Verify no "live" price wording, all prices have timestamp + source, mock data has "Demo data" chip.
  - Verify Buyer Offer Board remains empty-state + Register interest unless backed by verified offers.
  - Verify exact AI banner text, range+confidence+reason forecasts, disease KVK/label rules, manual km/transport inputs, consent + delete flows, and complete HI/EN i18n coverage.
- Full design audit against `DESIGN.md`:
  - Only the 7 palette tokens used, lime ≤ 5% with ink text only, zero forbidden colors/dark-mode/black blocks, `24px`/`999px` radii, `44px+` touch targets, `prefers-reduced-motion` verified.
- Cross-device mobile & desktop QA, accessibility (keyboard nav, ARIA, contrast), and error/empty-state testing.

### P19 — Ship
- Run final verification gates: `tsc --noEmit`, linter, unit/integration tests, and production build.
- Verify environment variables, API error handling, and fallback resilience (`"Abhi data nahi mila"`).
- Prepare `README.md` / deployment documentation and complete final production deployment checklist.

---

## Change Request v2 Phases (C1–C8)

### C1 — Remove About + Settings
- Remove the `/about` route, navigation links, and dead About dictionary entries; keep all source/timestamp attribution inline per data block.
- Add a header Settings menu (portal popover on desktop, bottom sheet on mobile) housing HI/EN toggle, Lite visuals toggle, location consent controls, and `"Delete my data"`.

### C2 — Today and Season
- Create `src/lib/season.ts` exposing `getToday()` (strict `Asia/Kolkata` timezone) and `getSeasonFor()` (Kharif = Jun 1–Oct 31, Rabi = Nov 1–Mar 31, Zaid = Apr 1–May 31).
- Replace any hardcoded dates across UI/engines with `getToday()` / `getSeasonFor()`, add `SeasonChip`, and label sowing/harvest notes `"General guidance: varies by state and crop"`.

### C3 — Crop catalogue + SearchCombobox
- Expand the crop dataset to the full traded mandi commodity catalogue with English, Hindi script, and Hinglish aliases plus required `storable`, `perishable`, and `unit` flags (unknown = `"not verified"`).
- Enforce `"No price data for this crop here"` when absent and block `STORE` recommendations for unknown storability.
- Implement portal-mounted dropdowns / `SearchCombobox` above the header z-index token (`>=96%` white almost-opaque glass, max-height scroll, keyboard navigation, mobile bottom sheet).

### C4 — Profit engine v2
- Extend the profit calculation engine so City B supports `"None (N/A)"` (single-city mode alongside two-city comparison).
- Compute itemized receipt charges in rupees (`₹`) and `%` of sale value, net profit in rupees (`₹`) and `%`, `"Where each Rs 100 went"` breakdown segments, and a closing suggestion, ensuring line items sum strictly to totals; cover with unit tests.

### C5 — Profit page v2
- Update `/profit` to support optional City B (`"None (N/A)"` first option) and render each selected city's mandi price list for the chosen crop with its own inline `SearchCombobox`.
- Display the Receipt / ledger card (ruled lines, dotted leaders), `"Where each Rs 100 went"` stacked bar (`--blue`/`--blue-soft` charges + single small `--lime` profit segment), and closing suggestion.

### C6 — Planner engine
- Build the Season Planner comparison engine for upcoming seasons (no promised profits): outputs relative potential, profit RANGE (only when the user enters yield and cost), confidence (`High`/`Medium`/`Low`), one-line reason, and 0–100 risk score with category breakdown.
- Attach exact data-basis tags per category (`"Our calculation from price history"`, `"From your inputs"`, `"General guidance (not verified)"`, `"Not enough data"`), exclude missing categories while re-normalising weights + reporting coverage, and never invent yield/cost/crop attributes; cover with unit tests.

### C7 — Planner UI
- Build the Season Planner interface using `SeasonChip`, `SearchCombobox`, `CropCard`, colour-blind safe Risk gauge (diagonal hatched High band + tiny `--warn` icon), opportunity-vs-risk bubble chart (`--blue` tints + `--lime` dot on top pick), user yield/cost inputs, AI disclaimer banner, and demo banner `"Demo data: recommendations are for UI preview only"`.

### C8 — Integration + QA
- Update navigation/i18n dictionaries, verify zero `/about` references and opaque portal dropdowns across `390px` and `1440px`, and run `typecheck`, Vitest, `lint`, `build`, and Playwright E2E + visual audit, updating `docs/QA-REPORT.md`.
