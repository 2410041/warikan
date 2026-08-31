<?php
/**
 * GET /api/expenses/{id}
 * 支払い詳細 (割り勘対象・変更履歴付き)
 */

$expenseId = (int)$pathParamId;

$pdo  = db();
$stmt = $pdo->prepare('SELECT * FROM expenses WHERE id = :id LIMIT 1');
$stmt->execute([':id' => $expenseId]);
$expense = $stmt->fetch();
if (!$expense) {
    json_error('EXPENSE_NOT_FOUND', '支払いが見つかりません。', 404);
}

require_member((int)$expense['trip_id']);

$rows = [$expense];
attach_participants($pdo, $rows);
$expense = $rows[0];

$stmt = $pdo->prepare(
    'SELECT id, action, detail, member_id, created_at
     FROM expense_logs WHERE expense_id = :id ORDER BY id DESC LIMIT 50'
);
$stmt->execute([':id' => $expenseId]);
$logs = $stmt->fetchAll();

json_ok(['expense' => $expense, 'logs' => $logs]);
