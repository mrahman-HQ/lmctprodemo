# HANDOFF — LMCT PRO

> **READ FIRST if you're a fresh Claude.** The user has TWO projects on their machine:
> - `/Users/mrahman/Desktop/LMCT PRO UPDATE/` ← **this one**, that's where you are
> - `/Users/mrahman/Desktop/Project 1/` ← PEP (Pedagogy Evaluation Platform), unrelated
>
> If your CWD is anywhere except `/Users/mrahman/Desktop/LMCT PRO UPDATE/`, `cd` there before running anything. Confirm with `pwd`. Confirm this is the right repo by checking `git remote -v` shows `lmctpro2026/lmctprodemo`.

You're a fresh Claude. Read this top-to-bottom — it covers everything you need. Don't re-survey the codebase.

LMCT PRO is a Next.js 15 + Supabase dealer management platform for Australian Licensed Motor Car Traders. The brand is premium-automotive editorial — Fraunces serif, cream/ink/gold/emerald, Australian voice, S-Class energy. The user (Mushfiqur Rahman / `m.rahman746301@gmail.com`) is the developer building this for Sam (`sami@studyin.com.au`).

- **Live:** https://lmctpro.com.au
- **Repo:** https://github.com/lmctpro2026/lmctprodemo (the old `edgematrx/lmctprodemo` URL is dead — push to the new one)
- **Vercel project:** `v0-lmct-pro-website` (canonical). `lmctprodemo` is legacy, ignore.
- **Supabase project ref:** `ipmrufgdykvjvejvquin`
- **Target:** first paying VIC dealer ASAP. Original 7-day push from 2026-05-27 — infrastructure is now built, demo seeded, blocker is the user pasting SQL + Vercel env vars (see §4).

---

## 1. State right now

### Branch
- `main` clean against `origin/main`.
- Latest commit: `db4e769 scripts: create-demo-dealer.mjs — provisions test dealer + seeds 25 cars + 12 sales`.

### Pages live in production
| URL | What it is |
|---|---|
| `/` | Editorial cream landing with 6 sections (hero · auto-cycling showcase · bento · MAX moment · testimonials · FAQ · pricing · final CTA · footer). Mobile-fixed. Apple-touch-icon SSR'd. |
| `/demo` | Demo booking form → posts to `/api/demo` → Resend email to Sam (logs to console if Resend not configured) |
| `/auth/login`, `/auth/sign-up` | Supabase auth |
| `/dashboard/*` | Dealer dashboard: stock, sales, customers, scanner (plate + paste), listing, forms, tasks, reports, intel, assistant (MAX with chips + memory), network (Phase 5 placeholder), settings (4 tabs incl. Your AI) |
| `/admin` | Founder-only 6-tab console (Overview / Dealers / Live Feed / Market Intelligence / Revenue / AI Engine). Realtime feed once 008 SQL applied. |
| `/apple-icon` | Auto-generated 180×180 PNG via `next/og` ImageResponse |

### Two provisioned accounts (already on the live site)
**Founder** — sees `/admin` + their own (empty) `/dashboard`:
```
Email:     m.rahman746301@gmail.com
Password:  Admin@LMCTpro2026
Role:      founder
User id:   c292597e-30df-4c8f-91a3-8e728acff390
```

**Demo dealer** — Westside Motors (Footscray), pre-loaded with 25 vehicles + 12 sales spread over 90 days. Use this to test the SaaS as an end user, and to populate the founder's `/admin` aggregates:
```
Email:     dealer.demo@lmctpro.com.au
Password:  DemoDealer@2026
Role:      dealer
User id:   bafdb19c-6030-45d6-85e6-3dd333b29c42
Stock:     25 vehicles (18 Available, 2 Reserved, 5 Sold)
Sales:     12 (5 fresh, 5 in 30-60d band, 5 aged 60+, mixed makes/bodies/sources)
```

To re-provision either (idempotent — wipes only the target user's seed data, not other dealers):
```bash
node --env-file=.env.local scripts/create-founder.mjs        # founder
node --env-file=.env.local scripts/create-demo-dealer.mjs    # demo dealer + seed
```

### What's hardcoded vs env var

Public Supabase URL + anon key are **hardcoded as fallbacks** in `lib/supabase/config.ts`. Both are public-by-design (anon key has zero permissions beyond RLS). So login works regardless of Vercel env vars.

These still need Vercel env vars to function:
| Var | What it powers | Status |
|---|---|---|
| `SUPABASE_SERVICE_ROLE_KEY` | Stripe webhook, admin override, `/api/admin/run-market-intel` trigger | Not in Vercel yet |
| `ANTHROPIC_API_KEY` | `/api/chat` (MAX assistant). Returns clean 503 without it. | Not set |
| `RESEND_API_KEY` + `RESEND_FROM_EMAIL` | Sale receipts, demo lead emails. Queues to console without. | Not set |
| `STRIPE_SECRET_KEY` + `STRIPE_WEBHOOK_SECRET` + `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` + 2 price IDs | Billing. Returns 503 without. | Not set |
| `NEXT_PUBLIC_SITE_URL` | Stripe redirects, email links | Should be `https://lmctpro.com.au` |

All values are in user's local `.env.local` (and `.env.local.save` backup). The user just needs to copy them into Vercel → `v0-lmct-pro-website` → Settings → Environment Variables → Production + Preview + Development.

---

## 2. The pricing model is intentional — no public prices

The landing page **does not show monthly prices** anywhere. Plans on `/#pricing` show name + description + features + CTA, with "By demo" in place of the dollar amount. Below the section header:

> *"Quoted on the demo — sized to your yard, not someone else's. Same in this industry as every other serious DMS."*

This is a deliberate enterprise positioning decision the user made in this session. **Do not add prices back without an explicit instruction.** The plan names — Software + AI / Done For You / Growth — and the `PLAN_PRICE` constants in `app/admin/admin-tabs.tsx` (used only for internal MRR estimates, not surfaced to dealers) are separate from the public-facing landing.

---

## 3. What shipped in this session (commit log)

```
db4e769  scripts: create-demo-dealer.mjs — provisions test dealer + seeds 25 cars + 12 sales
eb36ea0  Emil polish: settle scanner corners, snappier admin pulse, :active on CTAs
6235625  009 SQL: structured suburb / state / dealership_size on profiles
f76432b  Dashboard: new-dealer welcome hero with first-move CTAs
0f2c2b3  Settings: Your AI tab — name, personality, briefing
f07b40f  Pricing: strip dollar amounts, qualify on demo
e0b720d  Landing v3: Emil pass + sharper copy + FAQ section
a8791cd  Network: dealer network placeholder + sidebar nav
21b8188  Scanner v2: plate scan mode with camera, mock lookup, MAX insight
5b6a6c6  MAX v2: aged-stock + market-intel context, suggested chips, memory
33024c3  Admin v2: 6-tab founder console with Realtime live feed
ef4e34b  Foundation: market intel cache, dealer network tables, edge function
8ce4420  Landing: ship cream / canonical, fix mobile, add real apple-icon
```

### Highlights

- **8ce4420 — Landing**: Deleted `/v2` (cream `/` is canonical). Fixed shipped mobile bugs (nav overlap, CTA stacking, above-fold reveal flash). Real 180×180 apple-touch-icon via `app/apple-icon.tsx`. `.env*.save` properly gitignored.

- **ef4e34b — Foundation**: New SQL — `scripts/006_market_intelligence.sql` (cache table, founder-RLS), `scripts/007_dealer_network.sql` (dealer_profiles, dealer_messages, stock_enquiries, all FK to profiles). New Edge Function at `supabase/functions/market-intelligence/index.ts` — Deno, joins sales+vehicles for 90d completed sales, aggregates top_makes / avg_days_by_body / source_roi / fastest_sellers, writes one cache row.

- **33024c3 — Admin v2**: `app/admin/page.tsx` now a thin server data fetcher; UI moved to `app/admin/admin-tabs.tsx` (~770 lines, client). 6 tabs: Overview, Dealers (searchable + filterable + expandable rows), Live Feed (Supabase Realtime on vehicles + sales INSERTs, radar pulse every 30s, rotating market intel snippets every 45s, scanline overlay), Market Intelligence (renders cache), Revenue (mock MRR + churn risk), AI Engine (cache state + Run aggregator button). `scripts/008_founder_read_all.sql` adds founder-bypass SELECT policies on profiles/vehicles/sales/customers + Realtime publication for vehicles + sales. `app/api/admin/run-market-intel/route.ts` is the server-side proxy that triggers the EF using service role.

- **5b6a6c6 — MAX v2**: `lib/ai/system-prompt.ts` now injects aged-stock summary (45+ day Available vehicles), market intel cache (anonymised — "the market" never "other dealers"), avg profit/sale. `app/api/chat/route.ts` adds 4th parallel fetch of latest cache row. Chat UI (`app/dashboard/assistant/page.tsx`) shows persona-aware greeting using `profile.ai_name`, 5 suggested-question chips on first turn, 20-message localStorage memory, 3-dot typing indicator, "Clear conversation" button.

- **21b8188 — Scanner v2**: New plate-scan mode (default) at `/dashboard/scanner` alongside preserved paste-listings mode. Three-screen flow: ScanScreen (camera via `getUserMedia({facingMode:'environment'})`, gold corner brackets, sweep line, "AUTOGRAB DEMO" badge, manual entry input below) → LookupScreen (plate big in Fraunces, 3-dot bounce, "FETCHING VEHICLE DATA…") → ResultScreen (info grid, Buy/Sell price boxes, big green "+$3,561 profit", MAX one-liner, Add to Stock + Scan Another). `lib/vehicle-lookup.ts` stub extended with `suggestedBuy / suggestedSell / estimatedProfit / regoExpiry / aiNote` fields. Deterministic by rego.

- **a8791cd — Network**: `app/dashboard/network/page.tsx` placeholder. Server-renders profile count, shows X/20 gauge with gold→emerald gradient, three preview cards (Public directory / 1:1 messaging / Stock enquiries). Sidebar nav entry added.

- **e0b720d — Landing v3**: Emil Kowalski's design-engineering principles applied — `scale(0.97)` on `:active` for every CTA (Link rendered as `<a>`), `@media (hover: none)` kills hover-lift on touch, `prefers-reduced-motion` globally scoped (not just `.lp-reveal`). Copy sharpened: hero sub, bento headline, MAX body, final CTA. Nav "Why dealers switch" → "Q&A". New FAQ section (`#faq`, native `<details>`/`<summary>`, chevron rotation, six dealer objections with bolded punchlines).

- **f07b40f — Pricing**: Dollar amounts stripped. Three plans now show "By demo" in italic Fraunces. Added a rationale note ("Quoted on the demo — sized to your yard…"). Standard enterprise positioning — see §2.

- **0f2c2b3 — Settings AI tab**: 4th tab on `/dashboard/settings`. Name input (default MAX) + Personality Select (direct/friendly/formal) + Briefing Textarea (4000 chars, mono font with multi-line example). Live preview card shows MAX's actual greeting in the chosen tone.

- **f76432b — Dashboard empty state**: `app/dashboard/page.tsx` now detects zero vehicles and renders a welcome hero with first-move CTAs (scan a plate, add manually, book onboarding call) before the regular KPI strip.

- **6235625 — 009 SQL**: `scripts/009_profile_geo.sql` adds `profiles.suburb / state / dealership_size` columns with check constraints. Backfills from existing free-form `address`. Enables real cross-dealer regional aggregation in Market Intelligence.

- **eb36ea0 — Emil polish**: Scanner cornerPulse + sweep line now `animation-play-state: paused` outside the scan screen (was animating on every render). Admin Live Feed pulse tightened to 2.8× expansion (was 3.2×) for a snappier feel. Tab nav + AI Engine button get the `:active` scale.

- **db4e769 — Demo dealer**: `scripts/create-demo-dealer.mjs` provisions `dealer.demo@lmctpro.com.au` and seeds 25 vehicles + 12 sales for a realistic working yard. Idempotent (wipes only this user's data before re-seeding). See §1 for the credentials.

---

## 4. The exact next moves

These are blocking the demo. **In this order:**

### Track A — Apply 5 SQL files in Supabase SQL Editor
Open https://supabase.com/dashboard/project/ipmrufgdykvjvejvquin/sql/new. Paste each, hit **Run**. All idempotent.

```
scripts/005_launch_features.sql       (still pending from before this session)
scripts/006_market_intelligence.sql   (NEW — market intel cache + founder-RLS)
scripts/007_dealer_network.sql        (NEW — D2D foundation tables)
scripts/008_founder_read_all.sql      (NEW — CRITICAL: founder-bypass SELECT + Realtime pub)
scripts/009_profile_geo.sql           (NEW — suburb/state/dealership_size columns)
```

**008 is the most critical.** Without it, founder logs in to `/admin` and sees only their own (empty) yard — not the demo dealer. This is dealer-RLS doing its job; 008 adds founder-bypass policies + adds vehicles/sales to the `supabase_realtime` publication so the Live Feed actually receives events.

### Track B — Vercel env vars (5 min, unblocks Stripe + Resend + Anthropic + manual aggregator trigger)
Vercel → `v0-lmct-pro-website` → Settings → Environment Variables (tick Production / Preview / Development for each):

```
SUPABASE_SERVICE_ROLE_KEY        (from .env.local — service-role key)
NEXT_PUBLIC_SITE_URL             https://lmctpro.com.au
ANTHROPIC_API_KEY                sk-ant-…
RESEND_API_KEY                   re_…
RESEND_FROM_EMAIL                sales@lmctpro.com.au
STRIPE_SECRET_KEY                sk_live_…
STRIPE_WEBHOOK_SECRET            whsec_…
NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY pk_live_…
STRIPE_PRICE_SOFTWARE_AI         price_…
STRIPE_PRICE_DONE_FOR_YOU        price_…
```

After paste → Deployments → ⋯ on latest → **Redeploy**.

### Track C — Deploy the market-intelligence Edge Function
```bash
cd "/Users/mrahman/Desktop/LMCT PRO UPDATE"
export SUPABASE_ACCESS_TOKEN="<your token>"
$SUPABASE_BIN functions deploy market-intelligence --project-ref ipmrufgdykvjvejvquin
```

Once deployed, `/admin → AI Engine → Run aggregator` will populate `market_intelligence_cache`, which then powers Market Intelligence tab + sharpens MAX's context for every dealer.

---

## 5. Roadmap still on the board

### Now-ish (next session)
1. Sam tries the demo dealer login end-to-end and gives notes
2. Real Stripe products + webhook (user does in Stripe dashboard)
3. Resend domain verification for `lmctpro.com.au` (user does)
4. Add suburb selector to settings → Dealership Profile (009 SQL enables this; UI not yet built)
5. Sign-up flow polish — currently a new dealer hits `/dashboard` immediately; nothing surfaces the "Your AI" tab

### Soon
6. **T14** — Replace AutoGrab stub in `lib/vehicle-lookup.ts` with real API (10-line vendor swap; the stub returns deterministic-by-rego mock data)
7. Supabase Pro upgrade ($25/mo) before any paying dealer signs up (free tier auto-pauses after ~7 idle days)
8. Schedule the market-intelligence Edge Function via Supabase Scheduled Triggers (cron-style, nightly)
9. Real plate OCR (camera currently shows live video but doesn't read — manual type fallback is the demo flow)
10. KILL: `components/settings/data-migration.tsx` (legacy HTML localStorage backward-compat — delete 6 months post-launch)

### Phase 2 (10+ dealers)
11. Admin v2 — materialized views, nightly refresh
12. Cross-dealer benchmarking surfaced into dealer UI

### Phase 3 (50+ dealers)
13. Real-time activity feed via Supabase Realtime — already plumbed in `/admin → Live Feed`. The "movie-style" public-facing view is the v3 goal.

### Phase 4 (Network unlocks at 20 dealers)
14. Build the actual UI on top of the 007 SQL foundation: public dealer directory, D2D messaging, stock enquiries broadcast.

---

## 6. Architectural decisions baked in — don't undo

1. **SQL is source of truth.** When SQL ≠ `lib/types.ts` ≠ UI, SQL wins. The 8 weeks of drift before `7670d7a` is the cost of forgetting this.
2. **ONE Anthropic key for the platform, NOT per-dealer.** Dealers never sign up for Anthropic. Per-dealer personalisation = `profiles.ai_name + ai_personality + ai_training` (exposed in Settings → Your AI as of `0f2c2b3`) + `chat_history` (RLS-isolated) + system-prompt injection at call time. Cost baked into subscription (~$3-8/dealer/month — comfortably absorbed by the lowest "Software + AI" plan).
3. **PWA over React Native for mobile v1.** One codebase, camera via `getUserMedia`, no app store review.
4. **AutoGrab as preferred plate API vendor.** `lib/vehicle-lookup.ts` abstraction = 10-line vendor swap when T14 unblocks.
5. **SHA-256 + per-user UUID salt for PIN, NOT bcrypt.** Edge runtime forbids Node `bcrypt`. UUID isn't secret (in JWT) — fine for an authenticated edit-gate.
6. **`sonner` for toasts.** ~2KB, dark-themed, mounted globally in `app/layout.tsx`. Don't write custom.
7. **`next.config.ts` strict mode locked.** `typescript.ignoreBuildErrors: false`, `eslint.ignoreDuringBuilds: false`. **NEVER REVERT** — this is the schema-drift detector.
8. **Dropped `customer.type` enum** — use `customer.hot` boolean for "interested buyer". Drops add complexity for tiny gain.
9. **Dropped `vehicle.engine` / `doors` / `seats` / `floor_price` from UI** — defer to Phase 2.
10. **Vehicle status is Pascal: `Available` / `Reserved` / `Sold` / `Pending`.** SQL DEFAULT `'Available'`. Lowercase comparisons silently fail.
11. **`recon_cost` + `other_cost` split, not single `expenses`.** Dealers distinguish refurb from transport/ads.
12. **`/admin` gated in `app/admin/layout.tsx`, not middleware.** Layout reads `profile.role` server-side and redirects. Middleware just handles `/dashboard` auth.
13. **Data engine anonymisation non-negotiable** — system prompt explicitly tells Claude to present cross-dealer intel as "the market" or "what's selling in VIC right now", never as "data from other dealers". Outward licensing never below city-state level. See `docs/STRATEGY.md`.
14. **Editorial typography is the brand.** Fraunces (headlines), Plus Jakarta Sans (body), DM Mono (kickers + numbers). Italic gold word per headline is the signature. Don't replace with generic sans without an explicit instruction.
15. **Logo is the sedan silhouette in `components/brand/logo.tsx`.** Don't change it unless the user asks.
16. **Public Supabase URL + anon key in `lib/supabase/config.ts`.** They're public by design. Don't move them back into env-only.
17. **Marketing `app/page.tsx` is a `"use client"` page with a single inline `<style>` block.** Single self-contained file by design. Don't split it into per-section component files without an explicit instruction. ~2350 lines as of this session — fine.
18. **No public prices on the landing.** "By demo" treatment is intentional (see §2).
19. **Emil Kowalski's design-engineering skill is installed** at `.agents/skills/emil-design-eng/`. Animations follow his rules: custom strong easing curves (`cubic-bezier(0.23, 1, 0.32, 1)`), `scale(0.97)` `:active` on every CTA, `prefers-reduced-motion` honored globally, never `scale(0)` (use `scale(0.95)` + opacity).

---

## 7. Gotchas — read these or you'll lose 30 minutes

1. **Supabase free tier auto-pauses after ~7 idle days.** Bit us mid-session in the previous handoff. Upgrade to Pro ($25/mo) before any paying dealer signs up.
2. **Repo URL is `lmctpro2026/lmctprodemo`, NOT `edgematrx/lmctprodemo`.** GitHub kept the redirect for pulls but eventually rejected pushes through it. The remote is now updated.
3. **`next dev` and `next build` share `.next/`.** Running `npm run build` while the dev server is up wipes the dev's `.next` directory and the dev server starts throwing ENOENT errors on every request. Always:
   ```bash
   rm -rf .next && pkill -f "next dev" 2>/dev/null
   # then start dev again
   ```
4. **Vercel deploys: GitHub repo move broke webhook silently once.** If a push goes through but Vercel doesn't redeploy in 2 minutes, the user may need to disconnect + reconnect Vercel to `lmctpro2026/lmctprodemo` (Vercel → Project → Settings → Git → reconnect).
5. **`.env.local.save`** at repo root is a user-managed backup of secrets. Don't read it, don't touch it, don't commit it. As of `8ce4420` it's properly gitignored via `.env*.save` (was a bug in the prior gitignore).
6. **`shell-init: error retrieving current directory`** in `npm run dev` logs = harmless. Bash subshell quirk; Next.js still starts.
7. **Dashboard pages have `(v: any)` casts** (e.g. `app/dashboard/page.tsx`). They hide schema drift from `tsc`. Don't add new ones; remove existing when convenient. Don't try to fix them all at once.
8. **`<img>` instead of `<Image>` everywhere.** Generates the "1 Issue" dev-mode badge. Cosmetic. Vehicle image URLs are Supabase Storage, which isn't in `next.config.ts`'s `images.remotePatterns`, so plain `<img>` is correct here.
9. **`lib/supabase/{server,middleware}.ts`** cookie handlers use `options?: Record<string, unknown>` + `as any` — minimal hack against `@supabase/ssr` cookie signature.
10. **Migration order on a fresh Supabase project:** paste `000_reset_and_setup.sql`, then `004_add_admin_roles.sql`, then `005_launch_features.sql`, then `006_market_intelligence.sql`, then `007_dealer_network.sql`, then `008_founder_read_all.sql`, then `009_profile_geo.sql`. The first bundles `001+002+003` inline.
11. **Anonymous Supabase fetch returns untyped `any[]`** — no typed DB client generated. `.select("*")` data needs manual typing or runtime guards.
12. **Vercel auto-deploys on push to `main`.** Be deliberate.
13. **`components/dashboard/mobile-bottom-nav.tsx` + `components/dashboard/sidebar.tsx`** have user edits + the new "Network" entry. Don't revert their changes.
14. **The repo uses pnpm.** `package-lock.json` is gone; `pnpm-lock.yaml` is canonical. If pnpm isn't installed locally: `npx pnpm@latest install --lockfile-only` regenerates the lockfile, `npx pnpm@latest install` does a full install. (The `npm run` scripts still work via npm's compat layer for dev/build.)
15. **GitHub Actions / CI:** none. CI is "Vercel built it successfully or it didn't."
16. **Legacy `lmctprodemo` Vercel project** still exists. Ignore it. Canonical project is `v0-lmct-pro-website`.
17. **The `admin-tabs.tsx` file may have been manually edited** between sessions — the user occasionally tweaks animation timings + tokens. Always re-read before editing.
18. **Radix UI `<Tabs>` triggers** don't expose `value` attributes in the DOM — they use auto-generated `id="radix-_R_..._-trigger-<key>"`. If you need to click one programmatically (e.g. in preview tools), select by `id$="-trigger-<key>"` rather than `[value=...]`.
19. **Realtime delivers only what RLS allows.** The founder's Live Feed will be empty until 008 SQL adds the founder-read-all SELECT policy. Dealers still only see their own inserts via existing `user_id = auth.uid()` policies.

---

## 8. File map (what matters)

### Source of truth
- `lib/types.ts` — every DB row type, mirrors SQL exactly
- `scripts/000_reset_and_setup.sql` — canonical schema (APPLIED)
- `scripts/004_add_admin_roles.sql` — role column (APPLIED)
- `scripts/005_launch_features.sql` — billing + storage (**NOT YET APPLIED**)
- `scripts/006_market_intelligence.sql` — cache table (**NOT YET APPLIED**)
- `scripts/007_dealer_network.sql` — D2D tables (**NOT YET APPLIED**)
- `scripts/008_founder_read_all.sql` — founder RLS + Realtime pub (**NOT YET APPLIED, CRITICAL**)
- `scripts/009_profile_geo.sql` — suburb/state/size (**NOT YET APPLIED**)
- `scripts/create-founder.mjs` — idempotent founder provisioning
- `scripts/create-demo-dealer.mjs` — idempotent demo dealer + 25 vehicles + 12 sales
- `scripts/probe-schema.mjs` — `node --env-file=.env.local scripts/probe-schema.mjs` → 7× ✓ expected
- `scripts/probe-columns.mjs` — deeper schema diff if drift suspected
- `docs/STRATEGY.md` — architectural roadmap (mobile/PWA, plate API, data engine, AI sequencing, EasyCars analysis)
- `CLAUDE.md` — legacy notes from earlier sessions; mostly superseded by this file

### App shell
- `app/layout.tsx` — fonts loaded globally (Fraunces + Plus Jakarta + DM Mono), Toaster, ServiceWorkerRegister, PWA meta, `metadata.icons.apple` pointing at `/apple-icon`
- `app/page.tsx` — `/` editorial cream landing (~2350 lines, `use client`, single `<style>` block, 6 full sections incl. FAQ)
- `app/apple-icon.tsx` — 180×180 PNG generated via `next/og` ImageResponse (sedan silhouette in gold ring on ink)
- `app/demo/page.tsx` + `components/marketing/demo-form.tsx` + `app/api/demo/route.ts` — demo booking flow
- `middleware.ts` + `lib/supabase/middleware.ts` — auth gate for `/dashboard/*`

### Auth
- `app/auth/{login,sign-up,error,sign-up-success}/page.tsx` — uses Supabase auth via `lib/supabase/client.ts`
- `lib/supabase/{client,server,middleware,config}.ts` — `config.ts` has hardcoded public fallbacks

### Dealer dashboard
- `app/dashboard/layout.tsx` — sidebar + mobile bottom-nav + trial banner
- `app/dashboard/page.tsx` — KPI strip + welcome hero for empty state + age bars + sales trend + aged stock detail + recent stock/sales
- `app/dashboard/{stock,sales,customers,listing,scanner,intel,tasks,forms,reports,assistant,network,settings}/page.tsx`
- `app/dashboard/scanner/page.tsx` — plate-scan mode (default, camera + 3-screen flow) + paste-listings mode (preserved). ~600 lines.
- `app/dashboard/assistant/page.tsx` — MAX chat with persona greeting + suggested chips + 20-message localStorage memory
- `app/dashboard/network/page.tsx` — Phase 5 placeholder with X/20 dealer counter
- `components/{dashboard,stock,sales,customers,listing,intel,tasks,forms,reports,settings}/*`
- `components/settings/settings-form.tsx` — 4 tabs incl. "Your AI" (Name + Personality + Briefing + live preview)
- `components/stock/stock-table.tsx` — dense sortable data table (default view)
- `components/stock/vehicle-image-uploader.tsx` — Supabase Storage upload UI
- `components/billing/trial-banner.tsx` — trial countdown / past_due / expired states

### Founder admin
- `app/admin/layout.tsx` — `profile.role === 'founder'` gate
- `app/admin/page.tsx` — server data fetcher (defensive `maybeSingle()` for cache)
- `app/admin/admin-tabs.tsx` — 6-tab client UI with Supabase Realtime subscription
- `app/api/admin/run-market-intel/route.ts` — server-side proxy that calls the Edge Function with service role

### Brand + marketing
- `components/brand/logo.tsx` — `<LogoMark>`, `<Wordmark>`, `<Logo>`
- `components/marketing/hero-showcase.tsx` — client component with 4 cycling tabs (legacy from `b9cfc73`; the editorial `/` rebuild inlines the same logic)
- `components/marketing/demo-form.tsx` — demo form, client component

### APIs
- `app/api/chat/route.ts` — Anthropic Claude tool-use (`claude-haiku-4-5`, 5 tools, prompt-cached system, now pulls market_intelligence_cache as 4th parallel fetch)
- `app/api/pin/route.ts` — SHA-256 + UUID salt for `profiles.manager_pin` (edge runtime)
- `app/api/sales/send-receipt/route.ts` — Resend transactional email
- `app/api/stripe/{checkout,portal,webhook}/route.ts` — billing
- `app/api/demo/route.ts` — demo lead → Resend (queues to console if not configured)
- `app/api/admin/run-market-intel/route.ts` — founder-only proxy to the EF

### Libraries
- `lib/utils.ts` — `formatCurrency`, `generateVehicleTitle`, `cn`
- `lib/vehicle-lookup.ts` — **STUB.** Returns deterministic-by-rego mock incl. `suggestedBuy / suggestedSell / estimatedProfit / regoExpiry / aiNote`. Replace stub body with AutoGrab fetch (T14, ~10 lines)
- `lib/ai/{tools.ts, system-prompt.ts}` — Claude tools + cached system block. system-prompt accepts optional `marketIntel` parameter.
- `lib/stripe.ts` — Stripe client factory + plan→price_id resolver

### Supabase Edge Functions
- `supabase/functions/market-intelligence/index.ts` — Deno function. Pulls 90d Completed sales joined to vehicles (body/source/acquisition_date), computes aggregates, writes one row to `market_intelligence_cache` via service role. Not yet deployed.

### Skills
- `.agents/skills/emil-design-eng/SKILL.md` — Emil Kowalski's design-engineering playbook (sonner/vaul author). Read this before doing any animation work. Symlinked into Claude Code's skills dir.
- `skills-lock.json` — installation manifest

### Config
- `next.config.ts` — strict (**NEVER REVERT**)
- `tsconfig.json` — strict
- `pnpm-lock.yaml` — canonical lockfile
- `.env.local` — secrets (DO NOT READ unless needed; user manages)
- `.env.local.save` — user backup (DO NOT TOUCH; gitignored via `.env*.save`)
- `.gitignore` — includes `.env*.save` and `.env*.bak` patterns as of `8ce4420`
- `public/{icon.svg, icon-maskable.svg, manifest.json, sw.js}` — PWA assets
- `public/icon.svg` is the sedan silhouette in gold on ink with thin gold ring

---

## 9. Commands (paste-ready)

```bash
# Project root
cd "/Users/mrahman/Desktop/LMCT PRO UPDATE"

# Dev (Turbopack)
npm run dev                                          # http://localhost:3000

# Type check (must exit 0)
npx tsc --noEmit

# Production build (~25s, exits 0 if clean)
npm run build

# Schema health
node --env-file=.env.local scripts/probe-schema.mjs  # 7× ✓ expected

# Re-provision founder (idempotent)
node --env-file=.env.local scripts/create-founder.mjs

# Re-provision demo dealer + reseed (idempotent, wipes only that user's data)
node --env-file=.env.local scripts/create-demo-dealer.mjs

# Git
git status
git log --oneline -10
git remote -v                                        # should show lmctpro2026/lmctprodemo

# Clean dev cache (when build wiped .next mid-dev)
rm -rf .next && pkill -f "next dev"

# Push (remote already updated)
git push origin main

# Edge function deploy (requires Supabase CLI + access token)
export SUPABASE_ACCESS_TOKEN="<token from .env.local>"
$SUPABASE_BIN functions deploy market-intelligence --project-ref ipmrufgdykvjvejvquin
```

---

## 10. Smoke test path (for the user)

After applying §4 Track A (the SQL) + Track B (env vars) + Track C (deploy EF):

### As the demo dealer
1. https://lmctpro.com.au/auth/login → `dealer.demo@lmctpro.com.au` / `DemoDealer@2026`
2. `/dashboard` — aged-stock red alert visible (5 cars 60+ days). KPI strip shows non-zero. Top makes bar shows Toyota leading.
3. `/dashboard/stock` — 25-row sortable table. Click a row → vehicle detail.
4. `/dashboard/sales` — 12 sales with profit/margin computed.
5. `/dashboard/scanner` — Plate scan mode: type `1AB2CD` → Capture & lookup → returns mock 2019 Holden Colorado with Buy/Sell prices + +$3,561 profit + MAX one-liner.
6. `/dashboard/assistant` — Greeting "Hey, I'm MAX." with 5 chips. Click "Which cars should I reprice?" → real answer citing aged stock by rego.
7. `/dashboard/settings → Your AI` — change MAX's name to "Coach", save, return to `/dashboard/assistant` → greeting updates.
8. `/dashboard/reports` — 8 reports each with PDF + CSV export.
9. `/dashboard/network` — counter shows 2/20 dealers (founder + demo).

### As founder
1. https://lmctpro.com.au/auth/login → `m.rahman746301@gmail.com` / `Admin@LMCTpro2026`
2. `/admin` → Overview: 2 Active Dealers, $0-$249 MRR (depending on plan field state), 18 Available, 5 Sold All-Time, $284K-ish revenue, $48K-ish profit. Top makes bar populated.
3. `/admin → Dealers` — Westside Motors row clickable, expands to show phone/address/joined/last-active/subscription.
4. `/admin → Live Feed` — empty initially. In another tab, demo dealer adds a vehicle from `/dashboard/scanner` → row slides in real-time on the founder's Live Feed.
5. `/admin → Market Intelligence` — empty until aggregator runs. Hit `/admin → AI Engine → Run aggregator` → cache populates → tab fills with top makes / avg days by body / source ROI / fastest sellers.
6. `/admin → Revenue` — MRR card + 12-month projection bars (mock until Stripe webhooks fire) + churn risk table.

---

## 11. Project rules (must enforce)

- Canonical Vercel project: **`v0-lmct-pro-website`**.
- Canonical GitHub repo: **`lmctpro2026/lmctprodemo`**.
- Legacy HTML files (`app.html`, `forms.html`, `index.html`) are DELETED as of the April migration. The master prompt's Babel multiline-string rule is OBSOLETE.
- **No emojis** in marketing site or anywhere user-facing — SVG icons or Lucide only.
- No `console.log` in production code.
- Vehicle status capitalisation is Pascal.
- Every Supabase mutation wrapped in try/catch + `toast.error`.
- `.env.local` is never committed (gitignored via `.env.local` exact match + `.env*.save` + `.env*.bak`).
- `next.config.ts` strict mode never reverted.
- New `*.md` files only when the user asks. This file replaces previous handoffs.
- **No public prices on the landing.** "By demo" treatment is intentional (§2).
- When the user types "ultrathink", they want depth. Don't skim.
- When the user types "fire" they mean "great" (Australian slang) — not literal fire.
- When the user pastes a "godmode build prompt" from a previous session, **check it against the current codebase before executing.** Many such prompts assume the legacy HTML stack; translate to Next.js + Anthropic + the real `profiles`/`vehicles`/`sales` schema before touching anything.

---

## 12. If you get stuck

The most common causes of weirdness:

| Symptom | Likely cause | Fix |
|---|---|---|
| `/admin` shows 1 dealer, 0 vehicles | 008 SQL not applied | Paste `scripts/008_founder_read_all.sql` |
| Live Feed never receives events | 008 SQL not applied (publication) OR Realtime disabled in project | 008 + Project → Database → Replication |
| "Failed to fetch" on login | `lib/supabase/config.ts` got reverted | Restore hardcoded URL + anon key fallbacks |
| API 503 "AI/billing/email not configured" | Expected — env vars not in Vercel | Have user paste keys in Vercel |
| "column 'role' does not exist" | 004 SQL not applied | Paste `scripts/004_add_admin_roles.sql` |
| "column 'ppsr_checked' / 'lead_source' / 'subscription_status' does not exist" | 005 SQL not applied | Paste `scripts/005_launch_features.sql` |
| "relation 'market_intelligence_cache' does not exist" | 006 SQL not applied | Paste `scripts/006_market_intelligence.sql` |
| Market Intelligence tab empty even with cache table | EF not deployed OR aggregator not run | Track C above |
| "column 'suburb' does not exist" on profile save | 009 SQL not applied (the suburb UI hasn't shipped yet, so currently irrelevant) | Paste `scripts/009_profile_geo.sql` |
| Vercel not deploying after push | Webhook broken by repo move | User reconnects Vercel → Settings → Git |
| `npm run dev` 500s on every page after `npm run build` | `.next/` got wiped | `rm -rf .next && pkill -f "next dev"`, restart |
| Push rejected by origin | Old `edgematrx` URL still in remote | `git remote set-url origin https://github.com/lmctpro2026/lmctprodemo.git` |
| Build fails on Vercel only | pnpm vs npm mismatch | Confirm `pnpm-lock.yaml` is committed and matches `package.json` |
| Anthropic 401 | `ANTHROPIC_API_KEY` wrong or scope | Verify in Anthropic console |
| Camera blank on scanner | Headless browser permission denied (expected in preview) | Use manual entry below the viewport |

If something else is wrong, run `node --env-file=.env.local scripts/probe-schema.mjs` to confirm the DB is alive and the schema matches, then `npx tsc --noEmit && npm run build` to confirm the code is clean.

---

## 13. Ready signal

When the user lands in the next session, your first response should be terse:

> Read HANDOFF.md from `/Users/mrahman/Desktop/LMCT PRO UPDATE/`. Last commit `db4e769` (demo dealer script). State: 13 commits shipped this session — landing v3 with FAQ + price-hiding, admin v2 with 6 tabs + Realtime, MAX v2 with cache injection + chips + memory, scanner v2 with plate flow, settings → Your AI tab, dashboard empty state, network placeholder, 009 SQL. Two accounts provisioned: founder (m.rahman746301@gmail.com / Admin@LMCTpro2026) + demo dealer with 25 vehicles + 12 sales (dealer.demo@lmctpro.com.au / DemoDealer@2026). Blocker: 5 SQL files pending in Supabase Editor (005-009), Vercel env vars pending, market-intelligence Edge Function not yet deployed. What's the priority?

Don't re-read everything. Don't re-survey. Don't restart. Pick up from `db4e769`.

### The user's prompt to spawn a fresh you

For copy-paste convenience, the prompt the user should give a fresh Claude is:

```
Read /Users/mrahman/Desktop/LMCT PRO UPDATE/HANDOFF.md before doing anything. Don't survey the codebase.
```

Absolute path. No ambiguity about which project.

---

*Handoff written at the end of a session that took LMCT PRO from "editorial landing + basic admin + stub scanner" to a working two-account demo with seeded data, a 6-tab founder console with Realtime, MAX with persona controls + cross-dealer intel, a plate scanner with the full Buy/Sell/Profit/MAX-says flow, a dealer network foundation, and the editorial landing tightened with Emil Kowalski's design-engineering principles. The next session continues from commit `db4e769`.*
