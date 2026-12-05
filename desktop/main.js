// Sukhameva POS — desktop app (Windows / Mac / Linux). Shows the same POS as app/index.html in its own window.
// Data is kept in this app's own storage (Windows: %APPDATA%\Sukhameva POS).
const { app, BrowserWindow, shell, ipcMain, Menu, session } = require('electron');
const path = require('path');

if (!app.requestSingleInstanceLock()) { app.quit(); }

let win = null;

function createWindow() {
  win = new BrowserWindow({
    width: 1366, height: 820, minWidth: 900, minHeight: 600,
    show: false, backgroundColor: '#fff8ee', title: 'Sukhameva POS', autoHideMenuBar: true,
    icon: path.join(__dirname, 'www', 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true }
  });
  win.loadFile(path.join(__dirname, 'www', 'index.html'));
  win.once('ready-to-show', () => { win.maximize(); win.show(); });

  // WhatsApp / web links open in the normal browser, never inside the POS window
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^(https?:|mailto:|tel:|whatsapp:)/i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith('file://')) { e.preventDefault(); if (/^(https?:|mailto:|tel:|whatsapp:)/i.test(url)) shell.openExternal(url); }
  });
  // F11 full screen, Ctrl+Shift+I developer tools (for support)
  win.webContents.on('before-input-event', (e, input) => {
    if (input.type !== 'keyDown') return;
    if (input.key === 'F11') { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); }
    if (input.key.toLowerCase() === 'i' && input.control && input.shift) { win.webContents.toggleDevTools(); e.preventDefault(); }
  });
  win.on('closed', () => { win = null; });
}

// Email a report with the shop's SMTP settings (desktop app sends mail itself, no server needed)
ipcMain.handle('pos:mail', async (event, job) => {
  const { sendMail } = require('./lib/smtp.js');
  const s = (job && job.smtp) || {};
  await sendMail({ host: s.host, port: s.port, secure: s.secure, user: s.user, pass: s.pass, from: s.from }, job.msg || {});
  return true;
});

// Print a bill or labels. silent = no print window. deviceName = the printer chosen in Settings (bill / label printer),
// pageSize = label size in microns, e.g. {width: 50000, height: 25000}.
ipcMain.handle('pos:print', (event, opts) => new Promise((resolve, reject) => {
  const o = opts || {}, job = { silent: !!o.silent, printBackground: true, margins: { marginType: 'none' } };
  if (typeof o.deviceName === 'string' && o.deviceName) job.deviceName = o.deviceName;
  if (o.pageSize && +o.pageSize.width > 0 && +o.pageSize.height > 0) job.pageSize = { width: Math.round(+o.pageSize.width), height: Math.round(+o.pageSize.height) };
  event.sender.print(job, (ok, reason) => (ok || reason === 'cancelled' ? resolve(true) : reject(new Error(reason || 'print failed'))));
}));
// Printers of this PC, for the bill printer / label printer choice in Settings
ipcMain.handle('pos:printers', async event => (await event.sender.getPrintersAsync()).map(p => ({ name: p.name, isDefault: !!p.isDefault })));

function menu() {
  if (process.platform !== 'darwin') { Menu.setApplicationMenu(null); return; }
  // Mac needs a menu for Copy / Paste / Quit shortcuts
  Menu.setApplicationMenu(Menu.buildFromTemplate([{ role: 'appMenu' }, { role: 'editMenu' }, { role: 'viewMenu' }, { role: 'windowMenu' }]));
}

app.whenReady().then(() => {
  menu();
  // Weighing scale (USB / serial): use the first serial port found
  session.defaultSession.on('select-serial-port', (event, portList, webContents, callback) => {
    event.preventDefault();
    callback(portList && portList.length ? portList[0].portId : '');
  });
  session.defaultSession.setPermissionCheckHandler((wc, permission) => permission === 'serial' || permission === 'clipboard-sanitized-write' || permission === 'media');
  session.defaultSession.setDevicePermissionHandler(details => details.deviceType === 'serial');
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});

app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
