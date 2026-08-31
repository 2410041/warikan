<?php
/**
 * 環境設定
 * ロリポップのユーザー専用ページで確認したDB情報に書き換えてください。
 */
return [
    'db' => [
        'host'     => 'mysql401.phy.lolipop.lan',
        'port'     => 3306,
        'dbname'   => 'LAA1658851-warikan',
        'user'     => 'LAA1658851',
        'password' => '2024Gakusei',
        'charset'  => 'utf8mb4',
    ],

    // レシート画像
    'upload' => [
        // api/ から見た保存先ディレクトリ(公開領域に置く)
        'dir'           => __DIR__ . '/../uploads/receipts',
        // ブラウザからアクセスするURLのプレフィックス (/deploy/ 配下で公開)
        'url_prefix'    => '/deploy/uploads/receipts',
        'max_bytes'     => 10 * 1024 * 1024, // 10MB
        'allowed_mimes' => [
            'image/jpeg' => 'jpg',
            'image/png'  => 'png',
            'image/webp' => 'webp',
            'image/heic' => 'heic',
        ],
    ],

    // CORS: 同一ドメイン運用なら空配列でOK。開発時はViteのURLを追加
    'cors_allowed_origins' => [
        'http://localhost:5173',
    ],

    'debug' => false, // trueで500エラー時に詳細メッセージを返す(本番はfalse)
];
