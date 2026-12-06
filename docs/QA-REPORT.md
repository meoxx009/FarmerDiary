# FARMERDIARY — Change Request v2 (C8) QA Report

**Verified Build:** Next.js `16.5.0` (Turbopack), strict TypeScript, Windows production & dev test runs

---

## 1. Automated CI Checks & Unit Tests

| Check | Command | Outcome | Observed Result |
| :--- | :--- | :--- | :--- |
| C8 Static Policy Audit | `npm run qa:audit` | **PASS** | `scripts/qa-audit.mjs` scanned **217 files** under `src/`: `0` `/about` link or `"Sources & About"` hits, `0` unexempted hardcoded date/season+year strings, `0` forbidden colour/dark/gradient classes, `0` forbidden profit promise phrases, all required `AIDisclaimer` & `LastUpdated` references present. |
| TypeScript | `npm run typecheck` | **PASS** | `tsc --noEmit` exited `0` (strict typing, zero `any`). |
| ESLint | `npm run lint` | **PASS** | `eslint` exited `0` (`0` errors, `0` warnings). |
| Production Build | `npm run build` | **PASS** | Compiled and generated **26 routes** cleanly (`20` static + `/api/*` dynamic routes; `/about` redirects to `/home` in `next.config.ts`). |
| Unit & Engine Tests | `npm test` | **PASS** | Vitest `v5.1.2`: **16 test files, 78 tests passed**, including the original `1800` `netPerQuintal` test (`src/lib/engine/__tests__/engine.test.ts`), `profitCompare.test.ts`, `season.test.ts`, `crops.test.ts`, `planner` unit & golden tests, `diary.test.ts`, `chat.test.ts` (including `"Aaj kaun sa season hai?"`), `disease.test.ts`, `i18n.test.ts`, and `data`/`live-data`/`weatherAdvice`/`warehouse` tests. |

---

## 2. Mobile Lighthouse Audits (Production Build)

Measured using `npx --yes lighthouse <url> --form-factor=mobile --only-categories=performance,accessibility --output=json --chrome-flags="--headless=new --no-sandbox"` against `next start -p 3045` after final optimization edits (`src/components/home/home-dashboard.tsx`, `src/components/home/season-strip.tsx`, `src/app/planner/page.tsx`, `src/app/profit/page.tsx`):

| Route | Performance (Target >= 85) | Accessibility (Target >= 95) | FCP | LCP | TBT | CLS | Status |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| `/home` | **86** | **100** | `2423 ms` | `2423 ms` | `354 ms` | `0` | **PASS** |
| `/profit` | **92** | **100** | `977 ms` | `977 ms` | `342 ms` | `0` | **PASS** |
| `/planner` | **91** | **100** | `855 ms` | `855 ms` | `360 ms` | `0` | **PASS** |

---

## 3. End-to-End Playwright Suites (`390px` Mobile & `1440px` Desktop)

### 3A. Production Suite (`npx playwright test` against `next start` on isolated port `3047`)
**Result:** **10 passed** (`54.1s`), **5 skipped** (dev-only `e2e/c8-today.spec.ts` guarded by `C8_TODAY_DEV=1`), **0 failed**.

| Spec / Test | Verified Flows | Result |
| :--- | :--- | :--- |
| `e2e/c8-qa.spec.ts` — Crop Search & Virtualised Popover (`1440px` & `390px`) | Fuzzy/Hinglish/Hindi/typo search (`gehu`, `aloo`, `"गेहूं"`, typo), `@tanstack/react-virtual` active virtual list (`>50` item threshold), portal z-index `> 30` above header, opaque surface (`alpha >= 0.95`), bottom-sheet presentation on `390px`. | **PASS** |
| `e2e/c8-qa.spec.ts` — Profit Full Matrix & Keyboard Nav | Default `City B = None (N/A)`, City A mandi pick auto-filling price, manual edit `"edited by you"` badge, toggleable `"Same as calculator crop"` panel, exact C4 ledger values (`₹18,000`, `₹6,000`, `30%`), `suggest()` branches (`better`, `similar`, `single_only`, `lossWarning`, `seasonCost === 0`), keyboard switching (`ArrowRight`), and persisted City B mode across reload. | **PASS** |
| `e2e/c8-qa.spec.ts` — Planner, Dexie Preservation, Print & Chat | Legacy Diary season + `₹4,500` expense seeded first; `/planner` demo banner (`"Demo data: recommendations are for UI preview only."`), keyboard risk-preference switching (`ArrowRight` -> `High risk`), inline Profit inputs rendering net range, Risk coverage + basis tags visible, `"Save plan to Diary"`, `/planner/report` print view, `/diary` showing **both** legacy `"Legacy Wheat Season"` (`₹4,500`) and new `"Planned"` season intact; `/chat` answering `"Aaj kaun sa season hai?"` and `"Aaj gehu ka bhav?"` with `Agmarknet` + `Last updated:`. | **PASS** |
| `e2e/smoke.spec.ts` — Core User Smoke Flow | `Landing -> Start -> Home -> Prices -> Profit -> Advice -> Chat`. | **PASS** |
| `e2e/smoke.spec.ts` — PWA, Settings & Delete All My Data | `manifest.webmanifest`, PNG/SVG icons, service worker, header Settings menu (`Lite visuals` toggle + privacy note), full wipe via `"Delete all my data"`. | **PASS** |
| `e2e/smoke.spec.ts` — Full-Route Layout & Compliance (`390px` & `1440px`) | Zero horizontal overflow (`scrollWidth <= innerWidth + 1`), zero console/page errors, design tokens respected, AI disclaimer and data stamps verified across all routes + fresh screenshots in `docs/qa-screenshots/`. | **PASS** |
| `e2e/smoke.spec.ts` — C3 Search Comboboxes & Quintal Unit Gate | Crop & location combobox search, z-index/opacity check, quintal gate on non-quintal commodity. | **PASS** |
| `e2e/smoke.spec.ts` — C5 Profit Calculator Redesign (`reducedMotion: "reduce"`) | `PageTransition` remains at `opacity: 1` under `prefers-reduced-motion: reduce`, City B None persistence, mandis panel, C4 receipt ledger, zero `NaN`. | **PASS** |
| `e2e/smoke.spec.ts` — C7 Season Planner Flow | `SeasonChip` CTA -> `/planner`, demo banner, missing input prompts, risk coverage re-normalisation, ranking reorder on risk preference change, rationale drawers, Diary planned season entry. | **PASS** |

### 3B. Dev-Only `?today=` Season Boundary Suite (`C8_TODAY_DEV=1` against `next dev` on port `3048`)
**Result:** **5 passed** (`22.9s`), **0 failed** across `390px` and `1440px`.

| Injected `?today=` | Expected Current -> Next Season | Verified Components | Result |
| :--- | :--- | :--- | :--- |
| `2025-12-12` | `Rabi 2025-26` -> `Zaid 2026` | `SeasonChip`, Home `SeasonStrip`, Diary new-season default, Planner next season | **PASS** |
| `2026-04-01` | `Zaid 2026` -> `Kharif 2026` | `SeasonChip`, Home `SeasonStrip`, Diary new-season default, Planner next season | **PASS** |
| `2026-06-01` | `Kharif 2026` -> `Rabi 2026-27` | `SeasonChip`, Home `SeasonStrip`, Diary new-season default, Planner next season | **PASS** |
| `2026-11-01` | `Rabi 2026-27` -> `Zaid 2027` | `SeasonChip`, Home `SeasonStrip`, Diary new-season default, Planner next season | **PASS** |
| `2026-04-01` (`/chat`) | `Zaid 2026` (`1 Apr 2026`) | Chat assistant `"Aaj kaun sa season hai?"` uses injected IST date + guidance note | **PASS** |

*(Note: `?today=` overrides are gated on `process.env.NODE_ENV !== "production"` inside `src/lib/season/index.ts`.)*

---

## 4. Accessibility, Performance & Migration Checks Summary

- **Keyboard-only navigation & focus management:** Verified tablists (`SegmentedControl` arrow keys in `/profit` & `/planner`), keyboard list navigation in `SearchCombobox` (`crops` & `locations`), header Settings popover/sheet controls, and visible ink focus rings.
- **Reduced motion:** Verified `<MotionConfig reducedMotion="user">` and `<PageTransition>` / `<Reveal>` reach `opacity: 1` cleanly under `prefers-reduced-motion: reduce`.
- **Virtualised crop picker:** `@tanstack/react-virtual` threshold set to `rankedItems.length > 50` in `src/components/ui/search-combobox.tsx` so full curated (`>70`) and merged Agmarknet lists scroll smoothly without DOM bloat.
- **Dexie IndexedDB preservation:** Schema v7 adds `status` (`planned` / `active` / `completed`) and planning metadata without wiping or breaking prior seasons or expenses (`Legacy Wheat Season` + `₹4,500` confirmed intact alongside newly saved `Planned` planner records).

---

## 5. Screenshot Archive (`docs/qa-screenshots/`)

| Route | `390px` Mobile | `1440px` Desktop |
| :--- | :--- | :--- |
| `/` (Landing) | [landing-390.png](./qa-screenshots/landing-390.png) | [landing-1440.png](./qa-screenshots/landing-1440.png) |
| `/start` | [start-390.png](./qa-screenshots/start-390.png) | [start-1440.png](./qa-screenshots/start-1440.png) |
| `/home` | [home-390.png](./qa-screenshots/home-390.png) | [home-1440.png](./qa-screenshots/home-1440.png) |
| `/prices` | [prices-390.png](./qa-screenshots/prices-390.png) | [prices-1440.png](./qa-screenshots/prices-1440.png) |
| `/prices` (Combobox Open) | [prices-combobox-390.png](./qa-screenshots/prices-combobox-390.png) | [prices-combobox-1440.png](./qa-screenshots/prices-combobox-1440.png) |
| `/profit` | [profit-390.png](./qa-screenshots/profit-390.png) | [profit-1440.png](./qa-screenshots/profit-1440.png) |
| `/profit` (Single City B=None) | — | [profit-c5-single-1440.png](./qa-screenshots/profit-c5-single-1440.png) |
| `/planner` | [planner-390.png](./qa-screenshots/planner-390.png) | [planner-1440.png](./qa-screenshots/planner-1440.png) |
| `/diary` | [diary-390.png](./qa-screenshots/diary-390.png) | [diary-1440.png](./qa-screenshots/diary-1440.png) |
| `/diary/report` | [diary-report-390.png](./qa-screenshots/diary-report-390.png) | [diary-report-1440.png](./qa-screenshots/diary-report-1440.png) |
| `/advice` | [advice-390.png](./qa-screenshots/advice-390.png) | [advice-1440.png](./qa-screenshots/advice-1440.png) |
| `/disease` | [disease-390.png](./qa-screenshots/disease-390.png) | [disease-1440.png](./qa-screenshots/disease-1440.png) |
| `/warehouse` | [warehouse-390.png](./qa-screenshots/warehouse-390.png) | [warehouse-1440.png](./qa-screenshots/warehouse-1440.png) |
| `/weather` | [weather-390.png](./qa-screenshots/weather-390.png) | [weather-1440.png](./qa-screenshots/weather-1440.png) |
| `/chat` | [chat-390.png](./qa-screenshots/chat-390.png) | [chat-1440.png](./qa-screenshots/chat-1440.png) |

---

## 6. Landing Page Redesign (S1–S12) Final QA

Verified against the production build (`next build` + `next start` on port `3047`):

### Automated Checks & Unit Tests
- `npm run check:identity`: **PASS** (`262 files clean`, 0 team/college/member/email hits).
- `npm run qa:audit`: **PASS** (`226 files scanned`).
- `npm run typecheck`: **PASS** (`tsc --noEmit`).
- `npm run lint`: **PASS** (`eslint`).
- `npm test`: **PASS** (`16 passed`, `78 tests passed`).
- `npx playwright test e2e/smoke.spec.ts e2e/c8-qa.spec.ts`: **PASS** (`10 passed`).

### Landing QA Gates (`/`)
1. **Disclaimer check:** Exact English `AIDisclaimer` rendered twice (`noteCount = 2` in Hero phone preview + S9 Honest by Design), without `"AI:"` prefix, with Hindi line underneath in Hindi mode; `0` disclaimers in `<footer>`.
2. **Anchor scroll offsets:** Clicking `#features`, `#how-it-works`, `#planner`, `#price-sources`, `#faq` places every section cleanly below the floating navbar (`scroll-margin-top: 96px`, `secTop ~ 96px`, `h2Top >= 230px`).
3. **Floating chat visibility:** Hidden while `#hero` is in view, visible across mid-page sections, hidden when `#final-cta` enters the viewport.
4. **Typography & responsive layout:** Zero horizontal overflow at `390px`, `768px`, and `1440px` (`scrollWidth === innerWidth`) in both Hindi (`Noto Sans Devanagari`, `weight 700`, `line-height 1.35`, `letter-spacing normal`) and English (`Inter Tight`, `weight 800`).
5. **Accessibility & Reduced Motion:** S10 FAQ keyboard toggle (`Enter`/`Space` updating `aria-expanded`) verified; `prefers-reduced-motion: reduce` and `"Lite visuals"` preserve full `opacity: 1` and static marquee tracks.
6. **Mobile Lighthouse (`next start -p 3047`):**
   - `/` -> Performance **94**, Accessibility **100**, CLS **0.0046**, LCP **1244 ms**
   - `/home` -> Performance **97**, Accessibility **100**, CLS **0**, LCP **909 ms**
   - `/profit` -> Performance **95**, Accessibility **100**, CLS **0**, LCP **908 ms**
   - `/planner` -> Performance **95**, Accessibility **100**, CLS **0**, LCP **908 ms**

### S9–S12 Screenshots (`docs/qa-screenshots/`)
| Section | `390px` Mobile | `1440px` Desktop |
| :--- | :--- | :--- |
| S9 Honest by Design | [s9-honest-390.png](./qa-screenshots/s9-honest-390.png) | [s9-honest-1440.png](./qa-screenshots/s9-honest-1440.png) |
| S10 FAQ Accordion | [s10-faq-390.png](./qa-screenshots/s10-faq-390.png) | [s10-faq-1440.png](./qa-screenshots/s10-faq-1440.png) |
| S11 Final CTA | [s11-final-cta-390.png](./qa-screenshots/s11-final-cta-390.png) | [s11-final-cta-1440.png](./qa-screenshots/s11-final-cta-1440.png) |
| S12 Footer | [s12-footer-390.png](./qa-screenshots/s12-footer-390.png) | [s12-footer-1440.png](./qa-screenshots/s12-footer-1440.png) |

---

## 7. Auth & Final Integration Verification

**Verified Scope:** Next.js `16.5.0` production server (`next start -p 3047`), `@supabase/ssr` + Demo sign-in preview mode, Service Worker `farmerdiary-shell-v3`, mobile Lighthouse & Playwright cross-viewport QA (`390px` & `1440px`).

### Pass / Fail Verification Table

| Gate / Check | Scope / Command | Status | Observed Result |
| :--- | :--- | :---: | :--- |
| Route Guard (`src/middleware.ts`) | Protected prefixes `/start`, `/home`, `/prices`, `/profit`, `/diary`, `/advice`, `/disease`, `/warehouse`, `/weather`, `/chat`, `/planner` + sub-routes | **PASS** | Signed-out visits redirect to `/login?next=<path>`; public routes (`/`, `/login`, `/signup`, `/forgot-password`, `/reset-password`, `/auth/*`, `/privacy`, `/terms`) open; guest cookie honoured only when `NEXT_PUBLIC_ALLOW_GUEST=true`. |
| Protected APIs (`src/lib/auth/api-guard.ts`) | `/api/chat`, `/api/disease`, `/api/planner/explain`, `/api/geo` | **PASS** | All 4 API routes return `401 Unauthorized` without a session; enforce isolated per-user rate limits (`429 Too Many Requests` + `Retry-After`) in Vitest (`auth.test.ts`). |
| Service Worker (`public/sw.js`) | Cache bump & privacy isolation | **PASS** | Bumped to `farmerdiary-shell-v3` (deleting prior caches on `activate`), precaches icons/manifest only, bypasses all `/api/*` and HTML/navigation requests so neither authenticated HTML nor stale landing pages are cached. |
| App Shell & Onboarding Routing | Header initials avatar, Settings, `/start` vs `/home` | **PASS** | Signed-in header renders initials badge (`header-user-avatar`, e.g. `RK`), Settings shows name/email/language/Lite visuals/Log out (`-> /`)/Delete account (`DELETE`), first signup routes through `/start` (preserving `?next=/planner` via `/start?next=%2Fplanner`), returning user lands on `/home`; logged-in `/` shows `"Open app"`. |
| Identity Check | `npm run check:identity` | **PASS** | `IDENTITY CHECK PASSED: 285 files clean.` |
| Static Policy & Colour Audit | `npm run qa:audit` + `Select-String` on `src/` & `.next/static` | **PASS** | `247` files scanned: `0` forbidden colour tokens (no orange/red/purple/gradient text/dark card blocks), `0` `SUPABASE_SERVICE_ROLE_KEY` hits in `.next/static`. |
| Profit-Promise Copy Audit | Grep `\b(guaranteed\|will earn\|sure profit)\b` across `src/` | **PASS** | `0` unexempted hits (allowed only inside `"not guaranteed"` and regex/prompt definitions). |
| TypeScript & ESLint | `npm run typecheck` & `npm run lint` | **PASS** | `tsc --noEmit` (`0` errors) and `eslint` (`0` errors). |
| Vitest Unit & Guard Suite | `npm test` | **PASS** | **17 test files, 89 tests passed** (including `11` tests in `src/lib/auth/__tests__/auth.test.ts`). |
| Playwright 4a–4g + Legacy Suites | `e2e/integration-auth.spec.ts`, `e2e/smoke.spec.ts`, `e2e/c8-qa.spec.ts` (`390px` & `1440px`) | **PASS** | **14 passed (`0` failed)**: zero landing overlaps, 3-line hero H1 in HI & EN, `0` top active nav links, interactive branch switching, lime `< 3%`, `0` `"live"` text, full AI disclaimer rendered once on `/`, full signup -> `/start` -> `/home` -> logout (`/`) -> login (`/home`), `/profit` signed-out guard, `https://evil.com` ignored, Features card `/signup?next=/planner` -> `/start?next=%2Fplanner` -> `/planner`, API `401`, and `DELETE` account wipe. |

### Mobile Lighthouse Scores (Production `next start -p 3047`)

| Route | Performance (Target >= 85) | Accessibility (Target >= 95) | LCP | CLS | Status |
| :--- | :---: | :---: | :---: | :---: | :---: |
| `/` (Landing) | **98** | **100** | `0.9 s` | `0.003` | **PASS** |
| `/login` | **99** | **100** | `0.9 s` | `0` | **PASS** |
| `/signup` | **99** | **100** | `0.9 s` | `0` | **PASS** |
| `/home` | **98** | **100** | `0.9 s` | `0` | **PASS** |
| `/profit` | **98** | **100** | `1.1 s` | `0` | **PASS** |
| `/planner` | **97** | **100** | `0.9 s` | `0` | **PASS** |
