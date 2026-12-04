// Copies the shared POS web app (../app) into ./www for the mobile app.
const fs = require('fs');
const path = require('path');
const src = path.join(__dirname, '..', 'app');
const dst = path.join(__dirname, 'www');
fs.rmSync(dst, { recursive: true, force: true });
fs.cpSync(src, dst, { recursive: true });
fs.rmSync(path.join(dst, 'sw.js'), { force: true }); // service worker not needed inside the app
console.log('Copied app ->', dst);
