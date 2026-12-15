# Browser automation tool benchmark (2026-12-14)

**English** | [한국어](REPORT.ko.md)

> Results of an agent completing 20 real web tasks end to end (time per task, full success rate, and cost) are in [agent/README.md](agent/README.md). Nabitab ranks first on all three: 100%, 9.8 s, $0.0018.

Nabitab 0.13.0, Playwright CLI 0.1.22, agent-browser 0.38.2, ego lite 0.6.4, and Aside 2.0 (CLI 2.26) ran the same scenarios in one session. The script is [run.mjs](run.mjs) and the raw data is in [results/](results/).

![Benchmark summary](agent/benchmark-hero.png)

The same results as a table and charts. The source is [report.html](report.html), and the images were captured with Nabitab's element screenshot.

![Benchmark table](benchmark-table.png)

![Overall pass rate vs. task time](benchmark-chart.png)

The overall pass rate counts 16 checks: 3 logins, 5 bot-protected sites, 1 Reddit thread, and 7 accuracy checks. Task time is the sum of first launch, form fill, infinite-scroll scraping, and the Reddit read (Playwright and agent-browser were blocked by Reddit, so that time is missing for them).

![Feature comparison](benchmark-features.png)

✓ and – in the feature table come from this measurement and each tool's public documentation. Cells we could not confirm are marked ?.

| Raw data | Contents |
|---|---|
| `09-12-23` | **Final comparison**: five tools, including Reddit and the bot-protected sites |
| `08-32-48` · `08-34-38` | Four-tool comparison (DCinside post read), Nabitab 0.13.0 |
| `08-17-22` · `07-40-03` · `07-12-43` and others | Nabitab 0.12.0, 0.11.0, 0.10.1 and the first comparison |

## What it measures: problems users actually hit

We ranked the problems browser-agent users raise most often in public discussions, and chose the checks to match.

| Rank | User problem | Check in this benchmark |
|---|---|---|
| 1 | Logged out every session; cookie files kept for staying logged in become a security risk | Logged-in accounts (Instagram, X, Gmail) |
| 2 | Flagged as a bot and blocked (Cloudflare, DataDome, and others) | Bot-protected sites, automation detection, Reddit read |
| 3 | Snapshots eat the context (tokens) | Default snapshot size |
| 4 | Flaky actions (failed waits, editors, iframes) | 7 accuracy checks |
| 5 | Conflicts with the user's browser and work | Foreground window changes |
| 6 | Speed | First launch, snapshot, form, scraping, thread read |

Agents think for seconds between commands, so problems 1 to 4 decide whether a task succeeds far more than tens or hundreds of milliseconds per command.

## Setup

- Windows 11. Nabitab used the user's Chrome 159, Playwright and agent-browser used headless Chromium, and ego and Aside used their own Chromium-based browsers.
- Each tool was driven the way its documentation describes.
  - Nabitab and agent-browser: one CLI call per command.
  - Playwright CLI: `run-code`, running the global install directly rather than through the npx wrapper.
  - ego: several actions in one script.
  - Aside: the `repl` tool of its MCP server (`aside mcp`), which is how agents attach to it. Dialogs used Aside's own method (`acceptDialog`), and cross-origin iframes used Aside's default snapshot refs (`f1e2`), because clicks through `frameLocator` did not register. File upload used a file inside Aside's session folder.
- agent-browser's iframe and Shadow DOM checks used snapshot refs (CSS selectors could not find the elements).
- Aside ran with a profile imported (copied) from the user's default Chrome profile.
- Form fill was timed after opening the page and taking one snapshot, as the median of 5 runs.
- Social sites, Gmail, Reddit, and the protected sites were read only.

## Results

### 1. Logged-in accounts

| | Nabitab | Playwright | agent-browser | ego | Aside |
|---|---|---|---|---|---|
| Instagram / X / Gmail | ✅ ✅ ✅ | ❌ ❌ ❌ | ❌ ❌ ❌ | ✅ ✅ ✅ | ✅ ✅ ✅ |
| Where the login comes from | **The user's Chrome profile (shared live)** | None | None | ego's own profile | A profile copied once from Chrome |
| After logging in or out in Chrome | **Reflected immediately** | — | — | Not reflected | Not reflected (Aside sync is between Aside installs only) |

### 2. Bot protection

| Site (protection) | Nabitab | Playwright | agent-browser | ego | Aside |
|---|---|---|---|---|---|
| nowsecure.nl (Cloudflare) | ✅ | ✅ | ✅ | ✅ | ✅ |
| G2 (DataDome) | ✅ | ❌ | ❌ | ❌ | ❌ |
| Indeed | ✅ | ✅ | ✅ | ✅ | ✅ |
| Crunchbase | ✅ | ✅ | ✅ | ✅ | ✅ |
| Zillow (PerimeterX) | ✅ | ❌ | ❌ | ✅ | ✅ |
| **Passed (of 5)** | **5** | 3 | 3 | 4 | 4 |
| Reddit thread read | ✅ 94 comments | ❌ blocked | ❌ blocked | ✅ 94 comments | ✅ 94 comments |
| sannysoft failed checks | **0** | 3 | 4 (`webdriver: true`) | **0** | **0** |

- On the same day, G2 once showed an "access temporarily restricted" page when Nabitab opened several sites in quick succession; the next 6 attempts in a row all passed. G2 appears to react to the pace of actions.

### 3. Agent cost (tokens)

| | Nabitab | Playwright | agent-browser | ego | Aside |
|---|---|---|---|---|---|
| Default snapshot, Reddit thread | **1,147 chars** | (block page) | (block page) | 5,573 chars | 14,038 chars |
| Default snapshot, DCinside post (earlier run) | **1,325 chars** | 107,408 chars | 27,302 chars | 3,036 chars | — |
| Calls for infinite-scroll scraping | **1** | **1** | 27 | **1** | **1** |

- The default snapshot is what an agent receives when it first looks at a page. Nabitab returns only the visible part (`snap --all` returns everything). agent-browser was measured with `-i`, and Aside with the interactive snapshot (`interactive: true`) that its guide recommends first.

### 4. Accuracy and compatibility

| | Nabitab | Playwright | agent-browser | ego | Aside |
|---|---|---|---|---|---|
| Cross-origin iframe | ✅ | ✅ | ✅ (refs) | ✅ | ✅ (refs) |
| Shadow DOM | ✅ | ✅ | ✅ (refs) | ✅ | ✅ |
| confirm / prompt | ✅ / ✅ | ✅ / ✅ | ✅ / ✅ | ✅ / ✅ | ✅ / ✅ |
| File upload | ✅ | ✅ | ✅ | ✅ | ✅ (session-folder files only) |
| Late-appearing element (auto-wait) | ✅ | ✅ | ❌ | ❌ | ✅ |
| Clear and type in a rich editor (Lexical) | ✅ | ✅ | ❌ | ✅ | ✅ |
| **Total (of 7)** | **7** | **7** | 5 | 6 | **7** |

### 5. Disruption

- Foreground window changes: 0 for Nabitab, Playwright, and ego. Changes recorded during the agent-browser and Aside runs came from the user's other work (a Google search, a capture tool, Chrome tabs) and were not counted against the tools.
- Nabitab opens its dedicated window on another monitor and never takes focus. ego and Aside use their own browser windows.

### 6. Speed

| | Nabitab | Playwright | agent-browser | ego | Aside |
|---|---|---|---|---|---|
| First launch | **95 ms** | 794 ms | 474 ms | 492 ms | 5,634 ms |
| Single snapshot (average) | 30 ms | 279 ms | 37 ms | 159 ms | **16 ms** |
| Form fill (median) | 90 ms, 3 calls | 1,592 ms, 1 call | **88 ms**, 3 calls | 520 ms, 1 call | 580 ms, 1 call |
| Infinite scroll, 60 items | **1,445 ms** | 3,907 ms | 3,241 ms | 5,444 ms | 11,553 ms |
| Reddit thread read | **1,942 ms** | (blocked) | (blocked) | 3,758 ms | 2,486 ms |
| X feed scraping | **971 ms** (9 posts) | N/A | N/A | 3,378 ms (11 posts) | 9,158 ms (10 posts) |

- Aside's first launch includes starting its MCP server and opening the first tab. Aside has the fastest snapshot.
- Form fill is a tie between agent-browser and Nabitab, 2 ms apart (the order flips between runs).
- The X feed target was 10 posts; in this run Nabitab skipped posts without text and collected 9 (10 in the previous run, 0.8 to 0.9 s).
- Checks that involve the network vary by hundreds of milliseconds between runs.

### 7. Memory (2026-12-15, Nabitab 0.18.0)

Extra memory (working set) used to open the same page, the English Wikipedia article on Rust, measured about 5 to 9 seconds after loading. Every tool ran with no browser extensions.

| | Nabitab | Playwright | agent-browser | ego | Aside |
|---|---|---|---|---|---|
| Extra memory | **about 160 MB** | 665 MB | 979 MB | 761 to 780 MB | about 1,100 MB |
| Compared with Nabitab | **1×** | 4.2× | 6.1× | 4.8× | 6.9× |
| What runs | One tab in the Chrome you already have, plus the host (12 MB) | Headless Chromium and a Node daemon | Headless Chromium and a daemon | A whole ego browser | A whole Aside browser (870 to 970 MB) and its daemon (about 180 MB) |

- Nabitab adds one tab to the Chrome you already run. The other tools start a whole browser, with its own browser, GPU, and network processes. Starting a second plain Chrome with no extensions takes about 700 MB by itself.
- Nabitab: the tab's renderer was measured as the Chrome process that disappears when the tab closes. The same page in a clean Chrome profile took 139 to 150 MB, plus 12 MB for the host. In the user's Chrome with extensions, the same tab took about 210 MB, because other extensions inject scripts into the page.
- ego and Aside were started with `--disable-extensions` and an empty temporary profile, twice each. With their usual profiles (13 and up to 12 extensions), they used about 1,740 MB and 2,040 MB. Playwright and agent-browser run without extensions by default and were measured once.
- In real use each tool also runs the extensions in its profile, so the gap grows with the number of extensions you have.

| | 0.10.1 | 0.11.0 | 0.12.0 | 0.13.0 |
|---|---|---|---|---|
| First launch | 1,369 ms | 327 ms | 327 ms | **95 ms** |
| Form fill | 384 ms | 106 ms | 255 ms (method changed) | **90 ms** |
| Infinite scroll, 60 items | 6,153 ms | 1,427 ms | 1,496 ms | **1,445 ms** |
| X feed, 10 posts | 9.6 s | 4.2 s | 6.4 s | **0.9 s** |

| Version | Cause | Fix |
|---|---|---|
| 0.11.0 | Polled for navigation completion, and waited up to 1 second before starting | Uses tab events directly |
| 0.11.0 | Infinite-scroll scraping waited a fixed time on every scroll | Moves on as soon as the list changes, and waits only at the end of the document |
| 0.11.0 to 0.12.0 | A fixed 50 ms wait before clicks; waits and Backspace when clearing a field | Checks movement only during animations, and overwrites the selection directly |
| 0.12.0 | Saw the old page right after a click or Enter | Waits for the navigation that the action started |
| 0.13.0 | Clicking a form field triggered Chrome autofill, delaying input handling for about 200 ms | `type` and `paste` focus text fields instead of clicking them |
| 0.13.0 | Social-feed scraping applied pacing on every scroll | Applies it only near the end of the document, where the next batch loads |
| 0.13.0 | Waited 200 ms when opening a blank page in a new window's empty tab | Returns immediately |

## Takeaways

- **Logins**: Nabitab is the only tool that uses the user's Chrome logins live. ego and Aside also work while logged in, but through a separate login in their own browser or a one-time copy, which drifts from Chrome.
- **Bot protection**: only Nabitab passed all 5 bot-protected sites. The headless tools (Playwright and agent-browser) were blocked on Reddit, G2, and Zillow, and failed the automation checks.
- **Tokens**: Nabitab has the smallest default snapshot (on the same Reddit thread, about 1/12 of Aside's and 1/5 of ego's).
- **Accuracy**: Nabitab, Playwright, and Aside passed all 7 checks.
- **Memory**: Nabitab adds about 160 MB to open a page. The other tools start a whole browser and use 4 to 7 times as much.
- **Speed**: Nabitab is fastest at first launch, infinite-scroll scraping, the Reddit read, and the X feed. Aside leads on snapshot and agent-browser on form fill, by small margins.

## Limitations

- Each tool ran once (except snapshot, averaged over 10, and form fill, the median of 5).
- The user was using the same Chrome during the run, which may have affected Nabitab's numbers, since Nabitab shares that Chrome.
- Aside also has its own agent (`aside exec`), but only the REPL was measured, so that every tool was driven by an external agent under the same conditions.
- Not measured: how quickly a Chrome login change is reflected (it requires logging out, so it is described instead). Agent task success rates were measured separately in [agent/README.md](agent/README.md).
