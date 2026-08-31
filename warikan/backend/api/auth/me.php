<?php
/**
 * GET /api/auth/me
 * ログイン状態と、そのアカウントが参加している旅行一覧を返す。
 */

$user = require_login();
$pdo  = db();

json_ok([
    'user'  => user_public($user),
    'trips' => fetch_my_trips($pdo, (int)$user['id']),
]);
