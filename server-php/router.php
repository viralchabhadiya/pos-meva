<?php
// Only for testing with PHP's built-in server:  php -S localhost:8098 router.php
$p = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
if (preg_match('#^/api/(sync|ping)(\.php)?/?$#', $p)) { require __DIR__ . '/api/sync.php'; return true; }
if (preg_match('#^/api/email(\.php)?/?$#', $p)) { require __DIR__ . '/api/email.php'; return true; }
if (preg_match('#^/(config\.php|data/)#', $p)) { http_response_code(403); return true; }
return false;
