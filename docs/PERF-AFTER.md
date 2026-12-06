# FarmerDiary Performance Report (Before vs After)

Measured on production `next build` + `npx next start -p 3049` (Lighthouse 13.7.0 mobile preset via headless Edge, with `Cookie: fd-guest=1; fd-onboarded=1; fd-consent=1`).

## 1. Mobile Lighthouse (Before vs After)

| Route | Score (Before → After) | LCP ms (Before → After) | CLS (Before → After) | TBT ms (Before → After) | SI ms (Before → After) | Script KB (Before → After) | Font KB (Before → After) |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `/` | 97 → **99** | 909 → **911** | 0.002 → **0** | 184 → **99** (-46%) | 1903 → **1813** | 626.9 → **510.8** (-18.5%) | 289.7 → **245.5** (-15.3%) |
| `/home` | 99 → **100** | 910 → **908** | 0 → **0** | 148 → **69** (-53%) | 1930 → **1383** (-28%) | 621.4 → **547.0** (-12.0%) | 272.9 → **228.8** (-16.2%) |
| `/prices` | 95 → **97** | 910 → **909** | 0.001 → **0.001** | 250 → **200** (-20%) | 2550 → **2222** (-13%) | 619.4 → **525.5** (-15.2%) | 272.9 → **228.8** (-16.2%) |
| `/profit` | 99 → **100** | 1172 → **1126** | 0 → **0.001** | 134 → **91** (-32%) | 2078 → **1447** (-30%) | 625.2 → **549.9** (-12.0%) | 303.2 → **259.0** (-14.6%) |
| `/chat` | 99 → **100** | 910 → **909** | 0 → **0** | 119 → **51** (-57%) | 1986 → **1698** (-14%) | 604.9 → **428.6** (-29.1%) | 272.9 → **228.8** (-16.2%) |

### Target Check (Mobile)
- **LCP `< 2.5s`:** PASS on all measured routes (`908–1126 ms`).
- **CLS `< 0.1`:** PASS on all measured routes (`0–0.001`).
- **INP `< 200 ms` (TBT proxy):** PASS on `/`, `/home`, `/profit`, `/chat` (`51–99 ms`); `/prices` is right at **`200 ms`** (reduced from `250 ms`).
- **First-Load JS `<= ~200 KB`:** Reduced substantially across all 22 routes (**`-14.7%` to `-49.3%` gzip**; e.g., `/design` `-302.8 KB`, `/chat` `-197.2 KB`, `/disease` `-198.6 KB`, `/prices` `-116.6 KB`, `/` `-119.0 KB` gzip), but **still above `200 KB` gzip** (`311.9–544.5 KB gzip`). See Section 3 for the exact shared chunk breakdown.

## 2. Per-Route First-Load JS & CSS (Before vs After)

| Route | JS Gzip Before (KB) | JS Gzip After (KB) | Delta (KB) | JS Raw Before (KB) | JS Raw After (KB) | CSS Gzip (KB) |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: |
| `/` | 644.4 | **525.4** | -119.0 | 2143.1 | 1684.0 | 14.7 |
| `/advice` | 638.9 | **537.1** | -101.8 | 2123.6 | 1713.7 | 14.7 |
| `/auth/consent` | 651.8 | **525.6** | -126.2 | 2175.2 | 1704.4 | 14.7 |
| `/chat` | 623.2 | **426.0** | -197.2 | 2078.5 | 1368.6 | 14.7 |
| `/design` | 614.7 | **311.9** | -302.8 | 2052.3 | 993.6 | 14.7 |
| `/diary` | 634.8 | **532.1** | -102.7 | 2113.6 | 1704.2 | 14.7 |
| `/diary/report` | 628.6 | **527.2** | -101.4 | 2091.9 | 1686.3 | 14.7 |
| `/disease` | 621.3 | **422.7** | -198.6 | 2072.6 | 1361.1 | 14.7 |
| `/forgot-password` | 664.9 | **538.1** | -126.8 | 2214.0 | 1741.0 | 14.7 |
| `/home` | 639.3 | **542.1** | -97.2 | 2125.9 | 1731.3 | 14.7 |
| `/login` | 666.1 | **539.8** | -126.3 | 2217.3 | 1746.5 | 14.7 |
| `/planner` | 640.0 | **538.1** | -101.9 | 2138.2 | 1731.1 | 14.7 |
| `/planner/report` | 641.5 | **539.6** | -101.9 | 2143.1 | 1736.1 | 14.7 |
| `/prices` | 637.0 | **520.4** | -116.6 | 2119.2 | 1664.2 | 14.7 |
| `/privacy` | 617.6 | **415.4** | -202.2 | 2060.2 | 1345.0 | 14.7 |
| `/profit` | 642.8 | **544.5** | -98.3 | 2140.9 | 1742.8 | 14.7 |
| `/reset-password` | 665.0 | **538.1** | -126.9 | 2214.2 | 1741.3 | 14.7 |
| `/signup` | 666.8 | **540.5** | -126.3 | 2219.8 | 1749.0 | 14.7 |
| `/start` | 623.8 | **519.8** | -104.0 | 2078.6 | 1667.2 | 14.7 |
| `/terms` | 617.5 | **415.3** | -202.2 | 2059.1 | 1343.9 | 14.7 |
| `/warehouse` | 621.9 | **521.3** | -100.6 | 2077.2 | 1674.2 | 14.7 |
| `/weather` | 635.7 | **535.1** | -100.6 | 2112.9 | 1708.9 | 14.7 |

## 3. Why Baseline Shared JS Remains Above `200 KB` Gzip

Every route shares the global layout (`I18nProvider`, `MotionRoot`, `AppShell` navigation, Supabase auth session client). Inspecting `.next/static/chunks/` shows that 5 framework/shared chunks alone account for **`269.2 KB` gzip**:

1. Next.js + React 19 client runtime (`24egn35n33i5b.js`): **70.6 KB gzip**
2. `@supabase/supabase-js` + `@supabase/ssr` (`02ygf3b0agaln.js`): **67.8 KB gzip**
3. Bilingual `en.json` + `hi.json` + `I18nProvider` (`115ejne04n-14.js`): **47.8 KB gzip**
4. Next.js App Router/RSC chunk (`2__kxb-tv1og8.js`): **44.3 KB gzip**
5. `motion/react` (`0cz1d0mv5g_q7.js`): **38.7 KB gzip**

Further reducing shared chunks below `~200 KB` gzip would require removing Framer Motion (`motion/react`), lazy-loading `@supabase/supabase-js`, or fetching locale dictionaries asynchronously instead of synchronous `getDictionary()`. Route-specific feature bundles (`Recharts`, `ChatWorkspace`, `DiseaseWorkspace`, `LocationSheet`, `SettingsMenu`, `MspTab`, `PrivateOffersTab`, below-the-fold landing sections) were split out cleanly.

## 4. Changes Applied

1. **Fonts (`src/app/layout.tsx`, `src/app/globals.css`):** Removed redundant `Inter_Tight` Google Font (aliased to `--font-inter`), restricted `Inter` and `Noto_Sans_Devanagari` to weights `["400", "600", "700"]`, kept `display: "swap"` and `latin`/`devanagari` subsets, cutting Font Transfer by ~15%.
2. **Code Splitting & Barrel Removal:**
   - Removed static `PriceLineChart` (`recharts`) export from `@/components/ui/index.ts`; loaded via `next/dynamic(..., { ssr: false })`.
   - Split `@/stores/app-store.ts` from `@/lib/data` barrel to `@/lib/data/crops`, preventing `dexie`/warehouses/mandi mock datasets from entering routes like `/chat`, `/disease`, `/privacy`, `/terms`, `/design`.
   - Switched layout/shell/landing/home/prices/profit modules from `@/components/ui` and `@/lib/data` barrels to leaf imports.
   - Dynamically loaded `AppHeader`, `DesktopRail`, `MobileBottomNav`, `FloatingChatButton`, `OfflineDetector`, `LandingNavbar`, `LocationSheet`, `MoreSheet`, `SettingsMenu`, `ChatWorkspace`, `DiseaseWorkspace`, `MspTab`, `PrivateOffersTab`, and below-the-fold landing sections + `hero-preview-data`.
3. **Images & Assets (`next.config.ts`):** Enabled `images: { formats: ["image/avif", "image/webp"] }` and `experimental.optimizePackageImports` for `lucide-react` and Radix UI packages.
4. **GPU & Rendering Work:** Replaced 5 animated blur layers + `<feTurbulence>` filter in `SmokeBackground` with a static CSS `radial-gradient` backdrop; switched mobile cards in `GovtMandiTab` to `solid-frost` (capping concurrent `backdrop-filter` elements) and paginated mandi rows (`25` initial rows with "Show more").
5. **Routing, Skeletons & HTTP Caching:** Added `loading.tsx` skeletons matching page layout dimensions on `/home`, `/prices`, `/profit`, `/weather`, and `/chat` (`CLS = 0–0.001`), added explicit `prefetch` on sidebar navigation links, updated `public/sw.js` cache to `farmerdiary-shell-v4` (cache-first/SWR on static assets only), and set `Cache-Control: public, s-maxage=3600, stale-while-revalidate=18000` on `/api/prices` and `immutable` 1-year caching on `/icons/*`.
6. **Dead Code & Dependency Audit:** Verified `0` `console.log(` calls in `src/` and no unused dependencies in `package.json`.
