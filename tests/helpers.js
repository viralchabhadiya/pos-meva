/* Shared helpers for the browser tests. */
const path = require('path');
const fs = require('fs');
const OUT = path.join(__dirname, 'out') + '/';
fs.mkdirSync(OUT, { recursive: true });
const APP_URL = 'file://' + path.resolve(__dirname, '..', 'app', 'index.html');

function checker() {
  const fails = []; let n = 0;
  const check = (name, cond, info) => {
    n++;
    if (cond) console.log('  ✔', name);
    else { fails.push(name); console.log('  ✖ FAIL:', name, info !== undefined ? '→ ' + JSON.stringify(info).slice(0, 300) : ''); }
  };
  const finish = (errors) => {
    if (errors && errors.length) check('no JavaScript errors', false, errors);
    else n++, console.log('  ✔ no JavaScript errors');
    console.log(fails.length ? `\nRESULT: FAIL — ${fails.length} of ${n}: ${fails.join(', ')}` : `\nRESULT: PASS — ${n} checks`);
    return fails.length ? 1 : 0;
  };
  return { check, finish };
}
async function openApp(browser, opts) {
  const ctx = await browser.newContext(Object.assign({ viewport: { width: 1366, height: 800 }, acceptDownloads: true }, opts || {}));
  const page = await ctx.newPage();
  page.errors = [];
  page.on('pageerror', e => page.errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/favicon|net::ERR|Failed to load resource/.test(m.text())) page.errors.push('console: ' + m.text()); });
  await page.addInitScript(() => {
    window.__printed = 0; window.print = () => { window.__printed++; window.__printHtml = document.getElementById('print').innerHTML; };
    window.open = u => { window.__opened = u; };
    window.__spoken = []; window.speechSynthesis && (window.speechSynthesis.speak = u => window.__spoken.push(u.text));
  });
  return { ctx, page };
}
async function load(page, url, skip = true) {
  await page.goto(url || APP_URL);
  await page.waitForSelector('#nav button');
  if (skip) { await page.waitForSelector('[data-act="wizSkip"]'); await page.click('[data-act="wizSkip"]'); await page.waitForSelector('.tile'); }
}
const human = async (page, text) => page.keyboard.type(String(text), { delay: 90 });        // a person typing
const scan = async (page, code) => { await page.keyboard.type(code, { delay: 1 }); await page.keyboard.press('Enter'); }; // USB scanner
const txt = s => String(s || '').replace(/\s+/g, ' ').trim();
const nos = s => String(s || '').replace(/\s+/g, '');

module.exports = { OUT, APP_URL, checker, openApp, load, human, scan, txt, nos };
