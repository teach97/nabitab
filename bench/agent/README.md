# Agent task benchmark (2026-12-14)

**English** | [한국어](README.ko.md)

Compares time per task, full success rate, and cost per task when a Claude agent completes real web tasks end to end with one browser tool. These are the same three metrics shown on the ego lite homepage.

![Agent task benchmark](benchmark-agent.png)

## Results (20 tasks × 5 tools × 3 runs = 300 runs)

| Tool | Full success rate | Avg. time per task | Avg. cost per task | Avg. turns |
|---|---|---|---|---|
| **Nabitab 0.14.1** | **100% (60/60)** | **9.8 s** | **$0.0018** | 7.7 |
| ego lite 0.6.4 | 95.0% (57/60) | 20.7 s | $0.0035 | 7.2 |
| Aside 2.0 | 93.3% (56/60) | 13.3 s | $0.0020 | 4.8 |
| playwright-cli 0.1.22 | 75.0% (45/60) | 17.2 s | $0.0020 | 6.0 |
| agent-browser 0.38.2 | 75.0% (45/60) | 20.9 s | $0.0037 | 8.8 |

| Task type | Nabitab | playwright-cli | agent-browser | ego | Aside |
|---|---|---|---|---|---|
| Test site (12) | 36/36 | 36/36 | 36/36 | 36/36 | 36/36 |
| Public site (2) | 6/6 | 6/6 | 6/6 | 6/6 | 6/6 |
| Bot-protected (3) | 9/9 | 3/9 | 3/9 | 9/9 | 8/9 |
| Login (3) | 9/9 | 0/9 | 0/9 | 6/9 | 6/9 |

Failures:

- playwright-cli and agent-browser: blocked on Reddit and G2; no login for X, Instagram, or Gmail.
- ego: its own profile was signed in to a different X account, so the answer was wrong.
- Aside: its profile was not signed in to Gmail; G2 blocked 1 of 3 runs.

## Method

- Run: `node bench/agent/run.mjs [--tools …] [--tasks …] [--reps 3] [--model haiku]`. Report: `node bench/agent/report.mjs`.
- Agent: `claude -p` (Claude Code 2.1.337, model haiku) with `--setting-sources project --strict-mcp-config --disable-slash-commands`, so no user settings, skills, or other MCP servers were loaded. Only the tool's official usage guide was appended to the system prompt (for Nabitab, `skills/nabitab/SKILL.md`).
- Tool permissions: MCP tools allowed only that server's tools plus Read; CLI tools allowed only Bash calls to that CLI plus Read.
- Grading: the agent's last line, `ANSWER:`, is compared with the expected answer. `BLOCKED` counts as a failure.
  - The test site ([site.mjs](site.mjs)) picks new answer codes on every run, so an answer can only be right if the agent actually operated the page.
  - Expected answers for login tasks (account names) live outside the repository in `~/.nabitab/agentbench-expected.json`, and the raw data records those answers as `(가림)` (redacted).
- Time: wall-clock time from agent start to finish.
- Cost: the API list-price amount reported by Claude Code (`total_cost_usd`). It is not what a subscription plan actually charges.

## Tasks

| Type | Tasks |
|---|---|
| Test site | Form submit, multi-step wizard (late-appearing button), cross-origin iframe, nested Shadow DOM, confirm and prompt dialogs, item 57 in an infinite scroll, sum over a 5-page table, rich editor, file upload, popup sign-in, hover menu, drag and drop |
| Public site | Wikipedia (Rust's first release year), GitHub (Playwright's license) |
| Bot-protected | Reddit thread author, G2 review page title, nowsecure (Cloudflare) page text |
| Login | Your account name on X, Instagram, and Gmail |

Task prompts and the grading rules appended to each tool's guide are written in Korean (see [tasks.mjs](tasks.mjs) and [run.mjs](run.mjs)).

## Limitations

- Only one model (haiku) was used. Time and cost differ with larger models.
- The ego homepage numbers (ego 398 s, 93.5%, and so on) were measured with different tasks and models, so they cannot be compared directly with this table.
- The nowsecure task first asked for "the large heading text", which was ambiguous; it was changed to "the word right after BY" and the whole benchmark was rerun.
- Login results depend on the state of the profile each tool uses: the user's Chrome for Nabitab, each tool's own profile for ego and Aside, and a fresh browser for playwright-cli and agent-browser.
- Raw data: [results/2026-12-14T10-56-56-072Z.json](results/2026-12-14T10-56-56-072Z.json)
