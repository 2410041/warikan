-- =============================================================
-- 既存DB(作成済みテーブル)への追加マイグレーション
-- phpMyAdmin等でこのファイルの内容を一度だけ実行してください
-- テーブル・カラムにコメントを付与する(データ・構造の変更はなし)
-- =============================================================

ALTER TABLE users COMMENT = 'アカウント: ユーザー名+パスワードでアプリ全体にログインする単位。1アカウントが複数の旅行のmembersに紐づく';
ALTER TABLE users
  MODIFY COLUMN id BIGINT UNSIGNED AUTO_INCREMENT COMMENT '主キー',
  MODIFY COLUMN username VARCHAR(50) NOT NULL COMMENT 'ログインID(サイト全体で一意)',
  MODIFY COLUMN password_hash VARCHAR(255) NOT NULL COMMENT 'パスワードのハッシュ値(password_hash()で生成、平文は保存しない)',
  MODIFY COLUMN created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '作成日時',
  MODIFY COLUMN updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新日時',
  MODIFY COLUMN deleted_at DATETIME NULL COMMENT '論理削除日時(NULL=有効)';

ALTER TABLE trips COMMENT = '旅行(割り勘のグループ単位)';
ALTER TABLE trips
  MODIFY COLUMN id BIGINT UNSIGNED AUTO_INCREMENT COMMENT '主キー',
  MODIFY COLUMN name VARCHAR(100) NOT NULL COMMENT '旅行名',
  MODIFY COLUMN start_date DATE NULL COMMENT '開始日',
  MODIFY COLUMN end_date DATE NULL COMMENT '終了日',
  MODIFY COLUMN currency VARCHAR(10) NOT NULL DEFAULT 'JPY' COMMENT '通貨コード',
  MODIFY COLUMN invite_code VARCHAR(50) NULL COMMENT '招待コード(参加用、8桁・一意)',
  MODIFY COLUMN created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '作成日時',
  MODIFY COLUMN updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新日時(差分同期の基準)',
  MODIFY COLUMN deleted_at DATETIME NULL COMMENT '論理削除日時(NULL=有効)';

ALTER TABLE members COMMENT = '旅行ごとのメンバー(表示名・色・管理者フラグ)。1旅行につき複数行あり、usersアカウントと紐づく';
ALTER TABLE members
  MODIFY COLUMN id BIGINT UNSIGNED AUTO_INCREMENT COMMENT '主キー',
  MODIFY COLUMN trip_id BIGINT UNSIGNED NOT NULL COMMENT '所属する旅行(trips.id)',
  MODIFY COLUMN user_id BIGINT UNSIGNED NULL COMMENT '紐づくアカウント(users.id)。NULLはまだ誰も引き継いでいない代理登録メンバー',
  MODIFY COLUMN name VARCHAR(100) NOT NULL COMMENT 'この旅行内での表示名(ニックネーム)',
  MODIFY COLUMN icon_color VARCHAR(20) NULL COMMENT 'アイコンの色(#RRGGBB)',
  MODIFY COLUMN is_admin TINYINT(1) NOT NULL DEFAULT 0 COMMENT '管理者フラグ(1=管理者)',
  MODIFY COLUMN created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '作成日時',
  MODIFY COLUMN updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新日時(差分同期の基準)',
  MODIFY COLUMN deleted_at DATETIME NULL COMMENT '論理削除日時(NULL=有効)';

ALTER TABLE expenses COMMENT = '支払い(立て替え)の記録';
ALTER TABLE expenses
  MODIFY COLUMN id BIGINT UNSIGNED AUTO_INCREMENT COMMENT '主キー',
  MODIFY COLUMN trip_id BIGINT UNSIGNED NOT NULL COMMENT '所属する旅行(trips.id)',
  MODIFY COLUMN paid_by_member_id BIGINT UNSIGNED NOT NULL COMMENT '支払った人(members.id)',
  MODIFY COLUMN title VARCHAR(150) NOT NULL COMMENT 'タイトル(例: BBQ食材)',
  MODIFY COLUMN category VARCHAR(20) NOT NULL DEFAULT 'その他' COMMENT 'カテゴリ(食費/ガソリン等)',
  MODIFY COLUMN amount DECIMAL(10,2) NOT NULL COMMENT '金額(円)',
  MODIFY COLUMN expense_date DATE NOT NULL COMMENT '支払った日',
  MODIFY COLUMN memo TEXT NULL COMMENT 'メモ(任意)',
  MODIFY COLUMN receipt_image_path VARCHAR(255) NULL COMMENT 'レシート画像の保存パス',
  MODIFY COLUMN ocr_text TEXT NULL COMMENT 'レシートOCRで読み取った全文テキスト',
  MODIFY COLUMN ocr_status VARCHAR(30) NOT NULL DEFAULT 'none' COMMENT 'OCR状態(none/pending/success/failed/manual)',
  MODIFY COLUMN created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '作成日時',
  MODIFY COLUMN updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新日時(差分同期の基準)',
  MODIFY COLUMN deleted_at DATETIME NULL COMMENT '論理削除日時(NULL=有効)';

ALTER TABLE expense_members COMMENT = '支払いごとの割り勘対象と負担額(誰がいくら払うか)';
ALTER TABLE expense_members
  MODIFY COLUMN id BIGINT UNSIGNED AUTO_INCREMENT COMMENT '主キー',
  MODIFY COLUMN expense_id BIGINT UNSIGNED NOT NULL COMMENT '対象の支払い(expenses.id)',
  MODIFY COLUMN member_id BIGINT UNSIGNED NOT NULL COMMENT '割り勘対象のメンバー(members.id)',
  MODIFY COLUMN share_amount DECIMAL(10,2) NOT NULL COMMENT 'このメンバーの負担額(円、端数調整済み)',
  MODIFY COLUMN created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '作成日時',
  MODIFY COLUMN updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新日時(差分同期の基準)',
  MODIFY COLUMN deleted_at DATETIME NULL COMMENT '論理削除日時(NULL=有効。割り勘対象から外れた時に設定)';

ALTER TABLE settlements COMMENT = '精算(誰が誰にいくら送金すればよいか)の計算結果と精算済みフラグ';
ALTER TABLE settlements
  MODIFY COLUMN id BIGINT UNSIGNED AUTO_INCREMENT COMMENT '主キー',
  MODIFY COLUMN trip_id BIGINT UNSIGNED NOT NULL COMMENT '所属する旅行(trips.id)',
  MODIFY COLUMN from_member_id BIGINT UNSIGNED NOT NULL COMMENT '支払う側のメンバー(members.id)',
  MODIFY COLUMN to_member_id BIGINT UNSIGNED NOT NULL COMMENT '受け取る側のメンバー(members.id)',
  MODIFY COLUMN amount DECIMAL(10,2) NOT NULL COMMENT '送金額(円)',
  MODIFY COLUMN status VARCHAR(30) NOT NULL DEFAULT 'unpaid' COMMENT '精算状態(unpaid=未精算/paid=精算済み)',
  MODIFY COLUMN settled_at DATETIME NULL COMMENT '精算済みにした日時',
  MODIFY COLUMN created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '作成日時',
  MODIFY COLUMN updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新日時(差分同期の基準)',
  MODIFY COLUMN deleted_at DATETIME NULL COMMENT '論理削除日時(NULL=有効)';

ALTER TABLE expense_logs COMMENT = '支払いの変更履歴(誰がいつ何をしたかの監査ログ)';
ALTER TABLE expense_logs
  MODIFY COLUMN id BIGINT UNSIGNED AUTO_INCREMENT COMMENT '主キー',
  MODIFY COLUMN trip_id BIGINT UNSIGNED NOT NULL COMMENT '所属する旅行(trips.id)',
  MODIFY COLUMN expense_id BIGINT UNSIGNED NULL COMMENT '対象の支払い(expenses.id、支払い削除時はNULL)',
  MODIFY COLUMN member_id BIGINT UNSIGNED NULL COMMENT '操作したメンバー(members.id、メンバー削除時はNULL)',
  MODIFY COLUMN action VARCHAR(50) NOT NULL COMMENT '操作種別(create/update/delete/restore/ocr_save/settle_paid等)',
  MODIFY COLUMN detail TEXT NULL COMMENT '変更内容の詳細(JSON文字列、before/afterなど)',
  MODIFY COLUMN created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '作成日時';
