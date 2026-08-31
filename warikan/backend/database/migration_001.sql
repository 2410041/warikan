-- =============================================================
-- 既存DB(作成済みテーブル)への追加マイグレーション
-- phpMyAdmin等でこのファイルの内容を一度だけ実行してください
-- =============================================================

-- 1) カテゴリ機能用の列 (食費/コンビニ/ガソリン/高速代/駐車場/宿泊/観光/買い出し/BBQ/その他)
ALTER TABLE expenses
  ADD COLUMN category VARCHAR(20) NOT NULL DEFAULT 'その他' AFTER title;

CREATE INDEX idx_expenses_trip_category ON expenses (trip_id, category);

-- 2) API認証用のメンバートークン
ALTER TABLE members
  ADD COLUMN member_token CHAR(64) NULL AFTER is_admin;

CREATE INDEX idx_members_token ON members (member_token);
