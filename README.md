<div align="center">

<img src="assets/icon/icon-128.png" width="96" height="96" alt="Tabhand">

# Tabhand

**Let your AI agents use the Chrome you're already signed in to.**

![Windows 10/11](https://img.shields.io/badge/Windows-10%20%7C%2011-0f172a?style=for-the-badge)
![Chrome MV3](https://img.shields.io/badge/Chrome-MV3%20extension-0f172a?style=for-the-badge&logo=googlechrome&logoColor=white)
![MCP](https://img.shields.io/badge/MCP-29%20tools-0f172a?style=for-the-badge)
![Rust](https://img.shields.io/badge/Rust-single%20binary-0f172a?style=for-the-badge&logo=rust&logoColor=white)

**English** · [한국어](README.ko.md) · [日本語](README.ja.md) · [简体中文](README.zh-CN.md)

</div>

Tabhand is a browser for AI agents that runs on your real Chrome profile. Your agent works in its own Chrome window, signed in to the same accounts you are: no new browser, no copied profile, no re-login.

Most agent tools launch a separate browser. It is not signed in to your accounts, and sites like Reddit and G2 block the headless ones as bots. Tabhand takes the other route: a Chrome extension and a small Rust host let Claude Code, Codex, or any agent drive the Chrome you already use, from a CLI or an MCP server, without taking your mouse or focus.

![Agent task benchmark: Tabhand 100% success, 9.8 s and $0.0018 per task](bench/agent/benchmark-hero.png)

## Benchmarks

A Claude agent completed 20 real web tasks, 3 times each, with one browser tool at a time. Tabhand was the fastest, the most successful, and the cheapest.

| Tool | Full success rate | Avg. time per task | Avg. cost per task |
|---|---|---|---|
| **Tabhand** | **100% (60/60)** | **9.8 s** | **$0.0018** |
| ego lite | 95.0% | 20.7 s | $0.0035 |
| Aside | 93.3% | 13.3 s | $0.0020 |
| playwright-cli | 75.0% | 17.2 s | $0.0020 |
| agent-browser | 75.0% | 20.9 s | $0.0037 |

The tasks cover forms, iframes, Shadow DOM, dialogs, editors, uploads, public sites, bot-protected sites (Reddit, G2, nowsecure), and your own accounts on X, Instagram, and Gmail. Method and raw data: [bench/agent/README.md](bench/agent/README.md). A command-level comparison is further down, under [More benchmarks](#more-benchmarks).

## Quick Start

### 1. Install

You need Windows 10 or 11, Google Chrome, and Rust (to build from source).

1. Build.
   ```powershell
   cargo build --release
   ```
2. Register the native messaging host. This copies the executable to `%USERPROFILE%\.tabhand\` and registers it under `HKCU\Software\Google\Chrome\NativeMessagingHosts\com.tabhand.host`.
   ```powershell
   .\target\release\tabhand.exe install
   ```
   Run this in a regular PowerShell window. In apps that virtualize the registry (such as the Claude desktop app), Chrome cannot see the registration.
3. In Chrome, open `chrome://extensions`, turn on Developer mode, click **Load unpacked**, and select the `extension` folder. The extension ID is fixed to `jebaojjmbohjmdpcikjiigmlkdbggjdf`.
4. Recommended: add `--disable-features=CalculateNativeWinOcclusion` to your Chrome shortcut and restart Chrome. Chrome then keeps rendering the agent window even when other windows cover it, so input and screenshots keep working.

### 2. Connect your agent

Run the same executable as an MCP server over stdio. For Claude Code:

```powershell
claude mcp add --scope user tabhand -- C:\Users\<you>\.tabhand\tabhand.exe mcp
```

Then add the agent skill. [skills/tabhand/SKILL.md](skills/tabhand/SKILL.md) tells the agent when to use Tabhand (tasks that need your Chrome logins), and the rules for handing control back to you and for writing on social sites.

```powershell
New-Item -ItemType Directory -Force "$env:USERPROFILE\.claude\skills\tabhand"; Copy-Item skills\tabhand\SKILL.md "$env:USERPROFILE\.claude\skills\tabhand\SKILL.md"
```

### 3. Try your first task

Ask your agent something that needs your login:

```
Use Tabhand to open my GitHub notifications and list the unread ones.
```

Or drive it yourself from the CLI:

```powershell
tabhand open instagram.com          # open a tab in the agent window
tabhand snap                        # list interactive elements with refs
tabhand click e5                    # click a ref
tabhand type e11 "search" --clear   # replace the field's contents
tabhand click 'role=button[name="Save"]'   # selectors wait for the element
tabhand text                        # read the page as Markdown-like text
tabhand shot css=main               # screenshot one element
tabhand handoff                     # bring the window forward for you
```

Run `tabhand help` for every command.

## Highlights

| Feature | What it does |
|---|---|
| **Your live Chrome logins** | Uses your Chrome profile as it is, in real time. If you are signed in to Instagram, X, or Gmail in Chrome, the agent is too, and it stays in sync. |
| **Gets past bot walls** | Runs in real Chrome without `Runtime.enable`. Passed all 5 bot-protected sites in our tests, with 0 flags on bot.sannysoft.com. |
| **Small snapshots, fewer tokens** | 1,147 characters for a Reddit thread, versus 5,573 (ego lite) and 14,038 (Aside). |
| **Never steals your focus** | Works in a separate window without taking focus, and agent tabs are muted. Click into the agent's window and it stops acting and hands control to you. |
| **Targeting and auto-wait** | Refs (`e12`), `text=`, `role=button[name="…"]`, `css=`, and `>> nth=N`. Clicks and typing wait until the element is visible, enabled, and still. Open Shadow DOM and cross-origin iframes work. |
| **Real input** | Clicks and keys go through CDP as trusted input (`isTrusted: true`). Rich editors such as Lexical, ProseMirror, and Draft.js work. |
| **Built-in scraping** | `text` reads a page as text, `extract` pulls repeated items into JSON, `collect` scrolls infinite feeds without duplicates, and `net` reads XHR and fetch responses. |
| **CAPTCHA detection** | After navigation, reports reCAPTCHA, hCaptcha, Cloudflare, DataDome, PerimeterX, and Arkose screens and tells the agent to hand off to you. It never solves or bypasses them. |
| **Account protection** | On Instagram, X, Facebook, and Threads, write actions are spaced 1 to 3 seconds apart automatically. |
| **Many agents at once** | Each MCP server process, or each `--space`, gets its own window, so agent sessions never touch each other's tabs. Multiple Chrome profiles are supported, and Tabhand refuses to guess when more than one is connected. |

Also: forms and files (`select`, `upload`, `drag`, `hover`, `dblclick`, downloads, JavaScript dialogs), console and error logs, PDF export, element screenshots, a command history, and raw CDP. The full reference is [docs/reference.md](docs/reference.md).

## Tabhand vs other agent browsers

![Feature comparison](bench/benchmark-features.png)

| | Tabhand | ego lite | Aside | Playwright CLI | agent-browser |
|---|:---:|:---:|:---:|:---:|:---:|
| Uses your live Chrome logins as-is | ✓ | — | — | △ | — |
| No new browser: your Chrome and extensions | ✓ | — | — | △ | — |
| Passes all 5 bot-protected sites | ✓ | — | — | — | — |
| Zero automation flags (sannysoft) | ✓ | ✓ | ✓ | — | — |
| Hand off to you and take back | ✓ | ✓ | ? | — | — |
| Smallest default snapshot | ✓ | — | — | — | — |

△ possible in a separate mode (Playwright MCP extension mode can attach to your Chrome; the default CLI launches a fresh browser). ? not confirmed in public docs.

## How it works

```
Agent ──CLI or MCP──▶ tabhand.exe (Rust, 127.0.0.1 random port + token)
                         │ Native messaging (stdin/stdout)
                         ▼
                   Tabhand extension (MV3, chrome.debugger)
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
node bench/run.mjs tabhand playwright agent-browser ego aside   # command-level benchmark
node bench/agent/run.mjs --reps 3                               # agent task benchmark
```

## Limitations

- **Debugging banner**: Chrome shows a "started debugging this browser" banner while Tabhand controls a tab. Extensions cannot hide it. It disappears 30 seconds after the last command.
- **Covered windows**: without the recommended Chrome flag, Chrome stops processing input in a fully covered window. Tabhand then falls back to DOM events (`isTrusted: false`) and says so in the result.
- **Shared account**: what the agent does is recorded on your real account (history, read receipts, recommendations).
- **Pages it cannot control**: `chrome://` pages, the Chrome Web Store, other extensions' pages, and closed Shadow DOM.
- **Local access**: any program running as your Windows user can use the token in `%USERPROFILE%\.tabhand\sessions\` to control your signed-in Chrome.
- **Site terms**: Instagram, X, and other sites prohibit unauthorized automation. Use Tabhand for human-paced assistance, not bulk actions.

## Docs

- [docs/reference.md](docs/reference.md): every command, selector, and MCP tool
- [skills/tabhand/SKILL.md](skills/tabhand/SKILL.md): the agent skill
- [bench/agent/README.md](bench/agent/README.md): agent task benchmark
- [bench/REPORT.md](bench/REPORT.md): command-level benchmark
