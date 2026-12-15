# 凌美会ホームページ

凌美会のホームページ（<https://ryobi-art-club.github.io/homepage/>）と、部員が内容を編集・公開する管理画面のリポジトリです。次の2つの部分で構成されています。

| 場所 | 役割 |
|---|---|
| リポジトリ直下（`scripts/`・`src/` など） | **公開サイト**。管理画面で保存された内容から HTML を生成し、GitHub Pages で公開する |
| `cms/` | 部員がホームページの内容を編集・公開する**管理画面**。Google Apps Script（GAS）で動く |

- **想定する読者**：開発・運用資料は、プログラミングを少し知っている人を想定しています。GAS や GitHub に慣れていなくても読めるように書いています。
- **管理者**：資料内の「管理者」は、このホームページを運用・管理する担当者を指します。

## こんなときは

| 目的 | 読む資料 |
|---|---|
| システム全体を把握したい | このページの「[システムの全体像](#システムの全体像)」 |
| 開発環境を整えてコードを直したい | [開発手順](docs/development.md) と [コードを書くときの決まり](docs/coding-rules.md) |
| 実装を読み始めたい | [コードを読み始めるとき](docs/development.md#コードを読み始めるとき) |
| 管理者を交代する | [アカウントと権限](docs/operations.md#アカウントと権限) |
| 部員の追加・年度替わり・固定文言の変更をしたい | [運用手順](docs/operations.md) |
| 部員から相談された・エラー通知が来た・反映されない | [困ったとき（トラブルシューティング）](docs/troubleshooting.md) |
| 作品を消してほしいと頼まれた・管理画面を止めたい・鍵などを公開してしまった | [たまに必要になる対応](docs/operations.md#たまに必要になる対応)・[秘密の情報を誤って公開したとき](docs/troubleshooting.md#秘密の情報を誤って公開したとき) |
| 管理画面の仕組みを詳しく調べたい | [管理画面の仕組み](docs/reference/cms.md) |
| 公開サイトの仕組みや `site_static.json` を調べたい | [公開サイトの仕組み](docs/reference/site.md) |
| スプレッドシートや保存 JSON の仕様を調べたい・変えたい | [データの仕様](docs/reference/data.md) |
| なぜこの設計になっているか知りたい | [設計の判断](docs/decisions.md) |
| システムを一から作り直したい・バックアップから戻したい | [初期構築と復旧の手順](docs/setup.md) |

> **AI エージェントに作業を頼むとき**：[`AGENTS.md`](AGENTS.md) に AI 向けのルールと参照先をまとめています。

## よく使うコマンド

セットアップが終わったあとの日常的な確認コマンドです（手順の詳細は [開発手順](docs/development.md)）。

```powershell
# 公開サイトのテスト・公開禁止ファイルの検査（リポジトリ直下で、Python 仮想環境を有効にして実行）
python -m unittest discover tests
python tests/test_repository_contents.py

# 公開サイトをサンプルデータでビルドしてスクリーンショットを撮る（リポジトリ直下）
node tools/screenshot/shoot.cjs

# 管理画面のユニットテスト・ローカルプレビュー・スクリーンショット（cms/ に移動して実行）
cd cms
node --test tests/*.cjs
node tools/preview/build.cjs
node tools/preview/shoot.cjs

# 管理画面のコードを GAS へ反映する（リポジトリ直下）
clasp -P cms push
```

## システムの全体像

```mermaid
flowchart LR
  member(["部員"])

  subgraph cmsBox["管理画面 cms/（GAS）"]
    auth["ログイン<br>AppAuth.js"]
    content["内容の保存・公開<br>Content*.js"]
    media["画像<br>Media*.js"]
    gem["目録読み取り・誤字チェック<br>AppGemini.js"]
    dispatch["サイトビルド起動<br>ContentSiteBuild.js"]
  end

  subgraph googleBox["Google のサービス"]
    mail["Gmail"]
    allow[("許可リスト<br>（スプレッドシート）")]
    sheet[("内容のスプレッドシート<br>_PublishedState・ChangeLog など")]
    drive[("Google Drive<br>画像フォルダ")]
    gemini["Gemini API"]
  end

  subgraph ghBox["GitHub（このリポジトリ）"]
    actions["GitHub Actions<br>.github/workflows/deploy.yml"]
    build["サイト生成<br>scripts/ と src/"]
    pages["GitHub Pages"]
  end

  visitor(["閲覧者"])

  member -->|"HtmlService"| cmsBox
  auth -->|"MailApp"| mail
  auth -->|"SpreadsheetApp"| allow
  content -->|"SpreadsheetApp / Sheets API"| sheet
  media -->|"DriveApp"| drive
  gem -->|"UrlFetchApp"| gemini
  dispatch -->|"UrlFetchApp / GitHub API"| actions
  actions --> build
  sheet -->|"Sheets API（読み取り専用）"| build
  drive -->|"Drive API（読み取り専用）"| build
  build -->|"dist/"| pages
  pages --> visitor
```

- **データベースは使わず、データの置き場所はスプレッドシートと Google Drive だけ**です。
- **公開サイトは、管理画面の「公開する」または GitHub Actions の手動実行で更新されます。** リポジトリへプッシュしただけでは公開サイトは更新されず、定期的な自動更新もありません。実行から数分で反映されます（手順は [公開サイトを反映する](docs/development.md#公開サイトを反映する)）。
- 管理画面の「下書き保存」はスプレッドシートの内部シート（`_Drafts`）に保存するだけで、公開サイトには影響しません。
- 公開サイトに表示されるのは、管理画面で「公開中」になっている項目だけです。

### どこを直せばよいか

| 変えたいもの | 直す場所 | 反映方法 |
|---|---|---|
| 展示会・活動記録・新歓・ご依頼の内容 | 管理画面で編集（コードは触らない） | 管理画面の「公開する」 |
| ログインできる部員 | 許可リスト用スプレッドシート | [部員を追加する・外す](docs/operations.md#部員を追加する外す) |
| サイトの固定文章（紹介文・活動場所・年間スケジュール・連絡先など） | `src/site_static.json` | プッシュしてワークフローを手動実行（[固定の文章や画像を変える](docs/operations.md#固定の文章や画像を変える)） |
| サイトの見た目・動き | `src/stylesheet.css`・`src/site.js`・`scripts/sitebuild/` | 同上（[公開サイトの見た目や動きを変えるとき](docs/development.md#公開サイトの見た目や動きを変えるとき)） |
| ロゴ・部室の写真 | `src/logo.png`・`src/clubroom.jpg` | 同上 |
| スプレッドシートや Drive からの読み込み処理 | `scripts/fetch_google_content.py` | 同上。管理画面と同じデータを読むため、[データの仕様](docs/reference/data.md) も合わせて確認する |
| 管理画面の画面・処理 | `cms/Ui*.html`・`cms/*.js`（[管理画面の仕組み](docs/reference/cms.md)） | `clasp -P cms push` してデプロイ（[管理画面を反映する](docs/development.md#管理画面を反映する)） |
| サイトビルドの手順そのもの | `.github/workflows/deploy.yml` | プッシュすると次回の公開から使われる |

### 使っている機能一覧

| 機能・サービス | 使っている場所 | 用途 |
|---|---|---|
| `HtmlService` | `cms/AppMain.js` | 管理画面の表示 |
| `SpreadsheetApp`・Sheets API | `cms/Content*.js`・`cms/AppAuth.js` | 内容と許可リストの読み書き（Sheets API は一括読み取りで高速化するため） |
| `DriveApp` | `cms/Media*.js` | 画像とフォルダの管理 |
| `MailApp` | `cms/AppAuth.js`・`cms/AppErrorReport.js` | 確認コードと、管理者へのエラー通知メール送信 |
| `CacheService` | `cms/AppAuth.js`・`cms/AppErrorReport.js` | 確認コード・セッション・回数制限の一時保持（最長6時間） |
| `LockService` | `cms/ContentApi.js`・`cms/ContentProofread.js`・`cms/MediaApi.js` | 同時保存・公開時の競合防止 |
| `PropertiesService` | `cms/AppConfig.js`・`cms/AppErrorReport.js` | スクリプト プロパティの読み込み |
| `UrlFetchApp` → Gemini API | `cms/AppGemini.js` | 目録からの作品情報読み取り、公開前の誤字チェック |
| `UrlFetchApp` → GitHub API | `cms/ContentSiteBuild.js` | GitHub App 権限でのワークフロー起動 |
| Sheets API・Drive API（サービスアカウント） | `scripts/fetch_google_content.py` | 公開済み内容と画像の取得（読み取り専用） |
| GitHub Actions・GitHub Pages | `.github/workflows/deploy.yml`・`check.yml` | サイトのビルド・公開と、プッシュごとの自動テスト |

設定値の一覧は [スクリプト プロパティと定数](docs/reference/cms.md#スクリプト-プロパティscript-propertiesと定数) にあります。

### 公開サイトの作られ方

```mermaid
sequenceDiagram
  actor member as 部員
  participant cms as 管理画面（GAS）
  participant google as スプレッドシート・Drive
  participant actions as GitHub Actions
  participant pages as GitHub Pages

  member->>cms: 「公開する」
  cms->>cms: 誤字チェック（Gemini API）
  cms->>google: 公開内容を _PublishedState に保存<br>画像を公開用フォルダへ移動<br>ChangeLog に更新履歴を追加
  cms->>actions: ワークフローを起動（GitHub API）
  cms-->>member: 「公開を開始しました」
  actions->>google: 1. scripts/fetch_google_content.py<br>内容と画像を読み取り専用で取得
  actions->>actions: 2. scripts/build_site.py<br>src/ と取得データから dist/ を生成
  actions->>pages: 3. dist/ を公開
  Note over member,pages: 「公開する」から数分でサイトに反映
```

- ページは `index.html` の1枚だけで、タブの切り替えなどは `src/site.js` で行います。

## 著作権

© 神戸大学美術部凌美会

- このリポジトリのコード・デザイン（CSS）・ロゴ・固定の文章の著作権は、神戸大学美術部凌美会にあります。閲覧は歓迎しますが、許可なく利用したり複製してサイトを作成したりすることはできません。
- サイトに掲載している作品画像の著作権は、それぞれの作者に帰属します。
- オープンソースライセンスは付けていません（理由は [設計の判断](docs/decisions.md)）。
