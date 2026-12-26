//! Nabitab: 크롬 확장과 에이전트 사이를 중계하는 네이티브 메시징 호스트이자 CLI입니다.
//!
//! - 크롬이 `chrome-extension://...` 인자로 실행하면 호스트로 동작합니다.
//!   stdin/stdout으로 확장과 통신하고, 127.0.0.1의 임의 포트에서 CLI 요청을 받습니다.
//! - `nabitab mcp`로 실행하면 stdio MCP 서버로 동작합니다(src/mcp.rs).
//! - 그 밖의 경우에는 CLI로 동작하여 호스트에 명령을 보내고 결과를 출력합니다.

#[macro_use]
mod i18n;
mod agents;
mod chat;
mod plat;
mod wsl;
mod mcp;

use base64::Engine;
use serde_json::{json, Map, Value};
use std::collections::HashMap;
use std::io::{self, BufRead, BufReader, Read, Write};
use std::net::{TcpListener, TcpStream};
use std::path::PathBuf;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{mpsc, Arc, Mutex, OnceLock};
use std::time::Duration;

const HOST_NAME: &str = "com.nabitab.host";
/// 이 호스트에 연결할 수 있는 확장 ID입니다. 첫 번째는 개발용(manifest의 key로 고정), 두 번째는 크롬 웹스토어 판입니다.
const EXTENSION_IDS: &[&str] = &["jebaojjmbohjmdpcikjiigmlkdbggjdf", "hgkfdnhnmlhecnejdcbcmkpgolaklkif"];

fn usage() -> &'static str {
    match i18n::lang() {
        i18n::Lang::Ko => include_str!("usage/ko.txt"),
        i18n::Lang::En => include_str!("usage/en.txt"),
        i18n::Lang::Ja => include_str!("usage/ja.txt"),
        i18n::Lang::Zh => include_str!("usage/zh.txt"),
    }
}

pub fn state_dir() -> PathBuf {
    plat::home().join(".nabitab")
}

/// 크롬 프로필마다 호스트가 따로 실행되므로 연결 정보도 프로필마다 따로 둡니다: sessions/<프로필 ID>.json
fn sessions_dir() -> PathBuf {
    state_dir().join("sessions")
}

/// 명령을 보낼 크롬 프로필입니다(--profile 또는 NABITAB_PROFILE, ID나 이름).
static PROFILE: OnceLock<String> = OnceLock::new();

fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    // 크롬은 확장 출처를 첫 인자로 넘깁니다. CLI 인자 중간의 확장 주소(open chrome-extension://...)는 호스트 실행이 아닙니다.
    if args.first().is_some_and(|a| a.starts_with("chrome-extension://")) {
        run_host();
        return;
    }
    if let Err(e) = run_cli(args) {
        eprintln!("{}", t!("오류: {e}", "Error: {e}", "エラー: {e}", "错误：{e}"));
        std::process::exit(1);
    }
}

// ---------------- 호스트 ----------------

type Pending = Arc<Mutex<HashMap<u64, mpsc::Sender<Value>>>>;

fn write_native(out: &Mutex<io::Stdout>, msg: &Value) -> io::Result<()> {
    let body = serde_json::to_vec(msg)?;
    let mut o = out.lock().unwrap();
    o.write_all(&(body.len() as u32).to_le_bytes())?;
    o.write_all(&body)?;
    o.flush()
}

fn run_host() {
    agents::refresh_skills();
    // wsl.exe를 부르느라 호스트 시작이 늦어지지 않도록 따로 합니다.
    std::thread::spawn(|| wsl::refresh_skills(agents::skill_text()));
    let listener = TcpListener::bind("127.0.0.1:0").expect("포트를 열 수 없습니다.");
    let port = listener.local_addr().unwrap().port();
    let mut raw = [0u8; 32];
    getrandom::getrandom(&mut raw).expect("난수를 만들 수 없습니다.");
    let token: String = raw.iter().map(|b| format!("{b:02x}")).collect();
    let pid = std::process::id();
    std::fs::create_dir_all(sessions_dir()).ok();
    // 확장이 연결 직후 보내는 hello(프로필 ID와 이름)를 받은 뒤에 연결 정보 파일을 씁니다.
    let file: Arc<Mutex<Option<(PathBuf, String)>>> = Default::default();
    let reader_file = file.clone();
    let session = json!({ "port": port, "token": token, "pid": pid });

    let out = Arc::new(Mutex::new(io::stdout()));
    let pending: Pending = Default::default();

    // 확장 → 호스트: 응답을 기다리는 CLI 요청에 전달합니다. 크롬이 연결을 끊으면 종료합니다.
    let reader_pending = pending.clone();
    let host_out = out.clone();
    std::thread::spawn(move || {
        let mut stdin = io::stdin().lock();
        loop {
            let mut len = [0u8; 4];
            if stdin.read_exact(&mut len).is_err() {
                break;
            }
            let mut body = vec![0u8; u32::from_le_bytes(len) as usize];
            if stdin.read_exact(&mut body).is_err() {
                break;
            }
            let Ok(msg) = serde_json::from_slice::<Value>(&body) else { continue };
            if let Some(id) = msg["hello"]["id"].as_str().filter(|id| valid_profile_id(id)) {
                let path = sessions_dir().join(format!("{id}.json"));
                let mut s = session.clone();
                s["profile"] = json!(id);
                s["name"] = msg["hello"]["name"].clone();
                if let Some(l) = msg["hello"]["lang"].as_str() {
                    i18n::set_from_extension(l);
                    s["lang"] = json!(l);
                }
                let body = s.to_string();
                let mut file = reader_file.lock().unwrap();
                if std::fs::write(&path, &body).is_ok() {
                    *file = Some((path, body));
                }
                continue;
            }
            // 확장이 호스트에게 직접 묻는 요청(에이전트 연결 등)입니다. 파일 작업과 외부 명령이 있으므로 따로 처리합니다.
            if let Some(req) = msg["hostReq"].as_u64() {
                let out = host_out.clone();
                std::thread::spawn(move || {
                    let agent = msg["agent"].as_str().unwrap_or_default();
                    let r = match msg["op"].as_str() {
                        // 사이드 채팅: 진행 중인 사건은 { chat: 요청 번호, ev } 로 보내고, 끝나면 hostRes로 답합니다.
                        Some("chat") => {
                            let ev_out = out.clone();
                            chat::run(req, &msg, |ev| {
                                let _ = write_native(&ev_out, &json!({ "chat": req, "ev": ev }));
                            })
                        }
                        Some("chatStop") => chat::stop(msg["chat"].as_u64().unwrap_or_default()),
                        Some("chatSessions") => chat::sessions(),
                        Some("chatAgents") => chat::agents(),
                        Some("chatLoad") => chat::load(msg["session"].as_str().unwrap_or_default()),
                        Some("chatFollow") => chat::follow(msg["session"].as_str().unwrap_or_default(), msg["offset"].as_u64().unwrap_or_default()),
                        Some("agents") => Ok(agents::list()),
                        Some("connect") => agents::connect(agent).map(Value::from),
                        Some("disconnect") => agents::disconnect(agent).map(Value::from),
                        Some("prompt") => Ok(Value::from(agents::setup_prompt())),
                        _ => Err(t!("모르는 요청입니다.", "Unknown request.", "不明なリクエストです。", "未知的请求。")),
                    };
                    let reply = match r {
                        Ok(v) => json!({ "hostRes": req, "ok": true, "result": v }),
                        Err(e) => json!({ "hostRes": req, "ok": false, "error": e }),
                    };
                    let _ = write_native(&out, &reply);
                });
                continue;
            }
            if let Some(tx) = msg["id"].as_u64().and_then(|id| reader_pending.lock().unwrap().remove(&id)) {
                let _ = tx.send(msg);
            }
        }
        // 같은 프로필의 새 호스트가 이미 파일을 덮어썼으면 지우지 않습니다.
        if let Some((path, _)) = reader_file.lock().unwrap().take() {
            let mine = std::fs::read_to_string(&path)
                .ok()
                .and_then(|s| serde_json::from_str::<Value>(&s).ok())
                .is_some_and(|v| v["pid"].as_u64() == Some(pid as u64));
            if mine {
                let _ = std::fs::remove_file(path);
            }
        }
        std::process::exit(0);
    });

    // CLI가 이 호스트를 비정상 종료한 것으로 잘못 보고 연결 정보 파일을 지웠으면 다시 씁니다.
    std::thread::spawn(move || loop {
        std::thread::sleep(Duration::from_secs(1));
        if let Some((path, body)) = &*file.lock().unwrap() {
            if !path.exists() {
                let _ = std::fs::write(path, body);
            }
        }
    });

    let next_id = Arc::new(AtomicU64::new(1));
    for stream in listener.incoming().flatten() {
        let (out, pending, token, next_id) = (out.clone(), pending.clone(), token.clone(), next_id.clone());
        std::thread::spawn(move || {
            let _ = serve_client(stream, &out, &pending, &token, &next_id);
        });
    }
}

fn serve_client(stream: TcpStream, out: &Mutex<io::Stdout>, pending: &Pending, token: &str, next_id: &AtomicU64) -> io::Result<()> {
    let mut line = String::new();
    BufReader::new(stream.try_clone()?.take(1 << 20)).read_line(&mut line)?;
    let req: Value = serde_json::from_str(&line).unwrap_or(Value::Null);
    let reply = if req["token"].as_str() != Some(token) {
        json!({ "ok": false, "error": t!("인증 토큰이 맞지 않습니다.", "The auth token does not match.", "認証トークンが一致しません。", "认证令牌不匹配。") })
    } else {
        let started = std::time::Instant::now();
        let id = next_id.fetch_add(1, Ordering::Relaxed);
        let (tx, rx) = mpsc::channel();
        pending.lock().unwrap().insert(id, tx);
        // crawl은 여러 페이지를 도므로 기본 제한 시간이 깁니다(확장도 같은 값을 씁니다).
        let default_wait = if req["cmd"] == "crawl" { 120_000 } else { 30_000 };
        let wait = req["args"]["timeout"].as_u64().unwrap_or(default_wait) + 5_000;
        // 확장은 until(1970년부터의 밀리초)이 지난 명령을 실행하지 않습니다.
        let until = now_ms() as u64 + wait;
        write_native(out, &json!({ "id": id, "cmd": req["cmd"], "args": req["args"], "until": until }))?;
        let reply = rx.recv_timeout(Duration::from_millis(wait)).unwrap_or_else(|_| {
            pending.lock().unwrap().remove(&id);
            json!({ "ok": false, "error": t!("확장 프로그램이 시간 안에 응답하지 않았습니다. PC가 바빠 늦어졌을 수 있습니다. 명령이 이미 실행됐을 수 있으니, 페이지 상태를 확인한 뒤 다시 시도하십시오.", "The extension did not respond in time. The computer may be busy. The command may have already run, so check the page before you retry.", "拡張機能が時間内に応答しませんでした。PC の負荷が高い可能性があります。コマンドはすでに実行された可能性があるため、ページの状態を確認してから再試行してください。", "扩展未在规定时间内响应。电脑可能正忙。命令可能已经执行，请先确认页面状态再重试。") })
        });
        // 응답을 먼저 돌려준 뒤 기록합니다(기록 파일 쓰기가 명령 왕복 시간에 들어가지 않게).
        let ms = started.elapsed().as_millis();
        let mut stream = stream;
        let sent = stream.write_all(format!("{reply}\n").as_bytes());
        record_history(&req, &reply, ms);
        return sent;
    };
    let mut stream = stream;
    stream.write_all(format!("{reply}\n").as_bytes())
}

// ---------------- CLI ----------------

fn run_cli(args: Vec<String>) -> Result<(), String> {
    let mut opts = Map::new();
    let mut pos = Vec::new();
    let mut it = args.into_iter();
    while let Some(a) = it.next() {
        match a.as_str() {
            "--space" | "--html" | "--profile" | "--button" | "--match" => {
                let v = it.next().ok_or(t!("{a} 뒤에 값이 필요합니다.", "{a} needs a value.", "{a} の後に値が必要です。", "{a} 后面需要一个值。"))?;
                opts.insert(a[2..].to_string(), json!(v));
            }
            "--tab" | "--timeout" | "--limit" | "--scrolls" | "--max" | "--depth" => {
                let n: u64 = it.next().and_then(|v| v.parse().ok()).ok_or(t!("{a} 뒤에 숫자가 필요합니다.", "{a} needs a number.", "{a} の後に数値が必要です。", "{a} 后面需要一个数字。"))?;
                opts.insert(a[2..].to_string(), json!(n));
            }
            "--all" | "--clear" | "--restore" | "--gone" | "--wait" | "--fresh" | "--console" => {
                opts.insert(a[2..].to_string(), json!(true));
            }
            _ => pos.push(a),
        }
    }
    if let Some(p) = opts.remove("profile").and_then(|v| v.as_str().map(str::to_string)).or_else(|| std::env::var("NABITAB_PROFILE").ok()).filter(|p| !p.is_empty()) {
        PROFILE.set(p).ok();
    }
    let Some(cmd) = pos.first().cloned() else {
        print!("{}", usage());
        return Ok(());
    };
    match cmd.as_str() {
        "help" | "-h" | "--help" => {
            print!("{}", usage());
            return Ok(());
        }
        "install" => return install(),
        "agents" => {
            for a in agents::list().as_array().unwrap() {
                let state = if a["connected"] == true { t!("연결됨", "connected", "接続済み", "已连接") } else if a["installed"] == true { t!("연결 가능", "can connect", "接続可能", "可连接") } else { t!("설치 안 됨", "not installed", "未インストール", "未安装") };
                println!("{:<15} {:<15} {state}", a["id"].as_str().unwrap(), a["name"].as_str().unwrap());
            }
            return Ok(());
        }
        "skill" => {
            print!("{}", agents::skill_text());
            return Ok(());
        }
        "prompt" => {
            println!("{}", agents::setup_prompt());
            return Ok(());
        }
        "connect" | "disconnect" => {
            let id = pos.get(1).ok_or_else(|| t!("에이전트 ID가 필요합니다. 목록은 nabitab agents로 봅니다.", "An agent ID is required. Run nabitab agents for the list.", "エージェント ID が必要です。一覧は nabitab agents で確認できます。", "需要代理 ID。用 nabitab agents 查看列表。"))?;
            let msg = if cmd == "connect" && id == "all" { agents::connect_all() } else if cmd == "connect" { agents::connect(id)? } else { agents::disconnect(id)? };
            println!("{msg}");
            return Ok(());
        }
        "history" => return show_history(&opts),
        "profiles" if pos.len() == 1 => return list_profiles(),
        "mcp" => {
            mcp::run(opts.get("space").and_then(|v| v.as_str()).map(str::to_string));
            return Ok(());
        }
        _ => {}
    }
    if !opts.contains_key("space") {
        if let Ok(v) = std::env::var("NABITAB_SPACE") {
            opts.insert("space".into(), json!(v));
        }
    }
    // 클로드 코드가 실행한 명령에는 이 환경 변수가 있습니다. 사용자 패널에서 누가 쓰는 창인지 보여 주는 데 씁니다.
    if std::env::var_os("CLAUDECODE").is_some() {
        opts.insert("agent".into(), json!("Claude Code"));
    }
    // profiles name <이름>은 고른 프로필의 확장에 보내는 profile 명령입니다.
    let cmd = if cmd == "profiles" { "profile".to_string() } else { cmd };
    // shot [대상] [경로]: 첫 인자가 참조·선택자면 대상, 아니면 경로입니다. pdf [경로].
    let save_path = match cmd.as_str() {
        "shot" => Some(pos.get(if pos.get(1).is_some_and(|p| is_target(p)) { 2 } else { 1 }).cloned()),
        "pdf" => Some(pos.get(1).cloned()),
        _ => None,
    };
    if cmd == "shot" && pos.len() > 2 {
        pos.truncate(2); // 경로는 확장에 보내지 않습니다.
    }
    if cmd == "shot" && pos.get(1).is_some_and(|p| !is_target(p)) {
        pos.truncate(1);
    }
    if cmd == "pdf" {
        pos.truncate(1);
    }
    if cmd == "upload" && pos.len() > 2 {
        let files = upload_paths(&pos[2..])?;
        pos.truncate(2);
        pos.extend(files);
    }
    opts.insert("argv".into(), json!(pos[1..]));
    let reply = request(&cmd, Value::Object(opts))?;
    if reply["ok"].as_bool() != Some(true) {
        return Err(reply["error"].as_str().map(str::to_string).unwrap_or_else(|| t!("알 수 없는 오류입니다.", "Unknown error.", "不明なエラーです。", "未知错误。")));
    }
    let result = &reply["result"];
    if let Some(path) = save_path {
        let (key, dir, ext) = if cmd == "pdf" { ("pdf", "pdf", "pdf") } else { ("png", "shots", "png") };
        let saved = save_base64(result[key].as_str().unwrap_or_default(), path.map(PathBuf::from), dir, ext)?;
        println!("{}", saved.display());
    } else if let Some(s) = result.as_str() {
        println!("{s}");
    } else {
        println!("{}", serde_json::to_string_pretty(result).unwrap());
    }
    Ok(())
}

/// 참조(e12)나 선택자(text=·role=·css=)인지 확인합니다. 확장의 isRef·isSelector와 같은 규칙입니다.
pub fn is_target(s: &str) -> bool {
    s.strip_prefix('e').is_some_and(|n| !n.is_empty() && n.bytes().all(|b| b.is_ascii_digit()))
        || ["text=", "role=", "css="].iter().any(|p| s.starts_with(p))
}

/// base64 데이터를 파일로 저장하고 절대 경로를 돌려줍니다. 경로를 주지 않으면 ~/.nabitab/<dir>/<밀리초>.<ext>에 저장합니다.
pub fn save_base64(data: &str, path: Option<PathBuf>, dir: &str, ext: &str) -> Result<PathBuf, String> {
    let bytes = base64::engine::general_purpose::STANDARD.decode(data).map_err(|e| t!("받은 데이터를 해석할 수 없습니다: {e}", "Could not decode the received data: {e}", "受け取ったデータを解釈できません: {e}", "无法解析收到的数据：{e}"))?;
    let path = match path {
        Some(p) => p,
        None => {
            let dir = state_dir().join(dir);
            std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
            dir.join(format!("{}.{ext}", now_ms()))
        }
    };
    std::fs::write(&path, bytes).map_err(|e| { let p = path.display(); t!("{p}에 저장할 수 없습니다: {e}", "Could not save to {p}: {e}", "{p} に保存できません: {e}", "无法保存到 {p}：{e}") })?;
    Ok(std::path::absolute(&path).unwrap_or(path))
}

fn now_ms() -> u128 {
    std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_millis()
}

// ---------------- 동작 기록 ----------------
// 호스트가 받은 모든 명령을 ~/.nabitab/history.jsonl에 한 줄씩 남깁니다(5MB가 넘으면 history.old.jsonl로 넘김).
// 입력·붙여넣기한 글자는 길이만, 긴 인자는 앞부분만 남깁니다.

static HISTORY_LOCK: Mutex<()> = Mutex::new(());

fn record_history(req: &Value, reply: &Value, ms: u128) {
    let cmd = req["cmd"].as_str().unwrap_or_default();
    let args = &req["args"];
    let argv: Vec<String> = args["argv"].as_array().into_iter().flatten().filter_map(|v| v.as_str().map(str::to_string)).collect();
    let argv: Vec<String> = if cmd == "type" || cmd == "paste" {
        let has_target = args["has_target"].as_bool() == Some(true) || argv.first().is_some_and(|a| is_target(a));
        let (target, text) = if has_target && argv.len() > 1 { (argv.first().cloned(), argv[1..].join(" ")) } else { (None, argv.join(" ")) };
        let n = text.chars().count();
        target.into_iter().chain([t!("<{n}자>", "<{n} chars>", "<{n} 文字>", "<{n} 字>")]).collect()
    } else {
        argv.into_iter().map(|a| if a.chars().count() > 200 { format!("{}…", a.chars().take(200).collect::<String>()) } else { a }).collect()
    };
    let ok = reply["ok"].as_bool() == Some(true);
    let mut line = json!({ "t": now_ms() as u64, "space": args["space"].as_str().unwrap_or("default"), "cmd": cmd, "argv": argv, "ok": ok, "ms": ms as u64 });
    if let Some(tab) = args["tab"].as_u64() {
        line["tab"] = json!(tab);
    }
    if !ok {
        line["error"] = json!(reply["error"].as_str().unwrap_or_default().chars().take(300).collect::<String>());
    }
    let _guard = HISTORY_LOCK.lock().unwrap();
    let path = state_dir().join("history.jsonl");
    if std::fs::metadata(&path).is_ok_and(|m| m.len() > 5 << 20) {
        let _ = std::fs::rename(&path, state_dir().join("history.old.jsonl"));
    }
    if let Ok(mut f) = std::fs::OpenOptions::new().create(true).append(true).open(&path) {
        let _ = writeln!(f, "{line}");
    }
}

fn show_history(opts: &Map<String, Value>) -> Result<(), String> {
    let limit = opts.get("limit").and_then(Value::as_u64).unwrap_or(30) as usize;
    let space = opts.get("space").and_then(Value::as_str);
    let text = std::fs::read_to_string(state_dir().join("history.jsonl")).unwrap_or_default();
    let rows: Vec<Value> = text
        .lines()
        .filter_map(|l| serde_json::from_str::<Value>(l).ok())
        .filter(|v| space.is_none_or(|s| v["space"].as_str() == Some(s)))
        .collect();
    if rows.is_empty() {
        println!("{}", t!("기록된 명령이 없습니다.", "No commands recorded.", "記録されたコマンドはありません。", "没有命令记录。"));
        return Ok(());
    }
    let now = now_ms() as u64;
    for v in &rows[rows.len().saturating_sub(limit)..] {
        let ago = now.saturating_sub(v["t"].as_u64().unwrap_or(now)) / 1000;
        let ago = match ago {
            0..=59 => t!("{ago}초 전", "{ago}s ago", "{ago} 秒前", "{ago} 秒前"),
            60..=3599 => { let m = ago / 60; t!("{m}분 전", "{m}m ago", "{m} 分前", "{m} 分钟前") }
            3600..=86399 => { let h = ago / 3600; t!("{h}시간 전", "{h}h ago", "{h} 時間前", "{h} 小时前") }
            _ => { let d = ago / 86400; t!("{d}일 전", "{d}d ago", "{d} 日前", "{d} 天前") }
        };
        let argv: Vec<&str> = v["argv"].as_array().into_iter().flatten().filter_map(Value::as_str).collect();
        let result = if v["ok"].as_bool() == Some(true) { t!("성공", "ok", "成功", "成功") } else { let e = v["error"].as_str().unwrap_or_default(); t!("오류: {e}", "error: {e}", "エラー: {e}", "错误：{e}") };
        println!("{ago:>8} [{}] {} {} → {result} ({}ms)", v["space"].as_str().unwrap_or_default(), v["cmd"].as_str().unwrap_or_default(), argv.join(" "), v["ms"]);
    }
    Ok(())
}

/// 업로드할 파일을 절대 경로로 바꾸고 있는지 확인합니다. 크롬은 절대 경로만 받습니다.
fn upload_paths(files: &[String]) -> Result<Vec<String>, String> {
    files
        .iter()
        .map(|f| {
            let p = std::path::absolute(f).map_err(|e| format!("{f}: {e}"))?;
            if !p.is_file() {
                let p = p.display();
                return Err(t!("파일이 없습니다: {p}", "File not found: {p}", "ファイルがありません: {p}", "文件不存在：{p}"));
            }
            Ok(p.display().to_string())
        })
        .collect()
}

fn valid_profile_id(id: &str) -> bool {
    !id.is_empty() && id.len() <= 40 && id.chars().all(|c| c.is_ascii_alphanumeric() || c == '-')
}

fn not_running() -> String {
    t!("크롬이 실행 중이 아니거나 Nabitab 확장이 호스트에 연결되지 않았습니다.", "Chrome is not running, or the Nabitab extension is not connected to the host.", "Chrome が起動していないか、Nabitab 拡張機能がホストに接続されていません。", "Chrome 未运行，或 Nabitab 扩展未连接到宿主。")
}

/// 호스트에 연결합니다. 호스트가 살아 있어도 로컬 포트가 겹치는 등으로 한 번은 실패할 수 있어 세 번까지 시도합니다.
fn dial(session: &Value) -> Option<TcpStream> {
    let addr = ([127, 0, 0, 1], session["port"].as_u64()? as u16).into();
    (0..3).find_map(|_| TcpStream::connect_timeout(&addr, Duration::from_millis(300)).ok())
}

/// 연결된 크롬 프로필의 연결 정보입니다. 호스트가 비정상 종료해 남은 파일은 지웁니다.
fn sessions() -> Vec<Value> {
    let mut out = Vec::new();
    for entry in std::fs::read_dir(sessions_dir()).into_iter().flatten().flatten() {
        let Some(s) = std::fs::read_to_string(entry.path()).ok().and_then(|s| serde_json::from_str::<Value>(&s).ok()) else { continue };
        if dial(&s).is_some() {
            out.push(s);
        } else {
            let _ = std::fs::remove_file(entry.path());
        }
    }
    out.sort_by(|a, b| a["profile"].as_str().cmp(&b["profile"].as_str()));
    out
}

fn profile_label(s: &Value) -> String {
    match s["name"].as_str().filter(|n| !n.is_empty()) {
        Some(n) => format!("{} ({n})", s["profile"].as_str().unwrap_or("?")),
        None => s["profile"].as_str().unwrap_or("?").to_string(),
    }
}

/// 명령을 보낼 프로필을 고릅니다. 프로필이 여러 개인데 지정하지 않으면 다른 계정을 조작하지 않도록 거부합니다.
fn pick_session() -> Result<Value, String> {
    let all = sessions();
    let list = || all.iter().map(|s| format!("  {}", profile_label(s))).collect::<Vec<_>>().join("\n");
    if let Some(want) = PROFILE.get() {
        return all
            .iter()
            .find(|s| s["profile"].as_str() == Some(want.as_str()) || s["name"].as_str() == Some(want.as_str()))
            .cloned()
            .ok_or_else(|| { let l = list(); t!("{want} 프로필이 연결되어 있지 않습니다. 연결된 프로필:\n{l}", "Profile {want} is not connected. Connected profiles:\n{l}", "プロファイル {want} は接続されていません。接続中のプロファイル:\n{l}", "配置文件 {want} 未连接。已连接的配置文件：\n{l}") });
    }
    match all.len() {
        0 => Err(not_running()),
        1 => Ok(all[0].clone()),
        _ => { let l = list(); Err(t!("크롬 프로필 여러 개가 연결되어 있습니다. --profile 또는 NABITAB_PROFILE로 고르십시오(ID나 이름):\n{l}", "Several Chrome profiles are connected. Choose one with --profile or NABITAB_PROFILE (ID or name):\n{l}", "複数の Chrome プロファイルが接続されています。--profile または NABITAB_PROFILE で選んでください（ID か名前）:\n{l}", "已连接多个 Chrome 配置文件。请用 --profile 或 NABITAB_PROFILE 选择（ID 或名称）：\n{l}")) }
    }
}

fn request(cmd: &str, args: Value) -> Result<Value, String> {
    request_to(&pick_session()?, cmd, args)
}

fn request_to(session: &Value, cmd: &str, args: Value) -> Result<Value, String> {
    let mut stream = dial(session).ok_or_else(not_running)?;
    let req = json!({ "token": session["token"], "cmd": cmd, "args": args });
    stream.write_all(format!("{req}\n").as_bytes()).map_err(|e| e.to_string())?;
    let mut line = String::new();
    BufReader::new(stream).read_line(&mut line).map_err(|e| e.to_string())?;
    serde_json::from_str(&line).map_err(|_| t!("호스트 응답을 해석할 수 없습니다.", "Could not read the host response.", "ホストの応答を解釈できません。", "无法解析宿主响应。"))
}

/// 연결된 크롬 프로필마다 이름과, 사용자가 마지막으로 쓴 창의 탭 제목을 보여 줍니다(어느 프로필인지 알아보기 위해).
fn list_profiles() -> Result<(), String> {
    let all = sessions();
    if all.is_empty() {
        return Err(not_running());
    }
    for s in &all {
        let info = request_to(s, "profile", json!({ "argv": [] }))
            .ok()
            .and_then(|r| r["result"].as_str().map(str::to_string))
            .unwrap_or_default();
        println!("{}  {info}", profile_label(s));
    }
    Ok(())
}

/// 실행 파일을 ~/.nabitab로 복사하고 크롬 네이티브 메시징 호스트로 등록합니다.
/// 실행 중인 호스트나 MCP 서버가 있어도 갱신되도록 기존 파일은 매번 다른 이름으로 바꿔 둡니다
/// (Windows는 실행 중인 파일의 이름 변경을 허용합니다). 더 이상 쓰이지 않는 이전 파일은 삭제합니다.
fn install() -> Result<(), String> {
    agents::refresh_skills();
    let dir = state_dir();
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    for entry in std::fs::read_dir(&dir).map_err(|e| e.to_string())?.flatten() {
        if entry.file_name().to_string_lossy().starts_with("nabitab.old") {
            let _ = std::fs::remove_file(entry.path()); // 실행 중인 파일은 삭제되지 않고 남습니다.
        }
    }
    let exe = dir.join(plat::exe("nabitab"));
    let ms = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_millis();
    let old = dir.join(format!("nabitab.old-{ms}{}", std::env::consts::EXE_SUFFIX));
    if exe.exists() {
        std::fs::rename(&exe, &old).map_err(|e| t!("기존 실행 파일을 교체할 수 없습니다: {e}", "Could not replace the existing executable: {e}", "既存の実行ファイルを置き換えられません: {e}", "无法替换现有的可执行文件：{e}"))?;
    }
    let me = std::env::current_exe().map_err(|e| e.to_string())?;
    std::fs::copy(&me, &exe).map_err(|e| t!("실행 파일을 복사할 수 없습니다: {e}", "Could not copy the executable: {e}", "実行ファイルをコピーできません: {e}", "无法复制可执行文件：{e}"))?;

    let manifest = dir.join(format!("{HOST_NAME}.json"));
    let body = json!({
        "name": HOST_NAME,
        "description": "Nabitab native host",
        "path": exe,
        "type": "stdio",
        "allowed_origins": EXTENSION_IDS.iter().map(|id| format!("chrome-extension://{id}/")).collect::<Vec<_>>(),
    });
    std::fs::write(&manifest, serde_json::to_string_pretty(&body).unwrap()).map_err(|e| e.to_string())?;

    plat::register_host(HOST_NAME, &manifest)?;
    let e = exe.display();
    println!("{}", t!("설치했습니다: {e}", "Installed: {e}", "インストールしました: {e}", "已安装：{e}"));
    let m = manifest.display();
    println!("{}", t!("등록한 매니페스트: {m}", "Registered manifest: {m}", "登録したマニフェスト: {m}", "已注册的清单：{m}"));
    Ok(())
}
