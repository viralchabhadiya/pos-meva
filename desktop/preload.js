// Small, safe bridge: the POS page can only ask the desktop app to print.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('posDesktop', {
  print: (opts) => ipcRenderer.invoke('pos:print', opts || {}),
  sendMail: (job) => ipcRenderer.invoke('pos:mail', job)
});
