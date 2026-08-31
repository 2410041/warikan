<?php
/**
 * 精算計算ロジックの単体テスト (DB不要な純粋関数のみ)
 * 実行: php backend/tests/settlement_test.php
 */

require __DIR__ . '/../lib/settlement_logic.php';

$failures = 0;

function check(string $name, bool $cond): void
{
    global $failures;
    if ($cond) {
        echo "  OK  $name\n";
    } else {
        echo "  NG  $name\n";
        $failures++;
    }
}

echo "== split_amount ==\n";
// 1000円を3人: 334+333+333
$s = split_amount(1000, [1, 2, 3]);
check('端数配分: 合計が一致', array_sum($s) === 1000);
check('端数配分: 334,333,333', $s[1] === 334 && $s[2] === 333 && $s[3] === 333);
// 割り切れるケース
$s = split_amount(3000, [1, 2, 3]);
check('均等割: 1000ずつ', $s[1] === 1000 && $s[2] === 1000 && $s[3] === 1000);
// 1人だけ
$s = split_amount(500, [7]);
check('1人: 全額', $s[7] === 500);
// 人数 > 金額
$s = split_amount(2, [1, 2, 3]);
check('少額: 合計一致', array_sum($s) === 2 && $s[1] === 1 && $s[2] === 1 && $s[3] === 0);

echo "== calc_transfers ==\n";

function total_settled(array $transfers, array $balance): bool
{
    foreach ($transfers as $t) {
        $balance[$t['from']] += $t['amount'];
        $balance[$t['to']]   -= $t['amount'];
    }
    foreach ($balance as $b) {
        if ($b !== 0) {
            return false;
        }
    }
    return true;
}

// ケース1: A+2400, B-2400
$balance = [1 => 2400, 2 => -2400];
$t = calc_transfers($balance);
check('2人: 1回の送金', count($t) === 1 && $t[0]['from'] === 2 && $t[0]['to'] === 1 && $t[0]['amount'] === 2400);
check('2人: 全額精算', total_settled($t, $balance));

// ケース2: 5人 (例のケース相当)
$balance = [1 => 1600, 2 => 3500, 3 => -1100, 4 => -1500, 5 => -2500];
$t = calc_transfers($balance);
check('5人: 送金回数 <= 4', count($t) <= 4);
check('5人: 全額精算', total_settled($t, $balance));

// ケース3: 精算不要
$balance = [1 => 0, 2 => 0, 3 => 0];
$t = calc_transfers($balance);
check('精算不要: 送金0回', count($t) === 0);

// ケース4: 1人が全額払い、4人で割る
$shares = split_amount(10000, [1, 2, 3, 4]);
$balance = [1 => 10000 - $shares[1], 2 => -$shares[2], 3 => -$shares[3], 4 => -$shares[4]];
$t = calc_transfers($balance);
check('全額払い: 送金3回', count($t) === 3);
check('全額払い: 全額精算', total_settled($t, $balance));

// ケース5: 端数が絡む複雑ケース (乱数100回)
mt_srand(42);
$allOk = true;
for ($i = 0; $i < 100; $i++) {
    $n = mt_rand(2, 8);
    $ids = range(1, $n);
    $balance = array_fill_keys($ids, 0);
    // ランダムな支払いを10件生成
    for ($j = 0; $j < 10; $j++) {
        $amount = mt_rand(100, 30000);
        $payer  = $ids[mt_rand(0, $n - 1)];
        $participants = [];
        foreach ($ids as $id) {
            if (mt_rand(0, 1)) {
                $participants[] = $id;
            }
        }
        if (!$participants) {
            $participants = [$payer];
        }
        $shares = split_amount($amount, $participants);
        $balance[$payer] += $amount;
        foreach ($shares as $mid => $share) {
            $balance[$mid] -= $share;
        }
    }
    $t = calc_transfers($balance);
    if (!total_settled($t, $balance) || count($t) > $n - 1) {
        $allOk = false;
        break;
    }
}
check('乱数100ケース: 全額精算 かつ 送金回数 <= n-1', $allOk);

echo $failures === 0 ? "\nALL TESTS PASSED\n" : "\n$failures TEST(S) FAILED\n";
exit($failures === 0 ? 0 : 1);
