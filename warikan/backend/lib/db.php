<?php
/**
 * PDO接続 (シングルトン)
 */

// PHPの date()/NOW()相当の基準を日本時間に統一(ロリポップのサーバーデフォルトはUTCのため)
date_default_timezone_set('Asia/Tokyo');

function db(): PDO
{
    static $pdo = null;
    if ($pdo !== null) {
        return $pdo;
    }
    $config = app_config()['db'];
    $driver = $config['driver'] ?? 'mysql';
    try {
        if ($driver === 'sqlite') {
            // テスト用 (integration_test.php)。本番はmysqlを使用。
            $pdo = new PDO('sqlite:' . $config['dbname'], null, null, [
                PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
                PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            ]);
            $pdo->exec('PRAGMA foreign_keys = ON');
            // MySQLのNOW()互換関数を登録
            // (PHP8.5でsqliteCreateFunction()は非推奨だが後方互換のため@で警告のみ抑制)
            @$pdo->sqliteCreateFunction('NOW', function () {
                return date('Y-m-d H:i:s');
            }, 0);
        } else {
            $dsn = sprintf(
                'mysql:host=%s;port=%d;dbname=%s;charset=%s',
                $config['host'],
                $config['port'],
                $config['dbname'],
                $config['charset']
            );
            $pdo = new PDO($dsn, $config['user'], $config['password'], [
                PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
                PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
                PDO::ATTR_EMULATE_PREPARES   => false,
            ]);
            // MySQLサーバー側のタイムゾーンがUTC等になっていても、
            // このセッションではNOW()が日本時間を返すように固定する
            $pdo->exec("SET time_zone = '+09:00'");
        }
    } catch (PDOException $e) {
        json_error('DB_CONNECTION_ERROR', 'データベースに接続できませんでした。', 500);
    }
    return $pdo;
}

function app_config(): array
{
    static $config = null;
    if ($config === null) {
        // WARIKAN_CONFIG で設定ファイルを差し替え可能(テスト・ステージング用)
        $path = getenv('WARIKAN_CONFIG') ?: __DIR__ . '/../config/config.php';
        $config = require $path;
    }
    return $config;
}

/**
 * サーバー現在時刻 (DATETIME文字列)。同期APIのserver_timeと揃えるためDBから取得
 */
function db_now(): string
{
    return db()->query('SELECT NOW() AS now')->fetch()['now'];
}
