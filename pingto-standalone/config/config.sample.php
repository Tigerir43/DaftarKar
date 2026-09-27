<?php
/**
 * Example configuration. The installer (/install) generates config/config.php
 * automatically — this file is only a reference for manual setups.
 * After creating config.php manually, also create storage/install.lock.
 */

return [
    'db' => [
        'host'   => 'localhost',
        'port'   => 3306,
        'name'   => 'cpaneluser_pingto',
        'user'   => 'cpaneluser_pingto',
        'pass'   => 'change-me',
        'prefix' => 'pt_',
    ],
    'app' => [
        'url'      => 'https://pingto.ir',          // no trailing slash
        'key'      => 'generate-64-random-hex-chars', // bin2hex(random_bytes(32))
        'debug'    => false,
        'timezone' => 'Asia/Tehran',
    ],
];
