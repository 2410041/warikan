<?php
/**
 * POST /api/expenses/update
 * body: create と同じ + expense_id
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
$me     = require_member($tripId);

$errors = validate_expense($in);
if ($errors) {
    abort_validation($errors);
}

$participantIds = validate_participants($pdo, $tripId, $in);

$amount = (int)$in['amount'];
$shares = split_amount($amount, $participantIds);

$validOcrStatus = ['none', 'pending', 'success', 'failed', 'manual'];

$before = expense_snapshot($expenseId);

$pdo->beginTransaction();
try {
    // 割り勘対象のみの変更でも updated_at を確実に進めるため明示的に NOW() を設定
    $stmt = $pdo->prepare(
        'UPDATE expenses SET
           paid_by_member_id = :paid_by, title = :title, category = :category,
           amount = :amount, expense_date = :date, memo = :memo,
           receipt_image_path = :receipt,
           ocr_text = :ocr_text, ocr_status = :ocr_status,
           updated_at = NOW()
         WHERE id = :id'
    );
    $stmt->execute([
        ':paid_by'    => (int)$in['paid_by_member_id'],
        ':title'      => trim($in['title']),
        ':category'   => $in['category'],
        ':amount'     => $amount,
        ':date'       => $in['expense_date'],
        ':memo'       => isset($in['memo']) ? (string)$in['memo'] : null,
        // キーが送られてきた場合はその値を採用 (nullでレシート削除)。未送信なら現状維持
        ':receipt'    => array_key_exists('receipt_image_path', $in)
                            ? ($in['receipt_image_path'] !== null && $in['receipt_image_path'] !== ''
                                ? (string)$in['receipt_image_path'] : null)
                            : $current['receipt_image_path'],
        ':ocr_text'   => array_key_exists('ocr_text', $in)
                            ? ($in['ocr_text'] !== null ? (string)$in['ocr_text'] : null)
                            : $current['ocr_text'],
        ':ocr_status' => array_key_exists('ocr_status', $in)
                            ? (in_array($in['ocr_status'], $validOcrStatus, true) ? $in['ocr_status'] : 'none')
                            : $current['ocr_status'],
        ':id'         => $expenseId,
    ]);

    // 割り勘対象を更新 (UNIQUE制約対応のupsert)
    upsert_expense_members($pdo, $expenseId, $shares);

    $after = expense_snapshot($expenseId);
    log_expense($tripId, $expenseId, 'update', $before, $after, (int)$me['id']);

    $pdo->commit();
} catch (Throwable $e) {
    $pdo->rollBack();
    throw $e;
}

json_ok(['expense' => $after]);
