# 管理画面の仕組み

管理画面（`cms/`）のファイル構成・関数・設定値・ログイン・Google Drive のフォルダ構成を調べるときに読みます。

## ファイル構成

管理画面のファイルはすべて `cms/` 配下にあります（公開サイト側は [公開サイトの仕組み](site.md#ファイルごとの詳細)）。

```
cms/
├── appsscript.json   GAS の設定（タイムゾーン、権限、ウェブアプリの公開範囲）
├── .clasp.json       clasp の設定（スクリプト ID）
├── .claspignore      GAS に送信しないファイル
│
│   ── App：土台 ──
├── AppMain.js          入口（doGet）と、画面ファイルの埋め込み（include）
├── AppConfig.js        設定値（スクリプト プロパティとシート名）
├── AppUtil.js          共通ユーティリティ（日時・ハッシュ・JSON・文字列検証・比較）
├── AppAuth.js          ログイン認証（確認コード・許可リスト・セッション）
├── AppErrorReport.js   システム側エラーの管理者メール通知
├── AppGemini.js        Gemini API 呼び出し（目録読み取りと誤字チェックで共有）
│   ── Content：文章と公開 ──
├── ContentApi.js       画面から呼ばれる入口（初期読み込み・下書き・公開）
├── ContentModel.js     保存データの形式（formatVersion: 2）：検証・整形・変換
├── ContentStore.js     スプレッドシートの読み書き（公開状態・下書き・更新履歴・操作ログ）
├── ContentHistory.js   更新履歴と操作ログの文言生成
├── ContentProofread.js 公開前の誤字脱字チェック
├── ContentSiteBuild.js 公開後のサイトビルド（GitHub Actions）起動
│   ── Media：画像 ──
├── MediaApi.js         画面から呼ばれる画像 API（一覧・サムネイル・追加・削除）
├── MediaMetadata.js    画像ファイルからの撮影情報（EXIF 等）除去
├── MediaPublish.js     公開時の画像移動・フォルダ整理と不要ファイルのゴミ箱移動
├── MediaFolders.js     項目フォルダ管理（作成・リネーム・共有設定・一時/退避フォルダ・リトライ）
├── MediaStorage.js     Drive の容量確認と削除候補の抽出
├── MediaCatalog.js     展示会の目録ファイルから作品情報を読み取る
│   ── Ui：画面 ──
├── Ui.html             画面の HTML 本体（以下 5つの画面スクリプトと UiStyles を順に埋め込む）
├── UiCore.html         画面の土台（状態管理・サーバー通信・ステータスバー・エラー表示・ログイン）
├── UiMedia.html        画像ダイアログ（一覧表示・アップロード・並び替え・目録読み込み）
├── UiPreview.html      右側のサイトプレビュー
├── UiEditors.html      タブごとの編集フォーム
├── UiPublish.html      下書き保存・誤字チェック・公開処理
├── UiStyles.html       画面の CSS
│
├── tests/            ユニットテスト（GAS には送信しない）
└── tools/preview/    ローカルプレビューとスクリーンショットツール（GAS には送信しない）
```

### ファイル分類と読み込みのルール

- **先頭の接頭辞で分類**：GAS エディタにはフォルダがないため、`App`・`Content`・`Media`・`Ui` の接頭辞で役割を分けています。
  - 画面から直接呼ぶ API は `ContentApi.js`・`MediaApi.js` に集約しています（独立機能の `requestOtp`・`extractExhibitionCatalog`・`proofreadForPublish`・`reportError` は各ファイルに配置）。
  - 複数の分類で使う共通処理は `AppUtil.js` に置きます。
- **グローバル共有と読み込み順**：GAS 内の `.js` ファイル同士、および画面スクリプト同士はグローバルスコープを共有します。GAS は読み込み順が不定のため、**ファイルのトップレベルには関数宣言と定数定義だけを書き、他ファイルの関数を呼ぶ処理は書きません**（画面スクリプトも同様のルールに統一しています）。
- **テストと画面スクリプトの追加**：サーバーの `.js` ファイルはテストが自動読込します（`tests/files.cjs`）。画面スクリプトを追加したときは `Ui.html` の `include` に追記します。

### 命名規則

| 対象 | ルール | 例 |
|---|---|---|
| サーバー関数 | 画面から呼ぶ関数のみ `_` なし。内部関数は末尾に `_` を付ける（GAS では `_` 付き関数はクライアントから呼べない） | `publishState`、`readDrafts_` |
| 定数 | すべて大文字。末尾に `_` は付けない | `CONTENT_FIELDS`、`DRIVE_CHANGE_KEYS` |
| 画面関数 | `_` は付けない | `renderMediaDialog` |
| 画面イベント | 入力変更やキー入力のハンドラのみ `on…`、ボタン操作は動詞で始める | `onDateLineKeydown`、`startPublish`、`removeMedia` |

**動詞の使い分け**：`read…`（シートや入力から読む）／`get…`（Drive・設定・キャッシュから取得）／`write…`・`append…`（シートへ書く）／`build…`（組み立てる）／`parse…`（解析する）／`normalize…`（整形する）／`require…`（検証し不正ならエラー）／`ensure…`（なければ作る）／`render…`（描画する）／`refresh…`（再描画する）。

---

## 各ファイルの役割

### `AppMain.js` / `AppConfig.js` / `AppUtil.js` — 入口・設定・共通ユーティリティ

| 関数・定数 | ファイル | 役割 |
|---|---|---|
| `doGet()` | `AppMain.js` | `Ui.html` をテンプレート評価して返す。スマホ用 `viewport` 設定もここで付与する |
| `include(filename)` | `AppMain.js` | `Ui.html` の `<?!= include('...'); ?>` から画面スクリプトと CSS を埋め込む |
| `getConfig_()` | `AppConfig.js` | 設定値を読み込む（スクリプト プロパティ優先、未設定時は `CONFIG_DEFAULTS`）。必須項目が欠けていればエラー |
| `CONTENT_SHEETS` | `AppConfig.js` | スプレッドシートのシート名一覧 |
| `requireString_()` / `cleanMultiline_()` | `AppUtil.js` | 文字列の空欄・文字数チェック |
| `stableStringify_()` | `AppUtil.js` | キー順を揃えた JSON 文字列化（内容変更の有無を比較するために使用） |

### `AppAuth.js` — ログイン

通常は「メールアドレス入力 → 6桁の確認コード送信 → コード照合でセッショントークン発行」の流れで認証します。

1. **`requestOtp(email)`**：許可リストを確認し、6桁の確認コードをメール送信する（コードは平文ではなく SHA-256 ハッシュで `CacheService` に保存）。
   - **登録有無を漏らさない対策**：未登録アドレスに対してもコード生成と同一応答を返し、メール送信のみスキップします。さらに過去のメール送信所要時間からランダムに 1つ選んで待機し（`pickOtpMailTime_`）、応答時間でも判別できないようにしています。
2. **`verifyOtp(email, code)`**：ハッシュを照合し、一致したらコードを破棄してセッショントークンをキャッシュに保存する。状態更新は短いスクリプトロックで保護し、シート読込・メール送信・待機はロック外で行います。
   - **回数制限**：1つのコードでの試行は 5回まで。送信は 1アドレスあたり 6時間に 5回（1日最大 20通）まで。誤入力はコード再発行をまたいで通算し、6時間で 10回に達するとログインをロックします（`countOtpFailure_`）。登録済みアドレスの場合のみ管理者に通知します。
   - 確認コードは `Utilities.getUuid()` をベースに生成します（`generateOtpCode_`）。
3. **`requireSession_()`**：ログイン後の各 API 呼び出しの先頭でセッショントークンを検証する。
4. **ブラウザ側の保持**：画面はトークンをそのタブの `sessionStorage` に保持します（リロード時は `resumeSession` で復帰、タブを閉じると消滅）。

| 設定項目 | 値・定数 |
|---|---|
| 確認コードの有効期限 | 10分（`OTP_TTL_MINUTES`） |
| 確認コードの誤入力上限 | 5回でコード無効（通算 10回で 6時間ロック） |
| 確認コードの送信上限 | 1アドレスあたり 6時間に 5回まで |
| セッションの有効期限 | `SESSION_TTL_MINUTES`（ログイン時点からの固定時間。操作しても延長されない） |

- **停止時の仕様上の制約**：`requireSession_()` はキャッシュ内のセッション存在だけを見るため、許可リストからの削除や `SESSION_TTL_MINUTES` の変更を行っても発行済みセッションは即座に失効しません。また公開・保存・画像操作は入口で認証したあとロック待ちに入るため、待機中や処理中にセッションを再確認しません。緊急停止時は進行中の実行とビルドを個別に停止します（[緊急時の対応](../operations.md#管理画面の利用を緊急に止める再開する)）。

### `ContentApi.js` — 画面から呼ばれる入口（内容と公開）

| 公開関数 | 役割 |
|---|---|
| `getBootstrapData` | 初期表示に必要なデータ（公開内容とその基準 `baseVersion`、下書き一覧、公開履歴、Drive 容量）をまとめて返す。`prefetchSheets_` で Sheets API から一括取得し、シート未作成時等は 1枚ずつ読む |
| `saveDraft` / `loadDraft` | 下書きの保存・読み込み（`_Drafts` シート） |
| `previewSiteHistory` | 現在の編集内容で公開した場合の更新履歴プレビューを生成する |
| `publishState` | 公開処理を実行する（下記の流れ） |

**公開処理の流れ（`publishState`）**

```
ロック内で基準一致を検証（requireContentBaseVersion_）
  → 入力検証と整形（normalizePayload_）
  → 編集世代を更新（CONTENT_EDIT_GENERATION）
  → 前回公開から変更がある項目だけ Drive フォルダ・画像を整理（finalizeManagedFolders_）
  → 内容に変更があれば _PublishedState を保存し、ChangeLog を追記
  → 全下書き削除（clearDrafts_）と不要な下書きフォルダ削除（cleanupUnreferencedDraftFolders_）
  → _AdminLog を追記してシート確定後、GitHub Actions を起動（dispatchGithubWorkflow_）
  → 不要ファイル・退避画像をゴミ箱へ移動（collectGarbage_）
```

- **ロールバックと途中失敗**：Drive とシート全体を一括ロールバックする機能はありません。途中で失敗した場合は、手元に編集内容を控えて最新データを読み直してから変更を入れ直してください（内容保存後に `ChangeLog` 書き込みだけ失敗した場合、再公開してもその履歴行は自動補完されません）。
- **古い内容の上書き防止（競合検出）**：`getBootstrapData` が公開内容・`revision`・`updated_at`・`CONTENT_EDIT_GENERATION` から基準 `baseVersion` を発行します。`publishState` 時に一致しなければ、画像移動・シート保存・下書き削除・ビルド起動を行わずにエラーで停止します。下書き保存は古い基準でも許可し、元の `baseVersion` を保持します。`CONTENT_EDIT_GENERATION` は自動管理されるため手動変更しないでください。
- **変わった分だけ処理する**：前回公開時の `_PublishedState` と比較し、Drive に関わる項目（タイトル・公開状態・フォルダ・DM・作品）に変更がある項目だけ `finalizeManagedFolders_` を実行します（`buildDriveChangeFilter_`）。
- **公開後の不要ファイル削除（`collectGarbage_`）**：ビルド起動後に最大 20秒で打ち切りながら実行し、残りは次回公開へ回します。ここでのエラーは公開全体のエラーにはしません。実施結果は `_AdminLog` の `cleanup` 列に記録されます。
- **所要時間の記録**：`_AdminLog` の `timings` 列に各段階（`lock`・`read`・`drive`・`sheets`・`history`・`drafts`・`cleanup`・`adminlog`・`compact`・`github`・`gc`）の経過秒数と Drive 処理件数（例：`exhibition 0/12`）を記録します。

| コンテンツ種別 | 並び順 | 必須項目 | 補足 |
|---|---|---|---|
| 新歓カレンダー | 年度の新しい順 | — | 公開できるのは 1年度のみ |
| 活動記録・告知 | 作成日の新しい順 | タイトル | `category` は `record` / `event` / `other` |
| 展示会 | 開催予定（開始日昇順）→ アーカイブ（新しい順） | 展示会名 | 会期表示は開始日・終了日から自動生成（手入力可） |
| ご依頼事例 | 管理画面での並び順 | タイトル | |

### `ContentModel.js` / `ContentStore.js` / `ContentHistory.js` — データ形式・保存・更新履歴

- **`ContentModel.js`**：データ構造定義（`CONTENT_FIELDS`）、文字数上限、正規化関数（`normalizePayload_`）、バージョン検証（`requireContentFormat_`）。詳細は [データの仕様](data.md)。
- **`ContentStore.js`**：スプレッドシートの読み書き。書き込みは必ず `writeSheet_` を経由して「書式なしテキスト」（`@`）で書きます。
- **`ContentHistory.js`**：公開サイト用更新履歴（`ChangeLog`）と管理画面操作ログ（`_AdminLog`）の文言生成。

### `MediaApi.js` / `MediaPublish.js` / `MediaFolders.js` / `MediaStorage.js` — 画像とフォルダ

| 関数 | 役割 |
|---|---|
| `getFolderMedia` | 項目フォルダ（一時・退避フォルダ含む）内の画像・PDF 一覧を返す。ブラウザから直読みできるか（フォルダが「リンクを知っている全員」公開か）の `public` フラグを付与する |
| `getMediaThumbnails` | 非公開画像のサムネイルデータをサーバー経由で取得する（1回 10枚まで。4つのルートフォルダ配下のみ許可） |
| `uploadManagedFiles` | JPEG・PNG・WebP・GIF の撮影情報（EXIF・XMP・IPTC・コメント等）を `MediaMetadata.js` で除去し、下書き用一時フォルダ（`CMS_下書き_…`）へ保存する。画像データ自体は再圧縮しない |
| `trashManagedFile` | 一覧からの画像削除（実際の退避フォルダ移動は公開時に行う。CMS 管理フォルダ内のファイルのみ許可） |

- 公開時の移動・削除処理は `MediaPublish.js`、フォルダ作成・リネーム・共有変更・最大 4回のリトライ（`retryDriveOperation_`）は `MediaFolders.js`、容量計算は `MediaStorage.js` にあります。
- 既存画像の撮影情報点検は [掲載済み画像の撮影情報を点検する](../operations.md#掲載済み画像の撮影情報を点検する) を参照してください。

### `MediaCatalog.js` — 目録の読み取り

`extractExhibitionCatalog` が展示会目録ファイルを `AppGemini.js` 経由で Gemini に渡し、作品番号・作品名・作者名を抽出します（合計 10MB まで。目録ファイル自体は保存しません）。

| 入力形式 | 処理方法 |
|---|---|
| PDF | そのまま Gemini へ送信 |
| 画像（JPEG / PNG / WebP / HEIC、最大 20枚） | 複数枚を同一目録の別ページとして送信 |
| テキスト（`.txt` / `.md` / `.csv` / `.tsv` / `.json`） | ブラウザでテキスト読み込みして送信 |
| Excel（`.xlsx` / `.xls`） | Excel 選択時のみ公式 CDN から SheetJS（SRI 付き）を読み込み、シートごとの CSV に変換して送信 |

### `ContentProofread.js` — 公開前の誤字脱字チェック

- 「公開する」実行時、公開対象の文章のうち**未チェックの文章だけ**（`exhibitions`・`activityArticles`・`requestCases`・更新履歴メモ）を約 6,000文字ずつ分割して Gemini へ送ります。
- 指摘があれば画面に表示して修正するか「この内容で問題ない」を選択して進みます（自動修正はしません）。
- 指摘なし・承認済みの文章ハッシュは**公開成功後に** `_ProofreadChecked` シートへ記録します。2分を超えた分は次回へ持ち越し、Gemini 側の失敗では公開を止めません。

### `ContentSiteBuild.js` — サイトのビルド起動

`dispatchGithubWorkflow_()` が GitHub App の秘密鍵から署名付き JWT を生成し、短時間有効なインストールトークンを取得して [`.github/workflows/deploy.yml`](../../.github/workflows/deploy.yml) を `workflow_dispatch` で起動します。

### `AppErrorReport.js` — エラー通知

`reportError` がシステム側エラーを `ERROR_NOTIFY_EMAIL` へ送信します（未設定時は送信しません）。

- 画面側 `showError()` が `ERROR_RULES` に基づき「利用者が対処できるエラー」と「システムエラー」を判別し、後者のみ送信します（セッショントークンは送信対象外）。
- 同一エラーは 6時間に 1回、全体で 1時間に 5通までに制限し、Gmail 残送信枠が 20通以下のときは確認コード用に枠を残して送信を控えます。`getConfig_()` 失敗時にも送れるようスクリプト プロパティを直接参照します。

### `Ui.html` / 画面スクリプト（`UiCore.html` ほか）/ `UiStyles.html` — 画面

- **サーバー通信**：`serverCall(関数名, ...引数)` で `google.script.run` を Promise 化して呼び出します（ローカルプレビューでは `window.MOCK_BACKEND` に切り替わります）。
- **状態管理**：アプリ状態は `appState` に集約し、編集内容の唯一の正本は `appState.state` です。入力変更時は即座に `appState.state` を更新し、整形は送信直前の `buildPayload()` のみで行います。
- **HTML 生成**：`` html`…` `` テンプレートリテラルで生成し、`${…}` は自動 HTML エスケープされます。固定 HTML 断片のみ `trustedHtml()`、`onclick` 文字列引数は `jsString()` で包みます。
- **エラーとステータス表示**：エラーは `showError(error, '操作名', 表示場所)` に統一し、「1行要約（まずすること）」「詳細カード」「管理者向け報告文」の 3段階で表示します。ステータスバーは 1行に収め、省略分は履歴パネルで確認します。
- **画像表示とアップロード**：公開済み画像は Drive URL を直接読み込み、非公開画像は描画後に `hydrateThumbnails()` が `getMediaThumbnails` で 10枚ずつ取得して `appState.thumbnailCache` に保持します。アップロード時は動画等を弾き、非透過・非アニメーション画像で長辺 2000px または 3MB 超の場合はブラウザ上で長辺 2000px 以内の JPEG に変換します（透過・アニメーション画像は元形式のまま 20MB 上限）。
- **公開確認と競合・期限切れの保護**：
  - 下書き一覧があるときだけ「※保存されているすべての下書きが削除されます」を添えて確認ダイアログを出します。
  - 既知の GitHub 起動系エラー 3種のみ「保存済み」と案内し、他のエラーでは保存完了とみなさず確認を促します。
  - セッション切れ時は自動リロードせず入力を画面上に保持し、競合時の「編集内容を控える」は `buildPayload()` の JSON をダウンロードします。
  - 保存・公開中は `runExclusiveSubmit` で両ボタンを無効化し、二重実行を防ぎます。
- **プレビューとデザイン**：右側のプレビュー（`openPreview`）はボタン押下時のみ生成します。フォント・余白等は `UiStyles.html` の CSS 変数を使用し、本文 `16px`・補足 `14px` 以上（デジタル庁基準）に合わせています。

---

## スクリプト プロパティ（Script Properties）と定数

GAS エディタの「プロジェクトの設定」→「スクリプト プロパティ」には、**秘密の値・再作成時に変わる ID・メールアドレス**のみを設定します。

- 運用中に調整し得る設定は `AppConfig.js` の `CONFIG_DEFAULTS` に既定値を持ち、同名のスクリプト プロパティでデプロイなしに上書きできます。
- デプロイ単位で固定する値は各ファイルの先頭定数に置いており、スクリプト プロパティからは変更できません。

### スクリプト プロパティに置くもの

| 名前 | 内容 |
|---|---|
| `CONTENT_SPREADSHEET_ID` | **必須**。コンテンツ用スプレッドシート ID（URL の `/d/` と `/edit` の間） |
| `ALLOWLIST_SPREADSHEET_ID` | **必須**。許可リスト用スプレッドシート ID |
| `ROOT_RECRUIT_FOLDER_ID` | **必須**。新歓カレンダー用 Drive ルートフォルダ ID |
| `ROOT_ACTIVITY_FOLDER_ID` | **必須**。活動記録用 Drive ルートフォルダ ID |
| `ROOT_EXHIBITION_FOLDER_ID` | **必須**。展示会用 Drive ルートフォルダ ID |
| `ROOT_REQUEST_FOLDER_ID` | **必須**。ご依頼事例用 Drive ルートフォルダ ID |
| `GH_APP_ID` / `GH_INSTALLATION_ID` / `GH_PRIVATE_KEY` | GitHub App の ID・インストール ID・秘密鍵（PEM 形式の改行は `\n`）。`Actions: Read and write` 権限が必要。未設定時は公開のビルド起動だけが失敗する |
| `GEMINI_API_KEY` | Gemini API キー。未設定時は目録読み取り不可、誤字チェックはスキップして公開 |
| `ERROR_NOTIFY_EMAIL` | エラー通知先メールアドレス（カンマ区切りで複数可）。未設定時は通知メールなし |

### `CONFIG_DEFAULTS` にあるもの（変更したいときだけプロパティで上書き）

| 名前 | 既定値 | 内容 |
|---|---|---|
| `SESSION_TTL_MINUTES` | `180` | セッション有効期限（分） |
| `GEMINI_MODEL` | `gemini-3.1-flash-lite` | 使用する Gemini モデル名 |
| `CLEANUP_MODE` | `trash` | `trash` 時は公開後の不要ファイルをゴミ箱へ移動。それ以外（例：`log`）にすると移動せず `_AdminLog` に記録だけ残す（緊急停止用） |

### コード内の定数（コード変更＋再デプロイで変更）

| 定数 | ファイル | 値 |
|---|---|---|
| `GH_OWNER` / `GH_REPO` | `ContentSiteBuild.js` | `ryobi-art-club` / `homepage`（`SITE_URL` もここから生成） |
| `GH_WORKFLOW_FILE` / `GH_BRANCH` | `ContentSiteBuild.js` | `deploy.yml` / `main` |
| `OTP_TTL_MINUTES` | `AppAuth.js` | `10`（確認コード有効期限・分。送信・誤入力上限も同ファイル） |

---

## ログインの仕組み

認証の詳細は [`AppAuth.js` — ログイン](#appauthjs--ログイン) のとおりです。GAS ウェブアプリの公開範囲が「Google アカウントを持つ全員」（`appsscript.json` の `access: ANYONE`）になっているため、管理画面を開く時点で Google アカウントへのログインが必要です。

---

## Google Drive のフォルダ構成

4種類のコンテンツごとにルートフォルダ（`ROOT_…_FOLDER_ID`）が 1つずつあり、その直下に項目フォルダが自動作成・リネームされます。

```
（各ルートフォルダの中）
├── 第XX回部展_20260801              公開中の項目フォルダ（作成日付き）
├── 春季展覧会_下書き_20260410_1530   非公開・下書きの項目フォルダ
├── CMS_下書き_{フォルダID}          公開前の新規アップロード用一時フォルダ（非公開）
└── CMS_未登録_{フォルダID}          登録解除した画像の退避フォルダ（非公開）
```

- **共有設定**：公開中の項目フォルダは「リンクを知っている全員が閲覧可」、非公開項目フォルダ・ルートフォルダ・一時/退避フォルダは「制限付き」になります（ルートフォルダ自体が「制限付き」でないと、一時フォルダの誤公開を防ぐためアップロードがエラーで止まります）。
- **画像登録の扱い**：管理画面は項目データに登録された画像 ID（DM・作品・`mediaFileIds`）だけを使い、フォルダ内にあっても未登録の画像は無視します。公開中のフォルダへ直接アップロードせず一時フォルダを経由することで、編集中の他者の公開・下書きを壊しません。
- **退避フォルダとゴミ箱移動**：登録解除した画像は公開時に `CMS_未登録_…` へ移し（説明欄に `cms-unregistered-at:…` を記録）、次の公開が成功したあとのゴミ箱移動（`CLEANUP_MODE === 'trash'`）で削除します。手動で作成した任意名のフォルダは自動削除の対象外です。
