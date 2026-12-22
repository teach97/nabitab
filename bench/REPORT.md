# Browser automation tool benchmark (2026-12-15)

**English** | [한국어](REPORT.ko.md)

> Results of an agent completing 20 real web tasks end to end (time per task, full success rate, and cost) are in [agent/README.md](agent/README.md). Nabitab ranks first on all three: 100%, 11.0 s, $0.0021.

Nabitab 0.20.3, Playwright CLI 0.1.22, agent-browser 0.38.2, ego lite 0.6.4, and Aside 2.0 (CLI 2.26) ran the same scenarios in one session on 2026-12-15. Nabitab's extension was loaded from the repository folder, which already held unreleased UI changes made after 0.20.3 (idle label, Japanese and Chinese fonts, panel button link; commit 05e1302); the command-speed code is the same as 0.20.3. The previous runs (Nabitab 0.20.1 on 2026-12-15 and 0.13.0 on 2026-12-14) are kept in the raw data. The script is [run.mjs](run.mjs) and the raw data is in [results/](results/).

![Benchmark summary](agent/benchmark-hero.png)

The same results as a table and charts. The source is [report.html](report.html), and each image is a section of that page captured in a browser at 1.5× scale.

![Benchmark table](benchmark-table.png)

![Overall pass rate vs. task time](benchmark-chart.png)

The overall pass rate counts 16 checks: 3 logins, 5 bot-protected sites, 1 Reddit thread, and 7 accuracy checks. Task time is the sum of first launch, form fill, infinite-scroll scraping, and the Reddit read (Playwright and agent-browser were blocked by Reddit, so that time is missing for them).

![Feature comparison](benchmark-features.png)

✓ and – in the feature table come from this measurement and each tool's public documentation. Cells we could not confirm are marked ?.

| Raw data | Contents |
|---|---|
| `2026-12-15T14-35-03` | **Current comparison**: five tools, Nabitab 0.20.3 |
| `2026-12-15T11-19-28` | Previous comparison: five tools, Nabitab 0.20.1 |
| `2026-12-15T10-18` to `11-04` | Nabitab only, before and after the 0.20.1 speed changes (10 runs) |
| `09-12-23` | Earlier comparison (2026-12-14): five tools, Nabitab 0.13.0 |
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
| Instagram / X / Gmail | ✅ ✅ ✅ | ❌ ❌ ❌ | ❌ ❌ ❌ | ✅ ✅ ✅ | ✅ ❌ ❌ |
| Where the login comes from | **The user's Chrome profile (shared live)** | None | None | ego's own profile | A profile copied once from Chrome |
| After logging in or out in Chrome | **Reflected immediately** | — | — | Not reflected | Not reflected (Aside sync is between Aside installs only) |

- Aside's X and Gmail sessions, copied from Chrome before the previous run, had expired by this run. This is the drift a one-time copy causes; on 2026-12-14 all three were logged in.

### 2. Bot protection

| Site (protection) | Nabitab | Playwright | agent-browser | ego | Aside |
|---|---|---|---|---|---|
| nowsecure.nl (Cloudflare) | ✅ | ✅ | ✅ | ✅ | ✅ |
| G2 (DataDome) | ✅ | ❌ | ❌ | ✅ | ✅ |
| Indeed | ✅ | ✅ | ✅ | ✅ | ✅ |
| Crunchbase | ✅ | ✅ | ✅ | ✅ | ✅ |
| Zillow (PerimeterX) | ✅ | ❌ | ❌ | ✅ | ✅ |
| **Passed (of 5)** | **5** | 3 | 3 | **5** | **5** |
| Reddit thread read | ✅ 94 comments | ❌ blocked | ❌ blocked | ✅ 94 comments | ✅ 94 comments |
| sannysoft failed checks | **0** | 3 | 4 (`webdriver: true`) | **0** | **0** |

- G2 let ego and Aside through this time (both were blocked on 2026-12-14). G2 reacts to the pace and history of visits, so single runs vary.
- Indeed showed a Cloudflare check after many visits in a short time while Nabitab was being measured repeatedly that evening; in this run every tool passed.
- Aside received 37 of 94 Reddit comments in the previous run and all 94 in this one.

### 3. Agent cost (tokens)

| | Nabitab | Playwright | agent-browser | ego | Aside |
|---|---|---|---|---|---|
| Default snapshot, Reddit thread | **1,147 chars** | (block page) | (block page) | 6,281 chars | 14,020 chars |
| Default snapshot, DCinside post (earlier run) | **1,325 chars** | 107,408 chars | 27,302 chars | 3,036 chars | — |
| Calls for infinite-scroll scraping | **1** | **1** | 27 | **1** | **1** |

- The default snapshot is what an agent receives when it first looks at a page. Nabitab returns only the visible part (`snap --all` returns everything). agent-browser was measured with `-i`, and Aside with the interactive snapshot (`interactive: true`) that its guide recommends first.
- Reddit's signed-in page chrome varies between runs: Nabitab's snapshot was 2,166 characters in the previous run and 1,147 in this one, 1/5.5 of ego's 6,281 and 1/12.2 of Aside's 14,020.

### 4. Accuracy and compatibility

| | Nabitab | Playwright | agent-browser | ego | Aside |
|---|---|---|---|---|---|
| Cross-origin iframe | ✅ | ✅ | ✅ (refs) | ✅ | ❌ |
| Shadow DOM | ✅ | ✅ | ✅ (refs) | ✅ | ✅ |
| confirm / prompt | ✅ / ✅ | ✅ / ✅ | ✅ / ✅ | ✅ / ✅ | ✅ / ✅ |
| File upload | ✅ | ✅ | ✅ | ✅ | ✅ (session-folder files only) |
| Late-appearing element (auto-wait) | ✅ | ✅ | ❌ | ❌ | ✅ |
| Clear and type in a rich editor (Lexical) | ✅ | ✅ | ❌ | ✅ | ✅ |
| **Total (of 7)** | **7** | **7** | 5 | 6 | 6 |

- Aside's cross-origin iframe check passed on 2026-12-14 with the same steps and failed in this run.

### 5. Disruption

| | Nabitab | Playwright | agent-browser | ego | Aside |
|---|---|---|---|---|---|
| Focus taken by windows the tool created | **0** | **0** | **0** | **0** | **0** |

- The benchmark records the foreground window's handle every 100 ms (not its title). The row counts switches to windows that appeared during the run and were gone after cleanup, which separates focus taken by the tool from the user's own window changes. Earlier runs counted title changes too, so their numbers are not comparable.
- Nabitab opens its dedicated window without focusing it. ego and Aside use their own browser windows.

### 6. Speed

| | Nabitab | Playwright | agent-browser | ego | Aside |
|---|---|---|---|---|---|
| First launch | **122 ms** | 1,134 ms | 809 ms | 507 ms | 36,862 ms |
| Single snapshot (average) | 37 ms | 440 ms | 53 ms | 169 ms | **14 ms** |
| Form fill (median) | **117 ms**, 3 calls | 1,915 ms, 1 call | 131 ms, 3 calls | 435 ms, 1 call | 579 ms, 1 call |
| Infinite scroll, 60 items | **1,397 ms** | 4,382 ms | 3,447 ms | 4,337 ms | 11,462 ms |
| Reddit thread read | 2,576 ms | (blocked) | (blocked) | 2,997 ms | **2,345 ms** (94 comments) |
| X feed scraping, 10 posts | **1,065 ms** | N/A | N/A | 1,998 ms | Failed (logged out) |

- First-launch time varies between runs with the state of the PC (a plain `hostname.exe` took 21 to 37 ms that day, and Nabitab's first launch went from 99 ms in the 0.20.1 run to 122 ms in this one). Compare tools within this run, not against the previous one.
- Aside's first launch includes starting its MCP server and opening the first tab. In both 2026-12-15 runs it also included starting the Aside browser (21,771 ms and 36,862 ms); the version was the same, and the cause of the difference was not found. Aside has the fastest snapshot.
- Checks that involve the network vary by hundreds of milliseconds between runs. Nabitab's full Reddit read took 3,441 ms in the previous run and 2,576 ms in this one with the same code, so the 231 ms gap to Aside (2,345 ms) is within run-to-run variance.

### 7. Memory (2026-12-15, Nabitab 0.18.0)

Extra memory (working set) used to open the same page, the English Wikipedia article on Rust, measured about 5 to 9 seconds after loading. Every tool ran with no browser extensions.

| | Nabitab | Playwright | agent-browser | ego | Aside |
|---|---|---|---|---|---|
| Extra memory | **about 160 MB** | 665 MB | 979 MB | 761 to 780 MB | about 1,100 MB |
| What runs | One tab in the Chrome you already have, plus the host (12 MB) | Headless Chromium and a Node daemon | Headless Chromium and a daemon | A whole ego browser | A whole Aside browser (870 to 970 MB) and its daemon (about 180 MB) |

- **What this measures**: the extra memory on a PC where Chrome is already open, which is the usual case. Nabitab adds one tab to that Chrome; the other tools start a second browser, with its own browser, GPU, and network processes. Starting a plain Chrome with no extensions takes about 700 MB by itself.
- ego lite and Aside are also meant to be used as a main browser. If you use one of them instead of Chrome, the fair comparison is different: on 2026-12-21, starting the browser took about 700 MB for Chrome and about 720 MB for ego lite, and one more page in an already open browser took 148 to 181 MB for Nabitab (Chrome with only the Nabitab extension) and about 210 MB for ego lite (its everyday profile). See [the recheck](agent/results/2026-12-21-ego-recheck/README.md).
- Nabitab: the tab's renderer was measured as the Chrome process that disappears when the tab closes. The same page in a clean Chrome profile took 139 to 150 MB, plus 12 MB for the host. In the user's Chrome with extensions, the same tab took about 210 MB, because other extensions inject scripts into the page.
- ego and Aside were started with `--disable-extensions` and an empty temporary profile, twice each. With their usual profiles (13 and up to 12 extensions), they used about 1,740 MB and 2,040 MB. Playwright and agent-browser run without extensions by default and were measured once.
- In real use each tool also runs the extensions in its profile, so the gap grows with the number of extensions you have.

| | 0.10.1 | 0.11.0 | 0.12.0 | 0.13.0 | 0.20.1 | 0.20.3 |
|---|---|---|---|---|---|---|
| First launch | 1,369 ms | 327 ms | 327 ms | **95 ms** | 99 ms | 122 ms |
| Form fill | 384 ms | 106 ms | 255 ms (method changed) | **90 ms** | 126 ms | 117 ms |
| Infinite scroll, 60 items | 6,153 ms | 1,427 ms | 1,496 ms | 1,445 ms | 1,672 ms | **1,397 ms** |
| X feed, 10 posts | 9.6 s | 4.2 s | 6.4 s | 0.9 s | **0.7 s** | 1.1 s |

- 0.20.1 cut Nabitab's form fill from a median of 136 ms (0.20.0, 2 runs) to 120 ms (0.20.1, 9 runs), with clicks inside the extension going from 11–14 ms to 7–9 ms and a cleared `type` from 9–10 ms to 5–7 ms. 0.20.2 and 0.20.3 changed only the UI and output languages, not the command-speed code, yet between the 0.20.1 and 0.20.3 five-tool runs the times moved from 99 to 122 ms for first launch, 126 to 117 ms for form fill, 1,672 to 1,397 ms for scroll, and 0.7 to 1.1 s for the X feed.

| Version | Cause | Fix |
|---|---|---|
| 0.11.0 | Polled for navigation completion, and waited up to 1 second before starting | Uses tab events directly |
| 0.11.0 | Infinite-scroll scraping waited a fixed time on every scroll | Moves on as soon as the list changes, and waits only at the end of the document |
| 0.11.0 to 0.12.0 | A fixed 50 ms wait before clicks; waits and Backspace when clearing a field | Checks movement only during animations, and overwrites the selection directly |
| 0.12.0 | Saw the old page right after a click or Enter | Waits for the navigation that the action started |
| 0.13.0 | Clicking a form field triggered Chrome autofill, delaying input handling for about 200 ms | `type` and `paste` focus text fields instead of clicking them |
| 0.13.0 | Social-feed scraping applied pacing on every scroll | Applies it only near the end of the document, where the next batch loads |
| 0.13.0 | Waited 200 ms when opening a blank page in a new window's empty tab | Returns immediately |
| 0.20.1 | A click sent mouse move, press, and release one at a time, waiting for each reply | Sends them back to back and waits for the replies together, as Puppeteer does |
| 0.20.1 | `type --clear` focused the field and then selected its text in a second page call | Focuses and selects in one call |
| 0.20.1 | The host wrote the command history file before replying | Replies first, then writes the history |

## Takeaways

- **Logins**: Nabitab is the only tool that uses the user's Chrome logins live. ego and Aside also work while logged in, but through a separate login in their own browser or a one-time copy, which drifts from Chrome.
- **Bot protection**: Nabitab passed all 5 bot-protected sites and read all 94 Reddit comments in all three five-tool runs (0.13.0, 0.20.1, 0.20.3); ego and Aside passed 5 sites in both runs on 2026-12-15 and 4 on 2026-12-14. The headless tools (Playwright and agent-browser) were blocked on Reddit, G2, and Zillow, and failed the automation checks.
- **Tokens**: Nabitab has the smallest default snapshot (on the same Reddit thread, about 1/5.5 of ego's and 1/12.2 of Aside's).
- **Accuracy**: Nabitab and Playwright passed all 7 checks.
- **Memory**: On a PC where Chrome is already open, Nabitab adds about 160 MB to open a page; the other tools start a second browser and add 665 MB to about 1,100 MB. If ego lite or Aside is your main browser instead of Chrome, one more page costs about the same as with Nabitab.
- **Speed**: Nabitab is fastest at first launch, form fill, infinite-scroll scraping, and the X feed. Aside has the fastest snapshot. The full Reddit read of Nabitab, ego, and Aside (2.3 to 3.0 s) is within run-to-run variance.

## Limitations

- Each tool ran once (except snapshot, averaged over 10, and form fill, the median of 5). Nabitab alone was also run 10 times that day (see the raw data).
- The user was using the same Chrome during the run, which may have affected Nabitab's numbers, since Nabitab shares that Chrome.
- Aside also has its own agent (`aside exec`), but only the REPL was measured, so that every tool was driven by an external agent under the same conditions.
- Not measured: how quickly a Chrome login change is reflected (it requires logging out, so it is described instead). Agent task success rates were measured separately in [agent/README.md](agent/README.md).
