# Install & Setup Guide

## 1. Shop PC (Windows 10 / 11)
**Best:** install the Windows app (`SukhamevaPOS-…-win-x64.exe`, see [APPS.md](APPS.md)) — it has direct printing and email built in.

**Without installing:**
1. Get the folder: GitHub → **Code → Download ZIP**, unzip to `C:\SukhamevaPOS` (any folder is fine).
2. Double-click `MAKE-DESKTOP-ICON.bat` → **Sukhameva POS** icon appears on the Desktop.
3. Double-click the icon. The POS opens in its own window (Microsoft Edge app mode; Chrome if Edge is missing).

**First start:** a setup wizard asks language → shop name, phone, UPI ID → printer size → sample items. Then:
- **Stock**: change the sample prices (or **Rate list → Change rates** to do all at once), add your items, set opening stock.
- **Settings → Owner lock**: set a PIN if staff will use the PC.

**Important**
- Data is stored inside the browser of this Windows user. Always open the POS with the icon / `START-POS.bat`.
- Moving the folder is OK (data stays). Clearing the browser's "site data / cookies" **deletes POS data** — never do that.
- Take a **Backup** weekly (Settings → Backup → Backup now); keep the file on a pen drive or Google Drive. Restore: Settings → Backup → Restore backup.

## 2. Thermal printer (58 mm / 80 mm)
1. Install the printer's Windows driver (from the CD / maker's website). Print a Windows test page.
2. Set it as the **default printer** (Windows Settings → Printers).
3. POS → Settings → Paper size 58 or 80 mm → **Test print**.
4. In the print window choose the printer once, set **Margins: None**, untick **Headers and footers**. Edge/Chrome remember it.
5. To skip the print window completely (optional): open `START-POS.bat` in Notepad and add ` --kiosk-printing`
   after `--app="%POSURL%"` (both lines: msedge and chrome). Close all Edge windows, start again.
   Bills now print directly on the default printer.

## 3. Barcode scanner (USB)
1. Plug any USB barcode scanner into the PC (they work like a keyboard — nothing to install).
2. **Settings → Barcode & scale**: scan anything — the code appears in the test box.
3. Packets with a barcode (branded packets): scan on the Sell screen → added. First time an unknown code is scanned, the POS offers
   to make a new item with it. Or open an item → Edit → click the **Barcode** box → scan.
4. Works on every screen, no box needs to be selected, and also when Windows is set to a Gujarati or Hindi keyboard.
5. The scanner must send **Enter** (or Tab) after the code — this is the factory default of almost all scanners.
6. **Bluetooth or slow scanners** (they type more slowly than a USB scanner) also work: on any screen with no box selected,
   or in the Sell search box. Codes of 8–14 digits are taken as a scan.

## 3b. Label printer (your own packets)
1. Install the label printer driver (TSC, Zebra, TVS, Xprinter…) and create a paper size matching your labels (e.g. 50 × 25 mm).
2. **Settings → Printer & bill → Label size** = the same size.
3. **Stock → item → Print labels**: for loose items type the weight in each packet (e.g. 250 g) — the barcode carries the weight,
   so scanning it at the counter adds exactly that weight and price. For packet items the label has the item code and MRP.
4. In the print window choose the label printer, paper size = label size, margins none.
5. **Desktop app:** Settings → Printer & bill → **Bill printer** = the thermal printer, **Label printer** = the label printer.
   Then bills and labels each go to the right printer (with "Print directly", labels go without a print window and with the label size).
6. Loose items need a **PLU** (number 1–99999) for weight labels; the POS gives one automatically the first time.

## 3c. Weighing scale with barcode stickers
Many counter scales (Essae, Avery, Mettler…) print EAN-13 stickers: prefix + item number (PLU) + weight or price.
1. In the scale, give each loose item a PLU number. In the POS, put the same number in the item's **PLU** box
   (sample items already have PLU 101, 102, …).
2. **Settings → Barcode & scale → Weighing-scale labels**: turn on, set the prefix (often `20`–`29`), PLU digits (usually 5) and
   whether the sticker carries weight (grams) or price (paise), as in the scale manual.
3. Scan a sticker on the Sell screen → the item is added with the sticker's weight / price.

## 4. Weighing scale (optional)
Works with scales that send weight on a USB/serial (COM) port — common in "computer interface" counter scales.
1. Install the scale's USB-serial driver if needed.
2. Settings → Barcode & scale → tick **Use weighing scale**, choose the baud rate from the scale manual (usually 9600) → Save.
3. In the weight popup press **⚖️ Read scale**; the first time, choose the COM port in the browser popup.
If it shows a wrong number, try another baud rate. Manual gram entry always works.

## 4b. Email reports
The owner can get the day report (sale, profit, cash, udhaar, low stock + Excel files) by email, now or automatically every day.
**Settings → Email reports**: write the email address, tick "Send the day report every day", choose the time.
Then one of these sends the email:
- **Desktop app**: fill **SMTP** in the same screen. Gmail: server `smtp.gmail.com`, port 465, SSL, your Gmail address, and an
  **App Password** (Google Account → Security → 2-Step Verification → App passwords). Press **Send test email**.
- **Browser / phone app with a sync server**: set up the server's email once —
  Node: add to `server/config.json`
  `"smtp": { "host": "smtp.gmail.com", "port": 465, "secure": "ssl", "user": "you@gmail.com", "pass": "app-password" }` (or env `SMTP_HOST`…);
  PHP: fill `'smtp' => [...]` in `server-php/config.php` (or leave host empty to use the hosting's own mail).
- Nothing set up: "Email report" opens the PC's email app with the summary and downloads the Excel files.

No internet? Emails wait in the outbox and go out automatically when the internet is back. If the PC was off at the chosen time,
the report goes the next time the POS opens.

## 5. Sync server (optional)
Use it when: 2+ billing PCs, owner wants to see data on mobile, or you want an automatic off-PC copy.

### On a shop PC (same Wi-Fi / LAN)
1. Install **Node.js LTS** from <https://nodejs.org>.
2. Double-click `START-SERVER.bat`. Keep that black window open (minimise it).
   It prints: `Other PC / mobile : http://192.168.x.x:8080` and the **password** (saved in `server/config.json`).
3. Each PC: Settings → Online sync → server address, **Shop ID** (any short name, same on all PCs), password → Save.
4. Give each billing PC its own **Counter code** (A, B, C…) so bills become A-1, B-1….
5. Phones/tablets on the same Wi-Fi can open `http://192.168.x.x:8080` and use the POS (add to home screen).
6. Allow Node.js in the Windows Firewall prompt (Private network).

### On normal web hosting (cPanel / PHP) — easiest online option
Works on almost any cheap hosting with PHP 7.4+ (PDO SQLite is enabled on most hosts).
1. Open `server-php/config.php`, change `'password' => 'change-this-password'` to your own password.
2. Upload the whole `server-php` folder (File Manager or FTP) to your site, e.g. as `public_html/pos-sync`.
3. Open `https://your-site.com/pos-sync/api/sync.php` in a browser → it should show `"ok":true`.
4. POS → Settings → Online sync → Server address `https://your-site.com/pos-sync` (or the full `…/api/sync.php` address
   if your host has no URL rewrite), Shop ID, password → Save.
Data: `server-php/data/pos.sqlite` (blocked from the web by `.htaccess`), daily copy in `data/backups/`.
Use **https** (free SSL in cPanel) — needed for the iPhone app and safer for everyone.

### On a cloud server (VPS)
```bash
git clone https://github.com/<you>/pos-meva.git && cd pos-meva/server
SYNC_PASSWORD='choose-a-long-password' PORT=8080 node server.js
```
Run it behind HTTPS (e.g. Caddy or Nginx reverse proxy) and keep it running with `pm2` or systemd.
Then use `https://your-domain` as the server address. Data: `server/data/<shop>.json`, daily copies in `server/data/backups/`.

Environment variables: `PORT`, `SYNC_PASSWORD`, `DATA_DIR`. Or edit `server/config.json` (`port`, `password`, `dataDir`).

**How sync behaves:** works in background every minute and a few seconds after each change; if internet is off,
billing continues and changes upload later. The ☁️ dot: grey = off, green = synced, orange = waiting, red = failed.

## 6. Apps (Windows installer, Mac, Android, iPhone)
See **[APPS.md](APPS.md)** — where to download, how to install, how to build.

## 6b. Many items or customers at once (Excel)
1. **Stock → Excel → Download for Excel** (or **Khata → Excel** for customers). Opens in Excel.
2. Change prices / stock, or add new rows (name and sell price are enough for a new item). An empty cell keeps what the POS has.
3. **File → Save As → CSV UTF-8 (Comma delimited)**.
4. **Stock → Excel → Bring back from Excel** → choose the file → the POS says how many are new / changed / skipped.
Items are matched by barcode or English name, customers by phone or name. Udhaar is taken only for new customers (the khata of
existing customers never changes from Excel). Needs the owner PIN.

## 7. Problems & fixes
| Problem | Fix |
|---|---|
| Window opens but blank | Use Edge or Chrome (not Internet Explorer). Update the browser. |
| All data gone | Opened with a different browser / Windows user, or site data cleared. Use the icon; restore last backup. |
| Print is tiny / cut | Settings → correct paper size; print window → Margins None, Scale 100%. |
| Gujarati / Hindi shows boxes | Windows 10+ has the fonts (Nirmala UI). On old PCs install Noto Sans Gujarati / Devanagari. |
| Sync failed: Wrong password | Copy the password from the server window or `server/config.json`. After 10 wrong tries wait 10 minutes. |
| Sync failed: Failed to fetch | Server not running, wrong address, firewall, or PC not on same Wi-Fi. Open `http://address:8080/api/ping` in browser — it should show `"ok":true`. |
| Bill numbers repeated on 2 PCs | Settings → Online sync → give each PC its own **Counter code** (A, B…). The sync screen shows a warning when this happens. |
| "Sukhameva POS is already open in another window" | The POS is open twice on this PC. Use the other window, or press **Use here** (the other one stops). |
| PHP sync: "Set a password in config.php first" | Edit `server-php/config.php` and change the password. |
| PHP sync: "Data folder is not writable" | In File Manager give `server-php` folder permission 755 (or 775) so PHP can create `data/`. |
| Scanner types into the wrong place / nothing happens | Settings → Barcode & scale → scan into the test box. If nothing shows: the scanner is not sending Enter — set "Enter suffix" with the setup barcode in its manual. |
| Scale sticker not recognised | Check prefix / PLU digits / weight-or-price in Settings, and that the item's PLU matches the scale's item number. |
| Labels print on several pages / cut | Printer paper size must equal the label size; margins none; scale 100 %. |
| Email not sent | Settings → Email reports → Send test email and read the message. Gmail needs an App Password, not the normal password. Waiting emails are listed there (delete / Send now). |
| Labels not printed: "PLU must be a number from 1 to 99999" | Stock → item → Edit → PLU: numbers only (e.g. 101). |
| Excel file not understood | Download the file from the POS first, change it in Excel, then **Save As → CSV UTF-8 (Comma delimited)**. Keep the first row (headings). |
| Forgot owner PIN | Open the browser console (F12) on the POS and run `CFG.pin='';saveCfg()` then reload. |
