<div align="center">

<img src="assets/banner.png" width="100%" alt="Nabitab">

# Nabitab

**AI エージェントに、ログイン済みのあなたの Chrome をそのまま使わせます。**

[![Chrome Web Store](https://img.shields.io/badge/Chrome%20Web%20Store-Add%20to%20Chrome-0f172a?style=for-the-badge&logo=googlechrome&logoColor=white)](https://chromewebstore.google.com/detail/hgkfdnhnmlhecnejdcbcmkpgolaklkif)
![Windows 10/11](https://img.shields.io/badge/Windows-10%20%7C%2011-0f172a?style=for-the-badge)
![macOS beta](https://img.shields.io/badge/macOS-beta-0f172a?style=for-the-badge&logo=apple&logoColor=white)
![Chrome MV3](https://img.shields.io/badge/Chrome-MV3%20extension-0f172a?style=for-the-badge&logo=googlechrome&logoColor=white)
![MCP](https://img.shields.io/badge/MCP-31%20tools-0f172a?style=for-the-badge)
![Rust](https://img.shields.io/badge/Rust-single%20binary-0f172a?style=for-the-badge&logo=rust&logoColor=white)
[![Ko-fi](https://img.shields.io/badge/Ko--fi-%E6%94%AF%E6%8F%B4%E3%81%99%E3%82%8B-ff5e5b?style=for-the-badge&logo=kofi&logoColor=white)](https://ko-fi.com/setup_cloud)

[English](README.md) · [한국어](README.ko.md) · **日本語** · [简体中文](README.zh-CN.md)

[クイックスタート](#クイックスタート) · [主な機能](#主な機能) · [ベンチマーク](#ベンチマーク) · [Nabitab と他のエージェント用ブラウザ](#nabitab-と他のエージェント用ブラウザ) · [仕組み](#仕組み) · [制限事項](#制限事項) · [ドキュメント(英語)](#ドキュメント英語)

<a href="https://nabitab.set-up.cloud/ja#video"><img src="assets/demo.webp" width="100%" alt="Nabitab のデモ:エージェントが専用の Chrome ウィンドウで問い合わせを開き、返金の前に許可を求めてから返信を送ります"></a>

[音声付きで見る(25 秒)](https://nabitab.set-up.cloud/ja#video)

</div>

Nabitab は、あなたの実際の Chrome プロファイルで動く AI エージェント向けブラウザです。エージェントは専用の Chrome ウィンドウで、あなたがログインしているアカウントのまま作業します。新しいブラウザも、プロファイルのコピーも、ログインし直す手間もいりません。

多くのエージェント用ツールは別のブラウザを起動します。そのブラウザはあなたのアカウントにログインしておらず、ヘッドレスのものは Reddit や G2 のようなサイトでボットとしてブロックされます。Nabitab は逆の道を選びました。Chrome 拡張機能と小さな Rust ホストを通じて、Claude Code や Codex などどんなエージェントでも、CLI または MCP サーバーから、いま使っている Chrome を操作できます。マウスやフォーカスは奪いません。

![エージェントタスクのベンチマーク:Nabitab は成功率 100%、1 タスク 11.0 秒、$0.0021](bench/agent/benchmark-hero.png)

## クイックスタート

### 1. インストール

Windows 10・11 または macOS(ベータ)と Google Chrome が必要です。

**拡張機能:** [Chrome ウェブストアの Nabitab](https://chromewebstore.google.com/detail/hgkfdnhnmlhecnejdcbcmkpgolaklkif)。ここから Chrome に追加できます。下の 1 行インストールはヘルパーの導入とエージェントの接続のために引き続き必要です。

**1 行でインストール(推奨)。** 通常の PowerShell ウィンドウを開いて貼り付けます。
```powershell
irm https://nabitab.set-up.cloud/install.ps1 | iex
```
[最新リリース](https://github.com/teach97/nabitab/releases/latest)からヘルパーを取得して SHA-256 を確認し、Chrome に登録し、見つかった AI エージェントをすべて接続してから、拡張機能の Chrome ウェブストアのページを開きます。まだ追加していなければ、そのページで **Chrome に追加** を押し、エージェントを再起動すれば完了です。スクリプトの中身は [site/install.ps1](site/install.ps1) で先に確認できます。

**macOS(ベータ)。** ターミナルを開いて貼り付けます。
```sh
curl -fsSL https://nabitab.set-up.cloud/install.sh | sh
```
同じ手順を行います。macOS 版ヘルパーは Apple シリコンと Intel の両方に対応した universal バイナリで、GitHub Actions でビルドと簡単な動作確認をしていますが、実機の Mac ではまだ試していません。リリースごとに添付されます。スクリプト: [site/install.sh](site/install.sh)。

通常の PowerShell ウィンドウで実行してください。レジストリを仮想化するアプリ(Claude デスクトップ アプリなど)の中では、Chrome が登録を認識できません。

**エージェントに任せる場合。** ターミナルの Claude Code、Codex、Gemini CLI など、コマンドを実行できるエージェントに貼り付けます。
```text
Install Nabitab for me (https://github.com/teach97/nabitab). It lets you use my signed-in Chrome.
1. On Windows, if you are running inside the Claude desktop app, do not run the installer yourself: Chrome cannot see a registration made from inside that app. Ask me to open a regular PowerShell window and run the command in step 2.
2. Otherwise run the installer. Windows (PowerShell): irm https://nabitab.set-up.cloud/install.ps1 | iex — macOS (Terminal): curl -fsSL https://nabitab.set-up.cloud/install.sh | sh
3. If the Nabitab extension is not in my Chrome yet, ask me to add it from the Chrome Web Store: https://chromewebstore.google.com/detail/hgkfdnhnmlhecnejdcbcmkpgolaklkif
4. Remind me to restart you so the Nabitab tools appear.
```

**ソースからビルドする場合**(Rust が必要):

1. ビルドします。
   ```powershell
   cargo build --release
   ```
2. ネイティブメッセージングホストを登録します。実行ファイルを `%USERPROFILE%\.nabitab\` にコピーし、`HKCU\Software\Google\Chrome\NativeMessagingHosts\com.nabitab.host` に登録します。
   ```powershell
   .\target\release\nabitab.exe install
   ```
   通常の PowerShell ウィンドウで実行してください。Claude デスクトップアプリのようにレジストリが仮想化されたアプリでは、Chrome から登録内容が見えません。
3. Chrome で `chrome://extensions` を開き、デベロッパーモードをオンにして **パッケージ化されていない拡張機能を読み込む** から `extension` フォルダを選びます。拡張機能 ID は `jebaojjmbohjmdpcikjiigmlkdbggjdf` に固定されています。
4. 推奨:Chrome のショートカットに `--disable-features=CalculateNativeWinOcclusion` を追加して Chrome を再起動してください。他のウィンドウに隠れたエージェントのウィンドウも描画が続くため、入力とスクリーンショットがそのまま動きます。
   - **ショートカットに追加したのに効かない場合:** Chrome は最初に起動したときのオプションだけを使います。他のアプリのリンクやスタートメニューから先に起動していた場合は、Chrome を完全に終了してから、そのショートカットで起動し直してください。`chrome://version` の**コマンドライン**にオプションが表示されていれば有効です。

### 2. エージェントをつなぐ

Chrome ツールバーの Nabitab アイコンを押し、**設定 → エージェント** で使っているエージェントの **接続** を押します。そのエージェントの設定に MCP サーバーが登録され(元の設定は `.nabitab.bak` にバックアップ)、[エージェント用スキル](skills/nabitab/SKILL.md) も入り、Nabitab を更新すると自動で新しい内容に置き換わります(Claude Desktop のチャットは設定でアップロードしたスキルしか読まないため除く)。対応: Claude Code、Claude Desktop、Codex(CLI・IDE 拡張機能・アプリ)、Cursor、VS Code、Gemini CLI、Antigravity、OpenCode。**すべて接続** でインストール済みのものをまとめて接続できます。一覧にないエージェントは **プロンプトをコピー** を押してそのエージェントに貼り付けると、自分で接続してスキルを導入します。接続後はエージェントを再起動してください。

コマンドラインからも接続できます。

```powershell
nabitab agents                 # エージェント一覧と接続状態
nabitab connect claude-code    # または claude-desktop, codex, cursor, vscode, gemini, windsurf
```

**WSL 内の Claude Code(Windows)。** 上の手順で Windows に Nabitab を入れます。WSL が起動していれば、その中の Claude Code が一覧に **Claude Code (WSL: Ubuntu)** と表示されます。**接続** を押すか、`nabitab connect claude-code@Ubuntu` を実行してください。自分で登録する場合は WSL 内で実行します:
```sh
claude mcp add nabitab -s user -- /mnt/c/Users/<Windows のユーザー名>/.nabitab/nabitab.exe mcp
```
サイドチャットは Windows に入っている Claude Code で動きます。ファイルパスを受け取るツールには Windows のパス(`wslpath -w <ファイル>`)を使ってください。

### 3. 最初のタスクを試す

ログインが必要な作業をエージェントに頼んでみてください。

```
Nabitab で私の GitHub の通知を開いて、未読のものだけ一覧にして。
```

CLI から直接操作することもできます。

```powershell
nabitab open instagram.com          # エージェントのウィンドウでタブを開く
nabitab snap                        # 操作できる要素と参照を表示
nabitab click e5                    # 参照をクリック
nabitab type e11 "検索語" --clear    # 入力欄の内容を置き換える
nabitab click 'role=button[name="保存"]'   # セレクターは要素が現れるまで待つ
nabitab text                        # ページを Markdown に近いテキストで読む
nabitab shot css=main               # 要素 1 つだけをスクリーンショット
nabitab handoff                     # ウィンドウを前面に出してあなたに渡す
```

すべてのコマンドは `nabitab help` で確認できます。

## 主な機能

| 機能 | できること |
|---|---|
| **Chrome のログインをそのまま** | Chrome プロファイルをそのままリアルタイムで使います。Chrome で Instagram、X、Gmail にログインしていれば、エージェントもログイン済みで、状態は常に一致します。 |
| **ボット対策を通過** | `Runtime.enable` を使わずに実際の Chrome で動きます。テストしたボット対策サイト 5 件をすべて通過し、bot.sannysoft.com での検出は 0 件でした。 |
| **小さなスナップショット、少ないトークン** | Reddit のスレッドで 1,147 文字です(ego lite は 6,281 文字、Aside は 14,020 文字)。 |
| **フォーカスを奪わない** | 別ウィンドウでフォーカスを奪わずに作業し、エージェントのタブはミュートされます(設定でオフにできます)。エージェントのウィンドウは縁の光で示され、**停止** ボタンを押すと制御があなたに移ります。 |
| **エージェントの状態表示** | 各エージェントウィンドウに半透明の状態表示が出ます。エージェントの作業中は蝶が羽ばたき、縁を青い光が回ります。**停止** を押すとどちらもグレーになって止まります。ドラッグでどこへでも動かせ(ダブルクリックで元の位置)、**エージェントの制御の再開**で、エージェントがウィンドウを取り戻すときに自動にするか手動で承認するかを選べます。 |
| **サイドチャット** | **Alt+Shift+N** を押すか、右クリックして **Nabitab チャットを開く** を選ぶか、ツールバーのパネルで **チャット** を押します。Chrome のサイドパネルにチャットが開き、PC の Claude Code や Codex を自分のログインのまま実行するので API キーは不要です。モデルと推論の強さを選び、見ているタブを共有し、過去の会話を開き直し、いつでも停止できます。標準では Nabitab のブラウザツールだけを使えます。履歴から Claude Code のセッションを開くと、考えやツールの手順までリアルタイムで追いかけます。 共有したタブは新しいタブで開き直さず、見ている位置までそのまま読み取ります。画像は貼り付け、ドラッグ&ドロップ、**+** メニューから 5 枚まで添付できます。 |
| **終わった作業を見分ける** | ツールバーのアイコンを押すと、作業中のウィンドウ、完了または待機中のウィンドウ、自分が引き継ぐウィンドウが分かれて表示されます。完了した作業には結果が 1 行付き、待機中のウィンドウはまとめて閉じられます。 |
| **ページをエージェントに送る** | 自分のタブでページ、選択したテキスト、リンク、画像を右クリックして **Nabitab エージェントに送る** を選ぶと、エージェントが `inbox` で読みます。パネルからそのページを付けてすぐにチャットを始めることもできます。ツールバーのアイコンに未読数が表示されます。エージェントに他のタブを見せたくない場合は、安全設定の**通常のタブへのアクセス**をブロックにします。 |
| **対象指定と自動待機** | 参照(`e12`)、`text=`、`role=button[name="…"]`、`css=`、`>> nth=N` を使えます。クリックと入力は、要素が表示され、有効になり、止まるまで待ちます。開いた Shadow DOM と別オリジンの iframe も扱えます。 |
| **実際の入力** | クリックとキー入力を CDP から信頼された入力(`isTrusted: true`)として送ります。Lexical、ProseMirror、Draft.js などのリッチエディターにも対応します。 |
| **組み込みのスクレイピング** | `text` はページをテキストで読み、`extract` は繰り返し項目を JSON で取り出し、`collect` は無限スクロールのフィードを重複なく集め、`net` は XHR と fetch のレスポンスを読み、`crawl` は同じサイト内のリンクをたどってページを集めます(ログインが必要なページも含む)。 |
| **CAPTCHA 検出** | ページ移動の後に reCAPTCHA、hCaptcha、Cloudflare、DataDome、PerimeterX、Arkose の画面を知らせ、あなたに渡すよう案内します。解いたり回避したりはしません。 |
| **アカウント保護** | Instagram、X、Facebook、Threads では、書き込み操作の間に 1〜3 秒の間隔を自動で入れます。 |
| **重要な操作とアクセス禁止** | **重要な操作**は 3 段階です。すべて許可は確認せずに押します。一部許可(既定)は、決済、購入、送金などの金銭に関わる操作と、削除などの取り消せない操作だけエージェントウィンドウで許可・拒否を確認します。オフは送信、投稿、決済、削除、フォロー、いいね などの重要なボタンをまったく押せないようにします。**ブロックするサイト**に登録したサイトは、開く・読む・操作のすべてができません。 **Nabitab 設定へのアクセス**は、エージェントがパネル・設定画面を開く前に確認します(許可・確認・ブロック)。**通常のタブへのアクセス**は、エージェントがあなたのタブをタブ番号で指定し、前面に出さずに読み取り・操作できるようにします(既定で許可、ブロック可能)。**開いているタブを先に使う**(既定でオフ)をオンにすると、エージェントは専用ウィンドウで開く前に開いているタブから探すか、共有したタブをそのまま使います。**コマンド終了後すぐに切断**(既定でオフ)をオンにすると、コマンドが終わるとすぐにデバッガーを切断し、Chrome のデバッグ通知がすぐ消えます。ウィンドウのステータス表示と縁の光も、最後のコマンドから 30 秒後に隠れます。 |
| **ツールバーのパネルと設定** | アイコンを押すと、見ているページの上に半透明のパネルが開きます。各ワークスペースと自分のタブでの作業の確認、個別または一括での停止、すべての設定(エージェント、安全、ウィンドウ、通知、一般)の変更がパネルの中でできます。フィードバックもパネルから直接送れ、必要なら最近のエージェント操作記録を添付できます。英語、韓国語、日本語、中国語に対応します。 |
| **複数のエージェントを同時に** | MCP サーバーのプロセスごと、または `--space` ごとに専用ウィンドウができるため、エージェントのセッション同士が互いのタブに触れません。複数の Chrome プロファイルに対応し、複数が接続されているときは推測せず指定を求めます。 |

ほかに、フォームとファイル(`select`、`upload`、`drag`、`hover`、`dblclick`、ダウンロード、JavaScript ダイアログ)、コンソールとエラーのログ、PDF 保存、要素のスクリーンショット、コマンド履歴、生の CDP にも対応します。詳しい説明(英語)は [docs/reference.md](docs/reference.md) にあります。

## ベンチマーク

Claude エージェントが、ブラウザツールを 1 つだけ使って実際の Web タスク 20 件をそれぞれ 3 回実行しました。Nabitab が最も速く、最も多く成功し、コストも最小でした。

| ツール | 完全成功率 | 1 タスクの平均時間 | 1 タスクの平均コスト |
|---|---|---|---|
| **Nabitab** | **100% (60/60)** | **11.0 秒** | **$0.0021** |
| Aside | 95.0% | 11.8 秒 | $0.0024 |
| ego lite\* | 93.3% | 15.3 秒 | $0.0025 |
| playwright-cli | 75.0% | 17.8 秒 | $0.0025 |
| agent-browser | 75.0% | 20.6 秒 | $0.0041 |

ego lite 以外の行は、すべて 2026-12-20 の同じ回で測った値です。

\* ego lite は、ベンチマークの権限設定が一部のコマンドを妨げていたのを直したうえで、2026-12-21 に測り直しました。その日に一緒に測った Nabitab は 100%、10.1 秒、$0.0020 です([詳細](bench/agent/results/2026-12-21-ego-recheck/README.md)、韓国語)。同じ設定はその回の playwright-cli と agent-browser のコマンドも一部妨げていましたが、この 2 つは測り直していません。

タスクには、フォーム、iframe、Shadow DOM、ダイアログ、エディター、アップロード、公開サイト、ボット対策サイト(Reddit、G2、nowsecure)、X・Instagram・Gmail のあなたのアカウントが含まれます。測定方法と生データ(英語)は [bench/agent/README.md](bench/agent/README.md) にあります。コマンド単位の比較は下の [コマンド単位のベンチマーク](#コマンド単位のベンチマーク) にあります。

### メモリ

Chrome をすでに起動している PC で、同じページ(Wikipedia の Rust の記事)を開くときに追加でかかるメモリです。

| ツール | 追加メモリ | 理由 |
|---|---|---|
| **Nabitab** | **約 150〜180 MB** | 起動中の Chrome にウィンドウを 1 つ足すだけ |
| Playwright CLI | 665 MB | ヘッドレスのブラウザをもう 1 つ起動 |
| ego lite | 約 720 MB | ブラウザをもう 1 つ起動 |
| agent-browser | 979 MB | ヘッドレスのブラウザをもう 1 つ起動 |
| Aside | 約 1,100 MB | ブラウザをもう 1 つ起動 |

- Nabitab の値はページとホストだけです。ほかのツールの値には、ページに加えて新しく起動したブラウザ全体が含まれます。
- ほかの拡張機能が多い Chrome プロファイルでは、それらもページ上で動くため、Nabitab のページは約 240〜280 MB でした。
- ego lite と Aside は普段使いのブラウザとしても使える製品です。Chrome の代わりにどちらかをメインのブラウザにしている場合、ページを 1 つ足すメモリは Nabitab とほぼ同じで(ego lite は約 210 MB)、ブラウザを一から起動するメモリも Chrome(約 700 MB)とほぼ同じです。
- Nabitab・Chrome・ego lite は 2026-12-21、ほかは 2026-12-15 に Windows 11 で測りました。測定方法(英語)は [bench/REPORT.md](bench/REPORT.md) の 7 節と [2026-12-21 の再検証](bench/agent/results/2026-12-21-ego-recheck/README.md)(韓国語)にあります。

### コマンド単位のベンチマーク

Playwright CLI、agent-browser、ego lite、Aside とコマンド単位で比較した結果です。詳細(英語)は [bench/REPORT.md](bench/REPORT.md) にあります。

![ベンチマーク表](bench/benchmark-table.png)

![総合合格率と作業時間](bench/benchmark-chart.png)

再実行するには:

```powershell
node bench/run.mjs nabitab playwright agent-browser ego aside   # コマンド単位のベンチマーク
node bench/agent/run.mjs --reps 3                               # エージェントタスクのベンチマーク
```

## Nabitab と他のエージェント用ブラウザ

![機能比較](bench/benchmark-features.png)

## 仕組み

```
エージェント ──CLI または MCP──▶ nabitab.exe (Rust, 127.0.0.1 ランダムポート + トークン)
                                   │ ネイティブメッセージング (stdin/stdout)
                                   ▼
                             Nabitab 拡張機能 (MV3, chrome.debugger)
                                   │ CDP
                                   ▼
                     エージェント専用 Chrome ウィンドウのタブ (あなたのプロファイル)
```

- **拡張機能**(`extension/`):エージェント専用のウィンドウを開き、そのタブで作業します。**通常のタブへのアクセス**が許可(既定)なら、あなたのタブもタブ番号を指定して読んだり操作したりできます。そのタブを前面に出したり閉じたりはしません。
- **ホスト・CLI・MCP サーバー**(`src/`):1 つの実行ファイルです。Chrome から起動されるとネイティブメッセージングホストとして、あなたやエージェントが実行すると CLI または MCP サーバーとして動きます。

## 制限事項

- **デバッグ通知バー**:Nabitab がタブを操作している間、Chrome の上部にデバッグ中の通知バーが表示されます。拡張機能からは隠せず、最後のコマンドから 30 秒後に消えます。
- **隠れたウィンドウ**:推奨の Chrome オプションがない場合、Chrome は完全に隠れたウィンドウの入力を処理しません。そのとき Nabitab は DOM イベント(`isTrusted: false`)で代替し、結果にその旨を表示します。
- **アカウントの共有**:エージェントの操作は実際のアカウントにそのまま残ります(閲覧履歴、既読、おすすめなど)。
- **操作できないページ**:`chrome://` ページ、Chrome ウェブストア、他の拡張機能のページ、閉じた Shadow DOM。
- **ローカルからのアクセス**:同じユーザーアカウントで動くプログラムは、`~/.nabitab/sessions/`(Windows では `%USERPROFILE%\.nabitab\sessions\`)のトークンを使ってログイン済みの Chrome を操作できます。
- **サイトの利用規約**:Instagram や X などは許可のない自動化を禁止しています。大量の繰り返しではなく、人の速さでの補助作業に使ってください。

## ドキュメント(英語)

- [nabitab.set-up.cloud](https://nabitab.set-up.cloud): サイト
- [docs/reference.md](docs/reference.md):すべてのコマンド、セレクター、MCP ツール
- [skills/nabitab/SKILL.md](skills/nabitab/SKILL.md):エージェント用スキル
- [bench/agent/README.md](bench/agent/README.md):エージェントタスクのベンチマーク
- [bench/REPORT.md](bench/REPORT.md):コマンド単位のベンチマーク

## ライセンス

MIT です。同梱している一部のコンポーネントはそれぞれのライセンスに従います。[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) を参照してください。
