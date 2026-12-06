# FARMERDIARY — 3-Minute Demo Script (Change Request v2)

**Guardrails during every screen:**
- Point out **`Demo data`** chip on seeded views and **`Last updated: <date, time>` + source** (`Agmarknet / data.gov.in`, `Open-Meteo`) on data blocks.
- Point out **ranges + confidence + one-line reason** (never promised profits or fixed point forecasts).
- Note the mandatory AI disclaimer on every recommendation card: *"AI can be wrong. Advice is based on past data and trends and is not guaranteed. Confirm the rate at the mandi before selling."*

---

## Flow (`~3 minutes`)

1. **Landing (`/`) — *~20s***
   - Highlight the Hindi-first Liquid Glass hero card (`#FAF8F3` ivory, `#A8C9C8` pale-blue frost, `#CDF22B` lime CTA + dot accent), floating glass navbar, branching `How it works` flow, clean bento features, honesty section with single AI disclaimer, and `"FARMERDIARY"` branding (zero team/college credits or separate about page).
   - Click **"Sign up" / "साइन अप करें"** -> `/signup`.

2. **Sign up (`/signup`) & Auth Fallback — *~20s***
   - Show the split-screen auth card (`Full name`, `Email`, `Password` strength meter, DPDP Act 2023 consent checkbox) or use the fallback **"Try demo without an account"** (`"बिना खाते के डेमो आज़माएं"`) to preview without creating an account.
   - Completing Sign up routes first-time users automatically to `/start` onboarding (returning users via `/login` go straight to `/home`).

3. **Start Onboarding (`/start`) — *~20s***
   - Choose language (`हिन्दी` or `English`), pick State & District via searchable combobox (with browser geolocation consent option + manual fallback), pick a primary crop (`Wheat / गेहूँ`), accept explicit privacy consent, and continue to `/home`.

3. **Home Dashboard (`/home`) — *~25s***
   - Show the **Season Strip** + header **`SeasonChip`** (`Asia/Kolkata` date, current season e.g. Kharif/Rabi/Zaid, `"General guidance: varies by state and crop"`, days until next season, and quick link to `/planner`).
   - Walk through Today's Decision Card (`SELL_NOW` / `STORE` / `SELL_AT_OTHER_MANDI` — noting how non-storable or unverified crops never recommend `STORE`), Latest Mandi Price tile (`Last updated:` + source + `Demo data`), and Weather strip.

4. **Mandi Prices (`/prices`) — *~25s***
   - Open the searchable, virtualised **Crop Combobox** (above the header, opaque frost surface, mobile bottom sheet; test alias search like `gehu` / `aloo` / `"गेहूं"`).
   - Review Latest daily mandi rate, nearby mandis comparison, 6-month trend chart, and the **Verified Buyer Offer Board** honest MVP empty state + `"Register interest"` (zero fabricated buyer offers).

5. **Net Profit Calculator (`/profit`) — *~35s***
   - Confirm **City B defaults to `None (N/A)`** — inspect the **Mandis in City A** panel below the picker (with its `"Same as calculator crop"` toggle), click `"Use this price"`, edit price once to trigger `"edited by you"`, and examine the single-city **receipt-style ledger** (every charge in ₹ and % of gross + exact net income).
   - Now switch City B to compare a second city (`Indore`), enter manual distance (`km`) and transport (`₹`), import optional Season Cost from Diary, and show the two-city receipt comparison + closing `suggest()` recommendation card.

6. **Season Planner (`/planner`) — *~35s***
   - Click **"Plan next season"** (or open `/planner`): show the persistent top banner `"Demo data: recommendations are for UI preview only."`, target season selector (`Next season` / `The one after`), and searchable multi-crop chips (1–6 crops).
   - Switch Risk preference (`Low` / `Balanced` / `High risk`) to show ranking reorder dynamically without promising profit.
   - Open **Profit** tab (profit range appears only when yield & cost are entered) and **Risk** tab (5 category rows with `"Our calculation from price history"`, `"From your inputs"`, `"General guidance (not verified)"`, or `"Not enough data"` + re-normalised coverage %).
   - Click **"Save plan to Diary"** (creates a `Planned` season in Dexie without touching existing Diary logs) and preview **"Print / Save PDF"** (`/planner/report`).

7. **Chat (`/chat`) — *~15s***
   - Ask **`"Aaj kaun sa season hai?"`** -> shows injected IST date, current season label, sowing/harvest guidance, and next season.
   - Ask **`"Aaj gehu ka bhav?"`** -> returns tool-grounded rate from the data layer with `Agmarknet`, `Last updated:`, and the mandatory AI disclaimer.

8. **Header Settings > Delete all my data — *~15s***
   - Open the header Settings popover (`हिं` / `EN` chip), toggle **`English` / `हिन्दी`** and **`Lite visuals`**, point out the plain-text on-device storage explanation, and click **"Delete all my data"** -> confirm dialog clears Zustand state, Dexie IndexedDB, and local caches.
