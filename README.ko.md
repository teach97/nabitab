<div align="center">

<img src="assets/banner.png" width="100%" alt="Nabitab">

# Nabitab

**AI 에이전트가 이미 로그인된 내 크롬을 그대로 씁니다.**

[![Chrome Web Store](https://img.shields.io/badge/Chrome%20Web%20Store-Add%20to%20Chrome-0f172a?style=for-the-badge&logo=googlechrome&logoColor=white)](https://chromewebstore.google.com/detail/hgkfdnhnmlhecnejdcbcmkpgolaklkif)
![Windows 10/11](https://img.shields.io/badge/Windows-10%20%7C%2011-0f172a?style=for-the-badge)
![macOS beta](https://img.shields.io/badge/macOS-beta-0f172a?style=for-the-badge&logo=apple&logoColor=white)
![Chrome MV3](https://img.shields.io/badge/Chrome-MV3%20extension-0f172a?style=for-the-badge&logo=googlechrome&logoColor=white)
![MCP](https://img.shields.io/badge/MCP-31%20tools-0f172a?style=for-the-badge)
![Rust](https://img.shields.io/badge/Rust-single%20binary-0f172a?style=for-the-badge&logo=rust&logoColor=white)
[![Ko-fi](https://img.shields.io/badge/Ko--fi-%ED%9B%84%EC%9B%90%ED%95%98%EA%B8%B0-ff5e5b?style=for-the-badge&logo=kofi&logoColor=white)](https://ko-fi.com/setup_cloud)

[English](README.md) · **한국어** · [日本語](README.ja.md) · [简体中文](README.zh-CN.md)

[빠른 시작](#빠른-시작) · [주요 기능](#주요-기능) · [벤치마크](#벤치마크) · [Nabitab과 다른 에이전트 브라우저](#nabitab과-다른-에이전트-브라우저) · [동작 방식](#동작-방식) · [제약](#제약) · [문서](#문서)

<a href="https://nabitab.set-up.cloud/ko#video"><img src="assets/demo.webp" width="100%" alt="Nabitab 데모: 에이전트가 전용 크롬 창에서 문의를 열고, 환불 전에 허락을 받은 뒤 답장을 보냅니다"></a>

[소리와 함께 보기(25초)](https://nabitab.set-up.cloud/ko#video)

</div>

Nabitab은 사용자의 실제 크롬 프로필로 동작하는 AI 에이전트용 브라우저입니다. 에이전트는 전용 크롬 창에서, 사용자가 로그인한 계정 그대로 일합니다. 새 브라우저도, 복사한 프로필도, 다시 로그인할 일도 없습니다.

대부분의 에이전트 도구는 별도의 브라우저를 띄웁니다. 그 브라우저는 내 계정에 로그인되어 있지 않고, 헤드리스 브라우저는 Reddit이나 G2 같은 사이트에서 봇으로 차단됩니다. Nabitab은 반대로 갑니다. 크롬 확장과 작은 Rust 호스트를 통해 Claude Code, Codex 등 어떤 에이전트든 CLI나 MCP 서버로, 지금 쓰는 크롬을 조작합니다. 마우스와 포커스는 가져가지 않습니다.

![에이전트 작업 벤치마크: Nabitab 성공률 100%, 작업당 11.0초, $0.0021](bench/agent/benchmark-hero.png)

## 빠른 시작

### 1. 설치

Windows 10·11 또는 macOS(베타)와 Google Chrome이 필요합니다.

**확장:** [크롬 웹스토어의 Nabitab](https://chromewebstore.google.com/detail/hgkfdnhnmlhecnejdcbcmkpgolaklkif). 여기서 크롬에 추가하면 됩니다. 아래 한 줄 설치는 도우미를 설치하고 에이전트를 연결하는 데 그대로 필요합니다.

**한 줄 설치(권장).** 일반 PowerShell 창을 열고 붙여 넣습니다.
```powershell
irm https://nabitab.set-up.cloud/install.ps1 | iex
```
[최신 릴리스](https://github.com/teach97/nabitab/releases/latest)에서 도우미를 받아 SHA-256을 확인하고, 크롬에 등록하고, 설치된 AI 에이전트를 모두 연결한 뒤, 확장의 크롬 웹스토어 페이지를 엽니다. 아직 추가하지 않았다면 그 페이지에서 **Chrome에 추가**를 누르고, 에이전트를 다시 시작하면 끝입니다. 스크립트 내용은 [site/install.ps1](site/install.ps1)에서 먼저 볼 수 있습니다.

**macOS(베타).** 터미널을 열고 붙여 넣습니다.
```sh
curl -fsSL https://nabitab.set-up.cloud/install.sh | sh
```
같은 단계를 거칩니다. macOS 도우미는 Apple 실리콘과 Intel을 함께 지원하는 universal 바이너리로, GitHub Actions에서 빌드와 기본 동작 시험을 거쳤지만 실제 Mac에서는 아직 시험하지 않았습니다. 릴리스마다 함께 올라갑니다. 스크립트: [site/install.sh](site/install.sh).

일반 PowerShell 창에서 실행하십시오. 레지스트리를 가상화하는 앱(Claude 데스크톱 앱 등) 안에서는 크롬이 등록을 보지 못합니다.

**에이전트에게 맡기기.** 터미널의 Claude Code, Codex, Gemini CLI 등 명령을 실행할 수 있는 에이전트에 붙여 넣습니다.
```text
Install Nabitab for me (https://github.com/teach97/nabitab). It lets you use my signed-in Chrome.
1. On Windows, if you are running inside the Claude desktop app, do not run the installer yourself: Chrome cannot see a registration made from inside that app. Ask me to open a regular PowerShell window and run the command in step 2.
2. Otherwise run the installer. Windows (PowerShell): irm https://nabitab.set-up.cloud/install.ps1 | iex — macOS (Terminal): curl -fsSL https://nabitab.set-up.cloud/install.sh | sh
3. If the Nabitab extension is not in my Chrome yet, ask me to add it from the Chrome Web Store: https://chromewebstore.google.com/detail/hgkfdnhnmlhecnejdcbcmkpgolaklkif
4. Remind me to restart you so the Nabitab tools appear.
```

**소스에서 직접 빌드하기**(Rust 필요):

1. 빌드합니다.
   ```powershell
   cargo build --release
   ```
2. 네이티브 메시징 호스트를 등록합니다. 실행 파일을 `%USERPROFILE%\.nabitab\`에 복사하고 `HKCU\Software\Google\Chrome\NativeMessagingHosts\com.nabitab.host`에 등록합니다.
   ```powershell
   .\target\release\nabitab.exe install
   ```
   일반 PowerShell 창에서 실행하십시오. Claude 데스크톱 앱처럼 레지스트리가 가상화된 앱에서는 크롬이 등록 내용을 보지 못합니다.
3. 크롬에서 `chrome://extensions`를 열고 개발자 모드를 켠 뒤, **압축해제된 확장 프로그램 로드**를 눌러 `extension` 폴더를 선택합니다. 확장 ID는 `jebaojjmbohjmdpcikjiigmlkdbggjdf`로 고정되어 있습니다.
4. 권장: 크롬 바로가기에 `--disable-features=CalculateNativeWinOcclusion`을 붙이고 크롬을 다시 실행하십시오. 다른 창에 가려진 에이전트 창도 크롬이 계속 그리므로, 입력과 스크린샷이 그대로 동작합니다.
   - **바로가기에 넣었는데도 적용되지 않는다면:** 크롬은 처음 켜질 때의 옵션만 씁니다. 다른 앱의 링크나 시작 메뉴로 크롬이 먼저 켜졌다면, 크롬을 완전히 종료한 뒤 그 바로가기로 다시 켜십시오. `chrome://version`의 **명령줄**에 옵션이 보이면 적용된 것입니다.

### 2. 에이전트 연결

크롬 툴바의 Nabitab 아이콘을 누르고 **설정 → 에이전트**에서 쓰는 에이전트의 **연결**을 누릅니다. 그 에이전트의 설정에 MCP 서버가 등록되고(기존 설정은 `.nabitab.bak`으로 백업), [에이전트 스킬](skills/nabitab/SKILL.md)도 함께 설치되며 Nabitab을 업데이트하면 자동으로 새 내용으로 바뀝니다(Claude Desktop 채팅은 설정에서 올린 스킬만 읽어서 제외). 지원하는 에이전트는 Claude Code, Claude Desktop, Codex(CLI, IDE 확장, 앱), Cursor, VS Code, Gemini CLI, Antigravity, OpenCode입니다. **모두 연결**을 누르면 설치된 에이전트를 한 번에 연결합니다. 목록에 없는 에이전트는 **프롬프트 복사**를 눌러 그 에이전트에 붙여 넣으면 스스로 연결하고 스킬을 설치합니다. 연결한 뒤에는 에이전트를 다시 시작합니다.

명령줄에서도 할 수 있습니다.

```powershell
nabitab agents                 # 에이전트 목록과 연결 상태
nabitab connect claude-code    # 또는 claude-desktop, codex, cursor, vscode, gemini, windsurf
```

**WSL 안의 Claude Code(Windows).** 위 방법대로 Windows에 Nabitab을 설치합니다. WSL이 켜져 있으면 그 안의 Claude Code가 목록에 **Claude Code (WSL: Ubuntu)**로 나옵니다. **연결**을 누르거나 `nabitab connect claude-code@Ubuntu`를 실행하십시오. 직접 등록하려면 WSL 안에서 실행합니다:
```sh
claude mcp add nabitab -s user -- /mnt/c/Users/<Windows 사용자 이름>/.nabitab/nabitab.exe mcp
```
사이드 채팅은 Windows에 설치된 Claude Code로 실행됩니다. 파일 경로를 받는 도구에는 Windows 경로(`wslpath -w <파일>`)를 써야 합니다.

### 3. 첫 작업 해 보기

로그인이 필요한 일을 에이전트에게 맡겨 보십시오.

```
Nabitab으로 내 GitHub 알림을 열고 읽지 않은 것만 정리해 줘.
```

CLI로 직접 조작할 수도 있습니다.

```powershell
nabitab open instagram.com          # 에이전트 창에 탭 열기
nabitab snap                        # 조작할 수 있는 요소와 참조 출력
nabitab click e5                    # 참조 클릭
nabitab type e11 "검색어" --clear    # 입력란 내용을 바꾸기
nabitab click 'role=button[name="저장"]'   # 선택자는 요소가 나타날 때까지 기다림
nabitab text                        # 페이지를 마크다운에 가까운 텍스트로 읽기
nabitab shot css=main               # 요소 하나만 스크린샷
nabitab handoff                     # 창을 앞으로 가져와 사용자에게 넘기기
```

전체 명령은 `nabitab help`로 확인합니다.

## 주요 기능

| 기능 | 하는 일 |
|---|---|
| **실시간 크롬 로그인** | 크롬 프로필을 실시간으로 그대로 씁니다. 크롬에서 인스타그램, X, Gmail에 로그인되어 있으면 에이전트도 로그인된 상태이고, 항상 일치합니다. |
| **봇 차단 통과** | `Runtime.enable` 없이 실제 크롬에서 동작합니다. 시험한 봇 차단 사이트 5곳을 모두 통과했고, bot.sannysoft.com 감지 항목은 0건이었습니다. |
| **작은 스냅샷, 적은 토큰** | Reddit 스레드 기준 1,147자입니다. ego lite는 6,281자, Aside는 14,020자였습니다. |
| **포커스를 뺏지 않음** | 별도 창에서 포커스를 가져가지 않고 일하며, 에이전트 탭은 음소거됩니다(설정에서 끌 수 있음). 에이전트 창은 가장자리 빛으로 표시되고, 창의 **정지** 버튼을 누르면 사용자에게 넘어옵니다. |
| **에이전트 상태 표시** | 에이전트 창마다 반투명 상태 표시가 뜹니다. 에이전트가 일하는 동안 나비가 날갯짓하고 테두리에 파란 빛이 돌며, **정지**를 누르면 둘 다 회색으로 멈춥니다. 끌어서 아무 데나 옮길 수 있고(두 번 누르면 제자리), **에이전트의 제어 복귀**에서 에이전트가 창을 다시 가져갈 때 자동으로 할지, 수동 승인을 받을지 고를 수 있습니다. |
| **사이드 채팅** | **Alt+Shift+N**을 누르거나, 우클릭해 **Nabitab 채팅 열기**를 고르거나, 툴바 패널의 **채팅**을 누릅니다. 크롬 사이드 패널에 채팅이 열리고, 내 PC의 Claude Code나 Codex를 내 로그인 그대로 실행하므로 API 키가 필요 없습니다. 모델과 추론 강도를 고르고, 보고 있는 탭을 공유하고, 지난 대화를 다시 열고, 언제든 멈출 수 있습니다. 기본으로는 Nabitab 브라우저 도구만 쓸 수 있습니다. 대화 기록에서 Claude Code 세션을 열면 생각 과정과 도구 단계까지 실시간으로 따라갑니다. 공유한 탭은 새 탭으로 다시 열지 않고, 보고 있는 화면 위치까지 그대로 읽습니다. 이미지는 붙여넣기, 끌어다 놓기, **+** 메뉴로 5장까지 첨부할 수 있습니다. |
| **끝난 일 구분하기** | 툴바 아이콘을 누르면 작업 중인 창, 끝났거나 쉬는 창, 내가 이어받을 창이 나뉘어 보입니다. 에이전트가 끝낸 일에는 결과 한 줄이 붙고, 쉬는 창은 한 번에 닫을 수 있습니다. |
| **에이전트에게 페이지 보내기** | 내 탭에서 페이지, 선택한 글, 링크, 이미지를 우클릭해 **Nabitab 에이전트에게 전달하기**를 고르면 에이전트가 `inbox`로 읽습니다. 패널에서 그 페이지들로 바로 채팅을 시작할 수도 있습니다. 툴바 아이콘에 읽지 않은 개수가 표시됩니다. 에이전트가 내 다른 탭을 보지 못하게 하려면 안전 설정의 **일반 탭 접근**을 차단으로 바꿉니다. |
| **대상 지정과 자동 대기** | 참조(`e12`), `text=`, `role=button[name="…"]`, `css=`, `>> nth=N`을 씁니다. 클릭과 입력은 요소가 보이고, 활성 상태이고, 멈출 때까지 기다립니다. 열린 Shadow DOM과 다른 사이트 iframe도 다룹니다. |
| **실제 입력** | 클릭과 키 입력을 CDP로 신뢰된 입력(`isTrusted: true`)으로 보냅니다. Lexical, ProseMirror, Draft.js 같은 리치 편집기도 됩니다. |
| **내장 크롤링** | `text`는 페이지를 텍스트로 읽고, `extract`는 반복 항목을 JSON으로 뽑고, `collect`는 무한 스크롤 피드를 중복 없이 모으고, `net`은 XHR·fetch 응답을 읽고, `crawl`은 같은 사이트 안의 링크를 따라가며 페이지를 모읍니다(로그인해야 보이는 페이지 포함). |
| **CAPTCHA 감지** | 페이지 이동 뒤 reCAPTCHA, hCaptcha, Cloudflare, DataDome, PerimeterX, Arkose 화면을 알리고, 사용자에게 넘기라고 안내합니다. 풀거나 우회하지 않습니다. |
| **계정 보호** | 인스타그램, X, 페이스북, 스레드에서는 쓰기 동작 사이에 1~3초 간격을 자동으로 둡니다. |
| **민감한 동작과 접근 차단** | **민감한 동작**은 세 단계입니다. 전부 허용은 묻지 않고 누릅니다. 부분 허용(기본값)은 결제, 구매, 송금 같은 금전 관련 동작과 삭제 같은 되돌릴 수 없는 동작만 에이전트 창에서 허용·거부를 묻습니다. 끔은 보내기, 게시, 결제, 삭제, 팔로우, 좋아요 같은 민감한 버튼을 아예 누르지 못하게 막습니다. **차단할 사이트**에 등록한 사이트는 열기, 읽기, 조작 모두 할 수 없습니다. **Nabitab 설정 접근**은 에이전트가 패널·설정 화면을 열기 전에 묻습니다(허용, 묻기, 차단). **일반 탭 접근**은 에이전트가 사용자 탭을 탭 번호로 지정해 앞으로 가져오지 않고 읽고 조작하게 합니다(기본 허용, 차단 가능). **열린 탭 먼저 쓰기**(기본 꺼짐)를 켜면 에이전트가 자기 창에서 열기 전에 열린 탭에서 먼저 찾거나 공유한 탭을 그대로 씁니다. **명령이 끝나면 바로 연결 끊기**(기본 꺼짐)를 켜면 명령이 끝나는 즉시 디버거를 떼어 크롬의 디버깅 알림이 바로 사라집니다. 창의 상태 표시와 테두리 빛도 마지막 명령 뒤 30초가 지나면 숨깁니다. |
| **툴바 패널과 설정** | 아이콘을 누르면 지금 보는 페이지 위에 반투명 패널이 뜹니다. 작업 공간마다, 그리고 내 탭에서 무엇을 하는지 보고, 하나씩 또는 한 번에 전부 멈추고, 모든 설정(에이전트, 안전, 창, 알림, 일반)을 패널 안에서 바로 바꿉니다. 피드백도 패널에서 바로 보낼 수 있고, 원하면 최근 에이전트 동작 기록을 함께 첨부합니다. 영어, 한국어, 일본어, 중국어를 지원합니다. |
| **여러 에이전트 동시 사용** | MCP 서버 프로세스마다, 또는 `--space`마다 전용 창이 생기므로 에이전트 세션끼리 서로의 탭을 건드리지 않습니다. 크롬 프로필 여러 개를 지원하며, 여러 개가 연결되어 있으면 추측하지 않고 지정을 요구합니다. |

그 밖에 폼과 파일(`select`, `upload`, `drag`, `hover`, `dblclick`, 다운로드, 자바스크립트 대화상자), 콘솔·오류 로그, PDF 저장, 요소 스크린샷, 명령 기록, 원시 CDP를 지원합니다. 자세한 설명은 [docs/reference.ko.md](docs/reference.ko.md)에 있습니다.

## 벤치마크

Claude 에이전트가 브라우저 도구 하나만으로 실제 웹 작업 20개를 3번씩 수행했습니다. Nabitab이 가장 빠르고, 가장 많이 성공했으며, 비용도 가장 적었습니다.

| 도구 | 완전 성공률 | 작업당 평균 시간 | 작업당 평균 비용 |
|---|---|---|---|
| **Nabitab** | **100% (60/60)** | **11.0초** | **$0.0021** |
| Aside | 95.0% | 11.8초 | $0.0024 |
| ego lite\* | 93.3% | 15.3초 | $0.0025 |
| playwright-cli | 75.0% | 17.8초 | $0.0025 |
| agent-browser | 75.0% | 20.6초 | $0.0041 |

ego lite를 뺀 모든 행은 2026-12-20의 같은 회차에서 잰 값입니다.

\* ego lite는 벤치마크의 권한 설정이 일부 명령을 막고 있던 것을 고친 뒤 2026-12-21에 다시 쟀습니다. 그날 함께 잰 Nabitab은 100%, 10.1초, $0.0020입니다([자세히](bench/agent/results/2026-12-21-ego-recheck/README.md)). 같은 설정이 그 회차의 playwright-cli와 agent-browser 명령 일부도 막았지만, 이 둘은 다시 재지 않았습니다.

작업에는 폼, iframe, Shadow DOM, 대화상자, 편집기, 업로드, 공개 사이트, 봇 차단 사이트(Reddit, G2, nowsecure), X·인스타그램·Gmail의 내 계정이 들어 있습니다. 측정 방법과 원본 데이터는 [bench/agent/README.ko.md](bench/agent/README.ko.md)에 있습니다. 명령 단위 비교는 아래 [명령 단위 벤치마크](#명령-단위-벤치마크)에 있습니다.

### 메모리

크롬을 이미 켜 둔 PC에서 같은 페이지(위키백과의 Rust 문서)를 열 때 추가로 드는 메모리입니다.

| 도구 | 추가 메모리 | 이유 |
|---|---|---|
| **Nabitab** | **약 150~180MB** | 켜 둔 크롬에 창 하나만 더합니다 |
| Playwright CLI | 665MB | 화면 없는 브라우저를 하나 더 띄웁니다 |
| ego lite | 약 720MB | 브라우저를 하나 더 띄웁니다 |
| agent-browser | 979MB | 화면 없는 브라우저를 하나 더 띄웁니다 |
| Aside | 약 1,100MB | 브라우저를 하나 더 띄웁니다 |

- Nabitab 값은 페이지와 호스트만입니다. 다른 도구 값에는 페이지에 더해 새로 띄운 브라우저 전체가 들어 있습니다.
- 다른 확장이 많이 깔린 크롬 프로필에서는 그 확장들도 페이지에서 함께 돌아 Nabitab 페이지가 약 240~280MB였습니다.
- ego lite와 Aside는 평소 쓰는 브라우저로도 쓰도록 만든 제품입니다. 크롬 대신 이 둘 중 하나를 주 브라우저로 쓴다면 페이지 하나를 더할 때 드는 메모리는 Nabitab과 비슷하고(ego lite 약 210MB), 브라우저를 처음부터 켜는 메모리도 크롬(약 700MB)과 비슷합니다.
- Nabitab·크롬·ego lite는 2026-12-21, 나머지는 2026-12-15에 Windows 11에서 쟀습니다. 측정 방법은 [bench/REPORT.ko.md](bench/REPORT.ko.md) 7절과 [2026-12-21 재검증](bench/agent/results/2026-12-21-ego-recheck/README.md)에 있습니다.

### 명령 단위 벤치마크

Playwright CLI, agent-browser, ego lite, Aside와 명령 단위로 비교한 결과입니다. 자세한 내용은 [bench/REPORT.ko.md](bench/REPORT.ko.md)에 있습니다.

![벤치마크 표](bench/benchmark-table.png)

![종합 통과율과 작업 시간](bench/benchmark-chart.png)

다시 실행하려면:

```powershell
node bench/run.mjs nabitab playwright agent-browser ego aside   # 명령 단위 벤치마크
node bench/agent/run.mjs --reps 3                               # 에이전트 작업 벤치마크
```

## Nabitab과 다른 에이전트 브라우저

![기능 비교](bench/benchmark-features.png)

## 동작 방식

```
에이전트 ──CLI 또는 MCP──▶ nabitab.exe (Rust, 127.0.0.1 임의 포트 + 토큰)
                              │ 네이티브 메시징(stdin/stdout)
                              ▼
                        Nabitab 확장 (MV3, chrome.debugger)
                              │ CDP
                              ▼
                  에이전트 전용 크롬 창의 탭 (사용자 프로필)
```

- **확장**(`extension/`): 에이전트 전용 창을 열고 그 창의 탭에서 일합니다. **일반 탭 접근**이 허용(기본값)이면 사용자가 쓰는 탭도 탭 번호를 지정해 읽고 조작할 수 있습니다. 이때 그 탭을 앞으로 가져오거나 닫지는 않습니다.
- **호스트·CLI·MCP 서버**(`src/`): 하나의 실행 파일입니다. 크롬이 실행하면 네이티브 메시징 호스트로, 사용자나 에이전트가 실행하면 CLI 또는 MCP 서버로 동작합니다.

## 제약

- **디버깅 안내 바**: Nabitab이 탭을 조작하는 동안 크롬 상단에 디버깅 안내 바가 보입니다. 확장에서는 숨길 수 없으며, 마지막 명령 30초 뒤에 사라집니다.
- **가려진 창**: 권장 크롬 옵션이 없으면 크롬은 완전히 가려진 창의 입력을 처리하지 않습니다. 이때 Nabitab은 DOM 이벤트(`isTrusted: false`)로 대체하고 결과에 표시합니다.
- **계정 공유**: 에이전트의 동작은 실제 계정에 그대로 남습니다(방문 기록, 읽음 표시, 추천 등).
- **조작할 수 없는 페이지**: `chrome://` 페이지, 크롬 웹스토어, 다른 확장의 페이지, 닫힌 Shadow DOM.
- **로컬 접근**: 같은 사용자 계정으로 실행되는 프로그램은 `~/.nabitab/sessions/`(Windows는 `%USERPROFILE%\.nabitab\sessions\`)의 토큰으로 로그인된 크롬을 조작할 수 있습니다.
- **사이트 약관**: 인스타그램, X 등은 허가 없는 자동화를 금지합니다. 대량 반복이 아닌, 사람 속도의 보조 작업에 쓰십시오.

## 문서

- [nabitab.set-up.cloud](https://nabitab.set-up.cloud): 사이트
- [docs/reference.ko.md](docs/reference.ko.md): 모든 명령, 선택자, MCP 도구
- [skills/nabitab/SKILL.md](skills/nabitab/SKILL.md): 에이전트용 스킬
- [bench/agent/README.ko.md](bench/agent/README.ko.md): 에이전트 작업 벤치마크
- [bench/REPORT.ko.md](bench/REPORT.ko.md): 명령 단위 벤치마크

## 라이선스

MIT입니다. 함께 들어 있는 일부 구성 요소는 각자의 라이선스를 따릅니다. [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)를 참고하십시오.
