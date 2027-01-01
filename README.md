<div align="center">

<img src="assets/banner.png" width="100%" alt="Nabitab">

# Nabitab

**Let your AI agents use the Chrome you're already signed in to.**

[![Chrome Web Store](https://img.shields.io/badge/Chrome%20Web%20Store-Add%20to%20Chrome-0f172a?style=for-the-badge&logo=googlechrome&logoColor=white)](https://chromewebstore.google.com/detail/hgkfdnhnmlhecnejdcbcmkpgolaklkif)
![Windows 10/11](https://img.shields.io/badge/Windows-10%20%7C%2011-0f172a?style=for-the-badge)
![macOS beta](https://img.shields.io/badge/macOS-beta-0f172a?style=for-the-badge&logo=apple&logoColor=white)
![Chrome MV3](https://img.shields.io/badge/Chrome-MV3%20extension-0f172a?style=for-the-badge&logo=googlechrome&logoColor=white)
![MCP](https://img.shields.io/badge/MCP-31%20tools-0f172a?style=for-the-badge)
![Rust](https://img.shields.io/badge/Rust-single%20binary-0f172a?style=for-the-badge&logo=rust&logoColor=white)
[![teach97/nabitab MCP server](https://glama.ai/mcp/servers/teach97/nabitab/badges/score.svg)](https://glama.ai/mcp/servers/teach97/nabitab)
[![Ko-fi](https://img.shields.io/badge/Ko--fi-Support-ff5e5b?style=for-the-badge&logo=kofi&logoColor=white)](https://ko-fi.com/setup_cloud)

**English** · [한국어](README.ko.md) · [日本語](README.ja.md) · [简体中文](README.zh-CN.md)

[Quick Start](#quick-start) · [Highlights](#highlights) · [Benchmarks](#benchmarks) · [Nabitab vs other agent browsers](#nabitab-vs-other-agent-browsers) · [How it works](#how-it-works) · [Limitations](#limitations) · [Docs](#docs)

<a href="https://nabitab.set-up.cloud/#video"><img src="assets/demo.webp" width="100%" alt="Nabitab demo: an agent opens a support ticket in its own Chrome window, asks before refunding the order, then sends the reply"></a>

[Watch it with sound (25 seconds)](https://nabitab.set-up.cloud/#video)

</div>

Nabitab is a browser for AI agents that runs on your real Chrome profile. Your agent works in its own Chrome window, signed in to the same accounts you are: no new browser, no copied profile, no re-login.

Most agent tools launch a separate browser. It is not signed in to your accounts, and sites like Reddit and G2 block the headless ones as bots. Nabitab takes the other route: a Chrome extension and a small Rust host let Claude Code, Codex, or any agent drive the Chrome you already use, from a CLI or an MCP server, without taking your mouse or focus.

![Agent task benchmark: Nabitab 100% success, 11.0 s and $0.0021 per task](bench/agent/benchmark-hero.png)

## Quick Start

### 1. Install

You need Google Chrome on Windows 10 or 11, or on macOS (beta).

**Extension:** [Nabitab on the Chrome Web Store](https://chromewebstore.google.com/detail/hgkfdnhnmlhecnejdcbcmkpgolaklkif). Add it to Chrome from there. The one-line installer below is still needed to set up the helper and connect your agents.

**One line (recommended).** Open a regular PowerShell window and paste:
```powershell
irm https://nabitab.set-up.cloud/install.ps1 | iex
```
It downloads the helper from the [latest release](https://github.com/teach97/nabitab/releases/latest), checks its SHA-256, registers it with Chrome, connects every AI agent it finds, and opens the extension's Chrome Web Store page. Click **Add to Chrome** there if you haven't added it yet, then restart your agent. You can read the script first at [site/install.ps1](site/install.ps1).

**macOS (beta).** Open Terminal and paste:
```sh
curl -fsSL https://nabitab.set-up.cloud/install.sh | sh
```
It does the same steps. The macOS helper is a universal binary (Apple silicon and Intel) built and smoke-tested in GitHub Actions, but it has not been tested on a real Mac yet. It is attached to every release. Script: [site/install.sh](site/install.sh).

Run it in a regular PowerShell window. In apps that virtualize the registry (such as the Claude desktop app), Chrome cannot see the registration.

**Or let your agent install it.** Paste this into Claude Code in a terminal, Codex, Gemini CLI, or any agent that can run commands:
```text
Install Nabitab for me (https://github.com/teach97/nabitab). It lets you use my signed-in Chrome.
1. On Windows, if you are running inside the Claude desktop app, do not run the installer yourself: Chrome cannot see a registration made from inside that app. Ask me to open a regular PowerShell window and run the command in step 2.
2. Otherwise run the installer. Windows (PowerShell): irm https://nabitab.set-up.cloud/install.ps1 | iex — macOS (Terminal): curl -fsSL https://nabitab.set-up.cloud/install.sh | sh
3. If the Nabitab extension is not in my Chrome yet, ask me to add it from the Chrome Web Store: https://chromewebstore.google.com/detail/hgkfdnhnmlhecnejdcbcmkpgolaklkif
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
   - **The flag is in your shortcut but still off?** Chrome only takes flags from its first launch. If something else started Chrome first (a link in another app, the Start menu), quit Chrome completely and open it from that shortcut. To check, open `chrome://version` and look for the flag under **Command Line**.

### 2. Connect your agent

Click the Nabitab icon in the Chrome toolbar, open **Settings → Agents**, and click **Connect** next to your agent. Nabitab registers its MCP server in that agent's config (backed up as `.nabitab.bak`), and installs the [agent skill](skills/nabitab/SKILL.md) too, keeping it up to date after Nabitab updates (every agent except the Claude Desktop chat, which only accepts skills uploaded in its settings). Supported: Claude Code, Claude Desktop, Codex (CLI, IDE extension, and app), Cursor, VS Code, Gemini CLI, Antigravity, and OpenCode. **Connect all** does every installed one at once. For any other agent, click **Copy prompt** and paste it into that agent: it connects itself and installs the skill. Restart the agent afterwards.

From the command line:

```powershell
nabitab agents                 # list agents and their status
nabitab connect claude-code    # or claude-desktop, codex, cursor, vscode, gemini, windsurf
```

**Claude Code inside WSL (Windows).** Install Nabitab on Windows as above. While WSL is running, Claude Code in it appears in the list as **Claude Code (WSL: Ubuntu)**; click **Connect**, or run `nabitab connect claude-code@Ubuntu`. To register it yourself, run this inside WSL:
```sh
claude mcp add nabitab -s user -- /mnt/c/Users/<your Windows name>/.nabitab/nabitab.exe mcp
```
The side chat still runs the Claude Code installed on Windows. Tools that take a file path need a Windows path (`wslpath -w <file>`).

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
| **Never steals your focus** | Works in a separate window without taking focus, and agent tabs are muted (you can turn this off in settings). A soft glow marks the agent window; press **Stop** on it to take over. |
| **Agent status pill** | Every agent window shows a translucent pill: a butterfly flaps its wings and a blue light runs around the edge while the agent works, and both turn gray when you press **Stop**. Drag it anywhere (double-click to reset). Under **Agent taking back control**, choose Automatic or Manual approval for when the agent wants the window back. |
| **Side chat** | Press **Alt+Shift+N**, right-click and choose **Open Nabitab chat**, or click **Chat** in the toolbar panel. A chat opens in Chrome's side panel and runs Claude Code or Codex on your computer with your own sign-in, so no API key is needed. Pick the model and effort, share the tab you are looking at, browse past chats, and stop at any time. By default the agent may use only Nabitab's browser tools. Opening a Claude Code session from history follows it live, including thinking and tool steps. A shared tab is read in place, including the part you are looking at, instead of being opened again in a new tab. Attach up to 5 images by pasting, dropping, or from the **+** menu. |
| **See what is finished** | Click the toolbar icon to see which windows are working, which are finished or idle, and which are waiting for you. Finished work shows a one-line result, and idle windows close with one click. |
| **Send pages to your agent** | Right-click any page, selected text, link, or image in your own tabs and choose **Send to Nabitab agent**. The agent reads it with `inbox`, or you can start a chat with those pages right from the panel. The toolbar icon counts unread items. To keep the agent out of your other tabs, turn off access to your tabs in Safety settings. |
| **Targeting and auto-wait** | Refs (`e12`), `text=`, `role=button[name="…"]`, `css=`, and `>> nth=N`. Clicks and typing wait until the element is visible, enabled, and still. Open Shadow DOM and cross-origin iframes work. |
| **Real input** | Clicks and keys go through CDP as trusted input (`isTrusted: true`). Rich editors such as Lexical, ProseMirror, and Draft.js work. |
| **Built-in scraping** | `text` reads a page as text, `extract` pulls repeated items into JSON, `collect` scrolls infinite feeds without duplicates, and `net` reads XHR and fetch responses, and `crawl` follows links across a site (logged-in pages included). |
| **CAPTCHA detection** | After navigation, reports reCAPTCHA, hCaptcha, Cloudflare, DataDome, PerimeterX, and Arkose screens and tells the agent to hand off to you. It never solves or bypasses them. |
| **Account protection** | On Instagram, X, Facebook, and Threads, write actions are spaced 1 to 3 seconds apart automatically. |
| **Sensitive actions and blocked sites** | **Sensitive actions** has three levels. Allow all clicks without asking. Partial (the default) asks you to allow or deny in the agent window before financial actions such as Pay, Buy, or Transfer and irreversible actions such as Delete. Off blocks sensitive buttons such as Send, Post, Pay, Delete, Follow, and Like entirely. Sites you add to **Blocked sites** can't be opened, read, or touched. **Nabitab settings access** asks you before the agent opens the panel or settings pages (allow, ask, or block). **Access to your tabs** lets the agent read and act on your own tabs by tab number, without bringing them to the front (on by default; can be blocked). **Use your open tabs first** (off by default) makes the agent look for the page in your open tabs, or use the tab you shared, before opening it in its own window. **Disconnect right after each command** (off by default) detaches the debugger as soon as a command ends, so Chrome's debugging notice goes away at once. The status pill and edge glow also hide 30 seconds after the last command. |
| **Toolbar panel and settings** | Click the icon for a translucent panel over the page you are viewing. See what each workspace is doing, including work on your own tabs, stop it there or stop everything at once, and change any setting (agents, safety, window, notifications, general) right in the panel. Send feedback from the panel too, optionally with your recent agent activity attached. Available in English, Korean, Japanese, and Chinese. |
| **Many agents at once** | Each MCP server process, or each `--space`, gets its own window, so agent sessions never touch each other's tabs. Multiple Chrome profiles are supported, and Nabitab refuses to guess when more than one is connected. |

Also: forms and files (`select`, `upload`, `drag`, `hover`, `dblclick`, downloads, JavaScript dialogs), console and error logs, PDF export, element screenshots, a command history, and raw CDP. The full reference is [docs/reference.md](docs/reference.md).

## Benchmarks

A Claude agent completed 20 real web tasks, 3 times each, with one browser tool at a time. Nabitab was the fastest, the most successful, and the cheapest.

| Tool | Full success rate | Avg. time per task | Avg. cost per task |
|---|---|---|---|
| **Nabitab** | **100% (60/60)** | **11.0 s** | **$0.0021** |
| Aside | 95.0% | 11.8 s | $0.0024 |
| ego lite\* | 93.3% | 15.3 s | $0.0025 |
| playwright-cli | 75.0% | 17.8 s | $0.0025 |
| agent-browser | 75.0% | 20.6 s | $0.0041 |

All rows are from the same run on 2026-12-20, except ego lite.

\* ego lite was re-measured on 2026-12-21 after fixing a permission setting in the benchmark that had blocked some of its commands; Nabitab, run alongside it that day, scored 100%, 10.1 s, and $0.0020 ([details](bench/agent/results/2026-12-21-ego-recheck/README.md)). The same setting also blocked some playwright-cli and agent-browser commands in that run; those two were not re-measured.

The tasks cover forms, iframes, Shadow DOM, dialogs, editors, uploads, public sites, bot-protected sites (Reddit, G2, nowsecure), and your own accounts on X, Instagram, and Gmail. Method and raw data: [bench/agent/README.md](bench/agent/README.md). A command-level comparison is further down, under [Command-level benchmark](#command-level-benchmark).

### Memory

Extra memory to open the same page (the Wikipedia article on Rust) on a PC where Chrome is already open:

| Tool | Extra memory | Why |
|---|---|---|
| **Nabitab** | **about 150 to 180 MB** | Adds a window to the Chrome you already run |
| Playwright CLI | 665 MB | Starts a second, headless browser |
| ego lite | about 720 MB | Starts a second browser |
| agent-browser | 979 MB | Starts a second, headless browser |
| Aside | about 1,100 MB | Starts a second browser |

- Nabitab's number is only the page and its host. The other tools' numbers include the page plus the whole browser they start for it.
- In a Chrome profile with many other extensions, Nabitab's page took about 240 to 280 MB, because those extensions also run on the page.
- ego lite and Aside are also meant to be used as your main browser. If you use one of them instead of Chrome, one more page costs about the same as with Nabitab (ego lite: about 210 MB), and starting that browser from scratch costs about the same as starting Chrome (about 700 MB).
- Nabitab, Chrome, and ego lite were measured on 2026-12-21, the others on 2026-12-15, all on Windows 11. Method: [bench/REPORT.md](bench/REPORT.md) section 7 and the [2026-12-21 recheck](bench/agent/results/2026-12-21-ego-recheck/README.md).

### Command-level benchmark

Command-level comparison with Playwright CLI, agent-browser, ego lite, and Aside. Details are in [bench/REPORT.md](bench/REPORT.md).

![Benchmark table](bench/benchmark-table.png)

![Overall pass rate vs. task time](bench/benchmark-chart.png)

To reproduce:

```powershell
node bench/run.mjs nabitab playwright agent-browser ego aside   # command-level benchmark
node bench/agent/run.mjs --reps 3                               # agent task benchmark
```

## Nabitab vs other agent browsers

![Feature comparison](bench/benchmark-features.png)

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

- **Extension** (`extension/`): opens a dedicated window for the agent and works in its tabs. With **Access to your tabs** allowed (the default), the agent can also read and act on one of your tabs by its tab number, without bringing it to the front or closing it.
- **Host, CLI, and MCP server** (`src/`): a single executable. Chrome starts it as a native messaging host; you or your agent run it as a CLI or an MCP server.

## Limitations

- **Debugging banner**: Chrome shows a "started debugging this browser" banner while Nabitab controls a tab. Extensions cannot hide it. It disappears 30 seconds after the last command.
- **Covered windows**: without the recommended Chrome flag, Chrome stops processing input in a fully covered window. Nabitab then falls back to DOM events (`isTrusted: false`) and says so in the result.
- **Shared account**: what the agent does is recorded on your real account (history, read receipts, recommendations).
- **Pages it cannot control**: `chrome://` pages, the Chrome Web Store, other extensions' pages, and closed Shadow DOM.
- **Local access**: any program running as your user account can use the token in `~/.nabitab/sessions/` (`%USERPROFILE%\.nabitab\sessions\` on Windows) to control your signed-in Chrome.
- **Site terms**: Instagram, X, and other sites prohibit unauthorized automation. Use Nabitab for human-paced assistance, not bulk actions.

## Docs

- [nabitab.set-up.cloud](https://nabitab.set-up.cloud): website
- [docs/reference.md](docs/reference.md): every command, selector, and MCP tool
- [skills/nabitab/SKILL.md](skills/nabitab/SKILL.md): the agent skill
- [bench/agent/README.md](bench/agent/README.md): agent task benchmark
- [bench/REPORT.md](bench/REPORT.md): command-level benchmark

## License

MIT. Some bundled components keep their own licenses; see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
