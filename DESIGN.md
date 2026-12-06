# DESIGN.md — FarmerDiary Design System

## Concept
"Kisan ka khata x Liquid Glass": glass panels floating on a smoky ivory field, with subtle diary touches.

## Tokens (use ONLY these)
- `--ivory`: `#FAF8F3`
- `--white`: `#FFFFFF`
- `--ink`: `#08090B`
- `--blue`: `#A8C9C8`
- `--blue-soft`: `#D9E8E7`
- `--lime`: `#CDF22B`
- `--warn`: `#CC5500` (tiny warning icons + risk text ONLY)

## Global Rules
- **Ink**: text, icons, thin lines, tiny tooltips/toasts. Never big fills.
- **Blue**: data cards, chart fills, selected states, icon circles.
- **Forbidden**: vibrant/racing orange, red, purple, rainbow gradients, neon glow, dark-mode background, gradient text, heavy black blocks.
- **Gradients**: Soft tonal gradients are allowed ONLY inside the smoky background and glass highlights, using palette colours at low opacity.
- **Radius**: cards `24px`, pills `999px`.
- **Touch targets**: `44px+`.
- **Motion**: spring-based, calm, purposeful; always honour `prefers-reduced-motion` (disable parallax, smoke drift, count-up).
- **Wording**: Never write `"live"` anywhere in UI strings or copy. Use `"Latest daily"` or `"Sample preview"`.
- **Backdrop Limit**: Max **3 `backdrop-filter` layers** in any viewport.

## Typography
- **English / Latin Headings**: `Bricolage Grotesque`, weight `800`, letter-spacing `-0.02em`, loaded via `next/font` with `display: "swap"` (fallback `Inter Tight`). Sentence case, ending with a tiny lime dot.
- **Hindi Headings (`:lang(hi)`)**: `Noto Sans Devanagari` weight `800`, letter-spacing `0`, line-height `1.3`, `text-wrap: balance`, never negative tracking.
- **Body**: `Inter` (`400/500`); Hindi (`:lang(hi)`): `Noto Sans Devanagari` `400/500`, `17–18px`, line-height `1.7`.
- **Numbers**: `tabular-nums`.
- **Heading Sizes**:
  - `H1`: `clamp(2.4rem, 5.2vw, 4.4rem)`
  - `H2`: `clamp(1.9rem, 3.4vw, 2.8rem)`
  - Phrases that must stay together use `white-space: nowrap` on desktop and a smaller `clamp()` on mobile so lines never break awkwardly.
- **Anchors**: Every landing section uses `scroll-margin-top = header height + 16px`.

## Landing Page Rules (Strict Budget)
- **Landing Budget**: Each section = **1 headline (max 6 words)**, **1 sub-line (max 16 words)**, **1 visual**. Card text **max 8 words**.
- **Numbers Cap**: No more than **3 real numbers** on the whole landing page (only in the Reality strip). No mini-calculators, tables, marquees, or charts on the landing page.
- **Lime Budget (Landing)**: `--lime` (`#CDF22B`) ONLY on the primary CTA button and tiny dots (headline dot, travelling dot). Max **3%** of any viewport. Never on chips, pills, or badges on the landing page. (Inside the app routes, `--lime` stays <= 5% and `DemoDataChip` keeps its existing in-app chip appearance.)
- **Demo Label (Landing)**: ONE small `--blue-soft` outline `<SampleLabel />` per mockup (`"SAMPLE PREVIEW"` / `"Sample preview, demo data"`), `--ink` `11px` uppercase caps with a tiny `--ink` dot. Never a lime chip per card. In the landing context (`/`), `<DemoDataChip />` automatically renders as `<SampleLabel />`.

## Patterns (v2 App Workspace)
- **Receipt / ledger card**: frosted white glass (`24px` radius) with faint ruled lines, dotted leaders between label and amount, and `--ink` text.
- **"Where each Rs 100 went" stacked bar**: charge segments in `--blue` and `--blue-soft` tints (`--ink` hairlines); the net profit segment is the only `--lime`-filled part (small, within the in-app 5% lime budget, with `--ink` text).
- **Risk gauge**: `--ink` outline + `--blue` fill; the High risk band uses a diagonal hatched pattern plus a tiny `--warn` icon (`#CC5500`), never colour alone (colour-blind safe).
- **Bubble chart (opportunity vs risk)**: bubbles in `--blue` / `--blue-soft` tints with `--ink` outline, and a small `--lime` dot marking the top pick.
- **SeasonChip**: `999px` pill displaying today's date (`Asia/Kolkata`) and active season (`Kharif` / `Rabi` / `Zaid`) in `--blue-soft` with `--ink` text.
- **SearchCombobox**: portal-mounted popover above the header z-index token with almost-opaque glass (`>=96%` `--white`), max-height scroll, keyboard navigation, and mobile bottom sheet; supports English, Hindi script, and Hinglish search.
- **CropCard**: `24px` glass card displaying crop name (HI/EN), storability status (`not verified` when unknown), price/profit range, confidence badge, risk gauge, and inline data-basis tag.
