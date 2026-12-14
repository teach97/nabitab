//! Tabhand: 크롬 확장과 에이전트 사이를 중계하는 네이티브 메시징 호스트이자 CLI입니다.
//!
//! - 크롬이 `chrome-extension://...` 인자로 실행하면 호스트로 동작합니다.
//!   stdin/stdout으로 확장과 통신하고, 127.0.0.1의 임의 포트에서 CLI 요청을 받습니다.
//! - `tabhand mcp`로 실행하면 stdio MCP 서버로 동작합니다(src/mcp.rs).
//! - 그 밖의 경우에는 CLI로 동작하여 호스트에 명령을 보내고 결과를 출력합니다.

mod mcp;

use base64::Engine;
use serde_json::{json, Map, Value};
use std::collections::HashMap;
use std::io::{self, BufRead, BufReader, Read, Write};
use std::net::{TcpListener, TcpStream};
use std::path::PathBuf;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{mpsc, Arc, Mutex};
use std::time::Duration;

const HOST_NAME: &str = "com.tabhand.host";
const EXTENSION_ID: &str = "jebaojjmbohjmdpcikjiigmlkdbggjdf";

const USAGE: &str = "\
Tabhand: 실제 크롬 프로필로 에이전트 전용 창의 탭을 조작합니다.

사용법: tabhand <명령> [인자] [--tab <탭 번호>] [--space <작업 공간>]

  status                  연결 상태
  tabs                    작업 공간의 탭 목록 (*는 활성 탭)
  open <url>              새 탭에서 열기
  go <url>                현재 탭에서 이동
  back                    뒤로 가기
  use <탭 번호>           탭 활성화
  close                   탭 닫기
  snap [--all]            조작 가능한 요소와 참조(e12) 출력. Shadow DOM과 iframe 포함 (--all: 화면 밖 포함)
  click <대상>            클릭. 대상이 나타나고 조작 가능해질 때까지 기다림 (--timeout ms, 기본 5000)
  type [대상] <텍스트> [--clear]   입력 (대상을 주면 먼저 클릭, --clear: 기존 내용 삭제)
  press <키>              키 입력 (예: Enter, Escape, Control+a)
  scroll [up|down|픽셀]   스크롤
  wait <조건> [--gone] [--timeout ms]   ms, 텍스트, 선택자, url=주소 일부가 나타날(--gone: 사라질) 때까지 대기
  dialog accept [입력값] | dialog dismiss   열린 alert·confirm·prompt 처리
  dblclick <대상>         더블클릭
  hover <대상>            마우스만 올리기
  drag <끌 대상> <놓을 대상>   끌어 놓기 (HTML5 끌어놓기와 마우스 끌기 모두)
  select <대상> <값...>   select에서 값·보이는 이름·#순번으로 선택 (multiple이면 여러 개)
  upload <대상> <파일...> 파일 입력(숨겨져 있어도) 또는 파일 선택 창을 여는 버튼에 파일 넣기
  downloads [--wait]      에이전트 탭이 받은 파일 (기본 다운로드 폴더\\tabhand, --wait: 끝날 때까지 대기)
  shot [파일.png] [--restore]   스크린샷 저장 후 경로 출력 (--restore: 최소화된 창을 잠시 복원)
  eval <자바스크립트>     페이지에서 실행하고 결과 출력
  handoff                 작업 공간의 창을 앞으로 가져와 사용자에게 넘김
  spaces [close <이름>]   작업 공간 목록 (*는 현재 공간) 또는 공간 닫기
  release                 현재 작업 공간의 창 닫기 (handoff로 넘긴 공간은 닫지 않음)
  cdp <도메인.명령> [JSON] 원시 CDP 명령을 현재 탭에 보내고 결과 출력 (예: cdp Page.getLayoutMetrics)
  reload                  확장 프로그램 다시 불러오기 (확장 코드 수정 후)
  mcp                     stdio MCP 서버로 실행
  install                 네이티브 호스트 등록 (최초 1회)

대상: 참조(e12) · 좌표(x,y) · text=문구(부분 일치) · text=\"문구\"(정확히 일치)
      · role=button[name=\"이름\"] · role=button[name*=\"이름 일부\"] · css=선택자
      선택자 끝에 >> nth=N을 붙이면 N번째(0부터, -1은 마지막)를 고릅니다.
      최상위 문서를 먼저 찾고, 없으면 iframe에서 찾습니다.

작업 공간: 공간마다 전용 창이 하나씩 있어 에이전트 여러 개가 동시에 일할 수 있습니다.
      --space를 주지 않으면 환경 변수 TABHAND_SPACE, 그것도 없으면 default를 씁니다.
      MCP 서버는 따로 정하지 않으면 프로세스마다 mcp-<번호> 공간을 쓰고, 끝날 때 release합니다.
";

fn state_dir() -> PathBuf {
    PathBuf::from(std::env::var("USERPROFILE").expect("USERPROFILE이 없습니다.")).join(".tabhand")
}

fn session_file() -> PathBuf {
    state_dir().join("session.json")
}

fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    if args.iter().any(|a| a.starts_with("chrome-extension://")) {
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
    std::fs::create_dir_all(state_dir()).ok();
    std::fs::write(session_file(), json!({ "port": port, "token": token, "pid": pid }).to_string())
        .expect("세션 파일을 쓸 수 없습니다.");

    let out = Arc::new(Mutex::new(io::stdout()));
    let pending: Pending = Default::default();

    // 확장 → 호스트: 응답을 기다리는 CLI 요청에 전달합니다. 크롬이 연결을 끊으면 종료합니다.
    let reader_pending = pending.clone();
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
            if let Some(tx) = msg["id"].as_u64().and_then(|id| reader_pending.lock().unwrap().remove(&id)) {
                let _ = tx.send(msg);
            }
        }
        let mine = std::fs::read_to_string(session_file())
            .ok()
            .and_then(|s| serde_json::from_str::<Value>(&s).ok())
            .is_some_and(|v| v["pid"].as_u64() == Some(pid as u64));
        if mine {
            let _ = std::fs::remove_file(session_file());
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
        let id = next_id.fetch_add(1, Ordering::Relaxed);
        let (tx, rx) = mpsc::channel();
        pending.lock().unwrap().insert(id, tx);
        write_native(out, &json!({ "id": id, "cmd": req["cmd"], "args": req["args"] }))?;
        let wait = req["args"]["timeout"].as_u64().unwrap_or(30_000) + 5_000;
        rx.recv_timeout(Duration::from_millis(wait)).unwrap_or_else(|_| {
            pending.lock().unwrap().remove(&id);
            json!({ "ok": false, "error": "확장 프로그램이 시간 안에 응답하지 않았습니다." })
        })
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
            "--space" => {
                let v = it.next().ok_or("--space 뒤에 작업 공간 이름이 필요합니다.")?;
                opts.insert("space".into(), json!(v));
            }
            "--tab" | "--timeout" => {
                let n: u64 = it.next().and_then(|v| v.parse().ok()).ok_or(format!("{a} 뒤에 숫자가 필요합니다."))?;
                opts.insert(a[2..].to_string(), json!(n));
            }
            "--all" | "--clear" | "--restore" | "--gone" | "--wait" => {
                opts.insert(a[2..].to_string(), json!(true));
            }
            _ => pos.push(a),
        }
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
        "mcp" => {
            mcp::run(opts.get("space").and_then(|v| v.as_str()).map(str::to_string));
            return Ok(());
        }
        _ => {}
    }
    if !opts.contains_key("space") {
        if let Ok(v) = std::env::var("TABHAND_SPACE") {
            opts.insert("space".into(), json!(v));
        }
    }
    let shot_path = (cmd == "shot").then(|| pos.get(1).cloned());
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
    if let Some(path) = shot_path {
        let png = base64::engine::general_purpose::STANDARD
            .decode(result["png"].as_str().unwrap_or_default())
            .map_err(|e| format!("스크린샷 데이터를 해석할 수 없습니다: {e}"))?;
        let path = match path {
            Some(p) => PathBuf::from(p),
            None => {
                let dir = state_dir().join("shots");
                std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
                let ms = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_millis();
                dir.join(format!("{ms}.png"))
            }
        };
        std::fs::write(&path, png).map_err(|e| format!("{}에 저장할 수 없습니다: {e}", path.display()))?;
        println!("{}", std::path::absolute(&path).unwrap_or(path).display());
    } else if let Some(s) = result.as_str() {
        println!("{s}");
    } else {
        println!("{}", serde_json::to_string_pretty(result).unwrap());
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

fn request(cmd: &str, args: Value) -> Result<Value, String> {
    let not_running = "크롬이 실행 중이 아니거나 Tabhand 확장이 호스트에 연결되지 않았습니다.";
    let session: Value = std::fs::read_to_string(session_file())
        .ok()
        .and_then(|s| serde_json::from_str(&s).ok())
        .ok_or(not_running)?;
    let port = session["port"].as_u64().ok_or(not_running)? as u16;
    let mut stream = TcpStream::connect(("127.0.0.1", port)).map_err(|_| not_running)?;
    let req = json!({ "token": session["token"], "cmd": cmd, "args": args });
    stream.write_all(format!("{req}\n").as_bytes()).map_err(|e| e.to_string())?;
    let mut line = String::new();
    BufReader::new(stream).read_line(&mut line).map_err(|e| e.to_string())?;
    serde_json::from_str(&line).map_err(|_| "호스트 응답을 해석할 수 없습니다.".to_string())
}

/// 실행 파일을 ~/.tabhand로 복사하고 크롬 네이티브 메시징 호스트로 등록합니다.
/// 실행 중인 호스트나 MCP 서버가 있어도 갱신되도록 기존 파일은 매번 다른 이름으로 바꿔 둡니다
/// (Windows는 실행 중인 파일의 이름 변경을 허용합니다). 더 이상 쓰이지 않는 이전 파일은 삭제합니다.
fn install() -> Result<(), String> {
    let dir = state_dir();
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    for entry in std::fs::read_dir(&dir).map_err(|e| e.to_string())?.flatten() {
        if entry.file_name().to_string_lossy().starts_with("tabhand.old") {
            let _ = std::fs::remove_file(entry.path()); // 실행 중인 파일은 삭제되지 않고 남습니다.
        }
    }
    let exe = dir.join("tabhand.exe");
    let ms = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_millis();
    let old = dir.join(format!("tabhand.old-{ms}.exe"));
    if exe.exists() {
        std::fs::rename(&exe, &old).map_err(|e| format!("기존 실행 파일을 교체할 수 없습니다: {e}"))?;
    }
    let me = std::env::current_exe().map_err(|e| e.to_string())?;
    std::fs::copy(&me, &exe).map_err(|e| format!("실행 파일을 복사할 수 없습니다: {e}"))?;

    let manifest = dir.join(format!("{HOST_NAME}.json"));
    let body = json!({
        "name": HOST_NAME,
        "description": "Tabhand native host",
        "path": exe,
        "type": "stdio",
        "allowed_origins": [format!("chrome-extension://{EXTENSION_ID}/")],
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
