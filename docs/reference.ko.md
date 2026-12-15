# Nabitab 상세 사용 설명서

[English](reference.md) | **한국어**

명령, 동작 방식, 제약을 자세히 설명합니다. 소개와 설치 요약은 [README](../README.ko.md)를 보십시오.

## 구조

```
에이전트 ──CLI──▶ nabitab.exe (Rust, 127.0.0.1 임의 포트 + 토큰)
                     │ 네이티브 메시징(stdin/stdout)
                     ▼
               Nabitab 확장 (MV3, chrome.debugger)
                     │ CDP
                     ▼
           에이전트 전용 크롬 창의 탭 (사용자 프로필 그대로)
```

- **확장**(`extension/`): 에이전트 전용 창을 만들고 그 창의 탭만 조작합니다. 사용자가 쓰는 다른 창의 탭은 건드리지 않습니다.
- **호스트·CLI**(`src/main.rs`): 하나의 실행 파일입니다. 크롬이 실행하면 네이티브 메시징 호스트로, 사용자가 실행하면 CLI로 동작합니다.

## 다른 방식과의 차이

| 항목 | Playwright | ego lite | Nabitab |
|---|---|---|---|
| 사용 프로필 | 새 빈 프로필 | ego 자체 프로필 | 사용자 크롬 프로필 그대로 |
| 크롬 로그인 계정 사용 | 불가 | ego에서 다시 로그인 | 그대로 사용, 실시간 일치 |
| 에이전트 작업 공간 분리 | 별도 브라우저 | task space | 작업 공간마다 전용 창(다른 모니터에 자동 배치), MCP 세션마다 자동 분리 |
| CDP 탐지 흔적 | `Runtime.enable` 사용 | 확인하지 않음 | `Runtime.enable` 미사용, 스냅샷은 격리 월드에서 실행 |
| 입력 방식 | 실제 입력 | 실제 입력 | 실제 입력(`isTrusted: true`), 창이 가려지면 DOM 이벤트로 대체하고 결과에 표시 |

## 설치

1. 빌드합니다.
   ```powershell
   cargo build --release
   ```
2. 호스트를 등록합니다. 실행 파일을 `%USERPROFILE%\.nabitab\`에 복사하고 `HKCU\Software\Google\Chrome\NativeMessagingHosts\com.nabitab.host`에 등록합니다.
   ```powershell
   .\target\release\nabitab.exe install
   ```
   Claude 데스크톱 앱처럼 레지스트리가 가상화된 환경에서는 크롬이 등록 내용을 보지 못합니다. 일반 PowerShell 창에서 실행하십시오.
3. 크롬에서 `chrome://extensions` → 개발자 모드 → **압축해제된 확장 프로그램 로드** → `extension` 폴더를 선택합니다. 확장 ID는 `jebaojjmbohjmdpcikjiigmlkdbggjdf`로 고정되어 있습니다.

## 사용법

```
nabitab open instagram.com     # 에이전트 창에 새 탭으로 열기
nabitab snap                   # 조작 가능한 요소와 참조 출력
nabitab click e5               # 참조 클릭
nabitab type e11 "검색어" --clear   # 기존 내용을 모두 지우고 입력(리치 편집기 포함)
nabitab press Enter
nabitab click 'role=button[name="저장"]'      # 선택자로 클릭(나타날 때까지 대기)
nabitab wait 'text=완료' --timeout 8000
nabitab dialog accept                        # alert·confirm·prompt 처리
nabitab shot                   # 스크린샷 경로 출력
nabitab shot css=main          # 요소 하나만 찍기
nabitab pdf                    # 현재 탭을 PDF로 저장
nabitab history                # Nabitab이 받은 명령 기록
nabitab handoff                # 에이전트 창을 앞으로 가져와 사용자에게 넘김
```

전체 명령은 `nabitab help`로 확인합니다. 확장 코드를 고친 뒤에는 `nabitab reload`로 다시 불러옵니다. 에이전트 창은 다시 불러온 뒤에도 유지됩니다.

### 대상 지정과 자동 대기

| 형식 | 뜻 |
|---|---|
| `e12` | `snap`이 준 참조 |
| `x,y` | 최상위 화면 좌표 |
| `text=문구` / `text="문구"` | 보이는 글자로 찾기(부분 일치 / 정확히 일치), 가장 안쪽 요소 |
| `role=button[name="이름"]` / `[name*="일부"]` | 역할과 접근성 이름으로 찾기 |
| `css=선택자` | CSS 선택자(열린 Shadow DOM 안까지) |
| `… >> nth=N` | 여러 개 중 N번째(0부터, -1은 마지막) |

- 최상위 문서에서 먼저 찾고, 없으면 iframe에서 찾습니다. 여러 개가 맞으면 후보를 보여 주고 실패합니다. 여러 iframe에 걸쳐 겹치면 `snap`의 참조를 쓰십시오.
- `click`·`type`은 대상이 나타나고, 보이고, 활성 상태이고, 움직임이 멈출 때까지 기다립니다(기본 5초, `--timeout`). 움직임은 요소나 그 조상에 CSS 애니메이션·트랜지션이 진행 중일 때 다음 화면 프레임과 위치를 비교해 확인합니다(iframe 안은 항상 50ms 뒤에 비교). 다른 요소에 가려져 있으면 최대 2초 기다린 뒤 경고와 함께 클릭합니다.
- 인증 화면(CAPTCHA·봇 확인) 감지: `open`·`go`·`back`·`forward`·`refresh`와 클릭·Enter로 페이지가 바뀐 뒤 화면에 보이는 reCAPTCHA, hCaptcha, Cloudflare Turnstile·확인 화면, DataDome, PerimeterX, Arkose를 찾아 결과에 `⚠ 인증 화면(종류)이 있습니다 … handoff로 사용자에게 넘긴 뒤 …`를 붙입니다. `snap`은 맨 위에 `captcha: 종류` 줄을 붙입니다(클릭으로 나중에 뜬 위젯 포함). Cloudflare 확인 화면("Just a moment")은 보통 저절로 넘어가므로 최대 10초 기다린 뒤 알립니다. 인증은 풀거나 우회하지 않으며, 보이지 않는 reCAPTCHA v3 배지 등은 세지 않습니다.
- `type`·`paste`의 대상이 글을 쓰는 요소(텍스트 입력란, textarea, 편집 가능한 요소)면 마우스로 누르지 않고 포커스한 뒤 커서를 끝에 둡니다. 폼 입력란을 마우스로 누르면 크롬 자동완성이 제안을 준비하느라 이후 약 200ms 동안 입력 처리가 늦어지기 때문입니다. 글자는 지금처럼 실제 입력(`Input.insertText`)으로 넣습니다. 그 밖의 대상은 클릭합니다.
- `click`과 `press`로 페이지 이동이 시작되면 끝날 때까지(최대 5초) 기다린 뒤 결과에 바뀐 페이지를 붙입니다(`페이지가 바뀌었습니다: [탭] 제목 — 주소`). 링크, 폼 제출 버튼, Enter는 폼 제출처럼 한 박자 늦게 시작하는 이동까지 확인합니다. 그래서 클릭 직후 `snap`이나 `back`을 해도 이전 페이지를 보지 않습니다.
- `wait`는 시간(ms), 텍스트, 선택자, `url=주소 일부`, `js=식`(페이지에서 참이 될 때까지, Promise 가능)을 기다리며 `--gone`이면 반대가 될 때까지 기다립니다. 예: `wait 'js=window.app?.ready === true'`
- `open`·`go`·`back`·`forward`·`refresh`는 이동이 끝날 때까지(탭의 complete 이벤트) 기다린 뒤 현재 페이지를 `[탭] 제목 — 주소`로 출력합니다. `open`·`go`는 요청한 주소에 그대로 도착했으면 주소를 생략합니다(리다이렉트되면 적습니다).

### Shadow DOM과 iframe

`snap`은 열린 Shadow DOM과 화면에 보이는 iframe의 요소를 함께 보여 줍니다. 다른 사이트의 iframe(별도 프로세스)도 CDP 세션을 자동으로 붙여 읽고 조작합니다. iframe 안 요소를 클릭할 때는 iframe 위치를 더한 최상위 좌표로 실제 입력을 보냅니다.

```
[e12] button "섀도 버튼"
[iframe] http://localhost:8765/frame.html
  [e15] textbox "프레임 입력"
  [e16] button "프레임 버튼"
```

### 대화상자

alert·confirm·prompt가 열리면 그 순간 실행 중이던 명령이 `대화상자가 열렸습니다. confirm "…"`을 돌려줍니다. 대화상자가 열려 있는 동안 페이지를 다루는 명령은 기다리지 않고 바로 안내를 돌려주며, `dialog accept [입력값]` 또는 `dialog dismiss`로 처리합니다. 열린 대화상자가 있는 탭은 디버거 자동 해제에서 제외합니다.

### 마우스·폼·파일

| 명령 | 동작 |
|---|---|
| `dblclick <대상>` · `hover <대상>` | 더블클릭, 마우스만 올리기. 클릭과 같은 자동 대기·iframe 좌표·가려진 창 대체 경로를 씁니다. |
| `drag <끌 대상> <놓을 대상>` | HTML5 끌어놓기(`draggable`)는 크롬이 가로챈 끌기 데이터를 놓을 위치에 전달하고, 포인터 이벤트로 만든 끌기는 마우스 이동으로 처리합니다. |
| `select <대상> <값...>` | `<select>`에서 값, 보이는 이름, `#순번`(0부터)으로 고릅니다. multiple이면 여러 개를 줍니다. 사용자 정의 드롭다운은 `click`으로 다룹니다. |
| `upload <대상> <파일...>` | 파일 입력에는(숨겨져 있어도) 바로 넣고, 파일 선택 창을 여는 버튼이면 창을 가로채 넣습니다. 경로는 CLI가 절대 경로로 바꾸고 파일이 있는지 확인합니다. |
| `mouse move\|down\|up x,y [--button left\|right\|middle]` · `mouse wheel x,y [세로] [가로]` | 마우스를 단계별로 다룹니다(누른 채 끌기, 오른쪽 버튼, 특정 위치 휠). 누른 버튼은 `up` 전까지 이동에 함께 실립니다. 창이 가려져 있으면 크롬이 입력을 버리므로 오류로 알립니다. |
| `key down\|up <키>` | 키를 누른 채로 두거나 뗍니다. 수정 키(Shift, Control, Alt, Meta)를 누르고 있는 동안의 `click`·`press`·`mouse`에는 그 키가 함께 실립니다(예: Shift+클릭으로 범위 선택). |
| `downloads [--wait]` | 에이전트 탭에서 받은 파일과 저장 경로를 보여 줍니다. `--wait`는 시작을 최대 3초, 완료를 최대 30초 기다립니다. |

에이전트 탭의 다운로드는 사용자 파일과 섞이지 않게 **크롬 기본 다운로드 폴더 안의 `nabitab` 폴더**에 저장합니다. 크롬이 확장에 기본 다운로드 폴더 밖의 경로 지정을 허용하지 않기 때문입니다(`Page.setDownloadBehavior`는 브라우저 수준 명령이라 확장에서 거부됩니다). 다운로드 표시줄에는 크롬이 평소처럼 표시합니다.

### 크롤링

| 명령 | 동작 |
|---|---|
| `text [대상] [--max N]` | 본문(대상이 없으면 `main`, 없으면 `body`)을 마크다운에 가까운 텍스트로 읽습니다. 제목은 `#`, 목록은 `-`, 링크는 `[글자](주소)`, 표는 `\|`로 나타냅니다. 화면 밖 내용도 읽고, 숨겨진 요소와(대상이 없을 때) `nav`·`footer`는 뺍니다. 기본 20000자입니다. |
| `extract <항목> [이름=하위CSS[@속성]...] [--limit N]` | 항목 선택자에 맞는 요소마다 필드를 뽑아 JSON 목록으로 돌려줍니다(기본 100개). `@속성`은 속성 값(`href`·`src`는 절대 주소), 선택자 없이 `@속성`만 쓰면 항목 자신의 속성, 필드가 없으면 항목의 글자와 첫 링크입니다. |
| `collect <항목> [필드...] [--limit N] [--scrolls N]` | 화면의 90%씩 아래로 스크롤하며 같은 필드로 모읍니다(기본 50개, 10회). 같은 항목은 한 번만 넣습니다. 스크롤한 뒤 목록이 바뀌면 바로 다음으로 넘어가고, 문서 끝에 닿으면 다음 묶음을 최대 3초 기다린 뒤 새 항목이 없으면 멈춥니다. 가상 목록(보이는 부분만 그리는 피드)도 조금씩 내려가며 모으므로 빠지지 않습니다. 동작 간격 제한 규칙이 있는 사이트에서는 다음 묶음을 불러올 수 있는 문서 끝 근처(남은 높이가 화면 2장 이하)에서만 그 간격의 40%를 둡니다. |
| `crawl <주소> [--depth N] [--limit N] [--max N] [--match 패턴] [--timeout ms]` | 같은 호스트 안의 링크를 너비 우선으로 따라가며 페이지마다 제목과 본문을 읽습니다(기본 깊이 2, 20쪽(최대 200), 쪽당 3,000자, 120초). 사용자 크롬의 로그인 상태로 읽으므로 공개 크롤러가 못 보는 페이지도 모읍니다. `--match`를 주면 그 글자가 든 주소(또는 `/정규식/`에 맞는 주소)만 따라갑니다. 다운로드 링크와 파일 주소(이미지, PDF, 압축 파일 등)는 건너뛰고, 문서를 받은 뒤에 링크를 그리는 사이트는 링크가 나타날 때까지 기다립니다. 인증 화면, 손대지 못할 사이트, Stop 버튼을 만나면 멈추고, 동작 간격 규칙이 있는 사이트에서는 페이지 사이에 그 간격을 둡니다. 결과는 `{ count, left, seconds, note?, pages: [{ url, title, depth, text }] }`입니다. |

예:

```powershell
nabitab extract "css=article[data-testid=tweet]" 본문="[data-testid=tweetText]" 주소="a[href*='/status/']@href"
nabitab collect "css=main a[href*='/p/']" 주소=@href 설명=img@alt --limit 30
```

**가려진 창의 제약**: 에이전트 창이 다른 창에 완전히 가려지면 크롬이 그 창의 화면 갱신을 멈춥니다. 이때 `scroll` 이벤트, `requestAnimationFrame`, `IntersectionObserver`가 모두 멈춰 무한 스크롤이 새 항목을 불러오지 못합니다. `collect`는 스크롤한 뒤 `scroll` 이벤트를 직접 보내므로 스크롤 이벤트로 불러오는 목록은 끝까지 모으지만, X처럼 화면 갱신에 기대는 피드는 몇 개만 모읍니다(결과에 안내합니다). CDP 화면 전송(`Page.startScreencast`)으로도 갱신이 재개되지 않음을 확인했습니다.

**권장 설정**: 크롬을 `--disable-features=CalculateNativeWinOcclusion` 옵션으로 실행하면 Windows의 가림 판정이 꺼져, 가려진 에이전트 창도 화면 갱신을 계속합니다. 이때는 무한 스크롤 수집뿐 아니라 가려진 창에서의 입력도 DOM 대체 경로 대신 실제 입력(`isTrusted: true`)으로 동작하고, 스크린샷도 찍힙니다. 크롬 바로가기(작업 표시줄의 프로필별 바로가기 등)의 대상 뒤에 이 옵션을 붙이고 크롬을 완전히 종료했다가 다시 실행하십시오. 크롬은 처음 실행될 때의 옵션만 쓰므로, 옵션 없는 경로(시작 메뉴, 다른 앱의 링크)로 크롬이 먼저 켜지면 적용되지 않습니다. 가려진 크롬 창도 계속 그리므로 CPU 사용량이 조금 늘어납니다.

인스타그램과 X의 약관은 허가 없는 자동 수집을 금지합니다. 개인적인 확인 범위에서 쓰십시오.

### 콘솔·오류 로그

```
nabitab log start                # 브라우저 메시지(네트워크 실패, CSP, 사용 중단 경고 등) 기록 시작
nabitab log start --console      # console.* 출력과 잡히지 않은 예외까지(Runtime.enable 사용)
nabitab log list error           # error만(warning은 error·warning), --limit N(기본 50)
nabitab log clear | log stop
```

- `--console`은 `Runtime.enable`을 쓰므로 사이트가 자동화를 알아챌 수 있습니다. 사용자의 웹앱을 디버깅할 때만 쓰십시오. 기본 모드는 잡히지 않은 자바스크립트 예외를 받지 않습니다.
- 최상위 프레임만 기록하며, 탭마다 최근 500개까지 둡니다. 기록하는 동안에는 디버깅 안내 바가 계속 보입니다.

### 스크린샷·PDF·동작 기록

| 명령 | 동작 |
|---|---|
| `shot [대상] [파일.png]` | 대상(참조·선택자)을 주면 그 요소를 화면 가운데로 스크롤한 뒤 그 요소만 찍습니다(다른 사이트 iframe 안의 요소 포함). 화면 배율(예: Windows 125%)이 반영된 해상도로 저장합니다. |
| `pdf [파일.pdf]` | 현재 탭을 배경 포함 PDF로 저장합니다(기본 `~/.nabitab/pdf/`). |
| `history [--limit N] [--space 이름]` | 호스트가 받은 모든 명령(작업 공간, 명령, 인자, 성공·오류, 걸린 시간)을 `~/.nabitab/history.jsonl`에 남기고 보여 줍니다. `type`·`paste`의 글자는 길이만 남기고, 긴 인자는 앞 200자만 남깁니다. 5MB가 넘으면 `history.old.jsonl`로 넘깁니다. `eval`의 식과 방문한 주소는 그대로 남습니다. |

### 네트워크 응답 엿보기

화면에 그리기 전에 페이지가 받는 데이터(JSON 등)를 그대로 읽습니다. 무한 스크롤 피드처럼 화면에서 뽑기 어려운 데이터에 씁니다.

```
nabitab net start /api/          # 주소에 /api/가 들어간 XHR·fetch 응답 기록 시작(--all: 문서·이미지 등 모두)
nabitab click e5                 # 데이터를 부르는 동작
nabitab net wait /api/items      # 직전 wait 뒤에 들어온 응답 중 주소가 맞는 첫 응답을 기다림
nabitab net list                 # 기록된 응답 목록(최근 50개)
nabitab net body 3 --max 50000   # #3 응답 본문(기본 20000자)
nabitab net stop
```

- 탭마다 최근 500개까지 기록합니다. 기록하는 동안에는 디버거를 떼지 않으므로 디버깅 안내 바가 계속 보입니다. 끝나면 `net stop`하십시오.
- 사용자가 안내 바에서 디버깅을 취소하는 등으로 디버거가 떨어지면 기록이 멈추고, 결과에 그 사실을 표시합니다.
- 바이너리 응답(이미지 등)은 본문 대신 형식과 크기만 알려 줍니다.

### 붙여넣기

`paste [대상] <텍스트> [--html <HTML>]`(MCP: `paste`)는 포커스된 요소에 붙여넣기 이벤트를 보냅니다. 게시물·댓글 작성란 같은 리치 편집기(Draft.js, Lexical, ProseMirror 등)는 이 이벤트를 직접 처리하므로 서식(`--html`)과 편집기 고유 동작이 살아납니다. 이벤트를 처리하지 않는 일반 입력란에는 일반 입력으로 넣습니다. **사용자 클립보드는 읽지도 쓰지도 않습니다.** 붙여넣기 이벤트는 `isTrusted: false`이므로 이를 검사하는 편집기에서는 `type`을 쓰십시오.

### 크롬 프로필 여러 개

크롬 프로필마다 확장과 호스트가 따로 실행됩니다. 확장은 처음 실행될 때 프로필 ID(`p`와 16진수 8자리)를 만들고, 호스트는 프로필별 연결 정보(`%USERPROFILE%\.nabitab\sessions\<ID>.json`)를 씁니다.

- `profiles`: 연결된 프로필과, 알아보기 쉽도록 사용자가 마지막으로 쓴 창의 탭 제목을 보여 줍니다.
- `profiles name <이름> --profile <ID>`: 프로필에 이름을 붙입니다(`-`는 이름 지우기).
- 프로필이 하나만 연결되어 있으면 그것을 씁니다. **여러 개면 `--profile`이나 `NABITAB_PROFILE`(ID나 이름)로 정해야 하며, 정하지 않으면 다른 계정을 잘못 조작하지 않도록 거부합니다.** MCP는 `nabitab mcp --profile <ID나 이름>`으로 고정합니다.
- 호스트가 비정상 종료해 남은 연결 정보 파일은 다음 조회 때 지웁니다.

### 작업 공간과 원시 CDP

| 명령 | 동작 |
|---|---|
| `--space <이름>` | 작업 공간을 고릅니다. 공간마다 전용 창이 하나씩 있어 에이전트 여러 개가 서로의 탭을 건드리지 않고 동시에 일합니다. 생략하면 환경 변수 `NABITAB_SPACE`, 그것도 없으면 `default`를 씁니다. 이름은 영문·숫자·`_.-` 40자까지입니다. |
| `spaces [close <이름>]` | 작업 공간 목록(`*`는 현재 공간), 또는 공간의 창(팝업 포함)을 닫습니다. |
| `release` | 현재 공간의 창을 닫습니다. 사용자에게 넘어간 공간은 닫지 않습니다. |
| `reclaim` | 사용자에게 넘어간 공간을 되찾습니다. 사용자가 끝났다고 확인해 준 뒤에만 쓰십시오. |
| `cdp <도메인.명령> [JSON]` | 원시 CDP 명령을 현재 탭에 보내고 결과를 그대로 출력합니다. 예: `cdp DOM.getDocument '{"depth":0}'` |

- 탭, 팝업, 새 탭 안내, 다운로드 목록은 모두 공간별로 나뉩니다. 다른 공간의 탭 번호를 주면 오류가 납니다.
- 공간 창은 다른 공간 창과 정확히 겹치지 않도록 40px씩 비켜 엽니다. 겹쳐 가려진 창은 DOM 대체 경로로 동작합니다.
- 확장을 다시 불러와도(`reload`) 모든 공간의 창을 이어받습니다. 크롬을 다시 시작해 세션 복원으로 창이 되살아나면, 탭 주소 목록과 창 위치·크기가 모두 같은 창이 하나뿐일 때 그 공간으로 이어받습니다(`reload --fresh`로 같은 상태를 만들어 확인할 수 있습니다). 사용자가 공간 창을 닫으면 다음 명령에서 새 창을 엽니다.
- **에이전트 창 표시**: 에이전트 창의 페이지에는 가장자리에서 은은하게 번지는 빛과 아래쪽 상태 표시("Nabitab agent", 명령이 도는 동안 "Nabitab agent is working")가 보입니다. 에이전트가 일하는 동안 상태 표시의 테두리를 파란 빛이 돌고(React Bits의 Specular Button을 옮긴 것), 일이 끝나고 몇 초 지나면 은은한 테두리로 멈춥니다. 상태 표시의 **Stop** 버튼으로 에이전트를 멈추고, 넘겨받은 뒤에는 **Resume agent**로 돌려줍니다. 표시는 확장의 격리 월드에서 닫힌 Shadow DOM으로 그리며, `shot`·`pdf`·`text`에는 들어가지 않습니다. `chrome://` 페이지와 크롬 웹스토어에는 넣을 수 없습니다.
- **넘겨받기**: **Stop**을 눌렀을 때만 그 공간이 사용자에게 넘어갑니다. 에이전트 창을 클릭하거나 입력해도, 포커스가 옮겨 가도(사용자가 쓰던 창이 닫히거나 최소화되면 Windows가 에이전트 창에 포커스를 넘길 수 있음) 에이전트는 멈추지 않습니다. Stop 뒤에는 조작 명령이 이유와 함께 거부되고, 읽기 명령(`snap`, `text`, `extract`, `shot`, `tabs`, `net` 등)은 그대로 쓸 수 있습니다. `handoff`로 넘긴 공간도 같습니다. **Resume agent**를 누르거나, 사용자가 끝났다고 한 뒤 에이전트가 `reclaim`하면 돌아옵니다. 명령이 도는 동안에는 에이전트의 클릭이 버튼에 걸리지 않도록 Stop 버튼이 잠깐 눌리지 않습니다.
- `cdp`의 브라우저 수준 명령(`Browser.*` 등)은 크롬이 확장에 허용하지 않습니다. `Runtime.enable`은 자동화 감지에 걸릴 수 있으니 피하십시오.

## 비교 벤치마크

Playwright CLI, agent-browser, ego lite, Aside와 같은 시나리오로 비교한 결과는 [bench/REPORT.ko.md](../bench/REPORT.ko.md)에 있습니다.

![벤치마크 표](../bench/benchmark-table.png)

![종합 통과율과 작업 시간](../bench/benchmark-chart.png)

![기능 비교](../bench/benchmark-features.png)

명령 단위 측정을 다시 실행하려면 `node bench/run.mjs [nabitab] [playwright] [agent-browser] [ego] [aside]`를 씁니다(`BENCH_DEBUG=1`이면 명령마다 걸린 시간을 출력).

## 팝업과 설정

크롬 툴바의 Nabitab 아이콘을 누르면 지금 보는 페이지 위에 둥근 반투명 패널이 뜹니다(뒤의 페이지가 흐리게 비칩니다). 지금 작업 중인 공간 수, 기다리는 승인(허용·거부), 작업 공간마다 정지·재개·닫기(줄을 누르면 그 창을 앞으로 가져옴), **전체 정지**, 설정 메뉴가 있습니다. 아이콘을 다시 누르거나 바깥을 누르거나 Esc를 누르면 닫힙니다. 확장이 그릴 수 없는 페이지(`chrome://` 페이지, 새 탭, 크롬 웹스토어)와 에이전트 창에서는 같은 내용이 일반 팝업으로 열립니다. 에이전트 창을 빼는 것은 에이전트가 패널의 허용 버튼을 누르지 못하게 하려는 것입니다. 패널은 닫힌 Shadow DOM에 그리며, 사이트가 읽을 수 있는 확장 파일은 두지 않습니다. 메뉴를 누르면 그 설정이 패널 안에서 열려, 페이지를 떠나지 않고 바로 바꿀 수 있습니다. 화살표 버튼을 누르면 같은 메뉴를 전체 설정 페이지에서 엽니다. 메뉴는 다음과 같습니다.

| 메뉴 | 설정할 수 있는 것 |
|---|---|
| 에이전트 | Claude Code, Claude Desktop(스토어판 포함), Codex CLI, Cursor, VS Code, Gemini CLI, Windsurf에 원클릭 연결·해제. 호스트가 에이전트의 MCP 설정(JSON 또는 Codex TOML)을 `<파일>.nabitab.bak`으로 복사한 뒤 고치며, 읽지 못하는 파일(주석이 든 JSON 등)은 건드리지 않습니다. Claude Code는 `claude mcp add/remove`를 쓰고 스킬도 설치합니다. CLI: `nabitab agents`, `nabitab connect <ID>`, `nabitab disconnect <ID>`. |
| 안전 | **승인**(끔, SNS에서만, 모든 사이트): 에이전트가 보내기, 게시, 제출, 결제, 구매, 삭제, 팔로우, 좋아요 같은 이름의 버튼(영어·한국어)을 누르기 전에 에이전트 창에 허용·거부를 띄우고 25초까지 기다립니다. 답이 없으면 명령은 실패하며 사용자에게 물으라고 알리고, 나중에 허용하면 같은 클릭이 2분 동안 통과합니다. 작업 공간마다 승인은 하나만 기다립니다. **손대지 못할 사이트**: 이 도메인(하위 도메인 포함)은 열기, 읽기, 조작 모두 막습니다. **동작 간격**: `pace`와 같은 규칙입니다. |
| 창 | 가장자리 빛 켜기·끄기, 상태 표시 위·아래, 새 에이전트 창을 다른 모니터 또는 최소화로 열기, 쉬는 작업 공간을 10·30·60분 뒤 닫기. |
| 알림 | CAPTCHA·로그인 화면과 승인 요청을 Windows 알림으로 띄웁니다. 알림을 누르면 에이전트 창이 앞으로 옵니다. |
| 기록 | 에이전트 동작 최근 1,000개(시각, 공간, 명령, 사이트, 결과)를 확장 안에만 남깁니다. 입력한 글자와 코드는 길이만 남깁니다. JSON 내보내기와 지우기를 할 수 있습니다. |
| 일반 | 언어(영어, 한국어, 일본어, 중국어, 브라우저 언어). |

에이전트는 팝업과 설정 페이지를 열거나 조작할 수 없으므로 이 설정을 스스로 바꾸지 못합니다. 화면은 `ui/`에서 React와 Vite로 빌드하며(`cd ui; npm install; npm run build`가 `extension/ui/`를 씁니다), Pretendard, Bitcount Single 글꼴과 React Bits 컴포넌트 몇 개(라이선스는 `ui/src/reactbits/LICENSE.md`)를 씁니다.

## 에이전트용 스킬

[skills/nabitab/SKILL.md](../skills/nabitab/SKILL.md)는 Claude Code 에이전트에게 언제 Nabitab을 쓰는지(사용자 크롬의 로그인이 필요한 작업)와 사용자 제어·SNS 쓰기 동작·디버깅 기능의 규칙을 알려 줍니다. 설치된 ego-browser 스킬이 "브라우저는 ego를 우선"이라고 안내하므로, 이 스킬이 있어야 로그인이 필요한 작업에서 Nabitab을 고릅니다. 설치:

```powershell
New-Item -ItemType Directory -Force "$env:USERPROFILE\.claude\skills\nabitab"; Copy-Item skills\nabitab\SKILL.md "$env:USERPROFILE\.claude\skills\nabitab\SKILL.md"
```

## MCP

같은 실행 파일을 `nabitab mcp`로 실행하면 stdio MCP 서버로 동작합니다. Claude Code에는 다음과 같이 등록합니다.

```powershell
claude mcp add --scope user nabitab -- C:\Users\<사용자>\.nabitab\nabitab.exe mcp
```

도구는 `navigate`, `snapshot`, `click`(double), `hover`, `drag`, `type`, `select`, `upload`, `press`, `scroll`, `wait`, `dialog`, `downloads`, `screenshot`, `eval`, `cdp`, `paste`, `text`, `extract`, `collect`, `crawl`, `tabs`(back·forward·refresh 포함), `network`, `logs`, `pdf`, `mouse`, `key`, `handoff`, `reclaim`, `batch` 30개입니다. `screenshot`은 `target`으로 요소 하나만 찍을 수 있습니다.

MCP 서버는 따로 정하지 않으면 **프로세스마다 `mcp-<프로세스 번호>` 작업 공간**을 씁니다. Claude 세션마다 MCP 서버가 따로 실행되므로, 세션 여러 개가 동시에 Nabitab을 써도 창이 나뉩니다. 클라이언트가 연결을 끊으면 그 공간의 창을 닫습니다(사용자에게 넘어간 경우는 제외). MCP 서버가 강제로 종료되어 창이 남으면, 다음에 MCP 서버가 시작될 때 프로세스가 없는 `mcp-<번호>` 공간을 찾아 닫습니다(번호가 다른 프로그램에 다시 쓰인 경우도 포함). 공간을 고정하려면 `nabitab mcp --space <이름>` 또는 `NABITAB_SPACE`를 쓰십시오.

| 항목 | CLI | MCP |
|---|---|---|
| 명령 1회 시간 | 약 30ms(프로세스 생성 약 22ms 포함) | snapshot 평균 1.5ms |
| 여러 동작 묶기 | 셸 한 줄에 명령 여러 개 | `batch` 도구(실패한 단계에서 멈춤) |
| 스크린샷 | 파일 경로 출력 | 이미지를 바로 반환 |

검증: `node tests/mcp-smoke.mjs <nabitab.exe 경로>` (크롬과 확장이 실행 중이어야 합니다. 시험 페이지 서버는 스크립트가 띄우고 닫습니다.) 프로필 고르기는 `node tests/profiles-smoke.mjs <nabitab.exe 경로>`로 확인합니다.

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
| 동작 간격 제한 | SNS 계정 보호를 위해, 규칙에 맞는 사이트에서는 쓰기 동작(`click`, `dblclick`, `drag`, `type`, `paste`, `press`, `select`, `upload`) 사이에 무작위 간격을 둡니다. 기본 규칙은 `instagram.com`, `x.com`, `facebook.com`, `threads.com`에 1~3초입니다. 작업 공간이 여러 개여도 같은 사이트는 간격을 공유하며, 읽기 동작은 기다리지 않습니다(`collect`는 문서 끝 근처의 스크롤에만 간격의 40%). 기다린 경우 결과에 표시합니다. `pace`로 보고, `pace <사이트> <최소>-<최대>` · `pace <사이트> off` · `pace reset`으로 바꿉니다(MCP 도구로는 열지 않았습니다). |

## 알려진 제약

- **Tabhand에서 이름 변경(0.16.0)**: 설치 폴더가 `%USERPROFILE%\.nabitab\`, 네이티브 호스트가 `com.nabitab.host`로 바뀌었습니다. 새 버전을 먼저 설치한 뒤 확장을 다시 불러오십시오(확장 ID는 그대로입니다). 그 뒤에 옛 `%USERPROFILE%\.tabhand\` 폴더와 `com.tabhand.host` 레지스트리 키를 지우고, MCP 서버를 `nabitab`으로 다시 등록하십시오(도구 이름은 `mcp__nabitab__*`).
- **0.8.1~0.10.0이 남긴 탭 그룹**: 이 버전들은 에이전트 창의 탭을 `Tabhand · <공간 이름>` 탭 그룹으로 묶었고, 크롬이 탭 그룹을 자동으로 저장해 창을 닫은 뒤에도 저장된 탭 그룹 목록에 남습니다. 확장에는 저장된 탭 그룹을 지우는 API가 없습니다. 목록에서 그룹을 누르면 Nabitab이 그룹을 풀고 탭을 닫으며, 오른쪽 클릭의 "그룹 삭제"로도 지울 수 있습니다.

- **가려진 창**: 크롬은 다른 창에 가려지거나 최소화된 창의 입력을 처리하지 않습니다. 에이전트 창은 사용자가 쓰던 창과 다른 모니터에 열리며, 그래도 가려지면 DOM 이벤트로 대체합니다. 이때 `isTrusted`가 `false`이므로 이를 검사하는 사이트에서는 동작하지 않을 수 있습니다.
- **디버깅 안내 바**: 조작하는 동안에는 크롬 상단에 디버깅 안내 바가 표시됩니다. 확장에서 끌 수 없으며, 사용자가 안내 바에서 취소하면 연결이 끊깁니다.
- **팝업의 순간 포커스**: 팝업이 뜨는 순간 포커스를 잠깐 가져가는 것은 막을 수 없습니다. 사용자가 크롬이 아닌 다른 앱을 쓰고 있었다면 그 앱으로는 포커스를 돌려줄 수 없습니다.
- **계정 공유**: 에이전트의 동작은 사용자 계정에 그대로 남습니다(방문 기록, 메시지 읽음 표시, 추천 등).
- **여러 파일 자동 다운로드**: 같은 사이트에서 파일을 연달아 받으면 크롬이 두 번째부터 허용을 묻거나 막습니다(사이트 설정 "자동 다운로드"). 이때는 다운로드 이벤트가 생기지 않으므로 `handoff`로 사용자에게 넘기십시오. 크롬의 보호 장치이므로 우회하지 않습니다.
- **접근 불가 페이지**: `chrome://` 페이지, 크롬 웹스토어, 다른 확장 페이지는 조작할 수 없습니다.
- **닫힌 Shadow DOM**: `mode: 'closed'`인 Shadow DOM 안은 읽을 수 없습니다. `text=` 대기·`eval`은 최상위 문서만 봅니다.
- **로컬 접근 권한**: 같은 Windows 사용자 권한으로 실행되는 프로그램은 `%USERPROFILE%\.nabitab\sessions\` 안의 토큰으로 로그인된 크롬을 조작할 수 있습니다.
- **사이트 약관**: 인스타그램 등은 허가 없는 자동화를 약관으로 금지합니다. 대량 반복 동작은 계정 제한으로 이어질 수 있으므로 사람 속도의 보조 작업에 사용하십시오.
