<?php
/**
 * POST /api/receipts/retry-ocr
 * OCRを再実行するために状態をpendingへ戻す(実行はクライアント側)。
 * body: { expense_id }
 */

$in        = request_json();
$expenseId = (int)($in['expense_id'] ?? 0);

$pdo  = db();
$stmt = $pdo->prepare('SELECT * FROM expenses WHERE id = :id AND deleted_at IS NULL LIMIT 1');
$stmt->execute([':id' => $expenseId]);
$expense = $stmt->fetch();
if (!$expense) {
    json_error('EXPENSE_NOT_FOUND', '支払いが見つかりません。', 404);
}
if (empty($expense['receipt_image_path'])) {
    json_error('NO_RECEIPT', 'レシート画像が登録されていません。');
}

require_member((int)$expense['trip_id']);

$stmt = $pdo->prepare(
    'UPDATE expenses SET ocr_status = :status, updated_at = NOW() WHERE id = :id'
);
$stmt->execute([':status' => 'pending', ':id' => $expenseId]);

json_ok([
    'receipt_image_path' => $expense['receipt_image_path'],
    'ocr_status'         => 'pending',
]);
