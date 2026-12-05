<?php
/* Sukhameva POS — sync endpoint for normal PHP hosting (cPanel etc.). PHP 7.4+ with PDO SQLite.
 * Same protocol as server/server.js:  POST {shop, key, since, changes:[{c, r}]}  ->  {ok, rev, changes}
 * GET ?ping=1 -> {ok:true} */
declare(strict_types=1);

header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');
header('Access-Control-Allow-Private-Network: true');
header('Access-Control-Max-Age: 86400');
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

function out(int $code, array $body): void { http_response_code($code); echo json_encode($body, JSON_UNESCAPED_UNICODE); exit; }

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
if ($method === 'OPTIONS') { http_response_code(204); exit; }
if ($method === 'GET') out(200, ['ok' => true, 'app' => 'sukhameva-pos-sync-php', 'time' => (int) round(microtime(true) * 1000)]);
if ($method !== 'POST') out(405, ['ok' => false, 'error' => 'Method not allowed']);

$conf = require __DIR__ . '/../config.php';
$password = (string) (getenv('SYNC_PASSWORD') ?: ($conf['password'] ?? ''));
if ($password === '' || $password === 'change-this-password') out(500, ['ok' => false, 'error' => 'Set a password in config.php first']);
$dir = rtrim((string) (getenv('DATA_DIR') ?: ($conf['data_dir'] ?? (__DIR__ . '/../data'))), '/');
if (!is_dir($dir) && !@mkdir($dir, 0775, true)) out(500, ['ok' => false, 'error' => 'Data folder is not writable']);
if (!file_exists("$dir/.htaccess")) @file_put_contents("$dir/.htaccess", "Require all denied\nDeny from all\n");

$db = new PDO('sqlite:' . $dir . '/pos.sqlite', null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
$db->exec('PRAGMA busy_timeout = 10000');
$db->exec('PRAGMA journal_mode = WAL');
$db->exec('CREATE TABLE IF NOT EXISTS shops (shop TEXT PRIMARY KEY, rev INTEGER NOT NULL DEFAULT 0)');
$db->exec('CREATE TABLE IF NOT EXISTS records (shop TEXT NOT NULL, col TEXT NOT NULL, id TEXT NOT NULL, rev INTEGER NOT NULL,
           updated_at INTEGER NOT NULL, data TEXT NOT NULL, PRIMARY KEY (shop, col, id))');
$db->exec('CREATE INDEX IF NOT EXISTS records_rev ON records (shop, rev)');
$db->exec('CREATE TABLE IF NOT EXISTS fails (ip TEXT PRIMARY KEY, n INTEGER NOT NULL, t INTEGER NOT NULL)');

// lock out an address after 10 wrong passwords for 10 minutes
$ip = $_SERVER['REMOTE_ADDR'] ?? '';
$now = time();
$f = $db->prepare('SELECT n, t FROM fails WHERE ip = ?'); $f->execute([$ip]); $fail = $f->fetch(PDO::FETCH_ASSOC); $f->closeCursor(); $f = null;
if ($fail && $now - (int) $fail['t'] > 600) { $db->prepare('DELETE FROM fails WHERE ip = ?')->execute([$ip]); $fail = null; }
if ($fail && (int) $fail['n'] >= 10) out(429, ['ok' => false, 'error' => 'Too many wrong passwords. Wait 10 minutes.']);

$raw = file_get_contents('php://input', false, null, 0, 60 * 1024 * 1024);
$body = json_decode((string) $raw, true);
if (!is_array($body)) out(400, ['ok' => false, 'error' => 'Bad request']);
$shop = strtolower(trim((string) ($body['shop'] ?? '')));
if (!preg_match('/^[a-z0-9_-]{1,40}$/', $shop)) out(400, ['ok' => false, 'error' => 'Shop ID: only a-z, 0-9, - and _']);
if (!hash_equals(hash('sha256', $password), hash('sha256', (string) ($body['key'] ?? '')))) {
    $db->prepare('INSERT INTO fails (ip, n, t) VALUES (?, 1, ?) ON CONFLICT(ip) DO UPDATE SET n = n + 1, t = excluded.t')->execute([$ip, $now]);
    out(401, ['ok' => false, 'error' => 'Wrong password']);
}

$COLS = ['products', 'customers', 'sales', 'payments', 'stock', 'expenses', 'supay', 'closings'];
$since = (int) ($body['since'] ?? 0);
$changes = is_array($body['changes'] ?? null) ? $body['changes'] : [];
$pushed = [];

$db->beginTransaction();
try {
    $db->prepare('INSERT OR IGNORE INTO shops (shop, rev) VALUES (?, 0)')->execute([$shop]);
    $q = $db->prepare('SELECT rev FROM shops WHERE shop = ?'); $q->execute([$shop]);
    $rev = (int) $q->fetchColumn();
    $q->closeCursor();
    $get = $db->prepare('SELECT updated_at FROM records WHERE shop = ? AND col = ? AND id = ?');
    $put = $db->prepare('INSERT OR REPLACE INTO records (shop, col, id, rev, updated_at, data) VALUES (?, ?, ?, ?, ?, ?)');
    foreach ($changes as $ch) {
        if (!is_array($ch) || !in_array($ch['c'] ?? '', $COLS, true) || !is_array($ch['r'] ?? null)) continue;
        $r = $ch['r'];
        $id = $r['id'] ?? null;
        if (!is_string($id) || $id === '' || strlen($id) > 80) continue;
        $upd = (int) ($r['updatedAt'] ?? 0);
        $get->execute([$shop, $ch['c'], $id]);
        $old = $get->fetchColumn();
        $get->closeCursor();
        if ($old === false || $upd >= (int) $old) {   // newest edit wins
            $rev++;
            $put->execute([$shop, $ch['c'], $id, $rev, $upd, json_encode($r, JSON_UNESCAPED_UNICODE)]);
            $pushed[$ch['c'] . '/' . $id] = true;
        }
    }
    $db->prepare('UPDATE shops SET rev = ? WHERE shop = ?')->execute([$rev, $shop]);
    $db->commit();
} catch (Throwable $e) {
    $db->rollBack();
    out(500, ['ok' => false, 'error' => 'Server error']);
}

$get = $put = $q = null; // finish statements so VACUUM can run
// daily backup copy of the database
$bdir = "$dir/backups";
if (!is_dir($bdir)) @mkdir($bdir, 0775, true);
$bf = "$bdir/pos-" . date('Y-m-d') . '.sqlite';
if ($pushed && !file_exists($bf)) { try { $db->exec("VACUUM INTO " . $db->quote($bf)); } catch (Throwable $e) { /* old SQLite: skip */ } }

// changes newer than the device's last sync, oldest first; with "max" in parts (the device asks again while more = true)
$max = min(max((int) ($body['max'] ?? 0), 0), 20000);
$sel = $db->prepare('SELECT rev, col, id, data FROM records WHERE shop = ? AND rev > ? ORDER BY rev');
$sel->execute([$shop, $since]);
$outChanges = [];
$more = false; $lastRev = $rev;
while ($row = $sel->fetch(PDO::FETCH_ASSOC)) {
    if (isset($pushed[$row['col'] . '/' . $row['id']])) continue;
    if ($max > 0 && count($outChanges) >= $max) { $more = true; break; }
    $outChanges[] = ['c' => $row['col'], 'r' => json_decode($row['data'], true)];
    $lastRev = (int) $row['rev'];
}
$sel->closeCursor();
out(200, ['ok' => true, 'rev' => $more ? $lastRev : $rev, 'more' => $more, 'changes' => $outChanges, 'time' => (int) round(microtime(true) * 1000)]);
