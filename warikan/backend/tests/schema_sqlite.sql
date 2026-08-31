-- テスト専用: schema.sql(MySQL・既存DB構成)と等価なSQLite版
-- updated_at の ON UPDATE CURRENT_TIMESTAMP はトリガーで再現する

CREATE TABLE users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  deleted_at TEXT
);

CREATE TABLE trips (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  start_date TEXT,
  end_date TEXT,
  currency TEXT NOT NULL DEFAULT 'JPY',
  invite_code TEXT UNIQUE,
  created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  deleted_at TEXT
);

CREATE TABLE members (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  trip_id INTEGER NOT NULL,
  user_id INTEGER,
  name TEXT NOT NULL,
  icon_color TEXT,
  is_admin INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  deleted_at TEXT
);

CREATE TABLE expenses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  trip_id INTEGER NOT NULL,
  paid_by_member_id INTEGER NOT NULL,
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'その他',
  amount NUMERIC NOT NULL,
  expense_date TEXT NOT NULL,
  memo TEXT,
  receipt_image_path TEXT,
  ocr_text TEXT,
  ocr_status TEXT NOT NULL DEFAULT 'none',
  created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  deleted_at TEXT
);

CREATE TABLE expense_members (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  expense_id INTEGER NOT NULL,
  member_id INTEGER NOT NULL,
  share_amount NUMERIC NOT NULL,
  status TEXT NOT NULL DEFAULT 'unpaid',
  settled_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  deleted_at TEXT,
  UNIQUE (expense_id, member_id)
);

CREATE TABLE settlements (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  trip_id INTEGER NOT NULL,
  from_member_id INTEGER NOT NULL,
  to_member_id INTEGER NOT NULL,
  amount NUMERIC NOT NULL,
  status TEXT NOT NULL DEFAULT 'unpaid',
  settled_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  deleted_at TEXT
);

CREATE TABLE expense_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  trip_id INTEGER NOT NULL,
  expense_id INTEGER,
  member_id INTEGER,
  action TEXT NOT NULL,
  detail TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

-- ON UPDATE CURRENT_TIMESTAMP 相当のトリガー
CREATE TRIGGER trg_trips_updated AFTER UPDATE ON trips
BEGIN UPDATE trips SET updated_at = datetime('now', 'localtime') WHERE id = NEW.id; END;

CREATE TRIGGER trg_members_updated AFTER UPDATE ON members
BEGIN UPDATE members SET updated_at = datetime('now', 'localtime') WHERE id = NEW.id; END;

CREATE TRIGGER trg_expenses_updated AFTER UPDATE ON expenses
BEGIN UPDATE expenses SET updated_at = datetime('now', 'localtime') WHERE id = NEW.id; END;

CREATE TRIGGER trg_expense_members_updated AFTER UPDATE ON expense_members
BEGIN UPDATE expense_members SET updated_at = datetime('now', 'localtime') WHERE id = NEW.id; END;

CREATE TRIGGER trg_settlements_updated AFTER UPDATE ON settlements
BEGIN UPDATE settlements SET updated_at = datetime('now', 'localtime') WHERE id = NEW.id; END;
