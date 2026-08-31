<?php
/**
 * GET /api/summary?trip_id=xxx
 * 集計: 総支出 / 1人あたり / カテゴリ別 / 日付別 / 支払者別 / 未精算 / レシート・OCR件数
 */

$tripId = (int)($_GET['trip_id'] ?? 0);
require_member($tripId);

$pdo = db();

// 総支出・件数・レシート/OCR件数
$stmt = $pdo->prepare(
    "SELECT COALESCE(SUM(amount),0) AS total, COUNT(*) AS cnt,
            SUM(CASE WHEN receipt_image_path IS NOT NULL AND receipt_image_path <> '' THEN 1 ELSE 0 END) AS receipt_cnt,
            SUM(CASE WHEN ocr_status <> 'none' THEN 1 ELSE 0 END) AS ocr_cnt
     FROM expenses WHERE trip_id = :tid AND deleted_at IS NULL"
);
$stmt->execute([':tid' => $tripId]);
$totals = $stmt->fetch();
$totalAmount = (int)round((float)$totals['total']);

// 有効メンバー数 (1人あたり計算用)
$stmt = $pdo->prepare(
    'SELECT COUNT(*) AS cnt FROM members WHERE trip_id = :tid AND deleted_at IS NULL'
);
$stmt->execute([':tid' => $tripId]);
$memberCount = (int)$stmt->fetch()['cnt'];

// カテゴリ別
$stmt = $pdo->prepare(
    'SELECT category, SUM(amount) AS total, COUNT(*) AS cnt
     FROM expenses WHERE trip_id = :tid AND deleted_at IS NULL
     GROUP BY category ORDER BY total DESC'
);
$stmt->execute([':tid' => $tripId]);
$byCategory = array_map(function ($r) {
    $r['total'] = (int)round((float)$r['total']);
    return $r;
}, $stmt->fetchAll());

// 日付別
$stmt = $pdo->prepare(
    'SELECT expense_date, SUM(amount) AS total, COUNT(*) AS cnt
     FROM expenses WHERE trip_id = :tid AND deleted_at IS NULL
     GROUP BY expense_date ORDER BY expense_date'
);
$stmt->execute([':tid' => $tripId]);
$byDate = array_map(function ($r) {
    $r['total'] = (int)round((float)$r['total']);
    return $r;
}, $stmt->fetchAll());

// 支払者別
$stmt = $pdo->prepare(
    'SELECT e.paid_by_member_id AS member_id, m.name, m.icon_color,
            SUM(e.amount) AS total, COUNT(*) AS cnt
     FROM expenses e
     INNER JOIN members m ON m.id = e.paid_by_member_id
     WHERE e.trip_id = :tid AND e.deleted_at IS NULL
     GROUP BY e.paid_by_member_id, m.name, m.icon_color
     ORDER BY total DESC'
);
$stmt->execute([':tid' => $tripId]);
$byPayer = array_map(function ($r) {
    $r['total'] = (int)round((float)$r['total']);
    return $r;
}, $stmt->fetchAll());

// 未精算一覧
$stmt = $pdo->prepare(
    "SELECT * FROM settlements
     WHERE trip_id = :tid AND deleted_at IS NULL AND status = 'unpaid'
     ORDER BY amount DESC"
);
$stmt->execute([':tid' => $tripId]);
$unpaid = array_map('settlement_public', $stmt->fetchAll());

// 各メンバーの負担額 (1人あたりの実負担)
$balances = calc_balances($pdo, $tripId);

json_ok([
    'total_amount'    => $totalAmount,
    'expense_count'   => (int)$totals['cnt'],
    'member_count'    => $memberCount,
    'per_person'      => $memberCount > 0 ? (int)round($totalAmount / $memberCount) : 0,
    'by_category'     => $byCategory,
    'by_date'         => $byDate,
    'by_payer'        => $byPayer,
    'unpaid'          => $unpaid,
    'receipt_count'   => (int)$totals['receipt_cnt'],
    'ocr_count'       => (int)$totals['ocr_cnt'],
    'owes_per_member' => $balances['owes'],
]);
