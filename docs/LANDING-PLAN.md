# FARMERDIARY — Landing Page Rebuild Architecture Plan (`docs/LANDING-PLAN.md`)

**Status:** Draft awaiting approval (do NOT execute code changes until approved)
**Scope:** Complete redesign and build of `/` (`LandingPage`) adhering strictly to `AGENTS.md` (Rules 1–20), `DESIGN.md` (v2 Liquid Glass palette & tokens), identity-free copy (`check:identity`), Hindi-first typography, and staged delivery (**Stage 1: S1–S4 -> Review STOP -> Stage 2: S5–S12**).

---

## 0. Prerequisites & Non-Negotiables Checklist

- **Identity Removal First / Co-execution (`AGENTS.md` Rule 20):**
  - Remove all team, college, and member credits across `src/`, `docs/`, `AGENTS.md`, `README.md`, `e2e/`, and `src/app/api/geo/route.ts`.
  - Add `scripts/check-identity.mjs` + `"check:identity"` + `"prebuild": "npm run check:identity"` in `package.json`.
  - Zero `authors`, `creator`, `publisher`, or team lines in landing metadata or footer.
- **Colour Palette (strict 7 tokens, zero additions):**
  - `--ivory: #FAF8F3`, `--white: #FFFFFF`, `--ink: #08090B`, `--blue: #A8C9C8`, `--blue-soft: #D9E8E7`, `--lime: #CDF22B` (`<= 5%` of viewport area, solid fill only, `--ink` text on lime), `--warn: #CC5500` (tiny 16px warning icons only).
  - Forbidden: vibrant orange/red/purple, rainbow gradients, gradient text, dark backgrounds, heavy black fills, neon glow. Soft tonal gradients appear only inside `<SmokeBackground />` and subtle glass highlights.
- **Data Honesty & Regulatory Guardrails:**
  - Prices are always **"Latest daily"** (never "live"), carrying `"Last updated: <date, time>"` and inline source attribution.
  - Every seeded mock preview carries `<DemoDataChip />`.
  - Forecasts always show **range + confidence (`High` / `Medium` / `Low`) + one-line reason** (never a promised figure).
  - Zero fabricated statistics, user counts, ratings, testimonials, partner logos, or "trusted by" badges.
  - Zero forbidden copy: never use `"guaranteed"`, `"will earn"`, or `"sure profit"` (except inside the mandatory disclaimer's `"is not guaranteed"`).
- **Mandatory AI Disclaimer (`src/components/ui/ai-disclaimer.tsx`):**
  - Exact English text **without** the `"AI:"` prefix on the landing page (`prefixLabel=""` or omitting prefix render when empty):
    > `"AI can be wrong. Advice is based on past data and trends and is not guaranteed. Confirm the rate at the mandi before selling."`
  - When `locale === "hi"`, render the Hindi helper line directly below the exact English text *(Hindi draft — awaiting approval)*:
    > `"AI से गलती हो सकती है। सलाह पिछले डेटा और रुझान पर आधारित है, इसकी गारंटी नहीं। बेचने से पहले मंडी में भाव ज़रूर पूछें।"`
  - Rendered **at most twice** on the entire landing page:
    1. Compactly inside **S1 Hero** directly under the phone `<DecisionCard />` preview.
    2. Inside **S9 Honest by design**.
  - Removed completely from **S12 Footer** and anywhere else on `/`.
- **SEO & Metadata (`src/app/page.tsx`):**
  - Route-level `export const metadata: Metadata` for `/`:
    - `title`: `"FarmerDiary: AI decision partner for Indian farmers"`
    - `description`: concise Hindi-first / bilingual description covering latest daily mandi rates, net profit calculation, season planning, and offline expense diary.
    - `openGraph`: `title`, `description`, `type: "website"`, `siteName: "FarmerDiary"` (zero `authors`, `creator`, `publisher`, or team strings).
- **Performance Guardrail (Backdrop-Filter Budget):**
  - Keep `<= 4` simultaneous `backdrop-filter: blur(...)` layers visible in any desktop/mobile viewport. Dense grids (S5 Bento, S9 4-card row, mobile card stacks) use a new utility `.glass-solid-frost` (`rgba(255, 255, 255, 0.92)` with subtle hairline border and specular edge, zero GPU blur).

---

## 1. Typography & Page Frame Updates

### Files
- `src/app/globals.css`
- `src/styles/glass.css`
- `src/components/ui/headline-dot.tsx` (respect Hindi typography classes cleanly)

### Specification
- **Latin Headlines (`:lang(en)`):** `var(--font-inter-tight)`, `font-weight: 800`, `letter-spacing: -0.03em`, sentence case, ending with `<HeadlineDot />` lime dot.
- **Devanagari Typography (`:lang(hi)`):**
  - Headlines (`h1, h2, h3, .font-display`): `font-family: var(--font-noto-devanagari), var(--font-inter-tight), sans-serif`, `font-weight: 700`, `letter-spacing: 0` (never negative tracking), `line-height: 1.35`, `text-wrap: balance`, padding/leading room so upper matras and conjuncts never clip or collide.
  - Body (`:lang(hi) p, li`): `17px–18px` (`clamp(1.0625rem, 1.1vw, 1.125rem)`), `line-height: 1.7`.
  - Numerals across both languages: utility `.font-num` (`font-family: var(--font-inter-tight), sans-serif; font-variant-numeric: tabular-nums; letter-spacing: -0.02em`).
- **Fluid Heading Scale:**
  - Landing `<h1>`: `font-size: clamp(2.4rem, 6vw, 5rem)` (`:lang(hi)` tuned slightly tighter at `clamp(2.15rem, 5.1vw, 4.25rem)` so multi-word Hindi headlines fit cleanly without wrapping overflow at `390px` / `768px` / `1440px`).
  - Landing `<h2>`: `font-size: clamp(1.8rem, 3.6vw, 3rem)` (`:lang(hi)` `clamp(1.65rem, 3.2vw, 2.7rem)`).
- **Anchor Scroll Offset:**
  - Every landing `<section id="...">` applies `scroll-margin-top: 96px` on `md+` and `120px` below `md` (accounting for the sticky navbar height + compact SeasonChip + `16px` breathing room) so eyebrows never sit behind the navbar when navigated via anchor links.
- **Page Frame & Band Rhythm:**
  - Container width: `max-w-[1200px]` centred (`px-4 sm:px-6`).
  - Section vertical rhythm: `py-16 lg:py-28` (`64px` mobile, `96–128px` desktop).
  - Alternating bands: Ivory (`transparent` over fixed `<SmokeBackground />`) <-> soft tonal Blue band (`bg-blue-soft/30`) separated by `1px solid rgba(8, 9, 11, 0.08)` diary ruled dividers.
  - Heavier calm smoke accent localized behind **S1 Hero** and **S11 Final CTA** (`position: absolute` radial `--blue`/`--blue-soft` layers, `pointer-events-none`, static under `Lite visuals` and `prefers-reduced-motion`).

---

## 2. Shell, Sticky Navbar & Scroll-Aware Floating Chat

### Components
- **`src/components/landing/landing-navbar.tsx`** *(new client component)*
  - **Floating Glass Pill (`sticky top-3 z-30`):**
    - Left: `<Wheat />` line icon inside `--blue-soft` badge + `"FARMERDIARY"` wordmark (`href="#hero"`).
    - Centre (desktop `lg+`): 5 anchor links with active **scroll-spy `--blue` underline** (`IntersectionObserver` tracking `#features`, `#how-it-works`, `#planner`, `#price-sources`, `#faq`):
      1. `Features` / `विशेषताएँ` -> `#features`
      2. `How it works` / `कैसे काम करता है` -> `#how-it-works`
      3. `Planner` / `सीज़न प्लानर` -> `#planner`
      4. `Price sources` / `भाव स्रोत` -> `#price-sources`
      5. `FAQ` / `सवाल-जवाब` -> `#faq`
    - Right:
      - Language segmented toggle (`हिं | EN`, calls `useI18n().setLocale(...)`, `44px+` touch target).
      - `<SeasonChip compact />` powered by `useToday()` (`Asia/Kolkata` date + current season; compact pill on smaller screens).
      - Primary lime CTA `<Link href="/start">` (`"Open app"` / `"ऐप खोलें"` or `"Start free"`? -> Exact spec: **"Open app"** / **"ऐप खोलें"** linking into `/home`).
    - Mobile (`< lg`): Hamburger button (`44x44px`) opening a portal-mounted `.glass-popover` bottom sheet containing the 5 anchor links, `SeasonChip`, language toggle, and primary `"ऐप खोलें" / "Open app"` CTA.
    - Scroll behaviour: Tracks `window.scrollY`:
      - Stronger frosted blur (`data-scrolled="true"`) once `scrollY > 40`.
      - Smooth hide on scroll-down (`scrollY > 120` and delta > `+6px`), reveal immediately on scroll-up (static always-visible when mobile sheet is open or under `prefers-reduced-motion`).
- **`src/components/shell/app-shell.tsx`** *(modify)*
  - Render `<LandingNavbar />` when `pathname === "/"`; keep `<AppHeader />` untouched on `/home`, `/prices`, `/profit`, `/planner`, `/diary`, `/advice`, `/disease`, `/warehouse`, `/weather`, `/chat`, `/start`.
  - Keep `<a href="#main-content">` skip link styled with visible focus ring.
- **`src/components/shell/floating-chat-button.tsx`** *(modify)*
  - On `pathname === "/"`: default hidden; use `IntersectionObserver` watching `#hero` and `#final-cta` so the lime chat button fades/scales in **only after** `#hero` leaves the viewport AND hides automatically whenever `#final-cta` enters the viewport. Unchanged behaviour on internal `/home` etc. pages.

---

## 3. Section-by-Section Plan (S1–S12)

> **Milestone Rule:** Implement Foundation + Navbar + **Stage 1 (S1–S4)** first -> run QA + screenshots -> **STOP for user review**. Build **Stage 2 (S5–S12)** after approval.

### Stage 1 Sections (S1–S4)

| ID | Component(s) | Layout & UI Details | Data Used | Animations |
| :--- | :--- | :--- | :--- | :--- |
| **S1 Hero** (`#hero`) | `src/components/landing/hero-section.tsx`<br>`src/components/landing/hero-phone-preview.tsx` | **Left (6/7 cols):** Eyebrow `"AI DECISION PARTNER FOR INDIAN FARMERS"`, staggered H1 (`"सही मंडी. सही समय. सही मुनाफ़ा."` / `"Right mandi. Right time. Right profit."`) + lime dot, Hindi/English subline, primary lime button `"Start free"` (`/start`), glass outline `"See how it works ●"` (smooth scroll to `#how-it-works`), and **4 Intent Tiles** under CTAs (`"What do you want to do today?"` -> `/prices`, `/profit`, `/planner`, `/disease` with Lucide line icons, `44px+` tap targets).<br>**Right (6/5 cols):** Powder Blue SVG/CSS arch + small lime sun dot + conditional `hasHeroPhoto` (`/images/hero-farm.jpg`, checked via `fs.existsSync` in `src/app/page.tsx`). CSS-built frosted glass phone frame (`no image`) containing a live-rendered `<DecisionCard />` + 6-month Recharts/SVG price sparkline + compact `<AIDisclaimer prefixLabel="" />` (**instance 1 of max 2**). Around phone: 3 floating parallax glass chips: (1) `<SeasonChip />` (`useToday()`), (2) `"Latest daily price · Last updated <time>"` tile + `<DemoDataChip />`, (3) `"Net profit · City A vs City B"` mini comparison bars + `<DemoDataChip />`. | Real deterministic engine output built synchronously from mock Wheat/Bhopal seed (`getLatestPrice`, `getHistory`, `netPerQuintal`, `forecastSeries`, `evaluateDecision`, `breakdown`), live `useToday()` date & season, `DemoDataChip` on all mock items | H1 word-by-word `Reveal` spring; phone gentle `6s` Y-float (`transform` only); 3 floating chips desktop-only subtle pointer parallax (`prefers-reduced-motion` & `liteVisuals` disable float + parallax) |
| **S2 Data Strip** (`#data-sources`) | `src/components/landing/data-strip.tsx` | Full-bleed ruled ivory band with slow text-only continuous marquee: `"Designed for public data from: Agmarknet / data.gov.in · eNAM · CACP / PIB (MSP) · IMD Agromet · Open-Meteo"`. Zero partner logos. Sub-caption note: `"Demo data is shown until live feeds are connected."` | Static honest source names + Demo disclosure copy | Smooth infinite horizontal CSS `translateX` loop; pauses on hover/focus; collapses to wrapped static centered row under `prefers-reduced-motion` & `liteVisuals` |
| **S3 Why It Matters** (`#why-it-matters`) | `src/components/landing/why-it-matters.tsx` | Headline: `"छोटी जोत, कम बचत, हर फ़ैसला मायने रखता है।"` / `"Small farms. Thin margins. Every decision counts."` Bento layout (**1 large 2-col card + 2 medium 1-col cards** — never 3 equal cards):<br>1. **`86.1%`** small or marginal landholdings (`CountUp`): 10×10 micro-square grid (`100` squares, indices `< 86` fill solid `--blue`, index `86` fills fractional `0.1` width computed dynamically from `86.1 % 1`). Source chip: `"Agriculture Census 2015-16"`.<br>2. **`₹3,798` of `₹10,218`** average monthly crop income (`CountUp`): horizontal stacked split bar whose crop segment width is computed dynamically as `(3798 / 10218) * 100` (`37.17%`), label `"about 37% (our calculation)"`. Source chip: `"NSS 77th Round, MoSPI"`.<br>3. **`50.2%`** agricultural households in debt (`CountUp`): SVG ring with `strokeDashoffset` computed from `circumference * (1 - 0.502)`. Source chip: `"NSS 77th Round, MoSPI"`.<br>Includes explicit source-verification TODO comment above constants (`SMALL_HOLDING_PCT`, `CROP_INCOME_INR`, `TOTAL_INCOME_INR`, `INDEBTED_PCT`). | Cited national agricultural figures + computed visual proportions (never hardcoded CSS percentages) | `<CountUp />` on numbers (`32px+`); `viewport={{ once: true }}` fill transitions on dot grid, split bar (`scaleX`), and debt ring (`strokeDashoffset`), hover lift `-4px` + pointer sheen |
| **S4 How It Works** (`#how-it-works`) | `src/components/landing/how-it-works.tsx` | **Desktop (`lg+`):** 2-column sticky scroll story. Left: vertical track line + scroll progress fill bar + riding `--lime` dot, alongside **4 step cards** with `--blue` numeral circles + `--ink` digits (`1–4`):<br>1. *Ask by voice, text, or leaf photo* -> Chat screen with animated mic waveform + query chips<br>2. *FarmerDiary reads local data* -> Price + Weather tiles loading<br>3. *Calculators & risk engine evaluate options* -> Profit receipt ledger screen<br>4. *One clear decision* -> `<DecisionCard />` with price range + confidence + reason.<br>Right (`sticky top-28`): glass phone frame smoothly crossfading + sliding between the 4 real mini-UI screens (every screen showing `<DemoDataChip />`). Clicking/hovering a step also selects it cleanly for keyboard & accessibility.<br>**Mobile (`< lg`):** Vertical connected timeline with the vertical `--blue` line on the left and compact inline preview cards interleaved under each step (zero sticky). | Seeded mock previews using real UI micro-components (`DemoDataChip` on every mock phone screen) | `useScroll` + `useTransform` on `#how-it-works` wrapper driving line height (`scaleY`) and `--lime` dot Y-offset; `AnimatePresence` opacity+Y crossfade (`SPRING_SNAPPY`) between step screens; static stack under `prefers-reduced-motion` |

---

### Stage 2 Sections (S5–S12, Built After Stage 1 Approval)

| ID | Component(s) | Layout & UI Details | Data Used | Animations |
| :--- | :--- | :--- | :--- | :--- |
| **S5 Features Bento** (`#features`) | `src/components/landing/features-bento.tsx` | Data-driven `FEATURES` config array (**never** hardcoding `"6 features"`). Varied bento grid spans (`col-span-2`, standard, wide horizontal) rendered with `.glass-solid-frost` to preserve blur budget; **each card links to its app route** and includes title, 1-line description, and live interactive-looking mini-UI preview + `DemoDataChip` where mock prices/data are rendered:<br>1. **Latest daily mandi price** (*Large*): real price tile + 6-month draw-in SVG/Recharts sparkline (`/prices`)<br>2. **Net profit calculator**: compact 3-row receipt ledger + `"Higher profit"` badge + note `"Compare your city with another, or choose None."` (`/profit`)<br>3. **Season expense diary**: ruled paper diary card (`glass-diary-lines`) with 3 cost entries + `--blue` bookmark ribbon (`/diary`)<br>4. **Season Planner (NEW)**: compact opportunity vs. risk mini bubble chart + risk gauge (`"Compare crops for the next season with a risk score."`) (`/planner`)<br>5. **Crop disease check**: framed leaf scan card with horizontal scanning shimmer line + `"No pesticide doses from AI; confirm with your KVK."` (`/disease`)<br>6. **Weather advice**: 3-day compact weather strip with Lucide weather line icons (`/weather`)<br>7. **Warehouse directory**: list card with `"Send enquiry"` pill + `"Directory and enquiry only."` (`/warehouse`)<br>8. **Voice + Text assistant** (*Wide card*): animated mic wave bars, 2 clickable/tappable sample query chips (`"Aaj gehu ka bhav?"`, `"Mandi me kahan bechun?"`), and sample answer bubble showing `Agmarknet / data.gov.in · Last updated` + `DemoDataChip` (`/chat`)<br>9. **Searchable mandi crops pill strip**: type-ahead cycling animation highlighting 3 crop names (English/Hindi/Hinglish) linking to `/prices`<br>Plus a centred secondary `"Start free"` lime CTA below the bento grid. | `FEATURES` config array + seeded mock crop/price/planner/weather/warehouse snippets (`DemoDataChip` on every mock snippet) + `"Last updated"` | Card hover `-4px` lift + pointer sheen (`data-sheen`); SVG sparkline draw-in; disease shimmer loop; mic wave bars loop; type-ahead text cycle (`prefers-reduced-motion` shows static previews) |
| **S6 Live Mini Calculator** (`#try-calculator`) | `src/components/landing/mini-calculator.tsx` | Interactive frosted glass card (`"Try it, no sign-up"` / `"बिना लॉगिन के आज़माएँ"`): 4 numeric inputs + accessible range sliders prefilled with `"Example values: replace with yours"`: (1) Sale price (`₹/qtl`), (2) Quantity (`qtl`), (3) Trip transport total (`₹`), (4) Selling charges (`%`). Zero manual math in component — calls **`breakdown()` from `src/lib/engine/netPrice.ts`** directly. Shows **Net per quintal**, **Profit before season cost**, and **"Where each ₹100 went"** stacked bar (selling charges + transport in `--blue` / `--blue-soft` segments, remaining share in compact `--lime` segment with `--ink` text). Button **"Use this in the full calculator"** navigates to `/profit?price=...&qty=...&transport=...&chargesPct=...`. *(Also wire `src/components/profit/profit-calculator.tsx` cleanly to honour optional query params when navigated from Landing.)* | Pure user/example inputs + `breakdown()` from `src/lib/engine/netPrice.ts` (no mock market prices fetched -> no `DemoDataChip` needed per spec) | Smooth bar segment width transition (`transform` / spring); accessible live readout updates without layout shift |
| **S7 Planner Spotlight** (`#planner`) | `src/components/landing/planner-spotlight.tsx` | 2-col spotlight: **Left:** Current season + next season countdown (`getSeasonLabel`, `daysUntilNextSeason` via `useToday()`), headline `"Plan the next season with a risk score."`, 4 bullets (*Relative potential, Expected price RANGE, 5 risk categories, Inline data-basis tags*), CTA `"Open Season Planner"` (`/planner`). **Right:** Animated Opportunity vs. Risk bubble chart + 5 category risk bars fed by `runSeasonPlanner()` demo result + `<DemoDataChip />` + subtle tag `"Indicative score, not an official rating."` | Live `useToday()` season data + seeded `runSeasonPlanner()` output + `DemoDataChip` | Bubble entrance spring + risk bar fill (`viewport={{ once: true }}`), static under `prefers-reduced-motion` |
| **S8 Price Sources** (`#price-sources`) | `src/components/landing/price-sources.tsx` | Heading + honest subline `"Private and corporate prices appear only as verified offers."` 3-tab `<SegmentedControl>` with shared spring sliding glass pill indicator (`Govt mandi` · `MSP` · `Verified Buyer Offer Board`). Displays real mini preview per tab: Govt mandi card (Agmarknet `Latest daily` + `Last updated` + `DemoDataChip`), CACP/PIB MSP mini table (`DemoDataChip`), and **Verified Buyer Offer Board** genuine empty state (`"No verified private buyer offers here yet"` + `"Register interest"` linking to `/prices?tab=buyer`). | Mock govt/MSP previews (`DemoDataChip`) + empty buyer state | Spring `layoutId` tab pill slide (`SPRING_SNAPPY`) + tab panel crossfade |
| **S9 Honest by Design** (`#honest`) | `src/components/landing/honest-by-design.tsx` | **4 compact glass cards** (`.glass-solid-frost`, Lucide line icons):<br>1. *"Range, never a promise"*<br>2. *"Confidence and reason on every forecast"*<br>3. *"Prices only from data sources, not AI memory"*<br>4. *"Your data stays on your device; delete anytime"*<br>Followed directly by the **second (and final) `<AIDisclaimer />`** on `/`, plus a quiet `"What we don't do yet"` note listing: *no online warehouse booking or payment, buyer offers are not live yet, forecast accuracy not yet measured*. | Static product guardrail copy + exact `<AIDisclaimer prefixLabel="" />` | Staggered `<Reveal />` entrance |
| **S10 FAQ** (`#faq`) | `src/components/landing/faq-accordion.tsx` | 6 keyboard-accessible accordion items (`<button aria-expanded aria-controls>` + region panels, `SPRING_GENTLE` height/opacity reveal, chevron rotation):<br>1. *Is the price live?* (No — latest daily mandi rate with `Last updated` and source.)<br>2. *Is the advice guaranteed?* (No — ranges with confidence & reason; always confirm at mandi.)<br>3. *Where do the prices come from?* (Public mandi feeds such as Agmarknet / data.gov.in; demo data is clearly labelled.)<br>4. *Does it work in Hindi and by voice?* (Hindi-first UI with English toggle; text and voice depend on browser speech support.)<br>5. *Is my data safe?* (Stored locally on your device in IndexedDB/storage; delete anytime in header Settings.)<br>6. *Can I book a warehouse?* (Not yet — directory and local enquiry only; no booking or payment.) | Static truthful product Q&A matching current build | Spring chevron rotation & smooth accordion expand/collapse |
| **S11 Final CTA** (`#final-cta`) | `src/components/landing/final-cta.tsx` | Large glass panel over localized calm `--blue` / `--blue-soft` smoke accent + Powder Blue arch & lime sun: `"सही मंडी. सही समय. सही मुनाफ़ा."` / `"Sahi mandi. Sahi time. Sahi munafa."` (`locale`-matched + brand promise), primary lime CTA `"Start free"` (`/start`) + secondary glass button `"Open app"` (`/home`). | Static CTA copy (zero duplicate disclaimer here) | Subtle `<Reveal />` card rise |
| **S12 Footer** (`#footer`) | `src/components/landing/landing-footer.tsx` | Clean **3-column footer**:<br>1. Brand (`FARMERDIARY` + 1-line description)<br>2. Product links (`Features` `#features`, `Planner` `/planner`, `Prices` `/prices`, `Profit calculator` `/profit`, `Diary` `/diary`)<br>3. Sources summary text: `"Data: Agmarknet / data.gov.in, Open-Meteo, CACP / PIB, IMD Agromet (shown inline in the app)"`<br>Bottom bar: `© {currentYear} FarmerDiary` where `currentYear` is derived from `getToday().slice(0, 4)` (`AGENTS.md` Rule 14 — never hardcoded). Zero team/college/member names, zero emails, zero duplicate disclaimer. | `getToday()` for copyright year + product links + plain source summary | Static |

---

## 4. Animation Inventory & Reduced Motion / Lite Visuals Rules

All animations use shared presets (`SPRING_GENTLE` and `SPRING_SNAPPY`) imported from `src/components/motion/springs.ts`, animating **only `transform` and `opacity`** (plus SVG `pathLength` / `strokeDashoffset`), never width/height layout thrashing on scroll:

| Animation | Target Component | Trigger | Motion / Properties | `prefers-reduced-motion` & `Lite visuals` Behaviour |
| :--- | :--- | :--- | :--- | :--- |
| Hero H1 word reveal | `HeroSection` | Mount (`initial -> animate`) | Staggered `opacity` + `translateY(14px -> 0)` (`SPRING_GENTLE`) | `duration: 0`, renders immediately at `opacity: 1` |
| Hero phone gentle float | `HeroPhonePreview` | Continuous loop (`6s`) | `translateY(0 -> -8px -> 0)` | Completely disabled (`static`) |
| 3 Hero chip parallax | `HeroPhonePreview` | Desktop pointer move | Subtle `translate3d(±6px, ±6px, 0)` on `md+` only | Completely disabled under both reduced-motion & `liteVisuals` |
| Data Strip marquee | `DataStrip` | Continuous + hover pause | CSS `translateX(0 -> -50%)` linear loop, pauses on `:hover` / `:focus-within` | Static centered flex-wrap row, zero marquee movement |
| Stat visuals & CountUp | `WhyItMatters` | `whileInView` (`once: true`) | Number `CountUp`; 100-dot grid stagger opacity; income split bar `scaleX`; debt SVG `strokeDashoffset` | Numbers & fills jump cleanly to final computed values |
| Sticky-scroll line + dot | `HowItWorks` | Scroll progress (`useScroll`) | Progress line `scaleY(0 -> 1)` + lime dot `translateY` + screen `opacity`/`translateY` crossfade | Static 4-row vertical stack; no sticky pin |
| Bento hover + micro-UI | `FeaturesBento` | Pointer hover / viewport | Card `translateY(-4px)` + pointer sheen radial gradient; SVG sparkline draw; mic bars scaleY; disease scan shimmer | Zero hover lift/shimmer/mic pulse; static crop list |
| Price Sources indicator | `PriceSources` | Tab click / arrow key | `layoutId="landing-price-tabs"` sliding glass pill (`SPRING_SNAPPY`) | Instant switch (`duration: 0`) |
| FAQ accordion | `FaqAccordion` | Click / `Enter` / `Space` | Chevron `rotate(180deg)` + panel `opacity` / `scaleY` reveal (`SPRING_GENTLE`) | Instant toggle (`duration: 0`) |
| Navbar hide/show & blur | `LandingNavbar` | Window scroll | `translateY(-100% -> 0)` + `data-scrolled` blur switch | Always pinned visible; zero auto-hide transform |

---

## 5. Data Inventory & Hindi Copy Drafts for Review

### Explicit Data Source Mapping
- **S1 Hero `<DecisionCard />` & floating chips:** `getLatestPrice("wheat", "bhopal", "demo")`, `getHistory("wheat", "bhopal", 6, "demo")`, `netPerQuintal()`, `forecastSeries()`, `evaluateDecision()`, `breakdown()` (`DemoDataChip` shown) + live `useToday()` (`Asia/Kolkata`).
- **S2 Data Strip:** Static list of target public datasets + demo disclosure.
- **S3 Why It Matters (`*verify original government publications before public demo*`):**
  - `86.1%` — Agriculture Census 2015–16 (dot-grid fill fraction computed in code).
  - `₹3,798 / ₹10,218` — NSS 77th Round, MoSPI (percentage `(3798 / 10218) * 100` computed in code, not hardcoded).
  - `50.2%` — NSS 77th Round, MoSPI (ring arc stroke computed in code).
- **S4, S5, S8 Previews:** Seeded demo crop/price/planner/weather/warehouse slices styled with `<DemoDataChip />` and `Last updated` stamps.
- **S6 Mini Calculator:** Pure `breakdown()` calculation in `src/lib/engine/netPrice.ts` with user-editable inputs labelled `"Example values: replace with yours"`.
- **S7 Planner Spotlight:** Live `useToday()` season countdown + deterministic demo call to `runSeasonPlanner()` with `<DemoDataChip />`.
- **S12 Footer:** Current year via `getToday()` from `src/lib/season` (`Asia/Kolkata`).

### Hindi Draft Strings Flagged for User Review (Before Writing Final `src/i18n/hi.json`)
1. **Hero Subline (`S1`):**
   - *"क्या उगाया, कितना खर्च हुआ, और कहाँ बेचने पर सबसे ज़्यादा शुद्ध मुनाफ़ा।"*
2. **Hero Disclaimer Hindi Helper Line (`S1` & `S9`, placed below exact English text when `locale === "hi"`):**
   - *"AI से गलती हो सकती है। सलाह पिछले डेटा और रुझान पर आधारित है, इसकी गारंटी नहीं। बेचने से पहले मंडी में भाव ज़रूर पूछें।"*
3. **Why It Matters Headline (`S3`):**
   - *"छोटी जोत, कम बचत, हर फ़ैसला मायने रखता है।"*
4. **Navbar & Intent CTA Labels (`Navbar`, `S1`, `S11`):**
   - Navbar CTA: *"ऐप खोलें"* (EN: `"Open app"`), Hero primary: *"मुफ़्त शुरू करें"* (`"Start free"`).
   - Nav items: `विशेषताएँ` · `कैसे काम करता है` · `सीज़न प्लानर` · `भाव स्रोत` · `सवाल-जवाब`.
5. **Calculator & Planner Drafts (`S6`, `S7`):**
   - Mini calculator subtitle: *"बिना लॉगिन के आज़माएँ — उदाहरण मान दिए गए हैं, अपने आंकड़े भरें"*
   - Planner headline: *"जोखिम स्कोर के साथ अगले सीज़न की योजना बनाएँ।"*

---

## 6. Execution & Verification Gate Plan

### Step 0: Identity Cleanup Prerequisite (upon approval)
- Execute the identity-removal edits + `scripts/check-identity.mjs` + `AGENTS.md` Rule 20 + `npm run check:identity` + `prebuild`.

### Step 1 (Build Stage 1: Foundation + Navbar + S1–S4) -> **STOP FOR REVIEW**
1. Update typography/tokens/scroll-margin rules in `src/app/globals.css` and `.glass-solid-frost` in `src/styles/glass.css`.
2. Build `LandingNavbar`, update `AppShell` and `FloatingChatButton`, add landing SEO metadata in `src/app/page.tsx`.
3. Implement `HeroSection` + `HeroPhonePreview` (**S1**), `DataStrip` (**S2**), `WhyItMatters` (**S3**), and `HowItWorks` (**S4**), wired cleanly to `src/i18n/hi.json`, `src/i18n/en.json`, and `src/i18n/types.ts`.
4. Verify Stage 1:
   - `npm run check:identity`, `npm run qa:audit`, `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`.
   - Playwright check & screenshots of **S1–S4** at `390px`, `768px`, and `1440px` in both **Hindi (`hi`)** and **English (`en`)** verifying: no clipped Devanagari matras, no overlapping conjuncts, `scroll-margin-top` clears sticky navbar, `DemoDataChip` on mock previews, zero identity strings.
5. **PAUSE & present Stage 1 screenshots + summary to user for review before building S5–S12.**

### Step 2 (Build Stage 2: S5–S12 + Full QA Sign-off)
1. Implement `FeaturesBento` (**S5**), `MiniCalculator` (**S6** + `/profit` URL prefill support), `PlannerSpotlight` (**S7**), `PriceSources` (**S8**), `HonestByDesign` (**S9**), `FaqAccordion` (**S10**), `FinalCta` (**S11**), and `LandingFooter` (**S12**).
2. Remove legacy replaced landing files once superseded cleanly so no unused components remain.
3. Run complete **Done When (Items 1–9)** verification:
   - `npm run check:identity` -> 0 matches (`grep` clean).
   - `npm run qa:audit`, `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`.
   - Full Playwright suite (`smoke.spec.ts`, `c8-qa.spec.ts`, plus updated landing assertions: disclaimer count `<= 2`, zero `"AI:"` prefix on `/`, zero footer duplicate, anchor `scroll-margin-top` check, dynamic stat widths, engine-backed calculator, zero horizontal overflow).
   - `prefers-reduced-motion: reduce` and header `Lite visuals` toggle verified.
   - Mobile Lighthouse on `/`, `/home`, `/profit`, `/planner`: Performance `>= 85`, Accessibility `>= 95`, `CLS < 0.1`.
   - Capture screenshots of all landing sections S1–S12 at `390px`, `768px`, and `1440px` in Hindi and English.
4. Update `docs/QA-REPORT.md` and `docs/DEMO-SCRIPT.md` to reflect the new landing page, then STOP.
