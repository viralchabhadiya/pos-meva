# Install & Setup Guide

## 1. Shop PC (Windows 10 / 11)
1. Get the folder: GitHub → **Code → Download ZIP**, unzip to `C:\SukhamevaPOS` (any folder is fine).
2. Double-click `MAKE-DESKTOP-ICON.bat` → **Sukhameva POS** icon appears on the Desktop.
3. Double-click the icon. The POS opens in its own window (Microsoft Edge app mode; Chrome if Edge is missing).
4. Go to **⚙️ Settings**: shop name, address, phone, UPI ID, GSTIN (if any), paper size → **Save settings**.
5. Go to **📦 Stock**: change sample prices, add your items, set opening stock. Delete or hide items you don't sell.
6. Set an **Owner PIN** in Settings if staff will use the PC.

**Important**
- Data is stored inside the browser of this Windows user. Always open the POS with the icon / `START-POS.bat`.
- Moving the folder is OK (data stays). Clearing the browser's "site data / cookies" **deletes POS data** — never do that.
- Take **💾 Backup** weekly; keep the file on a pen drive or Google Drive. Restore: Settings → 📂 Restore backup.

## 2. Thermal printer (58 mm / 80 mm)
1. Install the printer's Windows driver (from the CD / maker's website). Print a Windows test page.
2. Set it as the **default printer** (Windows Settings → Printers).
3. POS → Settings → Paper size 58 or 80 mm → **Test print**.
4. In the print window choose the printer once, set **Margins: None**, untick **Headers and footers**. Edge/Chrome remember it.
5. To skip the print window completely (optional): open `START-POS.bat` in Notepad and add ` --kiosk-printing`
   after `--app="%POSURL%"` (both lines: msedge and chrome). Close all Edge windows, start again.
   Bills now print directly on the default printer.

## 3. Barcode scanner
Any USB scanner that "types" (keyboard mode). Put the code in the item's **Barcode** field. On the Sell screen scan → item added.

## 4. Weighing scale (optional)
Works with scales that send weight on a USB/serial (COM) port — common in "computer interface" counter scales.
1. Install the scale's USB-serial driver if needed.
2. Settings → tick **Use weighing scale**, choose the baud rate from the scale manual (usually 9600) → Save.
3. In the weight popup press **⚖️ Read scale**; the first time, choose the COM port in the browser popup.
If it shows a wrong number, try another baud rate. Manual gram entry always works.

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

## 7. Problems & fixes
| Problem | Fix |
|---|---|
| Window opens but blank | Use Edge or Chrome (not Internet Explorer). Update the browser. |
| All data gone | Opened with a different browser / Windows user, or site data cleared. Use the icon; restore last backup. |
| Print is tiny / cut | Settings → correct paper size; print window → Margins None, Scale 100%. |
| Gujarati / Hindi shows boxes | Windows 10+ has the fonts (Nirmala UI). On old PCs install Noto Sans Gujarati / Devanagari. |
| Sync failed: Wrong password | Copy the password from the server window or `server/config.json`. After 10 wrong tries wait 10 minutes. |
| Sync failed: Failed to fetch | Server not running, wrong address, firewall, or PC not on same Wi-Fi. Open `http://address:8080/api/ping` in browser — it should show `"ok":true`. |
| Bill numbers repeated on 2 PCs | Set different Counter codes. |
| PHP sync: "Set a password in config.php first" | Edit `server-php/config.php` and change the password. |
| PHP sync: "Data folder is not writable" | In File Manager give `server-php` folder permission 755 (or 775) so PHP can create `data/`. |
| Forgot owner PIN | Open the browser console (F12) on the POS and run `CFG.pin='';saveCfg()` then reload. |
