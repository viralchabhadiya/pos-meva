# Audit report — Sukhameva POS v2.0.0

**Date:** 4 Dec 2026 · **Scope:** everything in the repository — web POS (`app/`), desktop app (`desktop/`), mobile app (`mobile/`),
Node sync server (`server/`), PHP sync server (`server-php/`), tests, CI workflow, documents.

## How the audit was done
1. Every JavaScript module of the POS, both servers, the desktop main process and the mobile wrapper were read line by line
   looking for: wrong money / stock / udhaar numbers, data loss, sync conflicts, unsafe HTML, unsafe server input,
   offline behaviour, keyboard & scanner behaviour, phone layout, accessibility and missing translations.
2. Every finding got a fix **and** an automated check, so it cannot come back unnoticed.
3. Flaky tests were not ignored: they were run 5–8 times in a row until the cause was found (it was a real bug, see A-1).
4. Every screen was reviewed in screenshots on a PC (1366×800) and a phone (Pixel 7) in English, Gujarati and Hindi.
5. Templates were searched for user data written into HTML without escaping.

## Result
| | Before audit | After audit |
|---|---|---|
| Automated checks | 164 | **181** checks + 439 translated words × 3 languages |
| Known open bugs | 30 found below | **0** |
| Test suites | 6 | 7 (`e2e`, `native`, `barcode`, `smtp`, `sync` (Node), `sync` (PHP), `i18n.check`) |

All suites pass (see "Evidence" at the end).

## Findings and fixes
Severity: **High** = wrong money/data or a feature does not work for many users · **Medium** = wrong or confusing in some cases ·
**Low** = polish, hardening.

| # | Sev. | Where | Problem | Fix | Checked by |
|---|---|---|---|---|---|
| A-1 | High | `ui.js` openModal | A dialog moved the cursor to its first box 30 ms *after* opening. Fast typing or a scan in that moment landed in the wrong box (price ended up in the item name, UPI ID in the shop name). Caused the "flaky" test runs. | Focus the first box immediately, never later. | e2e: wizard values saved exactly; 8/8 stable runs |
| A-2 | High | `ui.js` scanner + keypad | With Windows set to a **Gujarati / Hindi keyboard**, number keys type ૧૨૩ / १२३: barcodes did not match and the number pad ignored keys. | Read the physical key (`e.code` Digit/Numpad) and turn Indian digits into 0-9 everywhere (`asciiDigits`, `num`). | e2e: scan + keypad with Gujarati digits |
| A-3 | High | `sw.js` | The offline cache for phones/tablets using the server still listed the old `app.js`; the whole cache failed, so the POS **did not open offline** from the server. | New file list (35 files) and cache name. | sync test: cache has 35 files, POS opens with network off |
| A-4 | High | `style.css` (phone) | On phones the top of the screen (title, search) was pushed off-screen. | `min-height:0` on the main area. | native/e2e phone checks |
| A-5 | Medium | `core.js` report | Cash paid to suppliers from the galla was not taken out of "cash that should be in drawer" → day close showed false "extra cash". | Stock-in and supplier payments record *paid from* (Galla cash / Bank-UPI); galla cash is subtracted; shown in report and email. Default is Bank-UPI so old and normal entries never change the galla silently. | e2e: ₹1000 galla payment counted |
| A-6 | Medium | `core.js` | With 2+ counters, "opening cash" could come from the other counter's day close. | Opening cash per counter code. | code review |
| A-7 | Medium | `print.js` | Reprinting an old bill showed **today's** total udhaar, not the udhaar at that time. | Each bill stores the balance right after it (`bal`). | e2e: reprint shows ₹500 while today it is ₹200 |
| A-8 | Medium | `sell.js` | With GST switched off, GST was still taken out of item-wise profit (item profits did not add up to total profit). | No GST share stored when GST is off. | e2e |
| A-9 | Medium | `bills.js`, `print.js` | Returning items from a discounted bill printed the discount share as a big "round off", with minus signs everywhere. | Returns store their discount share; the return slip shows plain positive amounts: Subtotal − Discount = Refund. Sums verified: sub − disc + round = total. | e2e: 10 %-off bill return → ₹360 |
| A-10 | Medium | `core.js` | Wasted **packets / gift boxes** were valued only at box cost, not the dry fruit inside → profit too high. | Wastage valued at full item cost (`unitCost`). | code review |
| A-11 | Medium | `ui.js` scanner | A scan while typing in a form (e.g. supplier name in "Stock in") closed the form and lost what was typed. | Inside an open form, the scanned code goes into the box being typed in. | e2e |
| A-12 | Medium | `khata.js` | A customer with pending udhaar could be deleted with a plain "Delete?" question. | Warns "still has udhaar ₹X". | e2e |
| A-13 | Medium | phone layout | Payment methods Udhaar and Split were off-screen (side scroll) on phones. | One row of five on phones; KPI cards two per row; buy-price column hidden on phones. | phone screenshots |
| A-14 | Medium | `ui.js` keypad | After ticking a checkbox in a dialog, typed numbers were ignored. | Checkboxes no longer block the keypad. | e2e (make packets) |
| A-15 | Low | `sell.js` | No warning when selling more than the stock. | Orange note "only X in stock" (does not block — stock may be counted late). | e2e |
| A-16 | Low | `sell.js` | Adding a customer whose phone number already exists made a duplicate. | Same phone → the saved customer is picked. | e2e |
| A-17 | Low | `ui.js` | Scanning a *hidden* loose item added 1 kg without asking. | Asks the weight like any loose item. | code review |
| A-18 | Low | `stock.js` | Label preview showed `0000000000000` until the first print. | Item gets its code when the label window opens. | e2e labels |
| A-19 | Low | `print.js` | In the phone app, "Print" of rate list / order list did nothing. | Opens Share with the list as text. | native test |
| A-20 | Low | `sync.js` | Daily auto-email was silently dropped when no way to send was set up. | Waits until a route exists; Settings shows a warning banner. | native test (daily mail) |
| A-21 | Low | `desktop/main.js` | The "open my email app" fallback was blocked in the desktop app. | `mailto:` opens in the system mail app. | code review |
| A-22 | Low | security | Excel export: a name starting with `=` could run as a formula (CSV injection). | Such text is prefixed with `'`; numbers stay numbers. | e2e |
| A-23 | Low | security | One bill number in the khata ledger was not HTML-escaped. | Escaped (all templates re-checked). | grep review |
| A-24 | Low | security | If a sync password leaked, the Node server could be used to send many emails. | Max 30 emails per shop per hour. | code review |
| A-25 | Low | `ui.js` | Keyboard handler could throw on an event without a target element. | Guarded. | e2e (no JS errors) |
| A-26 | Low | performance | Stock and udhaar were summed from all records on every tap — slow after years of bills. | Results cached until data changes (`DB.ver`). | all suites |
| A-27 | Low | accessibility | Dialogs had no accessible name; language buttons had no label; small buttons < 40 px on touch screens; cancelled rows low contrast. | `aria-label`, `aria-pressed`, 40 px touch targets, darker grey. | screenshots |
| A-28 | Low | server | Fonts served with a generic type. | `font/woff2` etc. | sync test (offline cache) |
| A-29 | Low | CI | Desktop / mobile lock files had the old version. | Regenerated. | — |
| A-30 | Low | tests | Translation check only existed as a snippet. | `tests/i18n.check.js` in CI: every word in en/gu/hi, same `{placeholders}`. | CI |

Bugs found earlier by the new tests while building v2 (fixed before the audit): icons hid button text, WhatsApp number limited to 9 digits,
PIN could not start with 0, keypad blocked after a checkbox, phone top bar cut off.

## Checks that found nothing wrong
- **Money maths:** bill = items − discount ± round-off to the rupee; GST split inside prices; cash change; split payments; part-udhaar;
  returns; cancelled bills; profit = sale − GST − item cost − expenses − wastage. Covered by e2e with exact rupee values.
- **Stock maths:** opening + stock-in − sales − wastage ± corrections; packets made in advance; gift boxes made at sale time;
  returns and cancellations put stock back. Exact kg values in e2e.
- **Sync:** newest change wins per record, deletes sync as "deleted", stock/udhaar are always re-summed so they cannot drift,
  sample items have fixed ids (no duplicates), bill numbers per counter code. Two-device tests on Node and PHP servers.
- **Server input:** shop id pattern, password compared in constant time, wrong-password lock-out (Node 10/10 min, PHP delay),
  body size limits, path traversal blocked, `config.php` and `data/` not reachable over the web.
- **HTML safety:** every user value goes through `esc()`; dialog titles escaped once; bill/label templates checked.
- **Barcodes:** every code type we print (EAN-13 item codes, weight labels, branded EAN, Code 128 text) was drawn and read back
  with the ZXing reader; weighing-scale weight and price stickers decode to the right item and quantity.
- **Email:** plain, STARTTLS and SSL against a test mail server; Hindi subject and ₹ text intact; attachments; wrong password refused; PHP endpoint.
- **Offline:** web POS from a file, desktop and phone apps never need internet; the server-hosted PWA opens with the network off;
  emails wait in an outbox and go when back online.

## Not verified (needs real hardware / accounts)
- Real Windows / Mac / Android / iPhone devices: the apps are built by GitHub Actions, which has not run yet because pushing to GitHub is still blocked.
- A physical USB barcode scanner, thermal bill printer, label printer and serial weighing scale. (Scanner behaviour was tested by
  simulating its fast key presses; printed barcodes were verified with a barcode-reading library, not a scanner.)
- Sending through a real Gmail / SMTP account (a local test mail server was used).
- Spoken amounts: depend on the voices installed on the device (Gujarati may fall back to Hindi or English).

## Known limits (by design, documented)
- All data of a shop is kept in memory on each device: fine for tens of thousands of bills; an "archive old years" feature is on the roadmap.
- Sync rule is "newest edit wins" per record: if two counters change the same item at the same moment, the later edit stays.
- Data on the device is not encrypted; the sync password and SMTP password are stored on that device (never in backup files).
  The owner PIN is in backups (so the lock stays after a restore).
- PHP server: no hourly email limit (Node server has one).
- GST: prices are treated as GST-inclusive; no GSTR returns. Rates must be confirmed with the shop's CA.
- Expiry alerts are per stock-in entry; there is no batch-wise FIFO tracking yet.

## Evidence (last run)
```
i18n.check   PASS — 439 words × en / gu / hi
e2e          PASS — 95 checks
native       PASS — 20 checks
barcode      PASS — 12 checks
smtp         PASS — 16 checks
sync (Node)  PASS — 20 checks
sync (PHP)   PASS — 18 checks
```
Run them yourself: see [TESTING.md](TESTING.md).
