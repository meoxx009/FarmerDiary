# Deploying FarmerDiary on Vercel

- **Production URL:** https://farmer-diary-lmav.vercel.app

## 1. Import the Repository

1. Open the Vercel Dashboard → **Add New → Project** and import **`meoxx009/FarmerDiary`**.
2. **Important:** Because the GitHub repository was recreated, any older Vercel project link pointing to the deleted repository is broken. Re-link or create the fresh Vercel project from `meoxx009/FarmerDiary` (`main` branch).
3. Verify settings in Vercel:
   - **Root Directory:** `./` (where `package.json` resides)
   - **Framework Preset:** `Next.js`
   - **Install Command:** `npm ci`
   - **Build Command:** `npm run build`

---

## 2. Production & Serverless Readiness Notes

Code checks confirm the following runtime notes before enabling external feeds:

- **Hardcoded `localhost`:** None in production API/runtime paths (`src/components/onboarding/step-location.tsx` and `src/components/shell/location-sheet.tsx` check `localhost` solely for local geolocation secure-origin detection; tests only use `localhost`).
- **Read-only Serverless Filesystem:** `src/lib/data/server/agmarknet.ts` and `src/lib/data/server/history-store.ts` call `mkdir` / `writeFile` targeting `AGMARKNET_CACHE_PATH` and `AGMARKNET_HISTORY_PATH` (defaulting to `./data/...`). On Vercel serverless functions, only `/tmp` is writable at runtime:
  - Set `AGMARKNET_CACHE_PATH=/tmp/agmarknet-cache.json` and `AGMARKNET_HISTORY_PATH=/tmp/agmarknet-history.json` (remembering `/tmp` is ephemeral per warm instance), and use Supabase `public.mandi_prices` (`supabase/migrations/001_init.sql`) for persistent history.
  - `WDRA_CSV_PATH` reads a bundled/mounted CSV if present and falls back cleanly when omitted.
- **No `vercel.json` / Crons added:** No cron configuration file is bundled unless you add `/api/cron/ingest-prices` and configure a matching schedule.

---

## 3. Environment Variables (Names & Safe Mode Defaults)

Add variables in **Vercel → Project Settings → Environment Variables** (never put real secrets in Git; keep `.env.local` local):

### Safe Initial Mode Flags
- `DATA_MODE` = `demo`
- `NEXT_PUBLIC_DATA_MODE` = `demo`
- `DATA_GOV_UNITS_CONFIRMED` = `false` (server config; set `true` only after verifying units are INR/quintal)
- `NEXT_PUBLIC_ALLOW_GUEST` = `true` (optional guest preview)
- `NEXT_PUBLIC_GOOGLE_AUTH` = `true` or `false`

### Public Client Variables (`NEXT_PUBLIC_*` — baked at build time)
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `NEXT_PUBLIC_DATA_MODE`
- `NEXT_PUBLIC_ALLOW_GUEST`
- `NEXT_PUBLIC_GOOGLE_AUTH`

### Server-Only Variables (never prefix with `NEXT_PUBLIC_`)
- `DATA_MODE`
- `SUPABASE_SERVICE_ROLE_KEY`
- `DATA_GOV_IN_API_KEY` (and/or `DATA_GOV_API_KEY` if running verification/ingest scripts)
- `DATA_GOV_RESOURCE_ID`
- `DATA_GOV_FIELD_MAP` (optional JSON override)
- `DATA_GOV_UNITS_CONFIRMED`
- `DATA_GOV_TIMEOUT_MS`
- `AGMARKNET_CACHE_PATH` (`/tmp/agmarknet-cache.json` on Vercel)
- `AGMARKNET_HISTORY_PATH` (`/tmp/agmarknet-history.json` on Vercel)
- `WDRA_CSV_PATH` (optional)
- `GEMINI_API_KEY`
- `GEMINI_MODEL`
- `GEMINI_FALLBACK_MODEL` (optional)
- `CRON_SECRET` (optional)
- `RESEND_API_KEY` (optional)

> [!IMPORTANT]
> **Redeploy after every environment change.** All `NEXT_PUBLIC_*` values are compiled into client bundles during `next build`, so updating env variables alone does not update live bundles until a fresh deployment completes.

---

## 4. Supabase Auth & Google OAuth URLs

In **Supabase Dashboard → Authentication → URL Configuration**:
- **Site URL:** `https://<your-vercel-domain>`
- **Redirect URLs:** add both:
  - `https://<your-vercel-domain>/**`
  - `http://localhost:3000/**`
- For demo/testing convenience, disable **Confirm email** in Email Auth settings so new test signups enter onboarding immediately.

If **Google Login** (`NEXT_PUBLIC_GOOGLE_AUTH=true`) is enabled:
- Add `https://<your-vercel-domain>` under **Authorized JavaScript origins** in your Google Cloud OAuth Client, alongside Supabase's `/auth/v1/callback` redirect URI.

---

## 5. Post-Deploy Smoke Test Checklist

Run through each route on your deployed Vercel URL:
1. `/` (Landing): bilingual overview, Hindi summary, Sample Decision Preview (`Demo data` chip visible).
2. `/signup` & `/login`: register/login works; logout returns cleanly to `/`.
3. `/home`: set location (`State` / `District`), switch crop chips and searchable combobox, verify `TODAY'S DECISION` and `LATEST DAILY PRICE` sync with `Demo data` chip visible.
4. `/prices`: `Latest daily` rates, `Last updated` timestamp, 6-month chart, and `Demo data` chip.
5. `/weather`: forecast loads from Open-Meteo cleanly without API key errors.
6. `/chat`: authenticated session sends distinct questions, returns tool-grounded answers, and displays the mandatory AI verification banner once.
7. `/disease`: photo consent gate opens cleanly and never suggests chemical dosages.
