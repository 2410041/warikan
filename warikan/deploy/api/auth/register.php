<?php
/**
 * POST /api/auth/register
 * body: { username, password, password_confirm }
 * 新しいアカウントを作成してログインする。
 */

$in = request_json();

$username = trim((string)($in['username'] ?? ''));
if ($err = validate_username($username)) {
    abort_validation(['username' => $err]);
}
$password = (string)($in['password'] ?? '');
if ($err = validate_password($password)) {
    abort_validation(['password' => $err]);
}
if ($password !== (string)($in['password_confirm'] ?? '')) {
    abort_validation(['password_confirm' => 'パスワードが一致しません。']);
}

$pdo  = db();
$stmt = $pdo->prepare('SELECT id FROM users WHERE username = :u AND deleted_at IS NULL LIMIT 1');
$stmt->execute([':u' => $username]);
if ($stmt->fetch()) {
    json_error('DUPLICATE_USERNAME', 'そのユーザー名はすでに使われています。', 409);
}

$stmt = $pdo->prepare('INSERT INTO users (username, password_hash) VALUES (:u, :h)');
$stmt->execute([':u' => $username, ':h' => password_hash($password, PASSWORD_DEFAULT)]);
$userId = (int)$pdo->lastInsertId();

login_user($userId);

$stmt = $pdo->prepare('SELECT * FROM users WHERE id = :id');
$stmt->execute([':id' => $userId]);

json_ok(['user' => user_public($stmt->fetch()), 'trips' => []]);
