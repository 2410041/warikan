<?php
/**
 * GET /api/trips/invite?code=XXXXXXXX
 * 参加前に旅行情報とメンバー一覧を確認する (トークン不要)
 */

$code = strtoupper(trim((string)($_GET['code'] ?? '')));
if ($code === '') {
    abort_validation(['code' => '招待コードを指定してください。']);
}

$pdo  = db();
$stmt = $pdo->prepare(
    'SELECT id, name, start_date, end_date, currency, invite_code
     FROM trips WHERE invite_code = :code AND deleted_at IS NULL LIMIT 1'
);
$stmt->execute([':code' => $code]);
$trip = $stmt->fetch();
if (!$trip) {
    json_error('TRIP_NOT_FOUND', '招待コードに一致する旅行が見つかりません。', 404);
}

$stmt = $pdo->prepare(
    'SELECT id, trip_id, user_id, name, icon_color, is_admin, created_at, updated_at, deleted_at
     FROM members WHERE trip_id = :tid AND deleted_at IS NULL ORDER BY id'
);
$stmt->execute([':tid' => $trip['id']]);
$members = array_map('member_public', $stmt->fetchAll());

json_ok(['trip' => $trip, 'members' => $members]);
