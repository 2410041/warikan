<?php
/**
 * APIルーター
 * /api/{resource}/{action} 形式のリクエストを各ハンドラーへ振り分ける。
 */

declare(strict_types=1);

require_once __DIR__ . '/../lib/db.php';
require_once __DIR__ . '/../lib/response.php';
require_once __DIR__ . '/../lib/auth.php';
require_once __DIR__ . '/../lib/validator.php';
require_once __DIR__ . '/../lib/logger.php';
require_once __DIR__ . '/../lib/settlement_logic.php';
require_once __DIR__ . '/../lib/expense_helpers.php';

send_cors_headers();
ensure_session_started();

// 予期しない例外は500 JSONで返す
set_exception_handler(function ($e) {
    $debug = app_config()['debug'];
    json_error(
        'INTERNAL_ERROR',
        $debug ? $e->getMessage() : 'サーバーエラーが発生しました。',
        500
    );
});

// ---- パス解析 -------------------------------------------------
$uri  = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH);
$path = preg_replace('#^.*?/api/#', '', $uri); // "trips/create" 等
$path = trim($path, '/');
$segments = $path === '' ? [] : explode('/', $path);
$method   = $_SERVER['REQUEST_METHOD'] ?? 'GET';

$resource = $segments[0] ?? '';
$second   = $segments[1] ?? '';

// ---- ルーティング表 -------------------------------------------
// [メソッド, リソース, アクション] => ハンドラーファイル
$routes = [
    // auth (アカウント: ユーザー名+パスワードでログイン)
    'POST auth register' => 'auth/register.php',
    'POST auth login'    => 'auth/login.php',
    'POST auth logout'   => 'auth/logout.php',
    'GET auth me'        => 'auth/me.php',
    // trips
    'POST trips create'    => 'trips/create.php',
    'POST trips join'      => 'trips/join.php',
    'GET trips invite'     => 'trips/invite.php',
    'POST trips update'    => 'trips/update.php',
    'POST trips delete'    => 'trips/delete.php',
    'GET trips {id}'       => 'trips/show.php',
    // members
    'GET members'          => 'members/list.php',
    'POST members create'  => 'members/create.php',
    'POST members update'  => 'members/update.php',
    'POST members delete'  => 'members/delete.php',
    // expenses
    'GET expenses'         => 'expenses/list.php',
    'GET expenses {id}'    => 'expenses/show.php',
    'POST expenses create' => 'expenses/create.php',
    'POST expenses update' => 'expenses/update.php',
    'POST expenses delete' => 'expenses/delete.php',
    'POST expenses participant-paid' => 'expenses/participant_paid.php',
    // receipts
    'POST receipts upload'    => 'receipts/upload.php',
    'POST receipts ocr'       => 'receipts/ocr.php',
    'POST receipts retry-ocr' => 'receipts/retry_ocr.php',
    // settlement
    'GET settlement'          => 'settlement/get.php',
    'POST settlement paid'    => 'settlement/paid.php',
    'POST settlement unpaid'  => 'settlement/unpaid.php',
    // summary / sync
    'GET summary'          => 'summary/get.php',
    'GET sync'             => 'sync/get.php',
];

$pathParamId = null;
$key = null;

if ($second === '') {
    $key = "$method $resource";
} elseif (ctype_digit($second)) {
    $pathParamId = (int)$second;
    $key = "$method $resource {id}";
} else {
    $key = "$method $resource $second";
}

if ($key === null || !isset($routes[$key])) {
    json_error('NOT_FOUND', 'APIが見つかりません。', 404);
}

// ハンドラー内で使える変数: $pathParamId, $method
require __DIR__ . '/' . $routes[$key];
