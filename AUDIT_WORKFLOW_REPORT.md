# AVAL Store — Automated Workflow Discovery & End-to-End Test Report

Scope: the whole application, discovered from code, routes, UI, APIs and database. During discovery and testing no application source file was modified. Afterwards, on your instructions, I fixed **WF-01** (payment, §10) **WF-02** (owner notifications, §11) and **WF-03** (login lockout and forged client address, §12). Nothing else has been changed. Every number below comes from `register.json`, my execution register (520 recorded scenarios). Nothing in this report is counted as tested unless it was executed.

Companion documents: `AUDIT_REPORT.md` (static audit, 55/100) and `AUDIT_MANUAL_TEST_PLAN.md`.

---

## 1. Executive summary

| | |
|---|---|
| Workflows discovered | **25** (plus 9 cross-module chains) |
| Scenarios generated / executed | **520 / 520** (488 original + 32 added: 5 for WF-01, 14 for WF-02, 11 for WF-03, 1 repeated-race probe, 1 settings check that needs a browser) |
| Passed | **486** (93.5 %) |
| Failed (real defects or gaps) | **33**, grouped into **20 open issues** (1 × P1, 10 × P2, 9 × P3). WF-01, WF-02 and WF-03 are fixed locally; one new P2 (WF-23) was found during regression. |
| Blocked / not tested at scenario level | **1** (W17-SETTINGS-11, needs a browser check of a settings value; the related gap is WF-22). See §8 for areas I did not generate scenarios for. |
| Application source changed | **WF-01** (2 files, committed locally as `bab7ec8`), **WF-02** (8 files, committed locally as `b25e735`, §11) and **WF-03** (2 files, uncommitted, §12). None is deployed. |
| Production database | **Untouched.** All tests ran on a throwaway local Postgres. The fix is not deployed, so production behaves as before. |

**Verdict.** The core money path works in the happy path: a customer can browse, order with server-side pricing, pay with Razorpay test mode, chat, and receive fulfilment updates. Stock, coupons and cancellation are consistent under concurrency. But the store is **not safe to run unattended** until the remaining P1 issues are fixed. WF-01 (a customer could be charged while the order stayed unpaid) is now fixed locally and regression-tested; it still needs to be deployed. WF-02 (the owner was never told about orders) is also fixed locally, pending deployment and a real mailbox setting. WF-03 (anyone could lock the owner out of the admin, and the rate limits could be dodged with a forged header) is also fixed locally. The most serious open item now: product photos break in production mode (WF-04).

---

## 2. Method and environment

* **Discovery.** I enumerated every API route (about 50) and read the handlers for the order, payment, admin, auth and legacy paths, plus the page tree, the Prisma schema (migrations and seed) and the admin screens. I then exercised the running app to confirm what each route does and who can reach it.
* **Environment.** No production writes. A throwaway Postgres 18 instance (port 54329) holds the project's migrations and seed. The app ran from `next start` on `127.0.0.1:3002`. Razorpay used **test-mode** keys against Razorpay's own test API with the published test card. SMTP was pointed at a closed port, so no email was ever sent.
* **Tools.** A stdlib Python client (cookie jar, per-actor `X-Forwarded-For`), direct SQL checks against the throwaway DB, and the built-in browser for UI journeys.
* **Re-run note.** While consolidating I truncated my own `register.json` by writing it with the wrong text encoding. I rebuilt it by re-executing suites A–F in a clean state. After correcting several wrong expectations in my own scripts (listed in §7) the numbers above come from that re-run. **54 entries** (DB-outage W22, gateway-failure W23 and the browser journeys) were executed earlier in this audit and recovered from the session transcript. They were not re-executed in the final run and carry `source: recovered-from-transcript` in the register.

---

## 3. Workflow discovery

### 3.1 Workflow inventory

| ID | Workflow | Actors | Main pages / APIs | Depends on |
|---|---|---|---|---|
| W01 | Browse, search, wishlist, static pages, 404s, mobile | Visitor | `/`, `/shop`, `/category/*`, `/product/*`, `/search`, `/wishlist`, `/offers`, `/faq`, `/shipping`, `/about`, `/contact` | Catalog, Settings |
| W02 | Cart → priced bag | Visitor | `/cart`, `POST /api/enquiries/quote` | Catalog, Coupons, Settings |
| W03 | Place order (checkout) | Visitor | `/checkout`, `POST /api/enquiries`, `/order-placed` | W02, Inventory |
| W04 | Private order access (link + last-4 verify, track-order) | Customer | `/o/<token>`, `/track-order`, `…/verify`, `POST /api/track-order` | W03 |
| W05 | Chat with the artisan (SSE) | Customer, Admin | `…/messages`, `…/messages/stream`, `admin/enquiries/*/messages` | W04 |
| W06 | Online payment (Razorpay) | Customer | `…/pay`, `…/pay/verify`, `/api/webhooks/razorpay-enquiry` (+ legacy alias) | W03, Razorpay |
| W07 | Fulfilment (paid → making → dispatched → delivered, tracking, manual payment) | Admin | `/admin/enquiries`, `admin/enquiries/*/status\|payment\|tracking` | W06 |
| W08 | Rating → hidden review → moderation → product page | Customer, Admin | `…/rating`, `/admin/reviews`, product page | W07 |
| W09 | Cancel + stock return + refund flag | Admin | `admin/enquiries/*/status` | W03, W06, Inventory |
| W10 | Coupons (checkout and admin) | Visitor, Admin | `/admin/promotions`, `/api/coupons/check` | W02 |
| W11 | Custom order → quote → accept → order | Visitor, Admin | `/custom-order`, `/admin/custom-orders`, `/quote/<token>` | W03, Email |
| W12 | Auth and accounts | Visitor, Customer, Staff, Owner | `/admin/login`, `auth/*` | DB sessions |
| W13 | Role permissions (RBAC) | 4 roles × 30 endpoints | all `admin/*` | W12 |
| W14 | Product lifecycle | Admin | `/admin/products` | Catalog |
| W15 | Inventory adjustments | Admin | `/admin/inventory` | W14 |
| W16 | Categories | Admin | `/admin/categories`, header nav | W14 |
| W17 | Settings → storefront | Owner | `/admin/settings` | Shipping, WhatsApp, quotes |
| W18 | Image upload | Admin | `admin/upload`, `public/uploads` | Disk |
| W19 | Email outbox and cron | System | `EmailOutbox`, `cron/send-emails` | SMTP |
| W20 | Data consistency and reports | Admin | `/admin`, `/admin/reports` (+CSV) | All |
| W21 | Concurrency (races) | — | webhook, cancel, stock | W06, W09 |
| W22 | Database outage and recovery | — | all | DB |
| W23 | Payment-gateway failure | — | `…/pay` | Razorpay |
| W24 | Admin panel UI journeys | Owner, Staff | dashboard, enquiries, products, reviews, customers, reports | W07–W20 |
| W25 | Legacy APIs with no storefront UI | Visitor, Customer | `/api/reviews`, `/api/pricing/quote`, `/api/account/*`, `/api/webhooks/razorpay` | — |

### 3.2 Cross-module chains (each executed end to end)

1. Product (admin) → catalog → cart → order → stock reservation → inventory movement.
2. Coupon (admin) → announcement bar and Offers page → cart discount → order total → report "coupon discounts".
3. Settings (shipping, WhatsApp) → storefront links → quote totals.
4. Order → Razorpay → webhook/verify → CONFIRMED → admin fulfilment → customer page.
5. Order → cancel → stock return (once) → refund flag → dashboard "needs refund" banner.
6. Delivered order → rating → hidden review → admin approval → product page rating and reply.
7. Custom request → email queue → admin quote → customer accept → payable order.
8. Category (admin) → product assignment → header menu, home page, footer.
9. Role change in DB → open session loses admin access.

### 3.3 Discovered during testing (not visible from the docs or the first code read)

* A second, **legacy** system exists (Order/Payment/Refund, pricing engine, `/api/account/*`, `/api/reviews`, `/api/coupons/check`). It has no storefront UI and some of it disagrees with the live system.
* `/api/webhooks/razorpay` is only an alias for the enquiry webhook.
* Customer wishlist exists twice: browser-local (the real one) and a server-side API nothing uses.
* The announcement bar auto-advertises the newest public coupon.
* Product rating shown on the page is computed live, but the public product API returns stale stored columns.

---

## 4. Test execution results

| Workflow | Scenarios | Passed | Failed |
|---|---:|---:|---:|
| W01 Browse / search / mobile | 42 | 39 | 3 |
| W03 Place order | 32 | 30 | 2 |
| W04 Order access | 20 | 20 | 0 |
| W05 Chat / SSE | 20 | 20 | 0 |
| W06 Payment | 32 | 31 | 1 |
| W07 Fulfilment | 30 | 30 | 0 |
| W08 Rating / review | 24 | 21 | 3 |
| W09 Cancel / stock | 8 | 8 | 0 |
| W10 Coupons | 28 | 26 | 2 |
| W11 Custom order | 35 | 30 | 5 |
| W12 Auth / accounts | 36 | 34 | 2 |
| W13 RBAC matrix | 29 | 28 | 1 |
| W14 Product lifecycle | 40 | 38 | 2 |
| W15 Inventory | 11 | 11 | 0 |
| W16 Categories | 12 | 12 | 0 |
| W17 Settings | 20 | 18 | 1 |
| W18 Upload | 11 | 10 | 1 |
| W19 Email / cron | 22 | 20 | 2 |
| W20 Consistency / reports | 12 | 12 | 0 |
| W21 Concurrency | 4 | 3 | 1 |
| W22 DB outage | 11 | 10 | 1 |
| W23 Gateway failure | 2 | 2 | 0 |
| W24 Admin panel UI | 11 | 8 | 3 |
| W25 Legacy APIs | 28 | 25 | 3 |
| **Total** | **520** | **486** | **33** |

(W02 cart pricing is covered inside W03/W10 scenarios.)

**Browser journeys actually driven by clicking/typing:** product → bag (size, quantity) → coupon error and success → checkout validation and double-click → private order page → wrong then right verification digits → chat (HTML escaped, admin reply appears live) → Razorpay test card payment → admin login (wrong, then right password) → mark paid → start handcrafting → tracking validation → dispatch → delivered → customer rating → admin approve → review on product page → add product (price rule, photo rule) → edit → hide with confirmation → restore → custom request → admin quote → customer accept with address validation → reports and CSV → STAFF login and denied Settings save → mobile layout (375 px) → refresh persistence → 404 pages.

**Things that held up well (verified):**
server-side pricing (price tampering ignored); last-unit race (one of six simultaneous buyers wins); brute-force lock on the order-verify digits; five parallel identical webhooks pay once; cancel and payment racing end consistent (CANCELLED + PAID + refund note); stock returns exactly once; coupon limits enforced at checkout; quote double-accept makes one order; expired quote refused; expired DB session rejected even with a valid token; no privilege escalation by registering with `role=OWNER`; upload content is sniffed by bytes; dashboard and reports reconcile with SQL to the paisa; per-customer data isolation on legacy account APIs.

---

## 5. Issues

Severity: **P1** = money or the business at risk, fix before launch. **P2** = visible breakage or robustness gap. **P3** = polish or low risk. "Reg" lists the register ids that prove it.

### P1

| ID | Issue | Reg | Where to change |
|---|---|---|---|
| WF-01 | **FIXED locally (see §10), not yet deployed.** *Original defect:* **Customer can be charged but the order stays unpaid.** Every click on *Pay* creates a new Razorpay order and overwrites the stored id. A signed payment for the earlier id is rejected (400), and its webhook returns NOT_FOUND. Four parallel clicks make four orders and only the last can ever be matched. Confirms AUD-005. | W06-PAYMENT-03/04/05/25 | `app/api/enquiries/[token]/pay/route.ts` (reuse the open order), `…/pay/verify`, `app/api/webhooks/razorpay-enquiry/route.ts` (match any order id issued for the enquiry) |
| WF-02 | **FIXED locally (see §11), not yet deployed.** *Original defect:* **The owner is never told about a new order.** 160 orders placed, 0 outbox rows. Only custom requests and quotes queue email. Even those are never sent, because nothing calls `/api/cron/send-emails` (no scheduler in the repo). | W19-EMAIL-CRON-01, 07 | `app/api/enquiries/route.ts` (queue a notification), a scheduler (`vercel.json` or host cron), `app/api/cron/send-emails/route.ts` |
| WF-03 | **FIXED locally (see §12), not yet deployed.** *Original defect:* **Anyone can lock the owner out of the admin, and the limiter is spoofable.** Login is limited per *email* (10 per 15 min), and successful logins count too, so a legitimate admin can lock themselves out. I locked my own test account twice during this audit. Order and review limits key on `X-Forwarded-For`, which a client can change per request. | W12-AUTH-ACCOUNT-07b/07c, W03-ORDER-CREATE-R02 | `src/server/auth/handlers.ts`, `src/server/api/rate-limit.ts` (count failures only; key on IP + email; trust the proxy's header only) |
| WF-04 | **Product images uploaded in the admin do not show in production mode.** The file is written to `public/uploads` but returns 404 under `next start` (and a serverless host has a read-only disk). Confirms AUD-010. | W18-UPLOAD-02 | `app/api/admin/upload/route.ts` (move to object storage such as Supabase Storage) |

### P2

| ID | Issue | Reg | Where to change |
|---|---|---|---|
| WF-05 | Admin Orders list shows only the newest 50, has no search or pager, and its KPI tiles count only those rows (31 shown vs 60 actual). Older unpaid orders become unreachable. | W24 (W15-ADMIN-UI-01) | `app/admin/enquiries/page.tsx` (the API already returns `total`, `page`, `pages`) |
| WF-06 | After a successful payment, and after submitting a rating, the order page body goes blank until the customer clicks a tab. No thank-you message. | W06-PAYMENT-UI02, W08-RATING-REVIEW-UI02 | `app/o/[token]/page.tsx` |
| WF-07 | **Malformed JSON returns 500** instead of 400 on 7 endpoints, and a non-multipart upload returns 500. | W10-09, W11-05, W12-19, W13-21, W25-04/11/17 | `coupons/check`, `custom-orders`, `auth/register`, `reviews`, `pricing/quote`, `account/addresses`, `admin/upload` routes: one shared safe JSON-parse helper |
| WF-08 | No duplicate-submit protection on the API: an identical order posted twice creates two orders and reserves stock twice. The UI double-click is guarded and creates one. | W03-ORDER-CREATE-D01 | `app/api/enquiries/route.ts` (idempotency key) |
| WF-09 | STAFF can delete (archive) products, although the permission matrix reserves `products:delete` for the owner. | W14-PRODUCT-LIFECYCLE-25 | `app/api/admin/products/[id]/route.ts` (DELETE checks `products:write`) |
| WF-10 | Renaming a product changes its URL and the old shared link becomes 404. | W14-PRODUCT-LIFECYCLE-14 | slug regeneration on update (`app/api/admin/products/[id]/route.ts` or `src/server/products.ts`; I did not trace the exact line) |
| WF-11 | After a database restart, the first request on each stale pooled connection returns 500 (P1017, no retry) before the app recovers. Relevant to Supabase pooler restarts. | W22-DB-OUTAGE-11 | Prisma client setup (not traced) |
| WF-12 | `/order-placed` opened without a token shows "Your order is placed" with an empty link. Several places fall back to a **hard-coded placeholder phone/WhatsApp number (9840212345)** when the setting is blank, including the mobile menu, the order-placed page and the admin Settings prefill. | W03-ORDERPLACED-UI01, W01-MOBILE-UI02 | `app/(storefront)/order-placed/page.tsx`, `context/StoreContact.tsx`, `src/server/catalog.ts`, `app/admin/settings/page.tsx` |
| WF-13 | A custom request and the order created from its accepted quote are not linked: `orderId` stays NULL and their statuses are independent, so delivering the order does not close the request. | W11-CUSTOM-ORDER-25, W11-CUSTOM-UI06 | `app/api/quotes/[token]/route.ts` accept path (set `orderId`) |
| WF-23 | **Rare race: an admin cancel racing a payment webhook can leave the order CANCELLED and unpaid even though Razorpay captured the money.** Found by repeating the race 160 times: 1 run ended `CANCELLED` + `PENDING`, with no refund note, and the webhook answered `ALREADY_PAID`. The other 159 runs were consistent. Not caused by the WF-01 change (that code path is unchanged), but the WF-01 recovery route calls the same function. | W21-CONCURRENCY-04 | `src/server/enquiry/service.ts` `confirmEnquiryPayment`: the guarded update returning 0 rows is reported as `ALREADY_PAID` even when the order was cancelled in between |

### P3

| ID | Issue | Reg |
|---|---|---|
| WF-14 | Search ignores `?q=` (deep links and browser search suggestions do nothing) and shows a blank grid with no "no results" message (`app/(storefront)/search/SearchView.tsx`). | W01-SEARCH-UI01/02 |
| WF-15 | The five rating stars have no accessible name (all read as "★"). | W08-RATING-REVIEW-UI03 |
| WF-16 | The custom-order form accepts a wedding date in the past, and its photo upload field stores nothing (`attachments` stays NULL). | W11-CUSTOM-UI02/03 |
| WF-17 | Admin Customers "Orders" shows 0 for customers whose only order was cancelled. The top-bar "Awaiting payment" badge stays stale after marking an order paid. | W24 (W15-ADMIN-UI-08, -04) |
| WF-18 | Product page rating (live, correct) disagrees with the public product API (stale 4.9 / 128). | W08-RATING-REVIEW-18 |
| WF-19 | The cron secret is accepted in the URL query string (ends up in logs). | W19-EMAIL-CRON-06 |
| WF-20 | Legacy `/api/coupons/check` still calls a used-up coupon valid. The storefront does not use it. | W10-COUPONS-23b |
| WF-21 | A customer opening `/admin/*` gets the same empty client shell (HTTP 200); the role gate is client-side only. The APIs correctly return 403, so no data leaks. | W12-AUTH-ACCOUNT-11 |
| WF-22 | The private order page has no WhatsApp or call link; the customer can only use the chat. | W17-SETTINGS-11b |

Previously reported and still open from `AUDIT_REPORT.md`: **AUD-001 (P0)** the seed OWNER credentials in the repo, and the production incident in which six products were removed by the `diana@aval.com` session while the user said it was not them. Both are unchanged by this phase; I did not touch production.

---

## 6. Recommendations

Fix order, smallest safe step first. Only WF-01 has been done. Everything else below needs your approval first.

1. ~~**WF-01** payment~~ **Done locally** (open Razorpay order is reused; see §10). Still to do: review the diff, commit, deploy.
2. ~~**WF-02** notifications~~ **Done locally** (alerts are emailed right after each order and payment; see §11). Still to do: set `OWNER_NOTIFY_EMAIL` and working SMTP in production, deploy, and optionally add a host cron for retries.
3. ~~**WF-03** login limiter and header trust~~ **Done locally** (see §12). Still to do: confirm `TRUSTED_PROXY_HOPS` for your host, deploy.
4. **WF-04** move uploads to object storage.
5. **WF-07 / WF-06 / WF-05** in one pass: shared JSON helper, order-page state after pay/rate, admin list paging.
6. WF-08 to WF-13, then the P3 list.
7. Then rotate the seed OWNER credentials (AUD-001) and decide about the production incident.

After each fix, re-run `suite_a` to `suite_f` (about 3 minutes in total) and compare to the register baseline below.

---

## 7. Corrections to my own tests (not application bugs)

I recorded these as failures at first and then verified the app was right: `422` accepted alongside `400` for validation; tracking numbers are refused before the handcrafting state (by design); reviews are deleted with `?id=`; lowercase coupon codes are normalised to upper case; archived products correctly return 404; a new non-empty category appears in the header menu automatically (I re-verified this with a probe that creates a category and a product); the archived-product search check now compares the product's own URL, not its name, because earlier aborted runs left products with the same name; expiry tests had to use UTC in SQL. These are not counted as defects.

---

## 8. What was NOT tested (limits)

* **The real production environment** (Supabase pooler, hosting platform, HTTPS and secure cookies behind a proxy, multi-instance rate-limit state). All tests ran on one local server.
* **Email delivery and WhatsApp**: SMTP was deliberately unreachable; `wa.me` links were inspected, not followed.
* **Razorpay**: only a successful test card and induced gateway errors. Declined-card, 3-D Secure and UPI flows were not driven. No real money moved.
* **Refunds**: there is no refund feature, only a "refund required" note. Nothing to execute.
* **SSE reconnect and slow networks**, load and performance, Lighthouse and SEO, other browsers or real phones (one embedded browser, mobile layout emulated), full accessibility review (only the rating stars were checked), copy and content accuracy.
* **Time-based behaviour on a real clock** (quote and session expiry were simulated by editing rows).
* **File-picker upload through the browser**: upload was tested through the API, not the picker.
* Areas where I have no scenarios at all are not counted in the 488; "0 not tested" means none of my *generated* scenarios was left unrun.

---

## 9. Final assessment of real-world readiness

* **Core shopping and fulfilment logic: sound.** Pricing, stock, coupons, concurrency, cancellations and data consistency all held up under deliberate abuse.
* **Payment path: the WF-01 defect is fixed locally** (once deployed, a customer who clicks Pay twice no longer risks an unrecorded charge). **Still not ready for unattended live use.** WF-02 is fixed locally too (the owner gets an email on every new order, payment and refund-needed case) but only works once production has a real mail account configured. WF-03 is fixed locally too (a stranger can no longer lock the owner out, and a forged header no longer dodges the limits). WF-04 still breaks product photos in production mode.
* **Readiness score: 55/100, unchanged** until the fixes are deployed and the remaining P1 (WF-04) is done. After the P1 fixes and WF-05 to WF-07 I would expect a **controlled pilot** (a few real orders, with the owner watching) to be reasonable. Open production decisions remain yours: rotating the two owner passwords, restoring the six removed products and confirming the production WhatsApp number.

---

*Evidence files (my scratch folder, not in the repo):* `register.json` (all 520 results), `suite_a.py` to `suite_f.py`, `wf_lib.py`.

---

## 10. WF-01 fix and regression (added after you approved "fix the payment bug first")

**Cause.** `Pay` created a new Razorpay order on every click and overwrote `Enquiry.razorpayOrderId`. A payment made against an earlier id was rejected by verify (id mismatch) and ignored by the webhook (no row with that id).

**Fix (two files, no schema change).**
* `app/api/enquiries/[token]/pay/route.ts`: if the enquiry already has a Razorpay order, ask Razorpay for it first.
  * Order still open, amount and currency match: **reuse it** (same id returned).
  * Order already paid or has a captured payment: record it through the existing `confirmEnquiryPayment` and answer `alreadyPaid` (no second checkout).
  * Id unknown to Razorpay (400/404) or amount no longer matches the total: create a new order. The new id is stored with a conditional update (`WHERE razorpayOrderId` is still the old value), so parallel clicks converge on one order.
  * Gateway unreachable or unauthorised while an order exists: answer 502 and **never** replace the stored id.
* `app/o/[token]/page.tsx`: the Pay handler treats `alreadyPaid` as success.
* `pay/verify` and the webhook were not changed; with one order per enquiry they are correct as written.

**Checks.** `tsc --noEmit` clean; `next build` succeeded (built against the throwaway DB, so it could not touch production).

**Regression evidence (all on the throwaway DB, Razorpay test mode).**

| Scenario | Result |
|---|---|
| W06-PAYMENT-03 second Pay click returns the same Razorpay order id | Pass |
| W06-PAYMENT-04 payment for the id shown on the first click confirms the order | Pass |
| W06-PAYMENT-05 webhook for that id confirms the order | Pass |
| W06-PAYMENT-25 four parallel clicks give one order id equal to the stored one | Pass |
| W06-PAYMENT-26 (new) id unknown to Razorpay is replaced by a fresh order | Pass |
| W06-PAYMENT-27 (new) amount changed after the order was created: order replaced, amount follows the total | Pass |
| W06-PAYMENT-28 (new) gateway key rejected while an order is open: HTTP 502, stored id unchanged (second instance with a deliberately wrong key) | Pass |
| W06-PAYMENT-29 / UI03 (new, browser) Pay clicked, checkout closed, Pay clicked again: same order id; real test-card payment confirms the order | Pass |
| W06-PAYMENT-29 (new, browser) order paid at Razorpay but reset to unpaid locally (lost callback and webhook): clicking Pay re-records the captured payment, no second checkout, page shows CONFIRMED | Pass |
| Suites A to F, full re-run | 457 pass, 37 fail, 1 not run. The 36 failures other than WF-23 are the same defects as before. |

**Against the pre-fix register:** 4 scenarios changed from fail to pass (the WF-01 set). No scenario that passed before now fails, apart from the new WF-23 probe, which did not exist before.

**Still open from this area.**
* WF-23 above (new, rare).
* WF-06: after a payment, the order page body is blank until a tab is clicked. I saw it again in the recovery run, so it is unchanged.
* The reuse path relies on Razorpay's API being reachable when the customer clicks Pay. If it is not, the customer gets a clear 502 and can retry; no order is lost or replaced.
* I did not test a declined card, 3-D Secure or UPI, and no real money moved.

**Not done.** Nothing is committed, pushed or deployed. Production has no orphaned orders (it has no enquiries yet), so no data repair is needed.

---

## 11. WF-02 fix and regression (owner notifications)

**Cause.** Placing an order wrote nothing to the email outbox, a confirmed payment wrote nothing, and nothing in the repo ever called `/api/cron/send-emails`, so even the custom-request and quote emails that were queued were never sent.

**Fix (no schema change, no new dependency, no new service).**
* New `src/server/email/outbox.ts`: mail is still written to `EmailOutbox` first, then sent right after the response using Next's `after()`. Rows are claimed with a conditional update before sending, so a cron run and a post-response send cannot send the same message twice. If SMTP is not configured at all, rows wait and no retry attempt is used up.
* New `src/server/email/owner-alerts.ts`: three plain alerts to the owner: **new order**, **payment received**, **refund required** (payment arrived for an already-cancelled order). All customer text is HTML-escaped and subject lines are one line. The alerts contain no order token or private order link.
* Hooks: `app/api/enquiries/route.ts` (new order), `confirmEnquiryPayment` in `src/server/enquiry/service.ts` (payment and refund alerts, sent only by the caller that actually flipped the status, so five simultaneous webhooks give one email). Every alert is best-effort: a mail problem never fails an order or a payment.
* `app/api/cron/send-emails/route.ts` now uses the same sender and also accepts `Authorization: Bearer <CRON_SECRET>`; it stays available as a retry path. Failed mail is also retried whenever the next alert is sent.
* `app/api/custom-orders/route.ts` and the quote route now send their queued mail too, and the custom-request notice goes to the same owner address.
* `.env.example`: new `OWNER_NOTIFY_EMAIL` (falls back to the `EMAIL_FROM` address).

**Checks.** `tsc --noEmit` clean; `next build` succeeded against the throwaway DB. Mail was received by a small local SMTP catcher I wrote and ran on `127.0.0.1:2526` for the test; no real email was sent anywhere.

| Scenario | Result |
|---|---|
| N01 placing an order emails the owner within seconds | Pass |
| N02 outbox row marked sent after one attempt | Pass |
| N03 alert does not contain the order token or private link | Pass |
| N04 alert shows customer, total and items | Pass |
| N05 `<script>` in the customer name and `<b>` in the city are escaped | Pass |
| N06 payment confirmed gives exactly one email with 5 simultaneous webhooks | Pass |
| N07 payment after cancellation gives a REFUND REQUIRED email | Pass |
| N08 repeat webhook for a paid order sends nothing | Pass |
| N09 custom request: customer and owner mails are both delivered | Pass |
| N10 cron accepts Bearer secret; wrong or missing secret gives 401 | Pass |
| N11 SMTP down: order still created, alert stays queued with the error recorded | Pass |
| N12 cron retry delivers the queued alert once SMTP is back | Pass |
| N13 SMTP not configured: order succeeds, alert waits, no attempt used up | Pass |
| N14 no owner address configured: order succeeds, nothing queued, a warning is logged | Pass |
| W19-EMAIL-CRON-01 (placing orders notifies the seller) | Fail → **Pass** |
| Suites A to F, full re-run with mail deliberately unreachable | 472 pass, 36 fail, 1 not run. The only change from the previous run is W19-01 now passing. Nothing that passed now fails. |

**Still open in this area.**
* **W19-EMAIL-CRON-07 remains a fail by design:** there is still no scheduler. It matters less now (mail goes out immediately), but a failed email is only retried when the next alert is sent or something calls the cron route. If the host supports cron, point it at `/api/cron/send-emails` with the `x-cron-secret` header or a Bearer token. I did not add `vercel.json` because the host is not known (on Vercel's free plan a per-minute cron would break the deploy).
* WF-19 (cron secret accepted in the URL) is unchanged.
* **Not covered by alerts:** a customer's chat message to the artisans, custom-order acceptance, and new reviews do not email the owner. Say if you want any of them.
* The admin link in the email uses `NEXT_PUBLIC_APP_URL`, which Next bakes in at build time, so set it correctly in the production build environment.
* Needs a real mailbox: production must have `SMTP_HOST`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM` and `OWNER_NOTIFY_EMAIL` set. Until then alerts queue and wait, and nothing is lost. I did not touch production settings.
* Large bursts: each post-response send handles up to 20 queued messages; extras go out with the next alert or the cron.

## 12. WF-03 fix and regression (login lockout and spoofable client address)

**Cause.** `POST_login` counted every attempt against the *email* alone (10 per 15 minutes), before the password was checked and including successful logins. So a stranger could lock the owner out by failing 10 logins, and the owner could lock themselves out by logging in and out. Separately, `clientIp` used the left-most `X-Forwarded-For` value, which the visitor controls, so every per-address limit (orders, reviews, coupons, registration, order tracking, login) could be dodged by changing that header.

**Fix (two files, no schema change, no new dependency).**
* `src/server/auth/handlers.ts`: the account limit is now **per account and per address** (10 per 15 min), plus 30 per address across all accounts. A successful login clears the account counter and gives back its slot in the address counter. A stranger guessing the owner's password now only blocks their own address, and a legitimate admin cannot lock themselves out. Interleaving valid logins does not buy extra guesses (the address counter only gives back the slot the valid login used).
* `src/server/api/rate-limit.ts`: new `rateLimitReset` and `rateLimitRefund`. `clientIp` now reads the address that the **proxy** added (N-th entry from the right of `X-Forwarded-For`), validates it as an IP, and falls back to `X-Real-IP`, then `unknown`. N comes from the new setting `TRUSTED_PROXY_HOPS` (default 1, which fits Vercel, Cloudflare or one nginx). `0` ignores the headers entirely.
* `.env.example` (git-ignored, so not in the commit): documents `TRUSTED_PROXY_HOPS`.

**Checks.** `tsc --noEmit` clean; `next build` succeeded against the throwaway DB. Everything ran on a throwaway local Postgres and my own test server; production was not touched.

| Scenario | Result |
|---|---|
| W12-AUTH-ACCOUNT-07b 13 failed logins from a stranger do not stop the owner logging in from another address | Fail → **Pass** |
| N02 the attacker's own address stays blocked after 10 failures | Pass |
| W12-AUTH-ACCOUNT-07c 40 successful owner logins in a row all succeed | Fail → **Pass** |
| N04 nine typos then a correct login, three times (27 typos), never locks | Pass |
| N05 10 wrong passwords then 429; correct password also refused during the lock | Pass |
| N06 a different account from the locked address can still log in | Pass |
| N07 one address trying 34 different accounts is cut off after 30 | Pass |
| N08 interleaving valid logins does not reset the per-address cap | Pass |
| W03-ORDER-CREATE-R02 forging `X-Forwarded-For` does not dodge the order limit | Fail → **Pass** |
| N10 a genuinely different visitor address is not affected by that block | Pass |
| N11 the login limit cannot be dodged with forged headers | Pass |
| N12 non-IP header values share one bucket (cannot be used to bypass) | Pass |
| N13 `TRUSTED_PROXY_HOPS=2` reads the 2nd entry from the right | Pass |
| N14 `TRUSTED_PROXY_HOPS=0` ignores the headers | Pass |
| Suites A to F, full re-run | 486 pass, 33 fail, 1 not run (520 scenarios). Nothing that passed before now fails. |

**Limits and things to know.**
* **Set the proxy count for your host.** Next.js route handlers do not expose the socket address, so the app has to trust the proxy's header. If the app is reachable directly with *no* proxy in front, a visitor can still forge the right-most value. If your host has two proxies (for example Cloudflare in front of nginx), set `TRUSTED_PROXY_HOPS=2`. I do not know your host.
* **Counters are still in memory.** They reset when the server restarts, and each serverless instance keeps its own. Moving them to Postgres would fix that but is a larger change I did not make.
* **No lock on the account itself.** A botnet using many addresses can still guess one account's password at 10 tries per address per 15 minutes. bcrypt slows each guess and a strong owner password makes that impractical, but the passwords in the seed file (AUD-001) are not strong. Rotating them is still your decision.
* **Two of my own scripts were wrong, not the app.** The expired-session check W12-AUTH-ACCOUNT-22 compared against the database's local clock instead of UTC and showed a false fail in this run. I fixed the SQL and it passes. Suite C also stops early if leftover coupons `AUDIT5` and `AUDIT6` from an earlier run are still in the throwaway database, so I cleared them before the final run.

---
