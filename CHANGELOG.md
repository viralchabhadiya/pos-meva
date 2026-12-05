# Changelog

All notable changes. Format: newest first. Versions follow `MAJOR.MINOR.PATCH`
(the number is also in `APP_VERSION` in `app/js/main.js` and in the Settings footer).

## [2.1.0] — 2026-12-05

Second full audit: everything checked again, 32 bugs fixed, 8 gaps closed (details: docs/AUDIT.md). Same data — v1 and v2 upgrade automatically.

### Fixed — money and data
- Returns: two weighed bags of the same item on one bill can both be returned; several part-returns never give back
  more than the bill; "Return everything" gives back exactly what is left.
- Old bills can no longer be cancelled (that changed an already counted day); use Return items → Return everything.
- Owner PIN typed with a Gujarati / Hindi keyboard was saved empty or wrong. Every number box now takes ૧૨૩ / १२३ digits.
- Split payment bill now prints cash given and change. An udhaar bill paid fully at once is saved as cash.
- Saving an item no longer undoes a sale that came from another counter meanwhile; an empty stock box changes nothing.
- Rent / salary paid from the bank no longer lowers the cash expected in the galla (expenses now have "paid from").
- An item's own barcode wins over a weight label that looks the same; weight labels with a bad PLU are refused, not printed unreadable.
- Number + Enter + tap + number typed very fast was taken as a barcode.
- Day close: minus counts not accepted; the daily report email is sent once (not again after the day close).

### Fixed — sync, email, apps
- Big shops / restored backups now sync in parts (was: one huge request, failed on the server limit).
- Opening the POS in two windows on one PC is prevented (it caused double bill numbers); "Use here" moves it.
- A failing email waits longer after each try (2 → 60 minutes) instead of every minute; outbox list with delete / send now.
- PHP server: 30 emails per shop per hour (like the Node server); mail reply reading fixed.
- Email headers: long Gujarati / Hindi subjects folded; sender name encoded; a new line can never add a header.
- WhatsApp and customer search work with Gujarati digits, +91, spaces and a leading 0.

### New
- **Supplier ledger**: every purchase and payment with running balance; delete a wrong payment (PIN).
- **Day close history** in Report.
- **Excel**: download / bring back items and customers (udhaar list to Excel, add many items or customers at once).
- **Slow / Bluetooth scanners** work (8–14 digits + Enter with no box selected, or in the search box).
- Desktop app: choose the **bill printer** and the **label printer** (labels get their own paper size).
- Counter code in Sync settings, and a warning when two counters print the same bill numbers.
- Tab key stays inside an open dialog.

### Tests
- New suite `tests/audit.test.js` (57 checks): every fix above, opening v1.0 data, one-window rule, and 10 rules checked over
  160 random bills / returns / payments. Sync tests: changes in parts. SMTP tests: headers, PHP hourly limit. 259 checks in total.

## [2.0.0] — 2026-12-04

A new, professional look and many shop features. Same data — older versions upgrade automatically.

### New look
- Complete redesign as standard business software: dark side menu, clean top bar, white cards, one brand colour,
  fixed payment colours (green cash, blue UPI, dark card, orange udhaar), SVG icons instead of emoji (docs/DESIGN.md).
- Bundled **Hind / Hind Vadodara** fonts for English, Hindi and Gujarati — same look on every PC, offline.
- Phone layout: menu at the bottom, sticky "N items · ₹total · View bill" bar, dialogs from the bottom.
- First-run **setup wizard**: language → shop details → printer → start.

### Billing
- New **payment screen**: tap the notes the customer gives (₹10…₹500, coins, Exact) and see the change; UPI QR; card;
  udhaar with part payment; **split payment** (cash + UPI + card, rest as udhaar).
- **Hold bill** and serve the next customer; resume later. The open bill also survives a power cut / closing the app.
- **Repeat last bill** for a regular customer.
- **Spoken total and change** in English / Gujarati / Hindi (can be turned off).
- MRP on items: bill shows MRP and "You saved ₹X".
- Warning (not blocking) when selling more than the stock.
- Keyboard: F2 sell screen, F4 cash payment.

### Barcodes & packing
- **USB barcode scanner works on every screen** without clicking anything; also with a Gujarati/Hindi keyboard layout.
  Unknown code → "make a new item with this code".
- **Weight labels**: pack loose dry fruit by hand, print a label with the weight inside the barcode; scanning adds the exact weight and price.
- **Weighing-scale stickers** (EAN-13 with PLU + weight or price) are read automatically (Settings → Barcode & scale).
- **Barcode label printing** (50×25, 38×25, 50×30, 75×50 mm) with shop name, item, weight/qty, price, MRP, packed and best-before dates.
- **Make packets**: turn loose stock into packets (loose goes down, packets go up), print their labels in one go.
- Packs can be "packed in advance" (own stock) or "made when sold" (gift boxes).

### Bills, stock, khata
- **Return items** from any bill (part or full; cash back or reduce udhaar), separate return numbers (R1, R2…).
- Bill filters: cash, UPI, card, udhaar, returns, cancelled.
- Item detail window with big action tiles; **change today's rates** for all items in one screen.
- **Rate list** (print / WhatsApp) and **order list** of low items (print / WhatsApp to supplier).
- Supplier payments record whether cash left the galla or was paid by bank/UPI.
- **Remind all** customers with udhaar on WhatsApp; warning before deleting a customer who still owes money.

### Report & cash
- New report with busy-hours / day-wise chart, money-by-method bars, item-wise profit, top customers, low stock.
- **Day close (galla count)**: count notes and coins, see expected cash, difference, cash kept for tomorrow (next day's opening cash).
- **Email reports**: day report with Excel files; daily automatic email; works offline (outbox, sends when back online).
  Desktop app sends itself (SMTP); browser/phone through the sync server (Node or PHP).

### Platform
- POS code split into modules (`app/js/`), barcode generator (`app/lib/barcode.js`), icon set (`app/lib/icons.js`).
- Node server: `/api/email` with SMTP (`server/smtp.js`, no packages); PHP: `api/email.php`.
- New data: `closings` (day close). New item fields: `mrp`, `plu`, `shelf`, `packMode`.
- Tests: e2e 95, desktop/mobile bridges 20, barcode read-back 12, email 16, sync Node 20 / PHP 18, translation check.
- Full code audit with 30 fixes — see docs/AUDIT.md.

## [1.1.0] — 2026-12-04

### Added
- **Apps for every device** from the same POS code:
  - Windows (installer + portable), Mac (dmg, Intel + Apple Silicon), Linux (AppImage, deb) with Electron (`desktop/`).
  - Android (APK) and iOS (Xcode project / unsigned IPA) with Capacitor 9 (`mobile/`), app icon and splash screen.
  - GitHub Actions workflow builds and tests everything; version tags publish a GitHub Release.
- Desktop app: **⚡ print directly** to the default printer (no print window), weighing-scale port auto-select,
  links open in the normal browser.
- Mobile app: Print / Backup / Excel open the **Share** menu (RawBT for Bluetooth thermal printers, Drive, WhatsApp).
- **PHP sync server** (`server-php/`) for normal cPanel hosting — one endpoint, SQLite, daily backup, wrong-password lock-out.
- Sync address may be a direct `…/sync.php` URL.
- PNG app icon (also for "Add to Home Screen").
- Tests now assert every result and exit with an error on failure: web (56 checks), desktop/mobile bridges (12),
  Node and PHP sync (15 each). New docs: APPS.md.

### Fixed
- WhatsApp phone number entry was limited to 9 digits; now 12 digits and keeps a leading 0.
- Owner PIN can start with 0 and be up to 8 digits.

## [1.0.0] — 2026-12-04

First release.

### Billing (🧾 Sell)
- Item tiles with picture, name in the chosen language, price per kg / per piece; category chips and search (name in any language or barcode).
- Quantity popup with big number pad: **by weight (grams)** or **by rupees** ("give ₹200 of kaju"), quick buttons 50 g … 5 kg, change rate for one bill.
- Barcode scanner support (scanner types code + Enter). Keyboard: digits, `.`, Backspace, Enter, Esc, F2 = Sell screen.
- Discount in ₹ or %, automatic round-off to the rupee.
- Payment: 💵 Cash (shows money to give back), 📱 UPI (QR with amount), 💳 Card, 📒 Udhaar (full or part payment, needs customer, credit-limit warning).
- Retail / wholesale customers: wholesale rate is used automatically.
- After save: Print, WhatsApp, New bill. Optional auto-print.
- Optional USB / serial weighing scale (Web Serial, Chrome/Edge).

### Bills (📜)
- Day-wise list, search, view, reprint, WhatsApp, cancel (stock comes back; owner PIN).

### Stock (📦)
- Items: names in 3 languages, category, kg or piece, sell / wholesale / buy price, GST %, HSN, barcode, emoji or photo, low-stock alert, hide.
- Stock is calculated from opening + maal aaya − sold − wastage (safe for sync).
- **Maal aaya** (stock in) with buy rate, supplier, paid now, expiry date. **Wastage** with reason (dried / damaged / insects / other).
- **Packs & gift boxes** made from other items (e.g. Kaju 250 g pack, Diwali box): selling them reduces the stock of the items inside; shows "can make N".
- Supplier khata (total maal, paid, pending, pay), expiry-near alerts, stock value, stock history.

### Khata (👥)
- Customers with phone, address, GSTIN, old udhaar, type (retail / wholesale), udhaar limit.
- Ledger with running balance, money received (cash / UPI), WhatsApp payment reminder.

### Expense (💸), Report (📊)
- One-tap expense boxes (rent, salary, light, transport, tea, packing, repair, other).
- Report for today / yesterday / 7 days / month / last month / any dates: total sale, bills, profit (sale − item cost − GST − expense − wastage), cash in drawer, cash / UPI / card, udhaar given / received, day-wise bars, item-wise sale & profit, top customers, low stock. Excel (CSV) export.

### Settings (⚙️)
- Shop details, UPI ID, bill message, paper 58 / 80 mm / A4, bill language, GST on bill, UPI QR on bill, test print.
- Owner PIN (staff cannot open Report / Settings, cancel or delete), counter code for multi-PC bill numbers.
- Backup file download / restore, 7-day backup reminder.
- Online sync (server address, shop ID, password, auto sync) with status dot in the top bar.

### Server
- `server/server.js`: zero-dependency Node.js sync server; serves the app on the LAN; per-shop JSON storage with daily backup copies; password check with lock-out after 10 wrong tries.

### Docs
- README, PRD, features, install, technical, testing, roadmap, training guides in Hindi / Gujarati / English, CLAUDE.md project memory.
