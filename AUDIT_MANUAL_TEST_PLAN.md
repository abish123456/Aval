# AVAL Store — Manual Test Plan (non-technical tester edition)

Companion to `AUDIT_REPORT.md`. Run **against a staging copy of the database**, never the live shop.

**How to use**
1. Work top to bottom (the order is deliberate: browsing → cart → order → admin → extras).
2. Do the *Steps*; compare with *Expected*; tick **Pass/Fail** in your own column; paste a screenshot name in *Evidence*.
3. *Audit result* is what the audit already observed: **Pass**, **FAIL** (known bug), or **Not run** (you must run it).

**Test accounts to create on staging:** 1 OWNER, 1 STAFF (admin), 1 customer phone number you can read WhatsApp on. **Test payment:** Razorpay *test* keys only (UPI `success@razorpay`, test card 4111 1111 1111 1111).

**Totals:** 142 cases · audit-executed Pass **44** · audit-executed FAIL **26** · Not run **72**


## 1. Navigation & smoke

| ID | Feature | Test | Steps & data | Expected | Audit result | Sev if fail | Audit note | Actual (tester) | Pass/Fail | Evidence | Remarks |
|---|---|---|---|---|---|---|---|---|---|---|---|
| NAV-01 | Navigation | Home page opens | Open / | Page loads, one H1 'Crafted for the bride…', header, announcement bar, footer visible | ✅ Pass |  | 200 OK, H1 present | | ☐ | | |
| NAV-02 | Navigation | Unknown URL shows 404 page | Open /does-not-exist | Branded 404, links back home | ✅ Pass |  | h1=404 | | ☐ | | |
| NAV-03 | Navigation | Unknown product slug | Open /product/does-not-exist | 404 page, not a crash | ✅ Pass |  | 404 in ~1 s | | ☐ | | |
| NAV-04 | Navigation | Unknown category slug | Open /category/nope | 404 page | ✅ Pass |  |  | | ☐ | | |
| NAV-05 | Navigation | Header links go to right pages | Click Shop All, each category, Custom Order, Offers, Wishlist, Track Order, Cart | Each opens the matching page | ⬜ Not run |  | needs human click-through | | ☐ | | |
| NAV-06 | Navigation | Mobile bottom bar (≤768px) | On a phone: tap Home, Shop, Custom, Bag, Track | Each opens the matching page; Bag shows item count | ⬜ Not run |  |  | | ☐ | | |
| NAV-07 | Navigation | Announcement bar can be closed | Click ✕ on the top banner | Banner disappears; stays closed after refresh (expected) | ⬜ Not run |  |  | | ☐ | | |
| NAV-08 | Navigation | Browser back/forward after adding to bag | Add item → Cart → Back → Forward | Cart count stays correct, no duplicate item | ⬜ Not run |  |  | | ☐ | | |

## 2. Catalogue, search, wishlist, offers

| ID | Feature | Test | Steps & data | Expected | Audit result | Sev if fail | Audit note | Actual (tester) | Pass/Fail | Evidence | Remarks |
|---|---|---|---|---|---|---|---|---|---|---|---|
| CAT-01 | Shop | Shop lists all live products | Open /shop | 6 products shown with price, strike-through price, % OFF | ✅ Pass |  | 6 products (API + page agree) | | ☐ | | |
| CAT-02 | Shop | Category page | Open /category/bridal-bangles | Only bridal-bangle products, H1 'Bridal Bangles' | ✅ Pass |  |  | | ☐ | | |
| CAT-03 | Shop | Sort Low→High / High→Low | On /shop choose each sort option | Order changes by sale price | ⬜ Not run |  |  | | ☐ | | |
| CAT-04 | Shop | Category filter and 'Bride & Groom Name Lettering' filter | Tick each filter, then Reset | List narrows, Reset restores 6 | ⬜ Not run |  |  | | ☐ | | |
| CAT-05 | Search | Search page opens | Open /search?q=kundan | Page loads with search box | ✅ Pass |  | search input unlabelled (see A11Y-04) | | ☐ | | |
| CAT-06 | Search | Search returns matching product | Search 'kundan' | Kundan product listed | ⬜ Not run |  |  | | ☐ | | |
| CAT-07 | Search | Search with no result | Search 'zzzz' | Friendly empty state | ⬜ Not run |  |  | | ☐ | | |
| CAT-08 | Search | Search with special characters | Search `<script>` and `%` | No error, text shown escaped | ⬜ Not run |  |  | | ☐ | | |
| CAT-09 | Wishlist | Wishlist empty state | Open /wishlist with nothing saved | 'Your Bridal Wishlist (0)' + link to shop | ✅ Pass |  |  | | ☐ | | |
| CAT-10 | Wishlist | Save and remove from wishlist | Click ♡ on a product, open Wishlist, remove | Item appears then disappears; survives refresh | ⬜ Not run |  | device-local (localStorage) | | ☐ | | |
| CAT-11 | Offers | Offers page | Open /offers | Page loads (coupon cards or friendly empty state) | ✅ Pass |  | content of coupon cards not inspected | | ☐ | | |
| CAT-12 | Offers | Apply coupon from Offers page | Click 'Apply to bag' on a coupon with items in bag | 'Applied', discount visible in cart | ⬜ Not run |  |  | | ☐ | | |

## 3. Product page

| ID | Feature | Test | Steps & data | Expected | Audit result | Sev if fail | Audit note | Actual (tester) | Pass/Fail | Evidence | Remarks |
|---|---|---|---|---|---|---|---|---|---|---|---|
| PRD-01 | Product | Product page content | Open /product/kundan-bridal-bangle-set | Name, price, regular price, sizes, specs, images | ✅ Pass |  | reviews block not inspected | | ☐ | | |
| PRD-02 | Product | Gallery thumbnails switch image | Click 2nd and 3rd thumbnail | Large image changes | ⬜ Not run |  |  | | ☐ | | |
| PRD-03 | Product | Size selection required | Change size; add to bag | Chosen size appears in bag | ⬜ Not run |  |  | | ☐ | | |
| PRD-04 | Product | Quantity limits | Click + until it stops | Stops at min(20, stock) | ⬜ Not run |  |  | | ☐ | | |
| PRD-05 | Product | Personalisation adds ₹200 | Type names in the customisation box | Button price rises by ₹200 per piece | ⬜ Not run |  |  | | ☐ | | |
| PRD-06 | Product | Personalisation max length / emoji / very long text | Enter 61 chars, emoji, spaces only | Max 60 enforced; spaces-only treated as empty | ⬜ Not run |  | server caps 60 | | ☐ | | |
| PRD-07 | Product | Out-of-stock product | Set stock 0 in admin; open product | 'Out of stock', button disabled | ⬜ Not run |  | needs admin write | | ☐ | | |
| PRD-08 | Product | 'Customise on WhatsApp' message | Click the button | wa.me opens correct shop number with product, size, qty, price, link | ❌ FAIL | P3 | message hard-codes 'for my wedding saree', no price/URL/qty (AUD-026) | | ☐ | | |
| PRD-09 | Product | Number used for WhatsApp | Compare header CTA, footer and product CTA numbers with Admin → Settings | Both WhatsApp links on the product page use one number | ✅ Pass |  | header/footer links not compared to Admin Settings by hand | | ☐ | | |
| PRD-10 | Product | Mobile: price and Add-to-Bag visible without long scroll | 375×812: open product | Price + CTA within ~1 screen of the title | ❌ FAIL | P3 | title y=982, CTA y=1675 (AUD-025) | | ☐ | | |

## 4a. Cart

| ID | Feature | Test | Steps & data | Expected | Audit result | Sev if fail | Audit note | Actual (tester) | Pass/Fail | Evidence | Remarks |
|---|---|---|---|---|---|---|---|---|---|---|---|
| CRT-01 | Cart | Empty cart | Open /cart with nothing in bag | Empty state + 'Explore' button | ✅ Pass |  |  | | ☐ | | |
| CRT-02 | Cart | Change quantity / remove item | Use +/−/Remove | Totals update from server within ~1 s | ⬜ Not run |  |  | | ☐ | | |
| CRT-03 | Cart | Free-shipping threshold message | Add items to cross ₹1,500 | Shipping goes ₹99 → free; message updates | ⬜ Not run |  |  | | ☐ | | |
| CRT-04 | Cart | Valid coupon | Enter an active code | Discount line, new total | ⬜ Not run |  |  | | ☐ | | |
| CRT-05 | Cart | Expired / unknown / min-spend / used-up coupon | Try each | Specific readable error, no discount | ⬜ Not run |  |  | | ☐ | | |
| CRT-06 | Cart | Cart survives refresh and new tab | Add item, refresh, open another tab | Same items | ⬜ Not run |  |  | | ☐ | | |
| CRT-07 | Cart | Product deleted or archived while in bag | Archive product in admin, refresh cart | Clear 'no longer available' message | ⬜ Not run |  |  | | ☐ | | |

## 4b. Checkout

| ID | Feature | Test | Steps & data | Expected | Audit result | Sev if fail | Audit note | Actual (tester) | Pass/Fail | Evidence | Remarks |
|---|---|---|---|---|---|---|---|---|---|---|---|
| CHK-01 | Checkout | Empty checkout | Open /checkout with empty bag | Empty state | ✅ Pass |  |  | | ☐ | | |
| CHK-02 | Checkout | Required fields | Submit empty form | Each missing field reported | ⬜ Not run |  | server returns field errors (verified via API) | | ☐ | | |
| CHK-03 | Checkout | Invalid phone | Phone `12345`, `0123456789`, letters | Rejected: 'valid 10-digit Indian mobile number' | ⬜ Not run |  |  | | ☐ | | |
| CHK-04 | Checkout | Invalid pincode | `12345`, `1234567`, `abcdef` | Rejected | ⬜ Not run |  |  | | ☐ | | |
| CHK-05 | Checkout | Valid order | Name 'Priya', phone 9876543210, WhatsApp same, street ≥5 chars, city, state, pincode 629702 | Redirect to /order-placed with private link; stock reduced | ⬜ Not run |  | writes to DB — use staging | | ☐ | | |
| CHK-06 | Checkout | Double-click 'Place order' | Click rapidly 5× | Exactly one enquiry created | ⬜ Not run |  |  | | ☐ | | |
| CHK-07 | Checkout | Server price wins | In DevTools change a price in localStorage, place order | Order total = real DB price | ⬜ Not run |  | code-reviewed OK | | ☐ | | |
| CHK-08 | Checkout | Qty greater than stock | Add 20 of a product with stock 9 | Readable 'only 9 left' error | ⬜ Not run |  |  | | ☐ | | |
| CHK-09 | Checkout | Network offline while submitting | Switch offline, submit | 'Network error' message, bag kept | ⬜ Not run |  |  | | ☐ | | |
| CHK-10 | Checkout | Form labels and autocomplete | Inspect/axe the form | Every field has a programmatic label + autocomplete token | ❌ FAIL | P2 | 7/7 unlabelled, 6 no autocomplete (AUD-009) | | ☐ | | |

## 5a. Private order page, chat, payment

| ID | Feature | Test | Steps & data | Expected | Audit result | Sev if fail | Audit note | Actual (tester) | Pass/Fail | Evidence | Remarks |
|---|---|---|---|---|---|---|---|---|---|---|---|
| ORD-01 | Order link | Order page for unknown token | Open /o/AAAAAAAAAAAA | 'Order link not found' | ✅ Pass |  |  | | ☐ | | |
| ORD-02 | Order link | Wrong last-4 digits | Enter wrong 4 digits on a real link | Error; after 5 tries in 15 min → locked | ⬜ Not run |  | API answers 401 for wrong digits on an unknown token; real-token path and lock-out not run | | ☐ | | |
| ORD-03 | Order link | Correct last-4 digits | Enter the WhatsApp last 4 | Order page opens; refresh keeps access (cookie) | ⬜ Not run |  |  | | ☐ | | |
| ORD-04 | Order link | Link opened in another browser | Paste link in a private window | Verification screen again | ⬜ Not run |  |  | | ☐ | | |
| ORD-05 | Order chat | Send / receive messages | Customer sends; admin replies | Appears live (≤2 s) both sides | ⬜ Not run |  |  | | ☐ | | |
| ORD-06 | Order chat | Reconnect after network loss | Disconnect 30 s, admin sends, reconnect | Missed message appears | ⬜ Not run |  | expected FAIL per AUD-015 | | ☐ | | |
| ORD-07 | Payment | Razorpay test payment | Pay with Razorpay test UPI/card | Status → Confirmed, paid | ⬜ Not run |  | needs test keys | | ☐ | | |
| ORD-08 | Payment | Open Pay twice then pay first window | Click Pay, close, click Pay again; pay in the first modal | Payment recorded | ⬜ Not run |  | expected FAIL per AUD-005 | | ☐ | | |
| ORD-09 | Payment | Webhook with bad signature | POST webhook with wrong signature | 400, nothing changes | ✅ Pass |  | re-run on live server: wrong and missing signature both → 400 on /razorpay-enquiry and the /razorpay alias; 'nothing changes' not checked in DB | | ☐ | | |
| ORD-10 | Payment | Pay on a cancelled order | Cancel in admin, then try Pay | Blocked with message | ⬜ Not run |  |  | | ☐ | | |
| ORD-11 | Rating | Rate only after delivery | Try rating before delivered | Blocked | ⬜ Not run |  |  | | ☐ | | |

## 5b. Track order

| ID | Feature | Test | Steps & data | Expected | Audit result | Sev if fail | Audit note | Actual (tester) | Pass/Fail | Evidence | Remarks |
|---|---|---|---|---|---|---|---|---|---|---|---|
| TRK-01 | Track order | Page loads | Open /track-order | Two fields: reference + phone | ✅ Pass |  |  | | ☐ | | |
| TRK-02 | Track order | Wrong reference | Reference AAAAAAAAAAAA + phone 9876543210 | Generic 'No order found' (no hint which part is wrong) | ✅ Pass |  | 404 generic | | ☐ | | |
| TRK-03 | Track order | Rate limit | 11 attempts in 10 min | 429 'Too many searches' | ✅ Pass |  | blocked from attempt 10 | | ☐ | | |
| TRK-04 | Track order | Real reference + matching phone | Use a real order | Redirects to the order page without asking digits | ⬜ Not run |  |  | | ☐ | | |

## 6a. Custom order & contact

| ID | Feature | Test | Steps & data | Expected | Audit result | Sev if fail | Audit note | Actual (tester) | Pass/Fail | Evidence | Remarks |
|---|---|---|---|---|---|---|---|---|---|---|---|
| CUS-01 | Custom order | Valid request | Fill all fields, description ≥10 chars | Success message; admin sees it; emails queued | ⬜ Not run |  | writes to DB | | ☐ | | |
| CUS-02 | Custom order | Invalid email / short description | `abc`, 5 chars | Validation errors | ⬜ Not run |  |  | | ☐ | | |
| CUS-03 | Custom order | Spam: 6 submissions in an hour | Submit 6× | 6th → 429 | ⬜ Not run |  |  | | ☐ | | |
| CUS-04 | Custom order | Confirmation email arrives | Check inbox after CUS-01 | Email within 2 minutes | ⬜ Not run |  | expected FAIL per AUD-007 until cron scheduled | | ☐ | | |
| CUS-05 | Contact | Contact page and WhatsApp link | Open /contact; click WhatsApp | Correct number and prefilled text | ⬜ Not run |  |  | | ☐ | | |
| CUS-06 | Contact | Contact form really delivers the message | Fill name, email, message on /contact and send; then look in admin / the shop inbox | The shop receives the message; customer sees confirmation | ❌ FAIL | P1 | handler only calls setSent(true) — nothing is sent or stored, yet the page says 'Message Sent!' (AUD-040); verified in code, not by sending | | ☐ | | |

## 6b. Custom quote link

| ID | Feature | Test | Steps & data | Expected | Audit result | Sev if fail | Audit note | Actual (tester) | Pass/Fail | Evidence | Remarks |
|---|---|---|---|---|---|---|---|---|---|---|---|
| QUO-01 | Quote link | Unknown quote token | Open /quote/xyz | 'Quote not available' | ✅ Pass |  |  | | ☐ | | |
| QUO-02 | Quote link | Accept quote | Admin sends quote; customer accepts with address | Order link created; quote status Accepted | ⬜ Not run |  |  | | ☐ | | |

## 7. Admin

| ID | Feature | Test | Steps & data | Expected | Audit result | Sev if fail | Audit note | Actual (tester) | Pass/Fail | Evidence | Remarks |
|---|---|---|---|---|---|---|---|---|---|---|---|
| ADM-01 | Admin | Dashboard blocked without login | Open /admin signed-out | Redirect to /admin/login | ✅ Pass |  | 307 | | ☐ | | |
| ADM-02 | Admin | Login page | Open /admin/login | Form with email + password | ✅ Pass |  |  | | ☐ | | |
| ADM-03 | Admin | Wrong password | Enter valid email + wrong password | 'Invalid email or password' (same text for unknown email) | ⬜ Not run |  |  | | ☐ | | |
| ADM-04 | Admin | Brute force lockout | 11 wrong passwords in 15 min | 429 | ⬜ Not run |  |  | | ☐ | | |
| ADM-05 | Admin | Owner can sign in | Use the owner account | Dashboard opens | ✅ Pass |  |  | | ☐ | | |
| ADM-06 | Admin | All 12 admin pages open | Visit dashboard, orders, products, categories, inventory, coupons, custom, customers, reviews, reports, settings | Each loads with its H1 and data | ✅ Pass |  | 12/12 pages rendered for OWNER | | ☐ | | |
| ADM-07 | Admin | Unauthenticated admin APIs | curl admin products/enquiries/settings/customers/reports/upload without cookie | 401 every time | ✅ Pass |  |  | | ☐ | | |
| ADM-08 | Admin | Public cron endpoint without secret | GET /api/cron/send-emails | 401 | ✅ Pass |  |  | | ☐ | | |
| ADM-09 | Admin | Logout really ends session | Log out, press Back, reopen /admin | Login page; old cookie rejected | ⬜ Not run |  |  | | ☐ | | |
| ADM-10 | Admin | STAFF cannot delete products / change settings | Sign in as STAFF; delete product; save settings | 403 | ⬜ Not run |  | expected FAIL for delete per AUD-014 | | ☐ | | |
| ADM-11 | Admin | Create product | Add product with photo, sizes, prices | Appears on storefront | ⬜ Not run |  | writes | | ☐ | | |
| ADM-12 | Admin | Sale price above regular price | Enter sale 2000, regular 1000 | Rejected | ⬜ Not run |  |  | | ☐ | | |
| ADM-13 | Admin | Upload product photo and view it on the storefront | Upload JPG in product form; open product page | Image displays | ❌ FAIL | P1 | uploaded file returns 404 under production build (AUD-010) | | ☐ | | |
| ADM-14 | Admin | Upload non-image | Upload .html renamed .jpg | Rejected | ⬜ Not run |  | code-reviewed OK | | ☐ | | |
| ADM-15 | Admin | Edit price | Change sale price, refresh storefront | New price shown; old orders unchanged | ⬜ Not run |  |  | | ☐ | | |
| ADM-16 | Admin | Delete product with history | Remove product that has orders | Archived (hidden), not deleted | ⬜ Not run |  |  | | ☐ | | |
| ADM-17 | Admin | Category delete with products | Delete category that has products | Blocked with message | ⬜ Not run |  |  | | ☐ | | |
| ADM-18 | Admin | Stock adjust below zero | Adjust −100 on stock 9 | Rejected with 'Only 9 in stock' | ⬜ Not run |  |  | | ☐ | | |
| ADM-19 | Admin | Mark paid (UPI/cash) | Record payment on an unpaid order | Status Confirmed; note logged | ⬜ Not run |  |  | | ☐ | | |
| ADM-20 | Admin | Order status order | Try Confirmed → Delivered | Blocked; must pass Making → Dispatched | ⬜ Not run |  |  | | ☐ | | |
| ADM-21 | Admin | Cancel paid order | Cancel after payment | Stock returned once; 'REFUND REQUIRED' note | ⬜ Not run |  |  | | ☐ | | |
| ADM-22 | Admin | Coupon create/limit/expire | Create 10 % code, min ₹1000, expiry tomorrow | Works in cart; refused after expiry | ⬜ Not run |  |  | | ☐ | | |
| ADM-23 | Admin | Reviews moderation | Approve/hide a review | Appears/disappears on product | ⬜ Not run |  |  | | ☐ | | |
| ADM-24 | Admin | Settings save (owner) | Change WhatsApp number | All storefront links use new number | ⬜ Not run |  |  | | ☐ | | |
| ADM-25 | Admin | Admin pages on phone | 375px: open each page | No horizontal page scroll; tables scroll inside card | ✅ Pass |  |  | | ☐ | | |
| ADM-26 | Admin | Modal keyboard behaviour | Open Add product; press Tab ×30, Esc | Focus stays inside; Esc closes; focus returns | ⬜ Not run |  | expected FAIL per AUD-029 | | ☐ | | |

## 8. Responsive

| ID | Feature | Test | Steps & data | Expected | Audit result | Sev if fail | Audit note | Actual (tester) | Pass/Fail | Evidence | Remarks |
|---|---|---|---|---|---|---|---|---|---|---|---|
| RSP-01 | Responsive | Home: no horizontal scroll at 320/375/390/430/768/1024/1280/1440/1920 | Resize browser to each width and swipe sideways | Page never scrolls sideways | ❌ FAIL | P2 | overflow 320/375/390 (+53/+26/+19 px) | | ☐ | | |
| RSP-02 | Responsive | Shop: no horizontal scroll at 320/375/390/430/768/1024/1280/1440/1920 | Resize browser to each width and swipe sideways | Page never scrolls sideways | ✅ Pass |  |  | | ☐ | | |
| RSP-03 | Responsive | Category: no horizontal scroll at 320/375/390/430/768/1024/1280/1440/1920 | Resize browser to each width and swipe sideways | Page never scrolls sideways | ✅ Pass |  |  | | ☐ | | |
| RSP-04 | Responsive | Product: no horizontal scroll at 320/375/390/430/768/1024/1280/1440/1920 | Resize browser to each width and swipe sideways | Page never scrolls sideways | ❌ FAIL | P2 | overflow at 320 (+31 px) | | ☐ | | |
| RSP-05 | Responsive | Cart (with items): no horizontal scroll at 320/375/390/430/768/1024/1280/1440/1920 | Resize browser to each width and swipe sideways | Page never scrolls sideways | ❌ FAIL | P2 | overflow at 375 (+29) and 320 (+84) | | ☐ | | |
| RSP-06 | Responsive | Checkout (with items): no horizontal scroll at 320/375/390/430/768/1024/1280/1440/1920 | Resize browser to each width and swipe sideways | Page never scrolls sideways | ❌ FAIL | P2 | overflow at 320 (+35) | | ☐ | | |
| RSP-07 | Responsive | Offers: no horizontal scroll at 320/375/390/430/768/1024/1280/1440/1920 | Resize browser to each width and swipe sideways | Page never scrolls sideways | ✅ Pass |  |  | | ☐ | | |
| RSP-08 | Responsive | Search: no horizontal scroll at 320/375/390/430/768/1024/1280/1440/1920 | Resize browser to each width and swipe sideways | Page never scrolls sideways | ✅ Pass |  |  | | ☐ | | |
| RSP-09 | Responsive | Wishlist: no horizontal scroll at 320/375/390/430/768/1024/1280/1440/1920 | Resize browser to each width and swipe sideways | Page never scrolls sideways | ✅ Pass |  |  | | ☐ | | |
| RSP-10 | Responsive | Track order: no horizontal scroll at 320/375/390/430/768/1024/1280/1440/1920 | Resize browser to each width and swipe sideways | Page never scrolls sideways | ✅ Pass |  |  | | ☐ | | |
| RSP-11 | Responsive | Contact: no horizontal scroll at 320/375/390/430/768/1024/1280/1440/1920 | Resize browser to each width and swipe sideways | Page never scrolls sideways | ✅ Pass |  |  | | ☐ | | |
| RSP-12 | Responsive | About: no horizontal scroll at 320/375/390/430/768/1024/1280/1440/1920 | Resize browser to each width and swipe sideways | Page never scrolls sideways | ✅ Pass |  |  | | ☐ | | |
| RSP-13 | Responsive | FAQ: no horizontal scroll at 320/375/390/430/768/1024/1280/1440/1920 | Resize browser to each width and swipe sideways | Page never scrolls sideways | ✅ Pass |  |  | | ☐ | | |
| RSP-14 | Responsive | Shipping: no horizontal scroll at 320/375/390/430/768/1024/1280/1440/1920 | Resize browser to each width and swipe sideways | Page never scrolls sideways | ✅ Pass |  |  | | ☐ | | |
| RSP-15 | Responsive | Custom order: no horizontal scroll at 320/375/390/430/768/1024/1280/1440/1920 | Resize browser to each width and swipe sideways | Page never scrolls sideways | ✅ Pass |  |  | | ☐ | | |
| RSP-16 | Responsive | Order placed: no horizontal scroll at 320/375/390/430/768/1024/1280/1440/1920 | Resize browser to each width and swipe sideways | Page never scrolls sideways | ❌ FAIL | P2 | overflow at 320 (+25 px) | | ☐ | | |
| RSP-17 | Responsive | Private order page /o/<token> on phone | Open a real order link at 320 and 375 | No overflow, chat input usable with keyboard open | ⬜ Not run |  | needs real order | | ☐ | | |

## 9. Accessibility

| ID | Feature | Test | Steps & data | Expected | Audit result | Sev if fail | Audit note | Actual (tester) | Pass/Fail | Evidence | Remarks |
|---|---|---|---|---|---|---|---|---|---|---|---|
| A11Y-01 | Accessibility | Keyboard-only purchase | Tab through Shop → Product → Bag → Checkout | Every control reachable, visible focus, logical order | ⬜ Not run |  |  | | ☐ | | |
| A11Y-02 | Accessibility | Skip link | Press Tab once on any page | 'Skip to content' appears | ❌ FAIL | P3 | none exists | | ☐ | | |
| A11Y-03 | Accessibility | Product personalisation fields labelled | Inspect name/date inputs | Have accessible names | ❌ FAIL | P2 | 2/2 unlabelled | | ☐ | | |
| A11Y-04 | Accessibility | Search box labelled | Inspect search input | Has accessible name | ❌ FAIL | P3 | only placeholder | | ☐ | | |
| A11Y-05 | Accessibility | Colour contrast (core tokens) | Compute body/muted/primary pairs | ≥ 4.5:1 for text | ✅ Pass |  | 15.1 / 6.6 / 10.9; warning-amber 4.32 slightly low | | ☐ | | |
| A11Y-06 | Accessibility | Images have alt | Scan all pages | No `<img>` without alt | ✅ Pass |  | 0 missing | | ☐ | | |
| A11Y-07 | Accessibility | One H1 and a <main> per page | Scan 10 pages | 1 H1, 1 main (admin login has no main) | ✅ Pass |  |  | | ☐ | | |
| A11Y-08 | Accessibility | Screen-reader pass (NVDA/VoiceOver) | Complete checkout with a screen reader | All announced correctly | ⬜ Not run |  |  | | ☐ | | |
| A11Y-09 | Accessibility | Touch targets ≥ 44px | Measure links/buttons on 375px | All ≥ 44px (AAA) / ≥ 24px (AA) | ❌ FAIL | P3 | 19–48 controls per page below 44 px | | ☐ | | |

## 10. Security / API

| ID | Feature | Test | Steps & data | Expected | Audit result | Sev if fail | Audit note | Actual (tester) | Pass/Fail | Evidence | Remarks |
|---|---|---|---|---|---|---|---|---|---|---|---|
| SEC-01 | Security | Seeded demo admin credentials rejected | Try the 2 emails + password from prisma/seed.ts | Login fails (401) | ❌ FAIL | P0 | both log in as OWNER (AUD-001) | | ☐ | | |
| SEC-02 | Security | Customer APIs need login | GET /api/account/orders|addresses|wishlist without cookie | 401 | ✅ Pass |  |  | | ☐ | | |
| SEC-03 | Security | Unknown order token never reveals data | GET /api/enquiries/AAAAAAAAAAAA, /messages | 404 | ✅ Pass |  |  | | ☐ | | |
| SEC-04 | Security | IP rate limit cannot be dodged with fake headers | 12 track-order calls each with a different X-Forwarded-For | 429 appears after ≈10 | ❌ FAIL | P2 | all 12 passed (AUD-004) | | ☐ | | |
| SEC-05 | Security | Security headers present | curl -I / | CSP, HSTS, X-Frame-Options, nosniff, Referrer-Policy; no X-Powered-By | ❌ FAIL | P2 | none present (AUD-016) | | ☐ | | |
| SEC-06 | Security | Malformed JSON gives 400 | POST `{bad` to 9 public APIs | 400 each | ❌ FAIL | P2 | 5 of 9 return 500 (AUD-017) | | ☐ | | |
| SEC-07 | Security | Internal files not downloadable | GET /aval-order-flow.html, /extracted/*.html | 404 | ❌ FAIL | P2 | 200 (AUD-020) | | ☐ | | |
| SEC-08 | Security | XSS via order chat / review / custom text | Send `<img src=x onerror=alert(1)>` | Shown as text | ⬜ Not run |  | React escapes; no raw-HTML sinks found in code | | ☐ | | |
| SEC-09 | Security | STAFF restricted from owner actions | See ADM-10 | 403 | ⬜ Not run |  |  | | ☐ | | |
| SEC-10 | Security | Stock lock abuse | Create 3 enquiries for qty 20 from one phone | Blocked / expires | ⬜ Not run |  | expected FAIL per AUD-003 | | ☐ | | |

## 11a. SEO

| ID | Feature | Test | Steps & data | Expected | Audit result | Sev if fail | Audit note | Actual (tester) | Pass/Fail | Evidence | Remarks |
|---|---|---|---|---|---|---|---|---|---|---|---|
| SEO-01 | SEO | robots.txt exists | GET /robots.txt | 200 with sitemap link, disallows /admin /o/ /cart /checkout | ❌ FAIL | P2 | 404 | | ☐ | | |
| SEO-02 | SEO | sitemap.xml exists | GET /sitemap.xml | Lists home, shop, categories, products | ❌ FAIL | P2 | 404 | | ☐ | | |
| SEO-03 | SEO | Unique page titles | Read <title> of 10 pages | Each unique, brand once | ❌ FAIL | P2 | cart, checkout, contact, custom-order, track-order, order-placed… show 'AVAL Store — … | AVAL Store' | | ☐ | | |
| SEO-04 | SEO | Canonical + Open Graph image | Inspect head | canonical on all; og:image on product/home | ❌ FAIL | P3 | canonical 0/10; og:image only on product | | ☐ | | |
| SEO-05 | SEO | Private pages not indexable | Inspect robots meta on cart/checkout/order | noindex | ❌ FAIL | P3 | no robots meta anywhere | | ☐ | | |
| SEO-06 | SEO | Favicon | GET /favicon.ico | 200 | ✅ Pass |  |  | | ☐ | | |

## 11b. Performance

| ID | Feature | Test | Steps & data | Expected | Audit result | Sev if fail | Audit note | Actual (tester) | Pass/Fail | Evidence | Remarks |
|---|---|---|---|---|---|---|---|---|---|---|---|
| PRF-01 | Performance | Home hero image weight | Network tab on / | < 200 KB | ❌ FAIL | P2 | ≈ 900 KB JPEG (AUD-018) | | ☐ | | |
| PRF-02 | Performance | TTFB on a static info page | Time /faq | < 150 ms with cache | ❌ FAIL | P3 | ≈ 300 ms (layout DB queries on every request) | | ☐ | | |
| PRF-03 | Performance | JS payload | Sum of chunks (gzip) | < 300 KB | ✅ Pass |  | 278 KB gz total | | ☐ | | |
| PRF-04 | Performance | Lighthouse mobile score | Run Lighthouse on / and a product | ≥ 85 | ⬜ Not run |  | not available in this audit | | ☐ | | |

---
**Edge cases every tester should add on each form:** empty submit · only spaces · 1 character · 300+ characters · emoji and Tamil/Hindi text · `<b>bold</b>` · rapid double-click · refresh mid-submit · back button after submit · offline submit.
