//! 운영체제마다 다른 부분을 모읍니다: 홈 폴더, 실행 파일 이름, 자식 프로세스의 창·그룹, 프로세스 종료,
//! 크롬 네이티브 메시징 호스트 등록. Windows와 macOS를 지원합니다(Linux도 경로만 맞추어 둡니다).

use std::path::{Path, PathBuf};
use std::process::Command;

pub fn home() -> PathBuf {
    let key = if cfg!(windows) { "USERPROFILE" } else { "HOME" };
    PathBuf::from(std::env::var(key).unwrap_or_default())
}

/// 앱이 설정을 두는 사용자 폴더입니다(Windows %APPDATA%, macOS ~/Library/Application Support).
pub fn app_data() -> PathBuf {
    if cfg!(windows) {
        PathBuf::from(std::env::var("APPDATA").unwrap_or_default())
    } else if cfg!(target_os = "macos") {
        home().join("Library").join("Application Support")
    } else {
        home().join(".config")
    }
}

/// "a/b/c" 같은 상대 경로를 운영체제 구분자로 이어 붙입니다.
pub fn at(base: impl AsRef<Path>, rel: &str) -> PathBuf {
    rel.split('/').fold(base.as_ref().to_path_buf(), |p, s| p.join(s))
}

/// 실행 파일 이름입니다(Windows는 .exe를 붙입니다).
pub fn exe(name: &str) -> String {
    format!("{name}{}", std::env::consts::EXE_SUFFIX)
}

/// macOS에서 크롬이 띄운 호스트는 PATH가 /usr/bin:/bin 정도뿐이라, 에이전트 CLI가 흔히 설치되는 폴더를 더해 찾습니다.
fn extra_dirs() -> Vec<PathBuf> {
    if cfg!(windows) {
        return vec![at(home(), ".local/bin")];
    }
    let h = home();
    vec![at(&h, ".local/bin"), "/opt/homebrew/bin".into(), "/usr/local/bin".into(), at(&h, ".npm-global/bin"), at(&h, ".bun/bin"), at(&h, ".opencode/bin")]
}

/// PATH와 흔한 설치 폴더에서 실행 파일을 찾습니다.
pub fn which(name: &str) -> Option<PathBuf> {
    let file = exe(name);
    let path: Vec<PathBuf> = std::env::var_os("PATH").map(|p| std::env::split_paths(&p).collect()).unwrap_or_default();
    path.into_iter().chain(extra_dirs()).map(|d| d.join(&file)).find(|p| p.is_file())
}

/// 자식 프로세스 설정: Windows는 콘솔 창을 띄우지 않고, macOS·Linux는 새 프로세스 그룹으로 실행해
/// 멈출 때 그 아래 프로세스(MCP 서버 등)까지 함께 끝낼 수 있게 합니다. PATH에는 흔한 설치 폴더를 더합니다
/// (npm으로 설치한 CLI가 node를 찾아야 하므로).
pub fn hide(cmd: &mut Command) -> &mut Command {
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x0800_0000);
    }
    #[cfg(unix)]
    {
        use std::os::unix::process::CommandExt;
        cmd.process_group(0);
        let mut dirs: Vec<PathBuf> = std::env::var_os("PATH").map(|p| std::env::split_paths(&p).collect()).unwrap_or_default();
        dirs.extend(extra_dirs());
        if let Ok(p) = std::env::join_paths(dirs) {
            cmd.env("PATH", p);
        }
    }
    cmd
}

/// 프로세스와 그 아래 프로세스를 모두 끝냅니다.
pub fn kill_tree(pid: u32) -> std::io::Result<()> {
    let mut kill = if cfg!(windows) {
        let mut c = Command::new("taskkill");
        c.args(["/PID", &pid.to_string(), "/T", "/F"]);
        c
    } else {
        let mut c = Command::new("kill");
        c.args(["-KILL", &format!("-{pid}")]);
        c
    };
    hide(&mut kill).stdout(std::process::Stdio::null()).stderr(std::process::Stdio::null()).status().map(|_| ())
}

/// 크롬에 네이티브 메시징 호스트를 등록합니다. Windows는 레지스트리에 매니페스트 경로를 적고,
/// macOS·Linux는 크롬이 읽는 폴더에 매니페스트를 복사합니다.
pub fn register_host(name: &str, manifest: &Path) -> Result<(), String> {
    if cfg!(windows) {
        let key = format!(r"HKCU\Software\Google\Chrome\NativeMessagingHosts\{name}");
        let status = Command::new("reg").args(["add", &key, "/ve", "/t", "REG_SZ", "/d"]).arg(manifest).arg("/f").status().map_err(|e| e.to_string())?;
        return if status.success() { Ok(()) } else { Err(t!("레지스트리에 등록하지 못했습니다.", "Could not register in the registry.", "レジストリに登録できませんでした。", "无法写入注册表。")) };
    }
    let dir = if cfg!(target_os = "macos") { at(app_data(), "Google/Chrome/NativeMessagingHosts") } else { at(home(), ".config/google-chrome/NativeMessagingHosts") };
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    std::fs::copy(manifest, dir.join(format!("{name}.json"))).map_err(|e| t!("크롬 폴더에 매니페스트를 두지 못했습니다: {e}", "Could not place the manifest in the Chrome folder: {e}", "Chrome のフォルダにマニフェストを置けませんでした: {e}", "无法把清单放入 Chrome 文件夹：{e}"))?;
    Ok(())
}
