-- =============================================================
-- 旅行用割り勘アプリ DBスキーマ (MySQL / InnoDB / utf8mb4)
-- ※ すでにテーブル作成済みの環境では、このファイルではなく
--    migration_001.sql 〜 migration_005.sql を順に実行してください。
--    このファイルは「ゼロから作り直す場合」の完全版です。
-- 論理削除: deleted_at (NULL=有効 / 日時=削除済み)
-- 差分同期: updated_at
-- =============================================================

SET NAMES utf8mb4;

-- アカウント(ユーザー名+パスワードでアプリ全体にログインする単位)。
-- 1アカウントが複数の旅行のmembersに紐づく。
CREATE TABLE users (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY COMMENT '主キー',
  username VARCHAR(50) NOT NULL COMMENT 'ログインID(サイト全体で一意)',
  password_hash VARCHAR(255) NOT NULL COMMENT 'パスワードのハッシュ値(password_hash()で生成、平文は保存しない)',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '作成日時',
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新日時',
  deleted_at DATETIME NULL COMMENT '論理削除日時(NULL=有効)',

  UNIQUE KEY uq_users_username (username)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  COMMENT='アカウント: ユーザー名+パスワードでアプリ全体にログインする単位。1アカウントが複数の旅行のmembersに紐づく';

CREATE TABLE trips (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY COMMENT '主キー',
  name VARCHAR(100) NOT NULL COMMENT '旅行名',
  start_date DATE NULL COMMENT '開始日',
  end_date DATE NULL COMMENT '終了日',
  currency VARCHAR(10) NOT NULL DEFAULT 'JPY' COMMENT '通貨コード',
  invite_code VARCHAR(50) UNIQUE COMMENT '招待コード(参加用、8桁・一意)',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '作成日時',
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新日時(差分同期の基準)',
  deleted_at DATETIME NULL COMMENT '論理削除日時(NULL=有効)'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  COMMENT='旅行(割り勘のグループ単位)';

CREATE TABLE members (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY COMMENT '主キー',
  trip_id BIGINT UNSIGNED NOT NULL COMMENT '所属する旅行(trips.id)',
  user_id BIGINT UNSIGNED NULL COMMENT '紐づくアカウント(users.id)。NULLはまだ誰も引き継いでいない代理登録メンバー',
  name VARCHAR(100) NOT NULL COMMENT 'この旅行内での表示名(ニックネーム)',
  icon_color VARCHAR(20) NULL COMMENT 'アイコンの色(#RRGGBB)',
  is_admin TINYINT(1) NOT NULL DEFAULT 0 COMMENT '管理者フラグ(1=管理者)',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '作成日時',
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新日時(差分同期の基準)',
  deleted_at DATETIME NULL COMMENT '論理削除日時(NULL=有効)',

  CONSTRAINT fk_members_trip
    FOREIGN KEY (trip_id) REFERENCES trips(id)
    ON DELETE RESTRICT,

  CONSTRAINT fk_members_user
    FOREIGN KEY (user_id) REFERENCES users(id)
    ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  COMMENT='旅行ごとのメンバー(表示名・色・管理者フラグ)。1旅行につき複数行あり、usersアカウントと紐づく';

CREATE TABLE expenses (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY COMMENT '主キー',
  trip_id BIGINT UNSIGNED NOT NULL COMMENT '所属する旅行(trips.id)',
  paid_by_member_id BIGINT UNSIGNED NOT NULL COMMENT '支払った人(members.id)',
  title VARCHAR(150) NOT NULL COMMENT 'タイトル(例: BBQ食材)',
  category VARCHAR(20) NOT NULL DEFAULT 'その他' COMMENT 'カテゴリ(食費/ガソリン等)',
  amount DECIMAL(10,2) NOT NULL COMMENT '金額(円)',
  expense_date DATE NOT NULL COMMENT '支払った日',
  memo TEXT NULL COMMENT 'メモ(任意)',
  receipt_image_path VARCHAR(255) NULL COMMENT 'レシート画像の保存パス',
  ocr_text TEXT NULL COMMENT 'レシートOCRで読み取った全文テキスト',
  ocr_status VARCHAR(30) NOT NULL DEFAULT 'none' COMMENT 'OCR状態(none/pending/success/failed/manual)',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '作成日時',
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新日時(差分同期の基準)',
  deleted_at DATETIME NULL COMMENT '論理削除日時(NULL=有効)',

  CONSTRAINT fk_expenses_trip
    FOREIGN KEY (trip_id) REFERENCES trips(id)
    ON DELETE RESTRICT,

  CONSTRAINT fk_expenses_paid_by_member
    FOREIGN KEY (paid_by_member_id) REFERENCES members(id)
    ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  COMMENT='支払い(立て替え)の記録';

CREATE TABLE expense_members (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY COMMENT '主キー',
  expense_id BIGINT UNSIGNED NOT NULL COMMENT '対象の支払い(expenses.id)',
  member_id BIGINT UNSIGNED NOT NULL COMMENT '割り勘対象のメンバー(members.id)',
  share_amount DECIMAL(10,2) NOT NULL COMMENT 'このメンバーの負担額(円、端数調整済み)',
  status VARCHAR(30) NOT NULL DEFAULT 'unpaid' COMMENT '受け取り状態(unpaid=未受取/paid=受取済み)',
  settled_at DATETIME NULL COMMENT '受け取りを確定した日時',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '作成日時',
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新日時(差分同期の基準)',
  deleted_at DATETIME NULL COMMENT '論理削除日時(NULL=有効。割り勘対象から外れた時に設定)',

  CONSTRAINT fk_expense_members_expense
    FOREIGN KEY (expense_id) REFERENCES expenses(id)
    ON DELETE RESTRICT,

  CONSTRAINT fk_expense_members_member
    FOREIGN KEY (member_id) REFERENCES members(id)
    ON DELETE RESTRICT,

  UNIQUE KEY uq_expense_member (expense_id, member_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  COMMENT='支払いごとの割り勘対象と負担額(誰がいくら払うか)';

CREATE TABLE settlements (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY COMMENT '主キー',
  trip_id BIGINT UNSIGNED NOT NULL COMMENT '所属する旅行(trips.id)',
  from_member_id BIGINT UNSIGNED NOT NULL COMMENT '支払う側のメンバー(members.id)',
  to_member_id BIGINT UNSIGNED NOT NULL COMMENT '受け取る側のメンバー(members.id)',
  amount DECIMAL(10,2) NOT NULL COMMENT '送金額(円)',
  status VARCHAR(30) NOT NULL DEFAULT 'unpaid' COMMENT '精算状態(unpaid=未精算/paid=精算済み)',
  settled_at DATETIME NULL COMMENT '精算済みにした日時',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '作成日時',
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新日時(差分同期の基準)',
  deleted_at DATETIME NULL COMMENT '論理削除日時(NULL=有効)',

  CONSTRAINT fk_settlements_trip
    FOREIGN KEY (trip_id) REFERENCES trips(id)
    ON DELETE RESTRICT,

  CONSTRAINT fk_settlements_from_member
    FOREIGN KEY (from_member_id) REFERENCES members(id)
    ON DELETE RESTRICT,

  CONSTRAINT fk_settlements_to_member
    FOREIGN KEY (to_member_id) REFERENCES members(id)
    ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  COMMENT='精算(誰が誰にいくら送金すればよいか)の計算結果と精算済みフラグ';

CREATE TABLE expense_logs (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY COMMENT '主キー',
  trip_id BIGINT UNSIGNED NOT NULL COMMENT '所属する旅行(trips.id)',
  expense_id BIGINT UNSIGNED NULL COMMENT '対象の支払い(expenses.id、支払い削除時はNULL)',
  member_id BIGINT UNSIGNED NULL COMMENT '操作したメンバー(members.id、メンバー削除時はNULL)',
  action VARCHAR(50) NOT NULL COMMENT '操作種別(create/update/delete/restore/ocr_save/settle_paid等)',
  detail TEXT NULL COMMENT '変更内容の詳細(JSON文字列、before/afterなど)',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '作成日時',

  CONSTRAINT fk_expense_logs_trip
    FOREIGN KEY (trip_id) REFERENCES trips(id)
    ON DELETE RESTRICT,

  CONSTRAINT fk_expense_logs_expense
    FOREIGN KEY (expense_id) REFERENCES expenses(id)
    ON DELETE SET NULL,

  CONSTRAINT fk_expense_logs_member
    FOREIGN KEY (member_id) REFERENCES members(id)
    ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  COMMENT='支払いの変更履歴(誰がいつ何をしたかの監査ログ)';

-- インデックス
CREATE INDEX idx_members_trip_updated ON members (trip_id, updated_at);
CREATE INDEX idx_expenses_trip_updated ON expenses (trip_id, updated_at);
CREATE INDEX idx_expense_members_expense_updated ON expense_members (expense_id, updated_at);
CREATE INDEX idx_settlements_trip_updated ON settlements (trip_id, updated_at);
CREATE INDEX idx_expense_logs_trip_created ON expense_logs (trip_id, created_at);
CREATE INDEX idx_expenses_trip_category ON expenses (trip_id, category);
CREATE INDEX idx_members_user ON members (user_id);
