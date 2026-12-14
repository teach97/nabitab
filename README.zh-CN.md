# Tabhand

[English](README.md) | [한국어](README.ko.md) | [日本語](README.ja.md) | **简体中文**

**使用你真实 Chrome 配置文件的 AI 智能体浏览器。**
智能体在专属的 Chrome 窗口中工作,使用的就是你已登录的账号。无需新浏览器,无需复制配置文件,也无需重新登录。

![智能体任务基准测试](bench/agent/benchmark-agent.png)

Claude 智能体每次只使用一个浏览器工具,将 20 个真实网页任务各执行 3 次。Tabhand 速度最快、成功率最高、成本最低。测试方法见 [bench/agent/README.md](bench/agent/README.md)。

| 工具 | 完全成功率 | 每个任务平均时间 | 每个任务平均成本 |
|---|---|---|---|
| **Tabhand** | **100% (60/60)** | **9.8 秒** | **$0.0018** |
| ego lite | 95.0% | 20.7 秒 | $0.0035 |
| Aside | 93.3% | 13.3 秒 | $0.0020 |
| playwright-cli | 75.0% | 17.2 秒 | $0.0020 |
| agent-browser | 75.0% | 20.9 秒 | $0.0037 |

## 为什么选择 Tabhand

| 其他智能体浏览器的问题 | Tabhand |
|---|---|
| 新浏览器没有你的登录状态,需要重新登录或手动迁移 Cookie。 | 实时直接使用你的 Chrome 配置文件。只要你在 Chrome 中登录了 Instagram、X 或 Gmail,智能体也就处于登录状态,并始终保持同步。 |
| 无头浏览器和自动化浏览器会被 Cloudflare、DataDome、PerimeterX 和 Reddit 拦截。 | 在真实 Chrome 中运行,且不使用 `Runtime.enable`。在测试中通过了全部 5 个有机器人防护的网站,bot.sannysoft.com 检测项为 0。 |
| 页面快照很大,消耗大量 token。 | 快照很小:一个 Reddit 帖子只有 1,147 个字符(ego lite 为 5,573,Aside 为 14,038)。 |
| 智能体会抢占你的鼠标、键盘和焦点。 | 在独立窗口中工作,不抢占焦点,智能体标签页自动静音。你一点击智能体窗口,它就停止操作并把控制权交给你。 |

## 工作原理

```
智能体 ──CLI 或 MCP──▶ tabhand.exe (Rust, 127.0.0.1 随机端口 + 令牌)
                         │ 原生消息 (stdin/stdout)
                         ▼
                   Tabhand 扩展 (MV3, chrome.debugger)
                         │ CDP
                         ▼
             智能体专属 Chrome 窗口中的标签页 (你的配置文件)
```

- **扩展**(`extension/`):为智能体打开专属窗口,只操作该窗口中的标签页,不会触碰你正在使用的其他窗口。
- **宿主、CLI 和 MCP 服务器**(`src/`):同一个可执行文件。由 Chrome 启动时作为原生消息宿主运行;由你或智能体运行时作为 CLI 或 MCP 服务器运行。

## 系统要求

- Windows 10 或 11
- Google Chrome
- Rust(从源码构建时需要)

## 安装

1. 构建。
   ```powershell
   cargo build --release
   ```
2. 注册原生消息宿主。该命令会把可执行文件复制到 `%USERPROFILE%\.tabhand\`,并注册到 `HKCU\Software\Google\Chrome\NativeMessagingHosts\com.tabhand.host`。
   ```powershell
   .\target\release\tabhand.exe install
   ```
   请在普通 PowerShell 窗口中运行。在注册表被虚拟化的应用(例如 Claude 桌面应用)中运行时,Chrome 看不到注册信息。
3. 在 Chrome 中打开 `chrome://extensions`,开启开发者模式,点击 **加载已解压的扩展程序**,选择 `extension` 文件夹。扩展 ID 固定为 `jebaojjmbohjmdpcikjiigmlkdbggjdf`。
4. 推荐:在 Chrome 快捷方式中添加 `--disable-features=CalculateNativeWinOcclusion` 并重启 Chrome。这样即使智能体窗口被其他窗口遮挡,Chrome 也会继续渲染,输入和截图都能正常工作。

## 快速开始

```powershell
tabhand open instagram.com          # 在智能体窗口中打开标签页
tabhand snap                        # 列出可操作元素及其引用
tabhand click e5                    # 点击引用
tabhand type e11 "搜索词" --clear    # 替换输入框内容
tabhand click 'role=button[name="保存"]'   # 选择器会等待元素出现
tabhand text                        # 以接近 Markdown 的文本读取页面
tabhand shot css=main               # 只截取一个元素
tabhand handoff                     # 把窗口带到前台交给你
```

运行 `tabhand help` 查看全部命令。

## 通过 MCP 使用

将同一个可执行文件作为 stdio MCP 服务器运行。在 Claude Code 中这样注册:

```powershell
claude mcp add --scope user tabhand -- C:\Users\<用户名>\.tabhand\tabhand.exe mcp
```

提供 29 个工具,包括 `navigate`、`snapshot`、`click`、`type`、`wait`、`screenshot`、`text`、`extract`、`collect`、`network`、`handoff` 和 `batch`。每个 MCP 服务器进程都有自己的工作区窗口,因此多个智能体会话可以同时使用 Tabhand,互不干扰彼此的标签页。

## 智能体技能

[skills/tabhand/SKILL.md](skills/tabhand/SKILL.md) 告诉 Claude Code 智能体何时使用 Tabhand(需要你的 Chrome 登录状态的任务),以及把控制权交还给你、在社交网站上执行写入操作的规则。安装:

```powershell
New-Item -ItemType Directory -Force "$env:USERPROFILE\.claude\skills\tabhand"; Copy-Item skills\tabhand\SKILL.md "$env:USERPROFILE\.claude\skills\tabhand\SKILL.md"
```

## 功能

- **目标定位与自动等待**:支持引用(`e12`)、`text=`、`role=button[name="…"]`、`css=` 和 `>> nth=N`。点击和输入会等待元素可见、可用且静止。支持开放的 Shadow DOM 和跨源 iframe。
- **真实输入**:点击和按键通过 CDP 作为可信输入(`isTrusted: true`)发送,并支持 Lexical、ProseMirror、Draft.js 等富文本编辑器。
- **表单与文件**:`select`、`upload`、`drag`、`hover`、`dblclick`、下载以及 JavaScript 对话框。
- **数据抓取**:`text` 以文本读取页面,`extract` 把重复项提取为 JSON,`collect` 无重复地滚动采集无限滚动信息流。`net` 直接读取 XHR 和 fetch 响应。
- **验证码检测**:页面跳转后,会报告 reCAPTCHA、hCaptcha、Cloudflare、DataDome、PerimeterX 和 Arkose 页面,并提示智能体把控制权交给你。它不会破解或绕过验证码。
- **账号保护**:在 Instagram、X、Facebook 和 Threads 上,写入操作之间会自动间隔 1 到 3 秒。
- **工作区与配置文件**:`--space` 为每个智能体提供专属窗口。支持多个 Chrome 配置文件,连接了多个时不会猜测,而是要求明确指定。
- **调试**:控制台与错误日志、PDF 导出、元素截图、命令历史以及原始 CDP。

完整说明(韩语)见 [docs/reference.ko.md](docs/reference.ko.md)。

## 基准测试

与 Playwright CLI、agent-browser、ego lite 和 Aside 的命令级对比结果。详情见 [bench/REPORT.md](bench/REPORT.md)。

![基准测试表](bench/benchmark-table.png)

![综合通过率与任务时间](bench/benchmark-chart.png)

![功能对比](bench/benchmark-features.png)

重新运行:

```powershell
node bench/run.mjs tabhand playwright agent-browser ego aside   # 命令级基准测试
node bench/agent/run.mjs --reps 3                               # 智能体任务基准测试
```

## 限制

- **调试提示栏**:Tabhand 操作标签页时,Chrome 顶部会显示调试提示栏。扩展无法隐藏它,最后一条命令 30 秒后会消失。
- **被遮挡的窗口**:如果没有使用推荐的 Chrome 参数,Chrome 不会处理完全被遮挡窗口的输入。此时 Tabhand 会改用 DOM 事件(`isTrusted: false`),并在结果中注明。
- **账号共享**:智能体的操作会直接记录在你的真实账号中(浏览记录、已读状态、推荐等)。
- **无法操作的页面**:`chrome://` 页面、Chrome 应用商店、其他扩展的页面以及封闭的 Shadow DOM。
- **本地访问**:以同一 Windows 用户身份运行的程序,可以用 `%USERPROFILE%\.tabhand\sessions\` 中的令牌操作你已登录的 Chrome。
- **网站条款**:Instagram、X 等网站禁止未经授权的自动化。请把 Tabhand 用于人类速度的辅助操作,而不是批量操作。
