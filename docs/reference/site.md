# 公開サイトの仕組み

公開サイト（リポジトリ直下）のページ構造・GitHub Actions ワークフロー・固定データ（`src/site_static.json`）・Python スクリプトの詳細を調べるときに読みます。全体のビルドの流れは [README の「公開サイトの作られ方」](../../README.md#公開サイトの作られ方)、見た目の編集手順は [開発手順](../development.md#公開サイトの見た目や動きを変えるとき) を参照してください。

## ページの構成と表示の決まり

```
ナビゲーション（ロゴ、ABOUT / INFO リンク、SNS）
トップ（#home）
ABOUT（#about）：紹介文と更新履歴（UPDATE LOG）
INFORMATION（#info-tabs）：タブ切り替え
  ├── 展示会：開催予定 → 直近の展示（作品一覧つき）→ 過去の展示
  ├── 活動記録・告知
  ├── 入部希望の方：基本情報、画材、年間スケジュール、新歓カレンダー
  └── ご依頼の方：連絡先、過去の取り組み事例
フッター
```

- **展示会の住所**：会場名と住所で Google マップを開くリンクを生成します（下線は住所文字のみ。地図埋め込みは不使用）。
- **会期**：管理画面で生成した `date_line` をそのまま表示します。
- **作品一覧**：登録順に行ごとへ並べ、行の高さを揃えて画像の縦横比に合わせた幅で配置します（`render_work_gallery` と CSS の `.work-gallery`）。
- **記事や事例の写真**：最大 10枚を使用し、4枚まで並べて 5枚目以降は「+N」と表示します（クリックで拡大ライトボックス）。
- **新歓カレンダー・DM**：スライド表示です。新歓カレンダー（最大 10枚）の枠縦横比は、横長画面では最も横長の画像、縦長画面では最も縦長の画像（`16:9`〜`4:5`）に自動調整します。DM は画面の高さに収まるサイズにします。
- **更新履歴**：現在も公開中の項目のみ表示します。`ChangeLog` の種類と項目 ID から現在のタイトルを引いて表示するため、タイトル変更時は過去行も新タイトルに変わります（文言仕様は [データの仕様](data.md#更新履歴の文言)）。行数は無制限ですべて表示します。
- **タイムゾーン**：日付表示や `sitemap.xml` は日本時間（JST）に変換して出力します（管理画面は UTC で保存しています）。
- **SEO・所有確認**：`<title>`・`<meta name="description">`・OGP・`sitemap.xml` を自動生成します。`src/verification/` 配下の HTML ファイルはそのまま `dist/` へコピーされます。

---

## GitHub Actions とシークレット

ビルド用ワークフロー（[`.github/workflows/deploy.yml`](../../.github/workflows/deploy.yml)）は `workflow_dispatch`（管理画面からの起動または手動実行）のみで動きます。プッシュごとに動くのはテスト用ワークフロー（[`.github/workflows/check.yml`](../../.github/workflows/check.yml)）です。`deploy.yml` は `concurrency` 設定により同時実行を 1本に制限し、古いビルドによる上書きを防いでいます。

| ジョブ | 処理内容 |
|---|---|
| `build` | Python セットアップ → テスト実行 → 画像キャッシュ復元 → Google からデータ取得 → HTML 生成 → Pages 用成果物作成 → 画像キャッシュ更新・古いキャッシュ削除 |
| `deploy` | GitHub Pages へ公開 |

### 必要なシークレット

リポジトリの「Settings」→「Secrets and variables」→「Actions」に次の 2つを設定します。

| シークレット名 | 内容 |
|---|---|
| `GOOGLE_SERVICE_ACCOUNT_JSON` | サービスアカウントの秘密鍵（JSON ファイル全文） |
| `CONTENT_SPREADSHEET_ID` | コンテンツ用スプレッドシートの ID |

> コンテンツ用スプレッドシートと Drive の 4つのルートフォルダは、サービスアカウントのメールアドレス（`…@….iam.gserviceaccount.com`）へ**「閲覧者」**として共有しておく必要があります。

### 画像キャッシュ

ビルド時間の大部分を占める Drive からの画像取得を高速化するため、前回の画像を GitHub Actions キャッシュ（`drive-images-…`）に保存し、**新規画像と `md5Checksum` が変わった画像だけ**をダウンロードします（並列数 8、メタデータ取得は 100件ずつ一括）。

- **公開キャッシュへの配慮**：公開リポジトリのキャッシュは PR 作成可能なユーザーなら読める仕様のため、`prune_cache` で**現在のサイトに載る画像だけ**を残してキャッシュを保存し、保存後に古いキャッシュを削除します。
- 古いキャッシュの削除ステップは `continue-on-error: true` です（一覧取得上限 100件）。手動でキャッシュを全削除しても次回ビルドで再取得されます。
- 取得ログには `Images: 120 used, 3 downloaded, 117 from cache, 2 removed from cache, 0 no longer in Drive` のように集計が出ます。Drive 上から削除された画像（`no longer in Drive`）は除外して進みますが、共有切れや通信エラーでメタデータが読めない場合は誤削除を防ぐためビルドを停止します。
- Pages 用成果物 `github-pages` は既定で 1日間保持されます（`actions/upload-pages-artifact@v3`）。削除依頼対応時は [作品の公開停止・削除依頼に対応する](../operations.md#作品の公開停止削除依頼に対応する) を参照してください。

---

## 固定データ（`src/site_static.json`）と静的ファイル

管理画面で編集しない固定コンテンツは [`src/site_static.json`](../../src/site_static.json) と `src/` 配下の画像ファイルで管理します（変更手順は [固定の文章や画像を変える](../operations.md#固定の文章や画像を変える)）。

### `site_static.json` の項目

| キー | 内容 |
|---|---|
| `club_name_jp` / `club_name_en` | 部の名前（日本語・英語） |
| `hero_kicker` / `hero_title` / `hero_subtitle` | トップページの小見出し・大見出し・説明文 |
| `og_url` | サイトの正式 URL（OGP・SEO・`sitemap.xml` で使用） |
| `og_image` | SNS 共有時の画像（`logo.png` または URL） |
| `intro_text` | ABOUT の紹介文 |
| `information_text` | INFORMATION の導入文 |
| `exhibitions_static.summary` / `activities_static.summary` | 展示会・活動記録タブの説明文 |
| `recruit_static` | 入部希望の方タブ（`headline`・`summary`・`info_points`・`materials`・`annual_schedule`） |
| `requests_static` | ご依頼の方タブ（`summary`・`contact_email`・`contact_instagram`・`contact_x`） |
| `social_links` | `instagram` / `x` / `email` |
| `copyright` | フッターの著作権表記 |

**`recruit_static` 内の配列構造**

- `info_points`：`label`（項目名）と `text`（内容）の配列。画像を付けるときは `image`（`src/` 内のファイル名）、リンクを付けるときは `link`（`url` と `label`）を追加します。
- `materials`：`name`（画材名）と `note`（説明）の配列。
- `annual_schedule`：`period`（時期）、`label`（内容）、`accent`（色：`yellow` / `blue` / `green` / `white`）の配列。

**文章内のリンク**：`hero_subtitle`・`intro_text`・`information_text`・各タブの `summary`・`info_points` の `text` では、Markdown 記法（`[表示文字](https://example.com)`）でリンクを書けます。

### 静的画像の追加（`STATIC_FILES`）

`src/` 配下の静的画像は、ビルド最後に [`scripts/build_site.py`](../../scripts/build_site.py) が **`STATIC_FILES` に列挙されたファイル名だけ**を `dist/` へコピーしています（現在は `logo.png`・`clubroom.jpg`）。画像を追加したときは `STATIC_FILES` にもファイル名を追加してください。

---

## ファイルごとの詳細

```
（リポジトリ直下。管理画面の cms/ は docs/reference/cms.md）
├── requirements.txt              Python 依存ライブラリ
├── .github/workflows/deploy.yml  ビルドと公開のワークフロー
├── .github/workflows/check.yml   プッシュ時の自動テスト
├── .githooks/pre-commit          コミット前チェック用フック
├── tests/                        ユニットテスト（公開禁止情報検査を含む）
├── scripts/
│   ├── fetch_google_content.py   スプレッドシート・Drive からデータと画像を取得
│   ├── build_site.py             JSON から HTML 一式を生成（入口・コピー）
│   └── sitebuild/
│       ├── html.py               HTML 生成ヘルパー（html()・rich_text()）
│       ├── sections.py           各セクションの HTML 生成
│       ├── page.py               ページ全体の組み立てと SEO
│       └── images.py             画像の縦横比読み取り
├── tools/screenshot/             サンプルデータでのビルド・スクリーンショット比較（Node.js）
└── src/
    ├── site_static.json          固定の文章データ
    ├── stylesheet.css            スタイルシート
    ├── site.js                   フロントエンド動作（タブ・拡大表示・スライド）
    ├── logo.png / clubroom.jpg   静的画像
    └── verification/             Google Search Console 所有確認ファイル
```

### `scripts/fetch_google_content.py`

| 関数・クラス | 役割 |
|---|---|
| `build_clients()` | サービスアカウント鍵から Sheets / Drive の読み取り専用クライアントを構築する |
| `DriveFiles` | Drive 操作（`prefetch_meta` でメタデータ一括取得、`download` / `finish` で並列ダウンロード、`prune_cache` でキャッシュ整理） |
| `get_sheet_rows()` | シートの 1行目をキーとして各行を読み込む |
| `read_published_content()` | `_PublishedState` から公開データを読み込む（分割列を結合し、`formatVersion` を検証） |
| `referenced_file_ids()` | 公開対象が参照する Drive ファイル ID を収集する |
| `item_images()` | 項目の画像を登録順（`mediaFileIds`）に最大 10枚取得する |
| `normalize_recruit_calendar()` / `normalize_activity_articles()` / `normalize_requests()` / `normalize_exhibitions()` | 各種別データを正規化し、画像をダウンロードする |
| `normalize_change_log()` | `ChangeLog` の行（`kind`・`item_id`・`note`）を読み込む |

- **読み込み対象シート**：`_PublishedState` と `ChangeLog`（列仕様は [データの仕様](data.md)）。
- **エラー時の保護**：`_PublishedState` の欠損・破損・共有切れ・一時エラー、および `formatVersion` 不一致時は、空サイトを上書き公開しないよう即座にエラーでビルドを止めます。`ChangeLog` だけはシート未作成時のみ空として続行します。

### `scripts/build_site.py` と `scripts/sitebuild/`

| ファイル | 関数 | 役割 |
|---|---|---|
| `build_site.py` | `main()` | ビルド全体の制御と `STATIC_FILES`・`verification/` のコピー |
| `page.py` | `render_page()` / `build_seo_context()` / `render_sitemap_xml()` | HTML 全体、SEO メタタグ、`sitemap.xml` の生成 |
| `sections.py` | `render_update_log()` / `change_log_text()` | 更新履歴（日ごとにまとめ、同日同文言を重複排除） |
| `sections.py` | `render_exhibition_card()` / `render_exhibition_meta()` / `render_venue_address()` / `render_work_gallery()` | 展示会カード、会期・Google マップリンク、作品一覧 |
| `sections.py` | `render_activity_cards()` / `render_request_cards()` / `render_image_grid()` / `render_carousel()` / `render_recruit_calendar()` | 記事・事例カード、画像グリッド、カルーセル |
| `sections.py` | `render_timeline()` / `render_info_points()` / `render_material_chips()` / `render_hero()` | 年間スケジュール、基本情報、画材、ヒーロー画像 |
| `html.py` | `html()` / `rich_text()` | 自動エスケープ付き HTML 生成と改行・Markdown リンク変換 |
| `images.py` | `image_aspect()` | 画像の縦横比算出 |

管理画面側のプレビュー（`cms/UiPreview.html`）との対応は次のとおりです。

| 公開サイト（`sections.py`） | 管理画面プレビュー（`UiPreview.html`） |
|---|---|
| `render_exhibition_card()` | `buildExhibitionPreviewCardHtml()` |
| `render_exhibition_meta()` | `buildMetaListHtml()` |
| `render_work_gallery()` | `buildWorkGalleryPreviewHtml()` |
| `render_activity_cards()` / `render_request_cards()` | `buildArticlePreviewHtml()` |
| `render_image_grid()` / `render_carousel()` | `buildThumbCarouselHtml()` |
| `render_recruit_calendar()` | `buildRecruitPreviewHtml()` |
