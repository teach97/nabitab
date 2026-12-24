//! 사이드 채팅: 확장의 사이드 패널이 보낸 요청으로 Claude Code·Codex·OpenCode를 화면 없이 실행하고,
//! 답변 조각과 도구 사용 단계를 실시간으로 확장에 보냅니다.
//!
//! - 실행 파일과 옵션은 정해진 값만 씁니다. 모델·추론 강도·승인 모드는 허용 목록에서만 고르고,
//!   사용자가 쓴 글과 공유한 탭 내용은 명령줄이 아니라 표준 입력으로 넘깁니다.
//! - 에이전트는 이 실행에만 등록한 Nabitab MCP 서버(--strict-mcp-config)로 브라우저를 다룹니다.
//!   작업 공간은 sidechat 하나를 쓰고, 대화가 끝나도 창을 닫지 않습니다(다음 질문에서 이어서 씁니다).

use serde_json::{json, Value};
use std::collections::HashMap;
use std::io::{BufRead, BufReader, Read, Write};
use std::path::PathBuf;
use std::process::{Command, Stdio};
use std::sync::{Mutex, OnceLock};

/// 사이드 채팅이 쓰는 작업 공간 이름입니다.
pub const SPACE: &str = "sidechat";

const MODELS: &[&str] = &["opus", "sonnet", "haiku"];
/// Codex 모델 목록에서 뺄 항목입니다(대화용이 아닌 모델).
const CODEX_SKIP: &[&str] = &["codex-auto-review", "gpt-reserve"];
const EFFORTS: &[&str] = &["low", "medium", "high", "xhigh", "max"];

const SYSTEM: &str = "You are answering in Nabitab's side chat inside the user's Chrome. \
Use the nabitab MCP tools to browse in the agent window; it is signed in as the user. \
If the user shared a tab, it is the user's own tab: the message has its text and the part they are looking at, so answer from that first. \
To look closer, call the nabitab tools with tab set to its tab_id (screenshot shows exactly what they see); never open its URL in a new tab, and do not navigate, scroll, or click in it unless asked. \
Never type passwords or solve CAPTCHAs; hand the window to the user instead. \
Keep answers short and reply in the user's language.";

/// 설정에서 "열린 탭 먼저 쓰기"를 켜면 덧붙이는 안내입니다.
const USER_TABS_FIRST: &str = " The user turned on \"Use your open tabs first\": before opening any page, call tabs and look through the user's tabs; \
if one already shows what they asked about, work in it with tab set to its number. Use a shared tab as it is. \
Open a page in your own window only when none of the user's tabs fits.";

fn system(msg: &Value) -> String {
    if msg["userTabsFirst"] == true { format!("{SYSTEM}{USER_TABS_FIRST}") } else { SYSTEM.to_string() }
}

fn running() -> &'static Mutex<HashMap<u64, u32>> {
    static R: OnceLock<Mutex<HashMap<u64, u32>>> = OnceLock::new();
    R.get_or_init(Default::default)
}

use crate::plat::{self, at, home};

/// PATH와 기본 설치 위치에서 claude 실행 파일을 찾습니다.
fn claude_exe() -> Option<PathBuf> {
    plat::which("claude")
}

/// Codex는 npm으로 설치되면 .cmd 실행기가 PATH에 있고 실제 실행 파일은 패키지 안에 있습니다.
/// cmd.exe를 거치지 않도록 실제 codex.exe를 찾습니다.
fn codex_exe() -> Option<PathBuf> {
    if cfg!(windows) {
        let vendored = at(plat::app_data(), "npm/node_modules/@openai/codex/node_modules/@openai/codex-win32-x64/vendor/x86_64-pc-windows-msvc/bin/codex.exe");
        if vendored.is_file() {
            return Some(vendored);
        }
    }
    plat::which("codex")
}

/// Codex가 마지막으로 받아 둔 모델 목록(~/.codex/models_cache.json)입니다.
fn codex_models() -> Vec<String> {
    let Ok(text) = std::fs::read_to_string(at(home(), ".codex/models_cache.json")) else { return vec![] };
    let Ok(v) = serde_json::from_str::<Value>(&text) else { return vec![] };
    let list = if v.is_array() { &v } else { &v["models"] };
    list.as_array()
        .into_iter()
        .flatten()
        .filter_map(|m| m["slug"].as_str())
        .filter(|s| !CODEX_SKIP.contains(s))
        .map(str::to_string)
        .collect()
}

/// OpenCode는 데스크톱 앱 안에 명령줄 도구(opencode-cli.exe)가 들어 있고, 따로 설치하면 PATH에 opencode.exe가 있습니다.
fn opencode_exe() -> Option<PathBuf> {
    let app = if cfg!(windows) {
        PathBuf::from(std::env::var("LOCALAPPDATA").unwrap_or_default()).join(r"Programs\ai.opencode.desktop\resources\opencode-cli.exe")
    } else {
        PathBuf::from("/Applications/OpenCode.app/Contents/MacOS/opencode-cli")
    };
    if app.is_file() {
        return Some(app);
    }
    plat::which("opencode")
}

/// OpenCode에서 쓸 수 있는 모델(제공자/모델)입니다. 명령을 한 번 실행해 얻고, 호스트가 떠 있는 동안 기억합니다.
fn opencode_models() -> Vec<String> {
    static M: OnceLock<Vec<String>> = OnceLock::new();
    M.get_or_init(|| {
        let Some(exe) = opencode_exe() else { return vec![] };
        let mut cmd = Command::new(exe);
        plat::hide(cmd.arg("models").stdin(Stdio::null()).stderr(Stdio::null()));
        let out = cmd.output().map(|o| String::from_utf8_lossy(&o.stdout).into_owned()).unwrap_or_default();
        out.lines().map(str::trim).filter(|l| l.contains('/') && !l.contains(' ')).map(str::to_string).collect()
    })
    .clone()
}

/// 사이드 채팅에서 고를 수 있는 에이전트입니다. 쓸 수 없는 것은 ok가 false이고 why에 이유를 적습니다.
/// Gemini CLI는 개인 Google 계정으로 화면 없는 실행을 더 이상 지원하지 않고(unsupported),
/// Antigravity는 데스크톱 앱에 화면 없는 실행용 명령(agy)이 들어 있지 않습니다(needsCli).
pub fn agents() -> Result<Value, String> {
    let have = |ok: bool| if ok { Value::Null } else { json!("notInstalled") };
    Ok(json!([
        { "id": "claude", "name": "Claude Code", "ok": claude_exe().is_some(), "why": have(claude_exe().is_some()), "models": MODELS, "effort": true },
        { "id": "codex", "name": "Codex", "ok": codex_exe().is_some(), "why": have(codex_exe().is_some()), "models": codex_models().into_iter().take(6).collect::<Vec<_>>(), "effort": true },
        { "id": "opencode", "name": "OpenCode", "ok": opencode_exe().is_some(), "why": have(opencode_exe().is_some()), "models": opencode_models().into_iter().take(14).collect::<Vec<_>>(), "effort": false },
        { "id": "antigravity", "name": "Antigravity", "ok": false, "why": "needsCli", "models": [] },
        { "id": "gemini", "name": "Gemini CLI", "ok": false, "why": "unsupported", "models": [] },
    ]))
}

fn chat_dir() -> PathBuf {
    crate::state_dir().join("chat")
}

/// 이 실행에만 쓰는 MCP 설정 파일을 만듭니다. 지금 실행 중인 nabitab.exe를 가리킵니다.
fn mcp_config() -> Result<PathBuf, String> {
    let dir = chat_dir();
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let exe = std::env::current_exe().map_err(|e| e.to_string())?;
    let cfg = json!({ "mcpServers": { "nabitab": { "command": exe.to_string_lossy(), "args": ["mcp", "--space", SPACE] } } });
    let path = dir.join("mcp.json");
    std::fs::write(&path, cfg.to_string()).map_err(|e| e.to_string())?;
    Ok(path)
}

fn pick<'a>(v: &Value, allowed: &[&'a str], default: &'a str) -> &'a str {
    v.as_str().and_then(|s| allowed.iter().find(|a| **a == s).copied()).unwrap_or(default)
}

/// 도구 입력을 한 줄로 줄입니다(화면에 보여 줄 용도).
fn brief(input: &Value) -> String {
    let s = match input {
        Value::Object(m) => m
            .iter()
            .filter(|(k, _)| k.as_str() != "space")
            .map(|(k, v)| format!("{k}: {}", v.as_str().map(str::to_string).unwrap_or_else(|| v.to_string())))
            .collect::<Vec<_>>()
            .join(", "),
        v => v.to_string(),
    };
    s.chars().take(160).collect()
}

/// Claude Code의 stream-json 한 줄을 화면에 필요한 사건으로 바꿉니다. 필요 없는 줄은 건너뜁니다.
fn events(line: &Value) -> Vec<Value> {
    match line["type"].as_str() {
        Some("system") if line["subtype"] == "init" => vec![json!({ "t": "init", "session": line["session_id"] })],
        Some("stream_event") => {
            let e = &line["event"];
            match e["type"].as_str() {
                Some("content_block_start") if e["content_block"]["type"] == "text" => vec![json!({ "t": "block" })],
                Some("content_block_start") if e["content_block"]["type"] == "thinking" => vec![json!({ "t": "think", "text": "" })],
                Some("content_block_delta") if e["delta"]["type"] == "text_delta" => vec![json!({ "t": "delta", "text": e["delta"]["text"] })],
                Some("content_block_delta") if e["delta"]["type"] == "thinking_delta" => vec![json!({ "t": "thinkDelta", "text": e["delta"]["thinking"] })],
                _ => vec![],
            }
        }
        Some("assistant") => line["message"]["content"]
            .as_array()
            .into_iter()
            .flatten()
            .filter(|c| c["type"] == "tool_use")
            .map(|c| json!({ "t": "tool", "id": c["id"], "name": c["name"], "input": brief(&c["input"]) }))
            .collect(),
        Some("user") => line["message"]["content"]
            .as_array()
            .into_iter()
            .flatten()
            .filter(|c| c["type"] == "tool_result")
            .map(|c| json!({ "t": "toolDone", "id": c["tool_use_id"], "error": c["is_error"].as_bool().unwrap_or(false) }))
            .collect(),
        Some("result") => vec![json!({
            "t": "result", "text": line["result"], "error": line["is_error"], "session": line["session_id"],
            "ms": line["duration_ms"], "cost": line["total_cost_usd"],
        })],
        _ => vec![],
    }
}

/// Codex exec --json의 한 줄을 Claude Code와 같은 사건 형식으로 바꿉니다.
/// Codex는 답변을 조각으로 나눠 보내지 않으므로 글은 완성된 뒤 한 번에 보냅니다.
fn codex_events(line: &Value, last_error: &mut Option<String>) -> Vec<Value> {
    let item = &line["item"];
    let id = &item["id"];
    match (line["type"].as_str(), item["type"].as_str()) {
        (Some("thread.started"), _) => vec![json!({ "t": "init", "session": line["thread_id"] })],
        (Some("item.started"), Some("mcp_tool_call")) => {
            vec![json!({ "t": "tool", "id": id, "name": format!("mcp__{}__{}", item["server"].as_str().unwrap_or("mcp"), item["tool"].as_str().unwrap_or("tool")), "input": brief(&item["arguments"]) })]
        }
        (Some("item.started"), Some("command_execution")) => vec![json!({ "t": "tool", "id": id, "name": "Shell", "input": brief(&item["command"]) })],
        (Some("item.completed"), Some("mcp_tool_call")) => vec![json!({ "t": "toolDone", "id": id, "error": item["status"] == "failed" || !item["error"].is_null() })],
        (Some("item.completed"), Some("command_execution")) => vec![json!({ "t": "toolDone", "id": id, "error": item["exit_code"].as_i64().is_some_and(|c| c != 0) })],
        (Some("item.completed"), Some("reasoning")) if item["text"].as_str().is_some_and(|t| !t.trim().is_empty()) => vec![json!({ "t": "think", "text": item["text"] })],
        (Some("item.completed"), Some("agent_message")) => vec![json!({ "t": "block" }), json!({ "t": "delta", "text": item["text"] })],
        (Some("error"), _) => {
            *last_error = line["message"].as_str().map(str::to_string);
            vec![]
        }
        (Some("turn.failed"), _) => {
            let e = line["error"]["message"].as_str().map(str::to_string).or(last_error.take()).unwrap_or_default();
            vec![json!({ "t": "result", "text": e, "error": true })]
        }
        (Some("turn.completed"), _) => vec![json!({ "t": "result", "text": "", "error": false })],
        _ => vec![],
    }
}

/// TOML 문자열 값으로 씁니다(-c 설정용).
fn toml_str(s: &str) -> String {
    serde_json::to_string(s).unwrap_or_default()
}

/// Codex를 화면 없이 실행하는 명령입니다. 사용자 설정 파일은 읽지 않고(다른 MCP 서버가 섞이지 않도록)
/// 이 실행에 필요한 설정만 -c로 넘깁니다. 브라우저만: 읽기 전용 샌드박스, 자동: 작업 폴더 쓰기 허용.
fn codex_command(msg: &Value, session: Option<&str>, files: &[PathBuf]) -> Result<Command, String> {
    let exe = codex_exe().ok_or_else(|| t!("Codex(codex.exe)를 찾지 못했습니다. Codex를 설치했는지 확인하십시오.", "Could not find Codex (codex.exe). Check that Codex is installed.", "Codex（codex.exe）が見つかりません。Codex がインストールされているか確認してください。", "找不到 Codex（codex.exe）。请确认已安装 Codex。"))?;
    let me = std::env::current_exe().map_err(|e| e.to_string())?;
    let models = codex_models();
    let mut cmd = Command::new(exe);
    cmd.arg("exec");
    if let Some(s) = session {
        cmd.args(["resume", s]);
    }
    cmd.args(["--json", "--skip-git-repo-check", "--ignore-user-config"]);
    if let Some(m) = msg["model"].as_str().filter(|m| models.iter().any(|x| x == m)) {
        cmd.args(["-m", m]);
    }
    let sandbox = if msg["mode"] == "auto" { "workspace-write" } else { "read-only" };
    for c in [
        format!("sandbox_mode={}", toml_str(sandbox)),
        "approval_policy=\"never\"".to_string(),
        format!("model_reasoning_effort={}", toml_str(pick(&msg["effort"], EFFORTS, "medium"))),
        format!("mcp_servers.nabitab.command={}", toml_str(&me.to_string_lossy())),
        format!("mcp_servers.nabitab.args=[\"mcp\",\"--space\",{}]", toml_str(SPACE)),
        "mcp_servers.nabitab.env={NABITAB_KEEP_SPACE=\"1\"}".to_string(),
    ] {
        cmd.arg("-c").arg(c);
    }
    for f in files {
        cmd.arg("-i").arg(f);
    }
    cmd.arg("-");
    Ok(cmd)
}

/// OpenCode run --format json의 한 줄을 사건으로 바꿉니다. OpenCode는 도구가 끝난 뒤에 한 번 알리므로
/// 도구 단계와 결과를 함께 보냅니다. 마지막 단계(끝난 이유가 도구 호출이 아닌 것)에서 결과를 보냅니다.
fn opencode_events(line: &Value, started: &mut bool) -> Vec<Value> {
    let mut out = vec![];
    if !*started {
        if let Some(id) = line["sessionID"].as_str().filter(|s| !s.is_empty()) {
            *started = true;
            out.push(json!({ "t": "init", "session": id }));
        }
    }
    let p = &line["part"];
    match line["type"].as_str() {
        Some("text") if p["text"].as_str().is_some_and(|t| !t.trim().is_empty()) => {
            out.push(json!({ "t": "block" }));
            out.push(json!({ "t": "delta", "text": p["text"] }));
        }
        Some("reasoning") if p["text"].as_str().is_some_and(|t| !t.trim().is_empty()) => out.push(json!({ "t": "think", "text": p["text"] })),
        Some("tool_use") => {
            let tool = p["tool"].as_str().unwrap_or("tool");
            // MCP 도구는 "서버_도구" 이름으로 옵니다. Nabitab 도구는 화면이 알아보도록 Claude Code와 같은 이름으로 바꿉니다.
            let name = tool.strip_prefix("nabitab_").map(|t| format!("mcp__nabitab__{t}")).unwrap_or_else(|| tool.to_string());
            let id = p["callID"].as_str().or(p["id"].as_str()).unwrap_or_default();
            out.push(json!({ "t": "tool", "id": id, "name": name, "input": brief(&p["state"]["input"]) }));
            out.push(json!({ "t": "toolDone", "id": id, "error": p["state"]["status"] == "error" }));
        }
        Some("step_finish") if p["reason"].as_str().is_some_and(|r| r != "tool-calls") => out.push(json!({ "t": "result", "text": "", "error": false })),
        Some("error") => {
            let e = &line["error"];
            let text = e["data"]["message"].as_str().or(e["message"].as_str()).map(str::to_string).unwrap_or_else(|| t!("OpenCode 오류", "OpenCode error", "OpenCode エラー", "OpenCode 错误"));
            out.push(json!({ "t": "result", "text": text, "error": true }));
        }
        _ => {}
    }
    out
}

/// OpenCode를 실행합니다. 사용자 설정에 더해 이 실행에만 쓰는 설정(OPENCODE_CONFIG_CONTENT)으로 Nabitab MCP를 붙이고,
/// 브라우저만 모드에서는 명령 실행·파일 편집·웹 가져오기를 막습니다. 자동 모드는 --auto로 나머지 권한을 자동 승인합니다.
/// 백그라운드 서비스가 아닌 개인 서버(--standalone)로 실행해야 이 설정이 적용됩니다.
fn run_opencode(req: u64, msg: &Value, files: &[PathBuf], send: impl Fn(Value)) -> Result<Value, String> {
    let exe = opencode_exe().ok_or_else(|| t!("OpenCode를 찾지 못했습니다. OpenCode를 설치했는지 확인하십시오.", "Could not find OpenCode. Check that OpenCode is installed.", "OpenCode が見つかりません。OpenCode がインストールされているか確認してください。", "找不到 OpenCode。请确认已安装 OpenCode。"))?;
    let prompt = msg["prompt"].as_str().filter(|p| !p.trim().is_empty()).ok_or_else(|| t!("보낼 내용이 없습니다.", "Nothing to send.", "送信する内容がありません。", "没有要发送的内容。"))?;
    let session = msg["session"].as_str().filter(|s| valid_session(s));
    let me = std::env::current_exe().map_err(|e| e.to_string())?;
    let auto = msg["mode"] == "auto";
    let mut cfg = json!({ "mcp": { "nabitab": { "type": "local", "command": [me.to_string_lossy(), "mcp", "--space", SPACE], "environment": { "NABITAB_KEEP_SPACE": "1" } } } });
    if !auto {
        cfg["permission"] = json!({ "bash": "deny", "edit": "deny", "webfetch": "deny" });
    }
    let mut cmd = Command::new(exe);
    cmd.args(["run", "--standalone", "--format", "json", "--thinking"]);
    if let Some(m) = msg["model"].as_str().filter(|m| opencode_models().iter().any(|x| x == m)) {
        cmd.args(["-m", m]);
    }
    if let Some(s) = session {
        cmd.args(["-s", s]);
    }
    if auto {
        cmd.arg("--auto");
    }
    for f in files {
        cmd.arg("-f").arg(f);
    }
    std::fs::create_dir_all(chat_dir()).map_err(|e| e.to_string())?;
    cmd.current_dir(chat_dir()).env("OPENCODE_CONFIG_CONTENT", cfg.to_string()).stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::piped());
    let text = if session.is_some() { prompt.to_string() } else { format!("{}\n\n{prompt}", system(msg)) };
    let mut started = false;
    let mut parse = |v: &Value| opencode_events(v, &mut started);
    drive(req, cmd, text, "OpenCode", &mut parse, send)
}

/// 사이드 채팅에 첨부한 이미지({ mime, data: base64 })입니다. 최대 5장까지 받습니다.
fn images(msg: &Value) -> Vec<(String, Vec<u8>)> {
    use base64::Engine;
    msg["images"].as_array().into_iter().flatten().take(5).filter_map(|i| {
        let mime = i["mime"].as_str().filter(|m| ["image/png", "image/jpeg", "image/gif", "image/webp"].contains(m))?;
        let data = base64::engine::general_purpose::STANDARD.decode(i["data"].as_str()?).ok()?;
        Some((mime.to_string(), data))
    }).collect()
}

/// 파일로만 이미지를 받는 에이전트(Codex, OpenCode)를 위해 이번 질문의 이미지를 임시 파일로 씁니다. 끝나면 지웁니다.
fn image_files(req: u64, msg: &Value) -> Result<Vec<PathBuf>, String> {
    let dir = chat_dir().join("attach");
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    images(msg).into_iter().enumerate().map(|(n, (mime, data))| {
        let p = dir.join(format!("{req}-{n}.{}", mime.trim_start_matches("image/").replace("jpeg", "jpg")));
        std::fs::write(&p, data).map(|_| p).map_err(|e| e.to_string())
    }).collect()
}

/// 한 번의 질문을 실행합니다. 사건마다 send를 부르고, 끝나면 종료 상태를 돌려줍니다.
pub fn run(req: u64, msg: &Value, send: impl Fn(Value)) -> Result<Value, String> {
    if msg["agent"] == "codex" || msg["agent"] == "opencode" {
        let files = image_files(req, msg)?;
        let r = if msg["agent"] == "codex" { run_codex(req, msg, &files, send) } else { run_opencode(req, msg, &files, send) };
        for f in files {
            let _ = std::fs::remove_file(f);
        }
        return r;
    }
    let exe = claude_exe().ok_or_else(|| t!("Claude Code(claude.exe)를 찾지 못했습니다. Claude Code를 설치했는지 확인하십시오.", "Could not find Claude Code (claude.exe). Check that Claude Code is installed.", "Claude Code（claude.exe）が見つかりません。Claude Code がインストールされているか確認してください。", "找不到 Claude Code（claude.exe）。请确认已安装 Claude Code。"))?;
    let prompt = msg["prompt"].as_str().filter(|p| !p.trim().is_empty()).ok_or_else(|| t!("보낼 내용이 없습니다.", "Nothing to send.", "送信する内容がありません。", "没有要发送的内容。"))?;
    let session = msg["session"].as_str().filter(|s| valid_session(s));
    let cwd = session.and_then(session_cwd).unwrap_or_else(chat_dir);
    let mut cmd = Command::new(exe);
    cmd.current_dir(cwd)
        .args(["-p", "--output-format", "stream-json", "--verbose", "--include-partial-messages"])
        .args(["--model", pick(&msg["model"], MODELS, "sonnet")])
        .args(["--effort", pick(&msg["effort"], EFFORTS, "medium")])
        .arg("--mcp-config")
        .arg(mcp_config()?)
        .args(["--strict-mcp-config", "--allowedTools", "mcp__nabitab"])
        // 브라우저만: Nabitab 도구 말고는 모두 거절합니다. 자동: Claude Code의 자동 승인 판단에 맡깁니다.
        .args(["--permission-mode", if msg["mode"] == "auto" { "auto" } else { "dontAsk" }])
        .arg("--append-system-prompt").arg(system(msg))
        .env("NABITAB_KEEP_SPACE", "1")
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    if let Some(s) = session {
        cmd.args(["--resume", s]);
    }
    // 이미지가 있으면 글과 이미지를 함께 담은 메시지 한 줄(stream-json)로 보냅니다.
    let imgs = images(msg);
    let text = if imgs.is_empty() {
        prompt.to_string()
    } else {
        use base64::Engine;
        cmd.args(["--input-format", "stream-json"]);
        let mut content: Vec<Value> = imgs.iter().map(|(mime, data)| json!({ "type": "image", "source": { "type": "base64", "media_type": mime, "data": base64::engine::general_purpose::STANDARD.encode(data) } })).collect();
        content.push(json!({ "type": "text", "text": prompt }));
        format!("{}\n", json!({ "type": "user", "message": { "role": "user", "content": content } }))
    };
    let mut parse = |v: &Value| events(v);
    drive(req, cmd, text, "Claude Code", &mut parse, send)
}

fn run_codex(req: u64, msg: &Value, files: &[PathBuf], send: impl Fn(Value)) -> Result<Value, String> {
    let prompt = msg["prompt"].as_str().filter(|p| !p.trim().is_empty()).ok_or_else(|| t!("보낼 내용이 없습니다.", "Nothing to send.", "送信する内容がありません。", "没有要发送的内容。"))?;
    let session = msg["session"].as_str().filter(|s| valid_session(s));
    let mut cmd = codex_command(msg, session, files)?;
    std::fs::create_dir_all(chat_dir()).map_err(|e| e.to_string())?;
    cmd.current_dir(chat_dir()).stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::piped());
    // Codex에는 시스템 프롬프트를 더할 옵션이 없어 첫 질문 앞에만 안내를 붙입니다.
    let text = if session.is_some() { prompt.to_string() } else { format!("{}\n\n{prompt}", system(msg)) };
    let mut last_error = None;
    let mut parse = |v: &Value| codex_events(v, &mut last_error);
    drive(req, cmd, text, "Codex", &mut parse, send)
}

/// 에이전트를 실행하고 표준 출력의 JSON 줄을 사건으로 바꿔 보냅니다.
fn drive(req: u64, mut cmd: Command, text: String, name: &str, parse: &mut dyn FnMut(&Value) -> Vec<Value>, send: impl Fn(Value)) -> Result<Value, String> {
    plat::hide(&mut cmd);
    let mut child = cmd.spawn().map_err(|e| t!("{name}를 실행하지 못했습니다: {e}", "Could not start {name}: {e}", "{name} を起動できませんでした: {e}", "无法启动 {name}：{e}"))?;
    running().lock().unwrap().insert(req, child.id());
    let mut stdin = child.stdin.take().unwrap();
    std::thread::spawn(move || {
        let _ = stdin.write_all(text.as_bytes());
        // 표준 입력을 닫아야 Codex가 질문을 다 받은 것으로 압니다.
        drop(stdin);
    });
    let mut stderr = child.stderr.take().unwrap();
    let err_text = std::thread::spawn(move || {
        let mut s = String::new();
        let _ = stderr.read_to_string(&mut s);
        s
    });
    let mut result = None;
    for line in BufReader::new(child.stdout.take().unwrap()).lines() {
        let Ok(line) = line else { break };
        let Ok(v) = serde_json::from_str::<Value>(&line) else { continue };
        for ev in parse(&v) {
            if ev["t"] == "result" {
                result = Some(ev.clone());
            }
            send(ev);
        }
    }
    let status = child.wait().map_err(|e| e.to_string())?;
    let stopped = running().lock().unwrap().remove(&req).is_none();
    if stopped {
        return Ok(json!({ "stopped": true }));
    }
    match result {
        Some(r) => Ok(r),
        None => {
            let e = err_text.join().unwrap_or_default();
            let tail: String = e.trim().chars().rev().take(400).collect::<Vec<_>>().into_iter().rev().collect();
            Err(if tail.is_empty() { { let c = status.code(); t!("{name}가 답 없이 끝났습니다(종료 코드 {c:?}).", "{name} ended without an answer (exit code {c:?}).", "{name} が応答せずに終了しました（終了コード {c:?}）。", "{name} 未作答就结束了（退出代码 {c:?}）。") } } else { tail })
        }
    }
}

/// 실행 중인 질문을 멈춥니다. Claude Code와 그 아래 MCP 서버까지 함께 끝냅니다.
pub fn stop(req: u64) -> Result<Value, String> {
    let Some(pid) = running().lock().unwrap().remove(&req) else { return Ok(json!(false)) };
    plat::kill_tree(pid).map_err(|e| e.to_string())?;
    Ok(json!(true))
}

// ---- Claude Code 세션 기록 ----
// 터미널의 Claude Code와 Claude 데스크톱 앱의 Code 탭은 모두 ~/.claude/projects/<프로젝트>/<세션 ID>.jsonl에 대화를 남깁니다.
// 사이드 채팅의 대화 기록에 이 세션들을 보여 주고, 고르면 그 세션의 프로젝트 폴더에서 이어서 대화합니다.

const LIST_MAX: usize = 40;

fn projects_dir() -> Option<PathBuf> {
    Some(at(home(), ".claude/projects"))
}

/// 세션 ID는 영문·숫자·밑줄·하이픈만 받습니다(Claude Code·Codex는 UUID, OpenCode는 ses_로 시작).
fn valid_session(id: &str) -> bool {
    !id.is_empty() && id.len() <= 64 && id.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
}

/// 세션 파일을 찾습니다. 메모리 도구가 만든 관찰용 세션은 건너뜁니다.
fn session_files() -> Vec<(PathBuf, std::time::SystemTime)> {
    let Some(root) = projects_dir() else { return vec![] };
    let mut out = vec![];
    for dir in std::fs::read_dir(root).into_iter().flatten().flatten() {
        if dir.file_name().to_string_lossy().contains("observer-sessions") {
            continue;
        }
        for f in std::fs::read_dir(dir.path()).into_iter().flatten().flatten() {
            let p = f.path();
            if p.extension().is_some_and(|e| e == "jsonl") {
                if let Ok(t) = f.metadata().and_then(|m| m.modified()) {
                    out.push((p, t));
                }
            }
        }
    }
    out.sort_by(|a, b| b.1.cmp(&a.1));
    out
}

fn find_session(id: &str) -> Option<PathBuf> {
    if !valid_session(id) {
        return None;
    }
    let name = format!("{id}.jsonl");
    session_files().into_iter().map(|(p, _)| p).find(|p| p.file_name().is_some_and(|n| n.to_string_lossy() == name))
}

/// 사용자가 직접 쓴 글만 꺼냅니다(도구 결과, 명령 안내, 시스템이 넣은 글은 뺍니다).
fn user_text(line: &Value) -> Option<String> {
    if line["type"] != "user" || line["isMeta"] == true || line["isSidechain"] == true {
        return None;
    }
    let c = &line["message"]["content"];
    let text = match c {
        Value::String(s) => s.clone(),
        Value::Array(a) => a.iter().filter(|b| b["type"] == "text").filter_map(|b| b["text"].as_str()).collect::<Vec<_>>().join("\n"),
        _ => return None,
    };
    // 사이드 채팅이 붙인 공유 탭 내용은 화면에 보이지 않으므로 잘라 냅니다.
    let t = text.split("\n\n<shared_tab").next().and_then(|t| t.split("\n\n<sent_items").next()).unwrap_or_default().trim();
    if t.is_empty() || t.starts_with('<') || t.starts_with("Caveat:") {
        return None;
    }
    Some(t.to_string())
}

/// 파일 앞부분만 읽어 제목·첫 질문·프로젝트 폴더를 알아냅니다(세션 파일은 수십 MB가 되기도 합니다).
fn head_lines(path: &PathBuf, limit: u64) -> Vec<Value> {
    let Ok(f) = std::fs::File::open(path) else { return vec![] };
    BufReader::new(f.take(limit)).lines().map_while(Result::ok).filter_map(|l| serde_json::from_str(&l).ok()).collect()
}

pub fn sessions() -> Result<Value, String> {
    let mut list = vec![];
    for (path, at) in session_files().into_iter().take(LIST_MAX) {
        let lines = head_lines(&path, 512 * 1024);
        let mut title = lines.iter().rev().find_map(|l| (l["type"] == "custom-title").then(|| l["customTitle"].as_str().map(str::to_string)).flatten());
        let first = lines.iter().find_map(user_text);
        if title.is_none() {
            title = first.clone();
        }
        let Some(title) = title else { continue };
        let cwd = lines.iter().find_map(|l| l["cwd"].as_str().map(str::to_string)).unwrap_or_default();
        let id = path.file_stem().unwrap_or_default().to_string_lossy().to_string();
        let ms = at.duration_since(std::time::UNIX_EPOCH).map(|d| d.as_millis() as u64).unwrap_or_default();
        let project = std::path::Path::new(&cwd).file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default();
        let side = chat_dir().to_string_lossy().eq_ignore_ascii_case(&cwd);
        list.push(json!({ "id": id, "title": title.chars().take(80).collect::<String>(), "at": ms, "project": project, "side": side }));
    }
    Ok(Value::from(list))
}

/// 세션 파일의 줄들을 화면에 적용할 변경으로 바꿉니다.
/// user: 사용자 글, parts: 답변 조각(글·생각·도구 단계), done: 도구 결과(성공·실패)입니다.
/// 불러올 때와 실시간으로 따라갈 때 같은 형식을 쓰므로, 도구 결과가 다음 읽기에 와도 화면에서 이어 붙습니다.
fn ops(text: &str) -> Vec<Value> {
    let mut out = vec![];
    for line in text.lines() {
        let Ok(l) = serde_json::from_str::<Value>(line) else { continue };
        if l["isSidechain"] == true {
            continue;
        }
        if let Some(t) = user_text(&l) {
            out.push(json!({ "op": "user", "text": t.chars().take(4000).collect::<String>() }));
            continue;
        }
        let content = l["message"]["content"].as_array();
        if l["type"] == "user" {
            for b in content.into_iter().flatten().filter(|b| b["type"] == "tool_result") {
                out.push(json!({ "op": "done", "id": b["tool_use_id"], "error": b["is_error"] == true }));
            }
            continue;
        }
        if l["type"] != "assistant" {
            continue;
        }
        let mut parts = vec![];
        for b in content.into_iter().flatten() {
            match b["type"].as_str() {
                Some("text") if b["text"].as_str().is_some_and(|t| !t.trim().is_empty()) => parts.push(json!({ "k": "text", "text": b["text"] })),
                Some("thinking") if b["thinking"].as_str().is_some_and(|t| !t.trim().is_empty()) => {
                    parts.push(json!({ "k": "think", "text": b["thinking"].as_str().unwrap_or_default().chars().take(3000).collect::<String>() }))
                }
                Some("tool_use") => parts.push(json!({ "k": "tool", "id": b["id"], "name": b["name"], "input": brief(&b["input"]), "state": "run" })),
                _ => {}
            }
        }
        if !parts.is_empty() {
            out.push(json!({ "op": "parts", "parts": parts }));
        }
    }
    out
}

/// 파일의 [from, to) 구간을 읽습니다. 마지막 줄이 아직 쓰는 중이면 그 줄은 다음 읽기로 미룹니다.
fn read_span(path: &PathBuf, from: u64, to: u64, skip_partial_head: bool) -> Result<(String, u64), String> {
    use std::io::{Seek, SeekFrom};
    let mut f = std::fs::File::open(path).map_err(|e| e.to_string())?;
    f.seek(SeekFrom::Start(from)).map_err(|e| e.to_string())?;
    let mut buf = vec![];
    f.take(to - from).read_to_end(&mut buf).map_err(|e| e.to_string())?;
    let end = buf.iter().rposition(|&c| c == b'\n').map(|i| i + 1).unwrap_or(0);
    let start = if skip_partial_head { buf[..end].iter().position(|&c| c == b'\n').map(|i| i + 1).unwrap_or(end) } else { 0 };
    Ok((String::from_utf8_lossy(&buf[start..end]).into_owned(), from + end as u64))
}

fn age_ms(path: &PathBuf) -> u64 {
    std::fs::metadata(path).and_then(|m| m.modified()).ok().and_then(|t| t.elapsed().ok()).map(|d| d.as_millis() as u64).unwrap_or(u64::MAX)
}

/// 세션의 최근 대화를 불러옵니다. 세션 파일은 100MB를 넘기도 하므로 끝에서 12MB만 읽고,
/// 네이티브 메시지 한 통(1MB) 안에 들도록 최근 변경부터 600KB까지만 보냅니다.
/// offset은 다음에 follow로 이어 읽을 위치이고, age는 파일이 마지막으로 바뀐 뒤 지난 시간(ms)입니다.
pub fn load(id: &str) -> Result<Value, String> {
    let path = find_session(id).ok_or_else(|| t!("세션을 찾지 못했습니다.", "Session not found.", "セッションが見つかりません。", "找不到会话。"))?;
    let len = std::fs::metadata(&path).map_err(|e| e.to_string())?.len();
    let from = len.saturating_sub(12 * 1024 * 1024);
    let (text, offset) = read_span(&path, from, len, from > 0)?;
    let mut size = 0;
    let mut keep = vec![];
    for op in ops(&text).into_iter().rev() {
        size += op.to_string().len();
        if size > 600_000 {
            break;
        }
        keep.push(op);
    }
    keep.reverse();
    Ok(json!({ "ops": keep, "offset": offset, "age": age_ms(&path) }))
}

/// 불러온 뒤에 세션 파일에 붙은 줄을 읽어 변경으로 돌려줍니다. 한 번에 512KB까지 읽고 나머지는 다음 호출에서 읽습니다.
pub fn follow(id: &str, offset: u64) -> Result<Value, String> {
    let path = find_session(id).ok_or_else(|| t!("세션을 찾지 못했습니다.", "Session not found.", "セッションが見つかりません。", "找不到会话。"))?;
    let len = std::fs::metadata(&path).map_err(|e| e.to_string())?.len();
    if len < offset {
        return Ok(json!({ "reset": true }));
    }
    let (text, next) = if len > offset { read_span(&path, offset, len.min(offset + 512 * 1024), false)? } else { (String::new(), offset) };
    Ok(json!({ "ops": ops(&text), "offset": next, "age": age_ms(&path) }))
}

/// 이어서 대화할 때 쓸 폴더입니다. 세션 파일에 적힌 프로젝트 폴더가 남아 있으면 그곳에서 실행해야 Claude Code가 세션을 찾습니다.
fn session_cwd(id: &str) -> Option<PathBuf> {
    let path = find_session(id)?;
    let cwd = head_lines(&path, 512 * 1024).iter().find_map(|l| l["cwd"].as_str().map(PathBuf::from))?;
    cwd.is_dir().then_some(cwd)
}
