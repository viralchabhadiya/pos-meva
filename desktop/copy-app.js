// Copies the shared POS web app (../app) into ./www before running or packaging.
const fs = require('fs');
const path = require('path');
const src = path.join(__dirname, '..', 'app');
const dst = path.join(__dirname, 'www');
fs.rmSync(dst, { recursive: true, force: true });
fs.cpSync(src, dst, { recursive: true });
fs.mkdirSync(path.join(__dirname, 'lib'), { recursive: true });
fs.copyFileSync(path.join(__dirname, '..', 'server', 'smtp.js'), path.join(__dirname, 'lib', 'smtp.js'));
console.log('Copied app ->', dst, '+ lib/smtp.js');
