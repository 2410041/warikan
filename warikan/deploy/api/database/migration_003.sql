-- =============================================================
-- 既存DB(作成済みテーブル)への追加マイグレーション
-- phpMyAdmin等でこのファイルの内容を一度だけ実行してください
-- ログインをユーザーアカウント(ユーザー名+パスワード)方式に変更するための変更
-- =============================================================

-- 1) アカウントテーブル。1アカウントが複数の旅行のmembersに紐づく
CREATE TABLE users (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(50) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at DATETIME NULL,

  UNIQUE KEY uq_users_username (username)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 2) members をアカウントに紐づける列
ALTER TABLE members
  ADD COLUMN user_id BIGINT UNSIGNED NULL AFTER trip_id,
  ADD CONSTRAINT fk_members_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL;

CREATE INDEX idx_members_user ON members (user_id);

-- 3) 旅行ごとのパスワードは廃止(アカウントのパスワードに一本化するため)
ALTER TABLE members DROP COLUMN password_hash;
