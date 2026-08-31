<?php
/**
 * POST /api/expenses/participant-paid
 * body: { expense_member_id }
 * その支払いを立て替えた本人(paid_by_member_id)だけが、対象参加者の受け取り済みを確定できる。
 * 一度確定すると変更不可(取り消し不可)。
 */

$in = request_json();
$id = (int)($in['expense_member_id'] ?? 0);

$pdo  = db();
$stmt = $pdo->prepare(
    'SELECT em.*, e.trip_id AS trip_id, e.paid_by_member_id AS paid_by_member_id, e.deleted_at AS expense_deleted_at
     FROM expense_members em
     INNER JOIN expenses e ON e.id = em.expense_id
     WHERE em.id = :id AND em.deleted_at IS NULL LIMIT 1'
);
$stmt->execute([':id' => $id]);
$row = $stmt->fetch();
if (!$row || $row['expense_deleted_at'] !== null) {
    json_error('NOT_FOUND', '対象が見つかりません。', 404);
}

$me = require_member((int)$row['trip_id']);

if ((int)$me['id'] !== (int)$row['paid_by_member_id']) {
    json_error('FORBIDDEN', '支払った本人のみ「受け取り済み」にできます。', 403);
}
if ($row['status'] === 'paid') {
    json_error('ALREADY_SETTLED', 'すでに受け取り済みです。', 409);
}

$stmt = $pdo->prepare(
    "UPDATE expense_members SET status = 'paid', settled_at = NOW(), updated_at = NOW() WHERE id = :id"
);
$stmt->execute([':id' => $id]);

// expense_membersだけの変更は差分同期(expenses.updated_at監視)では拾えないため、
// 親のexpensesも明示的にタッチする
$stmt = $pdo->prepare('UPDATE expenses SET updated_at = NOW() WHERE id = :eid');
$stmt->execute([':eid' => (int)$row['expense_id']]);

log_action((int)$row['trip_id'], (int)$row['expense_id'], (int)$me['id'], 'expense_member_paid', [
    'expense_member_id' => $id,
    'member_id'          => (int)$row['member_id'],
    'share_amount'       => (int)round((float)$row['share_amount']),
]);

$stmt = $pdo->prepare('SELECT * FROM expense_members WHERE id = :id');
$stmt->execute([':id' => $id]);
$updated = $stmt->fetch();

json_ok(['expense_member' => [
    'id'           => (int)$updated['id'],
    'expense_id'   => (int)$updated['expense_id'],
    'member_id'    => (int)$updated['member_id'],
    'share_amount' => (int)round((float)$updated['share_amount']),
    'status'       => $updated['status'],
    'settled_at'   => $updated['settled_at'],
]]);
