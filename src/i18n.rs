//! 사용자에게 보이는 문구의 언어(한국어·영어·일본어·중국어)를 고릅니다.
//!
//! 언어는 확장 설정의 화면 언어를 따릅니다. 확장이 연결될 때(hello) 호스트가 받아 `~/.nabitab/lang`에 적어 두고,
//! CLI·MCP는 그 파일을 읽습니다. 환경 변수 `NABITAB_LANG`이 있으면 그것을 먼저 씁니다. 아무것도 없으면 영어입니다.

use std::sync::atomic::{AtomicU8, Ordering};

#[derive(Clone, Copy, PartialEq, Eq)]
pub enum Lang {
    Ko,
    En,
    Ja,
    Zh,
}

/// 0: 호스트가 아님(파일·환경 변수를 읽음), 1~4: 호스트가 확장에게서 받은 Ko·En·Ja·Zh
static CURRENT: AtomicU8 = AtomicU8::new(0);

fn parse(s: &str) -> Option<Lang> {
    match s.trim().get(..2)?.to_ascii_lowercase().as_str() {
        "ko" => Some(Lang::Ko),
        "en" => Some(Lang::En),
        "ja" => Some(Lang::Ja),
        "zh" => Some(Lang::Zh),
        _ => None,
    }
}

fn code(l: Lang) -> u8 {
    match l {
        Lang::Ko => 1,
        Lang::En => 2,
        Lang::Ja => 3,
        Lang::Zh => 4,
    }
}

fn file() -> std::path::PathBuf {
    crate::state_dir().join("lang")
}

pub fn lang() -> Lang {
    match CURRENT.load(Ordering::Relaxed) {
        1 => return Lang::Ko,
        2 => return Lang::En,
        3 => return Lang::Ja,
        4 => return Lang::Zh,
        _ => {}
    }
    // 호스트가 아닌 CLI·MCP는 오래 떠 있는 동안 사용자가 언어를 바꿀 수 있으므로, 저장하지 않고 매번 읽습니다(작은 파일 하나).
    std::env::var("NABITAB_LANG").ok().and_then(|v| parse(&v))
        .or_else(|| std::fs::read_to_string(file()).ok().and_then(|v| parse(&v)))
        .unwrap_or(Lang::En)
}

/// 호스트가 확장에게서 언어를 받으면 이후 문구에 쓰고, CLI·MCP가 읽도록 파일에도 적습니다.
pub fn set_from_extension(s: &str) {
    if let Some(l) = parse(s) {
        CURRENT.store(code(l), Ordering::Relaxed);
        let _ = std::fs::write(file(), s.trim().get(..2).unwrap_or("en"));
    }
}

/// `t!("한국어 {x}", "English {x}", "日本語 {x}", "中文 {x}")`: 지금 언어의 문구를 format!으로 만듭니다.
macro_rules! t {
    ($ko:literal, $en:literal, $ja:literal, $zh:literal $(,)?) => {
        match $crate::i18n::lang() {
            $crate::i18n::Lang::Ko => format!($ko),
            $crate::i18n::Lang::En => format!($en),
            $crate::i18n::Lang::Ja => format!($ja),
            $crate::i18n::Lang::Zh => format!($zh),
        }
    };
}
