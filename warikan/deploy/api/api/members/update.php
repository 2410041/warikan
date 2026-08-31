<?php
/**
 * POST /api/members/update
 * body: { member_id, name?, icon_color?, is_admin?, unclaim? }
 * 自分自身の編集は誰でも可。他人の編集・管理者設定の変更・紐付け解除は管理者のみ。
 */

$in       = request_json();
$memberId = (int)($in['member_id'] ?? 0);

$pdo  = db();
$stmt = $pdo->prepare('SELECT * FROM members WHERE id = :id AND deleted_at IS NULL LIMIT 1');
$stmt->execute([':id' => $memberId]);
$target = $stmt->fetch();
if (!$target) {
    json_error('MEMBER_NOT_FOUND', 'メンバーが見つかりません。', 404);
}

$tripId = (int)$target['trip_id'];
$me     = require_member($tripId);
$isSelf = (int)$me['id'] === $memberId;
$isAdminChange = isset($in['is_admin']);
$unclaim = !empty($in['unclaim']);

if ((!$isSelf || $isAdminChange || $unclaim) && (int)$me['is_admin'] !== 1) {
    json_error('FORBIDDEN', '他のメンバーの編集・管理者設定・紐付け解除は管理者のみ可能です。', 403);
}

$sets   = [];
$params = [':id' => $memberId];

if (isset($in['name'])) {
    if ($err = validate_member_name((string)$in['name'])) {
        abort_validation(['name' => $err]);
    }
    $sets[] = 'name = :name';
    $params[':name'] = trim((string)$in['name']);
}
if (isset($in['icon_color'])) {
    $sets[] = 'icon_color = :color';
    $params[':color'] = normalize_color((string)$in['icon_color']);
}
if ($isAdminChange) {
    $sets[] = 'is_admin = :is_admin';
    $params[':is_admin'] = (int)!empty($in['is_admin']);
}
if ($unclaim) {
    // user_idをNULLに戻し、招待コードから誰でもこの名前を選んで引き継げる状態にする
    $sets[] = 'user_id = NULL';
}

if ($sets) {
    $stmt = $pdo->prepare('UPDATE members SET ' . implode(', ', $sets) . ' WHERE id = :id');
    $stmt->execute($params);
}

$stmt = $pdo->prepare('SELECT * FROM members WHERE id = :id');
$stmt->execute([':id' => $memberId]);
json_ok(['member' => member_public($stmt->fetch())]);
