<p align="center">
  <img src="docs/readme-assets/banner.svg" alt="FarmerDiary banner — Right mandi. Right time. Right profit." width="100%" />
</p>

<p align="center">
  <strong>Hindi-first farm &amp; mandi decision companion for Indian farmers — latest daily mandi rates, net profit receipts, season planner, and tool-grounded guidance.</strong>
</p>

<p align="center">
  <strong>किसानों के लिए मंडी भाव, मुनाफ़ा और सलाह, एक जगह</strong><br />
  दैनिक मंडी भाव की तुलना, पूरा रुपये-पैसे का शुद्ध मुनाफ़ा हिसाब, और ऑफलाइन-प्रथम सीज़न खर्चा डायरी — सरल हिंदी और अंग्रेज़ी में। बिना किसी जटिल सेटअप के डेमो मोड में तुरंत चलने के लिए तैयार।
</p>

<p align="center">
  <a href="https://farmer-diary-lmav.vercel.app">
    <img src="https://img.shields.io/badge/Open_the_app-FarmerDiary-166534?style=for-the-badge" alt="Open the app" />
  </a>
</p>

<p align="center">
  <a href="#quick-start">Quick start</a> ·
  <a href="#features">Features</a> ·
  <a href="#architecture">Architecture</a> ·
  <a href="#data-sources">Data sources</a> ·
  <a href="#security--privacy">Security</a> ·
  <a href="#roadmap">Roadmap</a>
</p>

<p align="center">
  <code>Next.js 16.5</code> ·
  <code>TypeScript 5</code> ·
  <code>Tailwind CSS v4</code> ·
  <code>PWA / Offline</code> ·
  <code>EN / हिं</code>
</p>

<details>
  <summary><strong>Table of contents</strong></summary>

1. [Why FarmerDiary](#why-farmerdiary)
2. [How it works](#how-it-works)
3. [Screenshots](#screenshots)
4. [Features & data status](#features)
5. [Architecture](#architecture)
6. [Tech stack](#tech-stack)
7. [Quick start](#quick-start)
8. [Environment variables](#environment-variables)
9. [Deploy on Vercel](#deploy-on-vercel)
10. [Security & privacy](#security--privacy)
11. [Known limitations & roadmap](#roadmap)
12. [Troubleshooting](#troubleshooting)

</details>

---

## Why FarmerDiary

- **Smallholders hold the majority of farms:** Over **86%** of Indian operational holdings are small and marginal (`Agriculture Census 2015-16` — *verify against the original reports*), making per-quintal mandi transport and commission leakage disproportionately costly.
- **Farm income leaves zero margin for guesswork:** Average monthly agricultural household crop cultivation income sits near **₹3,094** (`NSS 77th Round, MoSPI` — *verify against the original reports*), so choosing *when* and *where* to sell must be backed by transparent arithmetic.
- **Receipts beat vague averages:** FarmerDiary pairs **Latest daily** mandi rates with full rupee + percentage cost deductions, local-first expense logs, and KVK-first guardrails rather than unverified single-number promises.

---

## How it works

<p align="center">
  <img src="docs/readme-assets/flow.svg" alt="FarmerDiary decision flow branching from Ask (Voice, Text, Photo) to Sell, Plan, and Protect workflows" width="100%" />
</p>

<details>
  <summary><strong>Text-accessible decision flow diagram (Mermaid)</strong></summary>

```mermaid
flowchart LR
  Ask["Ask (Voice / Text / Photo)"]:::card --> Hub["FarmerDiary Hub"]:::hub

  Hub --> S1["Mandi prices"]:::card --> S2["Net profit receipt"]:::card --> S3["Sell now / Store / Another mandi"]:::accent
  Hub --> P1["Crop + season"]:::card --> P2["5-factor risk score"]:::card --> P3["Season plan"]:::accent
  Hub --> R1["Photo + weather"]:::card --> R2["Cause + label care"]:::card --> R3["Act, or ask KVK"]:::accent

  classDef card fill:#FFFFFF,stroke:#08090B,stroke-width:1.5px,color:#08090B;
  classDef hub fill:#D9E8E7,stroke:#08090B,stroke-width:2px,color:#08090B;
  classDef accent fill:#CDF22B,stroke:#08090B,stroke-width:1.5px,color:#08090B;
```

</details>

---

## Screenshots

> [!NOTE]
> All application screenshots below were captured at `1440×900` in **Demo mode** (`DATA_MODE=demo`). The visible `Demo data` chip marks synthetic preview figures wherever demo datasets are active.

<table>
  <tr>
    <td width="50%" align="center">
      <img src="docs/readme-assets/screens/landing.png" alt="FarmerDiary landing hero with Hindi and English overview and decision preview card" />
      <br />
      <sub><strong>Landing (<code>/</code>)</strong> — Bilingual hero and sample decision preview (<em>Demo data</em>)</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/readme-assets/screens/home.png" alt="FarmerDiary Home dashboard showing synchronized crop switcher, decision card, and latest daily rate tile" />
      <br />
      <sub><strong>Home (<code>/home</code>)</strong> — Synced crop switcher, Today's Decision card &amp; Latest daily rate (<em>Demo data</em>)</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="docs/readme-assets/screens/prices.png" alt="Mandi Prices screen showing Latest daily rate, 6-month trend chart with holiday gaps, and Demo data chip" />
      <br />
      <sub><strong>Prices (<code>/prices</code>)</strong> — Latest daily mandi rate, manual transport comparison &amp; trend gaps (<em>Demo data</em>)</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/readme-assets/screens/profit.png" alt="Profit comparison calculator comparing two cities and mandi rates with exact rupee receipts" />
      <br />
      <sub><strong>Profit (<code>/profit</code>)</strong> — City A vs. optional City B rate boards &amp; full ₹ + % receipt (<em>Demo data</em>)</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="docs/readme-assets/screens/chat.png" alt="Tool-grounded Hindi and English assistant chat workspace with voice controls" />
      <br />
      <sub><strong>Assistant (<code>/chat</code>)</strong> — Bilingual voice &amp; text Q&amp;A workspace (auth-gated for AI calls)</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/readme-assets/screens/planner.png" alt="Season Planner comparing next-season crops using 5 weighted risk categories" />
      <br />
      <sub><strong>Season Planner (<code>/planner</code>)</strong> — Multi-crop risk comparison with data basis tags (<em>Demo data</em>)</sub>
    </td>
  </tr>
</table>

---

## Features

| Feature | What it does | Data status |
| :--- | :--- | :--- |
| **Home Decision Hub (`/home`)** | Syncs crop chips and searchable catalogue across decision ranges (`Sell now` / `Store` / `Another mandi`), latest rate tile, and weather strip. | **Demo data** (uses configured dataset when `DATA_MODE=live` and `DATA_GOV_UNITS_CONFIRMED=true`) |
| **Latest Daily Mandi Prices (`/prices`)** | Displays **Latest daily** rates with source and `Last updated` timestamp, 6-month history with uninterpolated holiday gaps, and nearby mandi transport net math. | **Demo data** (`Needs config`: `DATA_GOV_IN_API_KEY`, `DATA_GOV_RESOURCE_ID`, `DATA_MODE=live`, `DATA_GOV_UNITS_CONFIRMED=true`) |
| **MSP Reference Tab (`/prices`)** | Shows government CACP / PIB Minimum Support Price where verified and `"Abhi data nahi mila"` otherwise. | **Real data (verified)** (Wheat RMS 2025-26 verified; unverified crops remain `null`) |
| **Verified Buyer Offer Board (`/prices`)** | Dedicated corporate/private buyer offer section. Never fabricates private market feeds. | **Planned** (empty MVP state + local `"Register interest"`) |
| **Net Profit Calculator (`/profit`)** | Compares City A vs. optional City B (`None (N/A)` supported), deducts commission, mandi fee, shrinkage, manual transport, and optional Diary expenses to exact `₹` and `%`. | **Real data (verified)** (deterministic TypeScript profit engine over active price data) |
| **Season Expense Diary (`/diary`)** | Records farming expenses by category and season status (`Planned`, `Active`, `Completed`), supports JSON/CSV export, and generates print reports (`/diary/report`). | **Real data (verified)** (local-first IndexedDB via Dexie on user device) |
| **Season Planner (`/planner`)** | Compares crops for the next IST season across 5 risk factors (`0–100`), re-normalizing missing categories and displaying data coverage. | **Demo data** (yields/costs strictly user-entered or omitted) |
| **Selling Advice (`/advice`)** | Computes 7-day forecast ranges (`range + confidence + reason`), storage vs. sell math, and historical backtests. | **Demo data** (6-month &amp; 12-month history accumulates over time) |
| **Weather & Agromet Tips (`/weather`)** | Current conditions + 7-day forecast paired with crop/season field advisories and IMD Agromet reference links. | **Real data (verified)** (Open-Meteo API, falls back cleanly when offline) |
| **Leaf Photo Check (`/disease`)** | Consent-gated leaf inspection that strips EXIF metadata client-side and shares KVK-verified care steps (never chemical doses). | **Needs config** (`GEMINI_API_KEY` + `GEMINI_MODEL`; falls back cleanly in demo mode) |
| **Warehouse Directory (`/warehouse`)** | Searchable directory of registered storage/cold-storage facilities and local enquiry logging (directory + enquiry only). | **Needs config** (`WDRA_CSV_PATH` for full official CSV; seeded fallback otherwise; online booking **Planned**) |
| **Tool-Grounded Chat (`/chat`)** | Bilingual voice (Web Speech API) and text Q&amp;A routed across server price/MSP/weather/profit/planner tools with deterministic fallback. | **Needs config** (Supabase Auth session + `GEMINI_API_KEY` &amp; `GEMINI_MODEL`; deterministic Basic mode fallback included) |

---

## Architecture

<a id="data-sources"></a>

```mermaid
flowchart TB
  subgraph Browser["Browser / PWA (Offline-First Device)"]
    UI["Next.js App Router + React 19 UI"]
    Store["Zustand App Store + Bilingual i18n (EN/HI)"]
    Dexie["Dexie IndexedDB v7 (Diary, Expenses, Offline Cache)"]
    VoiceGeo["Web Speech Voice & Consent-Gated Geolocation"]
  end

  subgraph Server["Next.js Server Route Handlers (Zod + Session Guard)"]
    PricesAPI["/api/prices (Latest daily, unit-confirmation gated)"]
    WeatherAPI["/api/weather"]
    ChatAPI["/api/chat (Function calling + SSE / Basic router)"]
    DiseaseAPI["/api/disease (Vision + no-dose KVK guard)"]
    AccountAPI["/api/account, /api/auth/consent, /api/warehouses"]
  end

  subgraph External["External Services"]
    Supa["Supabase Auth + Postgres RLS (Needs keys)"]
    DataGov["data.gov.in / Agmarknet API (Needs key + RESOURCE_ID)"]
    Meteo["Open-Meteo API (No API key required)"]
    Gemini["Google Gemini API via x-goog-api-key (Needs keys)"]
  end

  UI --> Store
  UI --> Dexie
  UI --> VoiceGeo
  UI --> PricesAPI & WeatherAPI & ChatAPI & DiseaseAPI & AccountAPI

  PricesAPI --> DataGov
  PricesAPI --> Supa
  WeatherAPI --> Meteo
  ChatAPI --> Gemini
  ChatAPI --> PricesAPI & WeatherAPI
  DiseaseAPI --> Gemini
  AccountAPI --> Supa
```

---

## Tech stack

Derived directly from [`package.json`](package.json) and [`package-lock.json`](package-lock.json):

- **Framework & Runtime:** `next` (`16.5.0`, App Router + Turbopack), `react` & `react-dom` (`19.3.1`), `typescript` (`^5`, strict mode)
- **Styling & Animation:** `tailwindcss` (`4.3.3`), `motion` (`^15.0.1`), `lucide-react` (`^1.88.0`), Radix UI (`dialog`, `popover`, `select`, `switch`, `tooltip`)
- **State, Search & Storage:** `zustand` (`^5.1.0`), `dexie` (`^4.4.7`), `fuse.js` (`^7.5.0`), `@tanstack/react-virtual` (`^3.14.32`), `cmdk` (`^1.1.1`)
- **Charts, Auth & Validation:** `recharts` (`^3.11.3`), `@supabase/ssr` (`^0.12.7`), `@supabase/supabase-js` (`^2.120.0`), `zod` (`^4.6.7`), `react-hook-form` (`^7.93.0`)
- **Testing & Quality:** `vitest` (`^5.1.2`), `jsdom` (`^29.1.1`), `@playwright/test` (`^1.65.2`), `eslint` (`^10`)

---

## Quick start

```bash
# 1. Install dependencies from package-lock.json
npm ci

# 2. Copy blank environment template (leave keys empty for immediate Demo mode)
cp .env.example .env.local

# 3. Start local dev server (http://localhost:3000)
npm run dev
```

Available verification and build scripts:

```bash
npm run lint           # ESLint checks
npm run typecheck      # TypeScript strict compilation check
npm test               # Vitest unit, calculation engine, auth, and AI route suites
npm run check:identity # Verifies metadata hygiene across tracked files
npm run qa:audit       # Enforces date, palette token, disclaimer, and copy rules
npm run build          # Runs check:identity followed by production next build
npm run test:e2e       # Playwright end-to-end tests
```

> [!TIP]
> You do **not** need any external API keys to explore FarmerDiary locally—with `.env.local` left at `DATA_MODE=demo` and `NEXT_PUBLIC_DATA_MODE=demo`, the entire decision engine, mandi comparison, profit receipt, diary, and Basic chat router work offline/locally with `Demo data` chips clearly shown.

---

## Environment variables

All variable names below are declared with empty values in [`.env.example`](.env.example). Never commit `.env.local` or paste real keys/IDs into code or documentation.

<details>
  <summary><strong>Complete Environment Variable Matrix (21 runtime + 3 optional test variables)</strong></summary>

| Variable | Server-only? | Required? | Purpose |
| :--- | :---: | :---: | :--- |
| `DATA_MODE` | Yes | Recommended (`demo`) | Server mode switch (`demo` or `live`). |
| `NEXT_PUBLIC_DATA_MODE` | No (Client) | Recommended (`demo`) | Client banner & adapter mode switch (`demo` or `live`). |
| `DATA_GOV_IN_API_KEY` | Yes | Only for `live` prices | Primary data.gov.in API key for Agmarknet fetches. |
| `DATA_GOV_API_KEY` | Yes | Optional alias | Used alongside env validation/verification scripts. |
| `DATA_GOV_RESOURCE_ID` | Yes | Only for `live` prices | Target Agmarknet dataset resource identifier. |
| `DATA_GOV_FIELD_MAP` | Yes | No | Optional JSON field-name override for data.gov.in records. |
| `DATA_GOV_UNITS_CONFIRMED` | Yes | Required `true` for `live` | Safety lock preventing unverified units from displaying as `₹/quintal`. |
| `DATA_GOV_TIMEOUT_MS` | Yes | No | Upstream timeout in milliseconds for Agmarknet fetches. |
| `AGMARKNET_CACHE_PATH` | Yes | No | Disk cache path for daily snapshot (use `/tmp/...` on Vercel). |
| `AGMARKNET_HISTORY_PATH` | Yes | No | Local history store path (use `/tmp/...` on Vercel; use Supabase DB in production). |
| `WDRA_CSV_PATH` | Yes | No | Local path to verified WDRA warehouse CSV file. |
| `GEMINI_API_KEY` | Yes | Optional (AI mode) | Server-side Google Gemini key (`x-goog-api-key` header only). |
| `GEMINI_MODEL` | Yes | Required with `GEMINI_API_KEY` | Active Gemini model identifier (never hardcoded). |
| `GEMINI_FALLBACK_MODEL` | Yes | No | Optional secondary Gemini model on primary `429`/`5xx`. |
| `NEXT_PUBLIC_SUPABASE_URL` | No (Client) | Optional (Cloud Auth) | Supabase project URL for authentication and RLS sync. |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | No (Client) | Optional (Cloud Auth) | Supabase public anonymous key. |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes | Optional (Account delete / admin) | Privileged server key for `/api/account` permanent deletion and admin queries. |
| `NEXT_PUBLIC_ALLOW_GUEST` | No (Client) | Recommended (`true`) | Enables guest demo walkthroughs without login. |
| `NEXT_PUBLIC_GOOGLE_AUTH` | No (Client) | No | Shows `"Continue with Google"` on `/login` and `/signup` when `true`. |
| `CRON_SECRET` | Yes | Optional | Bearer token guarding scheduled data ingest endpoints. |
| `RESEND_API_KEY` | Yes | Optional | Transactional email API key. |
| `CHAT_TEST_BASE_URL` | Local test only | No | Base URL for `scripts/run-chat-tests.mjs`. |
| `CHAT_TEST_EMAIL` | Local test only | No | Authenticated test email for manual chat script verification. |
| `CHAT_TEST_PASSWORD` | Local test only | No | Authenticated test password for manual chat script verification. |

</details>

---

## Deploy on Vercel

1. In Vercel → **Add New → Project**, import **`meoxx009/FarmerDiary`** (`main` branch, root directory `./`, framework `Next.js`).
2. Add environment variables from [`.env.example`](.env.example), starting safely with `DATA_MODE=demo`, `NEXT_PUBLIC_DATA_MODE=demo`, and `DATA_GOV_UNITS_CONFIRMED=false`.
3. Configure your deployed Vercel domain inside **Supabase Authentication → URL Configuration** (`Site URL` and `Redirect URLs` with `/**`).
4. Set `AGMARKNET_CACHE_PATH` and `AGMARKNET_HISTORY_PATH` under `/tmp/` if enabling Agmarknet fetches on serverless runtime, and trigger a fresh deployment after updating any `NEXT_PUBLIC_*` variables.

See the complete deployment guide in **[docs/DEPLOY.md](docs/DEPLOY.md)**.

---

## Security & privacy

- **Server-only secrets:** `GEMINI_API_KEY`, `DATA_GOV_IN_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `CRON_SECRET`, and `RESEND_API_KEY` are read solely in Next.js server routes/helpers and never prefixed with `NEXT_PUBLIC_`.
- **Supabase RLS & session checks:** Database access enforces per-user Row Level Security (`supabase/migrations/001_init.sql`), and `/api/chat`, `/api/disease`, and `/api/planner/explain` reject unauthenticated and guest requests (`401`).
- **Privacy & deletion:** Browser geolocation and disease photo inspection require explicit consent; photos are EXIF-stripped in the browser and never stored on the server; season diary records stay local in Dexie IndexedDB and can be wiped cleanly via **Settings → Delete all my data**.
- **AI safety guardrails:** Every recommendation uses `range + confidence + reason`, chemical/pesticide dosages are strictly refused with `"confirm with your local KVK"`, and every AI surface displays the verification banner:

> "AI can be wrong. Advice is based on past data and trends and is not guaranteed. Confirm the rate at the mandi before selling."

---

## Known limitations & roadmap

<a id="roadmap"></a>

- Mandi rates run on deterministic seeded fixtures (`Demo data`) until `DATA_MODE=live` and `DATA_GOV_UNITS_CONFIRMED=true` are enabled and verified against INR/quintal units.
- Multi-month mandi trend history is built incrementally as daily snapshots accumulate (`history-store.ts` / Supabase `mandi_prices`).
- Private Buyer Offer Board is an honest empty MVP (`Register interest`); warehouse module is directory + enquiry only (no online booking/payments yet).
- **Planned:** Automated daily Agmarknet ingestion into `public.mandi_prices`, full CACP MSP coverage across all crops, verified buyer onboarding, and regional state-wise WDRA feed integration.

<details id="troubleshooting">
  <summary><strong>Troubleshooting</strong></summary>

1. **All env vars read as missing in shell scripts:** Next.js automatically loads `.env.local` during `npm run dev` / `npm run build`, whereas plain Node scripts require `node --env-file=.env.local ...`.
2. **Real mandi prices still show `Demo data`:** Verify **both** `DATA_MODE=live` and `DATA_GOV_UNITS_CONFIRMED=true` in `.env.local` (or Vercel Env Vars) and restart/redeploy.
3. **Auth redirects back to localhost after login:** Update **Site URL** and **Redirect URLs (`https://<your-domain>/**`)** in Supabase Dashboard Authentication settings.
4. **Port 3000 already in use:** Start Next.js cleanly on an alternate port via `npx next dev -p 3045` and add `http://localhost:3045/**` to Supabase allowed redirect URLs.
5. **Chat says "Sign in to use AI" or Basic mode runs:** `/api/chat` requires a signed-in user session (`401` for guest mode), and Gemini tool calling requires both `GEMINI_API_KEY` and `GEMINI_MODEL`.

</details>

---

**License:** not specified yet.

*"AI can be wrong. Advice is based on past data and trends and is not guaranteed. Confirm the rate at the mandi before selling."*
