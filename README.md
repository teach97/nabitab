# Tabhand

**English** | [한국어](README.ko.md) | [日本語](README.ja.md) | [简体中文](README.zh-CN.md)

**A browser for AI agents that uses your real Chrome profile.**
Your agent works in its own Chrome window, signed in to the same accounts you are, with no new browser, no copied profile, and no re-login.

![Agent task benchmark](bench/agent/benchmark-agent.png)

A Claude agent completed 20 real web tasks, 3 times each, with one browser tool at a time. Tabhand was the fastest, the most successful, and the cheapest. See [bench/agent/README.md](bench/agent/README.md) for the method.

| Tool | Full success rate | Avg. time per task | Avg. cost per task |
|---|---|---|---|
| **Tabhand** | **100% (60/60)** | **9.8 s** | **$0.0018** |
| ego lite | 95.0% | 20.7 s | $0.0035 |
| Aside | 93.3% | 13.3 s | $0.0020 |
| playwright-cli | 75.0% | 17.2 s | $0.0020 |
| agent-browser | 75.0% | 20.9 s | $0.0037 |

## Why Tabhand

| Problem with other agent browsers | Tabhand |
|---|---|
| A fresh browser has none of your logins. You log in again, or copy cookies around. | Uses your live Chrome profile. If you are signed in to Instagram, X, or Gmail in Chrome, the agent is too, and it stays in sync. |
| Headless and automated browsers get blocked by Cloudflare, DataDome, PerimeterX, and Reddit. | Runs in real Chrome without `Runtime.enable`. Passed all 5 bot-protected sites in our tests, with 0 flags on bot.sannysoft.com. |
| Page snapshots are huge and burn tokens. | Compact snapshots: 1,147 characters for a Reddit thread, versus 5,573 (ego lite) and 14,038 (Aside). |
| The agent steals your mouse, keyboard, and focus. | Works in a separate window without taking focus. Agent tabs are muted. If you click into the agent's window, it stops acting and hands control to you. |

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

## Requirements

- Windows 10 or 11
- Google Chrome
- Rust (to build from source)

## Install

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

## Quick start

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

## Use with MCP

Run the same executable as an MCP server over stdio. For Claude Code:

```powershell
claude mcp add --scope user tabhand -- C:\Users\<you>\.tabhand\tabhand.exe mcp
```

The server provides 29 tools, including `navigate`, `snapshot`, `click`, `type`, `wait`, `screenshot`, `text`, `extract`, `collect`, `network`, `handoff`, and `batch`. Each MCP server process gets its own workspace window, so several agent sessions can use Tabhand at the same time without touching each other's tabs.

## Agent skill

[skills/tabhand/SKILL.md](skills/tabhand/SKILL.md) tells a Claude Code agent when to use Tabhand (tasks that need your Chrome logins) and the rules for handing control back to you and for writing on social sites. Install it:

```powershell
New-Item -ItemType Directory -Force "$env:USERPROFILE\.claude\skills\tabhand"; Copy-Item skills\tabhand\SKILL.md "$env:USERPROFILE\.claude\skills\tabhand\SKILL.md"
```

## Features

- **Targeting and auto-wait**: refs (`e12`), `text=`, `role=button[name="…"]`, `css=`, and `>> nth=N`. Clicks and typing wait until the element is visible, enabled, and still. Open Shadow DOM and cross-origin iframes work.
- **Real input**: clicks and keys are sent through CDP as trusted input (`isTrusted: true`), and rich editors such as Lexical, ProseMirror, and Draft.js are supported.
- **Forms and files**: `select`, `upload`, `drag`, `hover`, `dblclick`, downloads, and JavaScript dialogs.
- **Scraping**: `text` reads a page as text, `extract` pulls repeated items into JSON, and `collect` scrolls infinite feeds without duplicates. `net` reads XHR and fetch responses directly.
- **CAPTCHA detection**: after navigation, Tabhand reports reCAPTCHA, hCaptcha, Cloudflare, DataDome, PerimeterX, and Arkose screens and tells the agent to hand off to you. It never solves or bypasses them.
- **Account protection**: on Instagram, X, Facebook, and Threads, write actions are automatically spaced 1 to 3 seconds apart.
- **Workspaces and profiles**: `--space` gives each agent its own window. Multiple Chrome profiles are supported, and Tabhand refuses to guess when more than one is connected.
- **Debugging**: console and error logs, PDF export, element screenshots, a command history, and raw CDP.

The full reference (in Korean) is [docs/reference.ko.md](docs/reference.ko.md).

## Benchmarks

Command-level comparison with Playwright CLI, agent-browser, ego lite, and Aside. Details are in [bench/REPORT.md](bench/REPORT.md).

![Benchmark table](bench/benchmark-table.png)

![Overall pass rate vs. task time](bench/benchmark-chart.png)

![Feature comparison](bench/benchmark-features.png)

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
