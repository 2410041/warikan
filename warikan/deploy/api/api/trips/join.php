<?php
/**
 * POST /api/trips/join
 * ログイン中のアカウントを、招待コードで指定した旅行のメンバーにする。
 *  - 新規メンバーとして参加: { invite_code, member_name, member_color? }
 *  - 代理登録された未紐付けメンバーを引き継ぐ: { invite_code, member_id }
 * すでにそのアカウントがこの旅行のメンバーなら、そのまま現在のメンバー情報を返す(冪等)。
 */

$user = require_login();
$in   = request_json();

$code = strtoupper(trim((string)($in['invite_code'] ?? '')));
if ($code === '') {
    abort_validation(['invite_code' => '招待コードを入力してください。']);
}

$pdo  = db();
$stmt = $pdo->prepare('SELECT * FROM trips WHERE invite_code = :code AND deleted_at IS NULL LIMIT 1');
$stmt->execute([':code' => $code]);
$trip = $stmt->fetch();
if (!$trip) {
    json_error('TRIP_NOT_FOUND', '招待コードに一致する旅行が見つかりません。', 404);
}
$tripId = (int)$trip['id'];

// すでにこのアカウントがメンバーなら、そのまま返す(招待リンクを再度開いても安全)
$stmt = $pdo->prepare(
    'SELECT * FROM members WHERE trip_id = :tid AND user_id = :uid AND deleted_at IS NULL LIMIT 1'
);
$stmt->execute([':tid' => $tripId, ':uid' => (int)$user['id']]);
$already = $stmt->fetch();
if ($already) {
    json_ok(['trip' => $trip, 'member' => member_public($already)]);
}

if (!empty($in['member_id'])) {
    // 代理登録された(まだ誰にも紐付いていない)メンバー枠を自分として引き継ぐ
    $stmt = $pdo->prepare(
        'SELECT * FROM members WHERE id = :id AND trip_id = :tid AND deleted_at IS NULL LIMIT 1'
    );
    $stmt->execute([':id' => (int)$in['member_id'], ':tid' => $tripId]);
    $member = $stmt->fetch();
    if (!$member) {
        json_error('MEMBER_NOT_FOUND', 'メンバーが見つかりません。', 404);
    }
    if ($member['user_id'] !== null) {
        json_error('ALREADY_CLAIMED', 'このメンバーはすでに別のアカウントに紐付けられています。', 409);
    }

    $stmt = $pdo->prepare('UPDATE members SET user_id = :uid WHERE id = :id');
    $stmt->execute([':uid' => (int)$user['id'], ':id' => $member['id']]);
    $memberId = (int)$member['id'];
} else {
    // 新規メンバーとして参加
    $name = (string)($in['member_name'] ?? '');
    if ($err = validate_member_name($name)) {
        abort_validation(['member_name' => $err]);
    }
    $name = trim($name);

    $stmt = $pdo->prepare(
        'SELECT id FROM members WHERE trip_id = :tid AND name = :name AND deleted_at IS NULL'
    );
    $stmt->execute([':tid' => $tripId, ':name' => $name]);
    if ($stmt->fetch()) {
        json_error('DUPLICATE_NAME', '同じ名前のメンバーがすでに参加しています。別の名前にするか、代理登録されたメンバーがいる場合はそちらを選んでください。', 409);
    }

    $stmt = $pdo->prepare(
        'INSERT INTO members (trip_id, user_id, name, icon_color, is_admin)
         VALUES (:tid, :uid, :name, :color, 0)'
    );
    $stmt->execute([
        ':tid'   => $tripId,
        ':uid'   => (int)$user['id'],
        ':name'  => $name,
        ':color' => normalize_color($in['member_color'] ?? null),
    ]);
    $memberId = (int)$pdo->lastInsertId();
}

$stmt = $pdo->prepare('SELECT * FROM members WHERE id = :id');
$stmt->execute([':id' => $memberId]);
$member = $stmt->fetch();

json_ok([
    'trip'   => $trip,
    'member' => member_public($member),
]);
