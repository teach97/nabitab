//! 사이드 채팅: 확장의 사이드 패널이 보낸 요청으로 Claude Code를 화면 없이 실행하고,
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
const EFFORTS: &[&str] = &["low", "medium", "high", "xhigh", "max"];

const SYSTEM: &str = "You are answering in Nabitab's side chat inside the user's Chrome. \
Use the nabitab MCP tools to browse in the agent window; it is signed in as the user. \
If the user shared a tab, its content is in the message, so answer from it before opening anything. \
Never type passwords or solve CAPTCHAs; hand the window to the user instead. \
Keep answers short and reply in the user's language.";

fn running() -> &'static Mutex<HashMap<u64, u32>> {
    static R: OnceLock<Mutex<HashMap<u64, u32>>> = OnceLock::new();
    R.get_or_init(Default::default)
}

/// PATH와 기본 설치 위치에서 claude 실행 파일을 찾습니다.
fn claude_exe() -> Option<PathBuf> {
    let mut dirs: Vec<PathBuf> = std::env::var_os("PATH").map(|p| std::env::split_paths(&p).collect()).unwrap_or_default();
    if let Ok(h) = std::env::var("USERPROFILE") {
        dirs.push(PathBuf::from(h).join(r".local\bin"));
    }
    dirs.into_iter().map(|d| d.join("claude.exe")).find(|p| p.is_file())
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
                Some("content_block_delta") if e["delta"]["type"] == "text_delta" => vec![json!({ "t": "delta", "text": e["delta"]["text"] })],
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

/// 한 번의 질문을 실행합니다. 사건마다 send를 부르고, 끝나면 종료 상태를 돌려줍니다.
pub fn run(req: u64, msg: &Value, send: impl Fn(Value)) -> Result<Value, String> {
    let exe = claude_exe().ok_or("Claude Code(claude.exe)를 찾지 못했습니다. Claude Code를 설치했는지 확인하십시오.")?;
    let prompt = msg["prompt"].as_str().filter(|p| !p.trim().is_empty()).ok_or("보낼 내용이 없습니다.")?;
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
        .args(["--append-system-prompt", SYSTEM])
        .env("NABITAB_KEEP_SPACE", "1")
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    if let Some(s) = session {
        cmd.args(["--resume", s]);
    }
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x0800_0000); // 콘솔 창을 띄우지 않습니다.
    }
    let mut child = cmd.spawn().map_err(|e| format!("Claude Code를 실행하지 못했습니다: {e}"))?;
    running().lock().unwrap().insert(req, child.id());
    let mut stdin = child.stdin.take().unwrap();
    let text = prompt.to_string();
    std::thread::spawn(move || {
        let _ = stdin.write_all(text.as_bytes());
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
        for ev in events(&v) {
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
            Err(if tail.is_empty() { format!("Claude Code가 답 없이 끝났습니다(종료 코드 {:?}).", status.code()) } else { tail })
        }
    }
}

/// 실행 중인 질문을 멈춥니다. Claude Code와 그 아래 MCP 서버까지 함께 끝냅니다.
pub fn stop(req: u64) -> Result<Value, String> {
    let Some(pid) = running().lock().unwrap().remove(&req) else { return Ok(json!(false)) };
    let mut kill = Command::new("taskkill");
    kill.args(["/PID", &pid.to_string(), "/T", "/F"]).stdout(Stdio::null()).stderr(Stdio::null());
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        kill.creation_flags(0x0800_0000);
    }
    kill.status().map_err(|e| e.to_string())?;
    Ok(json!(true))
}

// ---- Claude Code 세션 기록 ----
// 터미널의 Claude Code와 Claude 데스크톱 앱의 Code 탭은 모두 ~/.claude/projects/<프로젝트>/<세션 ID>.jsonl에 대화를 남깁니다.
// 사이드 채팅의 대화 기록에 이 세션들을 보여 주고, 고르면 그 세션의 프로젝트 폴더에서 이어서 대화합니다.

const LIST_MAX: usize = 40;

fn projects_dir() -> Option<PathBuf> {
    std::env::var("USERPROFILE").ok().map(|h| PathBuf::from(h).join(r".claude\projects"))
}

fn valid_session(id: &str) -> bool {
    !id.is_empty() && id.len() <= 64 && id.chars().all(|c| c.is_ascii_hexdigit() || c == '-')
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
    let t = text.split("\n\n<shared_tab").next().unwrap_or_default().trim();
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
    let path = find_session(id).ok_or("세션을 찾지 못했습니다.")?;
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
    let path = find_session(id).ok_or("세션을 찾지 못했습니다.")?;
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
