<div align="center">

<img src="assets/banner.png" width="100%" alt="Nabitab">

# Nabitab

**让 AI 智能体直接使用你已经登录的 Chrome。**

[![Chrome Web Store](https://img.shields.io/badge/Chrome%20Web%20Store-Add%20to%20Chrome-0f172a?style=for-the-badge&logo=googlechrome&logoColor=white)](https://chromewebstore.google.com/detail/hgkfdnhnmlhecnejdcbcmkpgolaklkif)
![Windows 10/11](https://img.shields.io/badge/Windows-10%20%7C%2011-0f172a?style=for-the-badge)
![macOS beta](https://img.shields.io/badge/macOS-beta-0f172a?style=for-the-badge&logo=apple&logoColor=white)
![Chrome MV3](https://img.shields.io/badge/Chrome-MV3%20extension-0f172a?style=for-the-badge&logo=googlechrome&logoColor=white)
![MCP](https://img.shields.io/badge/MCP-31%20tools-0f172a?style=for-the-badge)
![Rust](https://img.shields.io/badge/Rust-single%20binary-0f172a?style=for-the-badge&logo=rust&logoColor=white)
[![Ko-fi](https://img.shields.io/badge/Ko--fi-%E8%B5%9E%E5%8A%A9-ff5e5b?style=for-the-badge&logo=kofi&logoColor=white)](https://ko-fi.com/setup_cloud)

[English](README.md) · [한국어](README.ko.md) · [日本語](README.ja.md) · **简体中文**

[快速开始](#快速开始) · [主要功能](#主要功能) · [基准测试](#基准测试) · [Nabitab 与其他智能体浏览器](#nabitab-与其他智能体浏览器) · [工作原理](#工作原理) · [限制](#限制) · [文档(英语)](#文档英语)

<a href="https://nabitab.set-up.cloud/zh#video"><img src="assets/demo.webp" width="100%" alt="Nabitab 演示:智能体在专属 Chrome 窗口中打开客户咨询,退款前先请求许可,然后发送回复"></a>

[观看有声版(25 秒)](https://nabitab.set-up.cloud/zh#video)

</div>

Nabitab 是一款运行在你真实 Chrome 配置文件上的 AI 智能体浏览器。智能体在专属的 Chrome 窗口中工作,使用的就是你已登录的账号:无需新浏览器,无需复制配置文件,也无需重新登录。

大多数智能体工具会另外启动一个浏览器。它没有登录你的账号,而无头浏览器还会被 Reddit、G2 这类网站当作机器人拦截。Nabitab 反其道而行:通过一个 Chrome 扩展和一个小巧的 Rust 宿主程序,Claude Code、Codex 等任何智能体都能经由 CLI 或 MCP 服务器操作你正在使用的 Chrome,而且不会抢走你的鼠标和焦点。

![智能体任务基准测试:Nabitab 成功率 100%,每个任务 11.0 秒、$0.0021](bench/agent/benchmark-hero.png)

## 快速开始

### 1. 安装

需要 Windows 10/11 或 macOS(测试版),以及 Google Chrome。

**扩展:** [Chrome 应用商店中的 Nabitab](https://chromewebstore.google.com/detail/hgkfdnhnmlhecnejdcbcmkpgolaklkif)。从这里添加到 Chrome 即可。下面的一行命令安装仍用于安装助手程序并连接代理。

**一行命令安装(推荐)。** 打开普通的 PowerShell 窗口并粘贴:
```powershell
irm https://nabitab.set-up.cloud/install.ps1 | iex
```
它会从[最新版本](https://github.com/teach97/nabitab/releases/latest)下载助手程序并校验 SHA-256,注册到 Chrome,连接找到的所有 AI 代理,然后打开扩展的 Chrome 应用商店页面。如果还没有添加,请在该页面点击**添加至 Chrome**,再重启代理即可。可以先在 [site/install.ps1](site/install.ps1) 查看脚本内容。

**macOS(测试版)。** 打开终端并粘贴:
```sh
curl -fsSL https://nabitab.set-up.cloud/install.sh | sh
```
它执行相同的步骤。macOS 助手是同时支持 Apple 芯片和 Intel 的 universal 二进制文件,已在 GitHub Actions 中构建并做了基本测试,但尚未在真实的 Mac 上测试。每个版本都会附带。脚本: [site/install.sh](site/install.sh)。

请在普通的 PowerShell 窗口中运行。在会虚拟化注册表的应用(例如 Claude 桌面应用)中,Chrome 看不到注册信息。

**交给代理安装。** 粘贴给终端里的 Claude Code、Codex、Gemini CLI 等能运行命令的代理:
```text
Install Nabitab for me (https://github.com/teach97/nabitab). It lets you use my signed-in Chrome.
1. On Windows, if you are running inside the Claude desktop app, do not run the installer yourself: Chrome cannot see a registration made from inside that app. Ask me to open a regular PowerShell window and run the command in step 2.
2. Otherwise run the installer. Windows (PowerShell): irm https://nabitab.set-up.cloud/install.ps1 | iex — macOS (Terminal): curl -fsSL https://nabitab.set-up.cloud/install.sh | sh
3. If the Nabitab extension is not in my Chrome yet, ask me to add it from the Chrome Web Store: https://chromewebstore.google.com/detail/hgkfdnhnmlhecnejdcbcmkpgolaklkif
4. Remind me to restart you so the Nabitab tools appear.
```

**从源码构建**(需要 Rust):

1. 构建。
   ```powershell
   cargo build --release
   ```
2. 注册原生消息宿主。该命令会把可执行文件复制到 `%USERPROFILE%\.nabitab\`,并注册到 `HKCU\Software\Google\Chrome\NativeMessagingHosts\com.nabitab.host`。
   ```powershell
   .\target\release\nabitab.exe install
   ```
   请在普通 PowerShell 窗口中运行。在注册表被虚拟化的应用(例如 Claude 桌面应用)中运行时,Chrome 看不到注册信息。
3. 在 Chrome 中打开 `chrome://extensions`,开启开发者模式,点击 **加载已解压的扩展程序**,选择 `extension` 文件夹。扩展 ID 固定为 `jebaojjmbohjmdpcikjiigmlkdbggjdf`。
4. 推荐:在 Chrome 快捷方式中添加 `--disable-features=CalculateNativeWinOcclusion` 并重启 Chrome。这样即使智能体窗口被其他窗口遮挡,Chrome 也会继续渲染,输入和截图都能正常工作。
   - **已加到快捷方式却没有生效?** Chrome 只使用首次启动时的参数。如果 Chrome 先被其他应用的链接或开始菜单打开,请完全退出 Chrome,再用该快捷方式启动。在 `chrome://version` 的**命令行**中能看到该参数,就表示已生效。

### 2. 连接你的智能体

点击 Chrome 工具栏中的 Nabitab 图标,打开 **设置 → 代理**,在你使用的智能体旁点击 **连接**。Nabitab 会把 MCP 服务器注册到该智能体的配置中(原配置备份为 `.nabitab.bak`),并同时安装 [智能体技能](skills/nabitab/SKILL.md),并在 Nabitab 更新后自动换成新内容(Claude Desktop 聊天除外,它只读取在设置中上传的技能)。支持 Claude Code、Claude Desktop、Codex(CLI、IDE 扩展和应用)、Cursor、VS Code、Gemini CLI、Antigravity 和 OpenCode。**全部连接** 可一次连接所有已安装的代理。列表中没有的代理,点击 **复制提示词** 并粘贴给该代理,它会自行连接并安装技能。连接后请重启智能体。

也可以在命令行中连接:

```powershell
nabitab agents                 # 列出智能体及其连接状态
nabitab connect claude-code    # 或 claude-desktop、codex、cursor、vscode、gemini、windsurf
```

**WSL 中的 Claude Code(Windows)。** 先按上述方法在 Windows 上安装 Nabitab。WSL 运行时,其中的 Claude Code 会在列表中显示为 **Claude Code (WSL: Ubuntu)**。点击**连接**,或运行 `nabitab connect claude-code@Ubuntu`。如需自行注册,请在 WSL 中运行:
```sh
claude mcp add nabitab -s user -- /mnt/c/Users/<Windows 用户名>/.nabitab/nabitab.exe mcp
```
侧边聊天仍使用安装在 Windows 上的 Claude Code。需要文件路径的工具要使用 Windows 路径(`wslpath -w <文件>`)。

### 3. 试试第一个任务

让智能体做一件需要你登录的事:

```
用 Nabitab 打开我的 GitHub 通知,只列出未读的。
```

也可以自己用 CLI 操作:

```powershell
nabitab open instagram.com          # 在智能体窗口中打开标签页
nabitab snap                        # 列出可操作元素及其引用
nabitab click e5                    # 点击引用
nabitab type e11 "搜索词" --clear    # 替换输入框内容
nabitab click 'role=button[name="保存"]'   # 选择器会等待元素出现
nabitab text                        # 以接近 Markdown 的文本读取页面
nabitab shot css=main               # 只截取一个元素
nabitab handoff                     # 把窗口带到前台交给你
```

运行 `nabitab help` 查看全部命令。

## 主要功能

| 功能 | 作用 |
|---|---|
| **实时使用你的 Chrome 登录状态** | 直接实时使用你的 Chrome 配置文件。只要你在 Chrome 中登录了 Instagram、X 或 Gmail,智能体也处于登录状态,并始终保持同步。 |
| **通过机器人防护** | 不使用 `Runtime.enable`,在真实 Chrome 中运行。在我们的测试中通过了全部 5 个有机器人防护的网站,在 bot.sannysoft.com 上被标记 0 次。 |
| **快照小,省 token** | 一个 Reddit 帖子只需 1,147 个字符,而 ego lite 为 6,281 个,Aside 为 14,020 个。 |
| **不抢焦点** | 在独立窗口中工作,不会抢走焦点,智能体的标签页会被静音(可在设置中关闭)。智能体窗口边缘会发出柔光;按下窗口上的 **停止** 即可接管。 |
| **代理状态标签** | 每个代理窗口都会显示半透明状态标签。代理工作时蝴蝶会扇动翅膀,蓝光沿边缘流动;按下 **停止** 后两者都会变灰并停下。可拖动到任意位置(双击复位),还可以在 **代理恢复控制** 中选择代理取回窗口时是自动还是手动批准。 |
| **侧边聊天** | 按 **Alt+Shift+N**,或右键选择 **打开 Nabitab 聊天**,或在工具栏面板中点击 **聊天**。聊天会在 Chrome 侧边栏中打开,并以你自己的登录运行电脑上的 Claude Code 或 Codex,因此不需要 API 密钥。可以选择模型和推理强度、共享正在查看的标签页、重新打开过去的对话,并随时停止。默认只允许使用 Nabitab 的浏览器工具。从历史中打开 Claude Code 会话时,会实时跟随其思考和工具步骤。 共享的标签页不会在新标签页中重新打开,而是连同你正在看的位置一起直接读取。图片可通过粘贴、拖放或 **+** 菜单附加,最多 5 张。 |
| **分清哪些已完成** | 点击工具栏图标,即可分别看到正在工作的窗口、已完成或空闲的窗口,以及需要你接手的窗口。完成的工作会附上一行结果,空闲窗口可以一键全部关闭。 |
| **把页面发送给代理** | 在自己的标签页中右键点击页面、选中的文字、链接或图片,选择 **发送给 Nabitab 代理**,代理就能用 `inbox` 读取。也可以在面板中直接用这些页面开始聊天。工具栏图标会显示未读数量。如果不想让代理看到你的其他标签页,请在安全设置中把**访问你的标签页**改为阻止。 |
| **目标定位与自动等待** | 支持引用(`e12`)、`text=`、`role=button[name="…"]`、`css=` 和 `>> nth=N`。点击和输入会等待元素可见、可用且静止。支持开放的 Shadow DOM 和跨源 iframe。 |
| **真实输入** | 点击和按键通过 CDP 作为可信输入(`isTrusted: true`)发送,并支持 Lexical、ProseMirror、Draft.js 等富文本编辑器。 |
| **内置数据抓取** | `text` 以文本读取页面,`extract` 把重复项提取为 JSON,`collect` 无重复地采集无限滚动信息流,`net` 读取 XHR 和 fetch 响应,`crawl` 沿着同一网站内的链接收集页面(包括需要登录的页面)。 |
| **验证码检测** | 页面跳转后,会报告 reCAPTCHA、hCaptcha、Cloudflare、DataDome、PerimeterX 和 Arkose 页面,并提示智能体把控制权交给你。它不会破解或绕过验证码。 |
| **账号保护** | 在 Instagram、X、Facebook 和 Threads 上,写入操作之间会自动间隔 1 到 3 秒。 |
| **敏感操作与禁止访问** | **敏感操作**分为三级。全部允许:不询问直接点击。部分允许(默认):仅对付款、购买、转账等涉及资金的操作,以及删除等无法撤销的操作,在智能体窗口中请你允许或拒绝。关闭:完全禁止点击发送、发布、付款、删除、关注、点赞等敏感按钮。添加到 **屏蔽的网站** 的网站无法打开、读取或操作。 **Nabitab 设置访问**会在代理打开面板或设置页面前询问你(允许、询问、阻止)。**访问你的标签页**让代理按标签页编号读取和操作你的标签页,且不会把它切到前台(默认允许,可阻止)。**优先使用已打开的标签页**(默认关闭)开启后,代理在自己的窗口打开页面前,会先在已打开的标签页中查找,或直接使用你共享的标签页。**每条命令结束后立即断开**(默认关闭)开启后,命令一结束就断开调试器,Chrome 的调试提示会立即消失。窗口的状态栏和边缘光效也会在最后一条命令 30 秒后隐藏。 |
| **工具栏面板与设置** | 点击图标即可在当前页面上方打开半透明面板。查看每个工作空间以及在你的标签页中进行的工作、单独停止或一键全部停止,并直接在面板中修改所有设置(代理、安全、窗口、通知、常规)。还可以直接在面板中发送反馈，并可选择附上最近的代理操作记录。支持英语、韩语、日语和中文。 |
| **多个智能体同时使用** | 每个 MCP 服务器进程或每个 `--space` 都有自己的窗口,智能体会话之间互不干扰彼此的标签页。支持多个 Chrome 配置文件,连接了多个时不会猜测,而是要求明确指定。 |

此外还支持表单与文件(`select`、`upload`、`drag`、`hover`、`dblclick`、下载以及 JavaScript 对话框)、控制台与错误日志、PDF 导出、元素截图、命令历史以及原始 CDP。完整说明(英语)见 [docs/reference.md](docs/reference.md)。

## 基准测试

Claude 智能体每次只使用一种浏览器工具,完成 20 个真实网页任务,每个任务运行 3 次。Nabitab 速度最快、成功次数最多、成本也最低。

| 工具 | 完全成功率 | 每个任务平均时间 | 每个任务平均成本 |
|---|---|---|---|
| **Nabitab** | **100% (60/60)** | **11.0 秒** | **$0.0021** |
| Aside | 95.0% | 11.8 秒 | $0.0024 |
| ego lite\* | 93.3% | 15.3 秒 | $0.0025 |
| playwright-cli | 75.0% | 17.8 秒 | $0.0025 |
| agent-browser | 75.0% | 20.6 秒 | $0.0041 |

除 ego lite 外,所有行都来自 2026-12-20 的同一轮测试。

\* 基准测试的权限设置曾阻止 ego lite 的部分命令,修正后于 2026-12-21 重新测量了 ego lite,当天一同测量的 Nabitab 为 100%、10.1 秒、$0.0020([详情](bench/agent/results/2026-12-21-ego-recheck/README.md),韩语)。同一设置在那一轮也阻止了 playwright-cli 和 agent-browser 的部分命令,这两个工具没有重新测量。

任务涵盖表单、iframe、Shadow DOM、对话框、编辑器、上传、公开网站、有机器人防护的网站(Reddit、G2、nowsecure),以及你在 X、Instagram、Gmail 上的账号。测试方法和原始数据(英语)见 [bench/agent/README.md](bench/agent/README.md)。命令级对比见下方的 [命令级基准测试](#命令级基准测试)。

### 内存

在已经打开 Chrome 的电脑上,打开同一个页面(维基百科的 Rust 条目)时额外增加的内存:

| 工具 | 额外内存 | 原因 |
|---|---|---|
| **Nabitab** | **约 150~180 MB** | 只在已打开的 Chrome 里多开一个窗口 |
| Playwright CLI | 665 MB | 再启动一个无界面浏览器 |
| ego lite | 约 720 MB | 再启动一个浏览器 |
| agent-browser | 979 MB | 再启动一个无界面浏览器 |
| Aside | 约 1,100 MB | 再启动一个浏览器 |

- Nabitab 的数值只包括页面和宿主程序。其他工具的数值除了页面，还包括它们新启动的整个浏览器。
- 在装了很多其他扩展的 Chrome 配置文件中,这些扩展也会在页面上运行,Nabitab 的页面约为 240~280 MB。
- ego lite 和 Aside 也可以当作日常浏览器使用。如果你用它们之一代替 Chrome 作为主浏览器,多开一个页面的内存与 Nabitab 差不多(ego lite 约 210 MB),从头启动浏览器的内存也与 Chrome(约 700 MB)差不多。
- Nabitab、Chrome 和 ego lite 于 2026-12-21 测量,其余于 2026-12-15 测量,均在 Windows 11 上。测量方法(英语)见 [bench/REPORT.md](bench/REPORT.md) 第 7 节和 [2026-12-21 复核](bench/agent/results/2026-12-21-ego-recheck/README.md)(韩语)。

### 命令级基准测试

与 Playwright CLI、agent-browser、ego lite 和 Aside 的命令级对比。详情(英语)见 [bench/REPORT.md](bench/REPORT.md)。

![基准测试表](bench/benchmark-table.png)

![综合通过率与任务时间](bench/benchmark-chart.png)

复现方法:

```powershell
node bench/run.mjs nabitab playwright agent-browser ego aside   # 命令级基准测试
node bench/agent/run.mjs --reps 3                               # 智能体任务基准测试
```

## Nabitab 与其他智能体浏览器

![功能对比](bench/benchmark-features.png)

## 工作原理

```
智能体 ──CLI 或 MCP──▶ nabitab.exe (Rust, 127.0.0.1 随机端口 + 令牌)
                         │ 原生消息 (stdin/stdout)
                         ▼
                   Nabitab 扩展 (MV3, chrome.debugger)
                         │ CDP
                         ▼
             智能体专属 Chrome 窗口中的标签页 (你的配置文件)
```

- **扩展**(`extension/`):为智能体打开专属窗口,并在其中的标签页工作。**访问你的标签页**为允许(默认)时,也可以按标签页编号读取和操作你正在使用的标签页,但不会把它切到前台或关闭。
- **宿主、CLI 和 MCP 服务器**(`src/`):同一个可执行文件。由 Chrome 启动时作为原生消息宿主运行;由你或智能体运行时作为 CLI 或 MCP 服务器运行。

## 限制

- **调试提示栏**:Nabitab 操作标签页时,Chrome 顶部会显示调试提示栏。扩展无法隐藏它,最后一条命令 30 秒后会消失。
- **被遮挡的窗口**:如果没有使用推荐的 Chrome 参数,Chrome 不会处理完全被遮挡窗口的输入。此时 Nabitab 会改用 DOM 事件(`isTrusted: false`),并在结果中注明。
- **账号共享**:智能体的操作会直接记录在你的真实账号中(浏览记录、已读状态、推荐等)。
- **无法操作的页面**:`chrome://` 页面、Chrome 应用商店、其他扩展的页面以及封闭的 Shadow DOM。
- **本地访问**:以同一用户账户运行的程序,可以用 `~/.nabitab/sessions/`(Windows 上为 `%USERPROFILE%\.nabitab\sessions\`)中的令牌操作你已登录的 Chrome。
- **网站条款**:Instagram、X 等网站禁止未经授权的自动化。请把 Nabitab 用于人类速度的辅助操作,而不是批量操作。

## 文档(英语)

- [nabitab.set-up.cloud](https://nabitab.set-up.cloud): 网站
- [docs/reference.md](docs/reference.md):全部命令、选择器和 MCP 工具
- [skills/nabitab/SKILL.md](skills/nabitab/SKILL.md):智能体技能
- [bench/agent/README.md](bench/agent/README.md):智能体任务基准测试
- [bench/REPORT.md](bench/REPORT.md):命令级基准测试

## 许可证

MIT。随附的部分组件遵循各自的许可证,详见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。
