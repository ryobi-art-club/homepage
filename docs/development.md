# 開発手順（環境構築・確認・反映）

管理画面（`cms/`）や公開サイトのコードを修正し、手元で確認して本番へ反映するまでの手順です。

1. [開発環境のセットアップ](#開発環境のセットアップ)（初回のみ）
2. 実装の把握・修正：[コードを読み始めるとき](#コードを読み始めるとき)、[コードを変更するときのポイント](#コードを変更するときのポイント)、[コードを書くときの決まり](coding-rules.md)
3. [テストと動作確認](#テストと動作確認)
4. [コミットとプッシュ](#コミットとプッシュ)
5. [本番への反映と切り戻し](#本番への反映と切り戻し)

---

## 開発環境のセットアップ

### 動作確認済みのバージョン

| ツール | ローカルで確認済み | GitHub Actions | 主な用途 |
|---|---|---|---|
| Git | — | — | クローン・コミット・プッシュ前のチェック |
| Node.js | 24 | 24 | 管理画面のテスト・プレビュー、スクリーンショット比較、clasp（clasp は Node.js 22 以上が必要） |
| Python | 3.14 | 3.12 | 公開サイトのビルドとテスト、秘密情報のチェック（3.12 以上なら可） |
| clasp | 3.3 | — | 管理画面のコードを GAS へ反映 |
| Google Chrome | — | — | スクリーンショット撮影（ローカル確認時） |

### 初回セットアップ（必須）

1. **必要なツールをインストールする**
   - [Git](https://git-scm.com/)、[Node.js](https://nodejs.org/)、[Python](https://www.python.org/) のうち作業に必要なものを入れます。
   - Windows で Python を入れるときは、インストーラの最初の画面で「Add python.exe to PATH」にチェックを入れます。
2. **リポジトリをクローンし、Git の作成者情報を設定する**
   - 変更をプッシュするには、GitHub アカウントとこのリポジトリへの書き込み権限が必要です。
   - `user.name` と `user.email` はコミット履歴として公開されるため、公開して問題ない名前・アドレスを設定します。
   ```powershell
   git clone https://github.com/ryobi-art-club/homepage.git
   cd homepage
   git config user.name "部員の名前"
   git config user.email "member@example.com"
   ```
3. **コミット前の公開禁止情報チェックを有効にする**
   - 公開リポジトリのため、メールアドレス・管理画面の URL・秘密鍵・Excel ファイルなどが紛れ込んだらコミットを止めます。クローンごとに 1 回実行します（詳細は [公開してはいけない情報のチェック](#公開してはいけない情報のチェック)）。
   ```powershell
   git config core.hooksPath .githooks
   ```
   - あわせて GitHub リポジトリの「Settings」→「Advanced Security」→「Secret Protection」の「Push protection」を有効にしておくと、プッシュ時にも秘密鍵などを止められます（組織のオーナーが 1 回設定）。
4. **Python の仮想環境（`.venv`）を作る**
   - 公開サイトのビルドやテストに使うライブラリを専用環境に入れます（`.venv` は Git に含まれません）。
   - Windows（PowerShell）：
     ```powershell
     python -m venv .venv
     .venv\Scripts\Activate.ps1    # 実行ポリシーのエラーが出たら先に Set-ExecutionPolicy -Scope CurrentUser RemoteSigned
     pip install -r requirements.txt
     ```
   - Mac・Linux：
     ```bash
     python3 -m venv .venv
     source .venv/bin/activate
     pip install -r requirements.txt
     ```
   - 2回目以降は、作業を始めるたびに 2行目（`Activate.ps1` または `source …`）だけを実行します。プロンプトの先頭に `(.venv)` が表示されていれば有効です。
5. **テストが通ることを確認する**
   - [ユニットテスト](#ユニットテスト) を実行し、初期状態でエラーが出ないことを確認します。

> **ブランチ運用**：普段の開発は `main` に直接コミット・プッシュして構いません（理由は [設計の判断](decisions.md)）。

### オプション準備（必要な作業のときだけ）

- **スクリーンショットの撮影・比較を行う場合**：リポジトリ直下で必要な方をインストールします。
  ```powershell
  npm install --prefix cms/tools/preview   # 管理画面
  npm install --prefix tools/screenshot    # 公開サイト
  ```
  Chrome が標準のパス（Windows では `C:/Program Files/Google/Chrome/Application/chrome.exe`）にないときは、コマンドに `--chrome <Chrome のパス>` を付けるか、環境変数 `CHROME_PATH` を設定してください。
- **管理画面を GAS へ反映（デプロイ）する場合**（ローカルテストとプレビューだけなら不要）：
  1. 管理画面の GAS プロジェクトを編集・デプロイする Google アカウントで [Apps Script ユーザー設定](https://script.google.com/home/usersettings) を開き、「Google Apps Script API」をオンにします。オフのままだと `clasp push` が失敗します。
  2. `clasp` をインストールして同じアカウントでログインします。ログイン情報（`.clasprc.json`）はホームフォルダに保存され、リポジトリ内には置きません。
     ```powershell
     npm install -g @google/clasp
     clasp login
     ```

---

## よく使うコマンド

```powershell
# 公開サイトのテスト・公開禁止情報のチェック（リポジトリ直下・.venv 有効時）
python -m unittest discover tests
python tests/test_repository_contents.py

# 公開サイトのローカルビルドとスクリーンショット（リポジトリ直下・.venv 有効時）
node tools/screenshot/shoot.cjs

# 管理画面のテスト・プレビュー・スクリーンショット（cms/ に移動して実行）
cd cms
node --test tests/*.cjs
node tools/preview/build.cjs
node tools/preview/shoot.cjs

# 管理画面を GAS にアップロード（リポジトリ直下）
clasp -P cms push
```

---

## コードを読み始めるとき

初めてコードを読むときは、部員が管理画面で「公開する」を押してから公開サイトに出るまでの流れを 1 本の線でたどるのが近道です。各関数の詳細はリンク先の表で調べられます。

1. **まずプレビューを触る**：[管理画面のローカルプレビュー](#管理画面のローカルプレビューとスクリーンショット) をブラウザで開き、項目を編集して「公開する」まで押してシステムの動きをつかみます。
2. **画面からサーバー呼び出しまで**：[`cms/UiPublish.html`](../cms/UiPublish.html) の `startPublish` → `publishContent` を読みます。誤字チェックのあと、`buildPayload()` で作ったデータを `serverCall('publishState', …)` で送信しています（`serverCall` は [`cms/UiCore.html`](../cms/UiCore.html)）。
3. **管理画面側の公開処理**：[`cms/ContentApi.js`](../cms/ContentApi.js) の `publishState` を上から読みます（詳細は [管理画面の仕組み](reference/cms.md#contentapijs--画面から呼ばれる入口内容と公開)）。
   - `normalizePayload_`（入力の検証と整形）
   - `finalizeManagedFolders_`（Drive フォルダ・画像の整理）
   - `writePublishedState_`・`appendChangeLog_`（スプレッドシートへ保存。形式は [データの仕様](reference/data.md)）
   - `clearDrafts_`・`cleanupUnreferencedDraftFolders_`（下書きと不要な下書きフォルダを削除）
   - `appendAdminLog_` → `dispatchGithubWorkflow_`（GitHub Actions の起動）→ `collectGarbage_`（不要ファイルの削除）
4. **公開サイトのビルド**：[`.github/workflows/deploy.yml`](../.github/workflows/deploy.yml) の流れに沿って読みます（詳細は [公開サイトの仕組み](reference/site.md#ファイルごとの詳細)）。
   - [`scripts/fetch_google_content.py`](../scripts/fetch_google_content.py) の `main`（`read_published_content` で内容を読み、`normalize_…` で画像を取得）
   - [`scripts/build_site.py`](../scripts/build_site.py) の `main` → [`scripts/sitebuild/page.py`](../scripts/sitebuild/page.py) の `render_page` → [`sections.py`](../scripts/sitebuild/sections.py) の各 `render_…`

ログイン（[`cms/AppAuth.js`](../cms/AppAuth.js)）と画像アップロード（[`cms/MediaApi.js`](../cms/MediaApi.js)）はこの流れの外側にあるため、必要に応じて読んでください。

---

## コードを変更するときのポイント

### 公開サイトの見た目や動きを変えるとき

- HTML は外部テンプレートエンジンを使わず、[`scripts/sitebuild/`](../scripts/sitebuild/) の Python コードから `html()`（[`sitebuild/html.py`](../scripts/sitebuild/html.py)）で生成しています。プレースホルダ `{名前}` の値は自動で HTML エスケープされるため、入力値に `<` や `"` が含まれても崩れません。
- スタイルは [`src/stylesheet.css`](../src/stylesheet.css)、動き（タブ切り替え・ライトボックス・スライド）は [`src/site.js`](../src/site.js) にあります（アイコンの Font Awesome 以外の外部ライブラリは不使用）。
- CSS の色や文字サイズは `src/stylesheet.css` 先頭の変数から役割で選びます（[コードを書くときの決まり](coding-rules.md#見た目css)）。
- **管理画面の「サイトプレビュー」との同期**：管理画面右側のプレビュー（[`cms/UiStyles.html`](../cms/UiStyles.html) と [`cms/UiPreview.html`](../cms/UiPreview.html)）は公開サイトの見た目を再現しています。公開サイトの見た目を変えたら、こちらも合わせて修正すると公開前の確認が正確になります。

### 管理画面（`cms/`）を変えるとき

- 編集中のデータはすべて `appState.state` だけに持ち、送信形式の整形は `buildPayload()` に集約します（[コードを書くときの決まり](coding-rules.md#html-と画面の状態管理)）。
- 画面の HTML は `` html`…` `` テンプレートリテラルで組み立てます（自動 HTML エスケープ）。
- 画面スクリプト（`UiCore.html` など 5ファイル）には **HtmlService の制約で書いてはいけない文字列**があります（[画面のスクリプトに書けない文字列がある](#画面のスクリプトに書けない文字列がある)）。
- 画面の関数を追加・変更したら、[`cms/tools/preview/shoot.cjs`](../cms/tools/preview/shoot.cjs) にも操作を追加し、「一度も実行されなかった関数」が出ないようにします。新しいサーバー関数を追加したら [`cms/tools/preview/mock-backend.js`](../cms/tools/preview/mock-backend.js) にもモックを追加します。

---

## テストと動作確認

変更した箇所に合わせて、次の確認を行います。

| 変更箇所 | 手元で確認すること |
|---|---|
| ドキュメントのみ | リンク先・見出し名・コマンドの実行場所、[公開してはいけない情報のチェック](#公開してはいけない情報のチェック) |
| 管理画面（`cms/`） | [ユニットテスト](#ユニットテスト)。UI や操作を変えたら [ローカルプレビューとスクリーンショット](#管理画面のローカルプレビューとスクリーンショット) も確認 |
| 公開サイト・固定文章・画像 | [ユニットテスト](#ユニットテスト)。表示や動きを変えたら [公開サイトのローカルビルドとスクリーンショット](#公開サイトのローカルビルドとスクリーンショット) も確認 |
| 共通の保存形式・更新履歴 | 両方の [ユニットテスト](#ユニットテスト)。[データの仕様](reference/data.md) とサンプルデータでの読み書き結果を照合 |

> 見た目や動きを変えずにコードを整理（リファクタリング）するときは、作業前後のスクリーンショットが 1画素ずつ一致することを `compare.cjs` で確認します。管理画面ではサーバー送信内容（`server-calls.json`）も比較されます。

### ユニットテスト

どちらもサンプルデータ（Google 非接続）だけで実行します。

```powershell
# 管理画面のテスト（cms/ フォルダで実行）
cd cms
node --test tests/*.cjs

# 公開サイトのテストと公開禁止情報チェック（リポジトリ直下・.venv 有効時）
python -m unittest discover tests
```

GitHub Actions（[`.github/workflows/check.yml`](../.github/workflows/check.yml)）でもプッシュのたびに両方が実行されます。本番ビルド（`deploy.yml`）の前にも公開サイトのテストが走り、失敗するとビルドを中断して現在のサイトを残します。

### 管理画面のローカルプレビューとスクリーンショット

`cms/` フォルダで実行し、生成された `cms/tools/preview/out/preview.html` をブラウザで開きます。

```powershell
cd cms
node tools/preview/build.cjs
node tools/preview/shoot.cjs    # 全機能を自動操作してスクリーンショット撮影・検査
```

`shoot.cjs` はログインから公開までの画面（`tools/preview/out/shots/`）を撮影し、次の 4点を報告します。

- 横はみ出し（PC・タブレット・スマホ縦・スマホ横）
- 画面内の JavaScript エラー
- 画面スクリプトの関数のうち一度も実行されなかったもの（空であることが必須）
- SheetJS を整合性チェック（SRI）付きで読み込めたか

ログイン画面やエラー通知モードのテスト方法、作業前後の比較手順（`compare.cjs`）は [CMS ローカルプレビューの説明](../cms/tools/preview/README.md) を参照してください。

### 公開サイトのローカルビルドとスクリーンショット

公開サイトも Google には接続せず、サンプルデータ（[`tools/screenshot/sample-content.json`](../tools/screenshot/sample-content.json)）だけを使ってローカルビルドと確認を行います（Google からの取得処理 [`scripts/fetch_google_content.py`](../scripts/fetch_google_content.py) はモックを使った [`tests/test_fetch_google_content.py`](../tests/test_fetch_google_content.py) でテストします）。

```powershell
# リポジトリ直下で実行（要 Chrome・Node.js・.venv・ネット接続）
node tools/screenshot/shoot.cjs
```

- サンプルデータからサイトを生成（`tools/screenshot/out/dist/index.html` をブラウザで確認可能）し、PC・タブレット・スマホ縦・スマホ横の画像を `tools/screenshot/out/shots/` に保存します。
- 横はみ出しと画面エラーを検出します。`prefers-reduced-motion` を有効にして撮影するため、スライドショー等のアニメーションが止まり、何度撮っても同じ画像になります。
- 本番で表示崩れが見つかったときは、同じ条件のデータを `sample-content.json` に追加しておくと再発を防げます。

**見た目を変えない整理作業での比較手順**（基準フォルダは `tmp/` などリポジトリ外か Git 除外先に置く）：

```powershell
node tools/screenshot/shoot.cjs
node tools/screenshot/compare.cjs --save ../ryobi-shots-before
# （コードを変更する）
node tools/screenshot/shoot.cjs
node tools/screenshot/compare.cjs ../ryobi-shots-before
```

### 公開してはいけない情報のチェック

ドキュメントだけを更新したときなど、追加ライブラリなしで検査だけを実行する場合はリポジトリ直下で次を実行します。

```powershell
python tests/test_repository_contents.py
```

- **何が検査されるか**：コミット前フック（`.githooks/pre-commit`）ではステージング済みの内容、通常テストと GitHub Actions では `.gitignore` 以外の追跡・未追跡ファイルを検査します。検出時はファイル名と種別だけを表示し、値そのものは出力しません。
- **止められる情報**：
  - メールアドレス（`example.com`・`.test` などの予約ドメインと、サイト公開の連絡先アドレスを除く）
  - 管理画面（GAS ウェブアプリ）の URL
  - サービスアカウントの秘密鍵
  - 会員情報などが入りやすいファイル（`.xlsx` / `.xls`、`.clasprc.json`、サービスアカウント鍵 JSON）
- 画像や PDF などのバイナリ内部、過去の Git 履歴、Google Drive や生成物（`dist/`）は検査対象外です。個人用メモやエクスポートファイルは `.gitignore` で除外されている `tmp/` かリポジトリの外に置いてください。

---

## コミットとプッシュ

リポジトリ直下で作業します。固定の文章・画像を変える場合も同じ手順です。

1. 変更ファイルと差分を確認する。
   ```powershell
   git status --short
   git diff
   ```
2. 変更箇所に合う [テストと動作確認](#テストと動作確認) を実行する。
3. 今回変更したファイルだけをステージングし、差分を確認してコミットする（以下は `src/site_static.json` の例）。
   ```powershell
   git add src/site_static.json
   git diff --cached
   git commit -m "固定の文章を更新"
   ```
4. GitHub にプッシュする。
   ```powershell
   git push
   ```

**完了の確認**：GitHub の `main` ブランチにコミットが反映され、Actions のテスト（`check.yml`）が通っていれば完了です。本番反映は次の手順で行います。

---

## 本番への反映と切り戻し

管理画面（GAS）と公開サイト（GitHub Pages）は同じリポジトリにありますが、**本番への反映は別々**に行います。

### 管理画面を反映する

`clasp -P cms push` で送られるのはテスト用（`/dev`）コードまでです。部員が使う本番の管理画面は、手順 4 のデプロイを行うまで切り替わりません。

1. リポジトリ直下で GAS へコードをアップロードする（`cms/.claspignore` の対象は送られない）。
   ```powershell
   clasp -P cms push
   ```
2. 必要に応じて確認する：GAS エディタの「デプロイ」→「デプロイをテスト」（URL 末尾が `/dev`）を開く。**データは本番と同じ**ため注意する（[試すための別環境はない](#試すための別環境はない)）。
3. GAS エディタで「デプロイ」→「デプロイを管理」を開き、本番のデプロイを選んで「編集」（鉛筆アイコン）を押す。
4. バージョンで「新バージョン」を選び、「デプロイ」を押す。

> 「新しいデプロイ」を作ると管理画面の URL が変わってしまうため使わないでください。既存デプロイの編集なら URL は変わりません。

**完了の確認**：本番の管理画面を再読み込みしてログインし、データ読み込みと変更した機能が動くことを確認します。

### 管理画面を前のバージョンに戻す

手元のコードを戻さずに、GAS エディタ上で前のバージョンへ切り替えられます（保存済みデータは戻りません）。

1. 今回の変更で保存形式（`formatVersion`）を変えていないか、戻したいバージョンが現在のデータを読めるかを確認する（[データの仕様](reference/data.md)）。対応していなければ戻さない。
2. GAS エディタで「デプロイ」→「デプロイを管理」を開き、本番デプロイの「編集」（鉛筆アイコン）を押す。
3. バージョンに戻したい番号を選び、「デプロイ」を押す。
4. 管理画面を再読み込みしてログインし、データ読み込みと不具合箇所の回復を確認する。

> **注意**：古い内容の上書き防止機能を含まないバージョンに戻すと、古い画面からの公開を止める仕組みも失われます。また、基準情報を持たない既存下書きや開いたままの画面から直接公開できなくなった場合は、[古い内容からの公開を止められたとき](troubleshooting.md#古い内容からの公開を止められたとき) に沿って内容を保存してから読み直します。

### 公開サイトを反映する

`git push` しただけでは公開サイトは更新されません（理由は [設計の判断](decisions.md)）。

1. 変更をコミットして `main` へプッシュする（コードや固定ファイルを変えていない場合は不要）。
2. GitHub の「Actions」→「Build and Deploy Ryobi Site」→「Run workflow」を開き、`main` ブランチを選んで実行する。

**完了の確認**：Actions のビルドが成功（緑）になり、数分後に公開サイトが変わっていれば完了です。失敗時は [公開したのにサイトが変わらない](troubleshooting.md#公開したのにサイトが変わらない) を確認してください。

> 管理画面の「公開する」でもサイトは再ビルドされますが、全員の下書きが削除されるため、コードや固定ファイルの反映には必ず GitHub Actions の手動実行を使います。

### 公開サイトのコード変更を取り消す

コード変更を公開したあとに表示や動作の不具合が見つかった場合の手順です（固定文章や画像のミスは [固定の文章や画像を変える](operations.md#固定の文章や画像を変える) で直して再反映します）。

1. Git の履歴から原因のコミットを特定する。保存形式を変更していた場合は、戻すコードが現在のスプレッドシートのデータを読めるか先に確認する（[データの仕様](reference/data.md)）。
2. `git revert <コミットID>` で打ち消しコミットを作る。
3. 手元で [ユニットテスト](#ユニットテスト) と [公開サイトのスクリーンショット](#公開サイトのローカルビルドとスクリーンショット) を確認し、問題なければプッシュして [公開サイトを反映する](#公開サイトを反映する) を実行する。

ビルドは実行時のスプレッドシートと Drive をそのまま読むため、コードを戻しても掲載内容は戻りません。掲載内容のミスは管理画面から修正して公開します。

### 管理画面と公開サイトの両方を変えるときの反映順

スプレッドシートに列を追加するといった変更は、**旧コードでも新コードでも読める設計**にしています（列は末尾に足し、不要になった列もしばらく残す）。そのため通常はどちらを先に反映しても壊れません。

保存形式（`formatVersion`）を変えるときだけは反映順が決まるため、必ず [データの仕様](reference/data.md) と作業記録に手順を残してください。

---

## 外部ライブラリ・ツールのバージョンアップ

更新すべきかの判断基準は [更新を入れるかの判断](operations.md#更新を入れるかの判断) を参照してください。更新後は [ユニットテスト](#ユニットテスト) と両方のスクリーンショット撮影で動作を確認します。

| 対象 | 変更箇所 | 手順・確認ポイント |
|---|---|---|
| **SheetJS**（Excel 目録読み込み） | `cms/UiMedia.html` の `SHEETJS_URL` と `SHEETJS_INTEGRITY` | 2つを同時に更新する。整合性ハッシュは `curl -s <URL> \| openssl dgst -sha384 -binary \| openssl base64 -A` の先頭に `sha384-` を付けた値。`cms/tools/preview/shoot.cjs` で SRI 読み込み成功を確認する |
| **Font Awesome**（アイコン） | `cms/Ui.html` と `scripts/sitebuild/page.py` | 両方の URL と `integrity` を同時に更新する。ハッシュは `sha512-` 形式（[cdnjs](https://cdnjs.com/libraries/font-awesome) にも記載あり）。スクリーンショットでアイコン表示を確認する |
| **Python ライブラリ** | `requirements.txt` | メジャーアップデートで壊れないよう上限（`<3` 等）を付けている。更新後はテスト・スクリーンショットに加え、本番の `Run workflow` が通るか確認する |
| **GitHub Actions** | `.github/workflows/deploy.yml`・`check.yml`（`actions/checkout@v5` 等） | 更新後、`Run workflow` で本番ビルドが通るか確認する |
| **Node.js・Python 本体** | `.github/workflows/` の `node-version`・`python-version` と、このページの [動作確認済みのバージョン](#動作確認済みのバージョン) | ローカルと GitHub Actions の両方でテストが通ることを確認する |

---

## 実装上の注意点（ハマりどころ）

### 試すための別環境はない

管理画面にも公開サイトにもステージング環境はありません（[設計の判断](decisions.md)）。GAS の「デプロイをテスト」（URL 末尾 `/dev`）も**本番のスプレッドシート・Drive・GitHub Actions に接続します**。`/dev` で下書き保存すれば本番の下書きに入り、「公開する」を押せば本物のサイトが更新されて全員の下書きが消えます。

- 見た目や動きの確認は、まず手元のプレビューとサンプルデータで行います。
- `/dev` で確認するのはローカルで再現できない処理（Google サービスとの通信）だけに留め、保存や公開を押すときは本番操作と同じ注意で行ってください。

### 画面のスクリプトに書けない文字列がある

画面スクリプト（`UiCore.html` など 5ファイル）は GAS の `HtmlService` によって `Ui.html` に埋め込まれます。このとき次の文字列が含まれると `<script>` タグが壊れて `Uncaught SyntaxError: Invalid or unexpected token` になり、関数が 1つも定義されずボタンが一切反応しなくなります。

- `https://`、`http://`、`//`（**`//` の行コメントも禁止**。コメントは `/* */` を使う）
- `image/*`
- SVG の `xmlns="http://www.w3.org/2000/svg"`

URL は `URL_PROTOCOL + 'www.example.com/…'`（`URL_PROTOCOL = 'https:' + String.fromCharCode(47, 47)`）、MIME タイプは `'image/' + '*'` のように分割して書きます。インライン SVG は `xmlns` なしで動作します。

`cms/tests/ui-script.test.cjs` が構文エラーとこれらの禁止文字列を自動検出します。

### スプレッドシートに書くと値が勝手に変わる

スプレッドシートは `=` で始まる文字を数式、`2026-05-10` を日付、`001` を数値へ自動変換します。コンテンツ用シートへ書くときは、セル書式を「書式なしテキスト」（`@`）に設定してから書き込んでいます（`ContentStore.js` の `writeSheet_`）。新しく書き込み処理を追加するときも必ず `writeSheet_` を通してください。

### `.claspignore` を更新し忘れない

GAS に送らないファイル（Node.js 用のツールやテストなど）は [`cms/.claspignore`](../cms/.claspignore) に記載します。管理画面ディレクトリ内にローカル専用ファイルを追加して書き忘れると GAS へ送信され、GAS 側で構文エラーになることがあります。

### スマホ表示の指定（viewport）は `AppMain.js` にある

`HtmlService` の仕様上、`Ui.html` に `<meta name="viewport">` を書いても効きません。そのため [`cms/AppMain.js`](../cms/AppMain.js) の `doGet()` 内で `addMetaTag` を使って付与しています（ローカルプレビューの `build.cjs` でも同様に付与）。

### ログインの有効期限は操作しても延長されない

セッションの有効期限（スクリプト プロパティ `SESSION_TTL_MINUTES`）は**ログイン完了時点からの固定時間**です。操作や再読み込みをしても延長されません。期限切れになると「セッションが切れています」と表示されるため、部員にはこまめな下書き保存を案内しています。

### Drive を直接いじっても次の変更まで同期されない

公開処理は、前回公開から変更がない項目の Drive フォルダを確認しません（[変わった分だけ処理する](reference/cms.md#contentapijs--画面から呼ばれる入口内容と公開)）。Drive 上で手動でフォルダ名や共有設定を変えても、管理画面上でその項目を変更して公開するまでは元に戻りません。ファイルの管理は管理画面から行ってください。

### 複数の Google アカウントでログインしていると開けない

ブラウザに複数の Google アカウントでログインしていると、GAS ウェブアプリの仕様により「現在、ファイルを開くことができません。」となることがあります。コードでは回避できないため、[部員からよく聞かれること](troubleshooting.md#部員からよく聞かれること) の手順（ゲストモード等）を案内します。

### 改行コード

Windows で編集すると CRLF になりやすいですが、Git で吸収されるため普段は意識しなくて構いません。スクリプトで一括書き換えを行う場合だけ、各ファイルの元の改行コードを保ってください。
