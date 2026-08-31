<?php
/**
 * 支払いデータのAPI返却用ヘルパー
 */

/**
 * expenses行の配列に割り勘対象(participants)とhas_receiptを付与し、金額を整数化する。
 * 配列は参照渡しで書き換える。
 */
function attach_participants(PDO $pdo, array &$expenses): void
{
    foreach ($expenses as &$e) {
        $e['amount'] = (int)round((float)$e['amount']);
        $e['participants'] = [];
        $e['has_receipt']  = $e['receipt_image_path'] !== null && $e['receipt_image_path'] !== '';
    }
    unset($e);

    if (!$expenses) {
        return;
    }

    $ids = array_column($expenses, 'id');
    $placeholders = implode(',', array_fill(0, count($ids), '?'));
    $stmt = $pdo->prepare(
        "SELECT id, expense_id, member_id, share_amount, status, settled_at FROM expense_members
         WHERE expense_id IN ($placeholders) AND deleted_at IS NULL ORDER BY id"
    );
    $stmt->execute($ids);
    $byExpense = [];
    foreach ($stmt->fetchAll() as $row) {
        $byExpense[(int)$row['expense_id']][] = [
            'id'           => (int)$row['id'],
            'member_id'    => (int)$row['member_id'],
            'share_amount' => (int)round((float)$row['share_amount']),
            'status'       => $row['status'],
            'settled_at'   => $row['settled_at'],
        ];
    }
    foreach ($expenses as &$e) {
        $e['participants'] = $byExpense[(int)$e['id']] ?? [];
    }
    unset($e);
}

/**
 * 割り勘対象・支払者がその旅行の有効メンバーであることを確認。
 * 不正なら400で終了する。
 * @return array 正規化済み参加メンバーID配列
 */
function validate_participants(PDO $pdo, int $tripId, array $in): array
{
    $participantIds = array_values(array_unique(array_map('intval', $in['participant_member_ids'])));
    $checkIds = array_unique(array_merge($participantIds, [(int)$in['paid_by_member_id']]));
    $placeholders = implode(',', array_fill(0, count($checkIds), '?'));
    $stmt = $pdo->prepare(
        "SELECT COUNT(*) AS cnt FROM members
         WHERE trip_id = ? AND deleted_at IS NULL AND id IN ($placeholders)"
    );
    $stmt->execute(array_merge([$tripId], $checkIds));
    if ((int)$stmt->fetch()['cnt'] !== count($checkIds)) {
        abort_validation(['participant_member_ids' => '無効なメンバーが含まれています。']);
    }
    return $participantIds;
}

/**
 * expense_members を目的の割り勘構成に合わせて更新する。
 * UNIQUE(expense_id, member_id) 制約があるため、論理削除済み行は復活(deleted_at=NULL)させる。
 * @param array $shares [member_id => share]
 */
function upsert_expense_members(PDO $pdo, int $expenseId, array $shares): void
{
    // 既存行(論理削除済み含む)を取得
    $stmt = $pdo->prepare(
        'SELECT id, member_id, share_amount, deleted_at FROM expense_members WHERE expense_id = :eid'
    );
    $stmt->execute([':eid' => $expenseId]);
    $existing = [];
    foreach ($stmt->fetchAll() as $row) {
        $existing[(int)$row['member_id']] = $row;
    }

    // 金額が変わらない更新: 受け取り状態(status/settled_at)はそのまま保持
    $updateKeepStatus = $pdo->prepare(
        'UPDATE expense_members
         SET share_amount = :share, deleted_at = NULL, updated_at = NOW()
         WHERE id = :id'
    );
    // 金額が変わる更新: 確定済みの受け取り状態は意味を失うのでunpaidに戻す
    $updateResetStatus = $pdo->prepare(
        "UPDATE expense_members
         SET share_amount = :share, deleted_at = NULL, updated_at = NOW(),
             status = 'unpaid', settled_at = NULL
         WHERE id = :id"
    );
    $insert = $pdo->prepare(
        'INSERT INTO expense_members (expense_id, member_id, share_amount)
         VALUES (:eid, :mid, :share)'
    );
    $softDelete = $pdo->prepare(
        'UPDATE expense_members SET deleted_at = NOW(), updated_at = NOW() WHERE id = :id'
    );

    foreach ($shares as $mid => $share) {
        if (isset($existing[$mid])) {
            $row = $existing[$mid];
            $amountChanged = (int)round((float)$row['share_amount']) !== $share;
            $stmt = $amountChanged ? $updateResetStatus : $updateKeepStatus;
            $stmt->execute([':share' => $share, ':id' => $row['id']]);
        } else {
            $insert->execute([':eid' => $expenseId, ':mid' => $mid, ':share' => $share]);
        }
    }
    foreach ($existing as $mid => $row) {
        if (!isset($shares[$mid]) && $row['deleted_at'] === null) {
            $softDelete->execute([':id' => $row['id']]);
        }
    }
}
