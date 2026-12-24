//! 에이전트 원클릭 연결: 설치된 에이전트를 찾고, 그 에이전트의 설정에 Nabitab MCP 서버를 등록하거나 지웁니다.
//!
//! - 설정 파일을 고치기 전에는 같은 폴더에 `<파일 이름>.nabitab.bak`으로 백업을 남깁니다.
//! - 파일을 읽지 못하면(주석이 든 JSON 등) 건드리지 않고 오류를 돌려줍니다.
//! - Claude Code는 설정을 직접 고치지 않고 `claude mcp` 명령을 쓰며, 스킬도 함께 설치합니다.

use serde_json::{json, Map, Value};
use std::path::{Path, PathBuf};
use std::process::Command;

const SERVER: &str = "nabitab";
const SKILL: &str = include_str!("../skills/nabitab/SKILL.md");

enum Kind {
    /// JSON 파일의 `key` 객체 아래에 서버를 둡니다. `typed`면 `"type": "stdio"`를 함께 씁니다(VS Code).
    Json { key: &'static str, typed: bool },
    /// Codex의 config.toml에 `[mcp_servers.nabitab]` 표를 둡니다.
    Toml,
    /// `claude mcp add/remove`를 씁니다.
    ClaudeCode,
    /// OpenCode의 opencode.json `mcp` 아래에 `{ type: "local", command: [...], enabled: true }`로 둡니다(V1 형식, V2에서도 읽음).
    OpenCode,
}

struct Agent {
    id: &'static str,
    name: &'static str,
    kind: Kind,
    /// 설정 파일 경로입니다. 이 파일의 폴더가 있으면 설치된 것으로 봅니다.
    path: PathBuf,
}

use crate::plat::{self, at, home};
use crate::wsl;

fn appdata() -> PathBuf {
    plat::app_data()
}

/// 스토어(MSIX)판 Claude Desktop은 AppData를 패키지 폴더로 옮겨 읽으므로 그 경로를 먼저 찾습니다.
fn claude_desktop_dir() -> PathBuf {
    if !cfg!(windows) {
        return appdata().join("Claude");
    }
    let packages = PathBuf::from(std::env::var("LOCALAPPDATA").unwrap_or_default()).join("Packages");
    if let Ok(entries) = std::fs::read_dir(&packages) {
        for e in entries.flatten() {
            if e.file_name().to_string_lossy().starts_with("Claude_") {
                return at(e.path(), "LocalCache/Roaming/Claude");
            }
        }
    }
    appdata().join("Claude")
}

/// OpenCode는 opencode.json과 opencode.jsonc를 모두 읽습니다. 주석 없는 opencode.json이 있으면 그것을, 없으면 jsonc를 씁니다.
fn opencode_path() -> PathBuf {
    let dir = at(home(), ".config/opencode");
    let json = dir.join("opencode.json");
    let jsonc = dir.join("opencode.jsonc");
    if !json.exists() && jsonc.exists() { jsonc } else { json }
}

fn agents() -> Vec<Agent> {
    let h = home();
    vec![
        Agent { id: "claude-code", name: "Claude Code", kind: Kind::ClaudeCode, path: h.join(".claude.json") },
        Agent { id: "claude-desktop", name: "Claude Desktop", kind: Kind::Json { key: "mcpServers", typed: false }, path: claude_desktop_dir().join("claude_desktop_config.json") },
        Agent { id: "codex", name: "Codex", kind: Kind::Toml, path: at(&h, ".codex/config.toml") },
        Agent { id: "cursor", name: "Cursor", kind: Kind::Json { key: "mcpServers", typed: false }, path: at(&h, ".cursor/mcp.json") },
        Agent { id: "vscode", name: "VS Code", kind: Kind::Json { key: "servers", typed: true }, path: at(appdata(), "Code/User/mcp.json") },
        Agent { id: "gemini", name: "Gemini CLI", kind: Kind::Json { key: "mcpServers", typed: false }, path: at(&h, ".gemini/settings.json") },
        // Antigravity(앱, IDE, CLI 공용)의 전역 MCP 설정입니다. Gemini CLI의 settings.json과는 따로입니다.
        Agent { id: "antigravity", name: "Antigravity", kind: Kind::Json { key: "mcpServers", typed: false }, path: at(&h, ".gemini/config/mcp_config.json") },
        Agent { id: "opencode", name: "OpenCode", kind: Kind::OpenCode, path: opencode_path() },
    ]
}

/// 사용 안내 스킬(SKILL.md) 원문입니다. `nabitab skill`이 출력합니다.
pub fn skill_text() -> &'static str {
    SKILL
}

/// 에이전트에게 붙여 넣으면 스스로 Nabitab을 연결하게 하는 프롬프트입니다. 목록에 없는 에이전트도 이것으로 연결합니다.
pub fn setup_prompt() -> String {
    let exe = exe_path();
    format!(
        "Connect yourself to Nabitab, which lets you use my logged-in Chrome.\n\
1. Run `\"{exe}\" agents`. If you are in that list, run `\"{exe}\" connect <id>` with your id and skip step 2.\n\
2. Otherwise, add a stdio MCP server named \"nabitab\" to your own user-level MCP settings, with command \"{exe}\" and args [\"mcp\"]. If you support Agent Skills, save the output of `\"{exe}\" skill` as nabitab/SKILL.md in your user-level skills folder.\n\
3. Then tell me to restart you so the Nabitab tools load."
    )
}

fn exe_path() -> String {
    crate::state_dir().join(plat::exe("nabitab")).to_string_lossy().into_owned()
}

fn installed(a: &Agent) -> bool {
    match a.kind {
        Kind::ClaudeCode => a.path.exists() || claude_cli().is_some(),
        _ => a.path.parent().is_some_and(Path::exists),
    }
}

fn read_json(path: &Path) -> Result<Value, String> {
    match std::fs::read_to_string(path) {
        Ok(s) if s.trim().is_empty() => Ok(json!({})),
        Ok(s) => serde_json::from_str(&s).map_err(|e| { let p = path.display(); t!("{p}을(를) 읽지 못해 건드리지 않았습니다: {e}", "Could not read {p}, so it was left untouched: {e}", "{p} を読めなかったため変更していません: {e}", "无法读取 {p}，因此未做改动：{e}") }),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(json!({})),
        Err(e) => Err(e.to_string()),
    }
}

fn backup(path: &Path) -> Result<(), String> {
    if path.exists() {
        let mut name = path.file_name().unwrap().to_os_string();
        name.push(".nabitab.bak");
        std::fs::copy(path, path.with_file_name(name)).map_err(|e| t!("백업하지 못해 건드리지 않았습니다: {e}", "Could not make a backup, so nothing was changed: {e}", "バックアップできなかったため変更していません: {e}", "无法备份，因此未做改动：{e}"))?;
    }
    Ok(())
}

fn write(path: &Path, body: &str) -> Result<(), String> {
    backup(path)?;
    if let Some(dir) = path.parent() {
        std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    }
    std::fs::write(path, body).map_err(|e| e.to_string())
}

// ---------------- Codex (TOML) ----------------

/// `[mcp_servers.nabitab]`과 그 하위 표(`[mcp_servers.nabitab.env]` 등)의 줄 범위를 찾습니다.
fn toml_block(text: &str) -> Option<(usize, usize)> {
    let lines: Vec<&str> = text.lines().collect();
    let head = format!("[mcp_servers.{SERVER}]");
    let sub = format!("[mcp_servers.{SERVER}.");
    let start = lines.iter().position(|l| l.trim() == head)?;
    let mut end = start + 1;
    while end < lines.len() {
        let t = lines[end].trim();
        if t.starts_with('[') && !t.starts_with(&sub) {
            break;
        }
        end += 1;
    }
    Some((start, end))
}

fn toml_without_block(text: &str) -> String {
    match toml_block(text) {
        Some((s, e)) => {
            let lines: Vec<&str> = text.lines().collect();
            let mut out: Vec<&str> = lines[..s].to_vec();
            while out.last().is_some_and(|l| l.trim().is_empty()) {
                out.pop();
            }
            out.extend(&lines[e..]);
            out.join("\n") + "\n"
        }
        None => text.to_string(),
    }
}

// ---------------- Claude Code ----------------

fn claude_cli() -> Option<PathBuf> {
    plat::which("claude")
}

fn claude(args: &[&str]) -> Result<(), String> {
    let cli = claude_cli().ok_or_else(|| t!("claude 명령을 찾지 못했습니다.", "Could not find the claude command.", "claude コマンドが見つかりません。", "找不到 claude 命令。"))?;
    let out = plat::hide(Command::new(cli).args(args)).output().map_err(|e| e.to_string())?;
    if out.status.success() {
        Ok(())
    } else {
        Err(String::from_utf8_lossy(&out.stderr).trim().to_string())
    }
}

/// 에이전트가 스킬(SKILL.md)을 읽는 사용자 폴더입니다.
/// ~/.agents/skills는 Codex, Gemini CLI, Antigravity, OpenCode, Cursor, VS Code가 함께 읽는 공용 위치이고,
/// VS Code는 공식 위치인 ~/.copilot/skills에도 둡니다. Claude Desktop 채팅은 로컬 폴더를 읽지 않습니다(설정에서 ZIP 업로드만 가능).
fn skill_dirs(id: &str) -> Vec<PathBuf> {
    let h = home();
    let shared = at(&h, ".agents/skills").join(SERVER);
    match id {
        "claude-code" => vec![at(&h, ".claude/skills").join(SERVER)],
        "claude-desktop" => vec![],
        "vscode" => vec![at(&h, ".copilot/skills").join(SERVER), shared],
        _ => vec![shared],
    }
}

fn install_skill(id: &str) -> Result<(), String> {
    for dir in skill_dirs(id) {
        std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
        std::fs::write(dir.join("SKILL.md"), SKILL).map_err(|e| e.to_string())?;
    }
    Ok(())
}

/// 연결된 에이전트의 스킬 파일이 이 버전의 내용과 다르거나 없으면 새로 씁니다.
/// 업데이트 뒤 설치(`nabitab install`)와 호스트 시작 때 불러, 예전에 연결한 사용자도 새 안내를 받게 합니다.
pub fn refresh_skills() {
    for a in agents().iter().filter(|a| connected(a)) {
        for dir in skill_dirs(a.id) {
            let file = dir.join("SKILL.md");
            if std::fs::read_to_string(&file).ok().as_deref() != Some(SKILL) {
                let _ = std::fs::create_dir_all(&dir).and_then(|_| std::fs::write(&file, SKILL));
            }
        }
    }
}

/// 연결을 푼 에이전트의 스킬 폴더를 지웁니다. 공용 폴더는 아직 연결된 다른 에이전트가 쓰면 남겨 둡니다.
fn remove_skill(id: &str) {
    let still: Vec<PathBuf> = agents().iter().filter(|a| a.id != id && connected(a)).flat_map(|a| skill_dirs(a.id)).collect();
    for dir in skill_dirs(id) {
        if !still.contains(&dir) {
            let _ = std::fs::remove_dir_all(&dir);
        }
    }
}

// ---------------- 공통 ----------------

fn connected(a: &Agent) -> bool {
    match a.kind {
        Kind::Json { key, .. } => read_json(&a.path).is_ok_and(|v| v[key][SERVER].is_object()),
        Kind::ClaudeCode => read_json(&a.path).is_ok_and(|v| v["mcpServers"][SERVER].is_object()),
        Kind::Toml => std::fs::read_to_string(&a.path).is_ok_and(|t| toml_block(&t).is_some()),
        Kind::OpenCode => read_json(&a.path).is_ok_and(|v| v["mcp"][SERVER].is_object() || v["mcp"]["servers"][SERVER].is_object()),
    }
}

fn find(id: &str) -> Result<Agent, String> {
    agents().into_iter().find(|a| a.id == id).ok_or_else(|| t!("모르는 에이전트입니다: {id}", "Unknown agent: {id}", "不明なエージェントです: {id}", "未知的代理：{id}"))
}

/// 에이전트 목록과 상태(설치 여부, 연결 여부)를 돌려줍니다.
pub fn list() -> Value {
    Value::Array(
        agents()
            .iter()
            .map(|a| json!({ "id": a.id, "name": a.name, "installed": installed(a), "connected": connected(a), "config": a.path }))
            .chain(wsl::list())
            .collect(),
    )
}

/// 설치되어 있고 아직 연결되지 않은 에이전트를 모두 연결합니다. 하나가 실패해도 나머지는 계속합니다.
pub fn connect_all() -> String {
    let mut lines = Vec::new();
    for a in agents().iter().filter(|a| installed(a) && !connected(a)) {
        lines.push(match connect(a.id) {
            Ok(m) => m,
            Err(e) => format!("{}: {e}", a.name),
        });
    }
    for a in wsl::list().iter().filter(|a| a["connected"] == false) {
        lines.push(connect(a["id"].as_str().unwrap()).unwrap_or_else(|e| format!("{}: {e}", a["name"].as_str().unwrap())));
    }
    if lines.is_empty() { t!("새로 연결할 에이전트가 없습니다.", "No agents left to connect.", "新しく接続するエージェントはありません。", "没有需要新连接的代理。") } else { lines.join("\n") }
}

pub fn connect(id: &str) -> Result<String, String> {
    if let Some(d) = wsl::distro(id) {
        return wsl::connect(d, &exe_path(), SKILL);
    }
    let a = find(id)?;
    if !installed(&a) {
        let n = a.name;
        return Err(t!("{n}이(가) 설치되어 있지 않습니다.", "{n} is not installed.", "{n} はインストールされていません。", "未安装 {n}。"));
    }
    let exe = exe_path();
    match a.kind {
        Kind::ClaudeCode => {
            let _ = claude(&["mcp", "remove", SERVER, "-s", "user"]);
            claude(&["mcp", "add", SERVER, "-s", "user", "--", &exe, "mcp"])?;
        }
        Kind::Json { key, typed } => {
            let mut v = read_json(&a.path)?;
            if !v.is_object() {
                { let p = a.path.display(); return Err(t!("{p}의 형식이 예상과 달라 건드리지 않았습니다.", "{p} has an unexpected format, so it was left untouched.", "{p} の形式が想定と違うため変更していません。", "{p} 的格式与预期不符，因此未做改动。")); }
            }
            let mut server = Map::new();
            if typed {
                server.insert("type".into(), json!("stdio"));
            }
            server.insert("command".into(), json!(exe));
            server.insert("args".into(), json!(["mcp"]));
            let servers = v.as_object_mut().unwrap().entry(key).or_insert_with(|| json!({}));
            servers.as_object_mut().ok_or_else(|| t!("서버 목록의 형식이 예상과 다릅니다.", "The server list has an unexpected format.", "サーバー一覧の形式が想定と違います。", "服务器列表的格式与预期不符。"))?.insert(SERVER.into(), Value::Object(server));
            write(&a.path, &(serde_json::to_string_pretty(&v).unwrap() + "\n"))?;
        }
        Kind::OpenCode => {
            let mut v = if a.path.exists() { read_json(&a.path)? } else { json!({ "$schema": "https://opencode.ai/config.json" }) };
            if !v.is_object() {
                { let p = a.path.display(); return Err(t!("{p}의 형식이 예상과 달라 건드리지 않았습니다.", "{p} has an unexpected format, so it was left untouched.", "{p} の形式が想定と違うため変更していません。", "{p} 的格式与预期不符，因此未做改动。")); }
            }
            let mcp = v.as_object_mut().unwrap().entry("mcp").or_insert_with(|| json!({}));
            let mcp = mcp.as_object_mut().ok_or_else(|| t!("mcp 항목의 형식이 예상과 다릅니다.", "The mcp entry has an unexpected format.", "mcp 項目の形式が想定と違います。", "mcp 项的格式与预期不符。"))?;
            if let Some(servers) = mcp.get_mut("servers").and_then(Value::as_object_mut) {
                servers.remove(SERVER);
            }
            mcp.insert(SERVER.into(), json!({ "type": "local", "command": [exe, "mcp"], "enabled": true }));
            write(&a.path, &(serde_json::to_string_pretty(&v).unwrap() + "\n"))?;
        }
        Kind::Toml => {
            let text = std::fs::read_to_string(&a.path).unwrap_or_default();
            let mut body = toml_without_block(&text);
            if !body.is_empty() && !body.ends_with("\n\n") {
                body.push('\n');
            }
            body.push_str(&format!("[mcp_servers.{SERVER}]\ncommand = '{exe}'\nargs = [\"mcp\"]\n"));
            write(&a.path, body.trim_start())?;
        }
    }
    install_skill(a.id)?;
    let n = a.name;
    let skill = if skill_dirs(a.id).is_empty() {
        t!(" (Claude Desktop 채팅은 스킬을 파일로 설치할 수 없어 MCP만 연결했습니다.)", " (Claude Desktop chat cannot install skills from files, so only MCP was connected.)", "（Claude Desktop のチャットはファイルからスキルを入れられないため、MCP だけ接続しました。）", "（Claude Desktop 聊天无法从文件安装技能，因此只连接了 MCP。）")
    } else {
        t!(" 사용 안내 스킬도 함께 설치했습니다.", " The usage skill was installed too.", " 使い方スキルも一緒にインストールしました。", " 同时安装了使用说明技能。")
    };
    Ok(t!("{n}에 연결했습니다.{skill} 열려 있는 {n}은(는) 다시 시작해야 적용됩니다.", "Connected {n}.{skill} Restart {n} if it is open.", "{n} に接続しました。{skill} 開いている {n} は再起動すると反映されます。", "已连接 {n}。{skill} 如果 {n} 已打开，需要重新启动后生效。"))
}

pub fn disconnect(id: &str) -> Result<String, String> {
    if let Some(d) = wsl::distro(id) {
        return wsl::disconnect(d, &exe_path());
    }
    let a = find(id)?;
    match a.kind {
        Kind::ClaudeCode => {
            claude(&["mcp", "remove", SERVER, "-s", "user"])?;
        }
        Kind::Json { key, .. } => {
            let mut v = read_json(&a.path)?;
            if v[key][SERVER].is_null() {
                { let n = a.name; return Ok(t!("{n}에는 연결되어 있지 않습니다.", "{n} is not connected.", "{n} には接続されていません。", "{n} 未连接。")); }
            }
            v[key].as_object_mut().unwrap().remove(SERVER);
            write(&a.path, &(serde_json::to_string_pretty(&v).unwrap() + "\n"))?;
        }
        Kind::OpenCode => {
            let mut v = read_json(&a.path)?;
            if !connected(&a) {
                { let n = a.name; return Ok(t!("{n}에는 연결되어 있지 않습니다.", "{n} is not connected.", "{n} には接続されていません。", "{n} 未连接。")); }
            }
            if let Some(mcp) = v["mcp"].as_object_mut() {
                mcp.remove(SERVER);
                if let Some(servers) = mcp.get_mut("servers").and_then(Value::as_object_mut) {
                    servers.remove(SERVER);
                }
            }
            write(&a.path, &(serde_json::to_string_pretty(&v).unwrap() + "\n"))?;
        }
        Kind::Toml => {
            let text = std::fs::read_to_string(&a.path).map_err(|e| e.to_string())?;
            if toml_block(&text).is_none() {
                { let n = a.name; return Ok(t!("{n}에는 연결되어 있지 않습니다.", "{n} is not connected.", "{n} には接続されていません。", "{n} 未连接。")); }
            }
            write(&a.path, &toml_without_block(&text))?;
        }
    }
    remove_skill(a.id);
    { let n = a.name; Ok(t!("{n} 연결을 해제했습니다.", "Disconnected {n}.", "{n} の接続を解除しました。", "已断开 {n}。")) }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// 연결된 에이전트의 오래된 스킬은 새 내용으로 바뀌고, 연결되지 않은 에이전트 폴더는 만들지 않습니다.
    #[test]
    fn refresh_skills_updates_connected_agents_only() {
        let h = std::env::temp_dir().join(format!("nabitab-skill-test-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&h);
        std::fs::create_dir_all(&h).unwrap();
        // 사용자 폴더와 앱 설정 폴더를 모두 임시 폴더로 돌려 실제 설정을 건드리지 않습니다.
        unsafe {
            for k in ["USERPROFILE", "HOME", "APPDATA", "LOCALAPPDATA", "XDG_CONFIG_HOME"] {
                std::env::set_var(k, &h);
            }
        }
        std::fs::write(h.join(".claude.json"), r#"{"mcpServers":{"nabitab":{"command":"x","args":["mcp"]}}}"#).unwrap();
        let claude = at(&h, ".claude/skills").join(SERVER);
        std::fs::create_dir_all(&claude).unwrap();
        std::fs::write(claude.join("SKILL.md"), "old").unwrap();

        refresh_skills();

        assert_eq!(std::fs::read_to_string(claude.join("SKILL.md")).unwrap(), SKILL);
        assert!(!at(&h, ".agents/skills").join(SERVER).exists());
        assert!(!at(&h, ".copilot/skills").join(SERVER).exists());
        let _ = std::fs::remove_dir_all(&h);
    }
}
