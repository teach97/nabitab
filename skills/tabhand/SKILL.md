---
name: tabhand
description: Use when a browser task needs the user's own logged-in Chrome (Instagram, X, Gmail, or any site signed in there), when mcp__tabhand__* tools or the tabhand CLI are available, or when ego-browser, Playwright, or a fresh browser would lack the user's login. 로그인된 크롬, 내 계정, 인스타, X, SNS 조작·읽기.
---

# Tabhand

## 개요

Tabhand는 사용자의 실제 크롬 프로필(로그인 상태 포함)을 에이전트 전용 창에서 조작합니다. ego-browser와 Playwright는 사용자 크롬의 로그인을 쓰지 못하므로, 사용자 계정이 필요한 작업은 Tabhand를 씁니다.

- MCP 도구(`mcp__tabhand__*`)가 있으면 그것을 씁니다. 작업 공간은 서버마다 자동으로 나뉘고, 서버가 끝나면 창이 닫힙니다.
- 없으면 CLI를 씁니다: `C:\Users\rlagn\.tabhand\tabhand.exe --space <작업 이름> <명령>`. 전체 명령은 `tabhand help`로 확인합니다.
- 먼저 연결을 확인합니다(CLI `status`, MCP는 `tabs`). 연결되지 않았으면 크롬이 켜져 있는지 사용자에게 묻고 멈춥니다.

## 기본 흐름

1. `navigate`(CLI `open`)로 엽니다. SNS 피드는 몇 초 뒤에 채워지므로 `wait`로 항목 선택자나 텍스트를 기다립니다.
2. 읽기는 `text`·`extract`·`collect`를 먼저 씁니다. 화면 확인이 필요할 때만 `screenshot`을 쓰고, 가능하면 `target`으로 요소 하나만 찍습니다.
3. 조작은 `snapshot`의 참조(e12)나 선택자(`text=`, `role=button[name="…"]`, `css=`)로 합니다. 페이지가 바뀌면 참조가 만료되므로 `snapshot`을 다시 합니다.
4. 결과는 `snapshot`이나 `text`로 확인한 뒤 보고합니다.
5. CLI로 연 공간은 끝나면 `release`로 닫습니다. 사용자가 결과를 보길 원하면 남겨 둡니다.

## 사용자 제어

| 상황 | 할 일 |
|---|---|
| 로그인 화면, CAPTCHA, 2단계 인증 | 입력하거나 우회하지 않습니다. `handoff`로 넘기고 사용자에게 할 일을 알린 뒤 멈춥니다. |
| 도구가 "사용자가 쓰는 중입니다"를 돌려줌 | 사용자가 에이전트 창을 직접 쓰고 있다는 뜻입니다. 다시 시도하거나 기다리지 않습니다. 읽기 도구(`snapshot`, `text`, `extract`, `screenshot`)는 그대로 쓸 수 있습니다. 조작이 필요하면 사용자에게 끝났는지 묻습니다. |
| 사용자가 끝났다고 답함 | 그때만 `reclaim`하고 `snapshot`부터 다시 합니다. 마무리 정리를 위해 `reclaim`하지 않습니다. |

## SNS 쓰기 동작

- 인스타그램·X·페이스북·스레드에서는 쓰기 동작 사이에 1~3초 간격이 자동으로 들어갑니다. `pace`로 끄거나 줄이지 않습니다.
- 사용자가 요청한 만큼만 합니다. 좋아요·팔로우·DM·게시를 여러 건 반복하는 일은 건수와 대상을 사용자에게 먼저 확인합니다.
- 좋아요·팔로우처럼 눌러서 상태가 바뀌는 버튼은 먼저 현재 상태를 확인해, 이미 켜져 있으면 누르지 않습니다.

## 결과 해석

- "DOM 이벤트로 대체했습니다"가 붙으면 창이 가려져 실제 입력 대신 대체 경로를 쓴 것입니다. 사이트가 동작을 무시하면 `handoff`로 창을 보이게 해 달라고 합니다.
- "대화상자가 열렸습니다"가 나오면 `dialog`로 수락·취소한 뒤 계속합니다.

## 디버깅 기능

- `network`(XHR 응답 읽기)와 `logs`는 기록하는 동안 크롬에 디버깅 안내 바를 띄웁니다. 다 쓰면 `stop`합니다.
- `logs`의 `console: true`와 `cdp Runtime.enable`은 사이트가 자동화를 알아챌 수 있으므로 SNS에서는 쓰지 않습니다. 사용자의 웹앱을 디버깅할 때만 씁니다.
