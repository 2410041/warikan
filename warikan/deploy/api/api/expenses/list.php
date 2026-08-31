<?php
/**
 * GET /api/expenses?trip_id=xxx
 * 絞り込み: category, member_id(支払者), date_from, date_to, q(検索)
 * ソート: sort=created|amount|date, order=asc|desc
 */

$tripId = (int)($_GET['trip_id'] ?? 0);
require_member($tripId);

$where  = ['e.trip_id = :tid', 'e.deleted_at IS NULL'];
$params = [':tid' => $tripId];

if (!empty($_GET['category'])) {
    $where[] = 'e.category = :category';
    $params[':category'] = (string)$_GET['category'];
}
if (!empty($_GET['member_id'])) {
    $where[] = 'e.paid_by_member_id = :mid';
    $params[':mid'] = (int)$_GET['member_id'];
}
if (!empty($_GET['date_from'])) {
    $where[] = 'e.expense_date >= :date_from';
    $params[':date_from'] = (string)$_GET['date_from'];
}
if (!empty($_GET['date_to'])) {
    $where[] = 'e.expense_date <= :date_to';
    $params[':date_to'] = (string)$_GET['date_to'];
}
if (!empty($_GET['q'])) {
    $where[] = '(e.title LIKE :q OR e.memo LIKE :q)';
    $params[':q'] = '%' . str_replace(['%', '_'], ['\\%', '\\_'], (string)$_GET['q']) . '%';
}

$sortMap = [
    'created' => 'e.created_at',
    'amount'  => 'e.amount',
    'date'    => 'e.expense_date',
];
$sortCol = $sortMap[$_GET['sort'] ?? 'created'] ?? 'e.created_at';
$order   = strtolower((string)($_GET['order'] ?? 'desc')) === 'asc' ? 'ASC' : 'DESC';

$sql = "SELECT e.* FROM expenses e
        WHERE " . implode(' AND ', $where) . "
        ORDER BY $sortCol $order, e.id DESC";

$pdo  = db();
$stmt = $pdo->prepare($sql);
$stmt->execute($params);
$expenses = $stmt->fetchAll();

// 割り勘対象を一括取得して付与
attach_participants($pdo, $expenses);

json_ok(['expenses' => $expenses]);
