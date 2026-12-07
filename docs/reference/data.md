# データの仕様（スプレッドシートと保存形式）

管理画面が書き込み、公開サイトのビルドが読み込むデータの契約です。項目を追加・変更するときは、この資料を確認して両方を一緒に修正します。

シートは初回保存・公開時に自動作成されます（シート名は `AppConfig.js` の `CONTENT_SHEETS`）。列は 1行目のヘッダ名で識別するため、列順には依存しません。

## 公開内容（`_PublishedState`）

公開済みの全コンテンツ（新歓カレンダー・活動記録・展示会・ご依頼事例）は、`_PublishedState` シート 1か所に JSON 形式で保存します。

- シート未作成時（初回構築直後）は空の状態から始まります。
- データが破損している場合、管理画面もサイトビルドも空として扱わずエラーで停止します（空の公開データでサイト内容を消してしまうのを防ぐため）。復旧は [保存データを読めないとき](../troubleshooting.md#保存データを読めないとき) を参照してください。

| 列名 | 内容 |
|---|---|
| `updated_at` / `revision` | 内容が変わった最後の公開日時・連番 |
| `sha256` | 内容のハッシュ値（前回公開から内容が変わったかの判定に使用） |
| `payload_json`（`_2`、`_3`…） | 内容の JSON（長い場合は分割。詳細は [長い JSON の分割保存](#長い-json-の分割保存)） |

## 内容の JSON 形式（formatVersion: 2）

管理画面の `cms/ContentModel.js`（`CONTENT_FIELDS`）と公開サイトの [`scripts/fetch_google_content.py`](site.md#scriptsfetch_google_contentpy) でこの形式を共有しています。

```json
{
  "formatVersion": 2,
  "recruitCalendars": [{ "year": "2026", "mediaFolderId": "…", "mediaFileIds": ["…"], "published": true }],
  "activityArticles": [{ "articleId": "activity-…", "title": "…", "category": "record", "body": "…",
                         "mediaFolderId": "…", "mediaFileIds": ["…"], "published": true, "createdAt": "2026-10-30T07:50:18.481Z" }],
  "exhibitions": [{ "exhibitionId": "exhibition-…", "title": "…", "subtitle": "…", "theme": "…",
                    "venueName": "…", "venueAddress": "…", "dateLine": "…", "timeLine": "…",
                    "displayBucket": "upcoming", "mediaFolderId": "…", "dmFileIds": ["…"],
                    "works": [{ "fileId": "…", "title": "…", "artist": "…" }],
                    "published": true, "startDate": "2026-11-07", "endDate": "" }],
  "requestCases": [{ "caseId": "request-…", "title": "…", "body": "…", "mediaFolderId": "", "mediaFileIds": [], "published": true }]
}
```

| 種別 | 仕様・制約 |
|---|---|
| **共通** | キー名はキャメルケース。1つの値に別名を付けず、他から導出できる値は保存しない。並び順は配列の順番そのもの |
| **新歓カレンダー** | 年度の新しい順。`published: true` は 1件のみ（なければサイトにもプレビューにも表示しない）。表示名（「2026年度 新歓イベントカレンダー」）は `year` から生成（`recruitCalendarLabel_`） |
| **活動記録・告知** | `createdAt`（初回公開日として表示）の新しい順。`title` は 120字まで、`body` は 4000字まで。`category` は `record` / `event` / `other` |
| **展示会** | 開催予定（開始日昇順）→ アーカイブ（新しい順）。`title` は 140字まで、`theme`（概要）は 1000字まで。`dmFileIds`（案内はがき）は最大 2枚（表・裏）。`works` は表示順の配列。`startDate`・`endDate` は `yyyy-MM-dd`（1日のみなら `endDate` は空文字） |
| **ご依頼事例** | 管理画面の並び順。`title` は 120字まで、`body` は 4000字まで |
| **画像参照** | `mediaFileIds`（展示会は `dmFileIds` と `works`）に載っている画像のみ使用。フォルダ内にあっても未登録の画像は使わない |

## 下書き（`_Drafts`）

下書きは利用者間で共有され、公開内容と同じ構造に加えて次の付加情報を持ちます。

- `draftCreatedAt`：日付未設定の展示会下書きを並べるための作成日時
- `manualChangeNote`：更新履歴メモ
- `baseVersion`：編集の基準となった公開内容の識別子（上書き防止用）

`baseVersion` は下書きの保存・再読込では更新されません。基準が一致しない（または欠けている）古い下書きも読み込み・保存は可能ですが、公開はエラーで止まります。公開用 JSON（`buildPublicSnapshot_`）にはこれらの付加情報を含めないため、公開サイト側の `formatVersion: 2` には影響しません。

## データ形式のバージョン（`formatVersion`）

`formatVersion` が現在の値（`2`）と一致しないデータは読み込まずエラーで停止します（管理画面 `requireContentFormat_`、サイトビルド `read_published_content`）。データ構造を変更するときはバージョンを上げ、旧バージョンから新バージョンへの変換処理をこの 2か所に追加し、移行公開後に変換処理を削除します。

## そのほかのシート

| シート名 | 用途 | サイトビルドが読むか |
|---|---|---|
| `ChangeLog` | 公開サイトの更新履歴（1行 1件：`timestamp`・`kind`（`recruit` / `activity` / `exhibition` / `request` / `note`）・`item_id`・`note`・`actor_name`）。公開リポジトリ側で読むためメールアドレスは書かない | 読む |
| `_Drafts` | 下書きデータ。公開すると全行削除される | 読まない |
| `_AdminLog` | 操作ログ（公開者・時刻・変更内容・所要時間等。メールアドレス含む）。ホーム画面の「公開履歴」に表示 | 読まない |
| `_ProofreadChecked` | 誤字チェック済み文章のハッシュ一覧。シートを削除すると次回公開時に全文章を再チェックする | 読まない |

## 更新履歴に行を追加する条件

`buildChangeLogRows_` で次の場合に行を追加します（既存項目の修正だけや、非公開から再公開しただけでは追加しません）。

- 初めて公開した項目（`ChangeLog` にその `item_id` の行がまだない場合）
- 公開する新歓カレンダーの年度が変わった場合
- 更新履歴メモ（`note`）が入力された場合（1行ずつ追加）

## 更新履歴の文言

タイトル文字列は保存せず、表示時に項目 ID から現在のタイトルを引いて生成します（管理画面 `changeLogText_`、サイトビルド `change_log_text`）。そのためタイトルを変えると過去の履歴も新しい名前で表示され、非公開・削除された項目の行は非表示になります。同じ日の同じ文言は 1行に集約します。

| `kind` | 表示文言 |
|---|---|
| `recruit` | 新歓イベントカレンダーを更新 |
| `activity` | 活動記録・告知「（タイトル）」 |
| `exhibition` | 展示会「（タイトル）」の情報を公開 |
| `request` | 取り組み「（タイトル）」 |
| `note` | （メモの文） |

> この定義は管理画面（`cms/ContentHistory.js` の `CHANGE_LOG_ITEM_LISTS`）と公開サイト（`scripts/sitebuild/sections.py` の `CHANGE_LOG_TEXT`）の 2か所にあります。変更時は必ず両方を更新してください。

## 長い JSON の分割保存

Google スプレッドシートの 1セル上限は 50,000文字のため、`_Drafts` と `_PublishedState` の JSON が 45,000文字を超えた場合は 20,000文字ごとに `payload_json_2`、`payload_json_3`… 列へ分割保存します（`buildPayloadCells_`）。このとき `payload_json` には `{"storage_format":"chunked-json-v1","chunk_count":n}` を記録し、読み込み時に結合します（`parsePayloadCells_` / `read_published_content`）。必要な列は自動で追加されます。

## スプレッドシートまわりの制約

| 制約項目 | 上限値 | 本システムでの対策・状況 |
|---|---|---|
| 1セルあたりの文字数 | 50,000文字 | 上記の分割保存に加え、書き込み前に `validateSheetCellLengths_` で検証 |
| スプレッドシート全体 | 2,000万セルまたは 100MB | 現状 3万字程度、年 1〜2万字増の見込みで余裕がある |
| Sheets API 読み取り回数 | プロジェクト 300回/分、ユーザー 60回/分 | 管理画面起動時に 1回の一括読み取りのみ |
| Sheets API 1回のペイロード | 2MB 以下推奨 | 当面到達しない見込み |
| GAS 1回の実行時間 | 6分 | 変更のない公開なら 20秒程度 |

- **書き込み方式**：シート全体を毎回クリアするのではなく、必要な範囲を上書きして余った末尾の行・列を空にする方式を取っています。

## 許可リスト用スプレッドシート

`allowlist` シート（`AppConfig.js` の `ALLOWLIST_SHEET_NAME`）の 1行目に `name` / `email` 列を配置します。
