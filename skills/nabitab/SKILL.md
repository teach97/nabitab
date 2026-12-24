---
name: nabitab
description: Use when a browser task needs the user's own logged-in Chrome (Instagram, X, Gmail, or any site signed in there), when the nabitab MCP tools (named nabitab or mcp__nabitab__*) or the nabitab CLI are available, or when ego-browser, Playwright, or a fresh browser would lack the user's login or get blocked by bot protection. 로그인된 크롬, 내 계정, 인스타, X, SNS 조작·읽기.
---

# Nabitab

## Overview

Nabitab drives the user's real Chrome profile, logins included, in a dedicated agent window. ego-browser and Playwright cannot use the user's Chrome logins, so use Nabitab for anything that needs the user's accounts.

- Use the `nabitab` MCP server's tools when available (Claude Code shows them as `mcp__nabitab__*`). Each MCP server gets its own workspace window, closed when the server exits.
- Otherwise use the CLI: `%USERPROFILE%\.nabitab\nabitab.exe --space <task-name> <command>`. Run `nabitab help` for all commands.
- Check the connection first (CLI `status`, MCP `tabs`). If it is not connected, ask the user whether Chrome is running, then stop.
- If the user allows it (the default), `tabs` also lists the user's own tabs; pass a tab number to read or act on one. You cannot bring their tabs to the front or close them. If `tabs` says "Use your open tabs first" is on, check the user's tabs before opening a page; `navigate` (CLI `open`, `go`) then reuses a user tab that already shows the address and tells you its number instead of opening a new one. When the user says they sent you a page, text, link, or image ("보낸 거 봐줘", "I sent it to you"), read it with `inbox`. If it is empty, tell them to right-click and choose **Send to Nabitab agent**.

## Basic flow

1. Open with `navigate` (CLI `open`). Social feeds fill in after a few seconds, so `wait` for an item selector or text.
2. To read, prefer `text`, `extract`, and `collect`. To read many pages of one site, use `crawl` (add `match` to stay in one section) instead of navigating page by page. Use `screenshot` only when you need to see the page, and pass `target` to capture one element.
3. To act, use refs from `snapshot` (`e12`) or selectors (`text=`, `role=button[name="…"]`, `css=`). Refs expire when the page changes, so take a new `snapshot`.
4. Check the result with `snapshot` or `text` before reporting.
5. Tell the user where you are with `task`. Their panel lists every agent window and cannot tell finished work from an agent that is still thinking. Use `start` with a short name when you begin (CLI `task start "<name>"`) and `done` with a one-line result once everything the user asked for is finished (CLI `task done "<result>"`). Write both in the user's language. If the user still has to act in the window, report first, then `handoff`.
6. Close CLI workspaces with `release` when done, unless the user wants to see the result.

## User control

Results come in the language the user chose for Nabitab (English, Korean, Japanese, or Chinese). The phrases below are shown in English with the Korean in parentheses.

| Situation | Do this |
|---|---|
| Login page, CAPTCHA, or 2FA, including a result that contains `⚠ Verification page` (`⚠ 인증 화면`) | Do not type into it or bypass it. Run `handoff`, tell the user what to do, and stop. |
| A tool returns `The user is using the … workspace` (`사용자가 쓰는 중입니다`) | The user pressed Stop in the agent window, or the agent handed it off. Do not retry or wait. Read tools (`snapshot`, `text`, `extract`, `screenshot`) still work. If you need to act, ask the user whether they are done. |
| A click fails because user approval is needed (approval waited 25 s) | Tell the user which button needs approval and ask them to press Allow in the agent window or the Nabitab popup. After they say they did, retry the same click once. |
| A tool says the user denied the action, sensitive actions are off in settings, or the site is blocked in settings | Do not retry or work around it. Tell the user and ask what to do. |
| The user says they are done | Only then run `reclaim`, and start again from `snapshot`. Never `reclaim` just to clean up. If `reclaim` says it needs approval or was denied, tell the user to press Allow in the agent window; do not retry on your own. |

## Writing on social sites

- On Instagram, X, Facebook, and Threads, write actions are spaced 1 to 3 seconds apart automatically. Do not turn this off or shorten it with `pace`.
- Do only what the user asked. Before repeating likes, follows, DMs, or posts, confirm the count and targets with the user.
- For toggle buttons such as like and follow, check the current state first, and do not click if it is already on.

## Reading results

- `The page changed` (`페이지가 바뀌었습니다`) after a click or Enter means navigation already finished. Take a new `snapshot`; do not wait for it again.
- `fell back to DOM events` (`DOM 이벤트로 대체했습니다`) means the window was covered and real input was not used. If the site ignores the action, `handoff` and ask the user to make the window visible.
- `A dialog opened` (`대화상자가 열렸습니다`): answer it with `dialog` (accept or dismiss), then continue.

## Debugging tools

- `network` (read XHR responses) and `logs` show Chrome's debugging banner while recording. `stop` them when done.
- `logs` with `console: true` and `cdp Runtime.enable` can reveal automation to the site. Never use them on social sites; use them only to debug the user's own web app.
