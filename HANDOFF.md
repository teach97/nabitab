# HANDOFF

## 목표

에이전트가 사용자의 실제 크롬 프로필(로그인 세션)을 그대로 사용해 웹사이트를 조작하게 합니다. Playwright(빈 프로필)와 ego lite(크롬과 동기화되지 않는 자체 프로필)의 한계를 해결하는 것이 목적입니다.

## 현재 상태 (v0.18.0, 2026-12-15)

크롬 확장(MV3)과 Rust 네이티브 호스트·CLI가 동작합니다. 소개는 `README.md`(영어)와 `README.ko.md`·`README.ja.md`·`README.zh-CN.md`, 자세한 사용 방법과 구조는 `docs/reference.ko.md`를 참고하십시오.

### 검증한 항목 (크롬 159, Windows 11, 모니터 2대)

- 연결, 탭 열기·이동·목록·닫기, 스냅샷, 스크린샷, `eval`, `wait`, 오류 메시지
- 창이 보일 때: 입력(`--clear` 포함), 체크박스, `role=button` 요소, 폼 제출, Enter 제출이 모두 `isTrusted: true`로 동작
- 창이 최소화되었을 때: 같은 동작이 DOM 이벤트 대체 경로로 동작하며 결과에 대체 사실을 표시
- 최소화 상태 스크린샷: 창을 복원한 뒤 0.4초 안에 완료(수정 전에는 응답 없이 멈춤)
- 페이지 스크립트에서 격리 월드의 참조 저장소(`__nabitab`)가 보이지 않음
- `nabitab reload` 뒤에도 에이전트 창을 이어받음
- 인스타그램: 사용자 계정 로그인 상태 확인, 아이콘 메뉴 이름 인식(이름 없는 요소 9개 → 0개), 검색 패널 열기와 닫기, 스냅샷 46ms

### MCP 서버 (v0.2.0, 2026-12-14)

- `nabitab mcp`로 stdio MCP 서버가 실행되며, 도구 12개(`batch` 포함)를 제공합니다. 코드는 `src/mcp.rs`에 있습니다.
- Claude Code 사용자 범위에 `nabitab`로 등록했습니다(`~/.claude.json`). 새 세션부터 사용할 수 있습니다.
- `tests/mcp-smoke.mjs`를 설치본으로 실행해 모두 통과했습니다: initialize, tools/list, navigate, 6단계 batch, 이미지 스크린샷, 오류의 `isError` 반환, 실패한 단계에서 batch 중단. snapshot 평균 1.5ms.
- 첫 실행에서 한 번 새 에이전트 창이 가려져 DOM 대체 경로(`isTrusted: false`)로 처리되었습니다. 다시 세 번 실행했을 때는 재현되지 않았습니다.

### 사용자 방해 줄이기 (v0.3.0, 2026-12-14)

`docs/reference.ko.md`의 "사용자 방해 줄이기" 절에 동작을 정리했습니다. 포커스는 `GetForegroundWindow`로 명령 전후의 전면 창 제목을 비교해 검증했습니다.

- 포커스: `open`, `snap`, `type`, `click`, `press`, `scroll`, `shot`, `eval`, `close`, 전체 MCP 스모크 테스트 동안 사용자 창이 전면을 유지했습니다. `chrome.tabs.create({ active: true })`가 창을 앞으로 가져오는 문제를 찾아, 비활성으로 만든 뒤 활성화하도록 고쳤습니다.
- 음소거: 새 창, 새 탭, 팝업, 확장을 다시 불러온 뒤 모두 음소거됨을 `status`로 확인했습니다.
- 디버거 자동 해제: 30초 뒤 연결 1개 → 0개, 다시 붙은 뒤 이전 참조로 클릭 성공을 확인했습니다.
- 팝업: 3회 모두 에이전트 모니터로 옮겨지고(`screenX -1880`), `opener`가 유지되고, 사용자 창으로 포커스가 돌아왔습니다. Windows가 크롬 창 사이를 옮길 때 잠깐 거치는 `WINDOW_ID_NONE`을 사용자가 다른 앱을 쓰던 것으로 오인하던 문제를 고쳤습니다.
- 최소화 중 스크린샷: 옵션 없이 즉시 오류, `--restore`로 촬영 뒤 다시 최소화되고 사용자 창 포커스가 유지됨을 확인했습니다.

### 기능 1단계 (v0.4.0, 2026-12-14)

- 구조: 확장의 페이지 쪽을 프레임 단위로 바꿨습니다. 탭 세션에 `Page.enable`과 `Target.setAutoAttach`(flatten, iframe만)를 걸어 다른 사이트 iframe의 세션을 받고, 프레임마다 `nabitab` 격리 월드에서 페이지 함수를 실행합니다. iframe 안 좌표는 `DOM.getFrameOwner`·`DOM.getBoxModel`로 구한 iframe 위치를 더해 최상위 좌표로 바꿉니다.
- 시험 페이지(`tests/fixture.html`, `tests/frame.html`, `tests/server.mjs`): 대화상자 버튼 3개, 지연 표시 버튼, 열린 Shadow DOM, 같은 출처 iframe, 다른 사이트 iframe(`localhost`, 별도 프로세스).
- 검증(실제 입력 경로, `isTrusted: true`): Shadow DOM·같은 출처 iframe·다른 사이트 iframe의 입력과 클릭.
- 검증(DOM 대체 경로): 같은 세 곳의 입력과 클릭, 선택자 클릭과 입력.
- 검증(대화상자): alert 수락, confirm 거절·수락, prompt 입력값, 열린 동안 다른 명령의 즉시 안내, 없을 때의 오류, 디버거가 붙어 있을 때 페이지 타이머가 띄운 대화상자 감지.
- 검증(선택자·대기): text·role·css·`>> nth`, 후보 여러 개 안내(같은 문서·여러 iframe), 늦게 나타나는 버튼 자동 대기(약 1.5초), 못 찾을 때 시간 안에 실패, 문법 오류 안내, `wait --gone`.
- `tests/mcp-smoke.mjs`에 위 항목을 추가해 모두 통과했습니다. 에이전트 창이 가려져 있으면 스크린샷 항목은 건너뜀으로 표시합니다.
- 인스타그램 회귀 확인: 스냅샷 72ms(요소 75개), `role=link[name="검색"]` 클릭, `role=textbox[name*="검색"]` 대기.
- 확인한 크롬 동작: 디버거가 떨어져 있고 창이 가려진 상태에서 페이지가 띄운 alert는 크롬이 즉시 닫습니다(멈춤 없음).

### 기능 2단계 (v0.5.0, 2026-12-14)

- 명령 추가: `dblclick`, `hover`, `drag`, `select`, `upload`, `downloads`(CLI `--wait`). MCP 도구는 `click`에 `double`을 더하고 `hover`·`drag`·`select`·`upload`·`downloads`를 추가해 18개입니다.
- 끌어놓기: `Input.setInterceptDrags`로 크롬이 가로챈 HTML5 끌기 데이터를 `Input.dispatchDragEvent`로 놓을 위치에 전달하고, 가로챈 데이터가 없으면 마우스 이동으로 끝냅니다. 가려진 창에서는 같은 프레임 안에서 DOM 이벤트로 대체합니다.
- 업로드: 파일 입력에는 `DOM.setFileInputFiles`를 바로 쓰고(숨겨진 입력 허용), 다른 요소는 `Page.setInterceptFileChooserDialog`로 파일 선택 창을 가로챕니다. 경로는 CLI·MCP가 절대 경로로 바꾸고 존재를 확인합니다.
- 다운로드: `Page.setDownloadBehavior`는 확장에서 "Cannot not access browser-level commands"로 거부됩니다. 그래서 `downloads` 권한을 추가하고, CDP `Page.downloadWillBegin`으로 에이전트 탭의 다운로드를 표시한 뒤 `chrome.downloads.onDeterminingFilename`으로 기본 다운로드 폴더 안의 `nabitab` 폴더로 보냅니다. 상태와 경로는 `chrome.downloads.onChanged`로 추적합니다.
- 메시지 조사: 변수 뒤 조사를 받침에 맞춰 붙이는 `josa()`를 추가했습니다. 한글·숫자가 아닌 끝 글자는 `을(를)`처럼 함께 씁니다.
- 검증(DOM 대체 경로): select(이름·값·#순번·multiple, 없는 항목과 select가 아닌 요소의 오류), 파일 입력 업로드 2개, 버튼이 연 파일 선택 창 업로드, 없는 파일 거부, 호버·더블클릭·끌어놓기.
- 검증(실제 입력, 에이전트 창을 잠시 맨 위로 올림, 포커스는 사용자 창 유지): 호버·더블클릭·HTML5 끌어놓기 모두 `isTrusted: true`.
- 검증(다운로드): `nabitab` 하위 폴더 저장, 같은 이름은 `(1)`로 구분, `--wait`가 시작과 완료를 기다림. 스모크 테스트는 받은 파일을 지웁니다.
- `tests/mcp-smoke.mjs`에 2단계 항목을 추가해 모두 통과했습니다. 인스타그램 회귀: 스냅샷 145ms(요소 71개), `role=link[name="홈"]` 호버.
- 확인한 크롬 동작: 같은 출처에서 파일을 연달아 받으면 크롬의 자동 다운로드 보호가 두 번째부터 다운로드를 막아 이벤트가 생기지 않습니다(다른 출처에서는 정상).

### 기능 3단계 (v0.6.0, 2026-12-14)

- 작업 공간: 확장의 창 상태를 `spaces` 맵(이름 → 전용 창, 현재 탭, 팝업 창, 안내, 사용자에게 넘김 여부)으로 바꿨습니다. `chrome.storage.session`에 저장하고, `reload` 때는 `chrome.storage.local`의 `reloadSpaces`로 넘깁니다(0.5.0의 `reloadWinId`는 `default`로 이어받습니다). 같은 공간의 창이 동시에 두 번 생기지 않도록 만드는 중인 Promise를 공유합니다.
- CLI: `--space`, `NABITAB_SPACE`, `spaces [close <이름>]`, `release`, `cdp`. MCP: 프로세스마다 `mcp-<pid>` 공간, 종료 시 `release`, `cdp` 도구(19개).
- 검증: alpha·beta 두 공간에서 동시에 열기·입력, 다른 공간 탭 번호 거부, 잘못된 이름 거부, beta 탭이 띄운 팝업이 beta에만 속함, `reload` 뒤 세 공간 복원, 다운로드 목록 공간별 분리, `release`(넘긴 공간은 유지), `spaces close`. 사용자 창 포커스는 모든 명령에서 유지됐습니다.
- 검증(cdp): `Page.getLayoutMetrics`, 인자 전달(`DOM.getDocument`), `Browser.getVersion`은 크롬이 거부(-32601), 잘못된 명령 이름과 JSON 오류 안내.
- `tests/mcp-smoke.mjs`에 MCP 전용 공간, cdp, 종료 시 공간 정리를 추가해 모두 통과했습니다. 인스타그램 회귀: 별도 공간에서 스냅샷 156ms(요소 73개), `cdp Page.getNavigationHistory`.

### 동작 간격 제한·붙여넣기·프로필 여러 개 (v0.7.0, 2026-12-14)

- 동작 간격 제한: `PACED` 명령은 실행 전에 대상 탭의 사이트를 규칙(`chrome.storage.local`의 `pace`, 없으면 `DEFAULT_PACE`)과 맞춰, 같은 사이트의 직전 동작 시각에 무작위 간격을 더한 시각을 예약하고 기다립니다. 예약 방식이라 작업 공간이 동시에 써도 간격이 지켜집니다.
- 붙여넣기: 격리 월드에서 `DataTransfer`를 담은 `ClipboardEvent('paste')`를 포커스 요소에 보내고, `defaultPrevented`가 아니면 `Input.insertText`(가려진 창은 DOM 대체)로 넣습니다.
- 프로필: 확장이 `profileId`를 만들어 연결 직후 `hello`로 보내고, 호스트는 그때 `sessions/<ID>.json`을 씁니다. CLI는 살아 있는 연결만 모아(300ms 연결 시험) 고르고, 여럿인데 지정이 없으면 거부합니다. 빈 `NABITAB_PROFILE`은 지정하지 않은 것으로 봅니다.
- 이전 버전에서 넘어올 때: 0.6 호스트는 `session.json`을 쓰므로, 설치 뒤 한 번은 그 파일의 포트·토큰으로 `reload`를 보내야 했습니다(0.7 CLI는 `session.json`을 읽지 않습니다).
- 검증(간격): 규칙 보기·추가·끄기·잘못된 값 거부, 쓰기 동작만 기다림(700~900ms 규칙에서 3동작 1.67초, 읽기 2회 74ms), 결과 안내.
- 검증(붙여넣기): 시험 페이지의 붙여넣기 처리 영역(text, html), 일반 입력란 대체, 포커스 없을 때 오류, Lexical 플레이그라운드에서 굵은 글씨와 링크가 편집기 노드로 들어감.
- 검증(프로필): `tests/profiles-smoke.mjs`가 확장 역할을 하는 가짜 호스트를 띄워 두 프로필 표시, 지정 없을 때 거부, 이름·ID·환경 변수로 고르기, 없는 프로필 거부, 종료 뒤 정리를 확인했습니다. 강제 종료로 남은 연결 정보 파일이 다음 조회 때 지워지는 것도 확인했습니다. 실제 프로필에서 이름 붙이기·지우기를 확인했습니다(시험 이름은 지웠습니다).
- `tests/mcp-smoke.mjs`에 붙여넣기와 간격 제한을 추가해 모두 통과했습니다(도구 20개).
- 알게 된 점: Lexical 플레이그라운드에서 `Control+a`는 문서 전체가 아니라 일부(54/883자)만 선택했습니다. 편집기가 단축키를 직접 처리하는 경우로 보이며, 리치 편집기의 `type --clear`는 전체를 지우지 못할 수 있습니다.

### 크롤링 (v0.8.0, 2026-12-14)

- `text`: 격리 월드에서 DOM을 직접 훑어(열린 Shadow DOM·slot 포함) 블록 단위로 줄을 나눕니다. 숨김 판단은 `checkVisibility`를 쓰고, `display: contents`는 숨김으로 보지 않습니다.
- `extract`: 항목은 Nabitab 선택자(`query`), 필드는 항목 안의 CSS입니다. 메인 프레임만 읽습니다.
- `collect`: 행 전체를 JSON 문자열로 만들어 중복을 거릅니다. 문서 끝까지 남은 높이(`gap`)가 화면 2개보다 크면 0.3초만, 끝 근처면 항목 수나 문서 높이가 바뀔 때까지(최대 3초) 기다립니다. 끝(`gap` 50px 이하)에서 새 항목이 두 번 연속 없을 때만 멈춥니다.
- 시험 페이지 `tests/list.html`: 무한 스크롤(20개씩, 최대 60개, 스크롤 이벤트로 불러옴), 목록·표·숨김 문단·nav·footer.
- 검증: 시험 페이지에서 text 구조와 제외 규칙, extract 필드와 오류 안내, collect 60개 중복 없이(가려진 창, 약 18초). X 홈에서 extract(작성자·본문·주소), 인스타그램 내 프로필에서 extract(게시물 주소·설명)와 `text css=header`. 모두 읽기만 했습니다.
- 확인한 크롬 동작: 가려진 창에서는 `scroll` 이벤트, `requestAnimationFrame`, `IntersectionObserver`가 모두 멈춥니다. `Page.startScreencast`를 켜도 재개되지 않습니다. 그래서 X 홈의 collect는 가려진 창에서 4개만 모았습니다(동작 간격 제한으로 11.8초 대기 포함).
- `tests/mcp-smoke.mjs`에 text·extract·collect를 추가해 모두 통과했습니다(도구 23개).

### 가림 판정 끄기 시험 (2026-12-14, 코드 변경 없음)

- 크롬 159의 `chrome.dll`에 `CalculateNativeWinOcclusion` 기능 이름이 있음을 확인했습니다(`chrome://flags` 항목은 없습니다).
- 사용자 승인을 받아 작업 표시줄의 프로필별 바로가기 두 개(`티치` Profile 3, `티치 TEACH` Profile 1)에 `--disable-features=CalculateNativeWinOcclusion`을 붙였습니다. 원본은 `%USERPROFILE%\.nabitab\shortcut-backup\`에 있습니다. 시작 메뉴의 `Google Chrome.lnk`(ProgramData)는 관리자 권한이 필요해 바꾸지 못했습니다.
- 검증: 포커스를 가져가지 않는 맨 위 창으로 에이전트 창을 완전히 덮은 상태(그 위치의 최상위 창이 덮개 창임을 확인)에서 `visibilityState`가 `visible`, `requestAnimationFrame`과 `IntersectionObserver`가 동작, 클릭이 `isTrusted: true`. 옵션 적용 뒤 X 홈 collect가 스크롤 12번에 15개(적용 전 가려진 창에서 4개).
- 확인한 동작: 크롬을 완전히 종료했다가 다시 실행하면 Nabitab이 자동으로 다시 연결되고, 프로필 ID도 유지됩니다.
- 알게 된 문제: 브라우저를 다시 시작하면 `chrome.storage.session`이 비워져 작업 공간 정보가 사라집니다. 세션 복원으로 되살아난 이전 에이전트 창은 사용자 창으로 취급되고, 다음 명령에서 새 에이전트 창이 생깁니다. 이번에는 이전 에이전트 창 두 개를 직접 닫았습니다. v0.8.1에서 고쳤습니다(아래).
- 주의(재시작 방법): `taskkill`(강제 아님)은 창을 하나씩 닫으므로 먼저 닫힌 창이 "마지막 세션"에서 빠집니다. 이번에 사용자 Gmail 창이 그렇게 빠져서 `Ctrl+Shift+T`(닫은 창 다시 열기)로 되살렸습니다. 크롬을 다시 시작할 때는 모든 창을 한 번에 닫는 방법(크롬 메뉴의 종료 등)을 쓰십시오.

### 재시작 뒤 작업 공간 이어받기 (v0.8.1, 2026-12-14)

- (v0.10.1에서 되돌림, 아래 참고) 작업 공간 창의 탭을 `Tabhand · <이름>` 탭 그룹(회색)으로 묶습니다(`tabGroups` 권한). 새 창, 새 탭(`tabs.onCreated`), 이전 버전에서 넘어온 창(`ready`에서 그룹 없는 탭)을 묶습니다. 팝업 창은 탭 그룹을 지원하지 않아 묶지 않습니다.
- `adoptFromGroups`: 작업 공간 정보에 없는 `Tabhand · ` 그룹의 창을 그 이름의 공간으로 이어받고 음소거합니다. `ready`와, 새 창을 만들기 직전의 `spaceWindow`에서 부릅니다(세션 복원이 서비스 워커 시작보다 늦을 수 있어서).
- `reload --fresh`: 작업 공간 정보를 넘기지 않고 다시 불러와, 브라우저 재시작과 같은 상태를 만듭니다.
- 검증: `default`·`alpha` 두 공간이 있는 상태에서 `reload --fresh` 뒤 두 공간 모두 기존 창으로 이어받음(새 창 없음, 크롬 창 목록으로 확인). 사용자 창 포커스 유지. 두 스모크 테스트 모두 통과(가림 판정을 끈 덕분에 스크린샷 항목도 통과).

### ego·Playwright 대비 남은 기능 (v0.9.0, 2026-12-14)

- `net start|list|wait|body|stop`(MCP `network`): `Network.enable`로 XHR·fetch(`--all`이면 모두) 응답을 탭마다 500개까지 기록합니다. 기록 중에는 `detachAll`이 디버거를 떼지 않습니다. 디버거가 떨어지면 `onDetached`에서 기록을 멈추고 결과에 알립니다. 본문은 `Network.getResponseBody`로, 프레임 세션의 응답은 그 세션으로 읽습니다.
- 사용자 개입 감지: `windows.onFocusChanged`에서 공간 창에 포커스가 오면 `userOwned = 'user'`로 바꾸고, 그 공간의 조작 명령을 `USER_OK`(읽기·관리 명령) 밖이면 거부합니다. 새 창 생성 뒤 2초, `handoff`·`shot --restore` 뒤 3초는 제외합니다. `handoff`는 `userOwned = 'handoff'`. `reclaim`으로 되찾습니다.
- `wait js=식`, `refresh`, `forward`, `mouse move|down|up|wheel`, `key down|up`. `key down`으로 누른 수정 키는 탭 상태(`mods`)에 남아 `click`·`press`·`mouse`에 실립니다. `mouse down`·`key down`은 동작 간격 제한을 받습니다.
- 고친 문제: `waitLoaded`가 이전 페이지의 `complete`를 보고 바로 끝나, `back` 직후 `forward`가 "다음 페이지 없음"으로 실패했습니다. 이동이 시작될 때까지(최대 1초) 먼저 기다리게 했습니다.
- 검증: 시험 페이지에서 `net` 기록·대기·본문(JSON, 문서), `wait js`(참·Promise·시간 초과), `refresh`, `back`·`forward` 3회 반복, Shift를 누른 채 클릭(`shiftKey: true`), 오른쪽 버튼(`contextmenu` button 2), 휠(400px), 사용자 포커스로 넘어간 공간의 조작 거부와 읽기 허용, `reclaim`, `handoff` 뒤 `release` 거부. MCP 스모크(27개 도구, network·wait js·key 추가)와 프로필 스모크 모두 통과.
- 시험 중 문제: 사용자 개입 시험에서 에이전트 창에 포커스를 준 뒤 사용자 창으로 돌려주는 시험 스크립트 인자가 잘못 전달되어, 사용자가 쓰던 창으로 포커스가 바로 돌아가지 않았습니다. 직접 되돌렸습니다. 이후 포커스를 바꾸는 시험은 하지 않았습니다.
- 재현하지 못한 현상: `default` 공간 창에 `example.com` 탭 2개(API로 연 탭)가 들어와 있었습니다. 같은 순서로 두 번 다시 해 봤지만 재현되지 않아 탭만 닫았습니다.

### 안정성 개선 (v0.9.1, 2026-12-14)

- 남은 MCP 창 정리: MCP 서버가 시작될 때(별도 스레드) `spaces` 목록에서 `mcp-<pid>` 공간을 찾아, 그 pid가 살아 있는 `nabitab` 실행 파일이 아니면 `release`합니다(Win32 `OpenProcess`·`GetExitCodeProcess`·`QueryFullProcessImageNameW`). `release`는 사용자에게 넘어간 공간을 닫지 않습니다. 검증: 강제 종료(`taskkill /F`)한 MCP 서버의 공간, 다른 프로그램(node)이 쓰는 pid의 공간은 닫히고 살아 있는 MCP 서버의 공간은 유지됨.
- 재시작 직후 개입 오판 방지: 서비스 워커 시작 뒤 10초, `adoptFromGroups`로 이어받은 창은 2초 동안 포커스를 사용자 개입으로 보지 않습니다.
- 리치 편집기 지우기: `type --clear`가 `Control+a` 대신 편집 영역(contenteditable 최상위)의 자식 전체를 DOM 선택으로 고르고(입력란은 `select()`), 50ms 뒤 Backspace를 보냅니다. 가려진 창 경로도 같은 선택 뒤 `execCommand('delete')`. 검증: Lexical 플레이그라운드(883자), ProseMirror, Draft.js, textarea·input에서 창이 보일 때와 최소화했을 때 모두 전부 지워지고 새 내용만 남음.
- MCP·프로필 스모크 테스트 모두 통과.

### 로그·요소 스크린샷·PDF·동작 기록 (v0.10.0, 2026-12-14)

- `log start [--console]|list [error|warning]|clear|stop`(MCP `logs`): 기본은 `Log.enable`(브라우저 메시지), `--console`은 `Runtime.enable`까지 켜서 `consoleAPICalled`·`exceptionThrown`을 받습니다. 기록 중에는 `detachAll`이 디버거를 떼지 않습니다. 최상위 프레임만.
- `shot <대상>`(MCP `screenshot`의 `target`): `locate(hit: false)`로 요소를 가운데로 스크롤하고 `Page.captureScreenshot`의 `clip`으로 자릅니다. **`clip`은 CSS 픽셀에 `cssVisualViewport.zoom`(Windows 화면 배율 125%면 1.25)을 곱한 단위**입니다. 처음에는 곱하지 않아 위치가 어긋났습니다.
- `pdf`(MCP `pdf`): `Page.printToPDF`가 확장 디버거에서도 동작합니다. 저장은 CLI·MCP 서버가 합니다.
- `history`: 호스트(`serve_client`)가 응답 뒤 `~/.nabitab/history.jsonl`에 한 줄씩 남깁니다. CLI는 파일을 직접 읽어 "n분 전" 형식으로 보여 줍니다.
- 검증: 404 네트워크 오류 기록, console.log·warn·잡히지 않은 예외 기록(`--console`), 요소 스크린샷(h1, 맨 아래로 스크롤한 버튼, 다른 사이트 iframe 안 입력란)을 이미지로 확인, PDF(`%PDF-`, 171KB), 기록에서 입력 글자가 남지 않음(파일 검색 0건). MCP 스모크(29개 도구)와 프로필 스모크 모두 통과.

### 에이전트용 스킬 (2026-12-14)

- `skills/nabitab/SKILL.md`를 만들어 `~/.claude/skills/nabitab/`에 복사했습니다(저장소의 파일이 원본입니다. 고치면 다시 복사합니다).
- 기준 시험(스킬 없이, MCP 도구 이름만 보이는 상태): 도구는 Nabitab으로 골랐지만 "사용자가 쓰는 중" 오류에 기다렸다가 재시도하고, 마무리에서 사용자 확인 없이 `reclaim`하겠다고 답했습니다.
- 스킬을 넣은 재시험: 재시도 없이 읽기만 계속하고 사용자에게 묻기, 사용자가 끝났다고 할 때만 `reclaim`, 40건 팔로우 전 명단·건수 확인, 이미 눌린 좋아요는 누르지 않기, `pace`를 건드리지 않기를 모두 지켰습니다. 시험은 계획만 답하게 했고 실제 동작은 하지 않았습니다.

### 탭 그룹 되돌림 (v0.10.1, 2026-12-14)

- 문제: 크롬이 탭 그룹을 자동으로 저장해, 시험으로 만든 작업 공간 22개가 사용자 크롬의 저장된 탭 그룹 목록에 `Tabhand · …`로 쌓였습니다(동기화를 켰다면 다른 기기에도 보임). 또 저장 목록에서 그룹을 열면 `adoptFromGroups`가 사용자 창을 에이전트 창으로 가져갈 위험이 있었습니다.
- 수정: 탭 그룹을 만들지 않습니다. 재시작 뒤 이어받기는 `chrome.storage.local`의 `spaceSig`(공간마다 탭 주소 목록과 창 위치·크기)로 합니다. 되살아난 창 중 주소 목록이 같고 위치·크기 차이가 8px 이하인 창이 정확히 하나일 때만 이어받습니다. 서명은 Nabitab이 공간을 닫을 때만 지웁니다(크롬 종료 중의 창 닫힘 이벤트로 지워지지 않게).
- 이전 그룹 정리: `tabGroups.onCreated`·`onUpdated`와 시작 시점에 `Tabhand · ` 그룹을 풉니다. 에이전트 창이 아닌 곳에 열린 그룹은 탭까지 닫습니다. 확장 API로는 저장된 탭 그룹을 직접 지울 수 없습니다.
- 검증: `reload --fresh` 뒤 `default`·`sig` 두 공간을 기존 창으로 이어받음(새 창 없음), `release`한 공간은 다음 `reload --fresh` 때 되살아나지 않음, 포커스 유지, 두 스모크 테스트 통과.

### 비교 벤치마크 (2026-12-14)

- `bench/run.mjs`(시나리오·도구별 어댑터), `bench/fgwatch.ps1`(전면 창 기록), 결과 `bench/results/*.json`, 보고서 `bench/REPORT.md`.
- 요약(0.10.1): Nabitab은 정확도 8/8, snapshot 약 20ms, 인스타·X·Gmail 로그인 3/3, sannysoft 실패 0. 무한 스크롤 수집(6.2초)과 첫 실행(1.4초)은 가장 느렸습니다.

### 속도 개선 (v0.11.0, 2026-12-14)

- 벤치마크에서 뒤처진 항목의 원인을 재고 고쳤습니다. 전후 수치와 바꾼 내용은 `bench/REPORT.md`의 "0.11.0에서 바꾼 것"에 있습니다.
  - 이동 대기: `waitLoaded`(폴링, 시작 전 최대 1초 대기)를 `navigate(start)`로 바꿨습니다. `start` 전에 `tabs.onUpdated`를 받기 시작해 loading → complete를 보고 끝내며, 200ms 안에 이동이 시작되지 않으면 같은 문서 안의 이동으로 봅니다. `open about:blank`가 빈 탭을 다시 열지 않습니다.
  - 움직임 확인: 최상위 문서는 `requestAnimationFrame` 한 번(상한 100ms), iframe은 50ms 그대로입니다. iframe까지 rAF로 줄였더니 다른 사이트 iframe 클릭이 실패했습니다(부모 문서 스크롤이 다른 프로세스에서 늦게 반영되어 좌표가 어긋남).
  - `type --clear`: 일반 입력란은 선택 반영을 기다리지 않습니다(`pageSelectAll`이 `plain: true`를 돌려줌).
  - `collect`: `pageExtract`가 목록 서명(`sig`: 개수·첫 항목·끝 항목)을 돌려주고, 스크롤 뒤 서명이나 높이가 바뀌면 바로 넘어갑니다. 바뀌지 않으면 문서 끝(`gap <= 50`)일 때만 3초, 중간이면 80ms를 기다립니다. 끝에서 3초를 다 기다리고도 새 항목이 없으면 바로 멈춥니다. 스크롤 사이 간격은 `pace(a, 0.4)`입니다.
- 함께 고친 기존 문제: `downloads --wait`가 완료를 본 순간 저장 경로가 비어 있을 수 있었습니다(`onChanged`가 상태를 먼저 바꾸고 경로를 나중에 채움). 경로를 채운 뒤 상태를 바꿉니다. 클릭이 빨라지면서 스모크 테스트에서 드러났습니다.
- 검증: `tests/mcp-smoke.mjs` 2회, `tests/profiles-smoke.mjs` 모두 통과. 이동 명령만 실행하는 동안 전면 창 기록을 따로 확인해 포커스 변화 0회.

### 폼 입력·이동 정확도 개선 (v0.12.0, 2026-12-14)

- 클릭: `pageLocate`가 가려짐(`hidden`)을 함께 돌려주어 명령마다의 `isHidden` 호출을 없앴습니다. 움직임 확인은 요소·조상에 진행 중인 애니메이션(`getAnimations`)이 있을 때만 rAF 두 번 뒤 비교합니다(iframe은 50ms 유지). `resolveTab`은 한 명령 안에서 결과를 다시 쓰고(`a.__tabId`, `a.__url`), 간격 규칙은 `paceCache`에 둡니다.
- `type --clear`: 넣을 글자가 있으면 Backspace 없이 선택 내용을 `insertText`로 덮어씁니다(Lexical·ProseMirror·Draft.js 확인).
- 클릭·Enter 뒤 이동 대기(`settleNavigation`): `Page.frameRequestedNavigation`(최상위, currentTab)이 동작 뒤에 오면 `loading`이나 반영(`Page.frameNavigated`·`navigatedWithinDocument`)을 최대 1초, 끝까지 최대 5초 기다리고 `페이지가 바뀌었습니다: …`를 붙입니다. 링크·제출 버튼·Enter는 폼 제출이 한 박자 늦게 요청되므로 페이지 작업 큐를 한 번 비운 뒤(`setTimeout 0`) 확인합니다. 탭 상태만 보던 첫 구현은 로드 직후 잠깐 loading이 되는 것을 이동으로 착각했습니다.
- 고친 기존 버그: `use`가 작업 공간을 넘기지 않아 한 번도 동작하지 않았습니다.
- 알게 된 점: 사용자 프로필의 자동완성 때문에 폼 안의 입력란에 포커스한 뒤 약 200ms 동안 다음 마우스·키 입력의 처리가 늦어집니다(0ms 뒤 150~180ms, 200ms 뒤 정상). Nabitab에서 없앨 수 없어 `bench/REPORT.md`에 측정값과 함께 적었습니다.
- 스모크 테스트 추가: 움직이는 버튼, 링크 클릭 뒤 바로 back, Enter 제출 이동, `tabs use`. MCP `type` 도구의 대상 인자는 `ref`입니다(`target`은 무시됨).
- 벤치마크: 폼 입력을 "열기 → 스냅샷 → 폼" 5회 중앙값으로, 기본 스냅샷 크기 항목을 추가했습니다. 네 도구를 다시 실행해 `08-17-22`에 저장했습니다.

### 모든 항목 1위 (v0.13.0, 2026-12-14)

- 폼 입력의 자동완성 지연은 마우스 클릭 때문이었습니다(DOM 포커스면 지연 없음). `focusTarget`이 `type`·`paste`의 대상이 글을 쓰는 요소면 `pageFocusEditable`로 포커스하고 커서를 끝에 둡니다(입력란·textarea·편집 가능한 요소). 아니면 `clickTarget`을 씁니다. 폼 입력 255ms → 97ms.
- `collect`의 간격 제한은 `r.gap <= r.vh * 2`(문서 끝 근처)일 때만 `pace(a, 0.4)`를 부릅니다. X 피드 10개 6.4초 → 0.9초, 30개 4.8초.
- `open about:blank`가 새 창의 빈 탭이면 `navigate`를 거치지 않습니다(200ms 정적 대기 제거). 첫 실행 327ms → 96ms.
- `open`·`go` 결과는 `arrived()`로 만들며, 요청 주소에 그대로 도착하면 주소를 생략합니다.
- 리치 편집기(Lexical·ProseMirror·Draft.js) 지우고 입력·덧붙이기, 스모크 테스트 2회, 프로필 스모크 통과.
- 벤치마크: Nabitab 0.13.0이 속도 여섯 항목(첫 실행, snapshot, 폼, 무한 스크롤, 디시 글, X 피드) 모두 1위입니다. 출력 글자 수만 ego(234자)가 적고 Nabitab은 262자입니다(탭 번호·제목). `bench/REPORT.md` 참고.
- 디시 글 이동은 DOMContentLoaded가 약 0.65초, load가 1.1~1.5초입니다(남은 시간은 광고·이미지). 늦게 붙는 내용을 놓칠 수 있어 complete 대기는 유지했습니다.

### 창보다 큰 요소 스크린샷 (v0.14.1, 2026-12-14)

- 창 밖으로 넘치는 요소를 `shot 대상`으로 찍으면 보이는 부분이 반복되어 찍히던 문제를 고쳤습니다(벤치마크 표 1640px를 1011px 창에서 찍을 때 재현). 요소가 화면 밖으로 나가면 `Emulation.setDeviceMetricsOverride`로 화면 크기를 페이지 크기(최대 16384px)로 잠시 늘려 찍고 `clearDeviceMetricsOverride`로 되돌립니다. 창 자체 크기는 바뀌지 않습니다.
- 스모크에 3000×2400 요소 스크린샷 검사(크기, 창 밖 부분 색, 화면 크기 복구)를 넣었지만, 시험 창의 배율(0.75)에서는 수정 전 코드도 통과합니다. 재현은 보고서 페이지에서 수정 전후를 비교해 확인했습니다.
- 벤치마크 표·그래프·기능 비교표: `bench/report.html`과 PNG 세 장(`benchmark-table.png`, `benchmark-chart.png`, `benchmark-features.png`).

### 인증 화면 자동 감지 (v0.14.0, 2026-12-14)

- `CHALLENGE_JS`(최상위 문서에서 실행)가 보이는 인증 위젯·확인 화면을 찾습니다. 크기 30px 이상이고 `checkVisibility`가 참인 iframe만 세며 `size=invisible`은 뺍니다. `challengeNote()`를 open·go·back·forward·refresh와 `settleNavigation`(클릭·Enter 이동) 결과에 붙이고, `snap`은 맨 위에 `captcha:` 줄을 넣습니다. Cloudflare 확인 화면은 최대 10초 저절로 넘어가길 기다립니다.
- 풀거나 우회하는 기능은 넣지 않습니다(사용자에게 `handoff`).
- 시험: `tests/captcha.html`(`?kind=`로 위젯 흉내, `/blank` 빈 iframe), 스모크에 감지 4종·오탐 2종·Cloudflare 자동 통과·남은 경우·나중에 뜬 위젯 추가. 실제 사이트: X·인스타·Gmail·Reddit·G2·nowsecure 오탐 없음, Google reCAPTCHA·hCaptcha 데모 감지.

### 다섯 도구 벤치마크 개편 (2026-12-14)

- `bench/run.mjs`에 Aside 어댑터를 넣었습니다. `aside mcp`(stdio)의 `repl` 도구를 씁니다(CLI 한 번 실행은 호출이 끝나면 탭이 닫혀 MCP로 붙음). 프로필은 `ASIDE_PROFILE`(기본: 크롬 기본 프로필을 가져온 "티치").
  - Aside에서 알게 된 점: `page.once` 없음, 대화상자는 띄운 동작이 오류로 멈춘 뒤 `page.acceptDialog()`로 답함, 다른 사이트 iframe은 `frameLocator`로 클릭이 반영되지 않아 스냅샷 참조(`f1e2`) 사용, `setInputFiles`는 세션 폴더 안의 파일만, REPL 변수가 호출 사이에 남아 코드를 블록으로 감쌈.
- 디시 글 읽기를 Reddit 스레드 읽기로 바꾸고, 봇 차단 사이트 5곳(nowsecure·G2·Indeed·Crunchbase·Zillow) 통과 항목을 넣었습니다. 어댑터 호출은 모두 `await`합니다.
- 결과(`09-12-23`): Nabitab만 봇 차단 5/5(ego·Aside 4, Playwright·agent-browser 3), Reddit 기본 스냅샷 1,147자(Aside 14,038자), 정확도 7/7. `bench/REPORT.md` 참고.
- Aside 2.0과 CLI 2.26을 설치했습니다(`C:\Program Files\Aside`, CLI는 `%LOCALAPPDATA%\Aside\CLI`).
- 만들면서 알게 된 점: 시험 서버를 벤치마크와 같은 프로세스에 두면 `spawnSync`가 이벤트 루프를 막아 페이지가 안 열립니다(서버는 별도 프로세스). agent-browser·Playwright CLI는 데몬이 출력 파이프를 물고 있어 출력을 파일로 받아야 끝납니다. nabitab `eval`은 문자열을 따옴표 없이 출력합니다.

### 에이전트 작업 벤치마크 (2026-12-14)

- `bench/agent/`: 실제 웹 작업 20개를 `claude -p`(haiku) 에이전트가 도구 하나로 수행하고 시간·성공률·비용을 잽니다. 설명과 결과는 `bench/agent/README.md`.
- 결과(20개 × 5도구 × 3회): Nabitab 100%·9.8초·$0.0018, ego 95%·20.7초·$0.0035, Aside 93.3%·13.3초·$0.0020, playwright-cli·agent-browser 75%.
- 로그인 작업의 정답은 저장소 밖 `~/.nabitab/agentbench-expected.json`에 있습니다. 커밋하지 않습니다.
- 만들면서 알게 된 점: `--bare`는 API 키가 필요해 쓰지 않고 `--setting-sources project --strict-mcp-config`로 격리했습니다. 시험 사이트 모듈은 `process.argv[1]`이 없을 때도 import되도록 진입점을 확인합니다.

### 메모리 비교 (2026-12-15)

- `bench/REPORT.md`·`REPORT.ko.md`에 7절 메모리를 추가했습니다. 같은 위키백과 페이지 하나를 열 때 Nabitab 약 160MB, Playwright 665MB, ego 761~780MB, agent-browser 979MB, Aside 약 1,100MB(모두 확장 없음).
- 측정 방법: Nabitab은 탭을 닫을 때 사라지는 크롬 프로세스(렌더러)로 재야 합니다. 크롬이 미리 띄워 둔 예비 렌더러를 새 탭이 재사용하므로 "새로 생긴 프로세스"로는 거의 잡히지 않습니다. 다른 도구는 실행 전후에 새로 생긴 프로세스를 합산하되, ego·Aside는 `--disable-extensions`와 빈 임시 프로필로 띄워야 확장 몫이 빠집니다(평소 프로필로는 약 1,740MB, 2,040MB).
- 측정 스크립트는 저장소에 넣지 않았습니다. 다시 잴 때는 위 방법대로 하면 됩니다.

### 사이트 크롤링 crawl (v0.18.0, 2026-12-15)

- `crawl <주소> [--depth N] [--limit N] [--max N] [--match 패턴]`(MCP `crawl`): 같은 호스트 안의 링크를 너비 우선으로 따라가며 페이지마다 제목·본문을 읽습니다. 기본 깊이 2, 20쪽(최대 200), 쪽당 3,000자, 전체 120초. 호스트도 crawl만 기본 대기 시간을 120초로 둡니다.
- 다운로드 링크(`a[download]`)와 파일 확장자 주소는 건너뜁니다. 시작 주소가 리다이렉트되면 도착한 호스트를 범위로 씁니다. 문서를 받은 뒤 링크를 그리는 사이트(Next.js 등) 때문에 링크 수가 멈출 때까지 최대 3초 기다립니다(본문 길이까지 보면 계속 바뀌는 사이트에서 느려져 링크 수만 봅니다).
- 인증 화면·손대지 못할 사이트·Stop에서 멈추고, 동작 간격 규칙이 있는 사이트는 페이지 사이에 간격을 둡니다.
- 검증: 시험 페이지(다운로드 링크 제외, match·limit)를 스모크 테스트에 추가했고 두 스모크 모두 통과. 실제 사이트 docs.tavily.com에서 `--match /documentation/`로 15쪽 약 12초(쪽당 0.8초).
- Git Bash에서 `--match /documentation/`처럼 /로 시작하는 값은 MSYS가 경로로 바꾸므로 `MSYS_NO_PATHCONV=1`을 붙여야 합니다(PowerShell·MCP는 해당 없음).

### 툴바 팝업·설정 페이지·원클릭 에이전트 연결 (v0.17.0, 2026-12-15)

- 화면: `ui/`(React 19, Vite 8)를 `npm run build`하면 `extension/ui/`에 팝업(`popup.html`)과 설정 페이지(`options.html`)가 생깁니다. 빌드 결과도 커밋합니다(압축해제 확장이 그 폴더를 읽기 때문). 디자인은 사용자가 고른 시안 A(유리 모노)이고, 글꼴은 Pretendard(본문)와 Bitcount Single(숫자), React Bits의 Counter·DecryptedText·SpotlightCard·GradientASCII를 씁니다. 라이선스(MIT + Commons Clause, 제품 안 사용 허용·컴포넌트 재판매 금지)는 `ui/src/reactbits/LICENSE.md`에 있습니다.
- 원클릭 연결: `src/agents.rs`. 확장이 `{hostReq, op, agent}`를 보내면 호스트가 `{hostRes, ok, result}`로 답합니다. 설정 파일은 `.nabitab.bak`으로 백업한 뒤 고치고, 파싱하지 못하면(주석 JSON) 건드리지 않습니다. 스토어판 Claude Desktop은 `%LOCALAPPDATA%\Packages\Claude_*\LocalCache\Roaming\Claude`를 씁니다. 자식 프로세스는 `CREATE_NO_WINDOW`로 실행합니다. 가짜 홈 폴더(USERPROFILE·APPDATA 바꿔치기)로 Codex TOML·Gemini JSON 연결·해제, 주석 JSON 거부를 확인했습니다. 실제 PC에서는 Claude Code만 연결된 상태로 두었습니다.
- 설정(`chrome.storage.local`의 `settings`): 승인(off·sns·all, 기본 sns), 손대지 못할 사이트, 가장자리 빛, 상태 표시 위치, 새 창 위치(auto·minimized), 쉬는 공간 자동 닫기(`chrome.alarms`), 알림(`chrome.notifications`), 동작 기록(`actionLog`, 1,000개), 언어. 권한 `alarms`·`notifications`를 더했습니다.
- 승인: `clickTarget`이 요소를 찾은 뒤 이름이 위험 단어(보내기·게시·제출·결제·삭제·팔로우·좋아요, send·post·submit·pay·delete·follow·like 등)에 맞으면 에이전트 창과 팝업에 허용·거부를 띄웁니다. 호스트가 응답을 35초까지만 기다리므로 25초 뒤에는 실패를 돌려주고, 그 뒤 허용하면 같은 탭의 같은 요소 클릭을 2분간 통과시킵니다. 한 공간에 승인은 하나만 기다립니다. 좌표 클릭·키 입력(Enter)은 승인 대상이 아닙니다.
- 팝업(2026-12-15 수정): 창 전체가 한 겹의 유리 면입니다(안쪽 둥근 패널 제거). 같은 설정 페이지로 가던 버튼 3개(로고, 연결 아이콘, 설정)를 없애고, 설정 페이지와 같은 메뉴 6개(`ui/src/nav.ts`)를 팝업 아래에 두어 각 메뉴로 바로 들어갑니다. 설정 탭이 이미 열려 있으면 그 탭에서 메뉴만 바꿉니다.
- MIT 라이선스와 크롬 웹스토어 준비(2026-12-15): 저장소 루트에 `LICENSE`(MIT, 저작권자 teach97)와 `THIRD_PARTY_NOTICES.md`를 두었습니다. React Bits 부분(`ui/src/reactbits/`, overlay.js의 Specular 빛)은 MIT + Commons Clause라 따로 판매·재배포할 수 없습니다. 웹스토어 제출물은 `store/`에 있습니다: `node store/pack-extension.mjs`가 UI를 빌드하고 manifest의 `key`를 뺀 zip을 `store/dist/`에 만듭니다(Windows `tar.exe`로 압축해 zip 안 경로가 /). `store/listing.md`에 설명문(영어·한국어)·권한별 사유·데이터 사용 답변·심사 위험을, `store/privacy-policy.md`에 개인정보처리방침(영어·한국어)을, `store/images/`에 1280×800 스크린샷 4장과 440×280 홍보 타일을 두었습니다. 스크린샷은 실제 UI 코드를 가짜 chrome API와 영어 샘플 데이터로 띄워 Nabitab으로 찍었습니다(이 크롬은 사이트 배율이 75%라 `Emulation.setDeviceMetricsOverride`로 보정). 확장 설명은 `_locales`(en·ko·ja·zh_CN)로 나눴고, 쓰지 않는 `tabGroups` 권한과 옛 Tabhand 탭 그룹 정리 코드를 뺐습니다. 호스트는 `EXTENSION_IDS` 목록을 허용하므로 첫 업로드 뒤 웹스토어 ID를 추가해야 합니다. 설정 사이드바의 'Pro (준비 중)' 표시는 아직 없는 기능이라 심사 지적을 피하려고 뺐습니다. 남은 일: 개발자 등록($5, 사용자), 개인정보처리방침 공개 URL(저장소 공개 또는 별도 호스팅), 첫 업로드 후 ID 추가.
- README 배너(2026-12-15): README 4개 언어판 맨 위의 작은 아이콘을 `assets/banner.png`(1920×960)로 바꿨습니다. 짙은 남색 점 격자 위에 아이콘, Bitcount 픽셀 글꼴 "nabitab", 한 줄 소개, 지원 에이전트 로고(Lobe Icons)를 둔 시안 C입니다. 다시 만들려면 `node assets/banner/make.mjs`로 `banner.html`(gitignore)을 만든 뒤, 빈 임시 프로필의 크롬 headless로 `banner.html#c`를 `--window-size=1920,960`으로 찍습니다. ego 배너와 비슷하다는 의견으로 첫 안(회색 바탕과 파란 반구)은 버렸습니다.
- 소개 사이트(2026-12-15): `site/`에 정적 사이트(빌드 없음)를 두었습니다. `index.html`·`styles.css`·`app.js`와 `privacy.html`(store/privacy-policy.md에서 변환), `vercel.json`(cleanUrls)입니다. 첫 화면 맨 위는 아이콘을 글자 입자로 다시 그린 큰 나비이고 문구는 그 아래입니다. 나비는 움직이지 않는 그림입니다(애니메이션은 사용자 요청으로 뺐습니다). 에이전트 창 데모는 메일을 쓰다가 Stop을 누르면 사용자에게 넘어옵니다. 언어는 영어·한국어·일본어·중국어(브라우저 언어로 고르고 localStorage에 저장)입니다. 웹스토어 주소가 나오면 `app.js`의 `STORE_URL`에 넣으면 설치 버튼이 그리로 갑니다. 배포 예정 주소는 `nabitab.set-up.cloud`(Vercel 새 프로젝트 + Cloudflare CNAME)이며 아직 배포하지 않았습니다. 개인정보처리방침의 문의처가 GitHub 이슈인데 저장소가 비공개라 공개 전에 바꿔야 합니다.
- 크롬 웹스토어 초안(2026-12-15): 웹스토어 항목 ID는 `hgkfdnhnmlhecnejdcbcmkpgolaklkif`이며 `src/main.rs`의 `EXTENSION_IDS`에 추가했습니다(호스트 재설치 완료). ego lite로 등록 정보(영어 설명, 카테고리 개발자 도구, 아이콘, 전 언어 공통 스크린샷 4장, 작은 홍보 타일)와 개인정보 보호 탭(전용 목적, 권한 11개 근거, 수집 데이터 "웹사이트 콘텐츠")을 채우고 임시저장했습니다. 남은 일: 인증 체크박스 3개(사용자), 개인정보처리방침 URL(사이트 배포 후 https://nabitab.set-up.cloud/privacy), 홈페이지·지원 URL, 한국어·일본어·중국어 등록 정보, 제출(사용자 확인 후). 배포 탭은 기본값(무료, 공개, 전체 지역)으로 두었습니다. 웹스토어 페이지는 확장(Claude in Chrome, Nabitab)으로는 조작할 수 없어 ego lite를 썼습니다.
- 소개 사이트 배포(2026-12-15): Vercel 프로젝트 `nabitab`(teach97 팀)에 `site/`를 `vercel deploy --prod`로 올렸습니다. 주소는 https://nabitab.set-up.cloud (Cloudflare CNAME `nabitab` → `ef6d92321bf9a31e.vercel-dns-017.com`, DNS 전용)와 https://nabitab.vercel.app 입니다. 웹스토어 초안에 개인정보처리방침 URL(/privacy)과 홈페이지 URL을 넣었습니다. 개인정보처리방침 문의처는 웹스토어 문의 링크로 바꿨습니다. `site/.vercel`과 `.env.local`은 커밋하지 않습니다. 웹스토어 등록 뒤 `site/app.js`의 `STORE_URL`을 채우고 다시 배포해야 합니다.
- 첫 화면 네온 나비(2026-12-15): React Bits Neon Glyphs를 React 없이 옮긴 `site/neon.js`에 나비 아이콘 마스크(uMask)를 더해, 나비 모양 안에서만 네온 글자가 흐르게 했습니다(사용자가 시안 N2 선택: 파란 톤, 배경 글자 없음). WebGL2가 없으면 `app.js`가 예전의 멈춘 ASCII 나비를 그립니다. 화면 밖이면 그리기를 멈춥니다. 휴대폰 폭(640px 미만)에서는 글자 크기를 8px로 줄입니다.
- 저장소 공개(2026-12-15): 공개 전에 기록을 다시 썼습니다. 커밋 이메일을 GitHub noreply 주소(154732999+teach97@users.noreply.github.com)로 바꾸고, bench/results의 focus.titles(그때 열려 있던 창 제목)를 비웠습니다. 강제 푸시 후 teach97/nabitab을 공개로 바꿨습니다. 정리 전 기록은 저장소 밖 `../tabhand-history-backup-2026-12-15.bundle`에 있습니다(개인 이메일이 들어 있으니 올리지 마십시오). bench/run.mjs는 이제 창 제목 없이 전환 횟수만 기록하고, 이 저장소의 git user.email은 noreply 주소입니다.
- 전달 항목 이동(2026-12-15): 패널의 "에이전트에게 전달한 항목"을 누르면 그 페이지가 열린 사용자 탭으로 가고(에이전트 창 제외), 닫혔으면 새 탭으로 엽니다(API.openInbox).
- 웹스토어 심사 제출(2026-12-15): 사용자가 인증 3개를 체크하고 제출했습니다. 상태는 "검토 대기 중"(버전 0.18.0)입니다. 광범위한 호스트 권한과 debugger 권한 때문에 정밀 검토 경고가 떴습니다. 통과하면 site/app.js의 STORE_URL을 스토어 주소로 바꿔 다시 배포하고, npm 게시를 이어서 합니다.
- 첫 GitHub 릴리스(2026-12-15): v0.18.0에 nabitab.exe, 압축 해제용 확장 zip(manifest key 포함, ID jebaoj…), SHA256SUMS.txt를 올렸습니다. 서명되지 않은 exe라 Windows 경고가 뜰 수 있어 릴리스 노트에 Unblock-File 안내를 넣었습니다. Ko-fi(ko-fi.com/setup_cloud)에 Nabitab 소개 글을 올렸습니다.
- 한 줄 설치(2026-12-15, v0.18.1): `irm https://nabitab.set-up.cloud/install.ps1 | iex`. 스크립트는 site/install.ps1이고, GitHub 최신 릴리스의 nabitab.exe·nabitab-extension.zip·SHA256SUMS.txt(버전 없는 이름이어야 함)를 받아 해시를 확인한 뒤 install과 새 명령 `connect all`을 실행하고, 확장을 ~/.nabitab/extension에 풉니다. 웹스토어가 열리면 스크립트의 $storeUrl과 site/app.js의 STORE_URL을 채우십시오. 시험할 때는 USERPROFILE을 임시 폴더로, NABITAB_RELEASE_BASE를 로컬 서버로 지정합니다. 패널은 도우미가 없을 때 이 명령과 복사 버튼을 보여 줍니다. npm 게시는 보류(가입 오류)했고, 사이트와 README는 한 줄 설치를 먼저 안내합니다.
- 사이드 채팅(2026-12-15, v0.19.0, 시제품): 크롬 사이드 패널(ui/sidepanel.html)에서 PC의 Claude Code를 실행합니다. 새 대화는 ~/.nabitab/chat 폴더에서 `claude -p`로 실행되어 ~/.claude/projects/C--Users-<이름>--nabitab-chat/에 저장되고(entrypoint sdk-cli), Claude 데스크톱 앱의 세션 목록에는 나오지 않습니다. 모델·추론 강도는 세션 파일의 requestedModel·effort로 확인할 수 있습니다. 열기는 Alt+Shift+N, 우클릭 메뉴 "Nabitab 채팅 열기", 툴바 패널의 "채팅" 버튼입니다. 호스트는 src/chat.rs에서 claude -p stream-json을 정해진 옵션으로만 실행하고(질문은 표준 입력), 사건을 { chat, ev }로 보냅니다. 작업 공간은 sidechat 하나이고 질문 사이에도 창을 남깁니다(NABITAB_KEEP_SPACE). 승인 모드는 브라우저만(dontAsk + mcp__nabitab, 기본)과 자동 승인(auto)입니다. 대화 기록은 ~/.claude/projects의 최근 Claude Code 세션 40개(터미널·데스크톱 앱 Code 탭·사이드 채팅)를 보여 주고(호스트 op chatSessions·chatLoad), 고르면 파일 끝 12MB를 읽어 생각 과정과 모든 도구 단계를 보여 주고, 1.5초마다 새로 붙은 줄을 읽어 실시간으로 따라갑니다(op chatFollow, 파일이 6초 안에 바뀌었으면 "작업 중" 표시). 이어서 질문하면 그 세션의 프로젝트 폴더(파일의 cwd)에서 --resume으로 이어 갑니다. 사이드 채팅 대화는 단계 표시가 있는 사본을 chrome.storage.local의 chatSessions(최대 30개)에도 남깁니다. 입력창은 빈 상태에서 33px로 고정합니다(크롬이 안내 문구까지 넣어 높이를 계산해 패널이 열리는 동안 커지던 문제). 화면 확인은 가짜 chrome API를 넣는 스텁 서버로 했고, 호스트는 네이티브 메시징을 직접 흉내 내 실제 Claude Code로 시험했습니다. Codex 연동(2026-12-15): codex exec --json --ignore-user-config에 -c로 샌드박스(read-only/workspace-write)·approval_policy=never·추론 강도·Nabitab MCP를 넘기고, 이어 하기는 codex exec resume입니다. 모델 목록은 ~/.codex/models_cache.json입니다. 형님 Codex 계정이 2026-12-19 13:27까지 사용 한도에 걸려 실제 답변까지는 시험하지 못했습니다(로그인·실행·한도 오류 표시는 확인). Gemini CLI는 개인 Google 계정의 화면 없는 실행이 막혀 "지원 안 됨"으로 표시합니다. OpenCode 연동(2026-12-15): 데스크톱 앱의 opencode-cli.exe로 run --standalone --format json --thinking을 실행하고, MCP와 브라우저만 모드의 거부 권한은 OPENCODE_CONFIG_CONTENT로 넘깁니다. 무료 모델 한도가 다 찼고 연결된 제공자가 없어 실제 도구 호출은 시험하지 못했습니다(실행·세션 ID·오류 표시는 확인). 도구 사건은 OpenCode 공식 JSON 형식(tool_use, 끝난 뒤 한 번)을 따랐습니다. Antigravity 앱에는 agy 명령줄 도구가 없어 "agy 필요"로 표시합니다. macOS 이식(2026-12-15): 운영체제별 코드는 src/plat.rs(홈·앱 데이터 폴더, 실행 파일 이름, 자식 프로세스 숨기기와 macOS 프로세스 그룹, 프로세스 트리 종료, 크롬 호스트 등록: Windows 레지스트리 / macOS ~/Library/Application Support/Google/Chrome/NativeMessagingHosts)에 모았습니다. 크롬이 macOS에서 PATH를 짧게 주므로 ~/.local/bin, /opt/homebrew/bin, /usr/local/bin 등도 찾습니다. .github/workflows/macos.yml이 universal 바이너리(arm64+x86_64)를 만들고 임시 서명·기본 동작 시험을 하며, 릴리스를 게시하면 nabitab-macos와 nabitab-macos.sha256을 붙입니다(첫 실행 성공). Mac 한 줄 설치는 site/install.sh(curl … | sh)이고 사이트에 배포했습니다. 실제 Mac에서는 아직 시험하지 않았고, 다음 릴리스를 게시해야 install.sh가 받을 파일이 생깁니다. 남은 일: 12월 19일 뒤 Codex 실제 대화 시험, OpenCode 제공자 연결 뒤 도구 호출 시험, 실제 Mac 시험, 페이지 위 패널의 채팅 버튼이 사용자 동작으로 인정되는지 확인(안 되면 단축키·우클릭 메뉴를 안내).
- 조작 명령 속도(2026-12-15): 0.20.0 벤치마크에서 폼 입력이 90ms(12월 14일)에서 136ms로 나와 단계별로 쟀습니다. 확장 안의 처리는 명령당 10~17ms였고, 나머지는 CLI 실행 파일을 띄우는 시간이었습니다. 같은 시각에 Windows의 hostname.exe도 37ms가 걸려(Nabitab help는 34ms) 늘어난 시간은 대부분 PC 상태 탓입니다. 0.18.1 실행 파일과 시작 시간이 같았고, CLI가 명령마다 도우미에 한 번 더 접속하는 확인을 없애도 차이가 없어 그 변경은 되돌렸습니다. 고친 것: (1) 클릭의 마우스 이동·누름·뗌을 연달아 보내고 응답을 한꺼번에 기다립니다(Puppeteer와 같은 방식, 마우스 단계 6~9ms → 2.5~3.4ms). (2) type --clear는 포커스하는 페이지 함수에서 전체 선택까지 해 왕복 두 번을 줄입니다(입력 명령 9~10ms → 5~7ms). (3) 호스트는 응답을 먼저 돌려준 뒤 history.jsonl에 기록합니다. 스모크 테스트 75개 항목, 입력란·여러 줄 입력란·편집 영역의 지우기 입력, 더블클릭·호버를 확인했습니다. 다시 돌린 벤치마크(results/2026-12-15T10-41-23-880Z.json)는 PC가 느린 상태라 폼 입력이 136ms로 같게 나왔고, 포커스 전환 1회는 측정 중 사용자의 창 전환으로 보입니다(같은 조작을 25초 동안 따로 지켜봤을 때 전경 창은 바뀌지 않았습니다). 이 변경은 다음 릴리스에 들어갑니다.
- 0.20.1 전 벤치마크(2026-12-15 19:46~19:56, 개선 뒤 6회 추가, results/2026-12-15T10-46 ~ 10-56): 폼 입력 중앙값 120ms(96~124ms, 개선 전 오늘 136ms, 12월 14일 90ms). 같은 시간에 hostname.exe 시작이 21~37ms로 오르내려 PC 상태 영향이 큽니다. 정확도 6/6, 로그인 3/3, 리치 편집기, 자동화 감지 31/0은 모든 회차에서 같았습니다. 마지막 두 회차의 Indeed 실패는 반복 방문으로 Cloudflare 확인 화면이 떠서입니다. 포커스 전환 수(6~13)는 믿을 수 없습니다: bench/fgwatch.ps1이 전면 창의 제목만 바뀌어도 1회로 세고, 측정 중 사용자가 다른 앱을 쓰고 있었습니다(탐색기·사진·다른 크롬 창이 기록됨). 다만 전체 벤치마크 중 몇 번, 사이트 단계에서 생긴 빈 크롬 창("제목 없음")이 포커스를 가져갔다가 측정 뒤 사라졌고, 봇 차단 사이트만 따로 열어서는 재현되지 않았습니다. 이번 속도 변경은 창을 다루지 않으므로 이와 무관합니다.
- 포커스 측정 수정(2026-12-15): bench/fgwatch.ps1은 이제 창 제목 대신 전면 창의 핸들과 프로세스 이름만 기록해, 같은 창의 제목 변경은 세지 않습니다. 결과의 focus는 { switches, transient }입니다. switches는 전면 창이 바뀐 횟수(사용자가 다른 앱을 쓴 것 포함), transient는 그중 측정 중에 생겼다가 정리 뒤 사라진 창으로 바뀐 횟수(도구가 만든 창이 포커스를 가져간 경우)이며, bench/fgalive.ps1로 창이 남아 있는지 확인합니다. 고친 뒤 3회(results/2026-12-15T11-01 ~ 11-04): 폼 입력 123·119·123ms, 정확도 6/6, 로그인 3/3, 봇 차단 사이트 5/5, 자동화 감지 31/0, transient 0·0·0, switches 6·0·0(첫 회차는 측정 시작 무렵 사용자의 창 전환). 앞서 본 빈 크롬 창은 다시 나타나지 않았습니다.
- 0.20.1 릴리스와 다섯 도구 재측정(2026-12-15): 다섯 도구를 같은 세션에서 다시 쟀습니다(results/2026-12-15T11-19-28-741Z.json). bench/REPORT.md·REPORT.ko.md·report.html·이미지 3장·README 4개 언어판의 숫자를 이 측정으로 바꿨고, 이전 측정(09-12-23)은 원자료 표에 남겼습니다. 바뀐 점: ego·Aside도 봇 차단 5/5(G2 통과), Aside는 크롬에서 복사한 X·Gmail 로그인이 만료돼 로그인 1/3·X 피드 실패, iframe 실패로 정확도 6/7, Reddit 댓글 37/94. Nabitab의 Reddit 스냅샷은 Reddit 화면이 바뀌어 1,147자에서 2,166자로 늘었지만 여전히 가장 작습니다. 폼 입력은 Nabitab 126ms가 1위(agent-browser 155ms)이고, 프로그램 시작이 느린 날이라 모든 도구 시간이 늘었습니다. 포커스 뺏김(transient)은 Nabitab 0, agent-browser 2, ego 1. 그림은 Nabitab 상태 표시를 페이지 스타일로 숨기고 CDP Page.captureScreenshot(scale 1.5)로 찍었습니다(shot 명령은 배율 1로 찍음). v0.20.1 릴리스에 nabitab.exe·확장 zip(key 포함)·SHA256SUMS.txt를 올렸고, GitHub Actions가 nabitab-macos·.sha256을 붙였습니다.
- 0.20.2 릴리스(2026-12-15): 사이드 채팅의 마크다운 표 표시(ui/src/sidepanel.tsx의 Markdown, chat.css의 .md-table), 확장을 다시 불러온 뒤 열려 있던 페이지에 남은 상태 표시가 끌기·초기화·버튼 때 "Extension context invalidated"를 던지던 문제(overlay.js의 ext 래퍼: 이 오류는 동기적으로 던져져 .catch로 못 잡음). LICENSE 끝에 붙어 있던 제3자 안내 두 줄 때문에 GitHub가 라이선스를 Other로 인식해, 두 줄을 빼고 MIT 원문만 남겼습니다(안내는 README에 이미 있음). 저장소 이름은 잠시 teach97/Nabitab이었다가 다시 teach97/nabitab으로 돌아왔고, git remote도 소문자 주소입니다. 사이드 채팅 세션은 Claude 앱 목록에 나오지 않습니다: 앱은 자기가 만든 세션만 %LOCALAPPDATA%\Claude-Data\…\claude-code-sessions에 기록하고, 사이드 채팅은 그 기록이 없습니다(앱 세션 → 사이드 채팅 기록 방향만 됨).
- CLI·MCP 출력 4개 언어(2026-12-15, v0.20.3): 에이전트와 CLI에 돌려주는 결과·오류·도움말이 확장 설정의 화면 언어(빈 값이면 크롬 언어)를 따릅니다. 확장은 background.js의 T(ko, en, ja, zh)로 문구를 고르고(페이지 안에서 실행하는 함수에는 evalIn이 LANG과 T를 함께 실음), 연결할 때 hello에 lang을 실어 호스트가 ~/.nabitab/lang에 적습니다. Rust 쪽은 src/i18n.rs의 t! 매크로와 src/usage/{ko,en,ja,zh}.txt(도움말)이고, 호스트가 아닌 CLI·MCP는 그 파일을 매번 읽어 언어를 바꾸면 바로 따라갑니다. NABITAB_LANG은 CLI·MCP가 직접 쓰는 문구에만 적용되고 브라우저가 돌려주는 결과는 확장 설정을 따릅니다. MCP 도구 설명과 서버 안내는 영어 하나입니다. type·paste의 "가려진 위치" 경고는 문구 속 한국어 단어 대신 클릭 때 남긴 표시(st(tabId).covered)로, wait의 선택자 오류 구분은 오류 문구 대신 `Error: ` 접두어로 판단합니다. 주의: refreshLang은 시작하자마자 connect()가 부르므로 함수 선언으로 두고 첫 await 뒤에 settings를 읽습니다(const로 두면 서비스 워커가 시작 중에 멈춰 호스트 연결이 안 됨). 확인: 한국어는 실제 크롬 스모크 테스트 모두 통과, 영어·일본어·중국어는 가짜 chrome API로 background.js를 불러 확인했습니다(에이전트는 설정 화면을 바꿀 수 없어 실제 크롬에서 다른 언어로 바꿔 보지는 않음). 사이트 첫 문구를 "Claude Code, Codex, Antigravity 등 다양한 에이전트를 연결하세요"(4개 언어)로 바꾸고, 첫 화면 빛 번짐 위쪽이 경계에서 잘리던 것을 mask로 부드럽게 사라지게 했습니다.
- 0.20.3 릴리스(2026-12-15): CLI·MCP 출력 4개 언어를 담아 게시했습니다. 파일은 nabitab.exe, nabitab-extension.zip, SHA256SUMS.txt이고 Mac 파일 두 개는 GitHub Actions가 붙였습니다(실행 49554241078 성공).
- 0.20.3 다섯 도구 재측정(2026-12-15): 다섯 도구를 같은 세션에서 다시 쟀습니다(results/2026-12-15T14-35-03-361Z.json). bench/REPORT.md·REPORT.ko.md·report.html·이미지 3장·README 4개 언어판의 숫자를 이 측정으로 바꿨고, 이전 측정(11-19-28)은 원자료 표에 남겼습니다. Nabitab은 16/16·작업 시간 4.21초(첫 실행 122ms, 폼 입력 117ms, 스크롤 1,397ms, X 피드 1.07초)이고, Reddit 기본 스냅샷은 1,147자(ego 6,281자, Aside 14,020자)입니다. G2가 ego·Aside도 통과해 둘 다 봇 차단 5/5였고, Aside는 Reddit 댓글 94개를 모두 읽었습니다(2,345ms로 Nabitab 2,576ms보다 231ms 빠름). 종합은 ego 15/16·8.28초, Aside 13/16·51.25초, Playwright 10/16·7.43초, agent-browser 8/16·4.39초이며, 포커스 뺏김(transient)은 다섯 도구 모두 0이었습니다. 그림은 report.html의 #table·#chart·#features를 headless Chromium(Playwright-core)으로 1.5배 크기로 찍었고, 종합 그래프 가로 눈금은 Aside 51.25초에 맞춰 60초까지 늘렸습니다.
- 사이트 어두운 테마(2026-12-15): 운영체제가 어두운 모드면 site/styles.css의 @media (prefers-color-scheme: dark) 블록(시안 B 잉크 블랙: 바탕 #060708, 카드 #121419)이 적용되고, 밝은 모드는 기존 그대로입니다. index.html·privacy.html에 color-scheme 메타를 넣었습니다. 나비 효과(neon.js)는 원래 어두운 바탕용 합성이라 그대로 보입니다. 확인은 형님 크롬의 Nabitab 창에서 CDP Emulation.setEmulatedMedia로 했습니다. 형님 크롬에는 Dark Reader가 켜져 있어 밝은 모드에서도 사이트를 어둡게 바꿉니다(사이트 문제 아님). 시안 A·C와 캡처 서버는 스크래치 폴더에만 두었습니다.
- 사이트 제목 흐림 효과(2026-12-15): React Bits의 Blur Text를 React 없이 옮겨(site/app.js의 blurText, styles.css의 .bt·blur-in) data-blur가 붙은 첫 화면 제목과 구역 제목 5개에 넣었습니다. 단어마다 흐림 10px·투명·위 50px에서 0.2초 간격으로 0.7초 동안 또렷해지고, 화면에 들어올 때 한 번 재생합니다(언어를 바꾸면 다시 재생). 이 제목들의 기존 .reveal은 뺐고, 움직임 줄이기 설정에서는 효과 없이 보입니다. 첫 화면 제목은 4개 언어 모두 끝 마침표를 뺐습니다.
- 사이트 패널 스크린샷·데모 창(2026-12-15): 기능 구역의 패널 스크린샷을 언어마다 따로 찍어 site/img/panel-{en,ko,ja,zh}.png로 두고, applyLang이 data-lang-src로 바꿔 끼웁니다(예전 panel.png는 영어·v0.18.0이라 삭제). 실제 확장 UI(overlay.js, ui/panel.js)를 가짜 chrome API와 언어별 견본 문서·데이터로 띄우는 스텁 서버(스크래치 폴더 storeshots/serve2.mjs, ?lang=)로 형님 크롬의 Nabitab 창에서 Emulation.setDeviceMetricsOverride 1280×800으로 찍었습니다. 견본 페이지에는 translate="no"를 넣어야 크롬 번역이 끼어들지 않습니다. 데모 창은 밝은 테마에서는 글자색 변수를 밝은 값으로 고정하고, 어두운 테마에서는 어두운 브라우저 창(#1b1c1f)으로 보입니다.
- 일본어·중국어 글꼴(2026-12-15): Pretendard에는 한국식 한자 435자만 있어 일본어·중국어 문장에서 글꼴이 섞였습니다. 사이트는 Pretendard JP(jsDelivr)와 Noto Sans SC(Google Fonts)를 불러와 html:lang(ja)·lang(zh-CN)으로 고릅니다. 확장 UI는 글꼴 파일이 너무 커서(Pretendard JP 패키지 약 190MB) 시스템 글꼴(Yu Gothic UI·Meiryo, Microsoft YaHei UI·PingFang SC)을 씁니다. 패널은 .stage에 lang을 달고, 상태 표시는 .wrap에 lang을 답니다. 일본어·중국어 스크린샷도 다시 찍었습니다.
- "사용 중" 표시(2026-12-15): 작업 공간 목록과 상태 표시가 에이전트가 쉬고 있어도 늘 "에이전트 사용 중"이었습니다. 명령이 돌고 있거나 마지막 명령 뒤 30초 안이면 "사용 중", 그보다 오래 쉬면 "에이전트 대기 중"으로 바꿨습니다(패널은 lastUsed, 상태 표시는 busy가 꺼진 뒤 30초 타이머).
- macOS 안내(2026-12-15): README 4개 언어판에 macOS 배지, 요구 사항(Windows 10·11 또는 macOS 베타), 세션 토큰 경로를 넣었습니다. 사이트는 설치 명령 아래에 Windows/macOS 스위치를 두고 접속 기기로 처음 값을 고릅니다. 확장 패널의 도우미 설치 안내도 Mac에서는 curl 명령과 "터미널"로 보입니다. 에이전트 설치 프롬프트(사이트·README·패널)의 2단계에 macOS 명령을 함께 적었습니다.
- 패널 Nabitab 버튼(2026-12-15): 일하는 동안 흔들리던 나비 애니메이션을 없애고, 누르면 소개 사이트(SITE_URL, nabitab.set-up.cloud)를 새 탭으로 엽니다.
- 회차 비교 정정(2026-12-16): bench/compare.html의 포커스 문장이 틀려 있었습니다(이전 회차 agent-browser 2회·ego 1회를 0회로 적음). "작업 시간"은 Reddit을 읽은 도구만 더해 차단된 도구가 짧아 보였으므로, 다섯 도구가 모두 끝낸 작업(첫 실행+폼 입력+무한 스크롤)만 더한 "공통 작업 시간"으로 바꿨습니다. 한 번씩 잰 시간·글자 수 차이는 색으로 판정하지 않고, 개수(통과·댓글) 변화만 색으로 표시합니다. REPORT 두 판에는 측정 당시 확장이 미배포 UI 변경(05e1302)을 담고 있었다는 점, Aside 첫 실행은 두 회차 모두 브라우저 시작을 포함했다는 점, Reddit 읽기 231ms 차이는 회차 간 편차 안이라는 점을 적었습니다.
- 결과 표 디자인·사이트 기능 카드(2026-12-16): bench/report.html의 #table을 검은 바탕 표로 바꿨습니다. 칸마다 값과 기울인 보조 값 두 줄이고, 1위 칸은 Nabitab이면 파랑(#1b3d78), 다른 도구면 회색(#333)으로 채우며, 결과가 같으면 같은 1위 칸을 모두 채웁니다(봇 차단·Reddit·정확도). 이미지는 Nabitab 창에서 deviceScaleFactor 1.5로 #table만 찍었습니다. 사이트 기능 구역에 사이드 패널 채팅, 누르기 전에 물어보기, 여러 에이전트를 동시에 카드 3개를 4개 언어로 넣어 3×3이 되게 했습니다(README는 이미 사이드 채팅·우클릭 전달을 4개 언어로 소개함).
- 데모 영상(2026-12-16): 4개 언어 데모를 녹화해 README 맨 위(assets/demo/demo-{lang}.webp, 약 5MB)와 사이트 #film 구역(site/video/demo-{lang}.mp4, 사이트 언어에 따라 바뀜)에 넣었습니다. 장면은 에이전트가 전용 창에서 문의 양식을 채우고 사용자가 정지로 넘겨받는 것, 이어서 툴바 패널의 채팅 버튼으로 사이드 채팅을 열어 OpenAI 글을 요약하는 것입니다. 녹화는 형님 크롬이 아닌 정식 Chrome + 빈 임시 프로필(디버깅 파이프의 Extensions.loadUnpacked로 확장을 올림)에서 하고, 창 하나만 Windows Graphics Capture(ffmpeg gfxcapture, hwnd 지정)로 찍었습니다. 사이드 채팅의 Claude Code는 녹화 때만 PATH 앞의 래퍼로 --safe-mode --setting-sources project,local을 붙여 개인 설정(한국어 고정, 호칭)을 뺐습니다. 스크립트는 세션 임시 폴더에만 있으며 다시 녹화하려면 다시 만들어야 합니다. 녹화 중 찾은 버그 2개를 고쳤습니다: 새 페이지의 상태 표시가 직전 명령을 몰라 잠깐 "대기 중"으로 보이던 것(uiState에 since를 보내 overlay가 이어 감), 사이드 채팅 마크다운 블록 key가 끝 줄 번호라 스트리밍 중 목록과 다음 문단의 key가 겹쳐 목록이 두 번 그려지던 것(시작 줄 번호로 바꿈). 툴바 패널의 채팅 버튼이 실제로 사이드 패널을 여는 것도 이 녹화에서 확인했습니다. 화면 위 "디버깅을 시작함" 안내 줄은 실제 동작이라 그대로 두었습니다. (같은 날 사용자 요청으로 README와 사이트에서 데모 영상을 지웠습니다. assets/demo, site/video 삭제.)
- 사이트 기능 슬라이드·기능 비교표·패널 크기 조절(2026-12-16): 사이트 기능 구역의 카드 9장과 패널 스크린샷을 하나의 슬라이드(site/index.html의 [data-show])로 합쳤습니다. 카드 한 장마다 그 내용에 맞는 화면(site/img/slides/{장면}-{lang}.webp, 9장면×4개 언어)이 같이 넘어가며, 위의 칩·화살표·스와이프·키보드로 넘깁니다. 장면 이미지는 데모 녹화 원본에서 뽑은 것(agent, window, stop, chat)과 웹스토어 스크린샷용 가짜 API 서버로 찍은 것(agents, sent, approve, panel, log)입니다. 벤치마크 구역에 기능 비교표(벤치마크 보고서와 같은 내용, 4개 언어)를 HTML로 넣었고, 좁은 화면에서는 항목 열이 고정됩니다. 미지원 표시는 "–"에서 빨간 X로 바꿨고 bench/report.html과 README용 bench/benchmark-features.png도 같이 바꿨습니다. 어두운 모드가 단조롭지 않도록 how·features·bench·agents 구역 뒤에 흐린 네온 글자 별빛과 작은 네온 나비 두 마리를 넣었습니다(모바일·움직임 줄이기에서는 그리지 않음). 구역 여백은 120px에서 92px로, 첫 화면 아래 여백은 110px에서 44px로 줄였습니다. 확장: 툴바 패널 왼쪽 아래 모서리를 끌면 너비(320~720px)와 최대 높이가 바뀌고 chrome.storage.local의 panelSize에 남습니다(두 번 누르면 처음 크기). 사이드 채팅 모델 메뉴는 넓혀서 '매우 높음'이 한 줄로 보입니다. 확장 변경은 다음 릴리스에 들어갑니다.
- README 목차 정리(2026-12-16): 4개 언어판 모두 순서를 소개 → 빠른 시작 → 주요 기능 → 벤치마크(메모리, 명령 단위 벤치마크를 소제목으로 합침) → 다른 도구와 비교(이미지만, 같은 내용의 텍스트 표는 뺌) → 동작 방식 → 제약 → 문서(사이트 링크 추가) → 라이선스로 바꿨고, 언어 전환 줄 아래에 목차 줄을 넣었습니다. 문서 안 앵커 링크는 모두 실제 제목과 맞는지 검사했습니다.
- 피드백(2026-12-16): 툴바 패널과 설정 화면 아래쪽에 피드백 링크를 넣었습니다(GitHub·후원하기 옆). 서버가 없으므로 GitHub 이슈 양식(.github/ISSUE_TEMPLATE/feedback.yml: 종류, 내용, 환경)을 열고, 환경 칸에 확장·호스트 버전, OS, 크롬 버전, 화면 언어만 미리 채웁니다(ui/src/nav.ts feedbackUrl). 저장소에 feedback 라벨을 만들었습니다. 확장 변경은 다음 릴리스에 들어갑니다.
- 사이트 슬라이드 실제 화면 교체(2026-12-16): 기능 슬라이드 9장면 가운데 8장면(agents 제외)을 실제 사이트 화면으로 다시 만들었습니다(1600×1000 또는 그 이상, 16:10). agent는 X의 OpenAI 계정 화면(다른 계정 이름·사진은 흐리게, 한국어판은 번역문, 나머지는 영어 원문)에 실제 overlay.js 상태 표시를 언어별로 합성했습니다. X 화면 자체(메뉴 등)는 로그인 계정 설정을 따라 모든 언어에서 한국어입니다. window·stop·approve는 anthropic.com/claude 화면을 배경으로 실제 overlay.js 상태 표시(사용 중·사용자가 조작 중·승인 질문)를 크게 잘라 합성했습니다. sent·panel·chat·log는 1.5배 배율 시연용 크롬(임시 프로필, 언어별 --lang)에서 OpenAI GPT-6.3 Astra 글을 열고 실제로 찍었습니다: 크롬 고유 우클릭 메뉴와 Nabitab 하위 메뉴, 작업 공간 5개(research·github·news·docs·papers)가 사용 중인 툴바 패널, 사이드 채팅의 실제 Claude Code 요약 답변, 설정의 기록 화면입니다. 우클릭은 CDP로 페이지에만 보내고 메뉴 방향키는 메뉴 창에만 창 메시지로 보내 사용자 마우스·키보드를 쓰지 않았습니다. 강제 배율 크롬에서는 chrome.system.display의 bounds와 workArea 배율이 어긋나 다섯 번째 작업 공간 창(비켜 열기 160px)이 거부되어, 시연용으로만 서비스 워커에서 창을 직접 만들어 등록했습니다(일반 배율에서는 해당 없음). 캡처 스크립트는 세션 임시 폴더(scratchpad/slides2)에 있어 저장소에는 없습니다.
- 슬라이드 화질·대시보드 버튼(2026-12-16): ffmpeg의 libwebp는 `-quality`를 무시하고 기본값으로 아주 낮게 저장합니다. 품질은 `-q:v`(예: `-c:v libwebp -q:v 90`)로 줘야 합니다. 이 때문에 슬라이드가 장당 6~20KB로 뭉개져 있어서 원본에서 모두 다시 인코딩했습니다(장당 20~210KB, 4번 agents는 설정 페이지를 2배로 다시 찍음). 5번 우클릭 메뉴는 원본 크기 그대로 쓰고 확대하지 않으며, 창 뒤쪽 화면이 왼쪽에 11px 끼어 있어 x=12부터 자릅니다(1248×780). 2·3·7번 배경(anthropic.com/claude)의 영상 재생 아이콘은 옆의 빈 영역으로 덮었습니다. 툴바 패널: 크기 조절 손잡이의 표시(ㄴ자 선)를 없애고 기능과 커서만 남겼습니다. 패널 위쪽에 "대시보드" 버튼(채팅 옆)을 넣어 설정 페이지(ui/options.html, 기존 openSection API)를 엽니다. 그전에는 툴바 아이콘 우클릭 → 옵션으로만 들어갈 수 있었습니다. 설정 페이지 왼쪽 아래 링크(GitHub·후원하기·피드백)는 일본어·영어에서 두 줄로 꺾여, 여백·간격·글자 크기(11.5px)를 줄여 4개 언어 모두 한 줄에 들어가게 했습니다. 설정 페이지를 캡처할 때 창이 가려져 있으면 로고 글자 효과(DecryptedText)가 중간에 멈춘 채 찍히므로 `Emulation.setEmulatedMedia`로 prefers-reduced-motion을 켜고 찍습니다. 확장 변경은 다음 릴리스에 들어갑니다.
- 민감한 동작 설정·도움말(2026-12-16): 설정 > 안전의 '보내기·게시·결제 전에 묻기'(끔·SNS에서만·모든 사이트)를 '민감한 동작'(전부 허용 allow · 부분 허용 ask, 기본값 · 끔 block)으로 바꿨습니다. 민감한 버튼 판단은 그대로 RISKY(보내기·게시·제출·결제·삭제·팔로우·좋아요 등), 부분 허용은 그중 DANGER(결제·구매·주문·송금·이체·삭제·탈퇴, pay·buy·purchase·order·checkout·transfer·delete·remove)만 모든 사이트에서 묻고, 끔은 RISKY 클릭을 모두 거부합니다(다시 시도하지 말라는 오류). 예전 저장값은 settings()에서 off→allow, sns·all→ask로 옮깁니다. 설정 화면의 긴 설명은 짧은 설명만 남기고 나머지는 ? 도움말(sections.tsx의 Help: 마우스를 올린 동안에만 보이고, '이름: 설명' 형식의 줄은 이름을 굵게 해 줄마다 구분선으로 나눔)로 옮겼습니다(민감한 동작, 제어 복귀, 차단할 사이트, 동작 사이 간격). 동작 사이 간격 도움말에 '너무 빠르게 설정하면 사이트에서 봇으로 인지할 수 있습니다'를 넣었습니다. 검증: 실제 크롬에서 모드를 임시로 고정해 세 모드(전부 허용: 모두 눌림, 부분 허용: 보내기는 눌리고 결제하기는 승인 대기, 끔: 보내기·결제하기 거부)를 확인하고 되돌렸으며, 스모크 테스트를 통과했습니다. 툴바 패널(닫힌 Shadow DOM) 안의 ? 도움말은 자동화로 누를 수 없어 설정 페이지에서만 확인했습니다.
- 사이트 워드마크·구역 순서·반짝임(2026-12-16): 첫 화면 나비 위 빈자리에 Nabitab 워드마크(Bitcount Single, .wordmark)를 넣었습니다. 처음 한 번과 마우스를 올릴 때 영문·숫자가 왼쪽부터 해독되듯 바뀌고(app.js wordmark), 흰색·하늘색 빛이 천천히 지나갑니다(움직임 줄이기면 둘 다 끔). 벤치마크 구역을 세 단계 구역 바로 아래로 옮기고 상단 메뉴 순서도 사용 방법, 벤치마크, 기능으로 맞췄습니다. 구역 배경 반짝임은 밀도 0.035→0.05, 투명도 .5→.75(어두운 테마 1, 밝기 1.35배), 가림 범위를 넓혔습니다. 확인은 헤드리스 크로미움(GPU, 어두운 모드)으로 했습니다. 에이전트 창은 가려지면 WebGL이 멈춰 나비가 안 보입니다.
- 데모 구역 그라디언트(2026-12-16): 구역보다 큰 파란 원형 빛이 위아래에서 잘려 경계가 보이던 문제를 고쳤습니다. 형님이 준 Figma 파일(Dreamy Gradient Blur 복사본 KivXv2QXN0ilo5szdr9ZSF, 노드 1:33)의 값을 그대로 옮겼습니다: Eclipse 원 #FF7BCA→#FFC56F(46%) 흐림 100px, Planet 원 #F22FB0→투명 #F58A25 흐림 50px. 여기에 사이트의 파랑 원(#3468FF→#7061A3)을 하나 더 섞었습니다(index.html의 .demo-glow > .orbs > .orb 3개). .demo-glow의 가림(mask)으로 구역 위아래·좌우 끝에서 완전히 투명해져 잘리지 않고, 고운 입자(feTurbulence 노이즈)를 얹었습니다. 원들은 20초 주기로 천천히 움직이며 움직임 줄이기면 멈춥니다. 어두운 테마에서는 구역 바탕을 페이지 바탕과 같게 했습니다.
- 흐린 원 배경 통일(2026-12-16): 첫 화면과 설치 구역의 원형 빛(가장자리 고리가 보이던 .glow)을 데모와 같은 흐린 원 배경(.dream > .orbs > .orb o1~o3)으로 바꿨습니다. 첫 화면·설치는 파랑 계열, 데모는 Figma 분홍·살구에 파랑을 섞었습니다. 데모 위아래에 미세한 선이 보이던 원인은 가림(mask) 그라디언트의 꺾이는 지점이라, 가림을 여러 단계의 완만한 곡선(--fy, --fx)으로 바꿨습니다. 원 3개는 각각 21·26·31초 주기로 위치와 크기가 따로 바뀌며 떠다닙니다(drift-a~c, 움직임 줄이기면 멈춤). 밝은 테마에서는 나비 위 워드마크가 흰 바탕에 묻혀 파랑 그라디언트로, 어두운 테마는 흰색 그대로입니다. .demo·.install의 > * 규칙은 :not(.dream)로 좁혀 배경 층이 absolute를 유지합니다.
- 사이트 문의 보내기(2026-12-16): set-up.cloud의 문의 양식(이메일, 문의 내용 10~3000자, 숨은 website 칸, 개인정보 동의)을 같은 규칙과 문구로 설치 구역 아래 #contact에 넣었습니다(4개 언어, 안내와 힌트만 Nabitab에 맞게 고침). 보내는 곳은 set-up.cloud의 /api/inquiry이고, 그 API가 다른 사이트의 요청(CORS)을 허용하지 않아 site/vercel.json의 rewrites로 nabitab.set-up.cloud/api/inquiry를 그대로 전달합니다. 문의 내용 앞에 [Nabitab]을 붙여 보내 어느 사이트에서 왔는지 구분합니다. 개인정보 처리방침 링크는 set-up.cloud/privacy입니다. 배포 뒤 빈 요청으로 전달 경로만 확인했고(서버의 이메일 오류가 돌아옴), 실제 문의 접수는 형님 확인 전이라 보내지 않았습니다. 전달을 거치면 서버가 보는 접속 IP가 Vercel 쪽 주소일 수 있어, 도배 방지가 Nabitab 사이트 전체를 한 사람처럼 셀 수 있습니다.
- 웹스토어 게시 거부(2026-12-16): 크롬 웹스토어가 키워드 스팸(위반 참조 ID Yellow Argon)으로 거부했습니다. 설명 첫 줄의 에이전트 이름 나열(Claude Code, Codex, Gemini CLI, Antigravity, OpenCode, Cursor, VS Code)이 문제였습니다. 스토어 항목 ID는 hgkfdnhnmlhecnejdcbcmkpgolaklkif입니다. store/listing.md에서 이름 나열을 빼고 "MCP를 지원하는 AI 에이전트"로 바꿨으며, 맞지 않던 설치 안내(npx, Node.js)도 사이트의 한 줄 설치와 macOS(베타)로 고쳤습니다. 대시보드의 설명을 이 문구로 바꾸고 다시 제출해야 합니다. 제품 분류 문구는 "AI 에이전트용 브라우저 자동화 도구"(영어 A browser automation tool for AI agents)로 정했고, 스토어 요약(_locales의 description, 4개 언어)과 설명 첫 줄에 넣었습니다. 요약은 패키지(zip) 안에 있으므로 새 zip을 올려야 바뀝니다.
- 0.20.4 릴리스(2026-12-17): 0.20.3 이후 바뀐 확장(민감한 동작 3단계, ? 도움말, 패널 크기 조절·대시보드·피드백, 대기 중 표시, 글꼴, 스토어 요약)을 담아 버전을 올렸습니다. GitHub 릴리스와 웹스토어 재제출이 같은 0.20.4 패키지를 씁니다. 웹스토어 초안에 0.20.4 패키지를 올리고, 영어 설명 교체, 한국어 설명 추가, sidePanel 권한 사유 입력을 마친 뒤 심사에 다시 제출했습니다(상태: 검토 대기 중, 검토 통과 후 자동 게시 켜짐). 광범위한 호스트 권한 때문에 자세한 검토로 지연될 수 있다는 안내가 다시 나왔습니다. 일본어·중국어 설명은 비어 있어 영어 설명이 보입니다.
- 설정 접근·일반 탭 접근 옵션(2026-12-17, 다음 릴리스에 포함): 안전에 두 설정을 넣었습니다. **Nabitab 설정 접근**(ownPages: allow·ask·block, 기본 ask)은 에이전트가 패널·설정 화면(chrome-extension:// 우리 페이지)을 열거나 조작할 때 에이전트 창·패널·알림으로 허용·거부를 묻고, 허용하면 그 작업 공간에서 10분 동안 다시 묻지 않습니다(approveOwnPages, 승인 종류 settings). **일반 탭 접근**(userTabs: allow·block, 기본 allow)은 tabs가 사용자 탭도 보여 주고, 탭 번호를 지정한 명령이 그 탭을 앞으로 가져오지 않고 읽고 조작하게 합니다(userTab, resolveTab). use·close는 사용자 탭을 거부하고, 사용자 탭의 민감한 동작은 그 탭을 다룬 작업 공간의 창·패널에서 승인을 받습니다(userTabSpace). 세 모드와 차단을 실제 크롬에서 확인했고(시험 때만 기본값을 바꿨다가 되돌림), 스모크 테스트가 통과했습니다. **릴리스할 때 함께 고칠 것**: 웹스토어 설명(store/listing.md의 "내 탭은 건드리지 않습니다/읽을 수도 없습니다"), 개인정보처리방침(store/privacy-policy.md와 사이트의 개인정보 페이지: 사용자 탭을 읽지 않는다는 문장), 사이트 문구(site/app.js feat.2d·demo.sub)가 지금은 0.20.4 기준이라 사용자 탭 접근과 맞지 않습니다.
- 사이드 채팅 메뉴 넘침(2026-12-17): 오른쪽 버튼(승인)에서 연 메뉴가 왼쪽 정렬과 최소 너비 300px 때문에 패널 밖으로 나갔습니다. Menu가 열릴 때 offsetWidth로 오른쪽 끝을 재서 넘치면 그만큼 왼쪽으로 옮기고(여는 애니메이션의 scale 때문에 getBoundingClientRect 너비는 쓰지 않음), 메뉴 최대 너비를 화면 너비 - 16px로 묶었습니다.
- 사이드 채팅 현재 탭·이미지(2026-12-18): 공유 탭은 탭 번호(tab_id), 스크롤 위치, 보이는 영역의 글(visible_area), 본문(page_text)을 함께 보내고, 시스템 안내로 새 탭을 열지 말고 tab=tab_id로 그 탭을 보라고 합니다(일반 탭 접근 허용이 필요). 이미지 첨부는 + 메뉴·붙여넣기·끌어다 놓기로 5장, 장당 5MB까지이며, Claude Code는 --input-format stream-json 메시지로, Codex는 -i, OpenCode는 -f(채팅 폴더의 attach 임시 파일, 답이 끝나면 삭제)로 넘깁니다. 저장된 대화에는 이미지 대신 장수만 남깁니다. 이 작업 중 background.js가 사이드 채팅의 에이전트 선택(agent)을 호스트로 넘기지 않아 늘 Claude Code로 돌던 버그도 고쳤습니다. 확인: Claude Code·Codex가 빨간 이미지를 "빨강/Red"로 답함, OpenCode는 무료 사용량 한도로 답을 못 받아 -f 인자만 확인, 헤드리스에서 미리보기 2장과 보이는 영역 읽기(스크롤 2400px) 확인, 사용자 활성 탭 스크린샷 동작 확인. 실제 사이드 패널에서 끝까지 묻는 시험은 사용자가 패널을 열어야 해서 하지 못했습니다.
- 0.20.5 릴리스와 웹스토어 두 번째 재제출(2026-12-18): 두 번째 거부도 키워드 스팸(Yellow Argon)이었고, 이번에는 영어 설명의 버튼 이름 나열 "Send, Post, Pay, Delete, Follow and Like"가 문제였습니다. store/listing.md 영어·한국어 설명에서 버튼 이름 나열을 빼고(결제·삭제 전에 묻기, 설정 접근 옵션으로 표현), 일반 탭 접근과 사이드 채팅을 반영했습니다. 권한 사유(debugger, tabs, scripting)와 데이터 사용, 개인정보처리방침(store/privacy-policy.md, site/privacy.html, 수정일 12월 18일), 사이트 feat.2d·demo.sub도 "내 탭을 건드리지 않는다"는 문장을 고쳤습니다. GitHub 릴리스 v0.20.5(nabitab.exe, nabitab-extension.zip, SHA256SUMS.txt)를 게시하고, 스토어용 zip은 store/dist/nabitab-extension-0.20.5.zip(manifest key 제거)입니다. 대시보드에 0.20.5 zip을 올리고 영어·한국어 설명과 권한 사유 3개(debugger, tabs, scripting)를 바꾼 뒤, 자동 게시를 켠 채 제출해 상태가 "검토 대기 중"이 되었습니다(광범위한 호스트 권한 지연 안내가 다시 떴습니다). 프로젝트 폴더가 Desktop/project/tabhand에서 Desktop/project/Nabitab으로 바뀌어, 크롬(Profile 3)의 압축 해제 확장 경로가 예전 폴더를 가리킵니다. 이 상태에서 reload를 보내 확장 로드가 실패했으므로, chrome://extensions에서 새 경로(extension 폴더)로 다시 불러와야 합니다. 그 뒤 스모크 테스트를 다시 돌려야 합니다(0.20.5에서는 아직 못 돌림).
- 사이드 채팅 메뉴 바깥 클릭·새 안전 옵션 두 개(2026-12-19): 입력창(.cp)의 backdrop-filter 때문에 메뉴 뒤의 막이 입력창만 덮어, 대화 영역을 눌러도 모델 메뉴가 닫히지 않았습니다. 패널(.side) 전체를 덮는 막을 portal로 따로 두고, 메뉴가 열린 동안 입력창을 그 막 위로 올렸습니다(.side가 isolation: isolate라 body에 두면 메뉴까지 덮습니다). 설정 > 안전에 "열린 탭 먼저 쓰기"(preferUserTabs, 기본 꺼짐)와 "명령이 끝나면 바로 연결 끊기"(detachNow, 기본 꺼짐)를 넣었습니다. 앞의 것은 tabs 안내, 사이드 채팅 시스템 안내(userTabsFirst), open·go의 같은 주소 사용자 탭 재사용으로 동작하고, 뒤의 것은 디버거 분리 대기를 30초에서 0으로 줄입니다. 실제 크롬에서 확인: 열린 치지직 탭 주소로 open하면 새로 열지 않고 탭 번호를 돌려줌, 열리지 않은 example.com은 에이전트 창에서 열림, 켜면 text 직후 디버거 0개·끄면 2개 유지. 스모크 테스트 통과. 확장 경로가 Nabitab 폴더로 바뀌면서 확장 프로필 번호도 p4c49bc35에서 p17ddcdf0으로 바뀌었습니다.
- 0.20.6 릴리스와 로컬 정리(2026-12-19): GitHub 릴리스 v0.20.6(nabitab.exe, nabitab-extension.zip, SHA256SUMS.txt, Mac 파일은 Actions)을 게시했습니다. 스토어용 zip은 store/dist/nabitab-extension-0.20.6.zip이며, 웹스토어에는 아직 올리지 않았습니다(0.20.5가 검토 대기 중이고, 새 패키지를 올리면 그 검토가 취소됩니다). 사용자 승인을 받아 이전 스토어 zip 4개(0.18.0, 0.20.3, 0.20.4, 0.20.5), npm/의 0.18.0 tgz와 복사본 nabitab.exe, target/debug, target/aarch64-apple-darwin, ~/.nabitab의 nabitab.old-*.exe 2개, 옛 이름의 ~/.tabhand 폴더를 지웠습니다. 실행 파일의 버전은 exe 안의 문자열로는 확인되지 않으므로, MCP initialize 응답의 serverInfo.version으로 확인합니다.
- 저장소 후원 버튼(2026-12-21): .github/FUNDING.yml(ko_fi: setup_cloud)을 넣어 GitHub 저장소 화면에 Sponsor 버튼이 보이게 했고, README 4개 언어판의 배지 줄 끝에 Ko-fi 후원 배지(사이트·확장과 같은 https://ko-fi.com/setup_cloud)를 넣었습니다. 일본어판 README는 목차 줄이 파일 맨 위(배너 위)에 있어, 다른 언어판처럼 언어 선택 줄 아래로 옮겼습니다.
- 0.20.7 릴리스(2026-12-21): 빈 작업 공간 창 수정(539f162)과 업로드 파일 접근 안내를 담아 GitHub 릴리스 v0.20.7을 게시했습니다. 원인 확인: 사용자 크롬은 웹스토어판 0.20.5(개발용 확장은 꺼짐)라 Codex 앱의 MCP 서버가 tabs만 불러도 about:blank 창이 생겼고, MCP 서버가 앱이 켜진 내내 살아 있어 창이 남았습니다. 실제 창 확인: 헤드리스 Chromium은 chrome.windows.create에서 브라우저가 꺼지므로(기존 경로도 같음), 서브 모니터에 띄운 Chromium(개발용 확장 0.20.7)에서 tabs·status 뒤 창 0개, open은 빈 탭 없이 주소로 바로 창 생성, go도 정상임을 확인했습니다. 웹스토어용 zip은 store/dist/nabitab-extension-0.20.7.zip이며, 검토 중인 0.20.6이 승인된 뒤에 올립니다(지금 올리면 0.20.6 검토가 취소됩니다).
- 0.20.7 웹스토어 제출과 로컬 정리(2026-12-21): 0.20.6이 승인되어 공개된 것을 확인한 뒤, store/dist/nabitab-extension-0.20.7.zip을 올리고 자동 게시를 켠 채 제출해 "검토 대기 중"이 되었습니다(설명·권한 사유는 0.20.5 때 고친 그대로). 사용자 승인을 받아 store/dist의 0.20.6 zip, ~/.nabitab의 nabitab.old-*.exe, ~/.nabitab/shots의 12월 15일 스크린샷 6장, 어디에도 연결되지 않은 bench/benchmark-compare.png를 지우고 git gc로 저장소를 압축했습니다. 저장소의 나머지 파일(사이트 슬라이드는 app.js가 언어별로 바꿔 씀, store/images는 listing.md가 가리킴, bench 스크립트·결과)은 모두 쓰이고 있습니다.
- 정지 버튼이 안 눌리던 문제(2026-12-21, 0.20.8에 포함): 마우스 명령(click 등)은 명령이 시작될 때부터 끝날 때까지 상태 표시를 클릭 통과(.input) 상태로 두어, 대상을 찾으며 기다리는 동안(최대 5초씩) 사용자가 정지를 누를 수 없었습니다. 이제 send()가 Input.dispatchMouseEvent·DragEvent·TouchEvent를 보내기 직전에만 그 탭을 통과 상태로 바꾸고(inputGate), 마우스 명령이 모두 끝나면 되돌립니다. 확인(서브 모니터의 시험 Chromium, 개발용 확장): 없는 대상을 8초 기다리는 click 도중 정지 버튼을 누르면 작업 공간이 "사용자가 멈춤"이 됨, 에이전트가 정지 버튼 좌표를 click해도 멈추지 않고 통과함. 수정 전 코드와의 비교 시험은 재로드 뒤 프로필 재연결이 늦어 하지 못했고, 사용자의 웹스토어판 0.20.7에서 에임 테스트 중 정지가 안 눌린 것이 같은 증상입니다. 함께 확인한 한계: Human Benchmark 에임 테스트의 타깃([data-aim-target])은 크기가 0인 상자라 선택자 검색(shown)에서 빠져 click이 "찾지 못했습니다"로 실패합니다(아직 고치지 않음).
- 0.20.8 릴리스(2026-12-21): 정지 버튼 수정(b9cae9c), 앱 안 피드백과 GitHub 이슈 버튼(fa4de43, 8686b61), 기록 화면 정리, 흰 배경 패널 가독성을 담아 GitHub 릴리스 v0.20.8을 게시했습니다(nabitab.exe, 키 포함 nabitab-extension.zip, SHA256SUMS.txt, GitHub Actions가 붙인 Mac 파일). 호스트를 0.20.8로 설치했고(MCP initialize가 0.20.8 보고), 서브 모니터의 시험 Chromium에 개발용 확장 0.20.8을 넣어 돌린 스모크 테스트는 75개 모두 통과했습니다. 웹스토어용 zip(키 제거)은 store/dist/nabitab-extension-0.20.8.zip입니다. 같은 날 웹스토어에 0.20.8 zip을 올리고, 개인정보 보호 탭의 수집 데이터에 개인 식별 정보(이메일), 개인적인 커뮤니케이션(피드백 내용), 웹 기록(첨부 기록의 사이트·시각)을 추가로 체크해(웹사이트 콘텐츠는 그대로, 위치·사용자 활동은 체크하지 않음. 문의 서버가 남기는 IP 해시는 위치로 보지 않았습니다) 자동 게시를 켠 채 제출했고, 상태가 "검토 대기 중"이 되었습니다.
- GitHub Sponsors(2026-12-21): https://github.com/sponsors/teach97 프로필이 승인되어 공개되었습니다. 후원 단계는 월 $5(후원자 배지), 월 $25(README에 이름·로고), 월 $100(사이트에 이름·로고), 1회 $10(X에서 감사 언급)입니다. 월 $25·$100 후원자가 생기면 README나 사이트에 이름·로고를 넣어야 합니다. 활성 Stripe Connect 계정은 한국(KR, KRW, 인증 완료)입니다. 처음 만든 미국 계정 두 개는 비활성으로 남아 있습니다. .github/FUNDING.yml에 github: teach97을 추가해 저장소에도 Sponsor 버튼이 나옵니다.
- glama 등록과 검사(2026-12-21): awesome-mcp-servers(punkpeye) PR(#24060)은 glama.ai 등록, glama 검사(리눅스 컨테이너에서 MCP 서버가 시작되고 도구 목록에 응답) 통과, 점수 배지를 요구합니다. `cargo check --target x86_64-unknown-linux-gnu`가 코드 수정 없이 통과했고, 크롬 연결이 없어도 `nabitab mcp`가 도구 31개를 돌려줍니다. glama는 저장소의 Dockerfile을 쓰지 않고 관리 화면(https://glama.ai/mcp/servers/teach97/nabitab/admin/dockerfile)의 양식으로 빌드합니다. 넣은 값: 기본 이미지 debian:trixie-slim, 빌드 단계 ["apt-get update && apt-get install -y --no-install-recommends build-essential procps", "curl -sSf https://sh.rustup.rs | sh -s -- -y --profile minimal", "$HOME/.cargo/bin/cargo build --release"], 실행 인자 ["/app/target/release/nabitab", "mcp"]. Build & Release 검사가 성공했고(1분 27초) 배지는 B 등급입니다. README 배지 줄과 PR 목록 줄에 glama 배지를 넣었습니다. 리눅스는 지원 플랫폼이 아니며 이 빌드는 검사용입니다. README의 "MCP 29 tools" 배지는 실제 도구 수(31개)와 다릅니다.
- 사이트 언어별 주소와 검색 제목(2026-12-21, 배포함): 검색 결과 제목을 "Nabitab — 가장 빠르고 정확한 AI 에이전트 브라우저 유즈 툴"과 그 영어·일본어·중국어판으로 바꿨습니다. 영어 제목·설명은 index.html에, 한국어·일본어·중국어는 app.js의 HEAD 표에 있고 applyLang이 document.title과 meta description을 바꿉니다. /ko·/ja·/zh 주소를 새로 두어(vercel.json rewrites, cleanUrls 때문에 목적지는 "/"여야 합니다) 그 주소에서는 저장된 언어와 관계없이 해당 언어로 보입니다. index.html에 hreflang(en, ko, ja, zh, x-default)을 넣었고 sitemap.xml에 네 주소와 서로의 대체 주소를 적었습니다. 깨끗한 헤드리스 Chromium에서 네 주소의 html lang과 제목을 확인했습니다. 형님 크롬은 자동 번역이 켜져 있어 /ja·/zh 탭 제목이 한국어로 보일 수 있으니 확인할 때 주의하십시오.
- 사이트 검색 색인 준비(2026-12-21, 배포함): 구글에서 `site:nabitab.set-up.cloud` 결과가 없어(사이트 미색인, "nabitab" 검색은 웹스토어 영어·한국어 페이지와 디시 글만 나옴) site/robots.txt(전체 허용, /api/ 제외, 사이트맵 주소)와 site/sitemap.xml(/, /privacy)을 추가하고 `vercel deploy --prod`로 배포했습니다. 실제 주소에서 두 파일이 200으로 열리는 것을 확인했습니다. 남은 일: 형님이 구글 서치 콘솔에 사이트를 등록(소유 확인)하고 사이트맵 제출·색인 요청을 해야 합니다.
- 0.20.9 릴리스(2026-12-21): 창 표시 닫기(✕)와 우클릭 전달로 다시 연결(821ad7d)을 담아 GitHub 릴리스 v0.20.9를 게시했습니다(nabitab.exe, 키 포함 nabitab-extension.zip, SHA256SUMS.txt. Mac 파일은 GitHub Actions가 붙입니다). 호스트를 0.20.9로 설치했고(MCP initialize가 0.20.9 보고), 새 프로필의 시험 Chromium(개발용 확장 0.20.9)에서 스모크 테스트 75개가 모두 통과했습니다. 웹스토어: 0.20.8이 승인되어 공개된 것을 확인한 뒤 store/dist/nabitab-extension-0.20.9.zip(키 제거)을 올려 자동 게시를 켠 채 제출했고 상태가 "검토 대기 중"입니다. 권한과 개인정보 보호 관행은 0.20.8과 같습니다. 대시보드는 게시자 "TEACH" 아래에 있습니다(https://chrome.google.com/webstore/devconsole/33742b6a-700b-46ac-a4ad-6ad175055ed3). 대시보드가 다른 게시자로 열리면 상단 게시자 메뉴에서 TEACH를 고르십시오. 제출 버튼은 패키지 화면이 아니라 스토어 등록정보 화면(/edit) 머리글에 있습니다.
- 창 표시 닫기(✕)와 우클릭 전달로 다시 연결(2026-12-21, 0.20.9에 포함): 사용자가 조작 중일 때(정지·handoff 뒤) 상태 표시에 ✕ 버튼이 나타납니다. 누르면 overlay.js가 'end'를 보내고, background.js의 detachSpace가 작업 공간을 지우고(창 id → 이름을 detached에 기억, storage.session에 저장) 탭마다 표시를 숨기고, 디버거를 떼고 onDetached로 기록을 지우고, 음소거를 풉니다. 창과 탭은 닫지 않습니다. 그 창에서 우클릭 "Nabitab 에이전트에게 전달하기"를 누르면 reattachSpace가 같은 이름의 작업 공간으로 다시 붙이고(음소거, 표시 다시 보이기), 그사이 에이전트가 같은 이름으로 새 창을 열었으면 붙이지 않습니다. 확인(서브 모니터의 시험 Chromium, 새 프로필, 개발용 확장): 닫힌 Shadow DOM 안 ✕를 실제 마우스 이벤트로 눌러 작업 공간이 사라지고 탭은 남음, 표시가 display:none, 서비스 워커에서 reattachSpace를 불러 작업 공간이 돌아오고 표시가 다시 보이며 eval이 동작함. 우클릭 메뉴 자체를 누르는 것은 OS 입력이 필요해 시험하지 않았습니다(onClicked 첫 줄에서 reattachSpace를 부릅니다). 스모크 테스트는 두 번 돌려 두 번째가 모두 통과했고, 첫 번째의 "key down 수정 키 유지" 1건 실패는 같은 코드로 다시 통과했습니다. 시험 중 알게 된 점: 같은 시험 프로필로 브라우저를 다시 띄우면 확장 서비스 워커가 예전 코드로 남을 수 있어, 코드 변경 뒤에는 새 프로필로 시험해야 합니다. 문서: docs/reference(.ko).md "창 연결 끊기".
- 사이트 설치 스위치(2026-12-21, 배포함): 히어로와 아래 설치 영역의 운영체제 스위치 맨 앞에 "프롬프트"를 넣고 기본으로 골랐습니다. 프롬프트를 고르면 설치 상자에 "AI 에이전트에게 붙여 넣을 설치 프롬프트"(4개 언어)가 보이고 복사하면 영어 설치 프롬프트 전체(AGENT_INSTALL_PROMPT, 두 운영체제 명령 포함)가 복사됩니다. Windows·macOS를 고르면 예전처럼 명령이 보입니다. 설치 영역에 따로 있던 "에이전트에게 맡기기" 버튼은 스위치로 옮겨 없앴고, 그 아래 안내 문구는 프롬프트를 골랐을 때만 보입니다. "사용 방법" 2단계 문구의 명령은 접속한 기기의 운영체제 기준입니다.
- 앱 안 피드백·기록 메뉴 정리·패널 가독성(2026-12-21, 0.20.8에 포함):
  - 피드백: 패널과 설정 페이지 아래쪽 "피드백" 링크가 GitHub 이슈 대신 앱 안 피드백 화면(섹션 id `feedback`, 메뉴 목록에는 없음, `nav.ts`의 `FEEDBACK`·`ALL_SECTIONS`)을 엽니다. 이메일(필수), 내용(10자 이상), 개인정보 동의(필수), 최근 동작 기록 첨부(선택, 기본 꺼짐), 보낼 내용 미리 보기가 있습니다. 보내기 옆 "GitHub 이슈로 남기기" 버튼은 예전처럼 환경 칸이 채워진 이슈 양식(`nav.ts`의 `issueUrl`)을 엽니다. 내용 뒤에 환경 한 줄(확장·호스트 버전, OS, 크롬 버전, 화면 언어)이 붙고, 기록은 시각·명령·사이트·결과·오류만 남은 글자 수만큼 붙습니다(명령에 넘긴 값은 넣지 않음). 전체가 3,000자(서버 제한, `[Nabitab] ` 머리말 포함) 안에 들어가게 계산합니다.
  - 전송: 패널은 웹페이지 안에서 돌아 그 페이지의 보안 정책을 받으므로, 백그라운드의 `API.sendFeedback`이 `https://nabitab.set-up.cloud/api/inquiry`(사이트 vercel.json에서 set-up.cloud로 전달, 사이트의 문의 양식과 같은 곳)로 보냅니다. 서버는 잘못된 칸을 `{ error, field }`(email·message·consent)로 돌려주고 내용은 3,000자까지 받습니다(잘못된 값으로만 확인, 실제 피드백은 아직 보내 보지 않음).
  - 기록 메뉴 삭제: 설정의 "기록" 화면(표, JSON 내보내기)을 없앴습니다. 기록 켜기/끄기와 "동작 기록 지우기"는 일반 메뉴로 옮겼습니다. 기록 자체는 계속 남아 피드백 첨부에 쓰입니다.
  - 패널 가독성: 흰 페이지 위에서 패널이 회색으로 비쳐 글자가 흐리던 문제로, `panel.css`의 `.glass` 배경을 rgba(32,34,39,.58)에서 rgba(22,24,28,.88)로 진하게 했습니다.
  - 문서: README 4개 언어의 패널 설명, docs/reference(.ko).md 설정 표(기록 행 삭제, 일반·피드백 행), 개인정보처리방침(store/privacy-policy.md, site/privacy.html: 피드백 전송 항목 추가, 수정일 12월 21일), store/listing.md 데이터 사용 설명.
  - 남은 일: 다음 웹스토어 제출 때 대시보드의 개인정보 보호 관행에서 수집 데이터(이메일 등 개인 식별 정보, 사용자가 보낸 내용, 첨부 시 사이트 도메인)를 피드백 전송에 맞게 고쳐야 합니다. 2026-12-21 12:27에 개발용 확장의 피드백 화면으로 시험 피드백 한 통(답장 주소 nabitab-test@example.com, 시험용 기록 2개 첨부)을 실제로 보냈고, 서버가 접수 성공으로 답해 화면에 "보냈습니다"가 떴습니다. 사용자 Gmail에는 접수 알림 메일이 오지 않았으므로, set-up.cloud 문의가 어디에 쌓이는지(관리 화면이나 다른 메일)에서 도착을 확인해야 합니다.
  - 확인: 서브 모니터의 시험 Chromium(개발용 확장)에서 흰 페이지 위 패널, 피드백 화면(빈 값 오류 3개와 고친 칸의 오류 즉시 지움, 기록 첨부 미리 보기), 설정 페이지의 피드백·일반 화면, 지우기 버튼(기록 2개에서 0개), 백그라운드 전송 경로(잘못된 이메일에 서버가 email 오류 반환)를 확인했습니다. 개발용 확장으로 돌린 스모크 테스트는 75개 모두 통과했습니다. 사용자 크롬의 웹스토어판 0.20.7로 돌렸을 때는 Shadow DOM·다른 사이트 iframe 입력부터 연쇄로 실패했는데, 이번 변경이 들어 있지 않은 판이라 원인은 확인하지 못했습니다.
- 웹스토어 공개와 링크 연결(2026-12-20): 0.20.5가 공개되었습니다(https://chromewebstore.google.com/detail/hgkfdnhnmlhecnejdcbcmkpgolaklkif). README 4개 언어의 설치 안내에서 "심사 중" 문장을 빼고 웹스토어 배지를 넣었으며, site/app.js의 STORE_URL을 채웠습니다(사이트는 다시 배포해야 반영됩니다). site/install.ps1·install.sh의 storeUrl은 아직 비워 두었습니다(채우면 확장 압축 해제 대신 스토어 페이지를 엽니다). 스토어 이미지: 새 배너로 1280×800 첫 스크린샷(store/images/screenshot-0-banner.png)과 440×280 홍보 타일(promo-small.png)을 만들었습니다. 등록 정보 설명은 영어·한국어 두 가지이고, 일본어·중국어 사용자에게는 영어 설명과 각 언어 요약(_locales)이 보입니다.
- 0.20.6 웹스토어 제출과 사이트 재배포(2026-12-20): 사이트를 `vercel deploy --prod`로 다시 배포해 설치 버튼(Chrome에 추가 3곳)이 웹스토어 항목으로 연결됩니다. 웹스토어 대시보드(ego lite 사용, Nabitab·Claude in Chrome 같은 확장은 웹스토어 페이지를 조작할 수 없음)에 store/dist/nabitab-extension-0.20.6.zip을 올리고, 전 언어 공통 스크린샷 맨 앞에 screenshot-0-banner.png를 넣고(기존 4장은 그대로 뒤에 둠), 작은 홍보 타일을 promo-small.png로 바꿨습니다. 설명은 어떤 언어도 바꾸지 않았습니다(영어·한국어가 store/listing.md와 같음을 확인). 자동 게시를 켠 채 제출해 상태가 "검토 대기 중"입니다. 남은 일: 검토 결과 확인, site/install.ps1·install.sh의 storeUrl 결정.
- 빈 작업 공간 창 없애기(2026-12-20, 다음 릴리스에 포함): status·tabs·spaces 목록과 패널 상태 조회(spaceSummary)가 작업 공간 창이 없을 때 about:blank 창을 새로 만들던 것을 고쳐, 창을 만들지 않고 빈 목록으로 답합니다(spaceWindow·spaceTabs의 create: false). open은 창이 없으면 빈 창을 먼저 띄우지 않고 열려는 주소로 바로 창을 만들어 로딩을 기다립니다. 그 밖에 창이 필요한 명령(go·snap 등, handoff)은 여전히 빈 창을 만듭니다. 검증: 크롬 API를 흉내 낸 Node 환경에서 바뀌기 전후를 비교했습니다(조회 뒤 창 0개, open은 주소로 바로 생성). 사용자 크롬(Profile 3)은 개발용 확장(jebao…)이 꺼져 있고 웹스토어판 0.20.5가 켜져 있어 실제 크롬에서는 아직 확인하지 못했습니다.
- 에이전트 벤치마크 재측정과 메모리 측정(2026-12-20): bench/agent를 현재 버전(Nabitab 0.20.6 호스트+웹스토어 확장 0.20.5, ego lite 0.6.5, Aside 2.0.2651, playwright-cli 0.1.22, agent-browser 0.38.2)으로 다시 쟀습니다. 합친 원자료는 bench/agent/results/2026-12-20-merged.json(설명 포함), 결과는 Nabitab 100%·11.0초·$0.0021, Aside 95%·11.8초·$0.0024, ego 95%·20.9초·$0.0040, playwright·agent-browser 75%입니다. bench/agent/README 두 판·report.html·benchmark-agent.png를 바꿨고, 최상위 README 4개 언어판의 벤치마크 표·benchmark-hero.png와 site/index.html의 숫자(9.8초·$0.0018, 이전 측정)는 아직 바꾸지 않았습니다(사용자 확인 후). 바뀐 점: Aside 어댑터는 설치된 공식 스킬 → aside guide → aside guide repl 순서로 안내서를 붙이고(REPL, 크레딧 없음), Claude in Chrome 어댑터(claude-chrome, --chrome)와 탭 정리를 추가했으나 이번 측정은 확장의 탭 그룹 연결 오류로 15/60이 나와 표에서 뺐습니다(크롬 재시작 후 재측정 필요). GPT(Codex CLI browser_use)는 CLI에서 브라우저 연결 프로그램이 없어 제외했습니다. G2 채점은 "2026년 12월"도 받습니다. 측정 조건: Nabitab 민감한 동작을 '전부 허용'으로, 웹스토어판 확장의 '파일 URL에 대한 액세스 허용'을 켰습니다(사용자에게 민감한 동작을 '부분 허용'으로 되돌려 달라고 요청함). 정답 파일(~/.nabitab/agentbench-expected.json)의 X 계정을 현재 계정으로 바꿨습니다. 메모리: 새 스크립트 bench/memory.mjs(도구별 프로세스만 셈), 위키백과 Rust 문서를 열고 7초 뒤 Nabitab 266~318MB(사용자 크롬, 확장 포함), playwright 688~725MB, ego 726~764MB, agent-browser 838~859MB, Aside 1,119~1,121MB(원자료 bench/results/memory-2026-12-20T07-57-29-797Z.json).
- 업로드 안내와 스킬(2026-12-20, 다음 릴리스에 포함): 웹스토어판 확장은 '파일 URL에 대한 액세스 허용'이 기본으로 꺼져 있어 DOM.setFileInputFiles가 "Not allowed"로 실패합니다. upload 명령이 chrome.extension.isAllowedFileSchemeAccess()를 먼저 확인해 켜 달라고 안내하게 했습니다(실제 크롬 확인 전). 스킬에 "열린 탭 먼저 쓰기" 설명을 추가했고 ~/.claude/skills, ~/.agents/skills 사본도 맞췄습니다. 남은 일: 0.20.6 검토 통과 뒤 0.20.7 릴리스(빈 창 수정, 업로드 안내, 스킬).
- npm 패키지 준비(2026-12-15, 아직 게시 안 함): `npm/`에 패키지(`nabitab`, Windows x64 전용)를 두었습니다. `node npm/pack.mjs`가 release 빌드를 하고 `nabitab.exe`를 넣고 버전을 Cargo.toml과 맞춘 뒤 `npm pack`으로 .tgz를 만듭니다(exe와 .tgz는 git에서 제외). `bin/nabitab.js`는 exe를 입출력 그대로 실행하므로 `npx nabitab install`, `npx nabitab mcp` 모두 됩니다. 설치는 exe가 자기 자신을 `~/.nabitab`에 복사하고 크롬에 등록하므로, 그 뒤로는 npm이 필요 없습니다. 브라우저로 받은 파일이 아니라 다운로드 표시(Mark of the Web)가 붙지 않아 SmartScreen 경고를 피합니다. 검증: .tgz를 임시 프로젝트에 설치해 help·status·MCP 초기화(도구 31개)·install까지 통과. 게시 전에 정할 것: npm 계정 로그인, 크롬 확장 배포 경로(웹스토어 미게시라 npm만으로는 확장을 받을 수 없음). README의 설치 안내는 게시 뒤에 바꿉니다.
- 패널에 전달한 항목 표시(2026-12-15): UI 상태(`state`)에 받은 편지함 최근 5개(본문 제외)를 넣고, 패널의 작업 공간 아래 '에이전트에게 전달한 항목'에 대기 중·확인함과 지우기(`removeInbox`)를 보여 줍니다.
- 프롬프트로 연결(2026-12-15): 설정 > 에이전트 아래 '프롬프트로 연결하기'. 호스트가 설치된 nabitab.exe 경로를 넣은 프롬프트(`agents::setup_prompt`, 확장 API `agentPrompt`, CLI `nabitab prompt`)를 만들고, 에이전트는 목록에 있으면 `connect <id>`, 없으면 stdio MCP `nabitab.exe mcp`를 직접 등록하고 `nabitab skill` 출력을 스킬로 저장합니다. 공개 설치 문서·릴리스가 생기면 설치되지 않은 PC용 프롬프트(문서 URL)로 넓힐 수 있습니다. 패널 안에서는 클립보드 API가 막히면 선택 후 복사로 대신합니다. 같은 날 패널을 연 채 확장이 업데이트되면 'Extension context invalidated' 대신 다시 열라는 안내를 보이게 했습니다(api.ts).
- 에이전트 목록 정리·모두 연결(2026-12-15): Windsurf(Cognition 인수 뒤 문서가 Devin Desktop으로 넘어감)를 빼고 Antigravity와 OpenCode를 넣었습니다. Antigravity는 `~/.gemini/config/mcp_config.json`(앱·IDE·CLI 공용, Gemini CLI의 settings.json과 별개, 예전 `~/.gemini/antigravity/mcp_config.json`은 안 씀, antigravity.google/docs/mcp). OpenCode는 `~/.config/opencode/opencode.json`(없고 .jsonc만 있으면 jsonc, 주석이 있으면 거부)의 `mcp.nabitab = { type: 'local', command: [exe, 'mcp'], enabled: true }`(V1 형식, V2도 읽음, opencode.ai/docs/migrate-v1). 두 에이전트 모두 스킬은 `~/.agents/skills`에서 읽습니다. 설정 > 에이전트에 '모두 연결'(설치되고 아직 연결 안 된 것을 차례로 연결, 실패한 카드에 이유 표시)을 넣었습니다. 검증: 가짜 홈에서 기존 서버 보존과 해제를 확인했습니다.
- 모든 에이전트에 스킬 설치(2026-12-15): 연결할 때 Claude Code는 `~/.claude/skills/nabitab`, 나머지는 공용 위치 `~/.agents/skills/nabitab`(VS Code는 `~/.copilot/skills`에도)에 SKILL.md를 넣습니다. Claude Desktop 채팅은 로컬 폴더를 읽지 않아(설정에서 ZIP 업로드만) 제외합니다. 해제할 때 공용 폴더는 아직 연결된 다른 에이전트가 쓰면 남깁니다(`remove_skill`). 경로 근거: Codex learn.chatgpt.com/docs/build-skills, Gemini geminicli.com/docs/cli/skills, VS Code code.visualstudio.com/docs/agents/reference/agent-skills-reference, Cursor·Windsurf는 문서가 각각 Grok Build·Devin으로 넘어가 `~/.agents/skills` 공용 경로로 처리. 'Codex CLI' 카드 이름은 'Codex'로 바꿨습니다(CLI·IDE·앱이 config.toml 공유). 스킬 문구는 `mcp__nabitab__*` 대신 에이전트 공통 표현으로 바꿨습니다. 검증: 가짜 홈 폴더에서 연결·해제와 공용 폴더 유지 확인.
- 문구 정리·설정 초기화(2026-12-15): 설정 이름을 '에이전트의 제어 복귀'(자동·수동 승인, 저장값은 그대로 auto·ask), '차단할 사이트'로 바꾸고, 전달 확인 표시는 'N개 대기 중 · 에이전트에게 메시지를 보내면 확인합니다'로 바꿨습니다(4개 언어). 일반에 '설정 전체 초기화'(확인 한 번 더)를 넣었습니다. 지우는 것은 `settings`와 `pillDrag`뿐이고 기록·받은 편지함·작업 공간·에이전트 연결은 남깁니다. 스크롤바는 base.css의 ::-webkit-scrollbar로 얇은 반투명 막대입니다.
- 우클릭 전달·받은 편지함(2026-12-15): `contextMenus` 권한을 추가하고 페이지·프레임·선택한 글·링크·이미지에 'Nabitab 에이전트에게 전달하기' 메뉴를 둡니다(언어 설정을 바꾸면 메뉴 이름도 갱신). 누르면 chrome.storage.local의 `inbox`(최근 50개)에 쌓고 툴바 배지에 읽지 않은 개수를 표시합니다. 페이지는 본문 20,000자, 선택한 글은 줄바꿈을 살리려 그 프레임에서 다시 읽습니다. 에이전트는 `inbox [all|clear]`(MCP `inbox`, 도구 31개)로 읽습니다. 사용자가 고른 것이라 손대지 못할 사이트 목록과 상관없이 전달됩니다. 보낸 직후 페이지 위쪽에 확인 표시(닫힌 Shadow DOM의 `nabitab-toast`, 2.6초)를 띄우고, 넣을 수 없는 페이지(웹 스토어, chrome://)는 크롬 알림으로 대신하며 항목에 `note`(본문 못 읽음)를 붙입니다. 검증: 사용자가 웹 스토어 페이지에서 3번 보낸 것이 도착한 것을 inbox로 확인했고, 확인 표시는 시험 페이지에서 화면으로 확인했습니다.
- 되찾기 승인·표시 정리(2026-12-15): 설정 `reclaim`(auto 기본 · ask). ask면 `reclaim`이 기존 승인 틀(s.approval, kind 'reclaim')로 허용·거부를 띄우고 25초 기다립니다(늦게 허용하면 2분 동안 다음 reclaim 통과). 상태 표시 글자는 '에이전트 사용 중' 하나로 합쳤고 활동은 나비·빛으로만 보입니다. 나비는 두 번 날갯짓 뒤 활공하는 2.4초 주기, Stop 버튼의 숨쉬기 빛은 없앴습니다. 확장을 다시 불러오면 예전 스크립트가 넣은 표시가 남아 겹치던 버그는 새로 넣을 때 `nabitab-ui`·`nabitab-panel` 요소를 지워 고쳤습니다. 검증: ask 경로는 임시로 강제해 표시·허용·25초 시간 초과를 실제 크롬에서 확인한 뒤 되돌렸습니다.
- 에이전트 상태 표시(2026-12-15): 끌어서 옮기기(위치는 chrome.storage.local의 pillDrag, 모든 탭 공유, 두 번 누르면 초기화), 툴바 패널과 같은 반투명 유리, 나비 아이콘(icon-48을 base64로 overlay.js에 넣고 캔버스에 그림: web_accessible_resources를 열지 않고 페이지 CSP를 피하려는 것) 날갯짓은 작업 중에만, Stop 뒤 회색. 상태 표시의 클릭 통과는 busy 전체가 아니라 마우스 입력 명령(POINTER 집합) 동안만입니다(uiState의 input). 화면 표시는 마지막 명령 뒤 3초 동안 작업 중으로 유지합니다(명령마다 깜빡임 방지).
- 패널 애니메이션(2026-12-15): `motion/react`로 화면 전환(메뉴 들어가기·뒤로 슬라이드), 패널 높이 전환, 메뉴 hover 배경이 따라오는 효과(layoutId), 버튼 누름 스프링, 승인·작업 공간 줄 추가·삭제, 토글 손잡이·세그먼트 배경 스프링, 작업 중 나비 날갯짓, 마우스를 따라오는 유리 면 빛, 패널 열기·닫기 애니메이션을 넣었습니다. `prefers-reduced-motion`이면 줄입니다(MotionConfig). panel.js가 motion 포함으로 약 450KB입니다(아이콘을 누를 때만 탭에 넣음).
- 패널 안 설정·상태 표시 빛(2026-12-15): 설정 메뉴 내용은 `ui/src/sections.tsx`(+`sections.css`)로 옮겨 설정 페이지와 패널(`PopupView`)이 함께 씁니다. 패널에서 메뉴를 누르면 그 자리에서 설정을 바꾸고, 좁은 폭용 스타일은 `popup.css`의 `.sec-view`에 있습니다(기록은 시간·동작·결과 열만 표시). 에이전트 창 상태 표시의 테두리 빛은 React Bits SpecularButton의 WebGL2 셰이더를 `extension/overlay.js`에 일반 JS로 옮긴 것으로, 사용자가 고른 설정값(pill, 선 #007eff, 바탕선 #2525ff, glow 2, speed 2 등)을 씁니다. 명령마다 busy가 켜졌다 꺼지므로 일이 끝난 뒤 3초 더 돌고 멈춥니다. 글자가 흰 페이지에서도 보이도록 원본과 달리 어두운 바탕을 남겼습니다. 검증: 가짜 API 시험 페이지에서 빛 효과와 패널 설정 토글 저장·뒤로 가기·메뉴별 넘침 없음을 확인했고 스모크 테스트를 통과했습니다. 실제 에이전트 창의 빛은 스크린샷에서 숨겨지므로 사용자 확인 전입니다.
- 페이지 위 패널(2026-12-15): 크롬 팝업 창은 둥글게·반투명하게 만들 수 없어, `action.default_popup`을 없애고 아이콘 클릭(`chrome.action.onClicked`) 때 `ui/panel.js`(React를 IIFE 한 파일로 빌드, `vite.panel.config.ts`)를 그 탭에 넣습니다. 닫힌 Shadow DOM에 그리고 `backdrop-filter`로 뒤 페이지를 흐립니다. 사이트의 확장 탐지(봇 감지 지문)를 피하려고 `web_accessible_resources`를 두지 않으므로 숫자 글꼴·아이콘은 파일 안에 넣었고, 본문은 Pretendard 대신 PC 글꼴을 씁니다. `chrome://`·새 탭·웹스토어·에이전트 창의 탭은 `setPopup`+`openPopup`으로 기존 팝업을 열고 곧바로 `setPopup('')`으로 되돌립니다. API는 패널을 넣은 탭의 최상위 문서 요청만 받습니다(`apiAllowed`). 페이지 스크립트가 패널 호스트 요소의 스타일을 바꿀 수는 있으므로(투명하게 만들어 클릭을 유도) 완전한 클릭재킹 방어는 아닙니다. 검증: 빌드된 panel.js를 가짜 API로 일반 페이지에 띄워 둥근 모서리·반투명·블러, Esc·바깥 클릭으로 닫기, 다시 넣으면 닫히는 토글을 확인했습니다. 툴바 아이콘 클릭은 자동화로 누를 수 없어 실제 크롬에서의 클릭과 팝업 대체 경로는 사용자 확인 전입니다.
- 에이전트가 설정을 끄지 못하도록 확장 자신의 페이지(`chrome-extension://<ID>/`)는 모든 명령에서 막고, 화면용 API는 `ui/` 페이지에서 온 메시지만 받습니다.
- 버그 수정: CLI 인자에 `chrome-extension://` 주소가 있으면 호스트 모드로 들어가던 문제(첫 인자만 보도록 수정).
- 검증: 실제 크롬에서 설정 페이지·팝업 표시(실제 에이전트 상태), 사이트 차단(open 거부·해제), 승인 거부·허용·시간 초과 뒤 허용(팝업에서)·겹친 승인 거부, 에이전트의 설정 페이지 접근 거부, 오버레이 한국어 표시를 확인했습니다. 스모크 두 종 모두 통과. 시험 창의 화면 배율이 75%여서 스크린샷 좌표를 CSS 좌표로 바꾸려면 devicePixelRatio로 나눠야 했습니다.
- 확인하지 못한 것: Windows 알림이 실제로 뜨는지, 자동 닫기 알람, 최소화 배치, 사용자의 손 클릭으로 승인 버튼 누르기, 명령 단위·에이전트 벤치마크 재측정.

### Tabhand에서 Nabitab으로 이름 변경 (v0.16.0, 2026-12-15)

- 이유: "Tabhand"는 같은 개념의 다른 제품이 이미 쓰는 이름입니다(npm 패키지, GitHub 저장소, 도메인). 혼동을 피하려고 Nabitab(한국어 '나비' + tab)으로 바꿨습니다. 아이콘은 파란 ASCII 나비입니다(`assets/icon/`).
- 바뀐 것: Cargo 패키지·바이너리 `nabitab`, 설치 폴더 `~/.nabitab`, 네이티브 호스트 `com.nabitab.host`(확장의 `connectNative` 이름과 레지스트리 키가 같아야 합니다), 환경 변수 `NABITAB_SPACE`·`NABITAB_PROFILE`, 다운로드 폴더 `nabitab`, `<nabitab-ui>` 요소와 "Nabitab agent" 표시, MCP 서버 이름 `nabitab`(도구 이름 `mcp__nabitab__*`), 스킬 `skills/nabitab/`, 벤치마크 결과 JSON의 도구 이름, GitHub 저장소 `teach97/nabitab`.
- 바뀌지 않은 것: 확장 ID(`manifest.json`의 `key`). 0.8.1~0.10.0이 만든 `Tabhand · ` 탭 그룹을 정리하는 `LEGACY_GROUP`은 옛 이름 그대로 둡니다(그 그룹은 옛 이름으로 저장되어 있기 때문입니다). 이 문서의 이전 기록에 나오는 `Tabhand · …`도 같은 이유입니다.
- 아이콘 모양(사용자 요청): 툴바용 `extension/icons/`는 어두운 배경을 지워 나비만 남긴 투명 PNG입니다. 그 밖의 정사각형 아이콘(`assets/icon/`, `bench/logos/nabitab.png`)은 모서리를 둥글게(반지름 22%) 만든 투명 PNG입니다. 둘 다 `assets/icon/icon-1024.png` 원본에서 만들었으며, 원본의 네모 배경은 둥근 모서리로 바뀐 뒤의 파일이라 다시 만들 때는 `git show 6ba93dc:assets/icon/icon-1024.png`를 쓰십시오.
- 확장 아이콘: `assets/icon`의 16·32·48·128px를 `extension/icons/`에 복사하고 `manifest.json`에 `icons`와 `action.default_icon`을 추가했습니다. 툴바에 나비가 보이는 것과 에이전트 창 아래 "Nabitab agent" 표시를 화면으로 확인했습니다.
- 옮기는 순서(다음에 이름을 바꿀 때도 같습니다): 새 호스트를 먼저 `install`한 뒤, 옛 호스트의 `reload`로 확장을 다시 불러오면 확장이 새 호스트 이름으로 연결합니다. 옛 호스트 매니페스트와 레지스트리 키는 그 뒤에 지웁니다.
- 옛 흔적: `HKCU\Software\Google\Chrome\NativeMessagingHosts\com.tabhand.host`와 `~/.tabhand` 폴더는 사용자 확인을 받아 지웠습니다. 레지스트리 키는 삭제되었고, 폴더에는 실행 중인 옛 MCP 서버가 잡고 있는 `tabhand*.exe` 파일만 남았습니다(그 서버를 쓰던 세션이 끝나면 폴더째 지워도 됩니다). `agentbench-expected.json`(개인 정답 파일, 저장소 밖)과 `shortcut-backup`은 `~/.nabitab`으로 복사했습니다.
- 벤치마크 이미지 5장을 다시 찍었습니다. 알게 된 점: 사용자 크롬의 Dark Reader가 `127.0.0.1`·`localhost` 페이지를 어둡게 바꿉니다(`color-scheme: only light`도 무시). `file://` 주소로 열면 적용되지 않습니다. 또 `shot`은 요소가 화면 폭을 넘으면 `Emulation.setDeviceMetricsOverride`를 스스로 바꾸고 되돌리므로, 폭을 1800으로 크게 주고 `shot`마다 `deviceScaleFactor 1.5`를 다시 걸어야 기존 이미지와 같은 폭(table 2460, chart 1470, features 2280, hero·agent 1920)이 나옵니다. 끝나면 설정을 해제했습니다.
- 검증: 스모크 테스트(`tests/mcp-smoke.mjs`)와 프로필 스모크 모두 통과, `nabitab status` 연결됨.

### 에이전트 창 표시·Stop 버튼, 사용자 개입 판정 변경 (v0.15.0, 2026-12-14)

- 증상: 사용자가 손대지 않은 에이전트 창(`brand` 공간)이 "사용자가 조작 중"으로 막혔습니다. 포커스만으로 사용자 개입을 판단했는데, 사용자가 쓰던 창이 닫히거나 최소화되면 Windows가 다음 창(에이전트 창일 수 있음)에 포커스를 넘깁니다.
- `extension/overlay.js`: 에이전트 창의 탭에만 `chrome.scripting`으로 넣는 표시입니다(격리 월드, 닫힌 Shadow DOM, `<nabitab-ui>` 요소를 `<html>`에 붙임). 가장자리 간접 조명, 아래쪽 상태 표시, Stop·Resume agent 버튼. 명령이 도는 동안 "working" 상태가 되고 그동안의 입력은 Nabitab이 보낸 것이라 세지 않습니다.
- 넘겨받기: 사용자 요청에 따라 Stop 버튼을 눌렀을 때만 사용자에게 넘깁니다(`userOwned: 'stopped'`). 처음에는 명령이 돌지 않을 때의 실제 클릭·키 입력도 개입으로 봤지만, 에이전트 창을 클릭만 해도 넘어가 빼고 같은 날 바로 바꿨습니다. 포커스는 표시가 들어 있는지 확인하는 데만 씁니다. 이전 버전이 남긴 `'user'` 상태는 그대로 표시·거부되며 Resume agent나 `reclaim`으로 풉니다.
- 권한: `scripting`과 `host_permissions: <all_urls>`를 더했습니다. 압축해제 확장은 다시 불러올 때 확인 없이 권한이 적용되었습니다.
- 표시와 주고받는 메시지는 300ms까지만 기다립니다. 대화상자가 열린 페이지는 답하지 않아 처음에 `dialog accept`가 멈췄습니다.
- 검증: 스모크 모두 통과(표시 존재, 에이전트 입력은 개입으로 세지 않음, text에 섞이지 않음 추가), 프로필 테스트 통과. 명령 단위 벤치마크에서 봇 차단 5/5, sannysoft 실패 0, 정확도 그대로. 폼 입력 107ms(이전 90ms, 명령마다 표시 상태를 보내는 비용), 첫 실행 157ms. Stop·Resume 버튼은 사용자가 실제로 눌러야 해서 자동 시험이 없습니다(사용자가 Resume로 되돌린 기록은 있음).

### 연속 대화상자 상태 유실 수정 (v0.14.2, 2026-12-14)

- 증상: confirm을 수락하자마자 prompt가 열리는 페이지에서, 가끔 이후 `snap`·`text`·`eval`·`shot`이 35초 시간 초과로 실패하고 `dialog accept`는 "열린 대화상자가 없습니다"로 실패했습니다(에이전트 벤치마크 dialog 작업 9회 중 1회).
- 원인: `dialog` 명령이 `Page.handleJavaScriptDialog` 응답을 기다린 뒤 `s.dialog = null`로 지웠는데, 다음 prompt의 `Page.javascriptDialogOpening` 이벤트가 그 응답보다 먼저 오면 방금 열린 prompt의 상태를 지웠습니다.
- 수정: 처리한 대화상자일 때만 지웁니다(`if (s.dialog === d)`).
- 검증: CLI 반복에서 수정 전 2/15회 실패, 수정 뒤 12/12회 성공. 에이전트 벤치마크 dialog·feed 3회씩 6/6 성공. 스모크에 "confirm 직후 열린 prompt 감지"(8회 반복)를 넣었지만, MCP 경로에서는 수정 전 코드도 8/8 통과해 이 버그를 안정적으로 재현하지는 못합니다.
- 같은 실행에서 다음 작업 공간이 사용자 조작 중으로 판정된 현상은, 대화상자가 열린 창을 닫은 뒤 새 공간을 여는 시험 3회에서 재현되지 않았습니다.

### 문서 영어 기준 전환 (2026-12-14)

- 영어가 기본 문서입니다: `README.md`, `docs/reference.md`, `bench/REPORT.md`, `bench/agent/README.md`, `skills/nabitab/SKILL.md`. 한국어판은 같은 이름의 `.ko.md`, README는 일본어(`README.ja.md`)·중국어(`README.zh-CN.md`)도 있습니다.
- 스킬: 영어로 바꾸고, 개인 경로를 `%USERPROFILE%`로 바꾸고, `⚠ 인증 화면`·`페이지가 바뀌었습니다` 결과 읽는 법을 넣었습니다. CLI 출력은 아직 한국어라 스킬은 한국어 출력 문구를 그대로 인용합니다.
- 영어 스킬로 에이전트 작업 20개를 다시 돌려 평균 9.8초(한국어 스킬과 같음)를 확인했습니다. 첫 실행에서 dialog·feed·reddit이 실패했고, 다시 2회씩 돌린 6회는 모두 성공했습니다.

### 검증하지 않은 항목

- Claude Code 새 세션에서 MCP 도구를 실제로 호출하는 것(이 세션에서는 등록 직후라 불러올 수 없었습니다)
- 디버깅 안내 바가 사용자 화면에 보이는 모습(화면을 직접 보지 않았습니다)
- 사용자가 크롬이 아닌 앱을 쓰는 중에 팝업이 뜨는 경우
- 에이전트 창이 보이는 상태에서 디버거가 떨어져 있는 동안 열린 대화상자를 다시 붙을 때 감지하는지(사용자 화면을 30초 넘게 가려야 해서 시험하지 않았습니다)
- 중첩된 다른 사이트 iframe(iframe 안의 iframe)
- 포인터 이벤트로 만든 끌기 라이브러리(정렬 목록 등)에서 마우스 끌기 경로, 다른 프레임 사이의 끌어놓기
- 사용자가 크롬 설정에서 "다운로드 전에 저장 위치 묻기"를 켠 경우의 다운로드
- 재시작 직후 개입 오판 방지의 실제 효과(포커스를 옮겨야 해서 시험하지 않았습니다)
- 공간 창 여러 개가 같은 모니터에 겹칠 때 실제 입력과 DOM 대체 경로가 섞이는 상황
- 인스타그램 피드 collect(가림 판정을 끈 상태)

- 모니터가 1대인 환경에서의 창 배치
- 실제 크롬 프로필 2개를 동시에 연결한 상태(가짜 호스트로만 시험했습니다)
- 인스타그램에서 글 작성·DM 등 쓰기 동작(계정 위험 때문에 시험하지 않음)
- 실제 브라우저 재시작 뒤의 이어받기(`reload --fresh`로만 시험했습니다. 세션 복원이 창 위치를 8px 넘게 바꾸면 이어받지 못하고 새 창을 엽니다)
- 이전 `Tabhand · …` 그룹을 저장 목록에서 눌렀을 때 그룹이 풀리고 저장 목록에서도 지워지는지(사용자 확인 필요). 재시작 직후 크롬이 복원된 에이전트 창에 포커스를 주면 그 공간이 사용자에게 넘어간 것으로 표시될 수 있습니다(`reclaim`으로 되찾음)
- 실제 사용자가 마우스로 에이전트 창을 클릭했을 때의 개입 감지(시험은 Win32 `SetForegroundWindow`로 포커스를 옮겨서 했습니다)

### ego lite 재검증 (2026-12-21, 코드 변경은 벤치마크만)

- 계기: 지난 에이전트 벤치마크(2026-12-20)가 ego 공식 스킬 없이 잰 것 아니냐는 지적.
- 확인 결과: 공식 안내(`ego-browser skill` 전문)는 들어갔지만, `--allowedTools 'Bash(ego-browser:*)'`가 안내서의 heredoc 명령 일부를 거부해 ego가 느려졌습니다. 메모리 "약 160MB 대 761~780MB"는 크롬 탭 하나와 ego 브라우저 전체를 비교한 값입니다.
- 추가: `bench/agent/run.mjs`에 `ego-bash`(Bash 전체 허용) 구성과 토큰·명령 기록, `bench/memory-pair.mjs`(같은 조건 메모리 비교).
- 결과와 판정: `bench/agent/results/2026-12-21-ego-recheck/README.md`.
- 반영(2026-12-21): README 4개 언어·사이트(4개 언어)·`bench/REPORT*.md`·`bench/agent/README*.md`의 ego lite 행을 재측정값(93.3%, 15.3초, $0.0025)으로 바꾸고 각주를 달았습니다. 메모리는 "크롬을 이미 켜 둔 PC에서 페이지 하나를 열 때 추가로 드는 메모리"(Nabitab 약 150~180MB, Playwright 665MB, ego 약 720MB, agent-browser 979MB, Aside 약 1,100MB)로 조건을 제목에 밝혀 보여 주고, ego·Aside를 크롬 대신 주 브라우저로 쓰면 페이지 하나는 비슷하다(ego 약 210MB)는 점과 브라우저를 처음 켜는 비용(크롬 약 700MB, ego 약 720MB)을 함께 적었습니다. 조건 없는 "N배 가볍다"는 쓰지 않습니다. 표 아래와 사이트 그래프 설명에 "Nabitab 값은 페이지와 호스트만이고, 다른 도구 값에는 페이지에 더해 새로 띄운 브라우저 전체가 들어 있다"는 문장을 넣었습니다. 사이트 제목에서 "lighter"를 뺐습니다.
- 그림: `bench/agent/results/2026-12-14-ego-corrected.json`, `2026-12-20-ego-corrected.json`(ego 행만 재검증의 ego-bash 행으로 바꾼 파일)로 `report.mjs`를 돌려 `benchmark-hero.png`·`benchmark-agent.png`를 다시 만들었습니다. `report.mjs`는 JSON의 `footnote`를 그림 아래에 붙입니다. PNG는 report.html에서 #hero 또는 #wrap만 보이게 한 뒤 Playwright Chromium으로 1280px 폭, 배율 1.5로 찍었습니다.
- 남은 점: 2026-12-14·12-20 회차에서 playwright-cli(16~19건)와 agent-browser(84~86건)도 같은 권한 규칙에 일부 명령이 거부되었으나 다시 재지 않았습니다. 이미 게시한 X·디시·레딧 글은 고치지 않았습니다.

### 스킬 자동 갱신 (2026-12-21, 0.21.0에 포함)

- `agents::refresh_skills()`: 연결된 에이전트의 스킬 폴더에 있는 `SKILL.md`가 이 버전의 내용과 다르거나 없으면 새로 씁니다. `nabitab install`과 네이티브 호스트 시작(`run_host`) 때 부릅니다. 연결되지 않은 에이전트의 폴더는 만들지 않습니다.
- 시험: `cargo test --release refresh_skills`(임시 사용자 폴더에서 오래된 스킬이 바뀌고 연결 안 된 폴더는 생기지 않는지 확인). 실제 설치에서도 Claude Code 스킬을 일부러 옛 내용으로 바꾼 뒤 `nabitab install`로 되돌아오는 것을 확인했습니다.
- 0.21.0 릴리스(2026-12-21): GitHub 릴리스 v0.21.0에 nabitab.exe, 키 포함 nabitab-extension.zip, SHA256SUMS.txt를 올렸습니다(Mac 파일은 GitHub Actions가 붙입니다). 새 시험 프로필 크롬에서 tests/mcp-smoke.mjs 모두 통과, 호스트를 0.21.0으로 설치했습니다. Mac 파일 두 개도 붙었습니다(Actions 실행 50791050787 성공). 웹스토어: 0.20.9는 게시됨(공개) 상태였고, 0.21.0 zip(store/dist/nabitab-extension-0.21.0.zip)을 올려 검토를 제출했습니다(자동 게시 켜짐, 상태 "검토 대기 중").

### 에이전트 탭 음소거 설정 (2026-12-22, 0.22.0에 포함)

- 설정 > 창에 **에이전트 탭 음소거**(`muteTabs`, 기본 켜짐)를 추가했습니다. 음소거는 `muteTab()` 한 곳에서 걸고, 설정이 바뀌거나 초기화되면 `chrome.storage.onChanged`에서 `muteOpenTabs()`로 열린 에이전트 탭(팝업 창 포함)에 바로 적용합니다. 사용자 탭은 건드리지 않습니다.
- 검증: 네이티브 호스트 이름을 바꾼 확장 복사본을 임시 프로필의 Playwright Chromium에 올려 기본값, 설정 화면에서 끄기·켜기, 새 탭·새 창, 사용자 탭 유지, 초기화를 확인했습니다(모두 통과). 팝업 창과 실제 소리 출력은 시험하지 않았습니다.
- 크롬 동작(Chromium 소스 확인): 확장이 건 음소거는 탭 우클릭의 사이트 음소거 해제로 풀리지 않습니다(`SoundContentSettingObserver`가 `TabMutedReason::kExtension`이면 그대로 둠). 탭 하나만 풀려면 `chrome://flags/#enable-tab-audio-muting`(기본 꺼짐)을 켜고 탭의 스피커 아이콘을 눌러야 합니다.
- 그래서 우클릭 메뉴에 **이 탭 소리 켜기/끄기**(`nabitab-sound`)를 추가했습니다. 누를 때마다 그 탭의 음소거만 바꾸며, 사용자 탭에서도 동작합니다. 확장을 다시 불러오거나 음소거 설정을 바꾸면 에이전트 탭은 설정값을 다시 따릅니다.
- 검증(메뉴): 같은 방식의 시험용 Chromium에서 메뉴 등록과, 클릭 이벤트를 코드로 보냈을 때 그 탭만 켜지고 다시 꺼지는 것을 확인했습니다. 실제 마우스 우클릭은 시험하지 않았습니다.

### 업데이트 내용 화면과 0.22.0 릴리스 (2026-12-22)

- 설정 > 일반에 **업데이트 내용**(최근 3개 버전, 4개 언어)과 GitHub 릴리스 링크를 넣었습니다. 설정 페이지와 툴바 패널의 버전 글자를 누르면 이 화면이 열립니다. 내용은 `ui/src/updates.ts`에 있으며, 릴리스할 때마다 맨 위에 새 버전을 넣고 오래된 것은 지웁니다.
- GitHub 릴리스 v0.22.0(nabitab.exe, 키 포함 nabitab-extension.zip, SHA256SUMS.txt, GitHub Actions가 붙인 Mac 파일)을 게시하고 호스트를 0.22.0으로 설치했습니다. 스모크 테스트 75개 모두 통과.
- 스모크 시험 방법: Playwright로 띄우면 대화상자와 다운로드를 Playwright가 가로채 5개가 실패합니다. Chromium을 직접 실행하고 `--disable-backgrounding-occluded-windows --disable-features=CalculateNativeWinOcclusion`을 주며, 새로 생긴 `~/.nabitab/sessions/<ID>.json`의 ID를 `NABITAB_PROFILE`로 지정합니다.
- 웹스토어: 0.21.0이 공개된 것을 확인한 뒤 store/dist/nabitab-extension-0.22.0.zip(키 제거)을 올려 자동 게시를 켠 채 제출했고, 같은 날 18:38에 게시 완료 메일이 와 공개되었습니다. 권한과 설명은 그대로입니다.
- 웹스토어 조작은 앞으로 ego lite 대신 Sightline으로 합니다(이번 제출로 확인). 사용자 크롬에 대시보드를 새 창으로 열고, 백그라운드 입력으로 새 패키지 업로드 → 파일 선택 → "열기" 창에 zip 전체 경로 입력 → 스토어 등록정보의 제출하여 검토받기를 누릅니다. Google 본인 인증이 나오면 사용자가 로그인해야 합니다.

### 벤치마크 숫자 기준 통일 (2026-12-22)

- 문제: README 4개 언어·사이트·`bench/REPORT*.md`·`benchmark-hero.png`가 2026-12-14 회차(Nabitab 9.8초)에 2026-12-21에 다시 잰 ego lite 값(15.3초)을 섞어 보여 주었습니다.
- 수정: 다섯 도구를 함께 잰 2026-12-20 회차(Nabitab 100%·11.0초·$0.0021, Aside 95.0%·11.8초·$0.0024, playwright-cli 75.0%·17.8초·$0.0025, agent-browser 75.0%·20.6초·$0.0041)로 통일했습니다. ego lite는 2026-12-21 값을 유지하고, 같은 회차의 Nabitab 값(100%·10.1초·$0.0020)을 각주에 적었습니다. 값은 `results/2026-12-20-ego-corrected.json`으로 다시 계산해 맞는지 확인했습니다.
- 그림: 두 장 모두 `report.mjs`에 `2026-12-20-ego-corrected.json`을 넣어 만들고, Playwright로 `#hero`와 `#wrap` 요소만 1280px 폭, 배율 1.5로 찍습니다(페이지 전체를 찍으면 바깥 여백이 들어갑니다). `2026-12-14-ego-corrected.json`은 이제 그림에 쓰지 않습니다.
- 사이트: `site/index.html`과 `site/app.js`는 고치고 2026-12-22에 배포했습니다(`site`에서 `vercel deploy --prod`). 실제 주소에서 11.0초로 나오는 것을 확인했습니다.

### 그래픽이 끊기면 상태 표시가 흰 상자로 덮이던 문제 (2026-12-22, 0.22.1에 포함)

- 증상: 상태 표시("Nabitab 에이전트 사용 중") 자리에 흰 상자와 깨진 아이콘이 나오고 흰 글자가 묻혀 보이지 않았습니다. 나비 아이콘도 사라졌습니다.
- 원인: 테두리 빛은 WebGL 캔버스로 그립니다. 그래픽 드라이버가 재설정되거나(사용자 PC에서는 NVIDIA 드라이버 재설정 직후 크롬 GPU 프로세스가 다시 시작됨) 페이지가 WebGL을 너무 많이 만들면 이 캔버스의 WebGL이 끊기고, 크롬은 끊긴 캔버스를 흰 상자로 다시 그립니다. 2D 캔버스인 나비 아이콘은 GPU 프로세스가 다시 시작될 때 내용이 지워집니다.
- 수정(`extension/overlay.js`): `webglcontextlost`가 오면 테두리 빛 캔버스를 지우고, 나비 아이콘은 `contextrestored`에서 다시 그립니다. 테두리 빛은 페이지를 새로 열 때 돌아옵니다. WebGL을 많이 쓰는 페이지에서 다시 만들면 페이지의 WebGL을 밀어낼 수 있어 자동으로 다시 만들지 않습니다.
- 검증: 별도 시험용 크롬 159(소프트웨어 렌더링)에서 GPU 프로세스를 끝내거나 WebGL을 17개 만든 뒤 표시를 숨겼다 다시 보이게 하는 방법으로 재현했습니다. 끊긴 화면이 수정 전에는 6번 모두 흰 상자였고, 수정 후에는 9번 모두 정상이었습니다. 사용자 크롬에 확장을 다시 불러와 평소 표시가 그대로인 것도 확인했습니다. 실제 드라이버 재설정으로는 시험하지 않았습니다.

### 0.22.1 릴리스 (2026-12-22)

- 상태 표시 수정 하나만 담은 릴리스입니다. 설정의 업데이트 내용(`ui/src/updates.ts`)에 0.22.1을 넣고 0.20.9를 지웠습니다.
- GitHub 릴리스 v0.22.1(nabitab.exe, 키 포함 nabitab-extension.zip, SHA256SUMS.txt)을 게시하고 호스트를 0.22.1로 설치했습니다. Mac 파일은 GitHub Actions가 23:44에 붙였습니다.
- Mac 빌드는 GitHub의 Mac 러너가 부족해 시작하지 못하고 15분 뒤 취소되는 일이 네 번 이어졌고, `gh run rerun <실행 ID>`로 다시 실행해 다섯 번째에 성공했습니다. Mac 파일이 붙기 전에는 `releases/latest`에 파일이 없어 `install.sh` 설치가 실패하므로, 릴리스 뒤에 파일이 붙었는지 확인합니다.
- 검증: 스모크 테스트 75개 모두 통과. 시험용 Chromium에 실제 확장을 넣고 GPU 프로세스를 끝낸 뒤에도 상태 표시의 글자, 정지 버튼, 나비 아이콘이 그대로 보였고, 업데이트 내용이 4개 언어로 나왔습니다.
- 웹스토어: 0.22.0이 공개된 상태에서 store/dist/nabitab-extension-0.22.1.zip(키 제거)을 올려 자동 게시를 켠 채 제출했고, 같은 날 22:54에 공개되었습니다. 권한과 설명은 그대로입니다.
- 대시보드 창이 다른 창에 완전히 가려지면 크롬이 화면 갱신을 멈춰, 새 패키지 업로드를 눌러도 창이 뜨지 않습니다. 창이 보이는 상태에서 조작합니다.

### "명령이 끝나면 바로 연결 끊기"를 켜도 연결된 것처럼 보이던 문제 (2026-12-23, 0.22.2에 포함)

- 증상: 설정을 켜도 에이전트 창의 상태 표시("Nabitab 에이전트 대기 중")와 테두리 빛이 계속 남아 연결된 것처럼 보였습니다. 디버거는 실제로 바로 떨어지고 있었습니다(`status`의 디버거 연결 0개).
- 원인: 이 설정은 디버거만 떼고 상태 표시는 바꾸지 않았습니다. 별도로, 30초 안에 명령이 이어지면 글자가 "사용 중"에서 "대기 중"으로 영영 바뀌지 않는 버그가 있었습니다. 표시가 받은 경과 시간(`since`)을 다시 그릴 때마다 현재 시각에서 빼서 마감이 계속 밀렸습니다.
- 수정: `extension/overlay.js`는 `since`를 받은 즉시 시각(`usedAt`)으로 바꿉니다. 설정이 켜져 있으면(`hideIdle`) 마지막 명령 뒤 30초가 지났을 때 표시와 빛을 숨기고, 다음 명령 때 다시 보입니다. 사용자가 조작 중이거나 승인을 기다릴 때는 숨기지 않습니다. `extension/background.js`는 읽기 명령(`snap`, `text` 등)이 끝날 때도 사용 시각을 알려, 에이전트가 읽는 동안 표시가 사라지지 않게 합니다.
- 30초를 둔 이유: 에이전트가 명령 사이에 생각하는 동안 정지 버튼이 사라졌다 나타나지 않게 하기 위해서입니다.
- 작업이 끝나면 탭을 닫는 방식은 넣지 않았습니다. 확장은 작업이 끝났는지 알 수 없고, 사용자가 볼 결과 페이지까지 닫힐 수 있습니다. 시간으로 닫는 기능은 설정 > 창 > 쉬는 작업 공간 자동 닫기(10·30·60분)에 이미 있습니다.
- 문서: 설정 설명 4개 언어, README 4개 언어, `docs/reference*.md`에 반영했습니다. README 설치 4단계에는 가림 방지 옵션이 바로가기에 있어도 적용되지 않는 경우(크롬이 다른 경로로 먼저 켜짐)와 `chrome://version`으로 확인하는 방법을 넣었습니다. README의 낡은 문구 두 개(macOS 파일이 "다음 릴리스부터" 올라간다는 말, 에이전트가 다른 탭을 볼 수 없다는 말)도 바로잡았습니다.
- 검증: 시계를 빨리 돌리는 Playwright 시험으로 수정 전에는 5분 뒤에도 "사용 중"이고 수정 후에는 31초에 바뀌는 것을 확인했습니다. 스모크 테스트 75개 모두 통과. 이 설정을 켠 시험용 Chromium에 실제 확장을 넣어 마지막 명령 30초 뒤 표시가 숨는 것을 기록했습니다. 사용자 크롬에서도 표시가 32초에 숨고 다음 명령에 다시 나타났습니다.
- 참고: 사용자 크롬에 새 확장을 불러온 16:20부터 16:36 사이에 명령이 35초 시간 초과되고 호스트 연결이 여러 번 끊겼습니다. 같은 시간에 Blender와 Unreal이 PC의 커밋 메모리를 거의 다 쓰고 있었고(여유 2~6GB), 수정 전 확장도 시험용 Chromium에서 똑같이 끊겼습니다. 16:37부터는 같은 확장으로 `open`이 0.5초에 끝났습니다. 메모리 부족이 원인일 가능성이 크지만 확정하지는 못했습니다.

### 0.22.2 릴리스 (2026-12-23)

- 위 상태 표시 수정과 README 보완을 담은 릴리스입니다. 설정의 업데이트 내용(`ui/src/updates.ts`)에 0.22.2를 넣고 0.21.0을 지웠습니다.
- GitHub 릴리스 v0.22.2(nabitab.exe, 키 포함 nabitab-extension.zip, SHA256SUMS.txt)를 게시하고 호스트를 0.22.2로 설치했습니다. Mac 파일은 GitHub Actions가 16:54에 첫 시도로 붙였고 체크섬이 일치합니다.
- 검증: 스모크 테스트 75개 모두 통과. 시험용 Chromium에서 업데이트 내용이 4개 언어로 나오는 것을 확인했습니다.
- 웹스토어: 0.22.1이 공개된 상태에서 store/dist/nabitab-extension-0.22.2.zip(키 제거)을 올려 자동 게시를 켠 채 2026-12-23 16:56에 제출했고, 12월 24일에 공개된 것을 확인했습니다. 권한과 설명은 그대로입니다. 대시보드가 구글 본인 확인을 요구할 수 있으며, 비밀번호는 사용자가 직접 입력해야 합니다.

### 0.22.3 릴리스와 웹스토어 검색 노출 (2026-12-24)

- 상태: 웹스토어에서 "nabitab"으로 검색할 때만 나옵니다. "ai 에이전트 브라우저", "브라우저 자동화", "browser use", "mcp browser"는 상위 약 100개 안에 없고, "브라우저 유즈"는 결과가 1개(다른 확장)뿐이며, "나비탭"으로도 나오지 않습니다. 상위 확장은 대부분 이름에 검색어가 들어 있습니다.
- 바꾼 것: 확장 이름을 언어별 문구(`_locales/*/messages.json`의 `name`)로 옮기고 설명하는 말을 붙였습니다. 한국어는 "Nabitab(나비탭) - AI 에이전트 브라우저 유즈 도구", 영어는 "Nabitab - Browser Use for AI Agents"입니다. `short_name`과 툴바 버튼 문구(`default_title`)는 "Nabitab"으로 유지합니다. `store/listing.md`의 영어·한국어 설명 첫 줄에도 한 번씩 넣었습니다.
- 주의: 키워드 스팸으로 두 번 거부된 적이 있습니다. 검색어를 나열하거나 반복하지 마십시오(구글 기준: 같은 단어를 부자연스럽게 5번 넘게 반복하면 스팸). 순위에는 평점과 설치·삭제 수도 반영되므로, 이름을 바꿔도 순위는 보장되지 않습니다.
- 검증: 스모크 테스트를 모두 통과했고, 시험용 Chromium에서 4개 언어의 이름과 툴바 문구를 확인했습니다.
- 릴리스: 사용자가 이름을 확인했습니다. GitHub 릴리스 v0.22.3(nabitab.exe, 키 포함 nabitab-extension.zip, SHA256SUMS.txt)을 게시하고 호스트를 0.22.3으로 설치했습니다. 기능 변경은 없습니다. Mac 파일은 GitHub의 Mac 러너 부족으로 세 번 취소된 뒤 네 번째 시도로 2026-12-24 04:36에 붙었고, 체크섬이 일치합니다. 다른 세션이 나비탭을 쓰고 있어 사용자 크롬의 확장은 새로 불러오지 않았습니다(다음에 크롬을 켤 때 적용됩니다).
- 웹스토어: 0.22.2가 공개된 상태에서 store/dist/nabitab-extension-0.22.3.zip(키 제거)을 올리고 영어·한국어 설명 첫 줄을 바꿔, 자동 게시를 켠 채 2026-12-24 03:48에 제출했고, 같은 날 17시에 새 이름으로 공개된 것을 확인했습니다. 제출 직전에 저장된 두 설명이 `store/listing.md`와 같은 것을 확인했습니다. 권한은 그대로입니다.
- 순위 확인(2026-12-24 17:53, 공개 당일): "nabitab"만 1위이고 나머지 검색어는 여전히 약 100위 안에 없습니다. 한국어로 새 이름 전체나 "nabitab 나비탭"을 검색하면 결과가 0개인데 옛 요약 문구로는 나비탭이 나오므로, 스토어 검색에는 새 한국어 이름이 아직 반영되지 않은 상태입니다.
- 남은 일: 며칠 뒤 "나비탭"과 "브라우저 유즈"부터 다시 확인합니다. 이 두 검색어에 나오면 새 이름이 반영된 것입니다.
- 구글 색인: "nabitab" 검색에서 사이트 메인 주소가 첫 번째로 나옵니다. `/ko`는 "발견됨 - 현재 색인이 생성되지 않음", `/ja`와 `/zh`는 "Google에는 아직 알려지지 않은 URL"입니다. 네 언어 주소가 모두 똑같은 영어 HTML을 내려 주고 있었으므로, 아래와 같이 언어별 HTML로 나눴습니다.

### 사이트 제목과 언어별 페이지 (2026-12-24, 배포함)

- 제목: 검색 결과에서 잘리던 "The fastest, most accurate browser-use tool for AI agents"를 "Nabitab — The best browser-use tool for AI agents"로 바꿨습니다. 한국어는 "Nabitab(나비탭) — 최고의 AI 에이전트 브라우저 유즈 도구"이고, 일본어와 중국어도 같은 뜻입니다. 벤치마크 수치는 본문에 그대로 있습니다.
- 언어별 페이지: `node site/build-lang.mjs`가 app.js의 번역을 index.html에 채워 `site/ko.html`, `ja.html`, `zh.html`을 만듭니다. 세 파일은 직접 고치지 않습니다. **index.html이나 app.js의 문구를 고치면 이 스크립트를 다시 실행하고 배포해야 합니다.** 주소마다 표준 주소(canonical)를 넣었고, vercel.json의 언어 rewrites는 뺐습니다. sitemap.xml의 수정일도 고쳤습니다.
- 검증: 스크립트를 끈 브라우저에서 세 언어의 번역 칸이 모두 채워져 있고, 켠 상태의 본문 87칸이 배포 전 사이트와 같은 것을 확인했습니다. 배포한 주소 4개도 같은 방법으로 확인했습니다. 시험용 브라우저는 3D 효과 때문에 멈추므로 `--disable-3d-apis`를 붙여야 합니다.
- 색인 요청(2026-12-24 04:09): 서치 콘솔에서 `/ja`와 `/zh`는 "색인 생성 요청됨"으로 접수됐습니다. `/ko`는 두 번 모두 구글 쪽 "문제가 발생했습니다" 오류로 실패했습니다. 구글봇으로 요청해도 200이고 막는 설정은 없습니다.
- 남은 일: 하루 뒤 `/ko`의 색인을 다시 요청하고, 며칠 뒤 세 주소의 색인 여부를 확인합니다.

### WSL 안의 Claude Code 연결 (2026-12-24, 0.22.4에 포함)

- 계기: Windows에서 에이전트를 찾을 때 WSL 안은 보지 않는다는 사용자 의견을 받았습니다.
- 동작: 켜져 있는 WSL 배포판에 `~/.claude.json`이 있으면 에이전트 목록에 `claude-code@<배포판>`(표시 이름 "Claude Code (WSL: Ubuntu)")으로 나옵니다. 연결하면 그 안의 `claude mcp add`로 Windows용 `nabitab.exe`를 `/mnt/c/...` 경로로 등록하고 스킬도 설치합니다. 해제, 모두 연결, 스킬 자동 갱신도 됩니다. 코드는 `src/wsl.rs`에 있습니다.
- 꺼진 WSL은 목록을 보려고 켜지 않습니다. WSL이 없는 PC의 `wsl.exe`는 설치하겠냐고 묻고 기다리므로, 레지스트리에 등록된 배포판이 있을 때만 부릅니다. `claude`는 셸 설정이 PATH에 넣어 주는 경우가 많아 사용자의 로그인 셸(`$SHELL -lic`)에서 실행합니다.
- 검증: Ubuntu 26.04의 bash, zsh, fish에서 연결과 해제, 작은따옴표와 공백이 든 Windows 사용자 이름, claude가 없을 때와 없는 배포판의 오류 문구, WSL에서 페이지 열기·읽기·스크린샷, `claude mcp list`의 Connected를 확인했습니다. 시험용 Chromium의 연결 화면에서 해제와 연결 버튼을 눌렀고, 오래된 스킬이 호스트 시작 때 새로 쓰이는 것도 봤습니다. 스모크 테스트 75개 모두 통과. Claude Code에 로그인해 대화로 쓰는 시험과 WSL이 없는 PC에서의 시험은 하지 못했습니다.
- 지원하지 않는 것: 사이드 채팅에서 WSL의 Claude Code를 실행하는 것, WSL 안의 다른 에이전트(Codex 등).
- 시험용 WSL 배포판 Ubuntu(사용자 tester)를 새로 설치했고 꺼 두었습니다.

### 0.22.4 릴리스와 설치 명령 수정 (2026-12-24)

- 릴리스: GitHub 릴리스 v0.22.4(nabitab.exe, 키 포함 nabitab-extension.zip, SHA256SUMS.txt)를 게시하고 호스트를 0.22.4로 설치했습니다. 스모크 테스트 75개 모두 통과, 업데이트 내용이 4개 언어로 나오는 것도 확인했습니다. Mac 파일은 릴리스 이벤트로 시작한 실행이 Mac 러너 부족으로 네 번 취소되어, 같은 커밋(d33d054)을 push할 때 성공한 실행(51546960553)의 아티팩트를 받아 2026-12-24 19:20쯤 직접 붙였고, 공개 주소에서 받은 파일의 체크섬이 일치합니다.
- Mac 빌드 한 번만 하기(2026-12-24): 릴리스마다 push와 release 이벤트가 같은 커밋을 Mac에서 두 번 빌드하고 있었습니다. 이제 `.github/workflows/macos.yml`의 release 쪽(`attach`, 리눅스 러너)은 빌드하지 않고 같은 커밋의 push 빌드를 기다렸다가 그 결과를 릴리스에 붙입니다. push 빌드가 Mac 러너 부족으로 취소되면 스스로 다시 돌리고, 빌드 자체가 실패하면 멈춥니다. 직접 `gh run rerun`을 할 필요가 없습니다. 붙이는 단계는 성공(실제 저장소), 취소 뒤 재시도, 빌드 실패(가짜 `gh`)로 시험했습니다. 실제 릴리스 이벤트와 Actions 권한으로 다시 돌리는 것은 다음 릴리스에서 처음 확인하게 됩니다.
- 고친 문제: 0.20.4부터 0.22.3까지 릴리스의 `nabitab-extension.zip`에 맨 위 폴더가 없어, 한 줄 설치(install.ps1, install.sh)의 마지막 단계인 확장 풀기가 실패했습니다. 이때 기존 `~/.nabitab/extension` 폴더는 이미 지워진 뒤입니다. 도우미 설치와 에이전트 연결은 그 전에 끝나므로 웹스토어로 확장을 설치한 사용자는 실패 문구만 봅니다.
- **릴리스용 zip은 반드시 `nabitab-extension/` 폴더째 묶어야 합니다**(`extension`을 `nabitab-extension`이라는 이름으로 복사한 뒤 그 폴더를 압축). 웹스토어용 zip(`store/pack-extension.mjs`)은 지금처럼 폴더 없이 만듭니다. 릴리스 전에 임시 폴더에서 install.ps1의 같은 단계를 돌려 보십시오. 게시 직후 몇 분은 releases/latest 주소가 PowerShell에 이전 버전을 줄 수 있으므로 잠시 뒤 다시 확인합니다. 0.22.4는 실제 주소의 설치 명령으로 확장이 풀리는 것까지 확인했습니다(크롬 등록과 에이전트 연결 단계는 건너뛰고 시험).
- 웹스토어: 0.22.3이 공개된 상태에서 store/dist/nabitab-extension-0.22.4.zip(키 제거)을 올려, 자동 게시를 켠 채 2026-12-24 17:40에 제출했습니다(검토 대기 중). 권한과 설명은 그대로입니다. 대시보드가 구글 본인 인증을 요구하면 사용자가 직접 로그인해야 합니다.
- 웹스토어 검토 시간(지난 기록): 0.22.1은 제출한 날 22:54에 공개되었고, 0.20.8은 2시간 안, 0.22.0은 약 4시간 안, 0.22.2와 0.22.3은 반나절 안에 공개된 것을 확인했습니다. 구글 안내는 대부분 며칠, 길면 몇 주입니다.
- 새 WSL 기능은 호스트에 있으므로 웹스토어 심사와 관계없이 설치 명령을 다시 실행하면 쓸 수 있습니다.

### 설치 명령의 마지막 단계를 웹스토어로 변경 (2026-12-24, 배포함)

- `site/install.ps1`과 `install.sh`가 확장을 `~/.nabitab/extension`에 푸는 대신, 크롬으로 웹스토어 페이지를 엽니다(크롬을 찾지 못하면 기본 브라우저). 이제 릴리스의 `nabitab-extension.zip`은 설치 명령이 쓰지 않고, 직접 불러오려는 사용자용으로만 올립니다.
- 예전에 폴더로 불러온 사용자는 웹스토어판을 추가하면 확장이 두 개가 되므로, `~/.nabitab/extension`이 있으면 먼저 제거하라는 안내를 보여 줍니다. 그 폴더는 지우지 않습니다.
- README 4개 언어, 사이트와 확장 패널의 "에이전트에게 설치 맡기기" 프롬프트도 같은 내용으로 바꿨습니다. 패널 문구(`ui/src/nav.ts`)는 다음 확장 릴리스부터 사용자에게 보입니다.
- 검증: 임시 홈 폴더에서 두 설치 명령을 새 설치, 기존 폴더 있음, 크롬을 찾지 못함 상황으로 돌렸고(크롬 등록과 에이전트 연결은 건너뜀), Mac 명령은 가짜 uname·open으로 체크섬 불일치까지 확인했습니다. 실제 Mac에서는 시험하지 못했습니다. 배포한 주소의 파일이 저장소와 같습니다.

### 패널에서 끝난 일 구분하기 (2026-12-24, 0.23.0에 포함)

- 계기: 창이 열려 있으면 끝난 일인지 알 수 없고, 보낸 페이지로 그다음에 무엇을 할지 이어지지 않는다는 사용자 의견을 받았습니다. 시안을 보여 주고 승인받은 뒤 만들었습니다.
- 작업 공간 나누기(`ui/src/PopupView.tsx`의 `phaseOf`): **내 차례**(에이전트가 넘겼거나 사용자가 멈춘 것), **작업 중**(명령이 돌고 있거나 마지막 명령 뒤 30초 안, 창 위 상태 표시와 같은 기준), **끝났거나 쉬는 중**. 위쪽 숫자도 같은 기준으로 셉니다. "모두 닫기"는 쉬는 것만 닫고, "전체 정지"는 작업 중인 것이 둘 이상일 때 나옵니다.
- `task` 명령(CLI, MCP 도구): `task start <하는 일>`과 `task done [결과]`입니다. `background.js`의 `tasks`에 두고 `chrome.storage.session`의 `spaces`에 함께 저장합니다. 창을 열기 전에도 받을 수 있습니다. 끝났다고 한 뒤 탭에서 일하는 명령이 오면 끝남 표시를 거둡니다(`noteWork`). 창 위 상태 표시에도 "작업 끝남"이 나옵니다. MCP 안내문과 스킬에 쓰는 법을 넣었으며, 알리지 않는 에이전트는 조용해진 시간만 보입니다.
- 에이전트 이름: MCP는 `initialize`의 `clientInfo`(title, 없으면 name)에서, CLI는 `CLAUDECODE` 환경 변수가 있으면 "Claude Code"로 정해 명령마다 `agent`로 보냅니다. 다른 에이전트가 CLI로 쓰면 이름 없이 공간 이름만 나옵니다.
- 보낸 페이지: 안 읽은 것만 보이고(5개까지, 나머지는 개수) 읽은 것은 접어 둡니다. "이 n개로 채팅 시작"은 `chrome.storage.session`의 `chatInbox`에 창 번호를 적고 사이드 채팅을 엽니다. 그 창의 채팅이 새 대화에 항목을 붙이고, 보낼 때 본문(모두 합쳐 60,000자까지)을 `<sent_items>`로 함께 보낸 뒤 그 항목만 읽음으로 표시합니다.
- 검증: 스모크 테스트 77개(새 시험 2개 포함)와 단위 시험 1개 통과. 시험용 Chromium에서 패널 흐름 21개를 확인했고, 사이드 채팅으로 실제 메시지를 보내 붙인 본문을 읽고 답하는 것과 페이지 위 패널의 버튼으로 크롬 사이드 패널이 열리는 것을 확인했습니다. 4개 언어 화면도 봤습니다. 창 없는(headless) Chromium에서는 작업 공간을 열 때 호스트 연결이 끊겨 창을 띄워 시험해야 합니다. 여러 시험을 동시에 돌리면 간격 시험이 느려져 실패할 수 있습니다.
- 적용: 이 PC의 호스트는 이 빌드로 설치했습니다. 사용자 크롬의 확장은 다른 세션이 쓰고 있어 다시 불러오지 않았으므로, 크롬을 껐다 켜야 적용됩니다.
- 도구 `task`는 새 호스트에, 화면은 새 확장에 있습니다.
- 참고: 사이드 채팅에서 공유할 수 없는 탭의 안내 문구가 붉은 상자로 보입니다. `chat.css`의 `.off`(연결 안 됨 상자)가 `.share-t.off`에도 걸리기 때문이며, 이번에 고치지 않았습니다.

### 사이트 방문 통계 (2026-12-25, 배포함)

- 버셀 프로젝트의 Web Analytics는 12월 24일부터 켜져 있었지만 사이트에 방문을 세는 코드가 없어 기록이 없었습니다. `site/index.html`에 `/_vercel/insights/script.js`를 넣고 언어별 페이지를 다시 만들어 배포했습니다. 개인정보처리방침 페이지에는 넣지 않았습니다.
- 확인: 사용자 크롬으로 `/`와 `/ko`를 열어 전송(200)을 보고, 버셀 통계에서 방문자 1명, 조회 2회를 확인했습니다. 통계는 https://vercel.com/teach97/nabitab/analytics 에서 봅니다. 버셀 MCP 커넥터는 이 팀의 프로젝트를 찾지 못하므로 `vercel api`로 조회합니다.
- 개인정보처리방침(`site/privacy.html`, `store/privacy-policy.md`)의 "분석 도구를 쓰지 않습니다"를 확장과 네이티브 호스트에 한정하고, 소개 사이트가 방문 통계를 쓴다는 절을 넣었습니다. 사이트의 "내 컴퓨터 안에서만" 설명도 확장에 대한 말임을 밝혔습니다. **확장에는 분석 도구가 없으며, 앞으로도 넣으려면 두 문서와 웹스토어의 개인정보 항목을 함께 고쳐야 합니다.**
- **사이트 배포 방법이 바뀌었습니다(2026-12-25).** 버셀 프로젝트가 GitHub 저장소와 연결되어, main에 push하면 `site/`가 자동으로 배포됩니다(버셀 설정의 Root Directory를 `site`로 지정). 따로 `vercel deploy`를 할 필요가 없고, `site/` 폴더에서 실행하면 `site/site`를 찾다가 실패합니다. 문구를 고친 뒤 `node site/build-lang.mjs`를 실행하는 것은 그대로입니다. 문제가 생기면 `vercel promote <직전 배포 주소>`로 되돌립니다. 저장소 연결 직후 이 설정이 비어 있을 때 push해 사이트가 1분 남짓 404였던 적이 있습니다.
- 버셀 문서 기준으로 무료(Hobby) 요금제는 월 50,000건, 최근 1개월까지 보여 주며, 버튼 클릭 같은 맞춤 이벤트는 쓸 수 없습니다.

### 영어 데모 영상 (2026-12-25)

- 25.4초짜리 영어 데모 영상을 README 4개 언어와 소개 사이트에 넣었습니다. 12월 16일에 넣었다가 지운 영상과는 다른 새 영상입니다.
  - README: `assets/demo.webp`(소리 없음, 960px, 12fps, 약 5MB)를 맨 위에 두고, 누르면 사이트의 `#video`로 갑니다.
  - 사이트: 첫 화면 아래 `#video` 구역입니다. 영상은 `site/media/nabitab-demo.mp4`(약 8.6MB), 표지는 `site/img/demo-poster.webp`입니다. `preload="none"`이라 재생을 눌러야 내려받고, 끝나면 표지로 돌아갑니다. 문구 키는 `film.title`, `film.play`, `film.note`입니다.
- 가상의 가게 앱에서 실제 Claude Code가 Nabitab으로 문의를 열고, 환불 버튼 앞에서 승인을 받고, 답장을 보내는 장면입니다. 커서와 두 창의 배치는 합성이고, 빨리 돌린 구간에는 "Sped up"을 표시했습니다. 목소리와 음악은 구글 AI로 만들었으며, 이 사실을 사이트의 영상 아래에 적었습니다.
- 원본, Demofy 프로젝트, 제작 스크립트는 저장소에 올리지 않은 `nabitab-demo/` 폴더에 있습니다(`nabitab-demo/README.md` 참고).
- ffmpeg로 WebP를 만들 때는 `-quality`가 무시되므로 `-q:v`를 쓰십시오. 그대로 두면 화질이 크게 떨어집니다.

### PC가 바쁠 때 응답이 멈추던 문제 (2026-12-25, 0.23.0에 포함)

- 증상: `status`처럼 가벼운 명령까지 35초 동안 답이 없다가 "확장 프로그램이 시간 안에 응답하지 않았습니다"로 끝나고, 크롬이 확장을 다시 띄우면 돌아왔습니다.
- 원인: 크롬은 열린 문서가 없는 확장의 프로세스를 가장 낮은 우선순위(Idle, 절전 제한)로 돌립니다. PC가 바쁘면 서비스 워커가 CPU를 받지 못합니다. 크롬에 확장 서비스 워커의 우선순위를 올리는 기능(`ExtensionServiceWorkerVoter`)이 있지만 소스에는 기본으로 꺼져 있습니다. 실제 크롬이 멈추는 순간을 잡은 것은 아니며, 시험용 Chromium에서 같은 증상을 재현해 확인했습니다. 다른 명령은 되는데 하나만 멈춘 기록도 있어, 모든 무응답이 이 원인은 아닙니다.
- 수정 1: `background.js`가 시작할 때 빈 문서(`extension/offscreen.html`)를 하나 열어 보통 우선순위를 유지합니다. `offscreen` 권한을 추가했으며, 권한 경고문은 전과 같습니다(`getPermissionWarningsByManifest`로 비교).
- 수정 2: 호스트가 명령에 제한 시각(`until`)을 함께 보내고, 확장은 그 시각이 지난 명령을 실행하지 않습니다. 전에는 시간 초과로 알린 명령이 뒤늦게 실행되어, 에이전트가 다시 보내면 두 번 처리될 수 있었습니다. 시간 초과 안내에도 페이지 상태를 확인한 뒤 다시 시도하라는 말을 넣었습니다.
- 확인: 확장 프로세스와 부하를 코어 하나에 묶고 `status`를 보냈을 때 고치기 전 1.4~11.2초, 고친 뒤 18번 모두 0.03초 안이었습니다. 확장을 얼려 시간 초과시킨 명령은 고치기 전에는 풀린 뒤 실행됐고, 고친 뒤에는 실행되지 않았습니다.
- 우선순위를 시험할 때는 Chromium에 `--disable-field-trial-config`를 붙이십시오. 없으면 위 기능이 켜져 문제가 재현되지 않습니다.
- `createDocument`의 `reasons`에는 이 용도에 맞는 값이 없어 `WORKERS`를 쓰고 실제 이유를 `justification`에 적었습니다. 웹스토어 검토에서 지적받을 수 있습니다.

### 0.23.0 릴리스 (2026-12-25)

- GitHub 릴리스 v0.23.0(커밋 f69f450)을 게시하고 이 PC의 호스트를 0.23.0으로 설치했습니다. 공개 주소에서 받은 파일의 체크섬이 일치합니다. 패널 개편, 바쁠 때 멈추던 문제 수정, 늦은 명령을 실행하지 않는 수정이 들어 있습니다.
- 검증: 스모크 테스트 77개 모두 통과(새 호스트와 새 확장), 설정의 업데이트 내용을 4개 언어로 확인했습니다. 사용자가 PC를 쓰는 중이라 `CreateDesktop`으로 만든 보이지 않는 데스크톱에서 돌렸습니다. 이렇게 하면 창이 사용자 화면에 뜨지 않습니다. 시험용 Chromium이 새 호스트를 쓰게 하려면 `HKCU\Software\Chromium\NativeMessagingHosts\com.nabitab.host`에 임시로 등록하고 시험 뒤 지웁니다.
- 웹스토어: 0.22.4가 공개된 상태에서 `store/dist/nabitab-extension-0.23.0.zip`(키 제거)을 올리고, 개인정보 보호 관행에 새 권한 `offscreen`의 사유(`store/listing.md`)를 넣어 자동 게시를 켠 채 2026-12-25 23:33에 제출했고, 다음 날 통과해 공개됐습니다(2026-12-26 03:05에 이 PC의 웹스토어 판이 0.23.0으로 자동 업데이트된 것을 확인). 나머지 권한 사유와 설명은 그대로입니다.
- 권한 사유 입력칸은 Sightline의 백그라운드 입력(컨트롤 ID 지정)으로 값이 들어가고 저장됩니다. 창이 앞으로 나오지 않았습니다.
- Mac: `nabitab-macos`와 체크섬이 릴리스에 붙었습니다(릴리스 실행 성공).

### 크롬이 켜져 있는데 연결이 끊긴 채 돌아오지 않던 문제 (2026-12-26, 0.23.1에 포함)

- 증상: 크롬과 호스트가 모두 실행 중인데 CLI와 MCP가 "확장이 호스트에 연결되지 않았습니다"만 반환했습니다. `~/.nabitab/sessions/`가 비어 있었고, 확장을 새로고침해야 돌아왔습니다(2026-12-26 16:59:58에 발생).
- 원인: CLI는 명령마다 호스트에 300ms 연결 시험을 하고, 한 번 실패하면 죽은 호스트로 보고 연결 정보 파일을 지웠습니다. 호스트는 확장이 처음 연결할 때만 그 파일을 쓰므로, 살아 있어도 다시 만들지 않았습니다. 2초 전인 16:59:56에 Windows가 로컬 포트 충돌로 연결에 실패했다는 경고(Tcpip 4227)를 남겼습니다. 이 경고가 그 한 번의 실패로 보이지만, 같은 연결이었는지까지는 확인하지 못했습니다.
- 수정(`src/main.rs`): 연결을 세 번까지 시도한 뒤에만 죽은 것으로 봅니다(`dial`). 호스트는 1초마다 자기 연결 정보 파일을 확인해 없으면 다시 씁니다. 이미 실행 중인 이전 버전의 MCP 서버가 파일을 지워도 돌아옵니다.
- 검증: 살아 있는 호스트에 연결할 수 없는 상태를 만들면 수정 전에는 풀린 뒤에도 계속 끊겨 있고, 수정 뒤에는 약 1초 만에 연결됩니다. 강제 종료한 호스트의 파일은 전처럼 지워집니다. `node tests/session-smoke.mjs`가 이 동작을 확인합니다(수정 전 버전에서는 실패).

### 0.23.1 릴리스 (2026-12-26, 호스트만)

- GitHub 릴리스 v0.23.1(커밋 9444b11)을 게시했습니다. 공개 주소에서 받은 파일의 체크섬이 일치합니다. 위 연결 문제의 수정만 들어 있습니다.
- 확장은 0.23.0 그대로이므로 웹스토어에 제출하지 않았습니다. `extension/manifest.json`과 `ui/src/updates.ts`도 올리지 않았습니다. 호스트와 확장의 버전을 비교하는 코드는 없습니다.
- 검증: 스모크 테스트 77개 모두 통과. 첫 실행에서는 다른 프로그램이 CPU를 99% 쓰고 있어 시간에 걸리는 2개(다운로드 완료 대기, 읽기 동작 350ms 이내)가 실패했고, 다시 돌리니 통과했습니다. 같은 부하에서 로컬 연결은 최대 24ms여서 연결 재시도가 원인이 아님을 확인했습니다.
- 이 PC에는 설치만 했습니다. 다른 작업 공간이 열려 있어 확장을 다시 불러오지 않았으므로, 크롬을 다시 시작하면 0.23.1 호스트가 실행됩니다. 지금 실행 중인 호스트에도 같은 수정이 들어 있습니다.
- Mac: `nabitab-macos`와 체크섬이 릴리스에 붙었습니다(2026-12-27 확인).

### 확장만 설치한 사용자에게 도우미 설치 안내 열기 (2026-12-27, 0.23.2, 확장만)

- 배경: 웹스토어에서 확장만 추가하면 아무 안내도 뜨지 않았고, 툴바 아이콘을 눌러야 설치 명령이 보였습니다. 설정 화면에는 설치 명령이 없었습니다.
- 처음 설치했을 때(`onInstalled`의 `reason`이 `install`) 1초 뒤에도 도우미와 연결되어 있지 않으면 설정 화면(`ui/options.html`)을 새 탭으로 한 번 엽니다. 도우미가 있거나, 확장이 업데이트되거나 다시 불러와질 때는 열지 않습니다.
- 설정의 에이전트 화면은 도우미가 연결될 때까지 설치 명령만 보여 주고, 연결되면 저절로 에이전트 목록으로 바뀝니다. 안내는 툴바 패널과 같은 컴포넌트(`ui/src/sections.tsx`의 `Setup`)를 씁니다. 패널의 복사 버튼은 이제 보안 연결이 아닌(http) 페이지에서도 동작합니다.
- 확장만 바뀌어 `extension/manifest.json`과 `ui/src/updates.ts`를 0.23.2로 올렸습니다. 도우미는 0.23.1 그대로이므로 GitHub 릴리스는 새로 만들지 않았습니다. 업데이트 내용에는 0.23.1의 연결 수정도 함께 적어, 기존 사용자가 설치 명령을 다시 실행하도록 안내합니다.
- 검증: 화면 없는 Chromium에서 도우미가 없으면 안내 탭 1개(약 1.2초 뒤), 있으면 0개, 다시 불러온 뒤 0개. 도우미를 나중에 등록하면 약 4초 안에 에이전트 목록으로 바뀝니다. 복사 버튼과 4개 언어 화면을 확인했고, 스모크 테스트 77개가 모두 통과했습니다. macOS 화면은 확인하지 않았습니다.
- 웹스토어: 0.23.0이 공개된 상태에서 `store/dist/nabitab-extension-0.23.2.zip`(키 제거)을 올려, 자동 게시를 켠 채 2026-12-27 02:55에 제출했고, 통과해 공개됐습니다(2027-01-01에 공개 버전이 0.23.2임을 확인). 권한과 설명은 그대로입니다.
- 시험할 때 주의: 도우미에 연결된 확장의 언어는 `~/.nabitab/lang`에 적혀 CLI와 MCP의 언어가 됩니다. 시험용 프로필에서 언어를 바꿨다면 연결하기 전에 되돌리십시오.

### 사용자 탭만 다룰 때 빈 창이 생기고 차단 확인이 빠지던 문제 (2027-01-01, 0.23.3, 확장만)

- 계기: GitHub 이슈 #1(bcong). 작업 공간이 없을 때 `--tab`으로 사용자 탭을 지정하면 about:blank 창이 생겼습니다. 이슈의 수정안 세 가지를 모두 `extension/background.js`에 넣었습니다.
  - `resolveTab`: 탭 번호를 지정한 명령은 작업 공간 창을 만들지 않습니다.
  - 차단 사이트 확인(`onMessage`): 작업 공간이 없어도 탭 번호가 있으면 확인합니다. **0.23.2까지는 작업 공간이 없을 때의 첫 명령이 차단 사이트와 Nabitab 설정 접근 확인을 건너뛰었습니다.** 시험용 Chromium에서 차단한 사이트의 본문 읽기와 버튼 클릭이 실제로 되는 것을 확인했습니다.
  - `approveAction`: 승인을 띄울 작업 공간 창이 없으면 먼저 엽니다.
- 검증: 새 시험 `node tests/user-tab-smoke.mjs`(임시 프로필의 Chromium을 직접 띄움, 창이 뜨므로 보이지 않는 데스크톱에서 실행)가 수정 전에는 12개 중 9개 실패, 수정 뒤에는 모두 통과합니다. `tests/mcp-smoke.mjs` 77개도 모두 통과했습니다.
- 확장만 바뀌어 `extension/manifest.json`과 `ui/src/updates.ts`만 0.23.3으로 올렸습니다. 도우미는 0.23.1 그대로이므로 GitHub 릴리스는 새로 만들지 않았습니다.
- 웹스토어: 0.23.2가 공개된 상태에서 `store/dist/nabitab-extension-0.23.3.zip`(키 제거)을 올려, 2027-01-01 20:30에 제출했다가, 0.23.4로 합치려고 사용자 승인을 받아 검토를 취소했습니다. 0.23.3은 공개되지 않습니다.
- 이때 남겨 둔 두 가지(창 없이 일할 때의 정지, `net`·`log`의 차단 확인)는 0.23.4에서 고쳤습니다.

### 사용자 탭 작업의 정지와 net·log 차단 확인 (2027-01-01, 0.23.4, 확장만)

- 사용자 탭만 다루는 작업: 작업 공간 창이 없으면 창 위 표시도 없어 멈출 방법이 없었습니다. `background.js`의 `guests`(이름 → 마지막 탭, 도는 명령 수, 마지막 시각, 정지 여부)에 적고 툴바 패널에 **내 탭**으로 보여 줍니다. 정지·재개·전체 정지가 되고, 줄을 누르면 그 탭으로 갑니다. 목록에서 빼도 탭은 닫지 않습니다. 사용자 탭 위에는 여전히 아무 표시도 넣지 않습니다.
  - 차단 확인을 통과한 명령만 적습니다. 그 작업에 창이 생기면 `spaces`로 옮겨 가며, 멈춘 상태도 이어받습니다.
  - 멈춘 것은 에이전트가 `release`, `open`, 확장 다시 불러오기로 풀 수 없습니다. `reclaim`은 창이 있는 작업과 같고, 수동 승인이면 창을 열어 묻습니다.
- `net`과 `log`를 `NO_TAB`에서 빼 차단 사이트와 Nabitab 설정 접근 확인을 받게 했습니다. `stop`은 내용을 읽지 않으므로 막지 않습니다. 기록하던 탭이 차단 사이트로 넘어가면 기록을 멈춥니다(전에는 그 사이트의 응답을 나중에 읽을 수 있었습니다).
- 검증: `tests/stop-smoke.mjs` 21개(실제 패널 화면의 정지·재개 버튼 포함)와 `tests/user-tab-smoke.mjs` 12개 모두 통과, 0.23.3에서는 앞의 시험이 16개 실패합니다. `tests/mcp-smoke.mjs` 77개도 통과했습니다. 두 시험의 실행기는 `tests/chromium.mjs`이며, 서로 독립적이라 동시에 돌릴 수 있습니다.
- 시험할 때 주의: 개발자 모드가 꺼진 시험용 Chromium에서 `reload`하면 크롬이 개발용 확장을 꺼 버려 다시 연결되지 않습니다. 이전 버전도 같으며, 시험에서는 먼저 개발자 모드를 켭니다.
- 확장만 바뀌어 `extension/manifest.json`과 `ui/src/updates.ts`만 0.23.4로 올렸습니다. 도우미는 0.23.1 그대로이고 GitHub 릴리스는 만들지 않았습니다.
- 웹스토어: 0.23.2가 공개된 상태에서 `store/dist/nabitab-extension-0.23.4.zip`(키 제거)을 올려, 자동 게시를 켠 채 2027-01-01 20:40에 제출했고, 같은 날 22:53에 공개된 것을 확인했습니다. 권한과 설명은 그대로입니다. 이슈 #1에 답하고 닫는 일이 남아 있습니다.
- 검토 대기 중에는 새 패키지를 올릴 수 없습니다. 오른쪽 위 점 세 개 메뉴의 **리뷰 취소**로 되돌린 뒤 올리며, 같은 메뉴의 **게시 취소**는 공개된 확장을 내리는 것이므로 누르지 마십시오.

## 다음 후보 작업

- CLI·MCP 출력 메시지의 영어화(현재 한국어).

## 주의 사항

- Claude 데스크톱 앱 안에서 `nabitab install`을 실행하면 레지스트리가 가상화되어 크롬이 등록 내용을 보지 못합니다. 터미널 패널이나 일반 PowerShell에서 실행하십시오.
- 개발용 확장 ID는 `manifest.json`의 `key`로 고정되어 있으며 `src/main.rs`의 `EXTENSION_IDS` 첫 항목과 일치해야 합니다. 웹스토어 ID는 첫 업로드 뒤 같은 목록에 추가합니다.
- 시험용 Chromium을 `--lang=ja` 등으로 띄워 개발용 확장을 불러오면 이 PC의 호스트에 연결되어 `~/.nabitab/lang`이 그 언어로 바뀝니다. 언어 시험 뒤에는 원래 언어(ko)로 되돌리십시오.
- 웹스토어 대시보드의 설명 입력칸은 Sightline의 백그라운드 타자를 받지 않습니다. UI 자동화로 값을 넣으면 창이 앞으로 나와 사용자가 누른 키가 섞일 수 있으므로, 제출 전에 페이지를 새로고침해 저장된 설명을 `store/listing.md`와 비교하십시오.
