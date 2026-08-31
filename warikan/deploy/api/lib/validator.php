<?php
/**
 * 入力バリデーション
 */

const EXPENSE_CATEGORIES = [
    '食費', 'コンビニ', 'ガソリン', '高速代', '駐車場',
    '宿泊', '観光', '買い出し', 'BBQ', 'その他',
];

/**
 * 支払い登録/更新の入力チェック。
 * エラーがあれば ['field' => 'メッセージ'] を返し、なければ空配列。
 */
function validate_expense(array $in): array
{
    $errors = [];

    $title = trim((string)($in['title'] ?? ''));
    if ($title === '') {
        $errors['title'] = 'タイトルは必須です。';
    } elseif (mb_strlen($title) > 150) {
        $errors['title'] = 'タイトルは150文字以内で入力してください。';
    }

    $amount = $in['amount'] ?? null;
    // is_numeric()は "1e5" のような指数表記もtrueになってしまうため、
    // 文字列で来た場合は半角数字のみを整数として受け付ける
    $amountIsValidNumber = is_string($amount)
        ? (bool)preg_match('/^\d+$/', $amount)
        : (is_int($amount) || (is_float($amount) && floor($amount) === $amount));
    if ($amount === null || $amount === '') {
        $errors['amount'] = '金額は必須です。';
    } elseif (!$amountIsValidNumber) {
        $errors['amount'] = '金額は整数で入力してください。';
    } elseif ((int)$amount < 1) {
        $errors['amount'] = '金額は1円以上で入力してください。';
    } elseif ((int)$amount > 99999999) {
        $errors['amount'] = '金額が大きすぎます。';
    }

    if (empty($in['paid_by_member_id']) || (int)$in['paid_by_member_id'] < 1) {
        $errors['paid_by_member_id'] = '支払った人は必須です。';
    }

    $date = (string)($in['expense_date'] ?? '');
    if ($date === '') {
        $errors['expense_date'] = '支払い日は必須です。';
    } elseif (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $date) || !strtotime($date)) {
        $errors['expense_date'] = '支払い日の形式が不正です。';
    }

    $category = (string)($in['category'] ?? '');
    if ($category === '') {
        $errors['category'] = 'カテゴリは必須です。';
    } elseif (!in_array($category, EXPENSE_CATEGORIES, true)) {
        $errors['category'] = 'カテゴリが不正です。';
    }

    $participants = $in['participant_member_ids'] ?? [];
    if (!is_array($participants) || count($participants) < 1) {
        $errors['participant_member_ids'] = '割り勘対象メンバーを1人以上選択してください。';
    }

    if (isset($in['memo']) && mb_strlen((string)$in['memo']) > 2000) {
        $errors['memo'] = 'メモは2000文字以内で入力してください。';
    }

    return $errors;
}

/** 旅行作成/更新の入力チェック */
function validate_trip(array $in): array
{
    $errors = [];
    $name = trim((string)($in['name'] ?? ''));
    if ($name === '') {
        $errors['name'] = '旅行名は必須です。';
    } elseif (mb_strlen($name) > 100) {
        $errors['name'] = '旅行名は100文字以内で入力してください。';
    }
    foreach (['start_date' => '開始日', 'end_date' => '終了日'] as $key => $label) {
        $v = (string)($in[$key] ?? '');
        if ($v === '') {
            $errors[$key] = $label . 'は必須です。';
        } elseif (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $v) || !strtotime($v)) {
            $errors[$key] = $label . 'の形式が不正です。';
        }
    }
    if (empty($errors) && $in['end_date'] < $in['start_date']) {
        $errors['end_date'] = '終了日は開始日以降にしてください。';
    }
    return $errors;
}

/** メンバー名の入力チェック */
function validate_member_name(string $name): ?string
{
    $name = trim($name);
    if ($name === '') {
        return '名前は必須です。';
    }
    if (mb_strlen($name) > 50) {
        return '名前は50文字以内で入力してください。';
    }
    return null;
}

/** ユーザー名(ログインID)の入力チェック (2〜30文字、空白は不可。ひらがな等も可) */
function validate_username(string $username): ?string
{
    if ($username === '') {
        return 'ユーザー名は必須です。';
    }
    if (mb_strlen($username) < 2 || mb_strlen($username) > 30) {
        return 'ユーザー名は2〜30文字で入力してください。';
    }
    if (preg_match('/\s/u', $username)) {
        return 'ユーザー名に空白は使用できません。';
    }
    return null;
}

/** パスワードの入力チェック (4〜100文字) */
function validate_password(string $password): ?string
{
    if ($password === '') {
        return 'パスワードは必須です。';
    }
    if (mb_strlen($password) < 4) {
        return 'パスワードは4文字以上で入力してください。';
    }
    if (mb_strlen($password) > 100) {
        return 'パスワードは100文字以内で入力してください。';
    }
    return null;
}

/** 色コードの正規化 (不正なら既定色) */
function normalize_color(?string $color): string
{
    $color = (string)$color;
    if (preg_match('/^#[0-9a-fA-F]{6}$/', $color)) {
        return strtoupper($color);
    }
    return '#4A90D9';
}

/** バリデーションエラーを400で返す */
function abort_validation(array $errors): void
{
    json_error('VALIDATION_ERROR', '入力内容を確認してください。', 400, ['fields' => $errors]);
}
