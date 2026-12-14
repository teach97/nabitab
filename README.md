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

## 사용자 방해 줄이기

| 항목 | 동작 |
|---|---|
| 포커스 | 에이전트 창과 탭을 만들 때 사용자 창의 포커스를 가져오지 않습니다. 입력은 CDP로 탭에 직접 전달되어 실제 마우스·키보드를 쓰지 않습니다. |
| 소리 | 에이전트 탭은 모두 음소거합니다. 확장을 다시 불러온 뒤에도 다시 겁니다. |
| 디버깅 안내 바 | 명령이 30초 동안 없으면 디버거를 떼어 안내 바가 사라집니다. 다시 붙어도 이전 스냅샷 참조는 그대로 쓸 수 있습니다. |
| 팝업 창 | 에이전트 탭이 띄운 팝업은 에이전트 창 위치로 옮기고 사용자가 쓰던 크롬 창에 포커스를 돌려줍니다. 로그인 팝업이 동작하도록 `opener` 연결은 유지하며, 에이전트의 현재 탭이 팝업으로 바뀝니다. |
| 최소화 중 스크린샷 | 기본은 복원하지 않고 이유를 알려줍니다. `--restore`(MCP: `restore: true`)를 주면 잠시 복원해 찍고 다시 최소화합니다. |

## 알려진 제약

- **가려진 창**: 크롬은 다른 창에 가려지거나 최소화된 창의 입력을 처리하지 않습니다. 에이전트 창은 사용자가 쓰던 창과 다른 모니터에 열리며, 그래도 가려지면 DOM 이벤트로 대체합니다. 이때 `isTrusted`가 `false`이므로 이를 검사하는 사이트에서는 동작하지 않을 수 있습니다.
- **디버깅 안내 바**: 조작하는 동안에는 크롬 상단에 디버깅 안내 바가 표시됩니다. 확장에서 끌 수 없으며, 사용자가 안내 바에서 취소하면 연결이 끊깁니다.
- **팝업의 순간 포커스**: 팝업이 뜨는 순간 포커스를 잠깐 가져가는 것은 막을 수 없습니다. 사용자가 크롬이 아닌 다른 앱을 쓰고 있었다면 그 앱으로는 포커스를 돌려줄 수 없습니다.
- **계정 공유**: 에이전트의 동작은 사용자 계정에 그대로 남습니다(방문 기록, 메시지 읽음 표시, 추천 등).
- **접근 불가 페이지**: `chrome://` 페이지, 크롬 웹스토어, 다른 확장 페이지는 조작할 수 없습니다.
- **iframe·Shadow DOM**: 스냅샷은 최상위 문서의 일반 DOM만 읽습니다.
- **로컬 접근 권한**: 같은 Windows 사용자 권한으로 실행되는 프로그램은 `%USERPROFILE%\.tabhand\session.json`의 토큰으로 로그인된 크롬을 조작할 수 있습니다.
- **사이트 약관**: 인스타그램 등은 허가 없는 자동화를 약관으로 금지합니다. 대량 반복 동작은 계정 제한으로 이어질 수 있으므로 사람 속도의 보조 작업에 사용하십시오.
