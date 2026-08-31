<?php
/**
 * expense_logs への操作履歴書き込み
 * カラム: trip_id / expense_id(NULL可) / member_id(NULL可) / action / detail(JSON) / created_at
 * expense_logs は追加記録専用(更新・削除しない)。
 */

/**
 * 支払いの現在状態(割り勘対象込み)をスナップショットとして取得
 */
function expense_snapshot(int $expenseId): ?array
{
    $stmt = db()->prepare('SELECT * FROM expenses WHERE id = :id LIMIT 1');
    $stmt->execute([':id' => $expenseId]);
    $expense = $stmt->fetch();
    if (!$expense) {
        return null;
    }
    $expense['amount'] = (int)round((float)$expense['amount']);
    $stmt = db()->prepare(
        'SELECT id, member_id, share_amount, status, settled_at FROM expense_members
         WHERE expense_id = :id AND deleted_at IS NULL ORDER BY id'
    );
    $stmt->execute([':id' => $expenseId]);
    $expense['participants'] = array_map(function ($r) {
        return [
            'id'           => (int)$r['id'],
            'member_id'    => (int)$r['member_id'],
            'share_amount' => (int)round((float)$r['share_amount']),
            'status'       => $r['status'],
            'settled_at'   => $r['settled_at'],
        ];
    }, $stmt->fetchAll());
    return $expense;
}

/**
 * 操作履歴を記録
 * @param string $action create|update|delete|restore|settle_paid|settle_unpaid など
 * @param mixed  $detail 変更内容(配列を渡すとJSONで保存)
 */
function log_action(int $tripId, ?int $expenseId, ?int $memberId, string $action, $detail = null): void
{
    $stmt = db()->prepare(
        'INSERT INTO expense_logs (trip_id, expense_id, member_id, action, detail)
         VALUES (:tid, :eid, :mid, :action, :detail)'
    );
    $stmt->execute([
        ':tid'    => $tripId,
        ':eid'    => $expenseId,
        ':mid'    => $memberId,
        ':action' => $action,
        ':detail' => $detail === null ? null : json_encode($detail, JSON_UNESCAPED_UNICODE),
    ]);
}

/**
 * 支払い操作の履歴 (before/after を detail に保存)
 */
function log_expense(int $tripId, int $expenseId, string $action, ?array $before, ?array $after, int $memberId): void
{
    log_action($tripId, $expenseId, $memberId, $action, [
        'before' => $before,
        'after'  => $after,
    ]);
}
