# Audit report — Sukhameva POS

Three audits so far. Newest first.

- [Third audit — v2.2.0 stock flows (6 Dec 2026)](#third-audit--v220-stock-flows-6-dec-2026): new packing / returns / sorting features checked; 3 issues found and fixed while building.

- [Second audit — v2.1.0 (5 Dec 2026)](#second-audit--v210-5-dec-2026): 32 bugs fixed, 8 gaps closed, new test suite with random invariants.
- [First audit — v2.0.0 (4 Dec 2026)](#first-audit--v200-4-dec-2026): 30 bugs fixed.

# Third audit — v2.2.0 stock flows (6 Dec 2026)

**Asked by the owner:** check whether packets of many sizes, returns (stock, galla, expiry) and broken / powder / dust losses exist;
design them properly, build, test, audit, document; plus a handoff pack and code-change history.

## What existed and what was missing (checked before building)
| Need | Before v2.2 | Gap → built |
|---|---|---|
| 50 kg loose → 200 / 250 / 300 / 500 g / 1 kg packets + loose | One packet item per size made by hand, "Make packets" one size at a time | Packing window for all sizes, "+ size", packing loss, all labels at once; Open packets |
| Returned goods → stock, galla, expiry | Return from a bill: stock back, cash / less udhaar | Damaged items were going back into sellable stock; UPI refunds lowered the galla; no expiry; no return without bill; no return to supplier → all built |
| Broken pieces, powder, dust | Only "wastage" | Sort / grade into by-product items, dust as loss, Count stock, Loss & sorting report |

## How it was checked
1. Design first (docs/design/v2.2-stock-flows.md), then the owner's three stories as an automated test (`tests/stockflow.test.js`, 45 checks)
   with the exact numbers (50 kg kaju → 130 packets + 5.95 kg loose; refund ₹420 by UPI with the galla unchanged; 50 kg akhrot → 48 sold,
   1.5 kg broken / powder, 0.5 kg loss = 1 %, ₹490).
2. The random test now also packs, opens packets, sorts, counts stock, returns damaged / by UPI / without bill / to the supplier.
   4 extra runs × 500 steps (≈ 960 bills, 390 returns): all 12 rules held, incl. 2 new ones: every damaged return has its loss move;
   packing / opening / sorting never change the total kg.
3. All earlier suites re-run (e2e, audit, native, barcode, smtp, sync Node / PHP).
4. Screens looked at in screenshots (packing window, return window, loss report).

## Findings while building (all fixed)
| # | Sev. | Problem | Fix |
|---|---|---|---|
| C-1 | Medium | Loss % was first counted on what was *sold*: kaju packed into packets but not sold yet showed **68.8 % loss** (real: 1.4 %). | Loss % = waste ÷ bought in the period (÷ sold + waste + broken/powder when nothing was bought). |
| C-2 | Low | "Sort" was offered on broken pieces / powder themselves (would make "Broken Broken"). | Only on first-quality loose items. |
| C-3 | Low | CI: Linux app build failed (electron-builder needs `homepage`). | Added. Windows / Mac / Android / iOS were already building. |

## Checked and fine
- Galla: cash refunds lower the cash in drawer, UPI refunds do not; supplier returns do not touch the galla (credit note).
- Stock: damaged return = +qty (return) and −qty (loss) → sellable stock unchanged, loss valued at buy price in profit and wastage.
- Gift boxes made at sale time: a damaged return writes off the items inside.
- Cancel a bill → its returns and their loss moves go too (no orphan loss).
- Sync: all new data are normal records (stock moves, products, returns) — no server change, older apps ignore unknown fields.
- Old returns (before 2.2) have no condition → treated as "good", as before.

## Known limits (new)
- No lot / batch tracking: expiry and cost are per stock-in or per return, not per lot; FIFO is on the roadmap.
- If two counters add the same packet size at the same moment, two items of that size can appear (rename / hide one).
- Return to supplier records a credit note only; if the supplier pays cash back, enter it as a supplier payment with a minus note
  (or simply reduce the next payment).
- By-products take the loose item's buy price at the time of sorting.

## Evidence (last run)
```
i18n.check   PASS — 508 words × en / gu / hi
e2e          PASS — 95 checks
audit        PASS — 57 checks  (+ 4 random runs × 500 steps with the new flows)
stockflow    PASS — 45 checks
native       PASS — 23 checks
barcode      PASS — 12 checks
smtp         PASS — 24 checks
sync (Node)  PASS — 25 checks
sync (PHP)   PASS — 23 checks
```

---

# Second audit — v2.1.0 (5 Dec 2026)

**Asked by the owner:** "check everything that was done once more, find gaps and bugs, fix them."
**Scope:** everything again — all 13 POS modules, both sync servers, the email sender, the desktop app, the mobile wrapper,
tests, CI and documents.

## How the audit was done
1. Every file was read again line by line, this time also looking at **what happens over time**: data from older versions,
   two counters, two windows on one PC, a big shop after years, a failing email, Excel files coming back.
2. Every finding got a fix **and** a check in the new suite `tests/audit.test.js` (57 checks), or in the existing suites.
3. **Random testing:** the new suite makes 160 random bills (loose, packets, weight labels, discounts, cash / UPI / card /
   udhaar / split), partial and full returns, udhaar payments, stock moves and cancels, then checks 10 rules that must
   always hold (below). During the audit it also ran 4 × 500 steps with other seeds (≈ 1,000 bills, 355 returns): all rules held.
4. The new tests found 2 more bugs themselves (B-11, B-28).

## Result
| | Before | After |
|---|---|---|
| Automated checks | 181 | **259** checks + 454 words × 3 languages |
| Test suites | 7 | **8** (new: `audit`) |
| Known open bugs | 32 found below | **0** |

## Findings and fixes
**High** = wrong money / data, or a feature fails for many users · **Medium** = wrong or confusing in some cases · **Low** = polish, hardening.

| # | Sev. | Where | Problem | Fix | Checked by |
|---|---|---|---|---|---|
| B-1 | High | `bills.js` return | A bill with two lines of the same item at the same rate (two weighed bags from weight labels): after returning bag 1, **bag 2 could not be returned**. | Returns are matched to the bill's lines in order (`returnLeft`). | audit: two weighed bags |
| B-2 | High | `bills.js` return | Several part-returns of a discounted bill could give back ₹1–2 **more than the bill** (each was rounded up on its own). | Never more than what is left of the bill; when everything left comes back, exactly what is left (`refundLeft`). | audit: 3 returns of ₹383 bill = ₹383; random rule "refund ≤ bill" |
| B-3 | High | `bills.js` cancel | Cancelling an **old** bill changed that old day's sale and galla (already counted at day close) while the money went back today. | Only today's bills can be cancelled. Old bills: Return items → **Return everything** (money back today). | audit: no cancel on yesterday's bill, also not by a stale button |
| B-4 | High | `settings.js` PIN | A PIN typed with a Gujarati / Hindi keyboard (૧૨૩૪) was saved **empty or partial** — the owner lock did not work. | Indian digits converted before saving. | audit: ૧૨૩૪ saved as 1234, unlocks |
| B-5 | High | all number boxes | The browser's number boxes **refuse Gujarati / Hindi digits**: price, stock, stock-in rate, label weight, old udhaar, day-close count, return quantity, rates, order list, SMTP port stayed empty → saved as 0. | Text boxes with a number keyboard (`inputmode`), read with `num()`. | audit: price ૯૫૦, cost ७००, return ૨૫૦ g |
| B-6 | Medium | `print.js` | Split payment (UPI + cash): the printed bill did not show **cash given / give back**. | Change = cash given − cash part of the bill. | audit: UPI 600 + cash 500 → give back ₹100 |
| B-7 | Medium | `sell.js` | An "Udhaar" bill paid in full at once was saved as udhaar (showed under the Udhaar filter). | Saved as a cash bill. | audit |
| B-8 | Medium | `stock.js` item form | Saving an item set its stock back to the number shown when the form opened: a **sale synced from another counter meanwhile was undone**; an empty box set stock to 0. | Stock is corrected only when the user changed the number. | audit: 3 checks |
| B-9 | Medium | `ui.js` scanner | An item whose own barcode looks like a weight label (starts 28 / scale prefix) was read as a weight label → wrong item. | The item's own barcode always wins. | audit |
| B-10 | Medium | weight labels | PLU with letters or > 5 digits, or a packet > 99.999 kg, printed an **invalid barcode** that no scanner reads. | PLU checked when saving (1–99999); labels refuse with a clear message; weight held at 99999 g. | audit: 4 checks |
| B-11 | Medium | `ui.js` scanner | Number + Enter + a tap + number within 50 ms joined into one fake "barcode" ("New barcode" window). *Found by the new tests.* | Enter, any other key or a tap ends a code; Shift does not (scanners use it for capital letters). | audit (expense flow) |
| B-12 | Medium | expenses | **Every** expense was taken out of the galla, also rent / salary paid from the bank → day close showed "short". | Expense "paid from": Galla cash (default) or Bank / UPI; only galla cash lowers the drawer. Report shows both. | audit: rent from bank, tea from galla |
| B-13 | Medium | sync | A big shop (years of bills) or a restored backup sent everything in **one request** — over the server limit (Node 60 MB, PHP hosting often 8 MB) → sync failed every time. | Up to 1000 records per request, up to 3000 per answer (`max` / `more`) on both servers; old devices still work. | sync: 25 records in 3 parts; 2300 up and down in parts |
| B-14 | Medium | two windows | The POS opened twice on one PC (two tabs / windows) kept **two copies in memory**: same bill numbers, wrong stock, settings overwritten. | One window at a time: the second one waits ("Use here" moves the POS); the old one stops and never writes again. | audit: 5 checks |
| B-15 | Medium | email outbox | A failing email was retried **every minute forever** (and used up the server's hourly limit); no way to remove it. | Waits 2, 4, 8 … 60 minutes; Settings → Email lists the outbox with Delete and Send now. Servers count only real send attempts. | audit |
| B-16 | Medium | `report.js` | Closing the day emailed the report, then the daily automatic email sent it **again**. | One report email per day. | native: daily mail once |
| B-17 | Medium | PHP `email.php` | No hourly email limit (Node had one); a bare "250" reply line made the PHP mailer hang 30 s. | 30 emails per shop per hour (SQLite); reply reading fixed. | smtp: 31st refused, other shop still sends |
| B-18 | Low | `smtp.js` | A long Gujarati / Hindi subject became one ~800-character header line (some servers refuse it); a Gujarati sender name hid the address. | Subject folded into short encoded words; only the name is encoded; a new line can never add a header. | smtp: 4 header checks |
| B-19 | Low | desktop app | Bills and barcode labels went to the **same printer**; silent label printing used the bill paper. | Settings → Printer: **bill printer** and **label printer**; label paper size sent to the printer; labels print silently only on a chosen label printer. | native: 3 checks |
| B-20 | Low | sync | Two counters without a counter code print the same bill numbers, and nothing said so. | Counter code also in Sync settings; a warning when a bill number appears twice. | sync |
| B-21 | Low | search | Phone typed in Gujarati digits, or saved with +91 / spaces, was not found (khata, customer picker, items). | Digits normalised everywhere (`normQ`, `digitsOnly`). | audit |
| B-22 | Low | WhatsApp | Numbers with Gujarati digits or a leading 0 opened WhatsApp without the number. | `waPhone()`: → 91XXXXXXXXXX. | audit: 3 formats |
| B-23 | Low | day close | Minus note counts and a minus "keep for tomorrow" were accepted. | Treated as 0. | audit |
| B-24 | Low | report | Custom dates picked the wrong way round showed nothing. | Swapped automatically. | audit |
| B-25 | Low | settings | Email address not checked → reports waited forever for a wrong address. | Checked before saving. | audit |
| B-26 | Low | restore / delete all | The open bill (items of the old data) stayed after a restore or "delete all". | Cleared. | code review |
| B-27 | Low | restore | Restoring another PC's backup took that PC's printer names. | Printer choice stays per PC. | code review |
| B-28 | Low | `sell.js` | Redrawing the cart while another screen was open crashed. *Found by the new tests.* | Guarded. | audit (no JS errors) |
| B-29 | Low | `core.js` | Tiny minus amounts showed as "-₹0". | Fixed. | audit |
| B-30 | Low | item form | "Low stock alert" showed `undefined` for items without that value. | Shows 0. | code review |
| B-31 | Low | keyboard | Tab could move behind an open dialog. | Tab stays inside the dialog. | audit: 25 Tabs |
| B-32 | Low | PHP | `email.php` could create the data folder without its "deny web access" file. | Adds it, like `sync.php`. | code review |

## Gaps closed (new in 2.1.0)
| # | What | Why |
|---|---|---|
| G-1 | **Supplier ledger**: tap a supplier → every purchase and payment with running balance; delete a wrong payment (PIN). | Owner could see only totals, not which payment was missing. |
| G-2 | **Day close history** in Report (any period): expected, counted, difference, kept for tomorrow — per counter. | Short / extra cash over a week was invisible. |
| G-3 | **Excel**: download / bring back items and customers (CSV that opens in Excel). Matching by barcode / name / phone; empty cell = no change; barcodes and phones kept as text; Excel's broken long numbers (2.9E+12) ignored. Also gives the **udhaar list in Excel**. | Typing 100+ items one by one at setup; accountant wants the udhaar list. |
| G-4 | **Slow / Bluetooth scanners**: 8–14 digits + Enter with no box selected, or in the search box, are a scan. | Cheap and wireless scanners type too slowly for the fast-scan check. |
| G-5 | **Expense paid from** galla / bank (B-12). | |
| G-6 | **Printer choice** in the desktop app (B-19). | |
| G-7 | **Email outbox** list in Settings (B-15). | |
| G-8 | **One window** rule (B-14). | |

## Rules checked over random activity (all hold)
1. bill total = subtotal − discount + round-off · 2. udhaar part = total − paid · 3. paid = cash + UPI + card ·
4. subtotal = sum of lines · 5. refunds of a bill ≤ the bill · 6. returned quantity ≤ sold quantity ·
7. stock = independent recount · 8. udhaar = independent recount · 9. cash + UPI + card + udhaar given = total sale ·
10. no bill number twice.

## Upgrade from v1.0 data (checked)
A database made by v1.0 (version 1, no day-close store, bills without split payments) opens in v2.1 without the setup wizard,
in its language, with the day-close store added; bills, udhaar, report totals and the reprinted change are correct.

## Not verified (needs real hardware / accounts)
- Everything listed under the first audit below (real devices, scanner, printers, scale, real Gmail).
- The desktop printer choice on real printers (Electron's documented `deviceName` / `pageSize`; tested with a fake bridge).
- Opening and saving the CSV in real Excel (tested with the format Excel writes, `="…"` text cells as Microsoft documents).

## Known limits (updated)
- Email reports and Excel column headings are in English (screens and bills are in 3 languages).
- **Android app: no spoken amounts** — Android's WebView has no speech engine for web pages (works in the browser and desktop app).
- Node sync server rewrites the shop's JSON file on every sync: fine for a shop; very large multi-year data is better on the PHP (SQLite) server.
- Two windows on one PC: the second waits (by design). Two *browsers* (Edge and Chrome) are two separate POS data stores.
- The rest is unchanged (see first audit): data in memory per device, newest edit wins, no encryption at rest, GST-inclusive prices.

## Evidence (last run)
```
i18n.check   PASS — 454 words × en / gu / hi
e2e          PASS — 95 checks
audit        PASS — 57 checks   (+ 4 extra random runs × 500 steps during the audit)
native       PASS — 23 checks
barcode      PASS — 12 checks
smtp         PASS — 24 checks
sync (Node)  PASS — 25 checks
sync (PHP)   PASS — 23 checks
```

---

# First audit — v2.0.0 (4 Dec 2026)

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
- PHP server: no hourly email limit (Node server has one). *Fixed in 2.1.0 (B-17).*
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
