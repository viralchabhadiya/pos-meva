// Small, safe bridge: the POS page can only ask the desktop app to print, list printers and send a report email.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('posDesktop', {
  print: (opts) => ipcRenderer.invoke('pos:print', opts || {}),
  printers: () => ipcRenderer.invoke('pos:printers'),
  sendMail: (job) => ipcRenderer.invoke('pos:mail', job)
});
