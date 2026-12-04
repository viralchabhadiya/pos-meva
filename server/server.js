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
const COLS = new Set(['products', 'customers', 'sales', 'payments', 'stock', 'expenses', 'supay']);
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

async function handleSync(req, res) {
  const ip = req.socket.remoteAddress || '';
  if (tooManyFails(ip)) return send(res, 429, { ok: false, error: 'Too many wrong passwords. Wait 10 minutes.' });
  let body;
  try { body = JSON.parse(await readBody(req)); } catch (e) { return send(res, 400, { ok: false, error: 'Bad request' }); }
  const shop = String(body.shop || '').toLowerCase().trim();
  if (!/^[a-z0-9_-]{1,40}$/.test(shop)) return send(res, 400, { ok: false, error: 'Shop ID: only a-z, 0-9, - and _' });
  if (!passOk(body.key)) { addFail(ip); return send(res, 401, { ok: false, error: 'Wrong password' }); }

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
  const out = [];
  for (const c in d.cols) for (const id in d.cols[c]) {
    const e = d.cols[c][id];
    if (e.rev > since && !pushed.has(c + '/' + id)) out.push({ c, r: e.r });
  }
  send(res, 200, { ok: true, rev: d.rev, changes: out, time: Date.now() });
}

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json'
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
  console.log('   Keep this window open. Close it to stop the server.');
  console.log('');
});
