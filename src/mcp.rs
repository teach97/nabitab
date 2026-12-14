//! `tabhand mcp`: stdio MCP 서버입니다. 도구 호출을 CLI와 같은 경로로 호스트에 전달합니다.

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
다른 도구로 안 되는 일은 cdp로 원시 CDP 명령을 보낼 수 있습니다.";

pub fn run(space: Option<String>) {
    let space = space
        .or_else(|| std::env::var("TABHAND_SPACE").ok())
        .unwrap_or_else(|| format!("mcp-{}", std::process::id()));
    SPACE.set(space.clone()).ok();
    serve();
    // 클라이언트가 연결을 끊으면 이 서버의 작업 공간 창을 닫습니다. 크롬이 꺼져 있으면 할 일이 없습니다.
    let _ = crate::request("release", json!({ "argv": [], "space": space }));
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
                "serverInfo": { "name": "tabhand", "version": env!("CARGO_PKG_VERSION") },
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
        if name != "handoff" && name != "batch" {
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
        tool("screenshot", "현재 탭의 스크린샷 이미지를 반환합니다.", json!({
            "restore": { "type": "boolean", "description": "true면 최소화된 창을 잠시 복원해 찍습니다(사용자 화면에 잠시 나타남)." } }), &[]),
        tool("eval", "페이지에서 자바스크립트 식을 실행하고 결과를 반환합니다.", json!({ "expression": { "type": "string" } }), &["expression"]),
        tool("tabs", "탭을 관리합니다. action: list(기본), use, close, back", json!({
            "action": { "type": "string", "enum": ["list", "use", "close", "back"] } }), &[]),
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
        } else {
            req("text").map_err(|_| "ms, text, selector, url 중 하나가 필요합니다.".to_string())?
        }]),
        "dialog" => ("dialog", [req("action")?].into_iter().chain(a["text"].as_str().map(str::to_string)).collect()),
        "text" => ("text", a["target"].as_str().map(str::to_string).into_iter().collect()),
        "extract" | "collect" => (name, [req("items")?].into_iter().chain(
            a["fields"].as_object().into_iter().flatten().map(|(k, v)| format!("{k}={}", v.as_str().unwrap_or("")))).collect()),
        "screenshot" => ("shot", vec![]),
        "eval" => ("eval", vec![req("expression")?]),
        "tabs" => match a["action"].as_str().unwrap_or("list") {
            "list" => ("tabs", vec![]),
            "use" => ("use", vec![a["tab"].as_u64().ok_or("use에는 tab 값이 필요합니다.")?.to_string()]),
            "close" => ("close", vec![]),
            "back" => ("back", vec![]),
            other => return Err(format!("알 수 없는 action입니다: {other}")),
        },
        "handoff" => ("handoff", vec![]),
        "cdp" => ("cdp", [req("method")?].into_iter().chain(a["params"].is_object().then(|| a["params"].to_string())).collect()),
        _ => return Err(format!("알 수 없는 도구입니다: {name}")),
    };
    let mut args = json!({ "argv": argv, "space": SPACE.get() });
    for k in ["tab", "timeout", "limit", "scrolls", "max"] {
        if let Some(n) = a[k].as_u64() {
            args[k] = json!(n);
        }
    }
    for k in ["all", "clear", "restore", "gone", "wait"] {
        if a[k].as_bool() == Some(true) {
            args[k] = json!(true);
        }
    }
    if (name == "type" || name == "paste") && a["ref"].is_string() {
        args["has_target"] = json!(true);
    }
    if let Some(h) = a["html"].as_str() {
        args["html"] = json!(h);
    }
    let reply = crate::request(cmd, args)?;
    if reply["ok"].as_bool() != Some(true) {
        return Err(reply["error"].as_str().unwrap_or("알 수 없는 오류입니다.").to_string());
    }
    let r = &reply["result"];
    Ok(vec![match r["png"].as_str() {
        Some(png) => json!({ "type": "image", "data": png, "mimeType": "image/png" }),
        None => text(r.as_str().map(str::to_string).unwrap_or_else(|| serde_json::to_string_pretty(r).unwrap())),
    }])
}
