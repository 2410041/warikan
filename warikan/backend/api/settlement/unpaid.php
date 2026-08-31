<?php
/**
 * POST /api/settlement/unpaid
 * body: { settlement_id }
 * 「受け取り済み」は受け取る本人の確定操作のため、一度確定すると変更不可(取り消し不可)。
 */

$in = request_json();
$id = (int)($in['settlement_id'] ?? 0);

$pdo  = db();
$stmt = $pdo->prepare('SELECT * FROM settlements WHERE id = :id AND deleted_at IS NULL LIMIT 1');
$stmt->execute([':id' => $id]);
$settlement = $stmt->fetch();
if (!$settlement) {
    json_error('SETTLEMENT_NOT_FOUND', '精算データが見つかりません。再計算してください。', 404);
}

$me = require_member((int)$settlement['trip_id']);

if ($settlement['status'] === 'paid') {
    json_error('ALREADY_SETTLED', '受け取り済みになった精算は変更できません。', 409);
}

$stmt = $pdo->prepare(
    "UPDATE settlements SET status = 'unpaid', settled_at = NULL, updated_at = NOW() WHERE id = :id"
);
$stmt->execute([':id' => $id]);

log_action((int)$settlement['trip_id'], null, (int)$me['id'], 'settle_unpaid', [
    'settlement_id' => $id,
]);

$stmt = $pdo->prepare('SELECT * FROM settlements WHERE id = :id');
$stmt->execute([':id' => $id]);
json_ok(['settlement' => settlement_public($stmt->fetch())]);
