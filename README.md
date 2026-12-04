# 🥜 Sukhameva POS

A very simple billing and stock app for **dry fruit (sukha meva) shops**.
It runs **offline on the shop PC** — no internet, no monthly fee, no installation.
If you want, it can also **sync** to a small server so the data is on many PCs or mobiles.

Screens are in **English, ગુજરાતી and हिन्दी** (switch any time from the top-right corner).

| 🧾 Sell | 📜 Bills | 📦 Stock | 👥 Khata | 💸 Expense | 📊 Report | ⚙️ Settings |
|---|---|---|---|---|---|---|
| Tap item, enter grams or ₹, take Cash / UPI / Card / Udhaar | All bills, reprint, WhatsApp, cancel | Maal aaya, wastage, packs & gift boxes, expiry, suppliers | Customer udhaar, money received, WhatsApp reminder | Rent, salary, tea… | Sale, profit, cash in drawer, Excel export | Shop name, printer, PIN, backup, sync |

---

## ▶️ Start in 1 minute (Windows PC)

1. Download this folder (GitHub → green **Code** button → **Download ZIP**) and unzip it, e.g. to `C:\SukhamevaPOS`.
2. Double-click **`MAKE-DESKTOP-ICON.bat`** once → a **Sukhameva POS** icon comes on the Desktop.
3. Double-click the **Sukhameva POS** icon. Billing starts. That's all.

> Always open the POS with this icon (or `START-POS.bat`). Data is saved inside Microsoft Edge / Chrome on this PC.
> Take a **💾 Backup** from Settings every week (pen drive / Google Drive).

Linux / Mac: open `app/index.html` in Chrome or Edge.

## ☁️ Sync (optional)

Only if you want the same data on 2+ PCs or on the owner's mobile:

1. Install **Node.js LTS** from <https://nodejs.org> on one PC (or a cloud server).
2. Double-click **`START-SERVER.bat`**. The window shows the server address and password.
3. On every PC: **⚙️ Settings → Online sync** → write server address, Shop ID (same everywhere), password → **Save**.
4. If 2+ PCs make bills, give each a different **Counter code** (A, B, …) in Settings so bill numbers never clash.

Full guide: [docs/INSTALL.md](docs/INSTALL.md)

## 📚 Documents

| Document | For whom |
|---|---|
| [docs/TRAINING-hi.md](docs/TRAINING-hi.md) · [docs/TRAINING-gu.md](docs/TRAINING-gu.md) · [docs/TRAINING-en.md](docs/TRAINING-en.md) | Shop owner & staff — how to use, step by step |
| [docs/INSTALL.md](docs/INSTALL.md) | Setup: PC, printer, weighing scale, barcode, sync server, problems |
| [docs/FEATURES.md](docs/FEATURES.md) | Full feature list |
| [docs/PRD.md](docs/PRD.md) | Product requirements (what & why) |
| [docs/TECHNICAL.md](docs/TECHNICAL.md) | Developers: code layout, data model, sync protocol |
| [docs/TESTING.md](docs/TESTING.md) | Test checklist + automated tests |
| [docs/ROADMAP.md](docs/ROADMAP.md) | Ideas for next versions |
| [CHANGELOG.md](CHANGELOG.md) | What changed in each version |
| [CLAUDE.md](CLAUDE.md) | Project memory / rules for future development |

## 🗂️ Folder

```
app/        the POS (open app/index.html) — HTML + CSS + JavaScript, no build step
server/     optional sync server (Node.js, no npm packages needed)
tests/      automated browser tests (Playwright)
docs/       all documents
START-POS.bat  START-SERVER.bat  MAKE-DESKTOP-ICON.bat
```

QR codes use [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) by Kazuhiko Arase (MIT), included in `app/lib/`.
