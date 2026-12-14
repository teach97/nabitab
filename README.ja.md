# Tabhand

[English](README.md) | [한국어](README.ko.md) | **日本語** | [简体中文](README.zh-CN.md)

**あなたの実際の Chrome プロファイルで動く、AI エージェント向けブラウザです。**
エージェントは専用の Chrome ウィンドウで、あなたがログインしているアカウントのまま作業します。新しいブラウザもプロファイルのコピーも不要で、ログインし直す必要もありません。

![エージェントタスクのベンチマーク](bench/agent/benchmark-agent.png)

Claude エージェントが、ブラウザツールを 1 つだけ使って実際の Web タスク 20 件をそれぞれ 3 回実行しました。Tabhand が最も速く、最も多く成功し、コストも最小でした。測定方法は [bench/agent/README.md](bench/agent/README.md) を参照してください。

| ツール | 完全成功率 | 1 タスクの平均時間 | 1 タスクの平均コスト |
|---|---|---|---|
| **Tabhand** | **100% (60/60)** | **9.8 秒** | **$0.0018** |
| ego lite | 95.0% | 20.7 秒 | $0.0035 |
| Aside | 93.3% | 13.3 秒 | $0.0020 |
| playwright-cli | 75.0% | 17.2 秒 | $0.0020 |
| agent-browser | 75.0% | 20.9 秒 | $0.0037 |

## Tabhand を選ぶ理由

| 他のエージェント用ブラウザの問題 | Tabhand |
|---|---|
| 新しいブラウザにはログイン情報がないため、ログインし直すか Cookie を移す必要があります。 | Chrome プロファイルをそのままリアルタイムで使います。Chrome で Instagram、X、Gmail にログインしていれば、エージェントもログイン済みで、状態は常に一致します。 |
| ヘッドレスや自動化ブラウザは Cloudflare、DataDome、PerimeterX、Reddit にブロックされます。 | `Runtime.enable` を使わずに実際の Chrome で動きます。テストしたボット対策サイト 5 件をすべて通過し、bot.sannysoft.com での検出は 0 件でした。 |
| ページのスナップショットが大きく、トークンを大量に消費します。 | スナップショットが小さく、Reddit のスレッドで 1,147 文字です(ego lite は 5,573 文字、Aside は 14,038 文字)。 |
| エージェントがマウス、キーボード、フォーカスを奪います。 | 別ウィンドウでフォーカスを奪わずに作業し、エージェントのタブはミュートされます。エージェントのウィンドウをクリックすると操作を止め、制御をあなたに渡します。 |

## 仕組み

```
エージェント ──CLI または MCP──▶ tabhand.exe (Rust, 127.0.0.1 ランダムポート + トークン)
                                   │ ネイティブメッセージング (stdin/stdout)
                                   ▼
                             Tabhand 拡張機能 (MV3, chrome.debugger)
                                   │ CDP
                                   ▼
                     エージェント専用 Chrome ウィンドウのタブ (あなたのプロファイル)
```

- **拡張機能**(`extension/`):エージェント専用のウィンドウを開き、そのウィンドウのタブだけを操作します。あなたが使っている他のウィンドウには触れません。
- **ホスト・CLI・MCP サーバー**(`src/`):1 つの実行ファイルです。Chrome から起動されるとネイティブメッセージングホストとして、あなたやエージェントが実行すると CLI または MCP サーバーとして動きます。

## 動作環境

- Windows 10 または 11
- Google Chrome
- Rust(ソースからビルドする場合)

## インストール

1. ビルドします。
   ```powershell
   cargo build --release
   ```
2. ネイティブメッセージングホストを登録します。実行ファイルを `%USERPROFILE%\.tabhand\` にコピーし、`HKCU\Software\Google\Chrome\NativeMessagingHosts\com.tabhand.host` に登録します。
   ```powershell
   .\target\release\tabhand.exe install
   ```
   通常の PowerShell ウィンドウで実行してください。Claude デスクトップアプリのようにレジストリが仮想化されたアプリでは、Chrome から登録内容が見えません。
3. Chrome で `chrome://extensions` を開き、デベロッパーモードをオンにして **パッケージ化されていない拡張機能を読み込む** から `extension` フォルダを選びます。拡張機能 ID は `jebaojjmbohjmdpcikjiigmlkdbggjdf` に固定されています。
4. 推奨:Chrome のショートカットに `--disable-features=CalculateNativeWinOcclusion` を追加して Chrome を再起動してください。他のウィンドウに隠れたエージェントのウィンドウも描画が続くため、入力とスクリーンショットがそのまま動きます。

## クイックスタート

```powershell
tabhand open instagram.com          # エージェントのウィンドウでタブを開く
tabhand snap                        # 操作できる要素と参照を表示
tabhand click e5                    # 参照をクリック
tabhand type e11 "検索語" --clear    # 入力欄の内容を置き換える
tabhand click 'role=button[name="保存"]'   # セレクターは要素が現れるまで待つ
tabhand text                        # ページを Markdown に近いテキストで読む
tabhand shot css=main               # 要素 1 つだけをスクリーンショット
tabhand handoff                     # ウィンドウを前面に出してあなたに渡す
```

すべてのコマンドは `tabhand help` で確認できます。

## MCP で使う

同じ実行ファイルを stdio の MCP サーバーとして実行します。Claude Code では次のように登録します。

```powershell
claude mcp add --scope user tabhand -- C:\Users\<ユーザー>\.tabhand\tabhand.exe mcp
```

`navigate`、`snapshot`、`click`、`type`、`wait`、`screenshot`、`text`、`extract`、`collect`、`network`、`handoff`、`batch` など 29 個のツールを提供します。MCP サーバーのプロセスごとに作業用ウィンドウが分かれるため、複数のエージェントセッションが同時に使っても互いのタブに触れません。

## エージェント用スキル

[skills/tabhand/SKILL.md](skills/tabhand/SKILL.md) は、Claude Code エージェントに Tabhand を使う場面(Chrome のログインが必要な作業)と、あなたに制御を渡すルール、SNS への書き込み操作のルールを伝えます。インストール:

```powershell
New-Item -ItemType Directory -Force "$env:USERPROFILE\.claude\skills\tabhand"; Copy-Item skills\tabhand\SKILL.md "$env:USERPROFILE\.claude\skills\tabhand\SKILL.md"
```

## 機能

- **対象指定と自動待機**:参照(`e12`)、`text=`、`role=button[name="…"]`、`css=`、`>> nth=N` を使えます。クリックと入力は、要素が表示され、有効になり、止まるまで待ちます。開いた Shadow DOM と別オリジンの iframe も扱えます。
- **実際の入力**:クリックとキー入力を CDP から信頼された入力(`isTrusted: true`)として送ります。Lexical、ProseMirror、Draft.js などのリッチエディターにも対応します。
- **フォームとファイル**:`select`、`upload`、`drag`、`hover`、`dblclick`、ダウンロード、JavaScript ダイアログ。
- **スクレイピング**:`text` はページをテキストで読み、`extract` は繰り返し項目を JSON で取り出し、`collect` は無限スクロールのフィードを重複なく集めます。`net` は XHR と fetch のレスポンスを直接読みます。
- **CAPTCHA 検出**:ページ移動の後に reCAPTCHA、hCaptcha、Cloudflare、DataDome、PerimeterX、Arkose の画面を知らせ、あなたに渡すよう案内します。解いたり回避したりはしません。
- **アカウント保護**:Instagram、X、Facebook、Threads では、書き込み操作の間に 1〜3 秒の間隔を自動で入れます。
- **作業スペースとプロファイル**:`--space` でエージェントごとに専用ウィンドウを使えます。複数の Chrome プロファイルに対応し、複数が接続されているときは推測せず指定を求めます。
- **デバッグ**:コンソールとエラーのログ、PDF 保存、要素のスクリーンショット、コマンド履歴、生の CDP。

詳しい説明(韓国語)は [docs/reference.ko.md](docs/reference.ko.md) にあります。

## ベンチマーク

Playwright CLI、agent-browser、ego lite、Aside とコマンド単位で比較した結果です。詳細は [bench/REPORT.md](bench/REPORT.md) にあります。

![ベンチマーク表](bench/benchmark-table.png)

![総合合格率と作業時間](bench/benchmark-chart.png)

![機能比較](bench/benchmark-features.png)

再実行するには:

```powershell
node bench/run.mjs tabhand playwright agent-browser ego aside   # コマンド単位のベンチマーク
node bench/agent/run.mjs --reps 3                               # エージェントタスクのベンチマーク
```

## 制限事項

- **デバッグ通知バー**:Tabhand がタブを操作している間、Chrome の上部にデバッグ中の通知バーが表示されます。拡張機能からは隠せず、最後のコマンドから 30 秒後に消えます。
- **隠れたウィンドウ**:推奨の Chrome オプションがない場合、Chrome は完全に隠れたウィンドウの入力を処理しません。そのとき Tabhand は DOM イベント(`isTrusted: false`)で代替し、結果にその旨を表示します。
- **アカウントの共有**:エージェントの操作は実際のアカウントにそのまま残ります(閲覧履歴、既読、おすすめなど)。
- **操作できないページ**:`chrome://` ページ、Chrome ウェブストア、他の拡張機能のページ、閉じた Shadow DOM。
- **ローカルからのアクセス**:同じ Windows ユーザー権限で動くプログラムは、`%USERPROFILE%\.tabhand\sessions\` のトークンを使ってログイン済みの Chrome を操作できます。
- **サイトの利用規約**:Instagram や X などは許可のない自動化を禁止しています。大量の繰り返しではなく、人の速さでの補助作業に使ってください。
