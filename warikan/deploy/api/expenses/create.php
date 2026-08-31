<?php
/**
 * POST /api/expenses/create
 * body: {
 *   trip_id, title, amount, category, memo?, expense_date,
 *   paid_by_member_id, participant_member_ids: [..],
 *   receipt_image_path?, ocr_text?, ocr_status?
 * }
 */

$in     = request_json();
$tripId = (int)($in['trip_id'] ?? 0);
$me     = require_member($tripId);

$errors = validate_expense($in);
if ($errors) {
    abort_validation($errors);
}

$pdo = db();
$participantIds = validate_participants($pdo, $tripId, $in);

$amount = (int)$in['amount'];
$shares = split_amount($amount, $participantIds);

$validOcrStatus = ['none', 'pending', 'success', 'failed', 'manual'];
$ocrStatus = in_array($in['ocr_status'] ?? '', $validOcrStatus, true) ? $in['ocr_status'] : 'none';

$pdo->beginTransaction();
try {
    $stmt = $pdo->prepare(
        'INSERT INTO expenses
           (trip_id, paid_by_member_id, title, category, amount, expense_date, memo,
            receipt_image_path, ocr_text, ocr_status)
         VALUES
           (:tid, :paid_by, :title, :category, :amount, :date, :memo,
            :receipt, :ocr_text, :ocr_status)'
    );
    $stmt->execute([
        ':tid'        => $tripId,
        ':paid_by'    => (int)$in['paid_by_member_id'],
        ':title'      => trim($in['title']),
        ':category'   => $in['category'],
        ':amount'     => $amount,
        ':date'       => $in['expense_date'],
        ':memo'       => isset($in['memo']) ? (string)$in['memo'] : null,
        ':receipt'    => !empty($in['receipt_image_path']) ? (string)$in['receipt_image_path'] : null,
        ':ocr_text'   => isset($in['ocr_text']) ? (string)$in['ocr_text'] : null,
        ':ocr_status' => $ocrStatus,
    ]);
    $expenseId = (int)$pdo->lastInsertId();

    upsert_expense_members($pdo, $expenseId, $shares);

    $after = expense_snapshot($expenseId);
    log_expense($tripId, $expenseId, 'create', null, $after, (int)$me['id']);

    $pdo->commit();
} catch (Throwable $e) {
    $pdo->rollBack();
    throw $e;
}

json_ok(['expense' => $after]);
