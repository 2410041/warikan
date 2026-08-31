<?php
/**
 * PHPセッション(Cookie)によるアカウント認証。
 * $_SESSION['user_id'] = ログイン中のアカウント(users.id)。
 * 1アカウントが複数の旅行のmembersに(members.user_id経由で)紐づく。
 */

/** セッションが未開始なら開始する(Cookieの有効期限を長めに設定) */
function ensure_session_started(): void
{
    if (session_status() === PHP_SESSION_ACTIVE) {
        return;
    }
    $lifetime = 60 * 60 * 24 * 180; // 180日
    session_set_cookie_params([
        'lifetime' => $lifetime,
        'path'     => '/',
        'secure'   => (($_SERVER['HTTPS'] ?? '') !== '' && ($_SERVER['HTTPS'] ?? '') !== 'off'),
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
    session_start();
}

/** ログイン成功時にセッションへ記録する */
function login_user(int $userId): void
{
    $_SESSION['user_id'] = $userId;
}

/** ログアウト(アカウント全体) */
function logout_user(): void
{
    unset($_SESSION['user_id']);
}

/**
 * セッションからログイン中のアカウントを取得する。失敗時は401で終了。
 */
function require_login(): array
{
    $userId = $_SESSION['user_id'] ?? null;
    if ($userId === null) {
        json_error('UNAUTHORIZED', 'ログインしていません。', 401);
    }
    $stmt = db()->prepare('SELECT * FROM users WHERE id = :id AND deleted_at IS NULL LIMIT 1');
    $stmt->execute([':id' => $userId]);
    $user = $stmt->fetch();
    if (!$user) {
        unset($_SESSION['user_id']);
        json_error('UNAUTHORIZED', 'ログインしていません。', 401);
    }
    return $user;
}

/**
 * ログイン中のアカウントが $tripId のメンバーであることを確認し、そのmembers行を返す。
 * 失敗時は401/403で終了。
 */
function require_member(int $tripId): array
{
    $user = require_login();
    $stmt = db()->prepare(
        'SELECT * FROM members WHERE trip_id = :tid AND user_id = :uid AND deleted_at IS NULL LIMIT 1'
    );
    $stmt->execute([':tid' => $tripId, ':uid' => (int)$user['id']]);
    $member = $stmt->fetch();
    if (!$member) {
        json_error('FORBIDDEN', 'この旅行のメンバーではありません。', 403);
    }
    return $member;
}

/** 管理者(is_admin=1)であることを要求 */
function require_admin(int $tripId): array
{
    $member = require_member($tripId);
    if ((int)$member['is_admin'] !== 1) {
        json_error('FORBIDDEN', 'この操作は管理者のみ実行できます。', 403);
    }
    return $member;
}

/** 招待コード生成 (紛らわしい文字 0/O/1/I/L を除外した8文字) */
function generate_invite_code(): string
{
    $chars = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
    $code  = '';
    for ($i = 0; $i < 8; $i++) {
        $code .= $chars[random_int(0, strlen($chars) - 1)];
    }
    return $code;
}

/** メンバーをAPI返却用に整形 */
function member_public(array $m): array
{
    return [
        'id'         => (int)$m['id'],
        'trip_id'    => (int)$m['trip_id'],
        'user_id'    => $m['user_id'] !== null ? (int)$m['user_id'] : null,
        'name'       => $m['name'],
        'icon_color' => $m['icon_color'],
        'is_admin'   => (int)$m['is_admin'],
        'created_at' => $m['created_at'],
        'updated_at' => $m['updated_at'],
        'deleted_at' => $m['deleted_at'],
    ];
}

/** アカウントをAPI返却用に整形 (password_hashは含めない) */
function user_public(array $u): array
{
    return [
        'id'         => (int)$u['id'],
        'username'   => $u['username'],
        'created_at' => $u['created_at'],
    ];
}

/** ログイン中アカウントが参加している旅行一覧を、そのアカウントのmember情報付きで返す */
function fetch_my_trips(PDO $pdo, int $userId): array
{
    $stmt = $pdo->prepare(
        'SELECT t.id, t.name, t.start_date, t.end_date, t.invite_code,
                m.id AS member_id, m.name AS member_name,
                m.icon_color AS member_icon_color, m.is_admin AS member_is_admin
         FROM members m
         JOIN trips t ON t.id = m.trip_id
         WHERE m.user_id = :uid AND m.deleted_at IS NULL AND t.deleted_at IS NULL
         ORDER BY t.created_at DESC'
    );
    $stmt->execute([':uid' => $userId]);

    return array_map(function ($r) {
        return [
            'id'          => (int)$r['id'],
            'name'        => $r['name'],
            'start_date'  => $r['start_date'],
            'end_date'    => $r['end_date'],
            'invite_code' => $r['invite_code'],
            'member'      => [
                'id'         => (int)$r['member_id'],
                'name'       => $r['member_name'],
                'icon_color' => $r['member_icon_color'],
                'is_admin'   => (int)$r['member_is_admin'],
            ],
        ];
    }, $stmt->fetchAll());
}
