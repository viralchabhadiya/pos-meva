<?php
/* Sukhameva POS — send a report email for a shop (same password as sync).
 * POST {shop, key, msg: {to, subject, text, html, attachments:[{filename, content, contentType}]}} -> {ok} */
declare(strict_types=1);

header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');
header('Access-Control-Allow-Private-Network: true');
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
function out(int $code, array $body): void { http_response_code($code); echo json_encode($body, JSON_UNESCAPED_UNICODE); exit; }
if (($_SERVER['REQUEST_METHOD'] ?? '') === 'OPTIONS') { http_response_code(204); exit; }
if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') out(405, ['ok' => false, 'error' => 'Method not allowed']);

$conf = require __DIR__ . '/../config.php';
$password = (string) (getenv('SYNC_PASSWORD') ?: ($conf['password'] ?? ''));
if ($password === '' || $password === 'change-this-password') out(500, ['ok' => false, 'error' => 'Set a password in config.php first']);
$smtp = $conf['smtp'] ?? [];
foreach (['host', 'port', 'secure', 'user', 'pass', 'from'] as $k) { $e = getenv('SMTP_' . strtoupper($k)); if ($e !== false && $e !== '') $smtp[$k] = $e; }

$body = json_decode((string) file_get_contents('php://input', false, null, 0, 5 * 1024 * 1024), true);
if (!is_array($body)) out(400, ['ok' => false, 'error' => 'Bad request']);
$shop = strtolower(trim((string) ($body['shop'] ?? '')));
if (!preg_match('/^[a-z0-9_-]{1,40}$/', $shop)) out(400, ['ok' => false, 'error' => 'Bad shop ID']);
if (!hash_equals(hash('sha256', $password), hash('sha256', (string) ($body['key'] ?? '')))) { sleep(1); out(401, ['ok' => false, 'error' => 'Wrong password']); }

$m = is_array($body['msg'] ?? null) ? $body['msg'] : [];
$to = trim((string) ($m['to'] ?? ''));
if (!filter_var($to, FILTER_VALIDATE_EMAIL)) out(400, ['ok' => false, 'error' => 'Bad email address']);

// at most 30 emails an hour per shop, so the server can never be used to send spam (same rule as server.js)
$dir = rtrim((string) (getenv('DATA_DIR') ?: ($conf['data_dir'] ?? (__DIR__ . '/../data'))), '/');
try {
    if (!is_dir($dir)) @mkdir($dir, 0775, true);
    if (!file_exists("$dir/.htaccess")) @file_put_contents("$dir/.htaccess", "Require all denied\nDeny from all\n");
    $db = new PDO('sqlite:' . $dir . '/pos.sqlite', null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
    $db->exec('PRAGMA busy_timeout = 10000');
    $db->exec('CREATE TABLE IF NOT EXISTS mails (shop TEXT NOT NULL, t INTEGER NOT NULL)');
    $db->prepare('DELETE FROM mails WHERE t < ?')->execute([time() - 3600]);
    $q = $db->prepare('SELECT COUNT(*) FROM mails WHERE shop = ?'); $q->execute([$shop]); $sentThisHour = (int) $q->fetchColumn(); $q->closeCursor();
    if ($sentThisHour >= 30) out(429, ['ok' => false, 'error' => 'Too many emails this hour']);
    $db->prepare('INSERT INTO mails (shop, t) VALUES (?, ?)')->execute([$shop, time()]);
    $q = $db = null;
} catch (PDOException $e) { /* no database here: the email still goes */ }
$subject = mb_substr((string) ($m['subject'] ?? 'Report'), 0, 200);
$atts = [];
foreach (array_slice(is_array($m['attachments'] ?? null) ? $m['attachments'] : [], 0, 5) as $a) {
    $atts[] = ['name' => substr(preg_replace('/[^\w.-]/', '_', (string) ($a['filename'] ?? 'file.csv')), 0, 80), 'content' => (string) ($a['content'] ?? '')];
}
$from = (string) (($smtp['from'] ?? '') ?: ($smtp['user'] ?? '') ?: ('pos@' . ($_SERVER['SERVER_NAME'] ?? 'localhost')));

/* build the MIME message */
$id = bin2hex(random_bytes(12));
$enc = fn(string $s) => preg_match('/^[\x20-\x7e]*$/', $s) ? $s : '=?UTF-8?B?' . base64_encode($s) . '?=';
$b64 = fn(string $s) => rtrim(chunk_split(base64_encode($s), 76, "\r\n"));
$headers = ["From: {$enc($from)}", 'MIME-Version: 1.0', "Content-Type: multipart/mixed; boundary=\"mix_$id\"", "Message-ID: <$id@sukhameva-pos>", 'Date: ' . date('r')];
$parts = ["--mix_$id", "Content-Type: multipart/alternative; boundary=\"alt_$id\"", '',
    "--alt_$id", 'Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: base64', '', $b64((string) ($m['text'] ?? '')),
    "--alt_$id", 'Content-Type: text/html; charset=UTF-8', 'Content-Transfer-Encoding: base64', '', $b64((string) (($m['html'] ?? '') ?: ($m['text'] ?? ''))),
    "--alt_$id--"];
foreach ($atts as $a) {
    array_push($parts, "--mix_$id", "Content-Type: text/csv; name=\"{$a['name']}\"", 'Content-Transfer-Encoding: base64',
        "Content-Disposition: attachment; filename=\"{$a['name']}\"", '', $b64($a['content']));
}
$parts[] = "--mix_$id--";
$mimeBody = implode("\r\n", $parts) . "\r\n";

/* send: SMTP if configured, otherwise PHP mail() */
function smtp_send(array $s, string $from, string $to, string $data): void {
    $secure = $s['secure'] ?? 'ssl'; $port = (int) ($s['port'] ?? ($secure === 'ssl' ? 465 : 587));
    $ctx = stream_context_create(['ssl' => ['verify_peer' => empty($s['insecure']), 'verify_peer_name' => empty($s['insecure']), 'SNI_enabled' => true]]);
    $fp = @stream_socket_client(($secure === 'ssl' ? 'ssl://' : 'tcp://') . $s['host'] . ':' . $port, $en, $es, 20, STREAM_CLIENT_CONNECT, $ctx);
    if (!$fp) throw new RuntimeException("connect failed: $es");
    stream_set_timeout($fp, 30);
    // a reply ends with "250 text" or a bare "250" line ("250-" lines continue)
    $read = function () use ($fp): array { $txt = ''; $l = ''; while (($l = fgets($fp, 2048)) !== false) { $txt .= $l; if (preg_match('/^\d{3}(?:[ \r\n]|$)/', $l)) break; } return [(int) substr($l ?: '000', 0, 3), $txt]; };
    $cmd = function (?string $c, array $ok) use ($fp, $read): string { if ($c !== null) fwrite($fp, $c . "\r\n"); [$code, $txt] = $read(); if (!in_array($code, $ok, true)) throw new RuntimeException("SMTP $code " . trim($txt)); return $txt; };
    $cmd(null, [220]);
    $host = gethostname() ?: 'localhost';
    $ehlo = $cmd("EHLO $host", [250]);
    if ($secure === 'starttls') { $cmd('STARTTLS', [220]); if (!stream_socket_enable_crypto($fp, true, STREAM_CRYPTO_METHOD_TLS_CLIENT)) throw new RuntimeException('TLS failed'); $ehlo = $cmd("EHLO $host", [250]); }
    if (!empty($s['user'])) { $cmd('AUTH LOGIN', [334]); $cmd(base64_encode($s['user']), [334]); $cmd(base64_encode((string) ($s['pass'] ?? '')), [235]); }
    preg_match('/<([^>]+)>/', $from, $mm); $fromAddr = $mm[1] ?? $from;
    $cmd("MAIL FROM:<$fromAddr>", [250]); $cmd("RCPT TO:<$to>", [250, 251]); $cmd('DATA', [354]);
    $cmd(preg_replace('/^\./m', '..', str_replace(["\r\n", "\n"], ["\n", "\r\n"], $data)) . "\r\n.", [250]);
    fwrite($fp, "QUIT\r\n"); fclose($fp);
}
try {
    if (!empty($smtp['host'])) smtp_send($smtp, $from, $to, implode("\r\n", array_merge($headers, ["To: $to", "Subject: {$enc($subject)}"])) . "\r\n\r\n" . $mimeBody);
    elseif (!@mail($to, $enc($subject), $mimeBody, implode("\r\n", $headers))) throw new RuntimeException('mail() failed - set smtp in config.php');
    out(200, ['ok' => true]);
} catch (Throwable $e) { out(502, ['ok' => false, 'error' => 'Email failed: ' . $e->getMessage()]); }
