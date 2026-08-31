<?php
/**
 * POST /api/members/delete  (管理者のみ・論理削除)
 * body: { member_id }
 * 支払いに登場するメンバーは削除できない(精算が壊れるため)。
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
$me = require_admin($tripId);

if ((int)$me['id'] === $memberId) {
    json_error('FORBIDDEN', '自分自身は削除できません。', 400);
}

// 支払いへの登場チェック
$stmt = $pdo->prepare(
    'SELECT COUNT(*) AS cnt FROM expenses
     WHERE trip_id = :tid AND deleted_at IS NULL AND paid_by_member_id = :mid'
);
$stmt->execute([':tid' => $tripId, ':mid' => $memberId]);
$asPayer = (int)$stmt->fetch()['cnt'];

$stmt = $pdo->prepare(
    'SELECT COUNT(*) AS cnt FROM expense_members em
     INNER JOIN expenses e ON e.id = em.expense_id
     WHERE e.trip_id = :tid AND e.deleted_at IS NULL AND em.deleted_at IS NULL AND em.member_id = :mid'
);
$stmt->execute([':tid' => $tripId, ':mid' => $memberId]);
$asParticipant = (int)$stmt->fetch()['cnt'];

if ($asPayer > 0 || $asParticipant > 0) {
    json_error(
        'MEMBER_IN_USE',
        'このメンバーは支払いデータに含まれているため削除できません。先に該当の支払いを編集してください。',
        409
    );
}

$stmt = $pdo->prepare('UPDATE members SET deleted_at = NOW() WHERE id = :id');
$stmt->execute([':id' => $memberId]);

json_ok(['deleted' => true]);
