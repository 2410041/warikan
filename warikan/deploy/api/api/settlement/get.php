<?php
/**
 * GET /api/settlement?trip_id=xxx
 * 収支計算 + 最少送金案の生成・保存・返却
 */

$tripId = (int)($_GET['trip_id'] ?? 0);
require_member($tripId);

$pdo = db();

$balances  = calc_balances($pdo, $tripId);
$transfers = calc_transfers($balances['balance']);

$pdo->beginTransaction();
try {
    $settlements = sync_settlements($pdo, $tripId, $transfers);
    $pdo->commit();
} catch (Throwable $e) {
    $pdo->rollBack();
    throw $e;
}

// メンバーごとの集計 (論理削除済みメンバーも過去の支払いがあれば含める)
$stmt = $pdo->prepare('SELECT * FROM members WHERE trip_id = :tid ORDER BY id');
$stmt->execute([':tid' => $tripId]);
$memberSummaries = [];
foreach ($stmt->fetchAll() as $m) {
    $mid = (int)$m['id'];
    $paid = $balances['paid'][$mid] ?? 0;
    $owes = $balances['owes'][$mid] ?? 0;
    if ($m['deleted_at'] !== null && $paid === 0 && $owes === 0) {
        continue;
    }
    $memberSummaries[] = [
        'member_id'  => $mid,
        'name'       => $m['name'],
        'icon_color' => $m['icon_color'],
        'paid'       => $paid,
        'owes'       => $owes,
        'balance'    => $paid - $owes,
    ];
}

json_ok([
    'members'     => $memberSummaries,
    'settlements' => $settlements,
]);
