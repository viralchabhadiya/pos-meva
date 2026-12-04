<?php
// Sukhameva POS — PHP sync settings. CHANGE THE PASSWORD before uploading.
return [
    'password' => 'change-this-password',
    // where data is kept (folder must be writable). Default: ./data next to this file.
    'data_dir' => __DIR__ . '/data',
    // Email reports (optional). Gmail: host smtp.gmail.com, port 465, secure 'ssl', your Gmail + an App Password.
    // Leave host empty to use the hosting's own PHP mail() instead.
    'smtp' => [
        'host' => '',
        'port' => 465,
        'secure' => 'ssl',   // 'ssl' (465), 'starttls' (587) or 'none'
        'user' => '',
        'pass' => '',
        'from' => '',
    ],
];
