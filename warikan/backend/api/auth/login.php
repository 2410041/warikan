<?php
/**
 * POST /api/auth/login
 * body: { username, password }
 */

$in       = request_json();
$username = trim((string)($in['username'] ?? ''));
$password = (string)($in['password'] ?? '');

$errors = [];
if ($username === '') {
    $errors['username'] = 'ユーザー名を入力してください。';
}
if ($password === '') {
    $errors['password'] = 'パスワードを入力してください。';
}
if ($errors) {
    abort_validation($errors);
}

$pdo  = db();
$stmt = $pdo->prepare('SELECT * FROM users WHERE username = :u AND deleted_at IS NULL LIMIT 1');
$stmt->execute([':u' => $username]);
$user = $stmt->fetch();

$isValidPassword = false;
if ($user) {
    $storedPassword = (string)$user['password_hash'];
    $isValidPassword = hash_equals($storedPassword, $password)
        || password_verify($password, $storedPassword);
}

if (!$isValidPassword) {
    json_error('INVALID_CREDENTIALS', 'ユーザー名またはパスワードが違います。', 401);
}

login_user((int)$user['id']);

json_ok([
    'user'  => user_public($user),
    'trips' => fetch_my_trips($pdo, (int)$user['id']),
]);
