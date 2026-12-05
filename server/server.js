#!/usr/bin/env node
/* Sukhameva POS — sync server (optional).
 * - No npm install needed. Only Node.js 18+.
 * - Serves the POS app at http://<this-pc>:8080 (phones/tablets on same Wi-Fi can open it).
 * - POST /api/sync keeps every shop's data in server/data/<shop>.json (+ daily copy in data/backups).
 * Settings: server/config.json (made on first start) or env PORT / SYNC_PASSWORD / DATA_DIR. */
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = __dirname;
const APP_DIR = path.join(ROOT, '..', 'app');
const CONF_FILE = path.join(ROOT, 'config.json');
const COLS = new Set(['products', 'customers', 'sales', 'payments', 'stock', 'expenses', 'supay', 'closings']);
const { sendMail } = require('./smtp');
const MAX_BODY = 60 * 1024 * 1024;

let conf = {};
try { conf = JSON.parse(fs.readFileSync(CONF_FILE, 'utf8')); } catch (e) { /* first start */ }
if (!conf.password && !process.env.SYNC_PASSWORD) {
  conf.password = String(crypto.randomInt(100000, 1000000));
  conf.port = conf.port || 8080;
  fs.writeFileSync(CONF_FILE, JSON.stringify(conf, null, 2));
}
const PORT = +process.env.PORT || +conf.port || 8080;
const PASSWORD = String(process.env.SYNC_PASSWORD || conf.password);
const DATA_DIR = process.env.DATA_DIR || conf.dataDir || path.join(ROOT, 'data');
const BACKUP_DIR = path.join(DATA_DIR, 'backups');
/* SMTP for emailing reports: config.json "smtp": {host, port, secure, user, pass, from} or env SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER, SMTP_PASS, SMTP_FROM */
const SMTP = Object.assign({}, conf.smtp || {}, Object.fromEntries(Object.entries({
  host: process.env.SMTP_HOST, port: process.env.SMTP_PORT, secure: process.env.SMTP_SECURE, user: process.env.SMTP_USER,
  pass: process.env.SMTP_PASS, from: process.env.SMTP_FROM, insecure: process.env.SMTP_INSECURE === '1' ? true : undefined
}).filter(([, v]) => v !== undefined)));
fs.mkdirSync(BACKUP_DIR, { recursive: true });

/* ---------- storage: one JSON file per shop, kept in memory ---------- */
const shops = new Map();
const fileOf = shop => path.join(DATA_DIR, shop + '.json');
function load(shop) {
  if (shops.has(shop)) return shops.get(shop);
  let d;
  try { d = JSON.parse(fs.readFileSync(fileOf(shop), 'utf8')); } catch (e) { d = { rev: 0, cols: {} }; }
  shops.set(shop, d);
  return d;
}
function save(shop, d) {
  const f = fileOf(shop);
  fs.writeFileSync(f + '.tmp', JSON.stringify(d));
  fs.renameSync(f + '.tmp', f);
  const day = new Date().toISOString().slice(0, 10);
  const bf = path.join(BACKUP_DIR, `${shop}-${day}.json`);
  if (!fs.existsSync(bf)) fs.copyFileSync(f, bf);
}

/* ---------- small security helpers ---------- */
const fails = new Map(); // ip -> {n, t}
function tooManyFails(ip) {
  const f = fails.get(ip);
  if (!f) return false;
  if (Date.now() - f.t > 10 * 60 * 1000) { fails.delete(ip); return false; }
  return f.n >= 10;
}
function addFail(ip) { const f = fails.get(ip) || { n: 0, t: Date.now() }; f.n++; f.t = Date.now(); fails.set(ip, f); }
function passOk(given) {
  const a = crypto.createHash('sha256').update(String(given || '')).digest();
  const b = crypto.createHash('sha256').update(PASSWORD).digest();
  return crypto.timingSafeEqual(a, b);
}

/* ---------- http ---------- */
function send(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(body);
}
function cors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Access-Control-Allow-Private-Network', 'true');
  res.setHeader('Access-Control-Max-Age', '86400');
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', c => { size += c.length; if (size > MAX_BODY) { reject(new Error('too big')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

/* read JSON body and check shop id + password; returns {body, shop} or null (reply already sent) */
async function authed(req, res) {
  const ip = req.socket.remoteAddress || '';
  if (tooManyFails(ip)) { send(res, 429, { ok: false, error: 'Too many wrong passwords. Wait 10 minutes.' }); return null; }
  let body;
  try { body = JSON.parse(await readBody(req)); } catch (e) { send(res, 400, { ok: false, error: 'Bad request' }); return null; }
  const shop = String(body.shop || '').toLowerCase().trim();
  if (!/^[a-z0-9_-]{1,40}$/.test(shop)) { send(res, 400, { ok: false, error: 'Shop ID: only a-z, 0-9, - and _' }); return null; }
  if (!passOk(body.key)) { addFail(ip); send(res, 401, { ok: false, error: 'Wrong password' }); return null; }
  return { body, shop };
}

const mailLog = new Map(); // shop -> send times (max 30 emails an hour, so the server can never be used for spam)
async function handleEmail(req, res) {
  const a = await authed(req, res); if (!a) return;
  const m = a.body.msg || {};
  if (!SMTP.host) return send(res, 503, { ok: false, error: 'Email is not set up on the server (smtp in config.json)' });
  const to = String(m.to || '').trim();
  if (!/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(to)) return send(res, 400, { ok: false, error: 'Bad email address' });
  // only real send attempts count towards the hourly limit
  const now = Date.now(), sent = (mailLog.get(a.shop) || []).filter(x => now - x < 3600e3);
  if (sent.length >= 30) return send(res, 429, { ok: false, error: 'Too many emails this hour' });
  sent.push(now); mailLog.set(a.shop, sent);
  const atts = (Array.isArray(m.attachments) ? m.attachments : []).slice(0, 5)
    .map(x => ({ filename: String(x.filename || 'file.csv').replace(/[^\w.-]/g, '_').slice(0, 80), content: String(x.content || ''), contentType: /^[\w.+-]+\/[\w.+-]+$/.test(x.contentType || '') ? x.contentType : 'text/plain' }));
  try {
    await sendMail(SMTP, { to, subject: String(m.subject || 'Report').slice(0, 200), text: String(m.text || ''), html: String(m.html || ''), attachments: atts });
    send(res, 200, { ok: true });
  } catch (e) { console.error('email failed:', e.message); send(res, 502, { ok: false, error: 'Email failed: ' + e.message }); }
}

async function handleSync(req, res) {
  const a = await authed(req, res); if (!a) return;
  const { body, shop } = a;

  const d = load(shop);
  const since = +body.since || 0;
  const changes = Array.isArray(body.changes) ? body.changes : [];
  const pushed = new Set();
  let changed = false;
  for (const ch of changes) {
    if (!ch || !COLS.has(ch.c) || !ch.r || typeof ch.r.id !== 'string' || ch.r.id.length > 80) continue;
    const col = d.cols[ch.c] || (d.cols[ch.c] = {});
    const ex = col[ch.r.id];
    // newest edit wins
    if (!ex || (+ch.r.updatedAt || 0) >= (+ex.r.updatedAt || 0)) {
      d.rev++;
      col[ch.r.id] = { rev: d.rev, r: ch.r };
      pushed.add(ch.c + '/' + ch.r.id);
      changed = true;
    }
  }
  if (changed) save(shop, d);
  // changes newer than the device's last sync, oldest first; with "max" in parts (the device asks again while more = true)
  const all = [];
  for (const c in d.cols) for (const id in d.cols[c]) {
    const e = d.cols[c][id];
    if (e.rev > since && !pushed.has(c + '/' + id)) all.push({ rev: e.rev, c, r: e.r });
  }
  all.sort((x, y) => x.rev - y.rev);
  const max = Math.min(Math.max(+body.max || 0, 0), 20000);
  const more = max > 0 && all.length > max, page = more ? all.slice(0, max) : all;
  send(res, 200, { ok: true, rev: more ? page[page.length - 1].rev : d.rev, more, changes: page.map(x => ({ c: x.c, r: x.r })), time: Date.now() });
}

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2', '.woff': 'font/woff', '.webp': 'image/webp'
};
function serveStatic(req, res) {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p === '/') p = '/index.html';
  const file = path.normalize(path.join(APP_DIR, p));
  if (!file.startsWith(APP_DIR + path.sep)) { res.writeHead(403); return res.end('Forbidden'); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(data);
  });
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://x');
    if (url.pathname.startsWith('/api/')) {
      cors(res);
      if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }
      if (url.pathname === '/api/ping') return send(res, 200, { ok: true, app: 'sukhameva-pos-sync', time: Date.now() });
      if (url.pathname === '/api/sync' && req.method === 'POST') return await handleSync(req, res);
      if (url.pathname === '/api/email' && req.method === 'POST') return await handleEmail(req, res);
      return send(res, 404, { ok: false, error: 'Not found' });
    }
    if (req.method === 'GET' || req.method === 'HEAD') return serveStatic(req, res);
    res.writeHead(405); res.end();
  } catch (e) {
    console.error(e);
    if (!res.headersSent) send(res, 500, { ok: false, error: 'Server error' });
  }
});

server.listen(PORT, () => {
  const os = require('os');
  const ips = Object.values(os.networkInterfaces()).flat().filter(i => i && i.family === 'IPv4' && !i.internal).map(i => i.address);
  console.log('');
  console.log('  ==============================================');
  console.log('   Sukhameva POS sync server is running');
  console.log('  ==============================================');
  console.log('   Open POS on this PC :  http://localhost:' + PORT);
  for (const ip of ips) console.log('   Other PC / mobile   :  http://' + ip + ':' + PORT);
  console.log('');
  console.log('   In POS > Settings > Online sync, write:');
  console.log('     Server address :  http://' + (ips[0] || 'localhost') + ':' + PORT);
  console.log('     Shop ID        :  any name, e.g. myshop (same on every PC)');
  console.log('     Password       :  ' + (process.env.SYNC_PASSWORD ? '(from SYNC_PASSWORD)' : PASSWORD));
  console.log('');
  console.log('   Data folder: ' + DATA_DIR);
  console.log('   Email reports: ' + (SMTP.host ? 'via ' + SMTP.host : 'off (add "smtp" to config.json to turn on)'));
  console.log('   Keep this window open. Close it to stop the server.');
  console.log('');
});
