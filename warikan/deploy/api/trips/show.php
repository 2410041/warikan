<?php
/**
 * GET /api/trips/{id}
 * 旅行詳細 + メンバー一覧
 */

$tripId = (int)$pathParamId;
require_member($tripId);

$pdo  = db();
$stmt = $pdo->prepare('SELECT * FROM trips WHERE id = :id AND deleted_at IS NULL LIMIT 1');
$stmt->execute([':id' => $tripId]);
$trip = $stmt->fetch();
if (!$trip) {
    json_error('TRIP_NOT_FOUND', '旅行が見つかりません。', 404);
}

$stmt = $pdo->prepare(
    'SELECT * FROM members WHERE trip_id = :tid AND deleted_at IS NULL ORDER BY id'
);
$stmt->execute([':tid' => $tripId]);
$members = array_map('member_public', $stmt->fetchAll());

json_ok(['trip' => $trip, 'members' => $members]);
