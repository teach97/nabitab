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
    let mut cmd = Command::new(exe);
    cmd.current_dir(chat_dir())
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
    if let Some(s) = msg["session"].as_str().filter(|s| s.len() <= 64 && s.chars().all(|c| c.is_ascii_hexdigit() || c == '-')) {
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
