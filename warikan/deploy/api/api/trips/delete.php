<?php
/**
 * POST /api/trips/delete  (管理者のみ・論理削除)
 * body: { trip_id }
 */

$in     = request_json();
$tripId = (int)($in['trip_id'] ?? 0);
require_admin($tripId);

$stmt = db()->prepare(
    'UPDATE trips SET deleted_at = NOW() WHERE id = :id AND deleted_at IS NULL'
);
$stmt->execute([':id' => $tripId]);

json_ok(['deleted' => true]);
