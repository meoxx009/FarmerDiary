# FarmerDiary Performance Baseline

Measured before performance optimizations on production `next build` + `npx next start -p 3049` (Lighthouse 13.7.0 mobile preset via headless Edge, with `Cookie: fd-guest=1; fd-onboarded=1; fd-consent=1`).

## 1. Mobile Lighthouse Baseline

| Route | Score | FCP (ms) | LCP (ms) | CLS | TBT (ms) | SI (ms) | Total Bytes (KB) | Script Transfer (KB) | Font Transfer (KB) |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `/` | 97 | 909 | 909 | 0.002 | 184 | 1903 | 953.4 | 626.9 | 289.7 |
| `/home` | 99 | 910 | 910 | 0 | 148 | 1930 | 933.7 | 621.4 | 272.9 |
| `/prices` | 95 | 910 | 910 | 0.001 | 250 | 2550 | 927.1 | 619.4 | 272.9 |
| `/profit` | 99 | 1172 | 1172 | 0 | 134 | 2078 | 968.6 | 625.2 | 303.2 |
| `/chat` | 99 | 910 | 910 | 0 | 119 | 1986 | 913.3 | 604.9 | 272.9 |

## 2. Per-Route First-Load JS & CSS (Measured from `.next/server/app/**/*.html` Script/Style Graph)

| Route | JS Chunks | First-Load JS Raw (KB) | First-Load JS Gzip (KB) | CSS Gzip (KB) | Target (`<= 200 KB`) |
| :--- | ---: | ---: | ---: | ---: | :--- |
| `/` | 19 | 2143.1 | 644.4 | 15.3 | FAIL |
| `/advice` | 19 | 2123.6 | 638.9 | 15.3 | FAIL |
| `/auth/consent` | 18 | 2175.2 | 651.8 | 15.3 | FAIL |
| `/chat` | 17 | 2078.5 | 623.2 | 15.3 | FAIL |
| `/design` | 14 | 2052.3 | 614.7 | 15.3 | FAIL |
| `/diary` | 19 | 2113.6 | 634.8 | 15.3 | FAIL |
| `/diary/report` | 18 | 2091.9 | 628.6 | 15.3 | FAIL |
| `/disease` | 17 | 2072.6 | 621.3 | 15.3 | FAIL |
| `/forgot-password` | 19 | 2214.0 | 664.9 | 15.3 | FAIL |
| `/home` | 18 | 2125.9 | 639.3 | 15.3 | FAIL |
| `/login` | 19 | 2217.3 | 666.1 | 15.3 | FAIL |
| `/planner` | 19 | 2138.2 | 640.0 | 15.3 | FAIL |
| `/planner/report` | 19 | 2143.1 | 641.5 | 15.3 | FAIL |
| `/prices` | 19 | 2119.2 | 637.0 | 15.3 | FAIL |
| `/privacy` | 17 | 2060.2 | 617.6 | 15.3 | FAIL |
| `/profit` | 19 | 2140.9 | 642.8 | 15.3 | FAIL |
| `/reset-password` | 19 | 2214.2 | 665.0 | 15.3 | FAIL |
| `/signup` | 19 | 2219.8 | 666.8 | 15.3 | FAIL |
| `/start` | 17 | 2078.6 | 623.8 | 15.3 | FAIL |
| `/terms` | 17 | 2059.1 | 617.5 | 15.3 | FAIL |
| `/warehouse` | 17 | 2077.2 | 621.9 | 15.3 | FAIL |
| `/weather` | 19 | 2112.9 | 635.7 | 15.3 | FAIL |

## 3. Baseline Bottlenecks Identified by Measurement

1. **First-Load JS (`614.7–666.8 KB gzip` / `2,052–2,220 KB raw`):** Exceeds the `~200 KB` budget on every route (>3x). Top shared chunks pulled into every page include `recharts`, `fuse.js`, `cmdk`, `dexie`, `@supabase/supabase-js`, and full crop/mandi datasets via barrel imports (`@/components/ui` & `AppShell` -> `SettingsMenu`/`LocationSheet`).
2. **Mobile `/prices` TBT (`250 ms`):** Exceeds `200 ms` budget due to synchronous hydration of chart libraries (`recharts`), search comboboxes, and full crop/mandi rendering.
3. **Font Transfer (`272.9–303.2 KB` across 4 font families):** `layout.tsx` loads `Bricolage_Grotesque`, `Inter_Tight`, `Inter`, and `Noto_Sans_Devanagari` simultaneously.
4. **Missing Route `loading.tsx` Skeletons & Caching:** No `loading.tsx` skeletons on `/home`, `/prices`, `/profit`, `/weather`, or `/chat`; `/api/prices` lacks HTTP `Cache-Control` `s-maxage=3600, stale-while-revalidate` headers; `SmokeBackground` renders 5 `filter: blur(...)` blobs + `<feTurbulence>` SVG noise layer.
