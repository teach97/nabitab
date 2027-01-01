# Nabitab reference

**English** | [한국어](reference.ko.md)

Commands, behavior, and limitations in detail. For an introduction and a short install guide, see the [README](../README.md).

> Command output and error messages follow the extension's display language (Settings > General > Language: English, Korean, Japanese, or Chinese; the browser language by default). `NABITAB_LANG=en|ko|ja|zh` sets the language of messages that the CLI or MCP server writes itself (help, connection errors), for example before the extension has connected; results from the browser still follow the extension setting. MCP tool descriptions are always in English. The examples below are in English.

## Architecture

```
Agent ──CLI or MCP──▶ nabitab.exe (Rust, 127.0.0.1 random port + token)
                         │ Native messaging (stdin/stdout)
                         ▼
                   Nabitab extension (MV3, chrome.debugger)
                         │ CDP
                         ▼
             Tabs in the agent's own Chrome window (your profile)
```

- **Extension** (`extension/`): creates the agent window and only controls tabs in that window. Tabs in your other windows are never touched.
- **Host and CLI** (`src/main.rs`): one executable. When Chrome starts it, it runs as the native messaging host; when you run it, it acts as the CLI.

## How it differs

| | Playwright | ego lite | Nabitab |
|---|---|---|---|
| Profile | New empty profile | ego's own profile | Your Chrome profile as-is |
| Chrome logins | Not available | Log in again inside ego | Used as-is, always in sync |
| Agent isolation | Separate browser | Task spaces | One window per workspace (placed on another monitor), one workspace per MCP session |
| CDP fingerprint | Uses `Runtime.enable` | Not checked | No `Runtime.enable`; snapshots run in an isolated world |
| Input | Real input | Real input | Real input (`isTrusted: true`); falls back to DOM events when the window is covered, and says so |

## Install

1. Build.
   ```powershell
   cargo build --release
   ```
2. Register the host. This copies the executable to `%USERPROFILE%\.nabitab\` and registers `HKCU\Software\Google\Chrome\NativeMessagingHosts\com.nabitab.host`.
   ```powershell
   .\target\release\nabitab.exe install
   ```
   In environments that virtualize the registry, such as the Claude desktop app, Chrome cannot see the registration. Run it from a regular PowerShell window.
3. In Chrome, open `chrome://extensions`, turn on Developer mode, click **Load unpacked**, and select the `extension` folder. The extension ID is fixed to `jebaojjmbohjmdpcikjiigmlkdbggjdf`.

## Usage

```
nabitab open instagram.com     # open in a new tab in the agent window
nabitab snap                   # print interactive elements and refs
nabitab click e5               # click a ref
nabitab type e11 "query" --clear   # clear everything, then type (rich editors included)
nabitab press Enter
nabitab click 'role=button[name="Save"]'      # click by selector (waits until it appears)
nabitab wait 'text=Done' --timeout 8000
nabitab dialog accept                        # handle alert, confirm, prompt
nabitab shot                   # print the screenshot path
nabitab shot css=main          # capture one element
nabitab pdf                    # save the current tab as PDF
nabitab history                # commands Nabitab received
nabitab handoff                # bring the agent window forward and hand it to you
```

Run `nabitab help` for every command. After editing the extension, reload it with `nabitab reload`. Agent windows survive the reload.

### Targets and auto-wait

| Form | Meaning |
|---|---|
| `e12` | A ref from `snap` |
| `x,y` | Top-level screen coordinates |
| `text=words` / `text="words"` | Find by visible text (partial / exact match), innermost element |
| `role=button[name="Name"]` / `[name*="part"]` | Find by role and accessible name |
| `css=selector` | CSS selector (reaches into open Shadow DOM) |
| `… >> nth=N` | The Nth of several matches (from 0; -1 is the last) |

- The top-level document is searched first, then iframes. If several elements match, the command fails and lists the candidates. If matches span several iframes, use refs from `snap`.
- `click` and `type` wait until the target exists, is visible, is enabled, and has stopped moving (default 5 seconds, `--timeout`). Movement is checked against the next frame only while the element or an ancestor has a running CSS animation or transition (inside iframes, always after 50 ms). If another element covers the target, Nabitab waits up to 2 seconds, then clicks with a warning.
- CAPTCHA and bot-check detection: after `open`, `go`, `back`, `forward`, `refresh`, and after a click or Enter changes the page, Nabitab looks for visible reCAPTCHA, hCaptcha, Cloudflare Turnstile or challenge pages, DataDome, PerimeterX, and Arkose, and appends `⚠ Verification page (kind). Do not solve or bypass it; hand it to the user with handoff …` to the result. `snap` adds a `captcha: kind` line at the top, including widgets that appeared later after a click. Cloudflare's "Just a moment" page usually clears by itself, so Nabitab waits up to 10 seconds before reporting it. Nabitab never solves or bypasses a challenge, and invisible badges such as reCAPTCHA v3 are not counted.
- When the target of `type` or `paste` is a text field (input, textarea, or editable element), Nabitab focuses it and puts the caret at the end instead of clicking it. Clicking a form field makes Chrome's autofill prepare suggestions, which delays input handling for about 200 ms. Text is still inserted as real input (`Input.insertText`). Other targets are clicked.
- When `click` or `press` starts a navigation, Nabitab waits for it to finish (up to 5 seconds) and appends the new page to the result (`페이지가 바뀌었습니다: [tab] title — url`, "the page changed"). For links, submit buttons, and Enter, it also catches navigations that start a moment later, as form submissions do. So `snap` or `back` right after a click never sees the old page.
- `wait` waits for a time (ms), text, a selector, `url=part of URL`, or `js=expression` (until it is truthy in the page; Promises allowed). `--gone` waits for the opposite. Example: `wait 'js=window.app?.ready === true'`
- `open`, `go`, `back`, `forward`, and `refresh` wait until navigation finishes (the tab's complete event) and print the current page as `[tab] title — url`. `open` and `go` omit the URL when you arrived exactly where you asked (it is printed after a redirect).

### Shadow DOM and iframes

`snap` includes elements in open Shadow DOM and in visible iframes. Cross-origin iframes (separate processes) are read and controlled by attaching CDP sessions automatically. Clicks inside an iframe are sent as real input at top-level coordinates that include the iframe's position.

```
[e12] button "Shadow button"
[iframe] http://localhost:8765/frame.html
  [e15] textbox "Frame input"
  [e16] button "Frame button"
```

### Dialogs

When an alert, confirm, or prompt opens, the command that was running returns `A dialog opened. confirm "…"`. While a dialog is open, commands that touch the page return this notice immediately instead of waiting. Answer with `dialog accept [text]` or `dialog dismiss`. Tabs with an open dialog are excluded from automatic debugger detach.

### Mouse, forms, and files

| Command | Behavior |
|---|---|
| `dblclick <target>` · `hover <target>` | Double-click, or move the mouse over only. Same auto-wait, iframe coordinates, and covered-window fallback as `click`. |
| `drag <source> <target>` | For HTML5 drag and drop (`draggable`), Chrome's intercepted drag data is delivered at the drop point. Pointer-event drags are done with mouse moves. |
| `select <target> <value...>` | Pick options in a `<select>` by value, visible label, or `#index` (from 0). Pass several for `multiple`. Use `click` for custom dropdowns. |
| `upload <target> <file...>` | Sets files on a file input directly (even if hidden). For a button that opens a file chooser, the chooser is intercepted. The CLI makes paths absolute and checks that the files exist. |
| `mouse move\|down\|up x,y [--button left\|right\|middle]` · `mouse wheel x,y [dy] [dx]` | Step-by-step mouse control (press and drag, right button, wheel at a point). A pressed button is carried on moves until `up`. If the window is covered, Chrome drops the input, so this reports an error. |
| `key down\|up <key>` | Hold or release a key. While a modifier (Shift, Control, Alt, Meta) is held, `click`, `press`, and `mouse` carry it (for example Shift+click to select a range). |
| `task start <name>` · `task done [result]` | Shows the user what you are doing in their panel, and marks it finished with a one-line result, so an open window no longer looks like unfinished work. The finished mark goes away by itself when work continues in the same workspace. |
| `inbox [all\|clear]` | Reads what the user sent from their own tabs with right-click > **Send to Nabitab agent**: a whole page (address, title, body text up to 20,000 characters), selected text, a link, or an image. By default it returns only new items and marks them read; `all` returns everything kept (the last 50), `clear` empties it. Each send shows a short confirmation at the top of the page (or a notification on pages Chrome won't let extensions touch, such as the Web Store, where only the address and title are sent), the toolbar icon shows the number of unread items, and the toolbar panel lists the last five under **Sent to agent** (blue dot: waiting, gray: read by the agent), each with a remove button. The agent still cannot see the user's other tabs. |
| `downloads [--wait]` | Lists files downloaded in agent tabs with their paths. `--wait` waits up to 3 seconds for a start and up to 30 seconds for completion. |

Downloads from agent tabs are saved in a **`nabitab` folder inside Chrome's default download folder** so they do not mix with your files. Chrome does not let extensions choose paths outside the default download folder (`Page.setDownloadBehavior` is a browser-level command and is refused for extensions). Chrome shows them in the download bar as usual.

### Scraping

| Command | Behavior |
|---|---|
| `text [target] [--max N]` | Reads the content (`main` if no target, else `body`) as Markdown-like text: headings as `#`, lists as `-`, links as `[text](url)`, tables with `\|`. Off-screen content is included; hidden elements and, without a target, `nav` and `footer` are skipped. Default limit 20,000 characters. |
| `extract <item> [name=sub-CSS[@attr]...] [--limit N]` | For each element matching the item selector, extracts the fields and returns a JSON list (default 100). `@attr` reads an attribute (`href` and `src` as absolute URLs); `@attr` alone reads the item's own attribute; with no fields you get the item's text and first link. |
| `collect <item> [fields...] [--limit N] [--scrolls N]` | Scrolls down 90% of the viewport at a time and collects the same fields (default 50 items, 10 scrolls). Each item is added once. When the list changes after a scroll it moves on immediately; at the end of the document it waits up to 3 seconds for the next batch and stops if nothing new arrives. Virtualized lists (feeds that only render visible items) are collected in small steps so nothing is skipped. On sites with pacing rules, 40% of the pacing interval is applied only near the end of the document (two screens or less left), where the next batch can load. |
| `crawl <url> [--depth N] [--limit N] [--max N] [--match pattern] [--timeout ms]` | Follows links on the same host, breadth first, and reads each page's title and text (default depth 2, 20 pages up to 200, 3,000 characters per page, 120 seconds). Uses your logged-in Chrome, so it reaches pages public crawlers can't. `--match` keeps only URLs that contain the text, or match `/regex/`. It skips download links and file URLs (images, PDF, archives), waits for client-rendered links to appear, stops at a CAPTCHA or sign-in challenge, at a blocked site, or when you press Stop, and applies the pacing interval between pages on sites with pacing rules. Returns `{ count, left, seconds, note?, pages: [{ url, title, depth, text }] }`. |

Examples:

```powershell
nabitab extract "css=article[data-testid=tweet]" body="[data-testid=tweetText]" url="a[href*='/status/']@href"
nabitab collect "css=main a[href*='/p/']" url=@href caption=img@alt --limit 30
```

**Covered windows**: when the agent window is completely covered by other windows, Chrome stops rendering it. `scroll` events, `requestAnimationFrame`, and `IntersectionObserver` all stop, so infinite scroll cannot load new items. `collect` dispatches `scroll` events itself after scrolling, so lists driven by scroll events are collected fully, but feeds that depend on rendering, such as X, yield only a few items (the result says so). CDP screencasting (`Page.startScreencast`) does not resume rendering either.

**Recommended setting**: launch Chrome with `--disable-features=CalculateNativeWinOcclusion` to turn off Windows occlusion detection, so a covered agent window keeps rendering. Then infinite-scroll scraping works, input in a covered window uses real input (`isTrusted: true`) instead of the DOM fallback, and screenshots work. Add the flag after the target of your Chrome shortcuts (for example the per-profile taskbar shortcuts), quit Chrome completely, and start it again. Chrome only uses the flags of its first launch, so it does not apply if Chrome was started first from a path without the flag (the Start menu, a link in another app). Covered Chrome windows keep rendering, so CPU use goes up slightly.

Instagram's and X's terms prohibit unauthorized automated collection. Keep it to personal use.

### Console and error logs

```
nabitab log start                # record browser messages (network failures, CSP, deprecations, ...)
nabitab log start --console      # also console.* output and uncaught exceptions (uses Runtime.enable)
nabitab log list error           # errors only (warning = errors and warnings), --limit N (default 50)
nabitab log clear | log stop
```

- `--console` uses `Runtime.enable`, which sites can detect as automation. Use it only to debug your own web app. The default mode does not receive uncaught JavaScript exceptions.
- Only the top-level frame is recorded, up to the latest 500 entries per tab. The debugging banner stays visible while recording.

### Screenshots, PDF, and command history

| Command | Behavior |
|---|---|
| `shot [target] [file.png]` | With a target (ref or selector), scrolls the element to the center and captures only that element, including elements inside cross-origin iframes. Elements larger than the viewport are captured whole. Saved at the resolution of your display scale (for example 125% on Windows). |
| `pdf [file.pdf]` | Saves the current tab as a PDF with backgrounds (default `~/.nabitab/pdf/`). |
| `history [--limit N] [--space name]` | Every command the host received (workspace, command, arguments, success or error, duration) is logged to `~/.nabitab/history.jsonl` and shown here. Text from `type` and `paste` is stored as its length only, and long arguments are cut to 200 characters. Over 5 MB the file rotates to `history.old.jsonl`. `eval` expressions and visited URLs are stored as-is. |

### Network responses

Read the data a page receives (JSON and so on) before it is rendered. Useful when data is hard to scrape from the screen, as in infinite-scroll feeds.

```
nabitab net start /api/          # record XHR and fetch responses whose URL contains /api/ (--all: documents, images, everything)
nabitab click e5                 # the action that loads data
nabitab net wait /api/items      # wait for the first matching response after the previous wait
nabitab net list                 # recorded responses (latest 50)
nabitab net body 3 --max 50000   # body of response #3 (default 20,000 characters)
nabitab net stop
```

- Up to the latest 500 responses per tab. The debugger stays attached while recording, so the debugging banner stays visible. Run `net stop` when done. Recording is refused on blocked sites and stops if the tab moves to one (the same goes for `log`).
- If the debugger is detached, for example because you canceled it from the banner, recording stops and the result says so.
- Binary responses (images and so on) report only their type and size.

### Paste

`paste [target] <text> [--html <HTML>]` (MCP: `paste`) sends a paste event to the focused element. Rich editors such as post and comment boxes (Draft.js, Lexical, ProseMirror) handle this event themselves, so formatting (`--html`) and editor-specific behavior are kept. Plain fields that ignore the event get normal input. **Your clipboard is never read or written.** The paste event has `isTrusted: false`, so use `type` for editors that check it.

### Multiple Chrome profiles

Each Chrome profile runs its own extension and host. On first run the extension creates a profile ID (`p` plus 8 hex digits), and the host writes per-profile connection info to `%USERPROFILE%\.nabitab\sessions\<ID>.json`.

- `profiles`: lists connected profiles, with the tab title of the window you used last so you can tell them apart.
- `profiles name <name> --profile <ID>`: names a profile (`-` removes the name).
- With one profile connected, it is used. **With several, you must choose one with `--profile` or `NABITAB_PROFILE` (ID or name); otherwise Nabitab refuses, so it never controls the wrong account.** For MCP, pin it with `nabitab mcp --profile <ID or name>`.
- Connection files left behind by a crashed host are removed on the next lookup.

### Workspaces and raw CDP

| Command | Behavior |
|---|---|
| `--space <name>` | Choose a workspace. Each workspace has its own window, so several agents can work at once without touching each other's tabs. Without it, `NABITAB_SPACE` is used, then `default`. Names are up to 40 characters of letters, digits, and `_.-`. |
| `spaces [close <name>]` | List workspaces (`*` marks the current one), or close a workspace's windows (popups included). |
| `release` | Close the current workspace's window. Workspaces handed to you are not closed. |
| `reclaim` | Take back a workspace that was handed to you. Use it only after you confirm you are done. |
| `cdp <Domain.method> [JSON]` | Send a raw CDP command to the current tab and print the result. Example: `cdp DOM.getDocument '{"depth":0}'` |

- Tabs, popups, new-tab notices, and download lists are all per workspace. Passing a tab ID from another workspace is an error.
- Workspace windows open 40 px apart so they never overlap exactly. A covered window uses the DOM fallback.
- Reloading the extension (`reload`) keeps every workspace's window. After a Chrome restart restores windows from the session, a window is adopted back into its workspace only when exactly one window matches both its tab URL list and its position and size (`reload --fresh` reproduces this state). If you close a workspace window, the next command opens a new one.
- **Agent window indicator**: every page in an agent window shows a soft glow around the edges and a status pill at the bottom ("Nabitab agent in use"; "You are in control" after Stop). Whether the agent is active right now is shown by the butterfly and the light, not by the text. While the agent works, a blue light runs around the pill's edge (a port of React Bits' Specular Button), and a few seconds after the work ends it settles to a dim rim. The butterfly at its left flaps its wings while the agent works; after Stop it turns gray and stops. Drag the pill to move it (the position is shared by all agent tabs) and double-click it to put it back. The pill has a **Stop** button; after you take over it shows **Resume agent**. The indicator runs in the extension's isolated world inside a closed Shadow DOM, and is hidden from `shot`, `pdf`, and `text`. It cannot be shown on `chrome://` pages or the Chrome Web Store.
- **Taking over**: a workspace is handed to you only when you press **Stop**. Clicking or typing in an agent window does not stop the agent, and neither does focus (Windows can hand focus to an agent window when the window you were using closes or minimizes). After Stop, commands that act on the page are refused with the reason, and read commands (`snap`, `text`, `extract`, `shot`, `tabs`, `net`, and so on) still work. Workspaces given away with `handoff` behave the same way. Press **Resume agent**, or have the agent run `reclaim` after you say you are done. While a command that sends mouse input runs (click, type, scroll, and so on), the pill lets clicks pass through so the agent's own clicks cannot hit the Stop button.
- **Disconnecting a window**: while you are in control, the pill also shows **✕**. It ends the workspace without closing anything: the pill and glow disappear, the debugger detaches, the tabs are unmuted, and the window stays open as an ordinary Chrome window. The agent's next command opens a new window. To connect the same window again, send a page from it with the right-click menu (**Send to Nabitab agent**); the window rejoins its old workspace, unless the agent has already opened a new window under that name.
- Chrome does not allow browser-level commands (`Browser.*` and so on) from extensions via `cdp`. Avoid `Runtime.enable`, which can be detected as automation.

## Benchmarks

Results compared with Playwright CLI, agent-browser, ego lite, and Aside in the same scenarios are in [bench/REPORT.md](../bench/REPORT.md).

![Benchmark table](../bench/benchmark-table.png)

![Overall pass rate vs. task time](../bench/benchmark-chart.png)

![Feature comparison](../bench/benchmark-features.png)

To rerun the command-level benchmark: `node bench/run.mjs [nabitab] [playwright] [agent-browser] [ego] [aside]` (`BENCH_DEBUG=1` prints the time of each command).

## Popup and settings

Click the Nabitab icon in the Chrome toolbar to open a rounded, translucent panel over the page you are viewing (the page shows through, blurred). It shows how many workspaces are working right now, pending approvals (Allow or Deny), the workspaces, the pages you sent to an agent, and the settings menu. Workspaces are grouped as **Your turn** (handed to you or stopped by you), **Working** (a command is running or ran in the last 30 seconds), and **Finished or idle**; click a row to bring its window forward. Work that only uses your own tabs, without an agent window, is listed as **Your tab**; it has no on-page pill, so stop it here. Removing it from the list does not close the tab. Work an agent reported with `task` shows its name and result, and the rest shows how long it has been quiet. **Close all** closes the idle windows at once, and **Stop all** appears when two or more are working. Only unread sent pages are listed, and **Start a chat with these** attaches them, with their text, to the side chat. Click the icon again, click outside, or press Esc to close it. On pages where an extension can't draw (`chrome://` pages, the new tab page, the Chrome Web Store) and in agent windows, the same content opens as a regular popup instead; agent windows are excluded so an agent can't press the panel's Allow button. The panel is drawn in a closed Shadow DOM, and no extension files are exposed to websites. Each menu item opens that section inside the panel, so you can change settings without leaving the page; the arrow button opens the same section on the full settings page. The sections:

| Section | What you can set |
|---|---|
| Agents | One-click connect and disconnect for Claude Code, Claude Desktop (including the Microsoft Store version), Codex (CLI, IDE extension, and app), Cursor, VS Code, Gemini CLI, Antigravity, and OpenCode. The host edits the agent's MCP config (JSON or Codex TOML) after copying it to `<file>.nabitab.bak`, and refuses to touch a file it can't parse (such as JSON with comments). Claude Code uses `claude mcp add/remove`. On Windows, Claude Code inside a running WSL distribution is listed too, with the ID `claude-code@<distribution>`: it is registered with the `/mnt/c/...` path of the same `nabitab.exe`, and a stopped WSL is never started just to list it. Every agent except the Claude Desktop chat also gets the skill: Claude Code in `~/.claude/skills`, the others in the shared `~/.agents/skills` (Antigravity and OpenCode read it too) (VS Code also in `~/.copilot/skills`). The shared copy is removed only when the last agent using it is disconnected. **Connect all** connects every installed agent that isn't connected yet. **Copy prompt** copies a prompt that any agent, listed or not, can follow to connect itself (run `nabitab connect <id>`, or register a stdio MCP server `nabitab.exe mcp` and save `nabitab skill` as its skill). CLI: `nabitab agents`, `nabitab connect <id>`, `nabitab disconnect <id>`, `nabitab prompt`, `nabitab skill`. |
| Safety | **Agent taking back control** (automatic, manual approval): with Manual approval, an agent's `reclaim` shows Allow and Deny in the agent window and the panel, and fails after 25 seconds without an answer. **Sensitive actions** (allow all, partial, off): sensitive buttons are those whose name looks like Send, Post, Submit, Pay, Buy, Delete, Follow, or Like (in English or Korean). Allow all clicks them without asking. Partial (the default) asks only before financial or irreversible buttons (Pay, Buy, Order, Checkout, Transfer, Delete, Remove, and the Korean equivalents, on every site): the agent window shows Allow and Deny and the command waits up to 25 seconds. Off refuses every sensitive click and tells the agent not to retry. Earlier settings are moved over: off becomes allow all, and social sites or all sites become partial. If nobody answers, the command fails and tells the agent to ask you; if you allow later, the same click passes for 2 minutes. Only one approval can wait per workspace. **Nabitab settings access** (allow, ask, block): what happens when the agent opens the Nabitab panel or settings pages. Ask (the default) shows Allow and Deny in the agent window and the panel and waits up to 25 seconds; once allowed, that workspace isn't asked again for 10 minutes. Block refuses and tells the agent not to retry. **Access to your tabs** (allow, block): with Allow (the default), `tabs` also lists the user's own tabs, and any command given one of their tab numbers reads or acts on it without bringing it to the front. `use` and `close` refuse the user's tabs, and sensitive actions on them ask in the agent window and the panel. Block limits the agent to its own window. **Use your open tabs first** (`preferUserTabs`, off by default, needs Access to your tabs set to Allow): `tabs` tells the agent to check the user's tabs first, the side chat adds the same instruction, and `open`/`go` without `tab` return the number of a user tab that already shows the same address (ignoring `#` and a trailing slash) instead of opening it. **Disconnect right after each command** (`detachNow`, off by default): the debugger detaches as soon as the last running command ends instead of 30 seconds later. The status pill and edge glow hide 30 seconds after the last command and come back with the next one; they stay visible while the user is in control or an approval is waiting. **Blocked sites**: the agent can't open, read, or act on these domains (subdomains included). **Pacing**: the same rules as `pace`. |
| Window | **Mute agent tabs** (`muteTabs`, on by default): a change also applies to agent tabs that are already open. Glow on or off, status bar at the top or bottom, new agent windows on another monitor or minimized, and closing idle workspaces after 10, 30, or 60 minutes. |
| Notifications | Windows notifications for CAPTCHA or sign-in screens and for approval requests. Clicking one brings the agent window forward. |
| General | Language (English, Korean, Japanese, Chinese, or the browser language). Recording agent actions: the last 1,000 actions (time, workspace, command, site, result) stay only in the extension, with typed text and code stored as their length; turn it off or clear it here. **What's new** lists the changes in recent versions; clicking the version number opens it too. **Reset all settings** returns every setting and the status pill position to the defaults after a confirmation; the activity log, sent items, workspaces, and agent connections are kept. |
| Feedback | Opened from **Feedback** at the bottom of the panel or the settings page. Sends your message and reply email to the developer through the site's inquiry form (https://nabitab.set-up.cloud), with the extension and host versions, OS, Chrome version, and display language. If you tick it, it also attaches your latest actions (time, command, site, result, error; no addresses, selectors, or typed text), as many as fit in 3,000 characters. Nothing is sent until you press Send, and the preview shows exactly what goes. **Open a GitHub issue** next to Send opens the issue form with the environment line filled in instead. |

By default, an agent must get your approval before it opens the panel or the settings page (Safety > Nabitab settings access), so it can't quietly change these settings. The pages are built from `ui/` with React and Vite (`cd ui; npm install; npm run build` writes `extension/ui/`), and use Pretendard, Bitcount Single, and a few React Bits components (license in `ui/src/reactbits/LICENSE.md`).

## Side chat

The side chat runs an agent on your computer from Chrome's side panel (`ui/sidepanel.html`). Open it with **Alt+Shift+N**, the right-click menu item **Open Nabitab chat**, or **Chat** in the toolbar panel.

- The panel sends each question to `background.js` over a port named `nabitab-chat`. `background.js` passes it to the host as `{ hostReq, op: "chat" }`, and the host streams progress back as `{ chat, ev }` messages before the final `hostRes`.
- The host (`src/chat.rs`) runs `claude -p --output-format stream-json` with a fixed set of options. The model (`opus`, `sonnet`, `haiku`), effort, and approval mode come from allow lists, and the question and shared tab text go through standard input, not the command line.
- The agent gets only a Nabitab MCP server made for this run (`--strict-mcp-config`) and works in the `sidechat` workspace. The window stays open between questions (`NABITAB_KEEP_SPACE`).
- **Codex** runs as `codex exec --json` with `--ignore-user-config`, so only the Nabitab MCP server is loaded, and the settings it needs are passed with `-c` (`sandbox_mode` read-only for Browser only or workspace-write for Auto approve, `approval_policy="never"`, effort, and the MCP server). Models come from Codex's own list (`~/.codex/models_cache.json`). Chats continue with `codex exec resume`. Switching agents starts a new chat.
- **OpenCode** runs as `opencode run --standalone --format json --thinking`, using the command line inside the OpenCode desktop app (`opencode-cli.exe`) or `opencode.exe` on PATH. The Nabitab MCP server and, for Browser only, `bash`/`edit`/`webfetch` denials are passed in `OPENCODE_CONFIG_CONTENT`; Auto approve adds `--auto`. Models come from `opencode models`, and chats continue with `-s <session>`.
- **Antigravity** is listed as needing the `agy` command line, which the Antigravity desktop app does not include.
- **Gemini CLI** is listed as not supported: Google no longer lets personal accounts run Gemini CLI headless.
- **Browser only** (default) uses `--permission-mode dontAsk` with `--allowedTools mcp__nabitab`, so every other tool is refused. **Auto approve** uses `--permission-mode auto`.
- Chat history lists the 40 most recent Claude Code sessions on your computer from `~/.claude/projects` (the terminal, the Claude desktop app's Code tab, and the side chat itself), with the project folder of each. Picking one loads the end of its conversation (the last 12 MB of the file), including thinking and every tool step, and then follows the file every 1.5 seconds, so work still running in that session (in a terminal or the desktop app) appears live. The next question continues it with `--resume` in that project's folder. Side chat conversations also keep a local copy with tool steps in `chrome.storage.local` (`chatSessions`, up to 30). Closing the panel stops a running question.
- Shared tab: the question carries the tab's number, its text (up to 20,000 characters), the text inside the part you are looking at, and the scroll position. The agent is told to look closer at that same tab with `tab` (for example a screenshot of exactly what you see) instead of opening its address in a new tab, and not to navigate, scroll, or click in it unless asked. This needs **Access to your tabs** allowed (the default). Tabs that are not http(s) can't be shared.
- Images: attach up to 5 images (PNG, JPEG, GIF, or WebP, 5 MB each) from the **+** menu, by pasting, or by dropping them on the input. Claude Code gets them in a `stream-json` message, Codex with `-i`, and OpenCode with `-f` (temporary files in the chat folder, deleted after the answer). Saved chats keep only the number of images.

## Agent skill

[skills/nabitab/SKILL.md](../skills/nabitab/SKILL.md) tells an agent when to use Nabitab (tasks that need your Chrome logins) and the rules for user control, writing on social sites, and debugging tools. An installed ego-browser skill says to prefer ego for browsing, so this skill is what makes the agent pick Nabitab for logged-in tasks. **Connect** in Settings → Agents installs it automatically, and after a Nabitab update the host rewrites the skill of every connected agent when it starts or is installed, so it always matches the installed version. To install it by hand for Claude Code:

```powershell
New-Item -ItemType Directory -Force "$env:USERPROFILE\.claude\skills\nabitab"; Copy-Item skills\nabitab\SKILL.md "$env:USERPROFILE\.claude\skills\nabitab\SKILL.md"
```

## MCP

Run the same executable as `nabitab mcp` to get a stdio MCP server. Register it with Claude Code:

```powershell
claude mcp add --scope user nabitab -- C:\Users\<you>\.nabitab\nabitab.exe mcp
```

It provides 30 tools: `navigate`, `snapshot`, `click` (double), `hover`, `drag`, `type`, `select`, `upload`, `press`, `scroll`, `wait`, `dialog`, `downloads`, `screenshot`, `eval`, `cdp`, `paste`, `text`, `extract`, `collect`, `crawl`, `tabs` (with back, forward, refresh), `network`, `logs`, `pdf`, `mouse`, `key`, `handoff`, `reclaim`, and `batch`. `screenshot` can capture a single element with `target`.

Unless you set one, **each MCP server process uses an `mcp-<process ID>` workspace**. Claude runs a separate MCP server per session, so several sessions using Nabitab at once get separate windows. When the client disconnects, that workspace's window is closed (unless it was handed to you). If an MCP server is killed and leaves a window behind, the next MCP server to start finds `mcp-<ID>` workspaces with no live process and closes them (including when the ID was reused by another program). To pin a workspace, use `nabitab mcp --space <name>` or `NABITAB_SPACE`.

| | CLI | MCP |
|---|---|---|
| One command | About 30 ms (including about 22 ms process start) | snapshot about 1.5 ms on average |
| Batching | Several commands on one shell line | The `batch` tool (stops at the failing step) |
| Screenshots | Prints a file path | Returns the image directly |

Tests: `node tests/mcp-smoke.mjs <path to nabitab.exe>` (Chrome and the extension must be running; the script starts and stops the test page server). Check profile selection with `node tests/profiles-smoke.mjs <path to nabitab.exe>`.

Example `snap` output:

```
url: https://www.instagram.com/
title: Instagram
scroll: 0/0
[e2] link "Home" -> /
[e5] link "Search" -> /explore/
[e11] textbox "Search input"
```

## Staying out of your way

| | Behavior |
|---|---|
| Focus | Creating agent windows and tabs never takes focus from your windows. Input goes to the tab directly through CDP, never through your real mouse and keyboard. |
| Sound | All agent tabs are muted, and muted again after the extension reloads. Turn this off in **Settings > Window > Mute agent tabs**. To change a single tab, right-click its page and choose **Turn sound on or off for this tab** (Chrome's own Unmute site does not lift a mute set by an extension). |
| Debugging banner | After 30 seconds without a command, the debugger detaches and the banner disappears. Earlier snapshot refs still work after it reattaches. |
| Popups | Popups opened by agent tabs are moved to the agent window's position, and focus goes back to the Chrome window you were using. The `opener` link is kept so login popups work, and the agent's current tab switches to the popup. |
| Screenshots while minimized | By default the window is not restored and the reason is reported. `--restore` (MCP: `restore: true`) restores it briefly, captures, and minimizes it again. |
| Pacing | To protect social accounts, write actions (`click`, `dblclick`, `drag`, `type`, `paste`, `press`, `select`, `upload`) on matching sites get a random delay between them. Default rules: `instagram.com`, `x.com`, `facebook.com`, `threads.com` at 1 to 3 seconds. The delay is shared per site across workspaces, and read actions never wait (`collect` applies 40% of it only to scrolls near the end of the document). When it waits, the result says so. View with `pace`; change with `pace <site> <min>-<max>`, `pace <site> off`, or `pace reset` (not exposed as an MCP tool). |

## Known limitations

- **Renamed from Tabhand (0.16.0)**: the install folder is now `%USERPROFILE%\.nabitab\` and the native host is `com.nabitab.host`. Install the new version first, then reload the extension; the extension ID is unchanged. After that you can delete the old `%USERPROFILE%\.tabhand\` folder and the `com.tabhand.host` registry key, and re-register the MCP server as `nabitab` (tool names are now `mcp__nabitab__*`).
- **Tab groups left by 0.8.1 to 0.10.0**: these versions grouped agent tabs into `Tabhand · <workspace>` tab groups, and Chrome saves tab groups automatically, so they remain in the saved tab groups list after the window closes. Extensions have no API to delete saved tab groups. Clicking one in the list makes Nabitab ungroup and close its tabs, or you can remove it with right-click, "Delete group".
- **Covered windows**: Chrome does not process input for windows that are covered or minimized. Agent windows open on a different monitor from the window you were using; if they are still covered, Nabitab falls back to DOM events, which have `isTrusted: false` and may not work on sites that check it.
- **Debugging banner**: shown at the top of Chrome while Nabitab controls a tab. Extensions cannot turn it off, and canceling it from the banner disconnects Nabitab.
- **Popup focus flicker**: a popup briefly takes focus when it opens, which cannot be prevented. If you were using an app other than Chrome, focus cannot be returned to that app.
- **Shared account**: what the agent does is recorded on your account (history, read receipts, recommendations, and so on).
- **Multiple automatic downloads**: when a site downloads several files in a row, Chrome asks for permission or blocks from the second one (site setting "Automatic downloads"). No download event fires then, so `handoff` to the user. This is a Chrome safeguard and is not bypassed.
- **Pages it cannot control**: `chrome://` pages, the Chrome Web Store, and other extensions' pages.
- **Closed Shadow DOM**: content inside `mode: 'closed'` Shadow DOM cannot be read. `text=` waits and `eval` only see the top-level document.
- **Local access**: programs running as the same Windows user can control your signed-in Chrome with the token in `%USERPROFILE%\.nabitab\sessions\`.
- **Site terms**: Instagram and others prohibit unauthorized automation. Bulk repeated actions can get accounts restricted, so use Nabitab for human-paced assistance.
