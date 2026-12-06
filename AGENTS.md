# AGENTS.md — FarmerDiary Project Rules

Project: **FARMERDIARY**

## LOCKED RULES

1. Mandi prices are "Latest daily", never "live". Every price shows "Last updated: <date, time>" and its source.
2. Real data only. No invented statistics, user counts, revenue, testimonials, awards. Mock data must show a visible "Demo data" chip.
3. Private/corporate prices have no open feed. They appear ONLY in a "Verified Buyer Offer Board". MVP = empty state + "Register interest". Never fabricate offers.
4. Every AI output shows this exact banner:
   "AI can be wrong. Advice is based on past data and trends and is not guaranteed. Confirm the rate at the mandi before selling."
5. Forecasts are always a RANGE + confidence (High/Medium/Low) + one-line reason. Never a single promised number.
6. Prices in chat/advice come from the data layer via tools, never from model memory. If no data: say "Abhi data nahi mila".
7. Warehouse MVP = directory + enquiry only. No booking, no payment.
8. Distance (km) and transport cost are entered MANUALLY by the user. Location is auto-detected (browser geolocation, with consent) with a manual state/district fallback.
9. Disease advice: no pesticide doses from AI. Say "follow the product label / confirm with KVK". Low confidence → "Please consult your KVK / agriculture expert."
10. Loan/KCC/insurance = information + partner referral only, no advice.
11. Photos and location need explicit consent and a delete option.
12. Hindi-first copy with English toggle. All strings in i18n files.
13. Code: TypeScript strict, no `any`, components small, every data function returns a typed interface so mock and live share one shape.
14. DATE AND SEASON: The app always knows today's date (timezone Asia/Kolkata) and the current season. Use only `getToday()` and `getSeasonFor()` from `src/lib/season`. Never hardcode dates. App-defined general calendar: Kharif = Jun 1 to Oct 31, Rabi = Nov 1 to Mar 31, Zaid = Apr 1 to May 31. Label sowing/harvest notes as "General guidance: varies by state and crop".
15. CROPS: The crop list is the full catalogue of commodities traded in mandis (not a short list). Every crop picker is searchable (English, Hindi script, Hinglish aliases). A crop with no price data shows "No price data for this crop here", never invented numbers. Storable / perishable / unit flags are required per crop; unknown = "not verified" and the engine must NOT recommend STORE for unknown storability.
16. PROFIT PAGE: City B is optional; the first option is "None (N/A)". Each selected city shows the list of mandis in that city/district with prices for the chosen crop (with its own crop picker), so the user never has to check prices elsewhere. Profit is explained as a receipt: every charge in rupees and as % of sale value, final profit in rupees and %, and a closing suggestion. All numbers come from engine functions; the lines must sum exactly to the totals.
17. PLANNER: A Season Planner compares crops for an upcoming season. It never promises profit. Output = relative potential, profit RANGE (only when the user gave yield and cost), confidence, one-line reason, and a risk score 0-100 with category-wise scores. Every category shows its data basis tag: "Our calculation from price history" | "From your inputs" | "General guidance (not verified)" | "Not enough data". Categories without data are excluded and weights re-normalised, with data coverage shown. Yield, cost and crop attributes are never invented. In demo mode show a banner: "Demo data: recommendations are for UI preview only".
18. NO "Sources & About" page. Sources stay inline on every data block (source name + Last updated). Privacy controls (language, Lite visuals, "Delete my data") live in a header Settings menu, because rule 11 (consent and delete option) still applies.
19. DROPDOWNS: Every popover/select/combobox renders in a portal above the header (z-index token), with an almost-opaque glass background (>=96% white), max-height with scroll, keyboard navigation, and becomes a bottom sheet on mobile. Page text must never show through a popover.
20. NO IDENTITY: No team, college, or member names anywhere in the app, docs or metadata.
21. Auth: Supabase Auth; farm data stays local-first on the device; account holds only identity and consent; AI routes require a session.
