<?php
/**
 * POST /api/expenses/delete  (論理削除: deleted_at = NOW())
 * body: { expense_id }
 */

$in        = request_json();
$expenseId = (int)($in['expense_id'] ?? 0);

$pdo  = db();
$stmt = $pdo->prepare('SELECT * FROM expenses WHERE id = :id AND deleted_at IS NULL LIMIT 1');
$stmt->execute([':id' => $expenseId]);
$current = $stmt->fetch();
if (!$current) {
    json_error('EXPENSE_NOT_FOUND', '支払いが見つかりません。', 404);
}

$tripId = (int)$current['trip_id'];
$me = require_member($tripId);

$before = expense_snapshot($expenseId);

$pdo->beginTransaction();
try {
    $stmt = $pdo->prepare(
        'UPDATE expenses SET deleted_at = NOW(), updated_at = NOW() WHERE id = :id'
    );
    $stmt->execute([':id' => $expenseId]);

    log_expense($tripId, $expenseId, 'delete', $before, null, (int)$me['id']);
    $pdo->commit();
} catch (Throwable $e) {
    $pdo->rollBack();
    throw $e;
}

json_ok(['deleted' => true]);
