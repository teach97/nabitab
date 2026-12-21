# Agent task benchmark (2026-12-20)

**English** | [한국어](README.ko.md)

Compares time per task, full success rate, and cost per task when a Claude agent completes real web tasks end to end with one browser tool. These are the same three metrics shown on the ego lite homepage.

![Agent task benchmark](benchmark-agent.png)

## Results (20 tasks × 5 tools × 3 runs = 300 runs)

| Tool | Full success rate | Avg. time per task | Avg. cost per task | Avg. turns |
|---|---|---|---|---|
| **Nabitab 0.20.6** | **100% (60/60)** | **11.0 s** | **$0.0021** | 7.9 |
| Aside 2.0.2651 | 95.0% (57/60) | 11.8 s | $0.0024 | 4.1 |
| ego lite 0.6.5 | 95.0% (57/60) | 20.9 s | $0.0040 | 7.2 |
| playwright-cli 0.1.22 | 75.0% (45/60) | 17.8 s | $0.0025 | 6.0 |
| agent-browser 0.38.2 | 75.0% (45/60) | 20.6 s | $0.0041 | 8.8 |

| Task type | Nabitab | Aside | ego | playwright-cli | agent-browser |
|---|---|---|---|---|---|
| Test site (12) | 36/36 | 36/36 | 36/36 | 36/36 | 36/36 |
| Public site (2) | 6/6 | 6/6 | 6/6 | 6/6 | 6/6 |
| Bot-protected (3) | 9/9 | 6/9 | 9/9 | 3/9 | 3/9 |
| Login (3) | 9/9 | 9/9 | 6/9 | 0/9 | 0/9 |

Failures:

- playwright-cli and agent-browser: blocked on Reddit and G2; no login for X, Instagram, or Gmail.
- Aside: G2 (DataDome) blocked all 3 runs.
- ego: its own profile was signed in to a different X account, so the answer was wrong.

**Correction (2026-12-21).** The tool permissions in this run blocked part of ego's commands: `Bash(ego-browser:*)` rejected the heredoc form its official guide recommends, and the helper commands that write script files. ego had 82 denials in 38 of 60 runs, and the agent retried each time, so its time and cost above are inflated. With Bash fully allowed, ego scored 56/60, 15.3 s, and $0.0025 per task (Nabitab 60/60, 10.1 s, $0.0020 in the same run). playwright-cli (16 denials in 16 runs) and agent-browser (86 denials across all 60 runs) were also blocked in part and were not re-measured. Details: [results/2026-12-21-ego-recheck/README.md](results/2026-12-21-ego-recheck/README.md).

Nabitab ran with the Chrome Web Store build of the extension (0.20.5) and the 0.20.6 host. Claude in Chrome 1.0.120 was also run but is not in the table: in most runs its extension reported tab-group connection errors, and reading pages kept failing after the run, so the result (15/60) reflects a broken connection rather than the tool. It needs a rerun after restarting Chrome. GPT (Codex CLI 0.177 browser use) was left out: its browser host was unavailable from the CLI.

## Memory (2026-12-20)

Extra working-set memory to open the same page (the Wikipedia article on Rust), 7 seconds after opening, two runs each ([../memory.mjs](../memory.mjs)).

| Tool | Run 1 | Run 2 | What runs |
|---|---|---|---|
| **Nabitab** | **266 MB** | **318 MB** | A new agent window in the Chrome you already run, plus the host (6 MB) |
| playwright-cli | 688 MB | 725 MB | Headless Chromium and a Node daemon |
| ego lite | 764 MB | 726 MB | A whole ego browser (no extensions, empty profile) |
| agent-browser | 838 MB | 859 MB | Headless Chromium and its daemon |
| Aside | 1,119 MB | 1,121 MB | A whole Aside browser (no extensions, empty profile) and its daemon (about 165 MB) |

- Nabitab was measured in the user's own Chrome, with its extensions running on the new page, so it is not extension-free like ego and Aside. The earlier extension-free measurement was about 160 MB (bench/REPORT.md, section 7).
- This table is the extra memory on a PC where Chrome is already open: Nabitab adds a window to that Chrome, while the other tools start a second browser. If ego lite or Aside is your main browser instead of Chrome, compare differently: on 2026-12-21, starting the browser took about 700 MB for Chrome and about 720 MB for ego lite, and one more page in an already open browser took about 240 to 280 MB for Nabitab and about 210 MB for ego lite, both in everyday profiles ([recheck](results/2026-12-21-ego-recheck/README.md)).
- Raw data: [../results/memory-2026-12-20T07-57-29-797Z.json](../results/memory-2026-12-20T07-57-29-797Z.json)

## Method

- Run: `node bench/agent/run.mjs [--tools …] [--tasks …] [--reps 3] [--model haiku]`. Report: `node bench/agent/report.mjs`.
- Agent: `claude -p` (Claude Code 2.1.337, model haiku) with `--setting-sources project --strict-mcp-config --disable-slash-commands`, so no user settings, skills, or other MCP servers were loaded. Only the tool's official usage guide was appended to the system prompt (for Nabitab, `skills/nabitab/SKILL.md`; for Aside, its installed skill followed by `aside guide` and `aside guide repl`, the order the skill points to). Aside was driven through its REPL (`aside mcp`), not `aside exec`, so that every tool was operated by the same external agent and no Aside credits were used.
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
- Nabitab's sensitive-action setting (ask before delete or pay) was set to allow during the run, and "Allow access to file URLs" was turned on for the store extension; with the defaults, the account-deletion task waits for user approval and file upload is refused. Nabitab's dialog, upload, and X rows were rerun after these changes and after the expected X handle was updated, and ego's X rows were rerun for the same handle update.
- The G2 grader now also accepts the Korean form "2026년 12월"; one ego answer was re-graded from the recorded answer.
- Raw data: [results/2026-12-20-merged.json](results/2026-12-20-merged.json) (merged from the 2026-12-20 runs in results/; notes inside). Previous run: [results/2026-12-14T10-56-56-072Z.json](results/2026-12-14T10-56-56-072Z.json)
