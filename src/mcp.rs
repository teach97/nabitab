//! `nabitab mcp`: stdio MCP 서버입니다. 도구 호출을 CLI와 같은 경로로 호스트에 전달합니다.

use serde_json::{json, Value};
use std::io::{self, BufRead, Write};
use std::sync::OnceLock;

/// 이 MCP 서버가 쓰는 작업 공간입니다. Claude 세션마다 MCP 서버가 따로 실행되므로 공간도 세션마다 나뉩니다.
static SPACE: OnceLock<String> = OnceLock::new();

const INSTRUCTIONS: &str = "사용자의 실제 크롬 프로필(로그인 세션 포함)로 에이전트 전용 창의 탭을 조작합니다. \
snapshot으로 요소 참조(e12)를 얻은 뒤 click·type에 사용하십시오. 페이지가 바뀌면 참조가 만료되므로 snapshot을 다시 실행하십시오. \
대상에는 참조 대신 선택자도 쓸 수 있습니다: text=문구, text=\"정확한 문구\", role=button[name=\"이름\"], role=button[name*=\"일부\"], css=선택자, 끝에 >> nth=N. \
click·type은 대상이 나타나고 조작 가능해질 때까지 기다립니다. alert·confirm·prompt가 열리면 결과에 표시되며 dialog로 처리해야 다음 동작이 됩니다. \
여러 동작은 batch로 묶으면 왕복이 줄어듭니다. \
이 서버는 전용 작업 공간(창)을 쓰므로 다른 에이전트의 탭과 섞이지 않습니다. 서버가 끝나면 그 창을 닫습니다(handoff로 사용자에게 넘긴 경우는 제외). \
다른 도구로 안 되는 일은 cdp로 원시 CDP 명령을 보낼 수 있습니다. \
사용자가 에이전트 창을 직접 조작하거나 handoff하면 작업 공간이 사용자에게 넘어가 조작 도구가 거부됩니다. 사용자가 끝났다고 확인해 준 뒤에만 reclaim으로 되찾으십시오.";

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
            "initialize" => json!({ "jsonrpc": "2.0", "id": id, "result": {
                "protocolVersion": p["protocolVersion"].as_str().unwrap_or("2025-06-18"),
                "capabilities": { "tools": {} },
                "serverInfo": { "name": "nabitab", "version": env!("CARGO_PKG_VERSION") },
                "instructions": INSTRUCTIONS,
            }}),
            "ping" => json!({ "jsonrpc": "2.0", "id": id, "result": {} }),
            "tools/list" => json!({ "jsonrpc": "2.0", "id": id, "result": { "tools": tools() } }),
            "tools/call" => json!({ "jsonrpc": "2.0", "id": id, "result": call(p["name"].as_str().unwrap_or(""), &p["arguments"]) }),
            m => json!({ "jsonrpc": "2.0", "id": id, "error": { "code": -32601, "message": format!("지원하지 않는 메서드입니다: {m}") } }),
        };
        let _ = writeln!(out, "{reply}");
        let _ = out.flush();
    }
}

fn tools() -> Value {
    let tab = json!({ "type": "integer", "description": "탭 번호. 생략하면 에이전트 창의 활성 탭" });
    let tool = |name: &str, desc: &str, props: Value, required: &[&str]| {
        let mut props = props;
        if !["handoff", "batch", "reclaim", "inbox"].contains(&name) {
            props["tab"] = tab.clone();
        }
        json!({ "name": name, "description": desc, "inputSchema": { "type": "object", "properties": props, "required": required } })
    };
    json!([
        tool("navigate", "URL로 이동합니다.", json!({
            "url": { "type": "string" },
            "new_tab": { "type": "boolean", "description": "true면 새 탭에서 엽니다." } }), &["url"]),
        tool("snapshot", "조작 가능한 요소 목록과 참조(e12)를 반환합니다. Shadow DOM과 iframe을 포함합니다.", json!({
            "all": { "type": "boolean", "description": "true면 화면 밖 요소도 포함합니다." } }), &[]),
        tool("click", "대상(참조, \"x,y\" 좌표, 선택자)을 클릭합니다.", json!({
            "target": { "type": "string" }, "double": { "type": "boolean", "description": "true면 더블클릭" },
            "timeout": { "type": "integer", "description": "대기 시간(ms). 기본 5000" } }), &["target"]),
        tool("hover", "대상에 마우스를 올립니다.", json!({ "target": { "type": "string" } }), &["target"]),
        tool("drag", "from 대상을 to 대상에 끌어 놓습니다.", json!({ "from": { "type": "string" }, "to": { "type": "string" } }), &["from", "to"]),
        tool("select", "select 요소에서 값·보이는 이름·#순번(0부터)으로 고릅니다. multiple이면 여러 개.", json!({
            "target": { "type": "string" }, "values": { "type": "array", "items": { "type": "string" } } }), &["target", "values"]),
        tool("upload", "파일 입력(숨겨져 있어도) 또는 파일 선택 창을 여는 버튼에 파일을 넣습니다.", json!({
            "target": { "type": "string" }, "files": { "type": "array", "items": { "type": "string" }, "description": "파일 경로" } }), &["target", "files"]),
        tool("inbox", "사용자가 자기 탭에서 우클릭 > 'Nabitab 에이전트에게 전달하기'로 보낸 페이지(주소·제목·본문), 선택한 글, 링크, 이미지를 읽습니다. 사용자가 '보낸 것 봐줘'라고 하면 씁니다. mode: new(기본, 새로 온 것만 읽고 읽음 처리), all, clear", json!({
            "mode": { "type": "string", "enum": ["new", "all", "clear"] } }), &[]),
        tool("downloads", "에이전트 탭이 받은 최근 파일과 저장 경로를 보여 줍니다.", json!({
            "wait": { "type": "boolean", "description": "true면 진행 중인 다운로드가 끝날 때까지 기다립니다." }, "timeout": { "type": "integer" } }), &[]),
        tool("type", "텍스트를 입력합니다. ref(참조 또는 선택자)를 주면 먼저 클릭합니다.", json!({
            "text": { "type": "string" }, "ref": { "type": "string" },
            "clear": { "type": "boolean", "description": "true면 기존 내용을 지웁니다." }, "timeout": { "type": "integer" } }), &["text"]),
        tool("paste", "텍스트를 붙여 넣습니다. 리치 편집기(게시물·댓글 작성란 등)는 붙여넣기 이벤트로 처리해 서식과 편집기 동작이 살아나고, 그 밖에는 일반 입력으로 넣습니다. 사용자 클립보드는 쓰지 않습니다.", json!({
            "text": { "type": "string" }, "ref": { "type": "string", "description": "참조 또는 선택자. 주면 먼저 클릭합니다." },
            "html": { "type": "string", "description": "서식이 있는 내용(text/html)" }, "timeout": { "type": "integer" } }), &["text"]),
        tool("press", "키를 누릅니다. 예: Enter, Escape, Control+a", json!({ "key": { "type": "string" } }), &["key"]),
        tool("scroll", "스크롤합니다.", json!({ "amount": { "type": "string", "description": "up, down 또는 픽셀 수. 기본값 down" } }), &[]),
        tool("wait", "ms가 지나거나, text·selector·url(주소 일부)이 나타날(gone이면 사라질) 때까지 기다립니다. 하나만 주십시오.", json!({
            "ms": { "type": "integer" }, "text": { "type": "string" }, "selector": { "type": "string" }, "url": { "type": "string" },
            "js": { "type": "string", "description": "페이지에서 참이 될 때까지 기다릴 자바스크립트 식(Promise 가능)" },
            "gone": { "type": "boolean" }, "timeout": { "type": "integer", "description": "기본 10000" } }), &[]),
        tool("dialog", "열린 alert·confirm·prompt를 처리합니다.", json!({
            "action": { "type": "string", "enum": ["accept", "dismiss"] }, "text": { "type": "string", "description": "prompt에 넣을 값" } }), &["action"]),
        tool("text", "페이지 본문(또는 target 요소)을 텍스트로 읽습니다. 제목은 #, 목록은 -, 링크는 [글자](주소)로 표시합니다. 화면 밖 내용도 포함합니다.", json!({
            "target": { "type": "string", "description": "생략하면 main 또는 body" }, "max": { "type": "integer", "description": "최대 글자 수. 기본 20000" } }), &[]),
        tool("extract", "반복되는 항목(게시물, 검색 결과 등)마다 필드 값을 뽑아 JSON 목록으로 반환합니다. fields를 생략하면 항목의 글자와 첫 링크를 뽑습니다.", json!({
            "items": { "type": "string", "description": "항목 선택자(css=article 등)" },
            "fields": { "type": "object", "additionalProperties": { "type": "string" }, "description": "이름: 항목 안의 CSS 선택자. 끝에 @속성(href·src는 절대 주소), 선택자 없이 @속성이면 항목 자신의 속성, 빈 문자열이면 항목의 글자" },
            "limit": { "type": "integer", "description": "기본 100" } }), &["items"]),
        tool("collect", "무한 스크롤 목록을 아래로 내리며 항목을 중복 없이 모읍니다. 새 항목이 두 번 연속 없거나 limit·scrolls에 이르면 멈춥니다. SNS에서는 스크롤 사이에도 동작 간격 제한이 적용됩니다.", json!({
            "items": { "type": "string" }, "fields": { "type": "object", "additionalProperties": { "type": "string" } },
            "limit": { "type": "integer", "description": "기본 50" }, "scrolls": { "type": "integer", "description": "최대 스크롤 횟수. 기본 10" } }), &["items"]),
        tool("crawl", "같은 사이트 안에서 링크를 따라가며(너비 우선) 페이지마다 제목과 본문 텍스트를 모읍니다. 사용자 크롬의 로그인 상태로 읽으므로 로그인해야 보이는 페이지도 모을 수 있습니다. 동작 간격 규칙이 있는 사이트는 페이지 사이에 간격을 둡니다. 결과는 pages 목록(url, title, depth, text)입니다.", json!({
            "url": { "type": "string", "description": "시작 주소" },
            "depth": { "type": "integer", "description": "시작 페이지에서 따라갈 링크 단계. 기본 2" },
            "limit": { "type": "integer", "description": "최대 페이지 수. 기본 20, 최대 200" },
            "max": { "type": "integer", "description": "페이지마다 최대 글자 수. 기본 3000" },
            "match": { "type": "string", "description": "이 문자열이 든 주소만 따라감. /정규식/ 형태도 가능" },
            "timeout": { "type": "integer", "description": "전체 제한 시간(ms). 기본 120000" } }), &["url"]),
        tool("screenshot", "현재 탭(target을 주면 그 요소만)의 스크린샷 이미지를 반환합니다.", json!({
            "target": { "type": "string", "description": "찍을 요소: 참조(e12) 또는 선택자(text=…, role=…, css=…)" },
            "restore": { "type": "boolean", "description": "true면 최소화된 창을 잠시 복원해 찍습니다(사용자 화면에 잠시 나타남)." } }), &[]),
        tool("eval", "페이지에서 자바스크립트 식을 실행하고 결과를 반환합니다.", json!({ "expression": { "type": "string" } }), &["expression"]),
        tool("tabs", "탭을 관리합니다. action: list(기본), use, close, back, forward, refresh", json!({
            "action": { "type": "string", "enum": ["list", "use", "close", "back", "forward", "refresh"] } }), &[]),
        tool("network", "네트워크 응답을 기록하고 읽습니다. start(filter: 주소 일부, all: 모든 종류) → 동작 → wait(filter) 또는 list → body(index). 화면에 그리기 전의 데이터(JSON 등)를 그대로 얻을 수 있습니다. 기록 중에는 디버깅 안내 바가 계속 보이므로 끝나면 stop하십시오.", json!({
            "action": { "type": "string", "enum": ["start", "list", "wait", "body", "stop"] },
            "filter": { "type": "string", "description": "주소에 들어갈 문자열" }, "index": { "type": "integer", "description": "body에 쓸 응답 번호(#N)" },
            "all": { "type": "boolean", "description": "start에서 XHR·fetch 말고 모든 종류도 기록" },
            "timeout": { "type": "integer" }, "max": { "type": "integer", "description": "body 최대 글자 수. 기본 20000" } }), &["action"]),
        tool("mouse", "마우스를 단계별로 조작합니다(누른 채 끌기, 오른쪽 버튼, 특정 위치 휠 등). 좌표는 화면 기준 CSS 픽셀입니다.", json!({
            "action": { "type": "string", "enum": ["move", "down", "up", "wheel"] }, "x": { "type": "number" }, "y": { "type": "number" },
            "button": { "type": "string", "enum": ["left", "right", "middle"] }, "dy": { "type": "number", "description": "wheel 세로량(기본 100)" }, "dx": { "type": "number" } }), &["action", "x", "y"]),
        tool("key", "키를 누른 채로 두거나 뗍니다. 수정 키(Shift 등)를 누르고 있는 동안의 click·press에는 그 키가 함께 실립니다.", json!({
            "action": { "type": "string", "enum": ["down", "up"] }, "key": { "type": "string" } }), &["action", "key"]),
        tool("logs", "콘솔·오류 로그를 기록하고 읽습니다. start → 동작 → list(level: error|warning). 기본은 브라우저 메시지(네트워크 실패, CSP 등)만 받습니다. console: true면 console.* 출력과 예외까지 받지만 사이트가 자동화를 알아챌 수 있으니 사용자의 웹앱 디버깅에만 쓰십시오. 끝나면 stop하십시오.", json!({
            "action": { "type": "string", "enum": ["start", "list", "clear", "stop"] },
            "console": { "type": "boolean" }, "level": { "type": "string", "enum": ["error", "warning"] }, "limit": { "type": "integer" } }), &["action"]),
        tool("pdf", "현재 탭을 PDF로 저장하고 파일 경로를 반환합니다.", json!({
            "path": { "type": "string", "description": "저장할 경로. 생략하면 ~/.nabitab/pdf/에 저장" } }), &[]),
        tool("reclaim", "사용자에게 넘어간 작업 공간을 되찾습니다. 사용자가 끝났다고 확인해 준 뒤에만 쓰십시오.", json!({}), &[]),
        tool("handoff", "에이전트 창을 앞으로 가져와 사용자에게 넘깁니다(로그인·확인이 필요할 때).", json!({}), &[]),
        tool("cdp", "원시 CDP 명령을 현재 탭에 보내고 결과를 반환합니다. 브라우저 수준 명령(Browser.*, Target.createTarget 등)은 크롬이 허용하지 않습니다. Runtime.enable은 자동화 감지에 걸릴 수 있으니 피하십시오.", json!({
            "method": { "type": "string", "description": "예: Page.getLayoutMetrics" }, "params": { "type": "object" } }), &["method"]),
        tool("batch", "여러 도구를 순서대로 실행합니다. 실패하면 그 단계에서 멈춥니다.", json!({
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
        return (vec![text("steps 배열이 필요합니다.".into())], true);
    };
    let mut content = Vec::new();
    for (i, s) in steps.iter().enumerate() {
        let name = s["tool"].as_str().unwrap_or("");
        let result = if name == "batch" { Err("batch 안에 batch를 넣을 수 없습니다.".into()) } else { step(name, &s["args"]) };
        match result {
            Ok(items) => content.extend(items.into_iter().map(|mut item| {
                if let Some(t) = item["text"].as_str() {
                    item["text"] = json!(format!("{}. {name}: {t}", i + 1));
                }
                item
            })),
            Err(e) => {
                content.push(text(format!("{}. {name} 실패: {e}", i + 1)));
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
    let req = |k: &str| a[k].as_str().map(str::to_string).ok_or(format!("{k} 값이 필요합니다."));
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
            req("text").map_err(|_| "ms, text, selector, url 중 하나가 필요합니다.".to_string())?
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
            "use" => ("use", vec![a["tab"].as_u64().ok_or("use에는 tab 값이 필요합니다.")?.to_string()]),
            "close" => ("close", vec![]),
            "back" => ("back", vec![]),
            "forward" => ("forward", vec![]),
            "refresh" => ("refresh", vec![]),
            other => return Err(format!("알 수 없는 action입니다: {other}")),
        },
        "handoff" => ("handoff", vec![]),
        "reclaim" => ("reclaim", vec![]),
        "network" => {
            let action = req("action")?;
            let extra = match action.as_str() {
                "body" => Some(a["index"].as_u64().ok_or("body에는 index가 필요합니다.")?.to_string()),
                _ => a["filter"].as_str().map(str::to_string),
            };
            ("net", [action].into_iter().chain(extra).collect())
        }
        "mouse" => {
            let at = format!("{},{}", a["x"].as_f64().ok_or("x가 필요합니다.")?, a["y"].as_f64().ok_or("y가 필요합니다.")?);
            let mut v = vec![req("action")?, at];
            if a["action"].as_str() == Some("wheel") {
                v.push(a["dy"].as_f64().unwrap_or(100.0).to_string());
                v.push(a["dx"].as_f64().unwrap_or(0.0).to_string());
            }
            ("mouse", v)
        }
        "key" => ("key", vec![req("action")?, req("key")?]),
        "cdp" => ("cdp", [req("method")?].into_iter().chain(a["params"].is_object().then(|| a["params"].to_string())).collect()),
        _ => return Err(format!("알 수 없는 도구입니다: {name}")),
    };
    let mut args = json!({ "argv": argv, "space": SPACE.get() });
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
        return Err(reply["error"].as_str().unwrap_or("알 수 없는 오류입니다.").to_string());
    }
    let r = &reply["result"];
    if let Some(pdf) = r["pdf"].as_str() {
        let path = crate::save_base64(pdf, a["path"].as_str().map(std::path::PathBuf::from), "pdf", "pdf")?;
        return Ok(vec![text(format!("PDF를 저장했습니다: {}", path.display()))]);
    }
    Ok(vec![match r["png"].as_str() {
        Some(png) => json!({ "type": "image", "data": png, "mimeType": "image/png" }),
        None => text(r.as_str().map(str::to_string).unwrap_or_else(|| serde_json::to_string_pretty(r).unwrap())),
    }])
}
