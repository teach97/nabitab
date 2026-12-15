<div align="center">

<img src="assets/banner.png" width="100%" alt="Nabitab">

# Nabitab

**Let your AI agents use the Chrome you're already signed in to.**

![Windows 10/11](https://img.shields.io/badge/Windows-10%20%7C%2011-0f172a?style=for-the-badge)
![macOS beta](https://img.shields.io/badge/macOS-beta-0f172a?style=for-the-badge&logo=apple&logoColor=white)
![Chrome MV3](https://img.shields.io/badge/Chrome-MV3%20extension-0f172a?style=for-the-badge&logo=googlechrome&logoColor=white)
![MCP](https://img.shields.io/badge/MCP-29%20tools-0f172a?style=for-the-badge)
![Rust](https://img.shields.io/badge/Rust-single%20binary-0f172a?style=for-the-badge&logo=rust&logoColor=white)

**English** · [한국어](README.ko.md) · [日本語](README.ja.md) · [简体中文](README.zh-CN.md)

<a href="https://nabitab.set-up.cloud/#film"><img src="assets/demo/demo-en.webp" width="100%" alt="Nabitab demo"></a>

<sub>An agent fills a form in its own window, you press Stop to take over, then the side chat summarizes the page you are reading. <a href="https://nabitab.set-up.cloud/#film">Watch in HD</a></sub>

</div>

Nabitab is a browser for AI agents that runs on your real Chrome profile. Your agent works in its own Chrome window, signed in to the same accounts you are: no new browser, no copied profile, no re-login.

Most agent tools launch a separate browser. It is not signed in to your accounts, and sites like Reddit and G2 block the headless ones as bots. Nabitab takes the other route: a Chrome extension and a small Rust host let Claude Code, Codex, or any agent drive the Chrome you already use, from a CLI or an MCP server, without taking your mouse or focus.

![Agent task benchmark: Nabitab 100% success, 9.8 s and $0.0018 per task](bench/agent/benchmark-hero.png)

## Benchmarks

A Claude agent completed 20 real web tasks, 3 times each, with one browser tool at a time. Nabitab was the fastest, the most successful, and the cheapest.

| Tool | Full success rate | Avg. time per task | Avg. cost per task |
|---|---|---|---|
| **Nabitab** | **100% (60/60)** | **9.8 s** | **$0.0018** |
| ego lite | 95.0% | 20.7 s | $0.0035 |
| Aside | 93.3% | 13.3 s | $0.0020 |
| playwright-cli | 75.0% | 17.2 s | $0.0020 |
| agent-browser | 75.0% | 20.9 s | $0.0037 |

The tasks cover forms, iframes, Shadow DOM, dialogs, editors, uploads, public sites, bot-protected sites (Reddit, G2, nowsecure), and your own accounts on X, Instagram, and Gmail. Method and raw data: [bench/agent/README.md](bench/agent/README.md). A command-level comparison is further down, under [More benchmarks](#more-benchmarks).

### Memory

Extra memory to open the same page (the Wikipedia article on Rust), with no browser extensions. Nabitab adds one tab to the Chrome you already run; the other tools start a whole browser.

| Tool | Extra memory | vs. Nabitab |
|---|---|---|
| **Nabitab** | **about 160 MB** | **1×** |
| Playwright CLI | 665 MB | 4.2× |
| ego lite | 761 to 780 MB | 4.8× |
| agent-browser | 979 MB | 6.1× |
| Aside | about 1,100 MB | 6.9× |

With their usual profiles and extensions, ego and Aside used about 1,740 MB and 2,040 MB. Method: [bench/REPORT.md](bench/REPORT.md), section 7.

## Quick Start

### 1. Install

You need Google Chrome on Windows 10 or 11, or on macOS (beta).

**Extension:** [Nabitab on the Chrome Web Store](https://chromewebstore.google.com/detail/hgkfdnhnmlhecnejdcbcmkpgolaklkif). The listing is under review, so the link opens once it is approved. Until then, the one-line installer below unpacks the extension for you.

**One line (recommended).** Open a regular PowerShell window and paste:
```powershell
irm https://nabitab.set-up.cloud/install.ps1 | iex
```
It downloads the helper from the [latest release](https://github.com/teach97/nabitab/releases/latest), checks its SHA-256, registers it with Chrome, connects every AI agent it finds, and unpacks the extension to `%USERPROFILE%\.nabitab\extension`. Then, in Chrome, open `chrome://extensions`, turn on Developer mode, click **Load unpacked**, and pick that folder (its path is already on your clipboard). Restart your agent. You can read the script first at [site/install.ps1](site/install.ps1).

**macOS (beta).** Open Terminal and paste:
```sh
curl -fsSL https://nabitab.set-up.cloud/install.sh | sh
```
It does the same steps and unpacks the extension to `~/.nabitab/extension`. The macOS helper is a universal binary (Apple silicon and Intel) built and smoke-tested in GitHub Actions, but it has not been tested on a real Mac yet. It is attached to releases starting with the next one. Script: [site/install.sh](site/install.sh).

Run it in a regular PowerShell window. In apps that virtualize the registry (such as the Claude desktop app), Chrome cannot see the registration.

**Or let your agent install it.** Paste this into Claude Code in a terminal, Codex, Gemini CLI, or any agent that can run commands:
```text
Install Nabitab for me (https://github.com/teach97/nabitab). It lets you use my signed-in Chrome.
1. On Windows, if you are running inside the Claude desktop app, do not run the installer yourself: Chrome cannot see a registration made from inside that app. Ask me to open a regular PowerShell window and run the command in step 2.
2. Otherwise run the installer. Windows (PowerShell): irm https://nabitab.set-up.cloud/install.ps1 | iex — macOS (Terminal): curl -fsSL https://nabitab.set-up.cloud/install.sh | sh
3. Tell me the extension folder it printed and how to load it: open chrome://extensions, turn on Developer mode, click Load unpacked, and pick that folder.
4. Remind me to restart you so the Nabitab tools appear.
```

**Or build from source** (needs Rust):

1. Build.
   ```powershell
   cargo build --release
   ```
2. Register the native messaging host. This copies the executable to `%USERPROFILE%\.nabitab\` and registers it under `HKCU\Software\Google\Chrome\NativeMessagingHosts\com.nabitab.host`.
   ```powershell
   .\target\release\nabitab.exe install
   ```
   Run this in a regular PowerShell window. In apps that virtualize the registry (such as the Claude desktop app), Chrome cannot see the registration.
3. In Chrome, open `chrome://extensions`, turn on Developer mode, click **Load unpacked**, and select the `extension` folder. The extension ID is fixed to `jebaojjmbohjmdpcikjiigmlkdbggjdf`.
4. Recommended: add `--disable-features=CalculateNativeWinOcclusion` to your Chrome shortcut and restart Chrome. Chrome then keeps rendering the agent window even when other windows cover it, so input and screenshots keep working.

### 2. Connect your agent

Click the Nabitab icon in the Chrome toolbar, open **Settings → Agents**, and click **Connect** next to your agent. Nabitab registers its MCP server in that agent's config (backed up as `.nabitab.bak`), and installs the [agent skill](skills/nabitab/SKILL.md) too (every agent except the Claude Desktop chat, which only accepts skills uploaded in its settings). Supported: Claude Code, Claude Desktop, Codex (CLI, IDE extension, and app), Cursor, VS Code, Gemini CLI, Antigravity, and OpenCode. **Connect all** does every installed one at once. For any other agent, click **Copy prompt** and paste it into that agent: it connects itself and installs the skill. Restart the agent afterwards.

From the command line:

```powershell
nabitab agents                 # list agents and their status
nabitab connect claude-code    # or claude-desktop, codex, cursor, vscode, gemini, windsurf
```

### 3. Try your first task

Ask your agent something that needs your login:

```
Use Nabitab to open my GitHub notifications and list the unread ones.
```

Or drive it yourself from the CLI:

```powershell
nabitab open instagram.com          # open a tab in the agent window
nabitab snap                        # list interactive elements with refs
nabitab click e5                    # click a ref
nabitab type e11 "search" --clear   # replace the field's contents
nabitab click 'role=button[name="Save"]'   # selectors wait for the element
nabitab text                        # read the page as Markdown-like text
nabitab shot css=main               # screenshot one element
nabitab handoff                     # bring the window forward for you
```

Run `nabitab help` for every command.

## Highlights

| Feature | What it does |
|---|---|
| **Your live Chrome logins** | Uses your Chrome profile as it is, in real time. If you are signed in to Instagram, X, or Gmail in Chrome, the agent is too, and it stays in sync. |
| **Gets past bot walls** | Runs in real Chrome without `Runtime.enable`. Passed all 5 bot-protected sites in our tests, with 0 flags on bot.sannysoft.com. |
| **Small snapshots, fewer tokens** | 1,147 characters for a Reddit thread, versus 6,281 (ego lite) and 14,020 (Aside). |
| **Never steals your focus** | Works in a separate window without taking focus, and agent tabs are muted. A soft glow marks the agent window; press **Stop** on it to take over. |
| **Agent status pill** | Every agent window shows a translucent pill: a butterfly flaps its wings and a blue light runs around the edge while the agent works, and both turn gray when you press **Stop**. Drag it anywhere (double-click to reset). Under **Agent taking back control**, choose Automatic or Manual approval for when the agent wants the window back. |
| **Side chat** | Press **Alt+Shift+N**, right-click and choose **Open Nabitab chat**, or click **Chat** in the toolbar panel. A chat opens in Chrome's side panel and runs Claude Code or Codex on your computer with your own sign-in, so no API key is needed. Pick the model and effort, share the tab you are looking at, browse past chats, and stop at any time. By default the agent may use only Nabitab's browser tools. Opening a Claude Code session from history follows it live, including thinking and tool steps. |
| **Send pages to your agent** | Right-click any page, selected text, link, or image in your own tabs and choose **Send to Nabitab agent**. The agent reads it with `inbox`, and the toolbar icon counts unread items. The agent still can't see your other tabs. |
| **Targeting and auto-wait** | Refs (`e12`), `text=`, `role=button[name="…"]`, `css=`, and `>> nth=N`. Clicks and typing wait until the element is visible, enabled, and still. Open Shadow DOM and cross-origin iframes work. |
| **Real input** | Clicks and keys go through CDP as trusted input (`isTrusted: true`). Rich editors such as Lexical, ProseMirror, and Draft.js work. |
| **Built-in scraping** | `text` reads a page as text, `extract` pulls repeated items into JSON, `collect` scrolls infinite feeds without duplicates, and `net` reads XHR and fetch responses, and `crawl` follows links across a site (logged-in pages included). |
| **CAPTCHA detection** | After navigation, reports reCAPTCHA, hCaptcha, Cloudflare, DataDome, PerimeterX, and Arkose screens and tells the agent to hand off to you. It never solves or bypasses them. |
| **Account protection** | On Instagram, X, Facebook, and Threads, write actions are spaced 1 to 3 seconds apart automatically. |
| **Approval and blocked sites** | Before the agent clicks Send, Post, Pay, Delete, Follow, or Like on social sites (or on every site, if you choose), the agent window asks you to allow or deny. Sites you add to **Blocked sites** can't be opened, read, or touched. |
| **Toolbar panel and settings** | Click the icon for a translucent panel over the page you are viewing. See what each workspace is doing, stop everything at once, and change any setting (agents, safety, window, notifications, log) right in the panel. Available in English, Korean, Japanese, and Chinese. |
| **Many agents at once** | Each MCP server process, or each `--space`, gets its own window, so agent sessions never touch each other's tabs. Multiple Chrome profiles are supported, and Nabitab refuses to guess when more than one is connected. |

Also: forms and files (`select`, `upload`, `drag`, `hover`, `dblclick`, downloads, JavaScript dialogs), console and error logs, PDF export, element screenshots, a command history, and raw CDP. The full reference is [docs/reference.md](docs/reference.md).

## Nabitab vs other agent browsers

![Feature comparison](bench/benchmark-features.png)

| | Nabitab | ego lite | Aside | Playwright CLI | agent-browser |
|---|:---:|:---:|:---:|:---:|:---:|
| Uses your live Chrome logins as-is | ✓ | ❌ | ❌ | △ | ❌ |
| No new browser: your Chrome and extensions | ✓ | ❌ | ❌ | △ | ❌ |
| Passes all 5 bot-protected sites | ✓ | ✓ | ✓ | ❌ | ❌ |
| Zero automation flags (sannysoft) | ✓ | ✓ | ✓ | ❌ | ❌ |
| Hand off to you and take back | ✓ | ✓ | ? | ❌ | ❌ |
| Smallest default snapshot | ✓ | ❌ | ❌ | ❌ | ❌ |

△ possible in a separate mode (Playwright MCP extension mode can attach to your Chrome; the default CLI launches a fresh browser). ? not confirmed in public docs.

## How it works

```
Agent ──CLI or MCP──▶ nabitab.exe (Rust, 127.0.0.1 random port + token)
                         │ Native messaging (stdin/stdout)
                         ▼
                   Nabitab extension (MV3, chrome.debugger)
                         │ CDP
                         ▼
             Tabs in the agent's own Chrome window (your profile)
```

- **Extension** (`extension/`): opens a dedicated window for the agent and only touches tabs in that window. Your other windows are left alone.
- **Host, CLI, and MCP server** (`src/`): a single executable. Chrome starts it as a native messaging host; you or your agent run it as a CLI or an MCP server.

## More benchmarks

Command-level comparison with Playwright CLI, agent-browser, ego lite, and Aside. Details are in [bench/REPORT.md](bench/REPORT.md).

![Benchmark table](bench/benchmark-table.png)

![Overall pass rate vs. task time](bench/benchmark-chart.png)

To reproduce:

```powershell
node bench/run.mjs nabitab playwright agent-browser ego aside   # command-level benchmark
node bench/agent/run.mjs --reps 3                               # agent task benchmark
```

## Limitations

- **Debugging banner**: Chrome shows a "started debugging this browser" banner while Nabitab controls a tab. Extensions cannot hide it. It disappears 30 seconds after the last command.
- **Covered windows**: without the recommended Chrome flag, Chrome stops processing input in a fully covered window. Nabitab then falls back to DOM events (`isTrusted: false`) and says so in the result.
- **Shared account**: what the agent does is recorded on your real account (history, read receipts, recommendations).
- **Pages it cannot control**: `chrome://` pages, the Chrome Web Store, other extensions' pages, and closed Shadow DOM.
- **Local access**: any program running as your user account can use the token in `~/.nabitab/sessions/` (`%USERPROFILE%\.nabitab\sessions\` on Windows) to control your signed-in Chrome.
- **Site terms**: Instagram, X, and other sites prohibit unauthorized automation. Use Nabitab for human-paced assistance, not bulk actions.

## Docs

- [docs/reference.md](docs/reference.md): every command, selector, and MCP tool
- [skills/nabitab/SKILL.md](skills/nabitab/SKILL.md): the agent skill
- [bench/agent/README.md](bench/agent/README.md): agent task benchmark
- [bench/REPORT.md](bench/REPORT.md): command-level benchmark

## License

MIT. Some bundled components keep their own licenses; see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
