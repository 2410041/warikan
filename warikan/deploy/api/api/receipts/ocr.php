<?php
/**
 * POST /api/receipts/ocr
 * OCR結果(ブラウザのTesseract.jsで実行済み)を支払いに保存する。
 * 金額候補は保存せず、編集時に ocr_text からクライアント側で再計算する。
 * body: { expense_id, ocr_text?, ocr_status }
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

$me = require_member((int)$expense['trip_id']);

$validStatus = ['none', 'pending', 'success', 'failed', 'manual'];
$status = (string)($in['ocr_status'] ?? '');
if (!in_array($status, $validStatus, true)) {
    abort_validation(['ocr_status' => 'ocr_statusが不正です。']);
}

$stmt = $pdo->prepare(
    'UPDATE expenses SET ocr_text = :text, ocr_status = :status, updated_at = NOW()
     WHERE id = :id'
);
$stmt->execute([
    ':text'   => isset($in['ocr_text']) ? (string)$in['ocr_text'] : null,
    ':status' => $status,
    ':id'     => $expenseId,
]);

log_action((int)$expense['trip_id'], $expenseId, (int)$me['id'], 'ocr_save', [
    'ocr_status' => $status,
]);

json_ok(['updated' => true]);
