# Tabhand

[English](README.md) | **한국어** | [日本語](README.ja.md) | [简体中文](README.zh-CN.md)

**사용자의 실제 크롬 프로필로 동작하는 AI 에이전트용 브라우저입니다.**
에이전트는 전용 크롬 창에서, 사용자가 로그인한 계정 그대로 일합니다. 새 브라우저나 복사한 프로필이 필요 없고, 다시 로그인할 필요도 없습니다.

![에이전트 작업 벤치마크](bench/agent/benchmark-agent.png)

Claude 에이전트가 브라우저 도구 하나만으로 실제 웹 작업 20개를 3번씩 수행했습니다. Tabhand가 가장 빠르고, 가장 많이 성공했으며, 비용도 가장 적었습니다. 측정 방법은 [bench/agent/README.ko.md](bench/agent/README.ko.md)에 있습니다.

| 도구 | 완전 성공률 | 작업당 평균 시간 | 작업당 평균 비용 |
|---|---|---|---|
| **Tabhand** | **100% (60/60)** | **9.8초** | **$0.0018** |
| ego lite | 95.0% | 20.7초 | $0.0035 |
| Aside | 93.3% | 13.3초 | $0.0020 |
| playwright-cli | 75.0% | 17.2초 | $0.0020 |
| agent-browser | 75.0% | 20.9초 | $0.0037 |

## 왜 Tabhand인가

| 다른 에이전트 브라우저의 문제 | Tabhand |
|---|---|
| 새 브라우저에는 로그인이 없어서 다시 로그인하거나 쿠키를 옮겨야 합니다. | 크롬 프로필을 실시간으로 그대로 씁니다. 크롬에서 인스타그램, X, Gmail에 로그인되어 있으면 에이전트도 로그인된 상태이고, 항상 일치합니다. |
| 헤드리스·자동화 브라우저는 Cloudflare, DataDome, PerimeterX, Reddit에서 차단됩니다. | `Runtime.enable` 없이 실제 크롬에서 동작합니다. 시험한 봇 차단 사이트 5곳을 모두 통과했고, bot.sannysoft.com 감지 항목은 0건이었습니다. |
| 페이지 스냅샷이 커서 토큰을 많이 씁니다. | 스냅샷이 작습니다. Reddit 스레드 기준 1,147자로, ego lite는 5,573자, Aside는 14,038자였습니다. |
| 에이전트가 마우스, 키보드, 포커스를 가져갑니다. | 별도 창에서 포커스를 가져가지 않고 일하며, 에이전트 탭은 음소거됩니다. 사용자가 에이전트 창을 클릭하면 조작을 멈추고 제어를 넘깁니다. |

## 동작 방식

```
에이전트 ──CLI 또는 MCP──▶ tabhand.exe (Rust, 127.0.0.1 임의 포트 + 토큰)
                              │ 네이티브 메시징(stdin/stdout)
                              ▼
                        Tabhand 확장 (MV3, chrome.debugger)
                              │ CDP
                              ▼
                  에이전트 전용 크롬 창의 탭 (사용자 프로필)
```

- **확장**(`extension/`): 에이전트 전용 창을 열고 그 창의 탭만 조작합니다. 사용자가 쓰는 다른 창은 건드리지 않습니다.
- **호스트·CLI·MCP 서버**(`src/`): 하나의 실행 파일입니다. 크롬이 실행하면 네이티브 메시징 호스트로, 사용자나 에이전트가 실행하면 CLI 또는 MCP 서버로 동작합니다.

## 요구 사항

- Windows 10 또는 11
- Google Chrome
- Rust(소스에서 빌드할 때)

## 설치

1. 빌드합니다.
   ```powershell
   cargo build --release
   ```
2. 네이티브 메시징 호스트를 등록합니다. 실행 파일을 `%USERPROFILE%\.tabhand\`에 복사하고 `HKCU\Software\Google\Chrome\NativeMessagingHosts\com.tabhand.host`에 등록합니다.
   ```powershell
   .\target\release\tabhand.exe install
   ```
   일반 PowerShell 창에서 실행하십시오. Claude 데스크톱 앱처럼 레지스트리가 가상화된 앱에서는 크롬이 등록 내용을 보지 못합니다.
3. 크롬에서 `chrome://extensions`를 열고 개발자 모드를 켠 뒤, **압축해제된 확장 프로그램 로드**를 눌러 `extension` 폴더를 선택합니다. 확장 ID는 `jebaojjmbohjmdpcikjiigmlkdbggjdf`로 고정되어 있습니다.
4. 권장: 크롬 바로가기에 `--disable-features=CalculateNativeWinOcclusion`을 붙이고 크롬을 다시 실행하십시오. 다른 창에 가려진 에이전트 창도 크롬이 계속 그리므로, 입력과 스크린샷이 그대로 동작합니다.

## 빠른 시작

```powershell
tabhand open instagram.com          # 에이전트 창에 탭 열기
tabhand snap                        # 조작할 수 있는 요소와 참조 출력
tabhand click e5                    # 참조 클릭
tabhand type e11 "검색어" --clear    # 입력란 내용을 바꾸기
tabhand click 'role=button[name="저장"]'   # 선택자는 요소가 나타날 때까지 기다림
tabhand text                        # 페이지를 마크다운에 가까운 텍스트로 읽기
tabhand shot css=main               # 요소 하나만 스크린샷
tabhand handoff                     # 창을 앞으로 가져와 사용자에게 넘기기
```

전체 명령은 `tabhand help`로 확인합니다.

## MCP로 쓰기

같은 실행 파일을 stdio MCP 서버로 실행합니다. Claude Code에는 이렇게 등록합니다.

```powershell
claude mcp add --scope user tabhand -- C:\Users\<사용자>\.tabhand\tabhand.exe mcp
```

`navigate`, `snapshot`, `click`, `type`, `wait`, `screenshot`, `text`, `extract`, `collect`, `network`, `handoff`, `batch` 등 도구 29개를 제공합니다. MCP 서버 프로세스마다 작업 공간 창이 따로 생기므로, 에이전트 세션 여러 개가 동시에 써도 서로의 탭을 건드리지 않습니다.

## 에이전트용 스킬

[skills/tabhand/SKILL.md](skills/tabhand/SKILL.md)는 Claude Code 에이전트에게 언제 Tabhand를 쓸지(크롬 로그인이 필요한 작업)와, 사용자에게 제어를 넘기는 규칙, SNS 쓰기 동작 규칙을 알려 줍니다. 설치:

```powershell
New-Item -ItemType Directory -Force "$env:USERPROFILE\.claude\skills\tabhand"; Copy-Item skills\tabhand\SKILL.md "$env:USERPROFILE\.claude\skills\tabhand\SKILL.md"
```

## 기능

- **대상 지정과 자동 대기**: 참조(`e12`), `text=`, `role=button[name="…"]`, `css=`, `>> nth=N`을 씁니다. 클릭과 입력은 요소가 보이고, 활성 상태이고, 멈출 때까지 기다립니다. 열린 Shadow DOM과 다른 사이트 iframe도 다룹니다.
- **실제 입력**: 클릭과 키 입력을 CDP로 신뢰된 입력(`isTrusted: true`)으로 보냅니다. Lexical, ProseMirror, Draft.js 같은 리치 편집기도 지원합니다.
- **폼과 파일**: `select`, `upload`, `drag`, `hover`, `dblclick`, 다운로드, 자바스크립트 대화상자.
- **크롤링**: `text`는 페이지를 텍스트로 읽고, `extract`는 반복 항목을 JSON으로 뽑고, `collect`는 무한 스크롤 피드를 중복 없이 모읍니다. `net`은 XHR·fetch 응답을 그대로 읽습니다.
- **CAPTCHA 감지**: 페이지 이동 뒤 reCAPTCHA, hCaptcha, Cloudflare, DataDome, PerimeterX, Arkose 화면을 알리고, 사용자에게 넘기라고 안내합니다. 풀거나 우회하지 않습니다.
- **계정 보호**: 인스타그램, X, 페이스북, 스레드에서는 쓰기 동작 사이에 1~3초 간격을 자동으로 둡니다.
- **작업 공간과 프로필**: `--space`로 에이전트마다 전용 창을 씁니다. 크롬 프로필 여러 개를 지원하며, 여러 개가 연결되어 있으면 추측하지 않고 지정을 요구합니다.
- **디버깅**: 콘솔·오류 로그, PDF 저장, 요소 스크린샷, 명령 기록, 원시 CDP.

자세한 설명은 [docs/reference.ko.md](docs/reference.ko.md)에 있습니다.

## 벤치마크

Playwright CLI, agent-browser, ego lite, Aside와 명령 단위로 비교한 결과입니다. 자세한 내용은 [bench/REPORT.ko.md](bench/REPORT.ko.md)에 있습니다.

![벤치마크 표](bench/benchmark-table.png)

![종합 통과율과 작업 시간](bench/benchmark-chart.png)

![기능 비교](bench/benchmark-features.png)

다시 실행하려면:

```powershell
node bench/run.mjs tabhand playwright agent-browser ego aside   # 명령 단위 벤치마크
node bench/agent/run.mjs --reps 3                               # 에이전트 작업 벤치마크
```

## 제약

- **디버깅 안내 바**: Tabhand가 탭을 조작하는 동안 크롬 상단에 디버깅 안내 바가 보입니다. 확장에서는 숨길 수 없으며, 마지막 명령 30초 뒤에 사라집니다.
- **가려진 창**: 권장 크롬 옵션이 없으면 크롬은 완전히 가려진 창의 입력을 처리하지 않습니다. 이때 Tabhand는 DOM 이벤트(`isTrusted: false`)로 대체하고 결과에 표시합니다.
- **계정 공유**: 에이전트의 동작은 실제 계정에 그대로 남습니다(방문 기록, 읽음 표시, 추천 등).
- **조작할 수 없는 페이지**: `chrome://` 페이지, 크롬 웹스토어, 다른 확장의 페이지, 닫힌 Shadow DOM.
- **로컬 접근**: 같은 Windows 사용자 권한으로 실행되는 프로그램은 `%USERPROFILE%\.tabhand\sessions\`의 토큰으로 로그인된 크롬을 조작할 수 있습니다.
- **사이트 약관**: 인스타그램, X 등은 허가 없는 자동화를 금지합니다. 대량 반복이 아닌, 사람 속도의 보조 작업에 쓰십시오.
