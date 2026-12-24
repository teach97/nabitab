//! WSL 안에 설치된 Claude Code를 찾아 연결합니다(Windows 전용). WSL에서도 Windows용 nabitab.exe를 그대로 실행하므로,
//! WSL 쪽 설정에는 /mnt/c/... 형태의 경로를 등록합니다. ID는 `claude-code@배포판`입니다.

use serde_json::{json, Value};
use std::io::Write;
use std::process::{Command, Stdio};

use crate::plat;

const PREFIX: &str = "claude-code@";
const SKILL_DIR: &str = "~/.claude/skills/nabitab";

pub fn distro(id: &str) -> Option<&str> {
    id.strip_prefix(PREFIX)
}

fn name(distro: &str) -> String {
    format!("Claude Code (WSL: {distro})")
}

/// 켜져 있는 배포판입니다. 목록을 볼 때마다 꺼진 WSL을 켜지 않도록 실행 중인 것만 봅니다.
fn running() -> Vec<String> {
    // WSL이 없는 PC의 wsl.exe는 설치하겠냐고 묻고 기다리므로, 등록된 배포판이 있을 때만 부릅니다.
    let registered = cfg!(windows)
        && plat::hide(Command::new("reg").args(["query", r"HKCU\Software\Microsoft\Windows\CurrentVersion\Lxss", "/v", "DefaultDistribution"]))
            .output()
            .is_ok_and(|o| o.status.success());
    if !registered {
        return vec![];
    }
    let out = plat::hide(Command::new("wsl.exe").args(["--list", "--running", "--quiet"]).env("WSL_UTF8", "1")).output();
    out.map(|o| String::from_utf8_lossy(&o.stdout).lines().map(|l| l.trim().to_string()).filter(|l| !l.is_empty()).collect()).unwrap_or_default()
}

/// 배포판 안에서 셸 스크립트를 실행합니다. `arg`는 스크립트의 `$1`이 됩니다.
fn sh(distro: &str, script: &str, arg: &str, input: &str) -> Result<String, String> {
    let mut cmd = Command::new("wsl.exe");
    cmd.args(["-d", distro, "-e", "sh", "-c", script, "sh", arg]).env("WSL_UTF8", "1");
    let mut child = plat::hide(&mut cmd).stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::piped()).spawn().map_err(|e| e.to_string())?;
    let _ = child.stdin.take().unwrap().write_all(input.as_bytes());
    let out = child.wait_with_output().map_err(|e| e.to_string())?;
    if out.status.success() {
        return Ok(String::from_utf8_lossy(&out.stdout).into_owned());
    }
    // 배포판이 없는 경우처럼 wsl.exe 자신의 오류는 stdout으로 나옵니다.
    let (stdout, stderr) = (String::from_utf8_lossy(&out.stdout), String::from_utf8_lossy(&out.stderr));
    let line = stderr.lines().rev().chain(stdout.lines()).find(|l| !l.trim().is_empty());
    Err(line.unwrap_or("wsl.exe").trim().to_string())
}

/// `claude` 명령은 ~/.bashrc 같은 셸 설정이 PATH에 넣어 주는 경우가 많아, 사용자의 로그인 셸에서 실행합니다.
fn claude(distro: &str, command: &str, exe: &str) -> Result<(), String> {
    let script = format!(r#"cd ~ && NABITAB_EXE=$(wslpath -u "$1") && export NABITAB_EXE && exec "$SHELL" -lic '{command}'"#);
    sh(distro, &script, exe, "").map(|_| ())
}

fn install_skill(distro: &str, skill: &str) -> Result<(), String> {
    sh(distro, &format!("mkdir -p {SKILL_DIR} && cat > {SKILL_DIR}/SKILL.md"), "", skill).map(|_| ())
}

/// 켜져 있는 배포판 중 Claude Code를 쓴 적이 있는 곳(~/.claude.json이 있음)의 목록과 연결 여부입니다.
pub fn list() -> Vec<Value> {
    running()
        .iter()
        .filter_map(|d| {
            let config: Value = serde_json::from_str(&sh(d, "cat ~/.claude.json", "", "").ok()?).ok()?;
            Some(json!({ "id": format!("{PREFIX}{d}"), "name": name(d), "installed": true, "connected": config["mcpServers"]["nabitab"].is_object(), "config": "~/.claude.json" }))
        })
        .collect()
}

pub fn connect(distro: &str, exe: &str, skill: &str) -> Result<String, String> {
    claude(distro, r#"claude mcp remove nabitab -s user >/dev/null 2>&1; claude mcp add nabitab -s user -- "$NABITAB_EXE" mcp"#, exe)?;
    install_skill(distro, skill)?;
    let n = name(distro);
    Ok(t!(
        "{n}에 연결했습니다. 사용 안내 스킬도 함께 설치했습니다. 열려 있는 Claude Code는 다시 시작해야 적용됩니다.",
        "Connected {n}. The usage skill was installed too. Restart Claude Code if it is open.",
        "{n} に接続しました。使い方スキルも一緒にインストールしました。開いている Claude Code は再起動すると反映されます。",
        "已连接 {n}。同时安装了使用说明技能。已打开的 Claude Code 需要重新启动才会生效。"
    ))
}

pub fn disconnect(distro: &str, exe: &str) -> Result<String, String> {
    claude(distro, "claude mcp remove nabitab -s user", exe)?;
    sh(distro, &format!("rm -rf {SKILL_DIR}"), "", "")?;
    let n = name(distro);
    Ok(t!("{n} 연결을 해제했습니다.", "Disconnected {n}.", "{n} の接続を解除しました。", "已断开 {n}。"))
}

/// 연결된 배포판의 스킬을 이 버전의 내용으로 맞춥니다.
pub fn refresh_skills(skill: &str) {
    for a in list().iter().filter(|a| a["connected"] == true) {
        let _ = install_skill(distro(a["id"].as_str().unwrap()).unwrap(), skill);
    }
}
