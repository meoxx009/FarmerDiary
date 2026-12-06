# Environment Variables Checklist (Vercel & Local)

Use this checklist to configure FarmerDiary environments without exposing secrets. Never commit `.env.local` or paste secret values into documentation or client code.

## Variable Inventory & Scope

| Variable Name | Visibility / Scope | Required? | Purpose |
| :--- | :--- | :--- | :--- |
| `NEXT_PUBLIC_SUPABASE_URL` | Public (`NEXT_PUBLIC_`) | Yes (live auth) | Supabase project URL (`https://<ref>.supabase.co`). |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public (`NEXT_PUBLIC_`) | Yes (live auth) | Supabase anon/publishable client key (`role: anon`). |
| `SUPABASE_SERVICE_ROLE_KEY` | **Server-only** | Yes (account delete) | Admin key used strictly on server routes (`DELETE /api/account`). |
| `NEXT_PUBLIC_ALLOW_GUEST` | Public (`NEXT_PUBLIC_`) | Optional (`true`) | Enables guest preview mode when set to `true`. |
| `DATA_GOV_API_KEY` | **Server-only** | Yes (real mandi feed) | Agmarknet / data.gov.in API key (`api-key` query parameter on server). |
| `DATA_GOV_RESOURCE_ID` | Server-side config | Yes (real mandi feed) | Target data.gov.in dataset resource UUID. |
| `GEMINI_API_KEY` | **Server-only** | Optional (AI routes) | Server-side Gemini API key (`x-goog-api-key` header). |
| `GEMINI_MODEL` | Server-side config | Optional | Chosen Flash model identifier returned by Gemini model check. |
| `CRON_SECRET` | **Server-only** | Optional | Shared secret validating scheduled server cron jobs. |
| `RESEND_API_KEY` | **Server-only** | Optional | Transactional email API key (if configured). |

> **Security rule:** Never prefix `SUPABASE_SERVICE_ROLE_KEY`, `DATA_GOV_API_KEY`, `GEMINI_API_KEY`, `CRON_SECRET`, or `RESEND_API_KEY` with `NEXT_PUBLIC_`.

---

## Steps to Add Variables in Vercel

1. Open the Vercel Dashboard -> select your FarmerDiary project -> **Settings** -> **Environment Variables**.
2. Add each variable name and its corresponding value one by one:
   - Check all three environment scopes where applicable: **Production**, **Preview**, and **Development** (keeping separate test/staging values for Preview/Development if using separate Supabase projects).
   - Never expose **Server-only** variables to the browser or prefix them with `NEXT_PUBLIC_`.
3. Confirm Supabase Auth **Redirect URLs** (`Authentication -> URL Configuration`) include:
   - `https://<your-production-domain>/auth/callback`
   - `https://<your-preview-domain>/auth/callback`
   - `http://localhost:3045/auth/callback`
4. Click **Save** after adding variables.
5. Open **Deployments** -> select the latest deployment menu (`...`) -> **Redeploy** (ensuring **Use existing Build Cache** is unchecked if `NEXT_PUBLIC_*` values changed so they bake cleanly into the new build).
