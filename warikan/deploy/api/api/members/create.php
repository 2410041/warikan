<?php
/**
 * POST /api/members/create
 * body: { trip_id, name, icon_color? }
 * 代理追加用。user_idは未設定(NULL)のまま作成する
 * (本人が招待コードでログイン後、この名前を選んで自分のアカウントに紐付ける)。
 */

$in     = request_json();
$tripId = (int)($in['trip_id'] ?? 0);
require_member($tripId);

$name = (string)($in['name'] ?? '');
if ($err = validate_member_name($name)) {
    abort_validation(['name' => $err]);
}
$name = trim($name);

$pdo  = db();
$warning = null;
$stmt = $pdo->prepare(
    'SELECT id FROM members WHERE trip_id = :tid AND name = :name AND deleted_at IS NULL'
);
$stmt->execute([':tid' => $tripId, ':name' => $name]);
if ($stmt->fetch()) {
    if (empty($in['force'])) {
        json_error('DUPLICATE_NAME', '同じ名前のメンバーがすでにいます。追加する場合は名前を変えるか、そのまま追加を選んでください。', 409);
    }
    $warning = '同じ名前のメンバーがすでにいます。';
}

$stmt = $pdo->prepare(
    'INSERT INTO members (trip_id, name, icon_color, is_admin)
     VALUES (:tid, :name, :color, 0)'
);
$stmt->execute([
    ':tid'   => $tripId,
    ':name'  => $name,
    ':color' => normalize_color($in['icon_color'] ?? null),
]);

$stmt = $pdo->prepare('SELECT * FROM members WHERE id = :id');
$stmt->execute([':id' => (int)$pdo->lastInsertId()]);

json_ok(['member' => member_public($stmt->fetch()), 'warning' => $warning]);
