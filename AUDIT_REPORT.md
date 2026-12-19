# AVAL Store — Pre-Production Audit Report

**Audit date:** 2026-12-19 · **Commit audited:** `7837afb` (branch `main`, clean tree)
**Mode:** read-only. No source file was changed. The only side effects are listed in §0.3.

Legend used for evidence: **[V]** verified by running the app or a tool · **[C]** established by reading the code, not exercised at runtime · **[N]** not tested (see §0.2).

---

## 0. Scope, method and limits

### 0.1 What was actually done
| Activity | Result |
|---|---|
| Full read of backend (`src/server/**`, 47 API route files: 28 public/auth/webhook + 19 admin — most read line-by-line, the rest grepped), Prisma schema, auth, pricing/enquiry services, cart context, checkout, product page, private order page (parts), seeds/scripts | done |
| `tsc --noEmit` | **0 errors** [V] |
| `eslint .` | **0 errors, 19 warnings** (18× `<img>` instead of `next/image`, 1× `useEffect` deps in `app/o/[token]/page.tsx:627`) [V] |
| `npm audit --omit=dev` | 5 findings (4 high, 1 moderate), **all in the Prisma CLI / `sharp` build chain** (`deepmerge-ts`, `effect`, `semver`); fix = Prisma 7 major upgrade [V] |
| `next build` (production) | **succeeds**; 81 routes; 67 are dynamic (ƒ) including static copy pages like `/about` and `/faq` [V] |
| Live testing against `next start` on :3001 | HTTP probes, negative API tests, viewport sweep (22 pages × 9 widths = 198 loads), admin sweep (12 pages × 3 widths), accessibility DOM scan, TTFB, bundle sizes [V] |

### 0.2 Not tested — be aware before trusting any "pass"
* **Cross-browser:** only the Chromium-based built-in browser. Firefox, Safari, iOS, Android: **[N]**.
* **Lighthouse / LCP / INP / CLS:** no Lighthouse available here. I measured TTFB, transfer size and bundle size instead. Core Web Vitals are **[N]**.
* **Place-an-order end-to-end, payment, chat, rating, admin writes (create/edit/delete product, coupon, status changes), image upload (UI path):** **[N]**. The app is wired to a **remote Supabase database**; I would not write test orders into it. These flows were reviewed in code only.
* **Razorpay live/test payment, webhook delivery, SMTP, cron:** **[N]** (no test keys exercised).
* **Concurrency races** (double-submit, parallel stock reservation): code-reviewed, not load-tested.
* **Supabase Row-Level Security / DB permissions / actual indexes and constraints in the live DB:** **[N]**; I only read `schema.prisma` and the migration SQL. The app uses Prisma with a privileged connection, so RLS is only relevant if the anon key is ever exposed (it is not used in this repo).
* **Screen-reader and real keyboard walk-through:** **[N]**; accessibility findings are DOM/code based.
* **Multi-language:** the app has **no language feature** (see AUD-013); Phase 10 could not be executed.
* **Phase 12 (writing automated tests):** not done, because rule 13 forbids modifying files before approval. A proposed suite is in §J.

### 0.3 Side effects of the audit (full disclosure)
1. `next build` regenerated the git-ignored `.next/` folder (the previous build was stale: dated before the latest source edits).
2. I logged in with the **seed-file credentials** four times (2× curl without cookie jar, 1× curl with jar, 1× in the browser) to prove AUD-001 and to run read-only admin checks. Those 4 sessions were created in the connected database; I logged out the last two. **Two curl sessions (7-day expiry) remain** — see AUD-001 remediation (delete all sessions anyway).
3. A temporary probe file in `public/uploads/` was created and **deleted** (AUD-010). `git status` is clean.
4. Wrote this file and `AUDIT_MANUAL_TEST_PLAN.md` (untracked, safe to delete).

---

> **Update (follow-up run, same day):** the database was confirmed to be **production**. A second pass tried to run the order/payment/chat/admin lifecycle with `AUDIT TEST` records, but by then the live catalogue had changed (see end of this file), so **no write test was executed and nothing was written**. Only the webhook bad-signature test (ORD-09, pass) was added.

---

## A. Executive summary

**Overall condition:** a well-structured, type-clean Next.js 16 + Prisma/PostgreSQL storefront with unusually good *server-side* discipline for its size (server-authoritative pricing, atomic stock decrements, idempotent payment confirmation, signature-verified webhooks, permission checks on every admin route). The visual design is cohesive and professional. It is **not ready for production today**, mainly because of operational and configuration gaps rather than code quality.

**Production readiness: NO-GO until the P0/P1 items below are closed.**

### Top 9 things that block launch
1. **AUD-001 (P0)** — Two OWNER accounts with one shared, git-committed password exist in the connected database and **log in successfully** [V].
2. **AUD-010 (P1)** — Admin photo upload is broken in production mode: files added after build return **404** [V].
3. **AUD-003 (P1)** — Unpaid orders reserve stock forever; one anonymous request can sell out a product [C + rate-limit bypass V].
4. **AUD-005 (P1)** — Clicking "Pay" twice can orphan a real Razorpay payment (order id overwritten) [C].
5. **AUD-006 (P1)** — The seller is never notified of a new order; the customer is never auto-messaged [C]. Email outbox is never drained (no scheduler, AUD-007).
6. **AUD-019 (P2→launch)** — No `robots.txt`, no `sitemap.xml`, no canonical/JSON-LD; 9 pages share the same duplicated title [V].
7. **AUD-008 (P2)** — Cart overflows horizontally on ≤375 px phones; checkout on 320 px; home 320–390 px [V].
8. **AUD-009 (P2)** — Every checkout field lacks a programmatic label and `autocomplete` [V].
9. **AUD-040 (P1)** — The Contact form shows "Message Sent!" but never sends or stores anything (`app/(storefront)/contact/page.tsx:12-15`) [C].

### Strengths (verified, not flattery)
* Prices are computed **only on the server** (`src/server/enquiry/service.ts`); browser sends ids/qty only. Cart is re-priced every change.
* Stock reservation is atomic (`updateMany … stock ≥ qty`) with stable lock ordering, and cancellation returns stock exactly once (`stockReleased` flag).
* Razorpay: HMAC verified with `timingSafeEqual`; webhook fails closed without secret; amount mismatch and paid-after-cancel are detected; confirmation uses conditional `updateMany` (idempotent).
* Private order links: 12-char token (~69 bits) + last-4-digits challenge + HMAC cookie + per-token rate limit.
* Six admin endpoints probed without a cookie (products, enquiries, settings, customers, reports, upload) returned **401** [V]; all 19 admin route files call `getSession` **and** a permission check (grep-verified) [C]; role is read from the DB each request, so demotion is immediate.
* Upload validates magic bytes, not file name; no `dangerouslySetInnerHTML`/`eval`/`innerHTML` anywhere [V grep]; emails escape HTML.
* Audit log on product, settings, stock and order status changes; optimistic concurrency on status moves.

---

## B. Architecture report

### B.1 Stack (from `package.json`, schema, build output)
| Layer | Technology |
|---|---|
| Framework | Next.js **16.4.6** App Router, React **19.3**, TypeScript 5.9 `strict` |
| Rendering | server components + client components; **67 of 81 routes dynamic** |
| DB / ORM | PostgreSQL on **Supabase** (pooler :6543 runtime, direct for migrations) · Prisma **6.19.3** |
| Auth | custom: JWT (jose, HS256) in httpOnly cookie + DB `Session` row; bcryptjs cost 12; RBAC OWNER/STAFF/CUSTOMER |
| Validation | zod 4 |
| Payments | Razorpay (hand-rolled `fetch`, no SDK) |
| Email | nodemailer + `EmailOutbox` table + cron route |
| Styling | one 1,061-line `globals.css` + heavy inline `style={{}}`; Google Fonts via CSS `@import` |
| State | `useSyncExternalStore` over `localStorage` (cart, wishlist) |
| Tests / CI / deploy config | **none** (no tests, no `.github`, no `vercel.json`, no Dockerfile) |

### B.2 Inventory (complete)
**Storefront pages (20):** `/`, `/shop`, `/category/[slug]`, `/product/[slug]`, `/search`, `/offers`, `/cart`, `/checkout`, `/order-placed`, `/order-confirmation`, `/o/[token]` (private order page: verify → pay → chat → track → rate), `/track-order`, `/quote/[token]`, `/custom-order`, `/wishlist`, `/contact`, `/about`, `/faq`, `/shipping`, and `/account` (just redirects to track-order).
**Admin pages (13):** login, dashboard, enquiries (orders), orders (redirect), products, categories, inventory, promotions (coupons only), custom-orders, customers, reviews, reports, settings.
**API (63 handlers across 47 route files):** public — products, categories, reviews, custom-orders, track-order, coupons/check, pricing/quote, enquiries (+quote, +[token] verify/pay/pay-verify/messages/stream/rating), quotes/[token], auth (register/login/logout/me), account (addresses/orders/wishlist), webhooks (razorpay, razorpay-enquiry alias), cron/send-emails. Admin — categories, custom-orders(+quote), customers, enquiries (+status/payment/tracking/messages), inventory/adjust, products, promotions, reports, reviews, settings, upload.
**Reusable UI:** Header, Footer, AnnouncementBar, MobileBottomNav, admin `_components/ui.tsx`.
**Forms:** checkout, custom order, contact (UI only, see below), track order, quote accept/decline, product personalisation, order chat, rating, coupon apply, admin login, product, category, coupon, settings, stock adjust, tracking, payment record, review reply.
**External integrations:** Razorpay (checkout.js + REST), SMTP, WhatsApp `wa.me` deep links, Google Fonts.

### B.3 Strengths / weaknesses
**Strengths:** thin route handlers over service modules; consistent zod validation; money in integer paise; good use of DB transactions; meaningful comments.
**Weaknesses**
1. **Two architectures coexist.** The old "cart → Order → Payment → Refund / Promotion engine" (models `Order`, `Payment`, `Refund`, `Promotion`, `CouponRedemption`, `PasswordResetToken`; `priceCart` engine; `/api/pricing/quote`, `/api/coupons/check`, `/api/account/*`, `/api/auth/register`) is still shipped, publicly reachable, but has **no storefront UI**. The live flow is the `Enquiry` model. This doubles the attack surface and confuses maintainers (AUD-024).
2. **Business-critical behaviour keyed on free text:** quote → order link uses `adminNotes contains "custom request <id>"` (`app/api/quotes/[token]/route.ts:42`) (AUD-036).
3. **In-memory rate limiter and SSE polling assume one long-lived Node process**, but nothing in the repo says where it will be deployed; on serverless both degrade (AUD-004, AUD-015).
4. **Everything dynamic:** the storefront layout does 4 DB queries on *every* request, which also forces static pages (`/about`, `/faq`, `/shipping`) to render per request (AUD-018).
5. **Config drift:** `.env.example` and README describe MySQL/`create-next-app`; `mysql2` is installed but unused; two sets of shipping setting keys with conflicting defaults (`types.ts` 50000/8000 vs `engine.ts` 150000/9900); legacy rows still in the `Setting` table [V].

### B.4 Recommended architecture changes (need your approval before I do any)
1. Delete the legacy order/promotion/account code paths (or hide them behind a build flag) after confirming nothing uses them. *Why:* removes ~6 public endpoints and 6 tables nobody can reach.
2. Cache the layout chrome (`unstable_cache`/`revalidate` + `revalidateTag` from admin Settings/Category writes) so static pages can be static.
3. Move rate limiting to Postgres or Upstash and read the client IP only from the platform header you trust.
4. Add an `EnquiryEvent`/notification step to order creation (see AUD-006) and a scheduler for the email outbox and for expiring unpaid holds.

---

## C. Page-by-page UI/UX report

Widths checked: 320, 375, 390, 430, 768, 1024, 1280, 1440, 1920 (storefront), 375/768/1280 (admin). "Overflow" = `scrollWidth > clientWidth` measured inside an iframe of that width [V].

| Page | Visual / UX | Responsive result | A11y result |
|---|---|---|---|
| `/` Home | Polished, clear hero, good hierarchy | **Overflow at 320 (+53px), 375 (+26), 390 (+19)** from `.hero-content` / `.hero-image` | 25 controls <44px |
| `/shop` | Good filter/sort; sort is client-side | OK all widths | radio filters labelled |
| `/category/[slug]` | OK | OK | — |
| `/product/[slug]` | Good gallery. **On 375px the title sits at y=982 and "Add to Bag" at y=1675 on an 812px screen** — the spec card pushes the CTA two screens down [V] | **Overflow at 320 (+31)** (`minmax(320px,1fr)` grid) | personalisation name/date inputs **unlabelled**; thumbnails `alt="Thumbnail"`, no `aria-label` |
| `/cart` (with items) | Clear summary, server-priced totals | **Overflow at 375 (+29) and 320 (+84)** [V] | — |
| `/checkout` | Good: no account needed, clear copy | **Overflow at 320 (+35)** | **all 7 inputs unlabelled programmatically; 6 lack `autocomplete`; errors not linked (`aria-describedby`/`aria-invalid` = 0)** [V] |
| `/order-placed` | Clear next steps, copy/WhatsApp link | **Overflow at 320 (+25)** (link input) | link input unlabelled |
| `/o/[token]` | Rich: verify, pay, chat (SSE), timeline, rating | not measurable without a real token **[N]** | uses `alert()` in simulated-payment path |
| `/track-order` | Simple, two fields | OK | labelled |
| `/custom-order` | Good | OK | labelled; `autocomplete` missing on 5 inputs |
| `/contact` | Looks fine, **but the form is a stub: submit only sets `sent=true`, so the visitor sees "Message Sent!" and the message is lost** [C] | OK | labelled; `autocomplete` missing on 3 inputs |
| `/offers` | Lists only coupons marked unlimited | OK | — |
| `/search` | OK | OK | search input unlabelled |
| `/about`,`/faq`,`/shipping`,`/wishlist` | OK | OK | — |
| `/admin/*` (12 pages) | Clean, consistent, good empty/flash states | **No overflow** at 375/768/1280; tables scroll horizontally on phones | dialogs have `role="dialog"` but no focus trap / Esc / focus return |
| 404 | custom not-found works (`h1=404`) | OK | — |

**Global:** no skip-to-content link; no `prefers-reduced-motion` handling; `:focus-visible` exists (good); contrast tokens measured: body 15.1:1, muted 6.6:1, white-on-primary 10.9:1, success 5.3:1, warning amber on tint **4.32:1 (just under 4.5 for small text)**, star `#D97706` 3.19:1 (graphical, passes 3:1). 19–48 interactive elements per page are smaller than 44×44 px (header icons, footer links, filters). WCAG 2.2 AA minimum is 24 px, which I did **not** measure separately.
**No `error.tsx`, `global-error.tsx`, `loading.tsx` anywhere** — a thrown server error shows the framework default and dynamic pages have no streaming skeleton.

---

## D. Functional testing report

See `AUDIT_MANUAL_TEST_PLAN.md` for the full executable script (**142 cases**, generated so these totals match the file).

| Outcome | Count |
|---|---|
| Executed by the audit — **Pass** | 44 |
| Executed by the audit — **Fail** | 26 |
| **Not run** (needs writes to the shared DB, payment keys, real devices) | 72 |
| Blocked | 0 |

Most "Pass" results are read-only checks (page loads, 401/404 behaviour, contrast, overflow). The purchase, payment, chat and admin-write journeys are **not run** (72 cases): they need a staging database and Razorpay test keys, and a human tester should execute them.

Critical functional failures: AUD-001 (SEC-01), AUD-010 (ADM-13), AUD-040 (CUS-06, contact form discards messages), AUD-008 (RSP-01/04/05/06/16), AUD-017 (SEC-06), AUD-019 (SEO-01..05).

---

## E. Backend & database report

### E.1 API findings
* **Good:** permission check on every admin route; consistent `{success,data}` envelope on newer routes; ZodError → 422 with first issue; Prisma P2002/P2003/P2025 mapped; 500s don't leak details outside development.
* **AUD-017:** `req.json()` before `try`-guarded parsing → **HTTP 500 on malformed JSON** for `/api/reviews`, `/api/custom-orders`, `/api/coupons/check`, `/api/auth/register`, `/api/pricing/quote` [V]. Should be 400.
* **Inconsistent contracts:** three error shapes (`{error}`, `{success:false,error}`, plain text SSE), `/api/products` returns `data.data[]` (double nesting) [V], admin custom-orders list lives in the **public** `app/api/custom-orders/route.ts` while `/api/admin/custom-orders` (list) is 404 [V].
* **Pagination:** `GET /api/admin/enquiries` embeds *all messages* of up to 100 enquiries per page (`include: { messages }`) — payload grows with chat length (AUD-030).
* `/api/enquiries/[token]/messages/stream`: 2 DB queries / 1.5 s / open tab, no connection cap, cursor starts at "now" on every (re)connect so **messages sent while the connection was down are never delivered** (AUD-015).
* `/api/cron/send-emails`: secret also accepted from the query string and compared with `!==` (logged URLs, non-constant-time) (AUD-038).
* `/api/admin/upload`: no rate limit; writes to local disk (AUD-010).

### E.2 Database / ORM
* **Good:** integer paise everywhere; sensible unique constraints (`orderNumber`, `slug`, `Enquiry.token`, `providerPaymentId`); FK cascades on child rows; indexes on all hot filters (`status`, `createdAt`, `couponCode`, `categoryId`…); snapshot of lines stored on the enquiry so later product edits can't rewrite history; `statusEvent`/`AuditLog` tables exist.
* **Gaps**
  1. `Enquiry.items`, `deliveryAddress` are JSON blobs — fine for snapshots, but there is **no `Enquiry` payment-attempt table** (root cause of AUD-005) and no `statusEvents` for enquiries (only `AuditLog` for admin actions; customer cancellations/payments leave no timeline row).
  2. Redundant indexes: `@@index([slug])`/`@@index([email])`/`@@index([token])`/`@@index([orderNumber])` duplicate the unique index Prisma already creates.
  3. `Enquiry.customerWhatsapp` has no index although it's queried for per-customer coupon limits and track-order.
  4. 6 legacy tables unused by the live UI (AUD-024).
  5. `Session.token` stores the **full JWT in plaintext** (store a hash).
  6. No DB-level `CHECK` constraints (`stock >= 0`, `salePrice <= regularPrice`, `qty > 0`); these are enforced only in app code.
  7. Connection pooling: `DATABASE_URL` points at the :6543 transaction pooler — correct. Make sure `?pgbouncer=true&connection_limit=1` is in the URL on serverless **[N: value not inspected to avoid printing credentials]**.
* **Seeds/scripts:** `prisma/seed.ts` hard-codes passwords and **re-sets role to OWNER and the password on every run** (`update: { passwordHash, role:'OWNER' }`) (AUD-001). `scripts/clean-db.ts` deletes every table with no environment guard.

---

## F. Security report

| ID | Sev | Finding | Evidence |
|---|---|---|---|
| AUD-001 | **P0** | Seeded OWNER accounts with a shared, committed password are valid in the connected DB. Full admin takeover: view customers' names/phones/addresses, change prices, record fake payments, read settings. | [V] two `POST /api/auth/login` → 200 `role: OWNER` |
| AUD-002 | P2 | Hard-coded fallback JWT secret `dev_jwt_secret…` in `session.ts:10` and `proxy.ts:19` (`access.ts` correctly throws in production — inconsistent). If `JWT_SECRET` is ever missing in prod, JWTs are forgeable; the DB `Session` row still blocks API access, but the admin page gate in `proxy.ts` would pass. | [C] |
| AUD-004 | P2 | `clientIp()` trusts `X-Forwarded-For`; limiter is in-memory per process. **12 requests with 12 different spoofed headers all passed; the same IP was blocked after 9** | [V] |
| AUD-016 | P2 | No security headers: no CSP, HSTS, `X-Frame-Options`/`frame-ancestors`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`; `X-Powered-By: Next.js` exposed. Order links (`/o/<token>`) leak via `Referer` to Razorpay's script host unless `Referrer-Policy` is set. | [V] |
| AUD-020 | P2 | `public/` publishes internal design/workflow HTML (`/aval-order-flow.html`, 16 files under `/extracted/`, up to 298 KB each). Titles show "Admin Promotions", "Custom Order Request" prototypes. Content not reviewed line-by-line. | [V] 200 |
| AUD-014 | P2 | Privilege mismatch: permission `products:delete` (OWNER-only) is defined but **never enforced**; `DELETE /api/admin/products/[id]` checks `products:write`, so **STAFF can delete/archive products**. `orders:refund`, `customers:export`, `reports:export`, `users:*`, `audit:read` are likewise dead. | [C] grep |
| AUD-034 | P3 | User enumeration: login skips bcrypt when the user doesn't exist (timing); register returns 409 "already exists". Register is public although no UI uses accounts. | [C] |
| AUD-035 | P3 | 7-day sessions, no idle timeout, no "logout all"; cookie expiry hard-coded 7 d while JWT lifetime reads `JWT_EXPIRES_IN` (can diverge). | [C] |
| AUD-038 | P3 | Cron secret in query string / non-constant-time compare. | [C] |
| AUD-039 | P3 | Admin product `images[]` and category `image` accept any ≤500-char string (external URLs, tracking pixels); not restricted to `/uploads/` or an allow-listed host. | [C] |
| AUD-040 | **P1** | Contact form silently discards messages while showing "Message Sent!" | `app/(storefront)/contact/page.tsx:12-15` | [C] handler calls only `setSent(true)` | Post to a `/api/contact` route that writes to DB/email + rate limit, or replace the form with the WhatsApp CTA | S | Submit form → record/email appears |
| AUD-031 | P3 | Per-customer coupon limit is keyed on the WhatsApp number the customer types — trivially bypassed. Legacy `/api/coupons/check` counts legacy redemptions and ignores product scoping, so it can disagree with the real checkout. | [C] |
| — | info | `.env` is git-ignored and **not** in history (7 commits, no env file ever added) [V]. No secret strings matched in tracked files [V]. CSRF: cookies are `SameSite=Lax` and all mutations are JSON, adequate. XSS: React escapes; no raw-HTML sinks. SQL injection: only one `$queryRaw` (tagged template, parameterised). | [V]/[C] |
| — | info | `npm audit`: 5 vulns, all dev-tooling chain (Prisma CLI). Not reachable from request handlers. | [V] |

**Public-endpoint abuse surface:** `POST /api/enquiries` (stock locking), `/api/reviews`, `/api/custom-orders` (sends 2 emails per call), `/api/auth/register`, `/api/pricing/quote` (no rate limit at all; its comment claims middleware limits it — there is none) [C].

---

## G. Performance report

Environment: Windows laptop → `next start` → Supabase `ap-southeast-1`. Numbers are **relative**, not production figures. [V]

| Page | TTFB (8 samples) | HTML (raw / gzip) |
|---|---|---|
| `/` | 0.67–0.75 s | 58 KB / 11.6 KB |
| `/shop` | 0.67–0.70 s | 47 KB / 10.2 KB |
| `/product/…` | **0.95–1.03 s** | 38 KB / 9.4 KB |
| `/offers`, `/about`, `/faq`, `/cart` | 0.29–0.40 s | — |

* **Floor of ~0.3 s on pages that need no data** = the layout's 4 sequential-ish DB queries (`listCategories`, `loadPricingSettings`, `listPublicCoupons`, `getStoreContact`) on every request (`app/(storefront)/layout.tsx`, `force-dynamic`).
* Product page runs `getProductBySlug` **twice** (metadata + page) with no `React.cache`.
* **JS:** 883 KB raw / **278 KB gzip total** across all chunks (largest 70 KB gz); CSS 21 KB / 5 KB gz. Acceptable.
* **Images:** the 6 product/hero JPEGs are **777–902 KB each**, served as plain `<img>` with no `srcset`, no `loading="lazy"`, no WebP/AVIF. This is the single biggest LCP risk: the home hero alone is ~0.9 MB. Uploaded product photos go through the same path (5 MB limit, no resizing).
* **Fonts:** three Google Font families via CSS `@import` (render-blocking, third-party). Use `next/font`.
* **Admin:** every API round-trip is ~0.73 s locally (session lookup + query). Each admin API call does 2 DB reads for the session before doing work.
* LCP/INP/CLS: **[N]**. Large-catalogue behaviour: the shop page loads *all* products into the client (`listProducts()` with no `take`) and filters client-side — fine at 6 products, a problem at ~500.

---

## H. Code-quality report

* **Type safety:** `strict`, 0 `tsc` errors; a few `as never` / `as unknown as` casts on Prisma JSON.
* **Duplication:** the ₹200 customisation charge is hard-coded in **4 places** (`CartContext.tsx:171`, `ProductDetail.tsx`, `enquiry/service.ts:13`, `pricing/engine.ts`); phone regex duplicated in 5 files; "wa.me" link builders duplicated in 3 files (`StoreContact`, admin enquiries, admin custom-orders).
* **Dead code (AUD-024):** `src/server/pricing/*` (348 + 81 lines) except `loadPricingSettings`; `/api/pricing/quote`, `/api/coupons/check`, `/api/account/*`, `/api/auth/register`; Order/Payment/Refund/Promotion models; `scripts/test-enquiry-flow.ts` (a manual script, not a test).
* **Oversized files:** `app/o/[token]/page.tsx` 950 lines (verify + pay + chat + tracker + rating in one file), `app/admin/enquiries/page.tsx` 716, `app/admin/products/page.tsx` 670, `globals.css` 1,061.
* **Styling:** heavy inline styles make theming and responsive fixes hard — the overflow bugs in §C all come from inline `minmax(320px,1fr)` grids that can't be fixed by a media query.
* **Hooks:** 1 lint warning (`app/o/[token]/page.tsx:627`). `app/o/[token]/page.tsx:594` opens an `EventSource` without an `onerror` strategy.
* **Repo hygiene:** a 4 MB mockup HTML, 4 handbook HTMLs, 3 duplicate-ish handbook files and design markdown at the repo root; README is the `create-next-app` default.
* **Testing:** none. No unit, integration, e2e or CI.

---

## I. Complete bug register

Severity rules: P0 = takeover/data loss/unusable · P1 = money, inventory or launch-critical flow broken · P2 = functional/UX/perf/compliance with workaround · P3 = polish/hardening.
"Effort": S ≤ 2 h · M ≤ 1 day · L > 1 day.

| ID | Sev | Title | Where | Evidence | Fix | Effort | Verify by |
|---|---|---|---|---|---|---|---|
| AUD-001 | **P0** | Seed OWNER accounts with committed shared password are live | `prisma/seed.ts:34-60` | [V] 2× login → 200 OWNER | Delete both users / rotate password; delete all `Session` rows; remove hard-coded passwords (take from env like `scripts/seed-fresh.ts`); never `update:` role/password in seed; **treat the repo as having leaked these** | S | Login with old password → 401 |
| AUD-010 | **P1** | Admin photo upload not served in production | `app/api/admin/upload/route.ts:62-66` | [V] post-build file → 404 under `next start` | Store in Supabase Storage/S3/Cloudinary and save the URL | M | Upload in staging, open product page |
| AUD-003 | **P1** | Unpaid enquiries hold stock indefinitely; anonymous | `enquiry/service.ts:212`, `app/api/enquiries/route.ts` | [C]; limit bypass [V] | Add `expiresAt` (e.g. 24-48 h) + scheduled release (`releaseStock`), cap qty/active enquiries per phone number, CAPTCHA/Turnstile on create | M | Create enquiry, wait past expiry, stock restored |
| AUD-005 | **P1** | Re-clicking Pay overwrites `razorpayOrderId`; payment on the earlier order is orphaned | `app/api/enquiries/[token]/pay/route.ts:86-89`, `service.ts:258` | [C] | Reuse the existing unpaid Razorpay order if amount unchanged; or add a `PaymentAttempt` table and match webhook on any attempt | M | Open Pay twice, pay first modal in Razorpay test mode |
| AUD-006 | **P1** | Seller not notified of new enquiries; customer not auto-messaged | `app/api/enquiries/route.ts` | [C] no notify code | WhatsApp Cloud API / email to owner on create & on payment & on customer chat message | M | Place test order → owner gets alert |
| AUD-007 | P2 | Email outbox never drained — no scheduler | `app/api/cron/send-emails`, no `vercel.json` | [C] | Add cron (Vercel Cron / GitHub Action) with `Authorization` header only | S | Custom order → email arrives |
| AUD-008 | P2 | Horizontal overflow on phones: cart ≤375, checkout 320, product 320, home 320-390, order-placed 320 | `cart/page.tsx`, `checkout/page.tsx`, `ProductDetail.tsx`, home hero, `order-placed/page.tsx` | [V] | Replace `minmax(320px,1fr)` with `minmax(min(320px,100%),1fr)`; give hero `min-width:0`; `max-width:100%` on inputs | S | Re-run viewport sweep: 0 overflow |
| AUD-009 | P2 | Checkout/product/search/order-placed inputs lack labels, `autocomplete`, error association | `checkout/page.tsx` (7 fields) | [V] | `htmlFor`/`id`, `autoComplete="name|tel|street-address|address-level2|postal-code"`, `aria-invalid` + `aria-describedby`, `role="alert"` on error | S | axe/Playwright a11y test |
| AUD-011 | P2 | Business rule conflict: production/shipping needs payment first | `admin/enquiries/[token]/status/route.ts:25` | [C] | **Decision needed:** your stated flow is "seller delivers, customer pays per agreed process". Either keep prepaid (document it) or allow `MAKING/DISPATCHED` unpaid with a "COD/pay-on-delivery" flag | M | Product owner sign-off |
| AUD-012 | P2 | Combo / product / tier offers (required by brief) not implemented in checkout; only coupons | `enquiry/service.ts`, `admin/promotions` | [C] | Decide scope; if needed implement in `quoteEnquiry`, not by reviving the legacy engine | L | Combo scenario in test plan |
| AUD-013 | P2 | No multi-language support exists | whole app, `<html lang="en">` | [V] | Confirm requirement; if yes adopt `next-intl`, route prefix, DB-translated product fields | L | Language switch test cases |
| AUD-014 | P2 | STAFF can delete products; `products:delete` etc. never enforced | `admin/products/[id]/route.ts:86` | [C] | Use `products:delete` on DELETE; enforce or remove other dead permissions | S | STAFF DELETE → 403 |
| AUD-015 | P2 | SSE polls DB each 1.5 s per tab; misses messages after reconnect; breaks on serverless | `messages/stream/route.ts` | [C] | Use `Last-Event-ID`/`since=` cursor; long-poll or Supabase Realtime/Pusher | M | Kill network 30 s, send admin msg, reconnect |
| AUD-016 | P2 | Missing security headers; `X-Powered-By` | `next.config.ts` | [V] | `headers()` + `poweredByHeader:false`; CSP allowing `checkout.razorpay.com`, Google Fonts | S | securityheaders.com / curl -I |
| AUD-017 | P2 | Malformed JSON returns 500 (5 routes) | `/api/reviews`, `custom-orders`, `coupons/check`, `auth/register`, `pricing/quote` | [V] | Map `SyntaxError` → 400 in `apiError` | S | curl bad JSON → 400 |
| AUD-018 | P2 | Layout runs 4 uncached DB queries per request; static pages dynamic; product metadata double fetch; 0.8–0.9 MB images; Google-Fonts `@import` | layout, `product/[slug]/page.tsx`, `globals.css:6` | [V] | `unstable_cache` + tag revalidation; `React.cache`; `next/image` + resized WebP; `next/font` | M | TTFB < 150 ms cached; Lighthouse LCP |
| AUD-019 | P2 | SEO foundation missing | app-wide | [V] | `app/robots.ts`, `app/sitemap.ts` (products+categories), `metadataBase`, per-page titles (9 pages currently duplicate "AVAL Store — … \| AVAL Store"), canonical, `Product`/`Organization` JSON-LD, `noindex` on cart/checkout/order/admin | M | Rich Results Test |
| AUD-020 | P2 | Internal prototype HTML published under `public/` | `public/extracted/*`, `public/aval-order-flow.html` | [V] | Delete from `public/`; move docs to `/docs` or a private repo | S | URL → 404 |
| AUD-021 | P2 | Stale/unused deps & docs: `mysql2`, MySQL `.env.example`, default README; 5 npm-audit items (Prisma CLI chain) | `package.json`, `.env.example` | [V] | Remove `mysql2`; rewrite env example/README; plan Prisma 7 upgrade | S | `npm audit`, fresh-clone setup |
| AUD-022 | P2 | No `error.tsx` / `global-error.tsx` / `loading.tsx` | `app/` | [V] | Add branded error + skeleton boundaries | S | Throw in dev; view fallback |
| AUD-023 | P2 | No automated tests or CI | repo | [V] | See §J | M-L | CI green |
| AUD-002 | P2 | Hard-coded JWT fallback secret | `session.ts:10`, `proxy.ts:19` | [C] | Throw at boot if missing/short (as `access.ts` does) | S | Start without secret → fails |
| AUD-004 | P2 | Spoofable, per-process rate limiter | `rate-limit.ts` | [V] | Shared store + trusted-proxy IP | M | Spoof test returns 429 |
| AUD-024 | P3 | Legacy order/account/promotion code still public | see §B.3 | [C] | Remove after sign-off | M | Routes 404 |
| AUD-025 | P3 | Product page: price/CTA two screens down on mobile | `ProductDetail.tsx` layout | [V] | Show title/price/CTA before spec card on narrow widths (CSS `order`) + sticky add-to-bag | S | 375×812 above-fold check |
| AUD-026 | P3 | WhatsApp message hard-codes "for my wedding saree", omits price/URL/customisation/qty; header CTA has no product context | `ProductDetail.tsx:309`, `StoreContact.tsx` | [V] | Build message from product name, size, qty, custom text, price, page URL | S | Click → check text |
| AUD-027 | P3 | Duplicated constants; conflicting default shipping values; legacy `Setting` rows | see §H | [C]/[V] | Single `pricing/constants.ts`; delete legacy keys | S | grep |
| AUD-028 | P3 | Touch targets < 44 px (19–48 per page) | header icons, footer, filters | [V] count | Min 44 px hit area on mobile | S | Re-run measure |
| AUD-029 | P3 | Admin modals: no focus trap/Esc/return focus; no skip link; no reduced-motion | admin pages, `globals.css` | [C] | Shared `<Dialog>`; skip link; media query | M | Keyboard run |
| AUD-030 | P3 | Admin enquiry list embeds all chat messages | `admin/enquiries/route.ts:37-41` | [C] | Return `_count` + last message only | S | Payload size |
| AUD-031 | P3 | Weak per-customer coupon limit; inconsistent legacy coupon check | `service.ts:139`, `coupons/check` | [C] | Limit by phone+address hash or require OTP; delete legacy route | S | — |
| AUD-032 | P3 | Pay UI calls `onPaid()` even if `/pay/verify` fails | `o/[token]/page.tsx:794-806` | [C] | Check `res.ok`; poll status | S | Force verify failure |
| AUD-033 | P3 | `alert()` used for payment confirmation (simulated mode) | `o/[token]/page.tsx:757` | [C] | Inline toast | S | — |
| AUD-034 | P3 | User enumeration (login timing, register 409) | `auth/handlers.ts` | [C] | Constant-time dummy bcrypt; generic message | S | — |
| AUD-035 | P3 | Session design: plaintext token in DB, 7 d fixed, TTL mismatch | `session.ts` | [C] | Hash tokens; unify TTL; idle timeout for admin | M | — |
| AUD-036 | P3 | Quote→order link relies on `adminNotes` substring | `quotes/[token]/route.ts:42` | [C] | Add `Enquiry.customOrderId` FK | S | — |
| AUD-037 | P3 | Repo clutter at root (4 MB mockups, handbooks) | repo root | [V] | Move to `docs/` or remove | S | — |
| AUD-038 | P3 | Cron secret via query string, non-constant compare | `cron/send-emails` | [C] | Header only + `timingSafeEqual` | S | — |
| AUD-039 | P3 | Product/category image URLs unrestricted | `src/server/products.ts:18` | [C] | Allow `/uploads/` or CDN host only | S | — |

---

## J. Improvement roadmap

**Phase 1 — Critical (this week, before anything is public)**
AUD-001 (rotate/delete, purge sessions) → AUD-002 (fail-fast secret) → AUD-010 (object storage) → AUD-003 (hold expiry + abuse caps) → AUD-005 (reuse Razorpay order) → AUD-006 + AUD-007 (owner/customer notifications, email cron) → AUD-016 + AUD-017 (headers, 400s) → AUD-040 (contact form).

**Phase 2 — Functional**
Decide AUD-011 (prepay vs pay-on-delivery), AUD-012 (combo offers), AUD-013 (languages) with the owner; AUD-014 (STAFF delete), AUD-015 (reliable chat), AUD-004 (shared rate limiter), AUD-032.

**Phase 3 — UI/UX & accessibility**
AUD-008, AUD-009, AUD-025, AUD-026, AUD-028, AUD-029, AUD-022.

**Phase 4 — Architecture & performance**
AUD-018 (caching, images, fonts), AUD-019 (SEO), AUD-020/021/024/027/037 (cleanup), AUD-030.

**Phase 5 — Regression testing** (proposed suite, Playwright + Vitest, runs in CI against a *staging* DB)
1. `pricing` unit tests: coupon percent/fixed/scoped/expired/min-spend, shipping threshold, customisation surcharge, rounding.
2. API tests: every admin route → 401 unauth / 403 STAFF-where-owner-only / 200 owner; malformed JSON → 400; XFF spoof → 429.
3. E2E customer: browse → add custom item → apply coupon → checkout → order link → verify last-4 → pay (Razorpay test card) → chat → admin status → delivered → rate.
4. E2E admin: login → create product with image → adjust stock → mark paid → dispatch with tracking → cancel & stock returned once.
5. Concurrency: 20 parallel enquiries for stock 5 → exactly 5 succeed.
6. Visual/viewport: the 9-width sweep from this audit as a test (assert no horizontal overflow). axe-core on 12 key pages.

**Phase 6 — Deployment readiness checklist**
`JWT_SECRET` (≥32 random chars), `RAZORPAY_*` live keys + webhook URL set to `/api/webhooks/razorpay-enquiry`, `PAYMENTS_SIMULATE` unset, `NODE_ENV=production`, `NEXT_PUBLIC_APP_URL` = real https origin, SMTP, `CRON_SECRET`, Supabase connection params for pooling, **DB backups / PITR enabled**, error monitoring (Sentry), uptime check, custom domain + HTTPS/HSTS, admin password set via env, Settings page filled (WhatsApp number etc.), real product photos replacing the 6 stock JPEGs, legal pages (privacy/terms — none exist), GST/tax decision (`taxMode: NONE` today).

### Suggestions by priority
| Class | Items |
|---|---|
| **Essential before launch** | AUD-001, 002, 003, 005, 006, 007, 010, 016, 017, 019, 040 (robots/sitemap/titles), privacy & terms pages, backups, monitoring |
| **Highly recommended** | AUD-008, 009, 018 (images!), 014, 015, 004, 022, 023 (at least the pricing/stock/payment tests) |
| **Useful later** | AUD-012 combos, 013 languages (if truly needed), 024 cleanup, order timeline for customers, saved WhatsApp templates for the owner, coupon analytics |
| **Optional** | PWA install, wishlist sync across devices, product reviews with photos |

---

## K. Production readiness assessment

| Category | Score /10 | Basis |
|---|---|---|
| UI/UX quality | 7.5 | Cohesive, professional, good copy; mobile product CTA buried; 5 overflow pages |
| Functional completeness | 6.5 | Core enquiry→pay→chat→track loop is built; no seller alerts, no combos, no languages, payment-before-production rule unconfirmed; most flows not runtime-tested here |
| Architecture | 6.5 | Clean service layer; legacy duplicate system, in-memory infra assumptions, everything dynamic |
| Code quality | 7.0 | strict TS, 0 type errors, 0 lint errors; duplication, big files, dead code |
| Database | 6.5 | Good model/indexes/transactions; legacy tables, no payment-attempt table, no CHECKs, plaintext session tokens; live DB not inspected |
| Security | 4.5 | Excellent server-side authz and payment verification, **undone by P0 seed credentials**, spoofable limiter, no headers |
| Performance | 5.5 | JS fine (278 KB gz); 0.9 MB images, uncached layout queries, Google Fonts import |
| Accessibility | 5.0 | Semantics and contrast good; unlabelled core forms, no skip link, weak dialogs, small targets |
| Responsive design | 6.5 | Most pages clean; cart/checkout/product/home overflow on small phones; admin responsive |
| Reliability | 5.5 | Atomic stock, idempotent payments; stock holds never expire, orphaned payment, chat gaps, no error boundaries, no monitoring |
| SEO | 3.5 | Titles on some pages, OG on product; no robots/sitemap/canonical/JSON-LD, duplicate titles |
| Testing coverage | 1.0 | None |

**Overall: 55 / 100.** Rounded from 65.5 / 120 (54.6 %). The score is held down by security-operations (P0), the untested/unmonitored money paths, and zero automated tests — not by code craftsmanship, which is above average. Closing Phase 1 + Phase 3 of the roadmap would realistically move this to the high 70s; adding the Phase 5 test suite and SEO/performance work gets to ~85.

---

## Decisions I need from you before fixing anything
1. **Is the Supabase database in `.env` production or a dev copy?** (determines whether AUD-001 is an active breach.)
2. Prepaid or pay-on-delivery (AUD-011)? Your described workflow (deliver, then pay) differs from what the admin enforces.
3. Are **combo/product offers** and **multiple languages** real launch requirements (AUD-012/013)? The code has neither.
4. Where will it be hosted (Vercel/serverless vs a VM)? This decides the rate-limiter, SSE, upload-storage and cron solutions.
5. Approval to delete the legacy order/account/promotion code (AUD-024).


---
## Follow-up note — catalogue changed during the audit
At the start of the audit the live store had **6 active products** (visible in the public API and admin). In the follow-up run (~06:15 UTC) the public API returned **0 products**; the admin shows only 2 products, both **archived**, with `updatedAt` ≈ 06:13 UTC, and 0 enquiries. The audit made no product writes, so this was done by someone else with admin access (or another session). Because AUD-001 means anyone with the repo can be an admin, confirm it was you or your team.

### Incident check (read-only query of `AuditLog` / `Session`, 2026-12-19 06:16 UTC)
All product changes were made by the **`diana@aval.com` OWNER account**: Settings saved 05:50:53; products `prod-6, 5, 4, 3` **deleted** 06:12:25–06:13:10; `prod-2, prod-1` **archived** 06:13:16 and 06:13:19. That account had sessions opened at 05:39, 05:43, 05:50 and 06:04 UTC (the 05:56 pair belongs to this audit). `AuditLog.ip` is empty, so the source cannot be determined. The shared seed password for that account is in git, so "Diana" cannot be told apart from anyone holding the repo. The WhatsApp number saved at 05:50 (`+91 63742 37484`) is the one every "Chat on WhatsApp" button now uses — confirm it is the shop's.
