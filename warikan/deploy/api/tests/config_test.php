<?php
/** テスト専用設定 (SQLite) */
return [
    'db' => [
        'driver' => 'sqlite',
        'dbname' => sys_get_temp_dir() . '/warikan_test.sqlite',
    ],
    'upload' => [
        'dir'           => sys_get_temp_dir() . '/warikan_test_uploads',
        'url_prefix'    => '/uploads/receipts',
        'max_bytes'     => 10 * 1024 * 1024,
        'allowed_mimes' => [
            'image/jpeg' => 'jpg',
            'image/png'  => 'png',
            'image/webp' => 'webp',
        ],
    ],
    'cors_allowed_origins' => [],
    'debug' => true,
];
