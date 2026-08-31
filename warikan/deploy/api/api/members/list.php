<?php
/**
 * GET /api/members?trip_id=xxx
 */

$tripId = (int)($_GET['trip_id'] ?? 0);
require_member($tripId);

$stmt = db()->prepare(
    'SELECT * FROM members WHERE trip_id = :tid AND deleted_at IS NULL ORDER BY id'
);
$stmt->execute([':tid' => $tripId]);

json_ok(['members' => array_map('member_public', $stmt->fetchAll())]);
