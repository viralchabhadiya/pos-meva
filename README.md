# 🥜 Sukhameva POS

A very simple billing and stock app for **dry fruit (sukha meva) shops**.
It runs **offline** — no internet, no monthly fee. Use it in the browser, or as an app on
**Windows, Mac, Linux, Android and iPhone**. If you want, it can also **sync** to a small server (Node.js or any PHP hosting)
so the data is on many PCs or mobiles.

Screens are in **English, ગુજરાતી and हिन्दी** (switch any time from the top-right corner).

| 🧾 Sell | 📜 Bills | 📦 Stock | 👥 Khata | 💸 Expense | 📊 Report | ⚙️ Settings |
|---|---|---|---|---|---|---|
| Tap item, enter grams or ₹, take Cash / UPI / Card / Udhaar | All bills, reprint, WhatsApp, cancel | Maal aaya, wastage, packs & gift boxes, expiry, suppliers | Customer udhaar, money received, WhatsApp reminder | Rent, salary, tea… | Sale, profit, cash in drawer, Excel export | Shop name, printer, PIN, backup, sync |

---

## 📲 Apps
| Windows | Mac | Linux | Android | iPhone / iPad |
|---|---|---|---|---|
| `.exe` installer / portable | `.dmg` | `.AppImage` / `.deb` | `.apk` | `.ipa` (needs Apple signing) |

The files are built automatically by GitHub Actions (repo → **Actions → Build apps → Artifacts**, or **Releases** for a version tag).
Install steps: [docs/APPS.md](docs/APPS.md).

## ▶️ Start in 1 minute without installing (Windows PC)

1. Download this folder (GitHub → green **Code** button → **Download ZIP**) and unzip it, e.g. to `C:\SukhamevaPOS`.
2. Double-click **`MAKE-DESKTOP-ICON.bat`** once → a **Sukhameva POS** icon comes on the Desktop.
3. Double-click the **Sukhameva POS** icon. Billing starts. That's all.

> Always open the POS with this icon (or `START-POS.bat`). Data is saved inside Microsoft Edge / Chrome on this PC.
> Take a **💾 Backup** from Settings every week (pen drive / Google Drive).

Linux / Mac: open `app/index.html` in Chrome or Edge.

## ☁️ Sync (optional)

Only if you want the same data on 2+ PCs or on the owner's mobile:

1. **Shop Wi-Fi:** install **Node.js LTS** from <https://nodejs.org> on one PC and double-click **`START-SERVER.bat`**
   (it shows the server address and password). **Online:** upload the `server-php` folder to any PHP hosting
   (set the password in `config.php`) — see [docs/INSTALL.md](docs/INSTALL.md).
2. On every PC / phone: **⚙️ Settings → Online sync** → write server address, Shop ID (same everywhere), password → **Save**.
3. If 2+ PCs make bills, give each a different **Counter code** (A, B, …) in Settings so bill numbers never clash.

Full guide: [docs/INSTALL.md](docs/INSTALL.md)

## 📚 Documents

| Document | For whom |
|---|---|
| [docs/TRAINING-hi.md](docs/TRAINING-hi.md) · [docs/TRAINING-gu.md](docs/TRAINING-gu.md) · [docs/TRAINING-en.md](docs/TRAINING-en.md) | Shop owner & staff — how to use, step by step |
| [docs/INSTALL.md](docs/INSTALL.md) | Setup: PC, printer, weighing scale, barcode, sync server (Node / PHP), problems |
| [docs/APPS.md](docs/APPS.md) | Windows / Mac / Linux / Android / iOS apps: download, install, build |
| [docs/FEATURES.md](docs/FEATURES.md) | Full feature list |
| [docs/PRD.md](docs/PRD.md) | Product requirements (what & why) |
| [docs/TECHNICAL.md](docs/TECHNICAL.md) | Developers: code layout, data model, sync protocol |
| [docs/TESTING.md](docs/TESTING.md) | Test checklist + automated tests |
| [docs/ROADMAP.md](docs/ROADMAP.md) | Ideas for next versions |
| [CHANGELOG.md](CHANGELOG.md) | What changed in each version |
| [CLAUDE.md](CLAUDE.md) | Project memory / rules for future development |

## 🗂️ Folder

```
app/        the POS (open app/index.html) — HTML + CSS + JavaScript, no build step. Used by every app.
desktop/    Windows / Mac / Linux app (Electron) — wraps app/
mobile/     Android / iOS app (Capacitor) — wraps app/
server/     optional sync server (Node.js, no npm packages needed)
server-php/ optional sync server for normal PHP hosting (one file + SQLite)
tests/      automated tests (Playwright): web, desktop/mobile bridges, Node + PHP sync
.github/    GitHub Actions: tests + builds all apps
docs/       all documents
START-POS.bat  START-SERVER.bat  MAKE-DESKTOP-ICON.bat
```

QR codes use [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) by Kazuhiko Arase (MIT), included in `app/lib/`.
