<?php
/**
 * POST /api/trips/create
 * 旅行作成 + 作成者(ログイン中アカウント)を管理者メンバー(is_admin=1)として登録
 * body: { name, start_date, end_date, member_name, member_color? }
 */

$user = require_login();

$in = request_json();

$errors = validate_trip($in);
if ($err = validate_member_name((string)($in['member_name'] ?? ''))) {
    $errors['member_name'] = $err;
}
if ($errors) {
    abort_validation($errors);
}

$pdo = db();
$pdo->beginTransaction();
try {
    // 招待コード衝突時はリトライ
    $inviteCode = '';
    for ($i = 0; $i < 10; $i++) {
        $tryCode = generate_invite_code();
        $stmt = $pdo->prepare('SELECT id FROM trips WHERE invite_code = :code');
        $stmt->execute([':code' => $tryCode]);
        if (!$stmt->fetch()) {
            $inviteCode = $tryCode;
            break;
        }
    }
    if ($inviteCode === '') {
        throw new RuntimeException('招待コードの生成に失敗しました。');
    }

    $stmt = $pdo->prepare(
        'INSERT INTO trips (name, start_date, end_date, currency, invite_code)
         VALUES (:name, :start, :end, :currency, :code)'
    );
    $stmt->execute([
        ':name'     => trim($in['name']),
        ':start'    => $in['start_date'],
        ':end'      => $in['end_date'],
        ':currency' => 'JPY',
        ':code'     => $inviteCode,
    ]);
    $tripId = (int)$pdo->lastInsertId();

    $stmt  = $pdo->prepare(
        'INSERT INTO members (trip_id, user_id, name, icon_color, is_admin)
         VALUES (:tid, :uid, :name, :color, 1)'
    );
    $stmt->execute([
        ':tid'   => $tripId,
        ':uid'   => (int)$user['id'],
        ':name'  => trim($in['member_name']),
        ':color' => normalize_color($in['member_color'] ?? null),
    ]);
    $memberId = (int)$pdo->lastInsertId();

    $pdo->commit();
} catch (Throwable $e) {
    $pdo->rollBack();
    throw $e;
}

$stmt = $pdo->prepare('SELECT * FROM trips WHERE id = :id');
$stmt->execute([':id' => $tripId]);
$trip = $stmt->fetch();

$stmt = $pdo->prepare('SELECT * FROM members WHERE id = :id');
$stmt->execute([':id' => $memberId]);
$member = $stmt->fetch();

json_ok([
    'trip'   => $trip,
    'member' => member_public($member),
]);
