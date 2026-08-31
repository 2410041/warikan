<?php
/**
 * POST /api/settlement/paid
 * body: { settlement_id }
 * 受け取る側(to_member_id)本人のみが「受け取り済み」を確認できる。
 * status='paid' + settled_at を記録。一度確定すると変更不可(settlement/unpaid.php参照)。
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

if ((int)$me['id'] !== (int)$settlement['to_member_id']) {
    json_error('FORBIDDEN', '受け取る本人のみ「受け取り済み」にできます。', 403);
}
if ($settlement['status'] === 'paid') {
    json_error('ALREADY_SETTLED', 'すでに受け取り済みです。', 409);
}

$stmt = $pdo->prepare(
    "UPDATE settlements SET status = 'paid', settled_at = NOW(), updated_at = NOW() WHERE id = :id"
);
$stmt->execute([':id' => $id]);

// 誰が精算済みにしたかを履歴に記録
log_action((int)$settlement['trip_id'], null, (int)$me['id'], 'settle_paid', [
    'settlement_id'  => $id,
    'from_member_id' => (int)$settlement['from_member_id'],
    'to_member_id'   => (int)$settlement['to_member_id'],
    'amount'         => (int)round((float)$settlement['amount']),
]);

$stmt = $pdo->prepare('SELECT * FROM settlements WHERE id = :id');
$stmt->execute([':id' => $id]);
json_ok(['settlement' => settlement_public($stmt->fetch())]);
