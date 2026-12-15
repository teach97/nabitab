//! Nabitab: 크롬 확장과 에이전트 사이를 중계하는 네이티브 메시징 호스트이자 CLI입니다.
//!
//! - 크롬이 `chrome-extension://...` 인자로 실행하면 호스트로 동작합니다.
//!   stdin/stdout으로 확장과 통신하고, 127.0.0.1의 임의 포트에서 CLI 요청을 받습니다.
//! - `nabitab mcp`로 실행하면 stdio MCP 서버로 동작합니다(src/mcp.rs).
//! - 그 밖의 경우에는 CLI로 동작하여 호스트에 명령을 보내고 결과를 출력합니다.

mod agents;
mod chat;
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

const USAGE: &str = "\
Nabitab: 실제 크롬 프로필로 에이전트 전용 창의 탭을 조작합니다.

사용법: nabitab <명령> [인자] [--tab <탭 번호>] [--space <작업 공간>] [--profile <크롬 프로필>]

  status                  연결 상태
  tabs                    작업 공간의 탭 목록 (*는 활성 탭)
  open <url>              새 탭에서 열기
  go <url>                현재 탭에서 이동
  back | forward          뒤로·앞으로 가기
  refresh                 현재 탭 새로고침
  use <탭 번호>           탭 활성화
  close                   탭 닫기
  snap [--all]            조작 가능한 요소와 참조(e12) 출력. Shadow DOM과 iframe 포함 (--all: 화면 밖 포함)
  click <대상>            클릭. 대상이 나타나고 조작 가능해질 때까지 기다림 (--timeout ms, 기본 5000)
  type [대상] <텍스트> [--clear]   입력 (대상을 주면 먼저 클릭, --clear: 기존 내용 삭제)
  paste [대상] <텍스트> [--html <HTML>]   붙여넣기 (리치 편집기는 붙여넣기 이벤트로, 그 밖에는 일반 입력. 클립보드는 쓰지 않음)
  press <키>              키 입력 (예: Enter, Escape, Control+a)
  key down|up <키>        키를 누른 채로 두기·떼기 (수정 키는 그동안의 click·press에 함께 실림)
  mouse move|down|up x,y [--button left|right|middle] | mouse wheel x,y [세로] [가로]   마우스 단계별 조작
  scroll [up|down|픽셀]   스크롤
  wait <조건> [--gone] [--timeout ms]   ms, 텍스트, 선택자, url=주소 일부, js=식이 나타날·참이 될(--gone: 반대) 때까지 대기
  dialog accept [입력값] | dialog dismiss   열린 alert·confirm·prompt 처리
  dblclick <대상>         더블클릭
  hover <대상>            마우스만 올리기
  drag <끌 대상> <놓을 대상>   끌어 놓기 (HTML5 끌어놓기와 마우스 끌기 모두)
  select <대상> <값...>   select에서 값·보이는 이름·#순번으로 선택 (multiple이면 여러 개)
  upload <대상> <파일...> 파일 입력(숨겨져 있어도) 또는 파일 선택 창을 여는 버튼에 파일 넣기
  downloads [--wait]      에이전트 탭이 받은 파일 (기본 다운로드 폴더\\nabitab, --wait: 끝날 때까지 대기)
  inbox [all|clear]       사용자가 우클릭 메뉴로 전달한 페이지·글·링크·이미지 (기본: 새로 온 것만)
  text [대상] [--max N]   본문(또는 대상 요소)을 텍스트로 읽기 (제목 #, 목록 -, 링크 [글자](주소), 기본 20000자)
  extract <항목> [이름=하위CSS[@속성]...] [--limit N]   반복 항목을 JSON 목록으로 뽑기 (기본 100개)
  collect <항목> [필드...] [--limit N] [--scrolls N]   아래로 스크롤하며 중복 없이 모으기 (기본 50개, 10회)
  crawl <주소> [--depth N] [--limit N] [--max N] [--match 패턴]   같은 사이트 안의 링크를 따라가며 페이지마다 본문 읽기 (기본 깊이 2, 20쪽, 쪽당 3000자, 120초)
  shot [대상] [파일.png] [--restore]   스크린샷(대상을 주면 그 요소만) 저장 후 경로 출력 (--restore: 최소화된 창을 잠시 복원)
  pdf [파일.pdf]          현재 탭을 PDF로 저장 후 경로 출력
  log start [--console] | log list [error|warning] [--limit N] | log clear | log stop
                          콘솔·오류 로그 기록·조회 (기본: 브라우저 메시지, --console: console.*·예외까지, 감지 위험 있음)
  history [--limit N] [--space 이름]   Nabitab이 받은 명령 기록 (기본 최근 30개, 입력한 글자는 길이만 남김)
  eval <자바스크립트>     페이지에서 실행하고 결과 출력
  handoff                 작업 공간의 창을 앞으로 가져와 사용자에게 넘김
  spaces [close <이름>]   작업 공간 목록 (*는 현재 공간) 또는 공간 닫기
  release                 현재 작업 공간의 창 닫기 (사용자에게 넘어간 공간은 닫지 않음)
  reclaim                 사용자에게 넘어간 작업 공간 되찾기 (사용자가 창을 직접 조작하거나 handoff하면 넘어감)
  net start [주소 일부] [--all] | net list [주소 일부] | net wait <주소 일부> | net body <번호> [--max N] | net stop
                          네트워크 응답(기본 XHR·fetch) 기록·조회. 기록 중에는 디버깅 안내 바가 계속 보임
  cdp <도메인.명령> [JSON] 원시 CDP 명령을 현재 탭에 보내고 결과 출력 (예: cdp Page.getLayoutMetrics)
  pace [<사이트> <최소>-<최대>|off] | pace reset   쓰기 동작 사이 간격(ms) 규칙 보기·바꾸기
  profiles [name <이름>]  연결된 크롬 프로필 목록, 또는 고른 프로필에 이름 붙이기 (-는 이름 지우기)
  reload [--fresh]        확장 프로그램 다시 불러오기 (--fresh: 작업 공간 정보를 넘기지 않고 탭 그룹 이름으로 다시 찾기)
  mcp                     stdio MCP 서버로 실행
  install                 네이티브 호스트 등록 (최초 1회)
  agents                  에이전트 목록과 연결 상태 (Claude Code, Claude Desktop, Codex, Cursor, VS Code, Gemini CLI, Antigravity, OpenCode)
  connect <에이전트|all>  에이전트에 Nabitab MCP 서버 등록 (설정 파일은 .nabitab.bak으로 백업, 스킬도 설치. Claude Desktop 채팅 제외). all은 설치된 에이전트를 모두 연결
  disconnect <에이전트>   등록 해제
  prompt                  아무 에이전트에게 붙여 넣으면 스스로 연결하게 하는 프롬프트 (목록에 없는 에이전트용)
  skill                   사용 안내 스킬(SKILL.md) 출력

대상: 참조(e12) · 좌표(x,y) · text=문구(부분 일치) · text=\"문구\"(정확히 일치)
      · role=button[name=\"이름\"] · role=button[name*=\"이름 일부\"] · css=선택자
      선택자 끝에 >> nth=N을 붙이면 N번째(0부터, -1은 마지막)를 고릅니다.
      최상위 문서를 먼저 찾고, 없으면 iframe에서 찾습니다.

필드: 항목 안에서 찾는 CSS 선택자입니다. 끝에 @속성을 붙이면 속성 값(href·src는 절대 주소)을,
      없으면 글자를 뽑습니다. 선택자 없이 @속성만 쓰면 항목 자신의 속성입니다.
      예: extract css=article 작성자=\"header a\" 주소=\"a[href*=/p/]@href\" 시각=time@datetime

작업 공간: 공간마다 전용 창이 하나씩 있어 에이전트 여러 개가 동시에 일할 수 있습니다.
      --space를 주지 않으면 환경 변수 NABITAB_SPACE, 그것도 없으면 default를 씁니다.
      MCP 서버는 따로 정하지 않으면 프로세스마다 mcp-<번호> 공간을 쓰고, 끝날 때 release합니다.

크롬 프로필: 프로필이 하나만 연결되어 있으면 그것을 씁니다. 여러 개면 --profile 또는
      NABITAB_PROFILE로 ID나 이름을 정해야 합니다(다른 계정을 잘못 조작하지 않도록).
";

pub fn state_dir() -> PathBuf {
    PathBuf::from(std::env::var("USERPROFILE").expect("USERPROFILE이 없습니다.")).join(".nabitab")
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
        eprintln!("오류: {e}");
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
    let listener = TcpListener::bind("127.0.0.1:0").expect("포트를 열 수 없습니다.");
    let port = listener.local_addr().unwrap().port();
    let mut raw = [0u8; 32];
    getrandom::getrandom(&mut raw).expect("난수를 만들 수 없습니다.");
    let token: String = raw.iter().map(|b| format!("{b:02x}")).collect();
    let pid = std::process::id();
    std::fs::create_dir_all(sessions_dir()).ok();
    // 확장이 연결 직후 보내는 hello(프로필 ID와 이름)를 받은 뒤에 연결 정보 파일을 씁니다.
    let file: Arc<Mutex<Option<PathBuf>>> = Default::default();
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
                if std::fs::write(&path, s.to_string()).is_ok() {
                    *reader_file.lock().unwrap() = Some(path);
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
                        _ => Err("모르는 요청입니다.".to_string()),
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
        if let Some(path) = reader_file.lock().unwrap().take() {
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
        json!({ "ok": false, "error": "인증 토큰이 맞지 않습니다." })
    } else {
        let started = std::time::Instant::now();
        let id = next_id.fetch_add(1, Ordering::Relaxed);
        let (tx, rx) = mpsc::channel();
        pending.lock().unwrap().insert(id, tx);
        write_native(out, &json!({ "id": id, "cmd": req["cmd"], "args": req["args"] }))?;
        // crawl은 여러 페이지를 도므로 기본 제한 시간이 깁니다(확장도 같은 값을 씁니다).
        let default_wait = if req["cmd"] == "crawl" { 120_000 } else { 30_000 };
        let wait = req["args"]["timeout"].as_u64().unwrap_or(default_wait) + 5_000;
        let reply = rx.recv_timeout(Duration::from_millis(wait)).unwrap_or_else(|_| {
            pending.lock().unwrap().remove(&id);
            json!({ "ok": false, "error": "확장 프로그램이 시간 안에 응답하지 않았습니다." })
        });
        record_history(&req, &reply, started.elapsed().as_millis());
        reply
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
                let v = it.next().ok_or(format!("{a} 뒤에 값이 필요합니다."))?;
                opts.insert(a[2..].to_string(), json!(v));
            }
            "--tab" | "--timeout" | "--limit" | "--scrolls" | "--max" | "--depth" => {
                let n: u64 = it.next().and_then(|v| v.parse().ok()).ok_or(format!("{a} 뒤에 숫자가 필요합니다."))?;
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
        print!("{USAGE}");
        return Ok(());
    };
    match cmd.as_str() {
        "help" | "-h" | "--help" => {
            print!("{USAGE}");
            return Ok(());
        }
        "install" => return install(),
        "agents" => {
            for a in agents::list().as_array().unwrap() {
                let state = if a["connected"] == true { "연결됨" } else if a["installed"] == true { "연결 가능" } else { "설치 안 됨" };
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
            let id = pos.get(1).ok_or("에이전트 ID가 필요합니다. 목록은 nabitab agents로 봅니다.")?;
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
        return Err(reply["error"].as_str().unwrap_or("알 수 없는 오류입니다.").to_string());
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
    let bytes = base64::engine::general_purpose::STANDARD.decode(data).map_err(|e| format!("받은 데이터를 해석할 수 없습니다: {e}"))?;
    let path = match path {
        Some(p) => p,
        None => {
            let dir = state_dir().join(dir);
            std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
            dir.join(format!("{}.{ext}", now_ms()))
        }
    };
    std::fs::write(&path, bytes).map_err(|e| format!("{}에 저장할 수 없습니다: {e}", path.display()))?;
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
        target.into_iter().chain([format!("<{}자>", text.chars().count())]).collect()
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
        println!("기록된 명령이 없습니다.");
        return Ok(());
    }
    let now = now_ms() as u64;
    for v in &rows[rows.len().saturating_sub(limit)..] {
        let ago = now.saturating_sub(v["t"].as_u64().unwrap_or(now)) / 1000;
        let ago = match ago {
            0..=59 => format!("{ago}초 전"),
            60..=3599 => format!("{}분 전", ago / 60),
            3600..=86399 => format!("{}시간 전", ago / 3600),
            _ => format!("{}일 전", ago / 86400),
        };
        let argv: Vec<&str> = v["argv"].as_array().into_iter().flatten().filter_map(Value::as_str).collect();
        let result = if v["ok"].as_bool() == Some(true) { "성공".to_string() } else { format!("오류: {}", v["error"].as_str().unwrap_or_default()) };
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
                return Err(format!("파일이 없습니다: {}", p.display()));
            }
            Ok(p.display().to_string())
        })
        .collect()
}

fn valid_profile_id(id: &str) -> bool {
    !id.is_empty() && id.len() <= 40 && id.chars().all(|c| c.is_ascii_alphanumeric() || c == '-')
}

const NOT_RUNNING: &str = "크롬이 실행 중이 아니거나 Nabitab 확장이 호스트에 연결되지 않았습니다.";

/// 연결된 크롬 프로필의 연결 정보입니다. 호스트가 비정상 종료해 남은 파일은 지웁니다.
fn sessions() -> Vec<Value> {
    let mut out = Vec::new();
    for entry in std::fs::read_dir(sessions_dir()).into_iter().flatten().flatten() {
        let Some(s) = std::fs::read_to_string(entry.path()).ok().and_then(|s| serde_json::from_str::<Value>(&s).ok()) else { continue };
        let alive = s["port"].as_u64().is_some_and(|p| {
            TcpStream::connect_timeout(&([127, 0, 0, 1], p as u16).into(), Duration::from_millis(300)).is_ok()
        });
        if alive {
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
            .ok_or_else(|| format!("{want} 프로필이 연결되어 있지 않습니다. 연결된 프로필:\n{}", list()));
    }
    match all.len() {
        0 => Err(NOT_RUNNING.into()),
        1 => Ok(all[0].clone()),
        _ => Err(format!("크롬 프로필 여러 개가 연결되어 있습니다. --profile 또는 NABITAB_PROFILE로 고르십시오(ID나 이름):\n{}", list())),
    }
}

fn request(cmd: &str, args: Value) -> Result<Value, String> {
    request_to(&pick_session()?, cmd, args)
}

fn request_to(session: &Value, cmd: &str, args: Value) -> Result<Value, String> {
    let port = session["port"].as_u64().ok_or(NOT_RUNNING)? as u16;
    let mut stream = TcpStream::connect(("127.0.0.1", port)).map_err(|_| NOT_RUNNING)?;
    let req = json!({ "token": session["token"], "cmd": cmd, "args": args });
    stream.write_all(format!("{req}\n").as_bytes()).map_err(|e| e.to_string())?;
    let mut line = String::new();
    BufReader::new(stream).read_line(&mut line).map_err(|e| e.to_string())?;
    serde_json::from_str(&line).map_err(|_| "호스트 응답을 해석할 수 없습니다.".to_string())
}

/// 연결된 크롬 프로필마다 이름과, 사용자가 마지막으로 쓴 창의 탭 제목을 보여 줍니다(어느 프로필인지 알아보기 위해).
fn list_profiles() -> Result<(), String> {
    let all = sessions();
    if all.is_empty() {
        return Err(NOT_RUNNING.into());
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
    let dir = state_dir();
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    for entry in std::fs::read_dir(&dir).map_err(|e| e.to_string())?.flatten() {
        if entry.file_name().to_string_lossy().starts_with("nabitab.old") {
            let _ = std::fs::remove_file(entry.path()); // 실행 중인 파일은 삭제되지 않고 남습니다.
        }
    }
    let exe = dir.join("nabitab.exe");
    let ms = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_millis();
    let old = dir.join(format!("nabitab.old-{ms}.exe"));
    if exe.exists() {
        std::fs::rename(&exe, &old).map_err(|e| format!("기존 실행 파일을 교체할 수 없습니다: {e}"))?;
    }
    let me = std::env::current_exe().map_err(|e| e.to_string())?;
    std::fs::copy(&me, &exe).map_err(|e| format!("실행 파일을 복사할 수 없습니다: {e}"))?;

    let manifest = dir.join(format!("{HOST_NAME}.json"));
    let body = json!({
        "name": HOST_NAME,
        "description": "Nabitab native host",
        "path": exe,
        "type": "stdio",
        "allowed_origins": EXTENSION_IDS.iter().map(|id| format!("chrome-extension://{id}/")).collect::<Vec<_>>(),
    });
    std::fs::write(&manifest, serde_json::to_string_pretty(&body).unwrap()).map_err(|e| e.to_string())?;

    let key = format!(r"HKCU\Software\Google\Chrome\NativeMessagingHosts\{HOST_NAME}");
    let status = std::process::Command::new("reg")
        .args(["add", &key, "/ve", "/t", "REG_SZ", "/d"])
        .arg(&manifest)
        .arg("/f")
        .status()
        .map_err(|e| e.to_string())?;
    if !status.success() {
        return Err("레지스트리에 등록하지 못했습니다.".into());
    }
    println!("설치했습니다: {}", exe.display());
    println!("등록한 매니페스트: {}", manifest.display());
    Ok(())
}
