<?php
/**
 * 精算計算ロジック
 *  - 均等割+端数配分
 *  - 送金回数が最少(最大 n-1 回)になる貪欲法
 *  - settlements テーブル(status/settled_at/deleted_at)への反映
 */

/**
 * 金額を人数で均等割し、端数(余り)を先頭から1円ずつ配分する。
 * @param int   $amount    金額(円)
 * @param array $memberIds 割り勘対象メンバーID(順序を保持)
 * @return array [member_id => share]
 */
function split_amount(int $amount, array $memberIds): array
{
    $n = count($memberIds);
    if ($n === 0) {
        return [];
    }
    $base      = intdiv($amount, $n);
    $remainder = $amount - $base * $n;
    $shares    = [];
    foreach (array_values($memberIds) as $i => $mid) {
        $shares[(int)$mid] = $base + ($i < $remainder ? 1 : 0);
    }
    return $shares;
}

/**
 * 旅行全体の収支を計算する。
 * @return array{paid: array, owes: array, balance: array}  member_id => 円
 */
function calc_balances(PDO $pdo, int $tripId): array
{
    $paid = [];
    $owes = [];

    // メンバー全員を0円で初期化(論理削除済み含む: 過去の支払いに登場しうるため)
    $stmt = $pdo->prepare('SELECT id FROM members WHERE trip_id = :tid');
    $stmt->execute([':tid' => $tripId]);
    foreach ($stmt->fetchAll() as $row) {
        $paid[(int)$row['id']] = 0;
        $owes[(int)$row['id']] = 0;
    }

    // 支払った額
    $stmt = $pdo->prepare(
        'SELECT paid_by_member_id AS mid, SUM(amount) AS total
         FROM expenses WHERE trip_id = :tid AND deleted_at IS NULL
         GROUP BY paid_by_member_id'
    );
    $stmt->execute([':tid' => $tripId]);
    foreach ($stmt->fetchAll() as $row) {
        $paid[(int)$row['mid']] = (int)round((float)$row['total']);
    }

    // 負担額
    $stmt = $pdo->prepare(
        'SELECT em.member_id AS mid, SUM(em.share_amount) AS total
         FROM expense_members em
         INNER JOIN expenses e ON e.id = em.expense_id
         WHERE e.trip_id = :tid AND e.deleted_at IS NULL AND em.deleted_at IS NULL
         GROUP BY em.member_id'
    );
    $stmt->execute([':tid' => $tripId]);
    foreach ($stmt->fetchAll() as $row) {
        $owes[(int)$row['mid']] = (int)round((float)$row['total']);
    }

    $balance = [];
    foreach ($paid as $mid => $p) {
        $balance[$mid] = $p - ($owes[$mid] ?? 0);
    }
    return ['paid' => $paid, 'owes' => $owes, 'balance' => $balance];
}

/**
 * 送金回数が少なくなる精算案を貪欲法で作る。
 * @param array $balance member_id => 差額(正=受け取る / 負=払う)
 * @return array [['from'=>id,'to'=>id,'amount'=>int], ...]
 */
function calc_transfers(array $balance): array
{
    $debtors   = []; // 払う側 [mid, 残額(正の値)]
    $creditors = []; // 受け取る側 [mid, 残額]
    foreach ($balance as $mid => $b) {
        if ($b < 0) {
            $debtors[] = ['mid' => $mid, 'rest' => -$b];
        } elseif ($b > 0) {
            $creditors[] = ['mid' => $mid, 'rest' => $b];
        }
    }
    // 金額の大きい順に処理すると回数が減りやすい
    usort($debtors, function ($a, $b) { return $b['rest'] <=> $a['rest']; });
    usort($creditors, function ($a, $b) { return $b['rest'] <=> $a['rest']; });

    $transfers = [];
    $di = 0;
    $ci = 0;
    while ($di < count($debtors) && $ci < count($creditors)) {
        $pay = min($debtors[$di]['rest'], $creditors[$ci]['rest']);
        if ($pay > 0) {
            $transfers[] = [
                'from'   => $debtors[$di]['mid'],
                'to'     => $creditors[$ci]['mid'],
                'amount' => $pay,
            ];
        }
        $debtors[$di]['rest']   -= $pay;
        $creditors[$ci]['rest'] -= $pay;
        if ($debtors[$di]['rest'] === 0) {
            $di++;
        }
        if ($creditors[$ci]['rest'] === 0) {
            $ci++;
        }
    }
    return $transfers;
}

/** settlements 行をAPI返却用に整形 (金額を整数化) */
function settlement_public(array $s): array
{
    $s['amount'] = (int)round((float)$s['amount']);
    return $s;
}

/**
 * 精算案を settlements テーブルへ反映する。
 * - 既存の有効行と (from,to) が一致する場合は status / settled_at を引き継ぐ
 *   (金額が変わった場合は status='unpaid' に戻す)
 * - 精算案から消えたペアは論理削除 (deleted_at = NOW())
 * @return array 保存後の有効な settlements 行
 */
function sync_settlements(PDO $pdo, int $tripId, array $transfers): array
{
    $stmt = $pdo->prepare(
        'SELECT * FROM settlements WHERE trip_id = :tid AND deleted_at IS NULL'
    );
    $stmt->execute([':tid' => $tripId]);
    $existing = [];
    foreach ($stmt->fetchAll() as $row) {
        $existing[$row['from_member_id'] . '-' . $row['to_member_id']] = $row;
    }

    $keepIds = [];
    foreach ($transfers as $t) {
        $key = $t['from'] . '-' . $t['to'];
        if (isset($existing[$key])) {
            $row = $existing[$key];
            $keepIds[] = (int)$row['id'];
            if ((int)round((float)$row['amount']) !== $t['amount']) {
                // 金額が変わったら精算済みチェックは解除して更新
                $up = $pdo->prepare(
                    'UPDATE settlements
                     SET amount = :amount, status = :status, settled_at = NULL, updated_at = NOW()
                     WHERE id = :id'
                );
                $up->execute([':amount' => $t['amount'], ':status' => 'unpaid', ':id' => $row['id']]);
            }
        } else {
            $ins = $pdo->prepare(
                'INSERT INTO settlements (trip_id, from_member_id, to_member_id, amount, status)
                 VALUES (:tid, :from, :to, :amount, :status)'
            );
            $ins->execute([
                ':tid'    => $tripId,
                ':from'   => $t['from'],
                ':to'     => $t['to'],
                ':amount' => $t['amount'],
                ':status' => 'unpaid',
            ]);
            $keepIds[] = (int)$pdo->lastInsertId();
        }
    }

    // 精算案から消えたペアは論理削除
    if (count($keepIds) > 0) {
        $placeholders = implode(',', array_fill(0, count($keepIds), '?'));
        $del = $pdo->prepare(
            "UPDATE settlements SET deleted_at = NOW(), updated_at = NOW()
             WHERE trip_id = ? AND deleted_at IS NULL AND id NOT IN ($placeholders)"
        );
        $del->execute(array_merge([$tripId], $keepIds));
    } else {
        $del = $pdo->prepare(
            'UPDATE settlements SET deleted_at = NOW(), updated_at = NOW()
             WHERE trip_id = ? AND deleted_at IS NULL'
        );
        $del->execute([$tripId]);
    }

    $stmt = $pdo->prepare(
        'SELECT * FROM settlements
         WHERE trip_id = :tid AND deleted_at IS NULL
         ORDER BY amount DESC, id'
    );
    $stmt->execute([':tid' => $tripId]);
    return array_map('settlement_public', $stmt->fetchAll());
}
