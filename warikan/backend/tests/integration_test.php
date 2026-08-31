<?php
/**
 * APIの結合テスト (SQLite + PHPビルトインサーバー)
 * 既存DB構成 (deleted_at論理削除 / is_admin / icon_color / share_amount /
 *  settlements.status / expense_logs action+detail) に対応。
 * 実行方法:
 *   php backend/tests/integration_test.php
 */

$root = dirname(__DIR__);
$dbFile = sys_get_temp_dir() . '/warikan_test.sqlite';
@unlink($dbFile);

// スキーマ投入
$pdo = new PDO('sqlite:' . $dbFile);
$pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
$pdo->exec(file_get_contents(__DIR__ . '/schema_sqlite.sql'));
unset($pdo);

// APIサーバー起動
$port = 8199;
$cmd = sprintf(
    'WARIKAN_CONFIG=%s php -S 127.0.0.1:%d -t %s %s >/dev/null 2>&1 & echo $!',
    escapeshellarg(__DIR__ . '/config_test.php'),
    $port,
    escapeshellarg($root . '/api'),
    escapeshellarg($root . '/api/index.php')
);
$serverPid = (int)shell_exec($cmd);
usleep(600000);

$failures = 0;
function check(string $name, bool $cond, $detail = null): void
{
    global $failures;
    echo ($cond ? '  OK  ' : '  NG  ') . $name . "\n";
    if (!$cond) {
        $failures++;
        if ($detail !== null) {
            echo '        ' . json_encode($detail, JSON_UNESCAPED_UNICODE) . "\n";
        }
    }
}

/**
 * $cookie は参照渡し: レスポンスのSet-Cookieを次回リクエストへ引き継ぐことで
 * 「ブラウザごとのログイン状態(PHPセッション)」を1変数=1端末として模擬する。
 */
function req(string $method, string $path, ?array $body = null, ?string &$cookie = null): array
{
    global $port;
    $headers = ["Content-Type: application/json"];
    if ($cookie) $headers[] = "Cookie: $cookie";
    $ctx = stream_context_create(['http' => [
        'method'        => $method,
        'header'        => implode("\r\n", $headers),
        'content'       => $body !== null ? json_encode($body, JSON_UNESCAPED_UNICODE) : '',
        'ignore_errors' => true,
        'timeout'       => 10,
    ]]);
    $raw = file_get_contents("http://127.0.0.1:$port/api/$path", false, $ctx);
    $status = 0;
    foreach ($http_response_header ?? [] as $h) {
        if (preg_match('#^HTTP/\S+ (\d+)#', $h, $m)) $status = (int)$m[1];
        if (stripos($h, 'Set-Cookie:') === 0) {
            $cookie = explode(';', trim(substr($h, strlen('Set-Cookie:'))), 2)[0];
        }
    }
    return ['status' => $status, 'json' => json_decode($raw, true)];
}

$cookieA = null; $cookieB = null; $cookieC = null;

echo "== アカウント登録 ==\n";
$r = req('POST', 'auth/register', ['username' => 'taro', 'password' => 'passwordA', 'password_confirm' => 'passwordA'], $cookieA);
check('Aアカウント登録', $r['status'] === 200, $r);
$r = req('POST', 'auth/register', ['username' => 'taro', 'password' => 'passwordX', 'password_confirm' => 'passwordX'], $dummyCookie1);
check('ユーザー名重複は409', $r['status'] === 409 && $r['json']['error']['code'] === 'DUPLICATE_USERNAME');
$r = req('POST', 'auth/login', ['username' => 'taro', 'password' => 'wrong'], $wrongLoginCookie);
check('パスワード間違いのログインは401', $r['status'] === 401 && $r['json']['error']['code'] === 'INVALID_CREDENTIALS');
$r = req('POST', 'auth/login', ['username' => 'taro', 'password' => 'passwordA'], $reloginCookie);
check('登録済みアカウントで再ログイン', $r['status'] === 200, $r);

echo "== 旅行作成・参加 ==\n";
$r = req('POST', 'trips/create', [
    'name' => '白浜旅行', 'start_date' => '2026-08-26', 'end_date' => '2026-08-28',
    'member_name' => 'たろう',
], $cookieA);
check('旅行作成 200', $r['status'] === 200, $r);
$trip = $r['json']['data']['trip'] ?? null;
$memberA = $r['json']['data']['member'] ?? null;
check('招待コード8桁', strlen($trip['invite_code'] ?? '') === 8);
check('通貨はJPY', ($trip['currency'] ?? '') === 'JPY');
check('作成者は管理者(is_admin=1)', (int)($memberA['is_admin'] ?? 0) === 1);
$tripId = (int)$trip['id'];

$r = req('GET', 'trips/invite?code=' . $trip['invite_code']);
check('招待情報取得(ログイン不要)', $r['status'] === 200 && $r['json']['data']['trip']['name'] === '白浜旅行');

$r = req('POST', 'auth/register', ['username' => 'hanako', 'password' => 'passwordB', 'password_confirm' => 'passwordB'], $cookieB);
check('Bアカウント登録', $r['status'] === 200, $r);
$r = req('POST', 'trips/join', ['invite_code' => $trip['invite_code'], 'member_name' => 'はなこ'], $cookieB);
check('招待コードで新規参加', $r['status'] === 200, $r);
$memberB = $r['json']['data']['member'];
check('参加者はicon_colorを持つ', !empty($memberB['icon_color']));
check('参加者は自アカウントに紐付く', (int)$memberB['user_id'] !== 0);

$r = req('POST', 'trips/join', ['invite_code' => $trip['invite_code'], 'member_name' => 'はなこ'], $cookieB);
check('同アカウントで再度参加は冪等(同じmember)', $r['status'] === 200 && (int)$r['json']['data']['member']['id'] === (int)$memberB['id']);

$r = req('POST', 'auth/register', ['username' => 'dummy', 'password' => 'passwordX', 'password_confirm' => 'passwordX'], $dummyCookie2);
$r = req('POST', 'trips/join', ['invite_code' => $trip['invite_code'], 'member_name' => 'はなこ'], $dummyCookie2);
check('同名参加は409警告', $r['status'] === 409 && $r['json']['error']['code'] === 'DUPLICATE_NAME');

$r = req('POST', 'members/create', ['trip_id' => $tripId, 'name' => 'じろう'], $cookieA);
check('メンバー代理追加(未紐付け)', $r['status'] === 200 && $r['json']['data']['member']['user_id'] === null, $r);
$memberC = $r['json']['data']['member'];

$r = req('GET', 'trips/invite?code=' . $trip['invite_code']);
$unclaimedNames = array_column(array_filter($r['json']['data']['members'], fn ($m) => $m['user_id'] === null), 'name');
check('招待情報に未紐付けメンバーが見える', in_array('じろう', $unclaimedNames, true), $unclaimedNames);

$r = req('POST', 'auth/register', ['username' => 'jiro', 'password' => 'passwordC', 'password_confirm' => 'passwordC'], $cookieC);
$r = req('POST', 'trips/join', ['invite_code' => $trip['invite_code'], 'member_id' => $memberC['id']], $cookieC);
check('代理登録メンバーの引き継ぎ', $r['status'] === 200 && (int)$r['json']['data']['member']['user_id'] !== 0, $r);

$r = req('POST', 'auth/register', ['username' => 'evil', 'password' => 'passwordE', 'password_confirm' => 'passwordE'], $evilCookie);
$r = req('POST', 'trips/join', ['invite_code' => $trip['invite_code'], 'member_id' => $memberC['id']], $evilCookie);
check('紐付け済みメンバーの二重引き継ぎは409', $r['status'] === 409 && $r['json']['error']['code'] === 'ALREADY_CLAIMED', $r);

echo "== 認証 ==\n";
$noCookie = null;
$r = req('GET', "members?trip_id=$tripId", null, $noCookie);
check('未ログインは401', $r['status'] === 401);
$r = req('GET', "members?trip_id=$tripId", null, $evilCookie);
check('ログイン済みだがこの旅行のメンバーでなければ403', $r['status'] === 403);
$r = req('GET', "members?trip_id=$tripId", null, $cookieA);
check('メンバー一覧 3人', $r['status'] === 200 && count($r['json']['data']['members']) === 3, $r);

echo "== 支払い登録 ==\n";
$r = req('GET', "sync?trip_id=$tripId", null, $cookieA);
check('初回同期(全件)', $r['status'] === 200 && $r['json']['data']['full'] === true);

$r = req('POST', 'expenses/create', [
    'trip_id' => $tripId, 'title' => 'BBQ食材', 'amount' => 10000, 'category' => 'BBQ',
    'expense_date' => '2026-08-26', 'paid_by_member_id' => $memberA['id'],
    'participant_member_ids' => [$memberA['id'], $memberB['id'], $memberC['id']],
], $cookieA);
check('支払い登録(3人割り)', $r['status'] === 200, $r);
$expense1 = $r['json']['data']['expense'];
check('ocr_status既定はnone', ($expense1['ocr_status'] ?? '') === 'none');
$shares = array_column($expense1['participants'], 'share_amount');
check('負担額合計=金額 (端数配分)', array_sum($shares) === 10000, $shares);

$r = req('POST', 'expenses/create', [
    'trip_id' => $tripId, 'title' => 'ガソリン', 'amount' => 4000, 'category' => 'ガソリン',
    'expense_date' => '2026-08-26', 'paid_by_member_id' => $memberB['id'],
    'participant_member_ids' => [$memberB['id'], $memberC['id']],
], $cookieB);
check('支払い登録(2人割り)', $r['status'] === 200, $r);
$expense2 = $r['json']['data']['expense'];

echo "== 参加者ごとの受け取り確認 ==\n";
// expense1(BBQ食材)はA払い。BとCの分をAが受け取り確認できる
$emB1 = null;
foreach ($expense1['participants'] as $p) {
    if ((int)$p['member_id'] === (int)$memberB['id']) $emB1 = $p;
}
check('参加者にid/statusが含まれる', $emB1 !== null && isset($emB1['id']) && $emB1['status'] === 'unpaid', $emB1);

$r = req('POST', 'expenses/participant-paid', ['expense_member_id' => $emB1['id']], $cookieB);
check('支払った本人以外は403', $r['status'] === 403, $r);

$r = req('POST', 'expenses/participant-paid', ['expense_member_id' => $emB1['id']], $cookieA);
check('支払った本人が受け取り確認OK', $r['status'] === 200 && $r['json']['data']['expense_member']['status'] === 'paid', $r);

$r = req('POST', 'expenses/participant-paid', ['expense_member_id' => $emB1['id']], $cookieA);
check('確認済みの再確認は409', $r['status'] === 409 && $r['json']['error']['code'] === 'ALREADY_SETTLED', $r);

// 金額が変わると受け取り状態はunpaidにリセットされる(その後、後続の精算計算のため元の金額に戻す)
$r = req('POST', 'expenses/update', [
    'expense_id' => $expense1['id'],
    'trip_id' => $tripId, 'title' => 'BBQ食材', 'amount' => 12000, 'category' => 'BBQ',
    'expense_date' => '2026-08-26', 'paid_by_member_id' => $memberA['id'],
    'participant_member_ids' => [$memberA['id'], $memberB['id'], $memberC['id']],
], $cookieA);
$emB1Updated = null;
foreach (($r['json']['data']['expense']['participants'] ?? []) as $p) {
    if ((int)$p['member_id'] === (int)$memberB['id']) $emB1Updated = $p;
}
check('金額変更で受け取り状態がunpaidにリセットされる', $r['status'] === 200 && $emB1Updated !== null && $emB1Updated['status'] === 'unpaid', $emB1Updated);

$r = req('POST', 'expenses/update', [
    'expense_id' => $expense1['id'],
    'trip_id' => $tripId, 'title' => 'BBQ食材', 'amount' => 10000, 'category' => 'BBQ',
    'expense_date' => '2026-08-26', 'paid_by_member_id' => $memberA['id'],
    'participant_member_ids' => [$memberA['id'], $memberB['id'], $memberC['id']],
], $cookieA);
check('金額を元に戻す(以降の精算計算のため)', $r['status'] === 200 && (int)$r['json']['data']['expense']['amount'] === 10000, $r);

// バリデーション
$r = req('POST', 'expenses/create', [
    'trip_id' => $tripId, 'title' => '', 'amount' => 0, 'category' => '謎',
    'expense_date' => '', 'paid_by_member_id' => 0, 'participant_member_ids' => [],
], $cookieA);
$fields = $r['json']['error']['fields'] ?? [];
check('バリデーション: 全項目エラー', $r['status'] === 400
    && isset($fields['title'], $fields['amount'], $fields['category'], $fields['expense_date'], $fields['paid_by_member_id'], $fields['participant_member_ids']), $fields);

$r = req('POST', 'expenses/create', [
    'trip_id' => $tripId, 'title' => 'x', 'amount' => 100.5, 'category' => '食費',
    'expense_date' => '2026-08-26', 'paid_by_member_id' => $memberA['id'],
    'participant_member_ids' => [$memberA['id']],
], $cookieA);
check('バリデーション: 小数金額は拒否', $r['status'] === 400 && isset($r['json']['error']['fields']['amount']));

echo "== 一覧・詳細・編集・削除 ==\n";
$r = req('GET', "expenses?trip_id=$tripId", null, $cookieA);
check('一覧 2件', $r['status'] === 200 && count($r['json']['data']['expenses']) === 2);
$r = req('GET', "expenses?trip_id=$tripId&category=BBQ", null, $cookieA);
check('カテゴリ絞り込み', count($r['json']['data']['expenses']) === 1);
$r = req('GET', "expenses?trip_id=$tripId&sort=amount&order=asc", null, $cookieA);
check('金額昇順ソート', (int)$r['json']['data']['expenses'][0]['amount'] === 4000);
$r = req('GET', "expenses?trip_id=$tripId&q=" . urlencode('ガソ'), null, $cookieA);
check('検索', count($r['json']['data']['expenses']) === 1);

// 更新: 割り勘対象を2人→3人に変更 (UNIQUE制約のupsert確認)
$r = req('POST', 'expenses/update', [
    'expense_id' => $expense2['id'],
    'trip_id' => $tripId, 'title' => 'ガソリン代', 'amount' => 4500, 'category' => 'ガソリン',
    'expense_date' => '2026-08-27', 'paid_by_member_id' => $memberB['id'],
    'participant_member_ids' => [$memberB['id'], $memberC['id'], $memberA['id']],
], $cookieC);
check('支払い更新(対象3人へ)', $r['status'] === 200 && (int)$r['json']['data']['expense']['amount'] === 4500, $r);
check('更新後の負担合計=4500', array_sum(array_column($r['json']['data']['expense']['participants'], 'share_amount')) === 4500);

// 再度2人に戻す (論理削除済み行の復活confirm)
$r = req('POST', 'expenses/update', [
    'expense_id' => $expense2['id'],
    'trip_id' => $tripId, 'title' => 'ガソリン代', 'amount' => 4500, 'category' => 'ガソリン',
    'expense_date' => '2026-08-27', 'paid_by_member_id' => $memberB['id'],
    'participant_member_ids' => [$memberB['id'], $memberC['id']],
], $cookieC);
check('支払い更新(対象2人へ戻す)', $r['status'] === 200
    && count($r['json']['data']['expense']['participants']) === 2, $r);

// さらにもう一度3人へ (UNIQUE衝突が起きないこと=復活)
$r = req('POST', 'expenses/update', [
    'expense_id' => $expense2['id'],
    'trip_id' => $tripId, 'title' => 'ガソリン代', 'amount' => 4500, 'category' => 'ガソリン',
    'expense_date' => '2026-08-27', 'paid_by_member_id' => $memberB['id'],
    'participant_member_ids' => [$memberB['id'], $memberC['id'], $memberA['id']],
], $cookieC);
check('再度3人へ(UNIQUE制約衝突なし)', $r['status'] === 200
    && count($r['json']['data']['expense']['participants']) === 3, $r);

// 2人へ戻して以降のテストの前提を揃える
$r = req('POST', 'expenses/update', [
    'expense_id' => $expense2['id'],
    'trip_id' => $tripId, 'title' => 'ガソリン代', 'amount' => 4500, 'category' => 'ガソリン',
    'expense_date' => '2026-08-27', 'paid_by_member_id' => $memberB['id'],
    'participant_member_ids' => [$memberB['id'], $memberC['id']],
], $cookieC);

$r = req('GET', 'expenses/' . $expense2['id'], null, $cookieA);
$logs = $r['json']['data']['logs'] ?? [];
check('変更履歴: update×4 + create', count($logs) === 5
    && $logs[0]['action'] === 'update' && $logs[count($logs) - 1]['action'] === 'create', $logs);
$detail = json_decode($logs[0]['detail'], true);
check('変更履歴: detailにbefore/after', isset($detail['before']['amount'], $detail['after']['amount']));
check('変更履歴: 操作メンバー記録', (int)$logs[0]['member_id'] === (int)$memberC['id']);

echo "== 精算 ==\n";
// A払い10000を3人(3334,3333,3333) / B払い4500を2人(B,C 2250ずつ)
$r = req('GET', "settlement?trip_id=$tripId", null, $cookieA);
check('精算取得', $r['status'] === 200, $r);
$settlements = $r['json']['data']['settlements'];
$membersSummary = $r['json']['data']['members'];
$balances = [];
foreach ($membersSummary as $m) $balances[$m['member_id']] = $m['balance'];
check('収支: Aは+6666', $balances[$memberA['id']] === 6666, $balances);
check('収支: Cは-5583', $balances[$memberC['id']] === -5583);
check('送金回数 <= 2', count($settlements) <= 2, $settlements);
$sumIn = 0;
foreach ($settlements as $s) { if ((int)$s['to_member_id'] === (int)$memberA['id']) $sumIn += (int)$s['amount']; }
check('Aへの送金合計 = 6666', $sumIn === 6666);
check('初期statusはunpaid', $settlements[0]['status'] === 'unpaid');

$sid = $settlements[0]['id'];
$toId = (int)$settlements[0]['to_member_id'];

// 受け取る本人(memberA)以外は「受け取り済み」にできない
$notReceiverCookie = $toId === (int)$memberA['id'] ? $cookieB : $cookieA;
$r = req('POST', 'settlement/paid', ['settlement_id' => $sid], $notReceiverCookie);
check('受け取る本人以外は403', $r['status'] === 403, $r);

$receiverCookie = $toId === (int)$memberA['id'] ? $cookieA : $cookieB;
$r = req('POST', 'settlement/paid', ['settlement_id' => $sid], $receiverCookie);
check('受け取り済みチェック(本人)', $r['status'] === 200 && $r['json']['data']['settlement']['status'] === 'paid', $r);
check('精算日時(settled_at)記録', !empty($r['json']['data']['settlement']['settled_at']));

// 再計算しても status が引き継がれる
$r = req('GET', "settlement?trip_id=$tripId", null, $cookieA);
$again = null;
foreach ($r['json']['data']['settlements'] as $s) { if ((int)$s['id'] === (int)$sid) $again = $s; }
check('再計算でstatus引き継ぎ', $again !== null && $again['status'] === 'paid');

// 受け取り済みは変更不可(本人でも取り消せない)
$r = req('POST', 'settlement/unpaid', ['settlement_id' => $sid], $receiverCookie);
check('受け取り済みは取り消し不可(409)', $r['status'] === 409 && $r['json']['error']['code'] === 'ALREADY_SETTLED', $r);
$r = req('POST', 'settlement/paid', ['settlement_id' => $sid], $receiverCookie);
check('受け取り済みへの再確定も409', $r['status'] === 409, $r);

echo "== 差分同期 ==\n";
sleep(1);
$r = req('GET', "sync?trip_id=$tripId", null, $cookieB);
$since2 = $r['json']['data']['server_time'];

sleep(1);
$r = req('POST', 'expenses/delete', ['expense_id' => $expense1['id']], $cookieA);
check('支払い削除(論理: deleted_at)', $r['status'] === 200);

$r = req('GET', "sync?trip_id=$tripId&since=" . urlencode($since2), null, $cookieB);
$deletedRows = array_filter($r['json']['data']['expenses'], function ($e) use ($expense1) {
    return (int)$e['id'] === (int)$expense1['id'] && $e['deleted_at'] !== null;
});
check('差分同期: 削除が伝搬(deleted_at)', count($deletedRows) === 1, $r['json']['data']['expenses']);

$r = req('GET', "expenses?trip_id=$tripId", null, $cookieA);
check('一覧から削除済みが消える', count($r['json']['data']['expenses']) === 1);

$r = req('GET', 'expenses/' . $expense1['id'], null, $cookieA);
$logs = $r['json']['data']['logs'];
check('削除履歴が残る', $logs[0]['action'] === 'delete');

echo "== OCR結果保存 ==\n";
$r = req('POST', 'receipts/ocr', [
    'expense_id' => $expense2['id'],
    'ocr_text' => "合計 ￥4,500",
    'ocr_status' => 'success',
], $cookieB);
check('OCR結果保存', $r['status'] === 200, $r);
$r = req('GET', 'expenses/' . $expense2['id'], null, $cookieB);
check('OCR項目が保存されている', $r['json']['data']['expense']['ocr_status'] === 'success'
    && $r['json']['data']['expense']['ocr_text'] === "合計 ￥4,500");

echo "== 集計 ==\n";
$r = req('GET', "summary?trip_id=$tripId", null, $cookieA);
$d = $r['json']['data'];
check('総支出 = 4500 (削除反映)', (int)$d['total_amount'] === 4500, $d);
check('カテゴリ別にガソリン', $d['by_category'][0]['category'] === 'ガソリン');
check('OCR件数 1 (ocr_status<>none)', (int)$d['ocr_count'] === 1);

echo "== 権限 ==\n";
$r = req('POST', 'trips/update', ['trip_id' => $tripId, 'name' => 'X', 'start_date' => '2026-08-26', 'end_date' => '2026-08-28'], $cookieB);
check('一般メンバーの旅行編集は403', $r['status'] === 403);
$r = req('POST', 'members/delete', ['member_id' => $memberC['id']], $cookieB);
check('一般メンバーのメンバー削除は403', $r['status'] === 403);
$r = req('POST', 'members/delete', ['member_id' => $memberC['id']], $cookieA);
check('支払いに登場するメンバーは削除不可(409)', $r['status'] === 409, $r);

$r = req('POST', 'members/update', ['member_id' => $memberB['id'], 'is_admin' => 1], $cookieB);
check('一般メンバーの管理者昇格は403', $r['status'] === 403);
$r = req('POST', 'members/update', ['member_id' => $memberB['id'], 'is_admin' => 1], $cookieA);
check('管理者による管理者設定', $r['status'] === 200 && (int)$r['json']['data']['member']['is_admin'] === 1);

// 支払いに登場しないメンバーを追加→削除は成功
$r = req('POST', 'members/create', ['trip_id' => $tripId, 'name' => 'ゲスト'], $cookieA);
$guest = $r['json']['data']['member'];
$r = req('POST', 'members/delete', ['member_id' => $guest['id']], $cookieA);
check('未使用メンバーの削除OK', $r['status'] === 200);

echo "== /auth/me ==\n";
$r = req('GET', 'auth/me', null, $cookieA);
check('/me はログイン中ユーザーと参加旅行一覧を返す', $r['status'] === 200
    && $r['json']['data']['user']['username'] === 'taro'
    && count($r['json']['data']['trips']) === 1
    && $r['json']['data']['trips'][0]['member']['name'] === 'たろう', $r);

echo "== 紐付け解除 / ログアウト ==\n";
$r = req('POST', 'members/update', ['member_id' => $memberA['id'], 'unclaim' => true], $cookieC);
check('一般メンバーの紐付け解除は403', $r['status'] === 403);
$r = req('POST', 'members/update', ['member_id' => $memberC['id'], 'unclaim' => true], $cookieA);
check('管理者による紐付け解除', $r['status'] === 200 && $r['json']['data']['member']['user_id'] === null, $r);
$r = req('GET', "members?trip_id=$tripId", null, $cookieC);
check('紐付け解除後、本人でも旅行アクセスは403(要再参加)', $r['status'] === 403, $r);
$r = req('POST', 'trips/join', ['invite_code' => $trip['invite_code'], 'member_id' => $memberC['id']], $cookieC);
check('紐付け解除後は再度引き継げる', $r['status'] === 200, $r);

$r = req('POST', 'auth/logout', [], $cookieB);
check('ログアウト成功', $r['status'] === 200);
$r = req('GET', "members?trip_id=$tripId", null, $cookieB);
check('ログアウト後は401', $r['status'] === 401);
$r = req('GET', 'auth/me', null, $cookieB);
check('ログアウト後/meも401', $r['status'] === 401);

// 後片付け
if ($serverPid) posix_kill($serverPid, 15);
@unlink($dbFile);

echo $failures === 0 ? "\nALL INTEGRATION TESTS PASSED\n" : "\n$failures TEST(S) FAILED\n";
exit($failures === 0 ? 0 : 1);
