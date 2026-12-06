# Features — Sukhameva POS v2.2

Works on Windows, Mac, Linux, Android, iPhone and in any modern browser. Fully offline. English · ગુજરાતી · हिन्दी.

## Start
- First-run setup wizard: language → shop name / phone / UPI → printer size → sample dry-fruit items (26 with sample prices).
- Owner PIN locks Report and Settings, cancel / return / delete, Excel import. The PIN can be typed with any keyboard (૧૨૩ / १२३ / 123).
- One POS window at a time on a PC (a second window waits, "Use here" moves it) — no double bill numbers.

## 🧾 Sell
| Feature | Details |
|---|---|
| Item grid | Picture (photo or emoji on category colour), name in screen language, price / kg or / piece, "Low" / "Out" badge |
| Categories & search | Dry fruits, dates, seeds, berries, roasted, gift box, other + own; search in any language, barcode or PLU |
| Weight | Grams on number pad or quick 50 g … 5 kg; "₹200 worth" mode; special rate for one bill; weighing scale button |
| Pieces | +/− stepper on the bill line |
| **Barcode scanner** | USB scanner works on every screen with nothing clicked; Gujarati/Hindi keyboard layout OK; repeat scan adds 1 more; **slow / Bluetooth scanners** too (8–14 digits + Enter); an item's own barcode always wins |
| **Weight labels** | Labels printed by this POS (28-PLU-weight) and weighing-scale stickers (prefix + PLU + weight or price) add the exact weight / price |
| Unknown barcode | Offers to create a new item with that code |
| Customer | Walk-in or pick/add (same phone = same customer, also +91 / spaces / Gujarati digits); wholesale customers get wholesale rates automatically |
| Discount | ₹ or %; round-off to the rupee; MRP savings shown ("You saved ₹X") |
| **Payment** | Cash (tap notes ₹10–₹500, coins, Exact → change shown big), UPI (QR with amount), Card, Udhaar (part payment, limit warning), **Split** (cash + UPI + card, rest udhaar) |
| Voice | Speaks total and change in the screen language |
| **Hold** | Keep a bill aside, serve the next customer, resume later |
| Repeat | "Repeat last bill" for a regular customer |
| Safety | Open bill survives a power cut; warning if selling more than stock |
| After save | Print, WhatsApp, New bill; auto-print option; direct print without dialog (desktop app) |

## 🧾 Bill (receipt)
Shop, address, phone, GSTIN · "TAX INVOICE" when GST on · bill no., date, time, customer (+GSTIN) · items with qty, rate, amount, MRP, HSN ·
subtotal, discount, round-off, total · paid by cash/UPI/card · cash given & change · udhaar on this bill and **total udhaar at that time** ·
"You saved" · CGST/SGST split · footer · optional UPI QR · 58 mm / 80 mm / A4 · English / Gujarati / Hindi · WhatsApp text.
Return slip shows positive amounts and "against bill".

## 📜 Bills
Day-wise list, ◀ ▶ and date, search, filters (cash, UPI, card, udhaar, returns, cancelled), day totals.
Bill window: preview, print, WhatsApp, **return items** (part or all, "Return everything"; cash back or reduce udhaar; R-numbers; never more money back than the bill),
**cancel bill** (today's bills; stock back) — older bills are returned instead, so an already counted day never changes.

## 📦 Stock
| Feature | Details |
|---|---|
| Items | Names EN/GU/HI, category, kg or piece, sell / wholesale / buy price, MRP, GST %, HSN, barcode (scan into the box), PLU, shelf life, photo or picture, low alert, hide |
| Live stock | opening + stock in − sold − wastage ± corrections (always summed, sync-safe) |
| Item window | big tiles: Stock in · Wastage · Make packets · Print labels · Edit, last movements |
| Stock in | qty, buy rate (updates cost), supplier, paid now, **paid from galla or bank/UPI**, expiry date |
| Wastage | reason: dried / damaged / insects / other — counted as loss in profit |
| **Packets** | "Packed in advance": make N packets from loose stock (loose −, packets +) and print their labels. "Made when sold": gift boxes reduce the items inside at sale time |
| **Labels** | 50×25 / 38×25 / 50×30 / 75×50 mm; weight label for loose packs (barcode has the weight); EAN-13 / Code 128 codes verified with a barcode reader |
| Lists | **Rate list** (print / WhatsApp), **change today's rates** for all items at once, **order list** of low items (print / WhatsApp to supplier) |
| Alerts | low stock, expiry within 30 days, stock value |
| Suppliers | total bought, paid, pending; pay supplier (galla or bank); **supplier ledger** with every purchase and payment, delete a wrong payment (PIN) |
| **Excel** | download all items as a CSV (opens in Excel), change or add rows, bring the file back: new items made, prices / stock changed (empty cell = no change) |
| History | every stock movement, delete wrong entry (PIN) |
| **Packing** | from one loose item make packets of all sizes at once (200 g, 250 g, 300 g, 500 g, 1 kg…); **+ size** makes the packet item (3-language name, price, barcode); packing loss; labels for all; **open packets** back to loose |
| **Sort / grade** | broken pieces and powder become their own cheaper items; dust / bhusa booked as loss |
| **Count stock** | weigh what is really there: shortage = loss, extra = correction |
| **Return to supplier** | bad maal back: stock down, supplier due down (credit note) |

## ↩️ Returns
From a bill (part / all / "Return everything") or **without the bill** (find or scan items) · each item **Good → back to stock** or
**Damaged → loss** · refund **cash (galla) / UPI-bank / less udhaar** · **expiry date** of returned goods → expiry alerts ·
never more money back than the bill · return slip with R-number.

## 👥 Khata
Customers (name, phone, address, GSTIN, retail / wholesale, old udhaar, udhaar limit) · list by highest udhaar · total udhaar in market ·
ledger with running balance · money received (cash / UPI) · WhatsApp reminder · **remind all** · warning before deleting a customer who owes money ·
**Excel**: udhaar list to Excel, add many customers (with their old udhaar) from Excel.

## 💸 Expense
One-tap types (rent, salary, light, transport, tea, packing, repair, other) with note and **paid from galla or bank / UPI** (only galla cash lowers the cash in drawer); today / month totals; month list.

## 📊 Report
Today / yesterday / 7 days / this month / last month / any dates · total sale, bills, returns, profit, **cash in drawer** ·
money by cash / UPI / card · udhaar given / received · expenses · paid to suppliers · busy-hours or day-wise chart · "how profit is counted" ·
item-wise sale & profit · top customers · low stock · Excel (bills, items).
**Day close**: count notes & coins, expected vs counted, difference, cash kept for tomorrow; **day close history** for any period (per counter).
**Email report** now or **daily automatic** (desktop app via SMTP; browser/phone via sync server; one per day); offline outbox that waits longer after each failure, with a list to delete or send now.

## ⚙️ Settings
Shop details & UPI · printer & bill (paper, language, auto/direct print, **bill printer & label printer** in the desktop app, GST, QR, label size) · barcode & scale (scan test, scale stickers,
serial scale) · email reports (address, daily time, SMTP in desktop app, test email) · voice & sound · owner PIN & counter code ·
backup / restore · online sync (with counter code and a warning when two counters print the same bill numbers) · about, run setup again, sample items, delete all.
Every number box takes Gujarati / Hindi digits.

## 📲 Apps & sync
Windows installer & portable, Mac dmg, Linux AppImage / deb (Electron) · Android APK, iOS project (Capacitor) · built by GitHub Actions ·
sync server in Node (LAN or cloud) or PHP (cPanel hosting) · PWA from the server works offline · newest change wins, deletes sync, daily server backups ·
big shops sync in parts (1000 up / 3000 down per request) · max 30 report emails per shop per hour on both servers.

## 📉 Loss & sorting report
Report → any period: per loose item bought, sold (packets in kg), broken / powder made, wastage with reasons
(dried, damaged, insects, expired, packing loss, sorting dust, returned damaged, count shortage), loss %, loss ₹.

## 🛡️ Quality
Over 300 automated checks across 8 browser/server suites + translation check (454 words × 3 languages), including 10 rules checked over
random bills, returns and payments, and opening data made by v1.0 — see [TESTING.md](TESTING.md) and [AUDIT.md](AUDIT.md) (two full audits).
