<?php
/**
 * POST /api/receipts/upload  (multipart/form-data)
 * fields: trip_id, file
 * return: { path, url }
 */

$tripId = (int)($_POST['trip_id'] ?? 0);
require_member($tripId);

$config = app_config()['upload'];

if (empty($_FILES['file']) || !is_uploaded_file($_FILES['file']['tmp_name'] ?? '')) {
    json_error('UPLOAD_ERROR', '画像ファイルを選択してください。');
}
$file = $_FILES['file'];

if ($file['error'] !== UPLOAD_ERR_OK) {
    $msg = $file['error'] === UPLOAD_ERR_INI_SIZE || $file['error'] === UPLOAD_ERR_FORM_SIZE
        ? 'ファイルサイズが大きすぎます。'
        : 'アップロードに失敗しました。もう一度お試しください。';
    json_error('UPLOAD_ERROR', $msg);
}
if ($file['size'] > $config['max_bytes']) {
    json_error('UPLOAD_ERROR', 'ファイルサイズは' . floor($config['max_bytes'] / 1024 / 1024) . 'MB以下にしてください。');
}

// MIMEはファイル内容から判定
$finfo = new finfo(FILEINFO_MIME_TYPE);
$mime  = $finfo->file($file['tmp_name']);
if (!isset($config['allowed_mimes'][$mime])) {
    json_error('UPLOAD_ERROR', '画像ファイル(JPEG/PNG/WebP/HEIC)のみアップロードできます。');
}
$ext = $config['allowed_mimes'][$mime];

// 保存先: uploads/receipts/{trip_id}/{YYYYMM}/
$subdir = $tripId . '/' . date('Ym');
$dir    = rtrim($config['dir'], '/') . '/' . $subdir;
if (!is_dir($dir) && !mkdir($dir, 0755, true) && !is_dir($dir)) {
    json_error('UPLOAD_ERROR', '保存先の作成に失敗しました。', 500);
}

$filename = date('Ymd_His') . '_' . bin2hex(random_bytes(6)) . '.' . $ext;
$destPath = $dir . '/' . $filename;

if (!move_uploaded_file($file['tmp_name'], $destPath)) {
    json_error('UPLOAD_ERROR', '画像の保存に失敗しました。', 500);
}

$relative = $subdir . '/' . $filename;

json_ok([
    'path' => $relative,
    'url'  => rtrim($config['url_prefix'], '/') . '/' . $relative,
]);
