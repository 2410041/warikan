# 旅の割り勘 — 旅行用割り勘Webアプリ

2026/08/26〜の旅行で実際に使うための、複数人同期対応の割り勘アプリです。

- **フロントエンド**: React (Vite) — スマホ最優先のレスポンシブUI
- **バックエンド**: PHP 7.4+ (フレームワーク不使用・PDO) — ロリポップで動作
- **DB**: MySQL (utf8mb4)
- **同期**: 4秒ごとのポーリング + `updated_at` 差分取得(WebSocket不使用)
- **OCR**: ブラウザ内 Tesseract.js。金額候補を表示し、必ずユーザーが確認して選択
- **削除**: すべて論理削除(`deleted_flg`) / 支払いは変更履歴(`expense_logs`)を保存

## 主な機能

旅行作成・招待コード/URL参加・メンバー管理(色/管理者)・支払い登録(カテゴリ/
割り勘対象選択/レシート画像/OCR)・一覧(絞込/検索/ソート)・編集/削除(履歴付き)・
リアルタイム同期・最少送金回数の精算計算・精算済みチェック・LINE共有テキスト・集計画面

## ディレクトリ

```
frontend/   React アプリ (npm install && npm run build → dist/)
backend/    PHP API (api/ 配下がエンドポイント)
deploy/     ロリポップ設置用 .htaccess
docs/       設計ドキュメント & 設置手順
```

## セットアップ(開発)

```bash
# 1) DB: MySQLに backend/database/schema.sql を実行
# 2) backend/config/config.php のDB情報を編集
# 3) APIサーバー (プロジェクトルートで)
php -S localhost:8000 -t backend/api backend/api/index.php
# 4) フロント
cd frontend && npm install && npm run dev  # http://localhost:5173
```

※ 開発時は `backend/config/config.php` の `url_prefix` を利用する画像URLが
`/uploads/...` のため、vite.config.js のプロキシ設定で 8000 番へ転送されます。
開発中の画像配信を確認する場合は `php -S localhost:8000 -t backend` のように
backend をドキュメントルートにしても構いません(APIルートは .htaccess 不要の
ルーターファイル指定で動作)。

## テスト

```bash
php backend/tests/settlement_test.php    # 精算ロジック単体テスト
php backend/tests/integration_test.php   # API結合テスト(SQLite使用・MySQL不要)
```

## 本番設置

`docs/05_ロリポップ設置手順.md` を参照してください。

## build
cd frontend

npm run build

cd ../

cp -r frontend/dist/* deploy/
mkdir -p deploy/api
cp -r backend/* deploy/api/
cp deploy/root.htaccess deploy/.htaccess