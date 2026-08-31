<?php
/**
 * POST /api/trips/update  (管理者のみ)
 * body: { trip_id, name, start_date, end_date }
 */

$in     = request_json();
$tripId = (int)($in['trip_id'] ?? 0);
require_admin($tripId);

$errors = validate_trip($in);
if ($errors) {
    abort_validation($errors);
}

$stmt = db()->prepare(
    'UPDATE trips SET name = :name, start_date = :start, end_date = :end
     WHERE id = :id AND deleted_at IS NULL'
);
$stmt->execute([
    ':name'  => trim($in['name']),
    ':start' => $in['start_date'],
    ':end'   => $in['end_date'],
    ':id'    => $tripId,
]);

$stmt = db()->prepare('SELECT * FROM trips WHERE id = :id');
$stmt->execute([':id' => $tripId]);
json_ok(['trip' => $stmt->fetch()]);
