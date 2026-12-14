# Tabhand

에이전트가 **사용자의 실제 크롬 프로필**로 브라우저를 조작하게 하는 도구입니다.
별도 브라우저나 별도 프로필을 쓰지 않으므로, 크롬에 로그인된 계정(SNS 등)을 그대로 사용하며 로그인 상태가 항상 실시간으로 일치합니다.

## 구조

```
에이전트 ──CLI──▶ tabhand.exe (Rust, 127.0.0.1 임의 포트 + 토큰)
                     │ 네이티브 메시징(stdin/stdout)
                     ▼
               Tabhand 확장 (MV3, chrome.debugger)
                     │ CDP
                     ▼
           에이전트 전용 크롬 창의 탭 (사용자 프로필 그대로)
```

- **확장**(`extension/`): 에이전트 전용 창을 만들고 그 창의 탭만 조작합니다. 사용자가 쓰는 다른 창의 탭은 건드리지 않습니다.
- **호스트·CLI**(`src/main.rs`): 하나의 실행 파일입니다. 크롬이 실행하면 네이티브 메시징 호스트로, 사용자가 실행하면 CLI로 동작합니다.

## 다른 방식과의 차이

| 항목 | Playwright | ego lite | Tabhand |
|---|---|---|---|
| 사용 프로필 | 새 빈 프로필 | ego 자체 프로필 | 사용자 크롬 프로필 그대로 |
| 크롬 로그인 계정 사용 | 불가 | ego에서 다시 로그인 | 그대로 사용, 실시간 일치 |
| 에이전트 작업 공간 분리 | 별도 브라우저 | task space | 전용 창(다른 모니터에 자동 배치) |
| CDP 탐지 흔적 | `Runtime.enable` 사용 | 확인하지 않음 | `Runtime.enable` 미사용, 스냅샷은 격리 월드에서 실행 |
| 입력 방식 | 실제 입력 | 실제 입력 | 실제 입력(`isTrusted: true`), 창이 가려지면 DOM 이벤트로 대체하고 결과에 표시 |

## 설치

1. 빌드합니다.
   ```powershell
   cargo build --release
   ```
2. 호스트를 등록합니다. 실행 파일을 `%USERPROFILE%\.tabhand\`에 복사하고 `HKCU\Software\Google\Chrome\NativeMessagingHosts\com.tabhand.host`에 등록합니다.
   ```powershell
   .\target\release\tabhand.exe install
   ```
   Claude 데스크톱 앱처럼 레지스트리가 가상화된 환경에서는 크롬이 등록 내용을 보지 못합니다. 일반 PowerShell 창에서 실행하십시오.
3. 크롬에서 `chrome://extensions` → 개발자 모드 → **압축해제된 확장 프로그램 로드** → `extension` 폴더를 선택합니다. 확장 ID는 `jebaojjmbohjmdpcikjiigmlkdbggjdf`로 고정되어 있습니다.

## 사용법

```
tabhand open instagram.com     # 에이전트 창에 새 탭으로 열기
tabhand snap                   # 조작 가능한 요소와 참조 출력
tabhand click e5               # 참조 클릭
tabhand type e11 "검색어" --clear
tabhand press Enter
tabhand shot                   # 스크린샷 경로 출력
tabhand handoff                # 에이전트 창을 앞으로 가져와 사용자에게 넘김
```

전체 명령은 `tabhand help`로 확인합니다. 확장 코드를 고친 뒤에는 `tabhand reload`로 다시 불러옵니다. 에이전트 창은 다시 불러온 뒤에도 유지됩니다.

## MCP

같은 실행 파일을 `tabhand mcp`로 실행하면 stdio MCP 서버로 동작합니다. Claude Code에는 다음과 같이 등록합니다.

```powershell
claude mcp add --scope user tabhand -- C:\Users\<사용자>\.tabhand\tabhand.exe mcp
```

도구는 `navigate`, `snapshot`, `click`, `type`, `press`, `scroll`, `wait`, `screenshot`, `eval`, `tabs`, `handoff`, `batch` 12개입니다.

| 항목 | CLI | MCP |
|---|---|---|
| 명령 1회 시간 | 약 30ms(프로세스 생성 약 22ms 포함) | snapshot 평균 1.5ms |
| 여러 동작 묶기 | 셸 한 줄에 명령 여러 개 | `batch` 도구(실패한 단계에서 멈춤) |
| 스크린샷 | 파일 경로 출력 | 이미지를 바로 반환 |

검증: `node tests/mcp-smoke.mjs <tabhand.exe 경로>` (크롬과 확장이 실행 중이어야 합니다. 시험 페이지 서버는 스크립트가 띄우고 닫습니다.)

`snap` 출력 예:

```
url: https://www.instagram.com/
title: Instagram
scroll: 0/0
[e2] link "홈" -> /
[e5] link "검색" -> /explore/
[e11] textbox "입력 검색"
```

## 알려진 제약

- **가려진 창**: 크롬은 다른 창에 가려지거나 최소화된 창의 입력을 처리하지 않습니다. 에이전트 창은 사용자가 쓰던 창과 다른 모니터에 열리며, 그래도 가려지면 DOM 이벤트로 대체합니다. 이때 `isTrusted`가 `false`이므로 이를 검사하는 사이트에서는 동작하지 않을 수 있습니다. 스크린샷은 창이 최소화되어 있으면 창을 복원한 뒤 찍습니다.
- **디버깅 안내 바**: 조작 중에는 크롬 상단에 디버깅 안내 바가 표시됩니다. 확장에서 끌 수 없습니다.
- **접근 불가 페이지**: `chrome://` 페이지, 크롬 웹스토어, 다른 확장 페이지는 조작할 수 없습니다.
- **iframe·Shadow DOM**: 스냅샷은 최상위 문서의 일반 DOM만 읽습니다.
- **로컬 접근 권한**: 같은 Windows 사용자 권한으로 실행되는 프로그램은 `%USERPROFILE%\.tabhand\session.json`의 토큰으로 로그인된 크롬을 조작할 수 있습니다.
- **사이트 약관**: 인스타그램 등은 허가 없는 자동화를 약관으로 금지합니다. 대량 반복 동작은 계정 제한으로 이어질 수 있으므로 사람 속도의 보조 작업에 사용하십시오.
