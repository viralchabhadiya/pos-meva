# Project memory — Sukhameva POS

Read this first before changing anything.

## What this is
Offline-first POS for small **dry fruit (sukha meva) shops** in India (Gujarat). Users have little English and little
computer experience. The owner asked for software that **looks like professional standard software** but stays
**very simple**: picture + one word + fixed colour on every button, number pads, no typing where a tap works.
Languages: English (default), Gujarati, Hindi — every visible word goes through `t('key')`.

## Rules (decided with the owner — keep them)
1. **No build step, no frameworks, no npm packages in the POS.** `app/index.html` loads `lib/*.js`, `i18n.js`, then `js/*.js` in order.
   It must work by double-clicking `index.html` (file://) and fully offline. Fonts and icons are bundled.
2. **Servers are optional, zero-dependency:** `server/server.js` (+ `server/smtp.js`, Node 18+) and `server-php/api/{sync,email}.php`
   (PHP 7.4+, PDO SQLite) speak the same protocol — change both together.
3. **Apps wrap `app/`, never fork it.** `desktop/` (Electron) copies `../app` and `../server/smtp.js`; `mobile/` (Capacitor 9, Node 24)
   copies `../app`. Platform differences live only in `NATIVE` checks and `desktop/main.js` / `preload.js`. `mobile/android|ios` are generated in CI.
4. **Design system** in `app/style.css` + `docs/DESIGN.md`: neutral greys, brand teal, fixed payment colours, Lucide icons via `ic()`,
   no emoji in UI chrome (emoji only as item pictures). Every icon-only button needs `aria-label`.
5. Every new word → **all three** blocks of `app/i18n.js`; run `node tests/i18n.check.js`.
6. Never store running totals: **stock and udhaar are always summed** (`stockMap()`, `balances()`, cached by `DB.ver`).
   Change data only with `DB.put` / `DB.del` (soft delete, syncs). If you touch `DB.mem` directly, do `DB.ver++`.
7. A sale stores a **snapshot** (names, rate, cost, GST share, HSN, MRP, pack contents `cb`, customer balance `bal`).
   Every bill keeps `total = sub − disc + round`, `due = total − paid`. Returns are bills with negative numbers (`kind:'return'`, `ret`).
8. Owner-only actions go through `needPin()`: Report, Settings, cancel / return, edit / delete records, change rates.
9. User text in HTML always through `esc()`. CSV through `csvCell()`.
10. Before committing run all suites (see docs/TESTING.md); all must end with `RESULT: PASS`. Keep `APP_VERSION` (main.js),
    `CHANGELOG.md`, `sw.js` (file list + cache name) and desktop/mobile `package.json` versions in step.
11. Tech stack choice (owner said: pick the simplest): plain JS + Electron + Capacitor + Node/PHP. Laravel was dropped.
12. **Numbers typed by people go through `num()` / `digitsOnly()`** (Gujarati ૧૨૩ and Hindi १२३ digits). Never use `type="number"` inputs
    (they refuse those digits) — use a text input with `inputmode="decimal"` / `"numeric"`. Search with `normQ()` / `matchQ()`.
13. Returns can never exceed the bill (`returnLeft`, `refundLeft`); only today's bills can be cancelled. Keep the 10 rules in
    `tests/audit.test.js` (random bills) passing — they are the money / stock / udhaar equations of the whole POS.
14. One POS window per PC (`TAB` in main.js). A window that gave way must not write (`DB.write` checks `TAB.lost`).
15. Stock flows (v2.2): moves of one action share a `ref`; packing / opening / sorting keep the total kg; every loss is a `waste` move
    with a reason (valued at buy price); a damaged return is a return + a `waste` move (`ref` = return id). See docs/design/v2.2-stock-flows.md.
16. Every new feature: design doc in `docs/design/`, tests, AUDIT section, CHANGELOG, docs, training (3 languages), then
    `git add -A && node tools/code-history.js` before committing. `docs/HANDOFF.md` is the memory for a new Claude — keep it current.

## Code map
`js/core.js` data & all maths · `js/ui.js` shell, dialogs, number pad, PIN, **scanner capture**, keyboard · `js/print.js` bill / labels / lists ·
`js/sell.js` sell, cart, qty, customer, hold, payment · `js/bills.js` bills, returns, cancel · `js/stock.js` items, stock in/out, packets,
labels, suppliers & ledger, rate & order lists · `js/khata.js` · `js/excel.js` CSV read, Excel download / import · `js/stockflow.js` packing, open packets, sort, count, supplier return, loss · `js/expense.js` ·
`js/report.js` report, day-close history, CSV, email content, day close · `js/settings.js` settings, printers, outbox, backup/restore, setup wizard ·
`js/sync.js` sync in parts, email outbox with back-off, daily email · `js/main.js` start-up, one-window rule.
Details and data model: docs/TECHNICAL.md.

## Known limits
See docs/AUDIT.md ("Not verified" and "Known limits") and docs/ROADMAP.md.
