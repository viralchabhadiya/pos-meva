# Changelog

All notable changes. Format: newest first. Versions follow `MAJOR.MINOR.PATCH`
(the number is also in `APP_VERSION` in `app/app.js` and in the Settings footer).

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
