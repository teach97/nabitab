//! `nabitab mcp`: stdio MCP 서버입니다. 도구 호출을 CLI와 같은 경로로 호스트에 전달합니다.

use serde_json::{json, Value};
use std::io::{self, BufRead, Write};
use std::sync::OnceLock;

/// 이 MCP 서버가 쓰는 작업 공간입니다. Claude 세션마다 MCP 서버가 따로 실행되므로 공간도 세션마다 나뉩니다.
static SPACE: OnceLock<String> = OnceLock::new();
/// 이 서버를 켠 에이전트의 이름입니다(initialize의 clientInfo). 사용자 패널에서 누가 쓰는 창인지 보여 줍니다.
static AGENT: OnceLock<String> = OnceLock::new();

const INSTRUCTIONS: &str = "Drives tabs in an agent-only window of the user's real Chrome profile (with its logged-in sessions). \
Get element refs (e12) with snapshot, then use them in click and type. Refs expire when the page changes, so run snapshot again. \
Targets can also be selectors instead of refs: text=words, text=\"exact words\", role=button[name=\"name\"], role=button[name*=\"part\"], css=selector, optionally ending with >> nth=N. \
click and type wait until the target appears and can be used. If an alert, confirm, or prompt opens, the result says so, and you must handle it with dialog before the next action. \
Group several actions with batch to save round trips. \
This server uses its own workspace (window), so it never mixes with other agents' tabs. \
If the user allows it in settings, tabs also lists the user's own tabs; pass a tab number to read or act on one of them without bringing it to the front. \
If tabs says \"Use your open tabs first\" is on, check the user's tabs before opening a page; navigate then reuses a user's tab that already shows the address and tells you its number. The window closes when the server ends (unless it was handed to the user with handoff). \
The user watches a panel that lists your work: name it with task (action start) when you begin, and when everything the user asked for is finished, call task (action done) with a one-line result in the user's language. \
For anything the other tools cannot do, send a raw CDP command with cdp. \
When the user presses Stop in the agent window or you call handoff, the workspace passes to the user and action tools are refused. Use reclaim only after the user confirms they are done.";

/// 프로세스가 더 이상 없는 MCP 서버의 작업 공간(mcp-<pid>)을 release로 닫습니다.
/// release는 사용자에게 넘어간 공간을 닫지 않습니다. 크롬이 꺼져 있으면 아무것도 하지 않습니다.
fn reap_stale_spaces() {
    let Ok(list) = crate::request("spaces", json!({ "argv": [] })) else { return };
    let text = list["result"].as_str().unwrap_or_default();
    for line in text.lines() {
        let name = line.trim_start_matches(['*', ' ']).split(':').next().unwrap_or_default();
        let Some(pid) = name.strip_prefix("mcp-").and_then(|p| p.parse::<u32>().ok()) else { continue };
        if pid != std::process::id() && !nabitab_alive(pid) {
            let _ = crate::request("release", json!({ "argv": [], "space": name }));
        }
    }
}

/// pid가 살아 있는 nabitab 프로세스인지 확인합니다. pid가 다른 프로그램에 다시 쓰인 경우도 죽은 것으로 봅니다.
#[cfg(windows)]
fn nabitab_alive(pid: u32) -> bool {
    type Handle = *mut core::ffi::c_void;
    #[link(name = "kernel32")]
    extern "system" {
        fn OpenProcess(access: u32, inherit: i32, pid: u32) -> Handle;
        fn QueryFullProcessImageNameW(h: Handle, flags: u32, name: *mut u16, size: *mut u32) -> i32;
        fn GetExitCodeProcess(h: Handle, code: *mut u32) -> i32;
        fn CloseHandle(h: Handle) -> i32;
    }
    const QUERY_LIMITED: u32 = 0x1000;
    const STILL_ACTIVE: u32 = 259;
    unsafe {
        let h = OpenProcess(QUERY_LIMITED, 0, pid);
        if h.is_null() {
            // 권한이 없어 열 수 없는 프로세스는 nabitab가 아닙니다(nabitab는 같은 사용자로 실행됩니다).
            return false;
        }
        let mut code = 0u32;
        let mut buf = [0u16; 1024];
        let mut len = buf.len() as u32;
        let running = GetExitCodeProcess(h, &mut code) != 0 && code == STILL_ACTIVE;
        let named = QueryFullProcessImageNameW(h, 0, buf.as_mut_ptr(), &mut len) != 0;
        CloseHandle(h);
        let exe = String::from_utf16_lossy(&buf[..len as usize]).to_lowercase();
        running && named && exe.rsplit(['\\', '/']).next().is_some_and(|f| f.starts_with("nabitab"))
    }
}

#[cfg(not(windows))]
fn nabitab_alive(pid: u32) -> bool {
    // ps로 그 pid의 실행 파일 이름을 봅니다(macOS에는 /proc이 없습니다).
    std::process::Command::new("ps")
        .args(["-p", &pid.to_string(), "-o", "comm="])
        .output()
        .map(|o| String::from_utf8_lossy(&o.stdout).trim().rsplit('/').next().is_some_and(|f| f.starts_with("nabitab")))
        .unwrap_or(false)
}

pub fn run(space: Option<String>) {
    let space = space
        .or_else(|| std::env::var("NABITAB_SPACE").ok())
        .unwrap_or_else(|| format!("mcp-{}", std::process::id()));
    SPACE.set(space.clone()).ok();
    // 강제로 종료된 이전 MCP 서버가 남긴 작업 공간 창을 정리합니다. 시작을 늦추지 않도록 따로 돌립니다.
    std::thread::spawn(reap_stale_spaces);
    serve();
    // 클라이언트가 연결을 끊으면 이 서버의 작업 공간 창을 닫습니다. 크롬이 꺼져 있으면 할 일이 없습니다.
    // 사이드 채팅은 질문마다 서버가 새로 뜨므로 창을 남겨 다음 질문에서 이어서 씁니다(NABITAB_KEEP_SPACE).
    if std::env::var_os("NABITAB_KEEP_SPACE").is_none() {
        let _ = crate::request("release", json!({ "argv": [], "space": space }));
    }
}

fn serve() {
    let mut out = io::stdout().lock();
    for line in io::stdin().lock().lines() {
        let Ok(line) = line else { break };
        let Ok(msg) = serde_json::from_str::<Value>(&line) else { continue };
        let Some(id) = msg.get("id").cloned() else { continue }; // 알림에는 응답하지 않습니다.
        let p = &msg["params"];
        let reply = match msg["method"].as_str().unwrap_or("") {
            "initialize" => {
                AGENT.set(agent_name(&p["clientInfo"])).ok();
                json!({ "jsonrpc": "2.0", "id": id, "result": {
                "protocolVersion": p["protocolVersion"].as_str().unwrap_or("2025-06-18"),
                "capabilities": { "tools": {} },
                "serverInfo": { "name": "nabitab", "version": env!("CARGO_PKG_VERSION") },
                "instructions": INSTRUCTIONS,
            }})
            }
            "ping" => json!({ "jsonrpc": "2.0", "id": id, "result": {} }),
            "tools/list" => json!({ "jsonrpc": "2.0", "id": id, "result": { "tools": tools() } }),
            "tools/call" => json!({ "jsonrpc": "2.0", "id": id, "result": call(p["name"].as_str().unwrap_or(""), &p["arguments"]) }),
            m => json!({ "jsonrpc": "2.0", "id": id, "error": { "code": -32601, "message": t!("지원하지 않는 메서드입니다: {m}", "Unsupported method: {m}", "サポートされていないメソッドです: {m}", "不支持的方法：{m}") } }),
        };
        let _ = writeln!(out, "{reply}");
        let _ = out.flush();
    }
}

/// 에이전트가 알려 준 표시 이름을 쓰고, 없으면 내부 이름을 읽기 좋게 바꿉니다(codex-mcp-client -> Codex).
fn agent_name(info: &Value) -> String {
    if let Some(title) = info["title"].as_str().filter(|t| !t.trim().is_empty()) {
        return title.trim().to_string();
    }
    let name = info["name"].as_str().unwrap_or_default();
    name.strip_suffix("-mcp-client").unwrap_or(name).split(['-', '_', ' ']).filter(|w| !w.is_empty())
        .map(|w| { let mut c = w.chars(); c.next().map(|f| f.to_uppercase().chain(c).collect::<String>()).unwrap_or_default() })
        .collect::<Vec<_>>().join(" ")
}

fn tools() -> Value {
    let tab = json!({ "type": "integer", "description": "Tab number. Defaults to the active tab of the agent window. Can also be one of the user's own tabs listed by tabs, if the user allows it" });
    let tool = |name: &str, desc: &str, props: Value, required: &[&str]| {
        let mut props = props;
        if !["handoff", "batch", "reclaim", "inbox", "task"].contains(&name) {
            props["tab"] = tab.clone();
        }
        json!({ "name": name, "description": desc, "inputSchema": { "type": "object", "properties": props, "required": required } })
    };
    json!([
        tool("navigate", "Go to a URL.", json!({
            "url": { "type": "string" },
            "new_tab": { "type": "boolean", "description": "If true, open in a new tab." } }), &["url"]),
        tool("snapshot", "Return the actionable elements with their refs (e12), including Shadow DOM and iframes.", json!({
            "all": { "type": "boolean", "description": "If true, include off-screen elements." } }), &[]),
        tool("click", "Click a target (ref, \"x,y\" coordinates, or selector).", json!({
            "target": { "type": "string" }, "double": { "type": "boolean", "description": "If true, double-click" },
            "timeout": { "type": "integer", "description": "How long to wait (ms). Default 5000" } }), &["target"]),
        tool("hover", "Move the mouse over a target.", json!({ "target": { "type": "string" } }), &["target"]),
        tool("drag", "Drag the from target and drop it on the to target.", json!({ "from": { "type": "string" }, "to": { "type": "string" } }), &["from", "to"]),
        tool("select", "Choose in a select element by value, visible label, or #index (from 0). Several values if it is multiple.", json!({
            "target": { "type": "string" }, "values": { "type": "array", "items": { "type": "string" } } }), &["target", "values"]),
        tool("upload", "Put files into a file input (even hidden) or a button that opens a file picker.", json!({
            "target": { "type": "string" }, "files": { "type": "array", "items": { "type": "string" }, "description": "File paths" } }), &["target", "files"]),
        tool("inbox", "Read the pages (URL, title, text), selected text, links, and images the user sent from their own tabs with right-click > 'Send to Nabitab agent'. Use it when the user says they sent you something. mode: new (default, only unread items, then marks them read), all, clear", json!({
            "mode": { "type": "string", "enum": ["new", "all", "clear"] } }), &[]),
        tool("task", "Tell the user what you are working on. Their panel lists every agent window and cannot tell a finished one from one that is still thinking, so call start with a short name when you begin and done with a one-line result once everything the user asked for is finished. Write in the user's language. If the user still has to act in the window (log in, review, submit), call done or start first, then handoff.", json!({
            "action": { "type": "string", "enum": ["start", "done"] },
            "text": { "type": "string", "description": "start: what you are doing, in a few words. done: the result in one line" } }), &["action"]),
        tool("downloads", "Show recent files downloaded by agent tabs and where they were saved.", json!({
            "wait": { "type": "boolean", "description": "If true, wait until downloads in progress finish." }, "timeout": { "type": "integer" } }), &[]),
        tool("type", "Type text. If ref (a ref or selector) is given, click it first.", json!({
            "text": { "type": "string" }, "ref": { "type": "string" },
            "clear": { "type": "boolean", "description": "If true, clear the existing content." }, "timeout": { "type": "integer" } }), &["text"]),
        tool("paste", "Paste text. Rich editors (post and comment boxes, etc.) get a paste event so formatting and editor behavior work; other fields get normal input. The user's clipboard is not used.", json!({
            "text": { "type": "string" }, "ref": { "type": "string", "description": "A ref or selector. If given, click it first." },
            "html": { "type": "string", "description": "Formatted content (text/html)" }, "timeout": { "type": "integer" } }), &["text"]),
        tool("press", "Press a key. e.g. Enter, Escape, Control+a", json!({ "key": { "type": "string" } }), &["key"]),
        tool("scroll", "Scroll.", json!({ "amount": { "type": "string", "description": "up, down, or a number of pixels. Default down" } }), &[]),
        tool("wait", "Wait for ms to pass, or until text, selector, or url (part of the URL) appears (or disappears with gone). Give only one.", json!({
            "ms": { "type": "integer" }, "text": { "type": "string" }, "selector": { "type": "string" }, "url": { "type": "string" },
            "js": { "type": "string", "description": "A JavaScript expression to wait on until it is true in the page (may be a Promise)" },
            "gone": { "type": "boolean" }, "timeout": { "type": "integer", "description": "Default 10000" } }), &[]),
        tool("dialog", "Handle an open alert, confirm, or prompt.", json!({
            "action": { "type": "string", "enum": ["accept", "dismiss"] }, "text": { "type": "string", "description": "The value to enter in a prompt" } }), &["action"]),
        tool("text", "Read the page body (or a target element) as text. Headings are #, lists -, links [text](url). Includes off-screen content.", json!({
            "target": { "type": "string", "description": "Defaults to main or body" }, "max": { "type": "integer", "description": "Maximum characters. Default 20000" } }), &[]),
        tool("extract", "Extract field values from each repeated item (posts, search results, etc.) and return a JSON list. Without fields, it extracts each item's text and first link.", json!({
            "items": { "type": "string", "description": "Item selector (e.g. css=article)" },
            "fields": { "type": "object", "additionalProperties": { "type": "string" }, "description": "name: a CSS selector inside the item. End with @attribute for an attribute value (href and src as absolute URLs); @attribute alone for the item's own attribute; an empty string for the item's text" },
            "limit": { "type": "integer", "description": "Default 100" } }), &["items"]),
        tool("collect", "Scroll down an infinite-scroll list and collect items without duplicates. Stops after two scrolls with no new items, or at limit or scrolls. On social sites the action pacing also applies between scrolls.", json!({
            "items": { "type": "string" }, "fields": { "type": "object", "additionalProperties": { "type": "string" } },
            "limit": { "type": "integer", "description": "Default 50" }, "scrolls": { "type": "integer", "description": "Maximum number of scrolls. Default 10" } }), &["items"]),
        tool("crawl", "Follow links within the same site (breadth-first) and collect each page's title and body text. It reads with the user's Chrome logins, so pages that need a login work too. Sites with pacing rules get a delay between pages. The result is a pages list (url, title, depth, text).", json!({
            "url": { "type": "string", "description": "Start URL" },
            "depth": { "type": "integer", "description": "How many link levels to follow from the start page. Default 2" },
            "limit": { "type": "integer", "description": "Maximum pages. Default 20, at most 200" },
            "max": { "type": "integer", "description": "Maximum characters per page. Default 3000" },
            "match": { "type": "string", "description": "Follow only URLs containing this string. A /regex/ also works" },
            "timeout": { "type": "integer", "description": "Overall time limit (ms). Default 120000" } }), &["url"]),
        tool("screenshot", "Return a screenshot image of the current tab (only the target element if given).", json!({
            "target": { "type": "string", "description": "Element to capture: a ref (e12) or selector (text=…, role=…, css=…)" },
            "restore": { "type": "boolean", "description": "If true, briefly restore a minimized window to capture it (it appears on the user's screen for a moment)." } }), &[]),
        tool("eval", "Run a JavaScript expression in the page and return the result.", json!({ "expression": { "type": "string" } }), &["expression"]),
        tool("tabs", "Manage tabs. action: list (default), use, close, back, forward, refresh", json!({
            "action": { "type": "string", "enum": ["list", "use", "close", "back", "forward", "refresh"] } }), &[]),
        tool("network", "Record and read network responses. start (filter: part of the URL, all: every type) → act → wait (filter) or list → body (index). Gets the raw data (JSON, etc.) before the page renders it. Chrome shows its debugging bar while recording, so stop when done.", json!({
            "action": { "type": "string", "enum": ["start", "list", "wait", "body", "stop"] },
            "filter": { "type": "string", "description": "A string contained in the URL" }, "index": { "type": "integer", "description": "Response number (#N) for body" },
            "all": { "type": "boolean", "description": "For start, record every type, not only XHR and fetch" },
            "timeout": { "type": "integer" }, "max": { "type": "integer", "description": "Maximum characters for body. Default 20000" } }), &["action"]),
        tool("mouse", "Control the mouse step by step (press and drag, right button, wheel at a point, etc.). Coordinates are CSS pixels in the viewport.", json!({
            "action": { "type": "string", "enum": ["move", "down", "up", "wheel"] }, "x": { "type": "number" }, "y": { "type": "number" },
            "button": { "type": "string", "enum": ["left", "right", "middle"] }, "dy": { "type": "number", "description": "Vertical wheel amount (default 100)" }, "dx": { "type": "number" } }), &["action", "x", "y"]),
        tool("key", "Hold down or release a key. While a modifier (Shift, etc.) is held, click and press include it.", json!({
            "action": { "type": "string", "enum": ["down", "up"] }, "key": { "type": "string" } }), &["action", "key"]),
        tool("logs", "Record and read console and error logs. start → act → list (level: error|warning). By default only browser messages (network failures, CSP, etc.). console: true also captures console.* output and exceptions, but sites can detect it, so use it only to debug the user's own web app. stop when done.", json!({
            "action": { "type": "string", "enum": ["start", "list", "clear", "stop"] },
            "console": { "type": "boolean" }, "level": { "type": "string", "enum": ["error", "warning"] }, "limit": { "type": "integer" } }), &["action"]),
        tool("pdf", "Save the current tab as PDF and return the file path.", json!({
            "path": { "type": "string", "description": "Where to save. Defaults to ~/.nabitab/pdf/" } }), &[]),
        tool("reclaim", "Take back a workspace that passed to the user. Use it only after the user confirms they are done.", json!({}), &[]),
        tool("handoff", "Bring the agent window to the front and hand it to the user (when a login or verification is needed).", json!({}), &[]),
        tool("cdp", "Send a raw CDP command to the current tab and return the result. Chrome does not allow browser-level commands (Browser.*, Target.createTarget, etc.). Avoid Runtime.enable: it can trigger automation detection.", json!({
            "method": { "type": "string", "description": "e.g. Page.getLayoutMetrics" }, "params": { "type": "object" } }), &["method"]),
        tool("batch", "Run several tools in order. Stops at the first step that fails.", json!({
            "steps": { "type": "array", "items": { "type": "object", "properties": {
                "tool": { "type": "string" }, "args": { "type": "object" } }, "required": ["tool"] } } }), &["steps"]),
    ])
}

fn call(name: &str, a: &Value) -> Value {
    let (content, failed) = if name == "batch" {
        batch(a)
    } else {
        match step(name, a) {
            Ok(c) => (c, false),
            Err(e) => (vec![text(e)], true),
        }
    };
    json!({ "content": content, "isError": failed })
}

fn batch(a: &Value) -> (Vec<Value>, bool) {
    let Some(steps) = a["steps"].as_array() else {
        return (vec![text(t!("steps 배열이 필요합니다.", "A steps array is required.", "steps 配列が必要です。", "需要 steps 数组。"))], true);
    };
    let mut content = Vec::new();
    for (i, s) in steps.iter().enumerate() {
        let name = s["tool"].as_str().unwrap_or("");
        let result = if name == "batch" { Err(t!("batch 안에 batch를 넣을 수 없습니다.", "batch cannot contain batch.", "batch の中に batch は入れられません。", "batch 中不能再包含 batch。")) } else { step(name, &s["args"]) };
        match result {
            Ok(items) => content.extend(items.into_iter().map(|mut item| {
                if let Some(t) = item["text"].as_str() {
                    item["text"] = json!(format!("{}. {name}: {t}", i + 1));
                }
                item
            })),
            Err(e) => {
                content.push({ let n = i + 1; text(t!("{n}. {name} 실패: {e}", "{n}. {name} failed: {e}", "{n}. {name} 失敗: {e}", "{n}. {name} 失败：{e}")) });
                return (content, true);
            }
        }
    }
    (content, false)
}

fn text(s: String) -> Value {
    json!({ "type": "text", "text": s })
}

fn strings(v: &Value) -> Vec<String> {
    v.as_array().into_iter().flatten().filter_map(|s| s.as_str().map(str::to_string)).collect()
}

/// 도구 하나를 확장 명령으로 바꿔 실행합니다.
fn step(name: &str, a: &Value) -> Result<Vec<Value>, String> {
    let req = |k: &str| a[k].as_str().map(str::to_string).ok_or_else(|| t!("{k} 값이 필요합니다.", "{k} is required.", "{k} が必要です。", "需要 {k}。"));
    let (cmd, argv): (&str, Vec<String>) = match name {
        "navigate" => (if a["new_tab"].as_bool() == Some(true) { "open" } else { "go" }, vec![req("url")?]),
        "snapshot" => ("snap", vec![]),
        "click" => (if a["double"].as_bool() == Some(true) { "dblclick" } else { "click" }, vec![req("target")?]),
        "hover" => ("hover", vec![req("target")?]),
        "drag" => ("drag", vec![req("from")?, req("to")?]),
        "select" => ("select", [req("target")?].into_iter().chain(strings(&a["values"])).collect()),
        "upload" => ("upload", [req("target")?].into_iter().chain(crate::upload_paths(&strings(&a["files"]))?).collect()),
        "downloads" => ("downloads", vec![]),
        "inbox" => ("inbox", a["mode"].as_str().filter(|m| *m != "new").map(str::to_string).into_iter().collect()),
        "task" => ("task", [req("action")?].into_iter().chain(a["text"].as_str().map(str::to_string)).collect()),
        "type" => ("type", a["ref"].as_str().map(str::to_string).into_iter().chain([req("text")?]).collect()),
        "paste" => ("paste", a["ref"].as_str().map(str::to_string).into_iter().chain([req("text")?]).collect()),
        "press" => ("press", vec![req("key")?]),
        "scroll" => ("scroll", vec![a["amount"].as_str().unwrap_or("down").to_string()]),
        "wait" => ("wait", vec![if let Some(ms) = a["ms"].as_u64() {
            ms.to_string()
        } else if let Some(sel) = a["selector"].as_str() {
            // 접두어 없는 선택자는 CSS로 봅니다(접두어가 없으면 확장이 일반 텍스트로 해석합니다).
            if ["text=", "role=", "css="].iter().any(|p| sel.starts_with(p)) { sel.to_string() } else { format!("css={sel}") }
        } else if let Some(url) = a["url"].as_str() {
            format!("url={url}")
        } else if let Some(js) = a["js"].as_str() {
            format!("js={js}")
        } else {
            req("text").map_err(|_| t!("ms, text, selector, url 중 하나가 필요합니다.", "One of ms, text, selector, or url is required.", "ms、text、selector、url のいずれかが必要です。", "需要 ms、text、selector、url 之一。"))?
        }]),
        "dialog" => ("dialog", [req("action")?].into_iter().chain(a["text"].as_str().map(str::to_string)).collect()),
        "text" => ("text", a["target"].as_str().map(str::to_string).into_iter().collect()),
        "extract" | "collect" => (name, [req("items")?].into_iter().chain(
            a["fields"].as_object().into_iter().flatten().map(|(k, v)| format!("{k}={}", v.as_str().unwrap_or("")))).collect()),
        "crawl" => ("crawl", vec![req("url")?]),
        "screenshot" => ("shot", a["target"].as_str().map(str::to_string).into_iter().collect()),
        "logs" => ("log", [req("action")?].into_iter().chain(a["level"].as_str().map(str::to_string)).collect()),
        "pdf" => ("pdf", vec![]),
        "eval" => ("eval", vec![req("expression")?]),
        "tabs" => match a["action"].as_str().unwrap_or("list") {
            "list" => ("tabs", vec![]),
            "use" => ("use", vec![a["tab"].as_u64().ok_or_else(|| t!("use에는 tab 값이 필요합니다.", "use needs a tab value.", "use には tab の値が必要です。", "use 需要 tab 值。"))?.to_string()]),
            "close" => ("close", vec![]),
            "back" => ("back", vec![]),
            "forward" => ("forward", vec![]),
            "refresh" => ("refresh", vec![]),
            other => return Err(t!("알 수 없는 action입니다: {other}", "Unknown action: {other}", "不明な action です: {other}", "未知的 action：{other}")),
        },
        "handoff" => ("handoff", vec![]),
        "reclaim" => ("reclaim", vec![]),
        "network" => {
            let action = req("action")?;
            let extra = match action.as_str() {
                "body" => Some(a["index"].as_u64().ok_or_else(|| t!("body에는 index가 필요합니다.", "body needs an index.", "body には index が必要です。", "body 需要 index。"))?.to_string()),
                _ => a["filter"].as_str().map(str::to_string),
            };
            ("net", [action].into_iter().chain(extra).collect())
        }
        "mouse" => {
            let at = format!("{},{}", a["x"].as_f64().ok_or_else(|| t!("x가 필요합니다.", "x is required.", "x が必要です。", "需要 x。"))?, a["y"].as_f64().ok_or_else(|| t!("y가 필요합니다.", "y is required.", "y が必要です。", "需要 y。"))?);
            let mut v = vec![req("action")?, at];
            if a["action"].as_str() == Some("wheel") {
                v.push(a["dy"].as_f64().unwrap_or(100.0).to_string());
                v.push(a["dx"].as_f64().unwrap_or(0.0).to_string());
            }
            ("mouse", v)
        }
        "key" => ("key", vec![req("action")?, req("key")?]),
        "cdp" => ("cdp", [req("method")?].into_iter().chain(a["params"].is_object().then(|| a["params"].to_string())).collect()),
        _ => return Err(t!("알 수 없는 도구입니다: {name}", "Unknown tool: {name}", "不明なツールです: {name}", "未知的工具：{name}")),
    };
    let mut args = json!({ "argv": argv, "space": SPACE.get(), "agent": AGENT.get() });
    for k in ["tab", "timeout", "limit", "scrolls", "max", "depth"] {
        if let Some(n) = a[k].as_u64() {
            args[k] = json!(n);
        }
    }
    for k in ["all", "clear", "restore", "gone", "wait", "console"] {
        if a[k].as_bool() == Some(true) {
            args[k] = json!(true);
        }
    }
    if (name == "type" || name == "paste") && a["ref"].is_string() {
        args["has_target"] = json!(true);
    }
    for k in ["html", "button", "match"] {
        if let Some(v) = a[k].as_str() {
            args[k] = json!(v);
        }
    }
    let reply = crate::request(cmd, args)?;
    if reply["ok"].as_bool() != Some(true) {
        return Err(reply["error"].as_str().map(str::to_string).unwrap_or_else(|| t!("알 수 없는 오류입니다.", "Unknown error.", "不明なエラーです。", "未知错误。")));
    }
    let r = &reply["result"];
    if let Some(pdf) = r["pdf"].as_str() {
        let path = crate::save_base64(pdf, a["path"].as_str().map(std::path::PathBuf::from), "pdf", "pdf")?;
        return Ok(vec![{ let p = path.display(); text(t!("PDF를 저장했습니다: {p}", "Saved the PDF: {p}", "PDF を保存しました: {p}", "已保存 PDF：{p}")) }]);
    }
    Ok(vec![match r["png"].as_str() {
        Some(png) => json!({ "type": "image", "data": png, "mimeType": "image/png" }),
        None => text(r.as_str().map(str::to_string).unwrap_or_else(|| serde_json::to_string_pretty(r).unwrap())),
    }])
}
