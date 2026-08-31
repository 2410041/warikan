-- =============================================================
-- 既存DB(作成済みテーブル)への追加マイグレーション
-- phpMyAdmin等でこのファイルの内容を一度だけ実行してください
-- 支払いごと・参加者ごとに「受け取り済み」を確定できるようにする
-- =============================================================

ALTER TABLE expense_members
  ADD COLUMN status VARCHAR(30) NOT NULL DEFAULT 'unpaid' COMMENT '受け取り状態(unpaid=未受取/paid=受取済み)' AFTER share_amount,
  ADD COLUMN settled_at DATETIME NULL COMMENT '受け取りを確定した日時' AFTER status;
