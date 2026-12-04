# Features — Sukhameva POS v1.0

✅ = included in v1.0

## 🧾 Sell (billing)
| Feature | Details |
|---|---|
| ✅ Item tiles | Picture (emoji or photo), name in current language, price / kg or / piece, red "Low" / "Over" badge |
| ✅ Category chips | Dry fruits, Dates, Seeds, Berries, Roasted/Masala, Gift box/Packs, Other + your own |
| ✅ Search | Any language name or barcode; Enter adds when only one match |
| ✅ Barcode scanner | USB scanner works as keyboard; piece items added directly |
| ✅ Weight entry | Grams on number pad, quick 50 g / 100 g / 200 g / 250 g / 500 g / 1 kg / 2 kg / 5 kg |
| ✅ Rupee entry | "₹200 worth" → weight calculated automatically |
| ✅ Change rate | Special rate for one customer, one bill |
| ✅ Weighing scale | USB/serial scale read with one button (Chrome/Edge, Web Serial) |
| ✅ Edit / remove line | ✏️ and ✖ on each line |
| ✅ Discount | ₹ or %, round-off to rupee |
| ✅ Customer on bill | Walk-in by default; search or add new in the same popup |
| ✅ Wholesale rate | Wholesale customer → wholesale price used automatically |
| ✅ Cash | Notes suggestions, "give back" amount shown big |
| ✅ UPI | QR code with exact amount for your UPI ID (works offline) |
| ✅ Card | One-tap confirm |
| ✅ Udhaar | Full or part payment, udhaar limit warning |
| ✅ After save | Print, WhatsApp, New bill; optional auto-print |
| ✅ Keyboard | Digits, `.`, Backspace, Delete, Enter, Esc, F2 |

## 🖨️ Bill / receipt
✅ Shop name, address, phone, GSTIN · ✅ bill no, date, time, customer (+ GSTIN) · ✅ items with qty (g/kg/pcs), rate, amount ·
✅ subtotal, discount, round-off, total, payment, cash given & return · ✅ udhaar on this bill and total udhaar ·
✅ GST inclusive split CGST + SGST per rate, HSN per item · ✅ footer message · ✅ optional UPI QR ·
✅ 58 mm / 80 mm / A4 · ✅ bill in English / Gujarati / Hindi · ✅ WhatsApp text bill · ✅ test print.

## 📜 Bills
✅ Day-wise list with ◀ ▶ and date picker · ✅ total bills & sale for the day · ✅ search by bill no / customer ·
✅ view, reprint, WhatsApp · ✅ cancel bill (PIN) — stock returns, udhaar removed, shown struck-through.

## 📦 Stock
| Feature | Details |
|---|---|
| ✅ Item master | Name EN/GU/HI, category, kg or piece, sell price, wholesale price, buy price, GST 0/5/12/18, HSN, barcode, emoji/photo, low alert, show/hide |
| ✅ Live stock | Opening + maal aaya − sold − wastage ± corrections |
| ✅ Maal aaya | Qty, buy rate (updates buy price), supplier, paid now, expiry date |
| ✅ Wastage | Reason: dried/weight loss, damaged, insects, other — counted as loss in profit |
| ✅ Stock correction | Type real stock in item form; difference saved as "corrected" |
| ✅ Packs & gift boxes | Item made of other items (e.g. Kaju 250 g pack, Diwali box). Selling reduces inside items. Cost = box cost + items. "Can make N" |
| ✅ Alerts | Low stock count, expiry within 30 days (orange) / expired (red) |
| ✅ Stock value | At buy price |
| ✅ Stock history | All movements, delete wrong entry (PIN) |
| ✅ Suppliers | Total maal, paid, pending; pay supplier |

## 👥 Khata (customers)
✅ Name, phone, address, GSTIN, old udhaar, retail/wholesale, udhaar limit · ✅ list sorted by highest udhaar ·
✅ total udhaar in market · ✅ ledger with running balance, open bill from ledger · ✅ money received (cash/UPI) ·
✅ WhatsApp reminder (in current language, with UPI ID) · ✅ advance (minus balance) shown.

## 💸 Expense
✅ One-tap boxes: rent, salary, light bill, transport, tea/snacks, packing, repair, other · ✅ note · ✅ today & month total · ✅ delete (PIN).

## 📊 Report (owner PIN)
✅ Today / yesterday / last 7 days / this month / last month / any dates · ✅ total sale, bills, profit, **cash in drawer** ·
✅ cash, UPI, card, udhaar given, udhaar received, expense · ✅ "how profit is counted" line ·
✅ day-wise bars · ✅ item-wise qty, sale, profit · ✅ top customers · ✅ low stock · ✅ Excel export (bills, items).

## ⚙️ Settings (owner PIN)
✅ Shop details, UPI ID, bill message · ✅ printer paper, bill language, auto print, GST on bill, QR on bill, test print ·
✅ weighing scale on/off, baud rate · ✅ owner PIN, counter code · ✅ backup download, restore, reminder ·
✅ online sync settings, last sync, pending count, sync now · ✅ add sample items, delete all data (double confirm + PIN).

## 📲 Apps
✅ Windows installer + portable (Electron) · ✅ Mac dmg (Intel + Apple Silicon) · ✅ Linux AppImage / deb ·
✅ Android APK · ✅ iOS project / unsigned IPA (Capacitor) · ✅ desktop: direct (silent) printing, scale, links open in browser ·
✅ mobile: print/backup/Excel via Share menu (RawBT for Bluetooth printers, Drive, WhatsApp) · ✅ app icon & splash ·
✅ all apps built by GitHub Actions; tagged versions published as GitHub Releases.

## 🌐 Platform
✅ Works offline from a file · ✅ English / Gujarati / Hindi · ✅ big touch-friendly UI, works on touch screens, tablets, mobiles ·
✅ data in IndexedDB (persistent storage requested) · ✅ installable PWA when opened from the server ·
✅ optional sync server: LAN or cloud, many PCs/mobiles, per-shop data, daily server backups, wrong-password lock-out ·
✅ PHP sync for normal cPanel hosting (single endpoint + SQLite).
