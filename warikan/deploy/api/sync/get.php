<?php
/**
 * GET /api/sync?trip_id=xxx&since=YYYY-MM-DD HH:MM:SS
 * updated_at ベースの差分同期API (WHERE updated_at > :since)。
 * since未指定なら全件(初回ロード)。
 * 論理削除された行 (deleted_at IS NOT NULL) も差分に含めて削除を伝搬する。
 * ※ 取りこぼし防止のため、境界は1秒だけ重複させて比較する。
 */

$tripId = (int)($_GET['trip_id'] ?? 0);
require_member($tripId);

$since = isset($_GET['since']) ? trim((string)$_GET['since']) : '';
$hasSince = $since !== '' && preg_match('/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/', $since);

$pdo = db();

// 同一秒更新の取りこぼし防止: 1秒だけ重複させる (updated_at > since - 1s)
$sinceParam = null;
if ($hasSince) {
    $sinceParam = date('Y-m-d H:i:s', strtotime($since) - 1);
}

$serverTime = db_now();

// trip 本体
if ($hasSince) {
    $stmt = $pdo->prepare('SELECT * FROM trips WHERE id = :tid AND updated_at > :since');
    $stmt->execute([':tid' => $tripId, ':since' => $sinceParam]);
} else {
    $stmt = $pdo->prepare('SELECT * FROM trips WHERE id = :tid');
    $stmt->execute([':tid' => $tripId]);
}
$trip = $stmt->fetch() ?: null;

// members
if ($hasSince) {
    $stmt = $pdo->prepare(
        'SELECT * FROM members WHERE trip_id = :tid AND updated_at > :since ORDER BY id'
    );
    $stmt->execute([':tid' => $tripId, ':since' => $sinceParam]);
} else {
    $stmt = $pdo->prepare(
        'SELECT * FROM members WHERE trip_id = :tid AND deleted_at IS NULL ORDER BY id'
    );
    $stmt->execute([':tid' => $tripId]);
}
$members = array_map('member_public', $stmt->fetchAll());

// expenses (+ 割り勘対象)
// 割り勘対象(expense_members)だけが変わった場合もAPI側で expenses.updated_at を
// 明示的に進めているため、expenses の updated_at 監視で拾える。
if ($hasSince) {
    $stmt = $pdo->prepare(
        'SELECT * FROM expenses WHERE trip_id = :tid AND updated_at > :since ORDER BY id'
    );
    $stmt->execute([':tid' => $tripId, ':since' => $sinceParam]);
} else {
    $stmt = $pdo->prepare(
        'SELECT * FROM expenses WHERE trip_id = :tid AND deleted_at IS NULL ORDER BY id'
    );
    $stmt->execute([':tid' => $tripId]);
}
$expenses = $stmt->fetchAll();
attach_participants($pdo, $expenses);

// settlements
if ($hasSince) {
    $stmt = $pdo->prepare(
        'SELECT * FROM settlements WHERE trip_id = :tid AND updated_at > :since ORDER BY id'
    );
    $stmt->execute([':tid' => $tripId, ':since' => $sinceParam]);
} else {
    $stmt = $pdo->prepare(
        'SELECT * FROM settlements WHERE trip_id = :tid AND deleted_at IS NULL ORDER BY id'
    );
    $stmt->execute([':tid' => $tripId]);
}
$settlements = array_map('settlement_public', $stmt->fetchAll());

$hasChanges = $trip !== null || $members || $expenses || $settlements;

json_ok([
    'server_time' => $serverTime,
    'trip'        => $trip,
    'members'     => $members,
    'expenses'    => $expenses,
    'settlements' => $settlements,
    'has_changes' => (bool)$hasChanges,
    'full'        => !$hasSince,
]);
