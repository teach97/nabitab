# 에이전트 작업 벤치마크 (2026-12-14)

[English](README.md) | **한국어**

Claude 에이전트가 브라우저 도구 하나만으로 실제 웹 작업을 처음부터 끝까지 수행했을 때의 작업당 시간, 완전 성공률, 작업당 비용을 비교합니다. ego lite 홈페이지의 세 가지 지표와 같은 방식입니다.

![에이전트 작업 벤치마크](benchmark-agent.png)

## 결과 (20개 작업 × 5개 도구 × 3회 = 300회)

| 도구 | 완전 성공률 | 작업당 평균 시간 | 작업당 평균 비용 | 평균 턴 수 |
|---|---|---|---|---|
| **Nabitab 0.14.1** | **100% (60/60)** | **9.8초** | **$0.0018** | 7.7 |
| ego lite 0.6.4 | 95.0% (57/60) | 20.7초 | $0.0035 | 7.2 |
| Aside 2.0 | 93.3% (56/60) | 13.3초 | $0.0020 | 4.8 |
| playwright-cli 0.1.22 | 75.0% (45/60) | 17.2초 | $0.0020 | 6.0 |
| agent-browser 0.38.2 | 75.0% (45/60) | 20.9초 | $0.0037 | 8.8 |

| 작업 종류 | Nabitab | playwright-cli | agent-browser | ego | Aside |
|---|---|---|---|---|---|
| 시험 사이트 12개 | 36/36 | 36/36 | 36/36 | 36/36 | 36/36 |
| 공개 사이트 2개 | 6/6 | 6/6 | 6/6 | 6/6 | 6/6 |
| 봇 차단 3개 | 9/9 | 3/9 | 3/9 | 9/9 | 8/9 |
| 로그인 3개 | 9/9 | 0/9 | 0/9 | 6/9 | 6/9 |

실패 내역:

- playwright-cli, agent-browser: Reddit·G2 접속 차단, X·인스타그램·Gmail은 로그인 없음.
- ego: X에서 다른 계정으로 로그인되어 있어 오답(ego 자체 프로필 기준).
- Aside: Gmail은 Aside 프로필에 로그인되어 있지 않음, G2는 3회 중 1회 차단.

## 방법

- 실행: `node bench/agent/run.mjs [--tools …] [--tasks …] [--reps 3] [--model haiku]`, 보고서: `node bench/agent/report.mjs`.
- 에이전트: `claude -p`(Claude Code 2.1.337, 모델 haiku), `--setting-sources project --strict-mcp-config --disable-slash-commands`로 사용자 설정·스킬·다른 MCP 서버를 모두 뺐습니다. 각 도구의 공식 사용 안내서만 시스템 프롬프트에 붙였습니다(Nabitab은 `skills/nabitab/SKILL.md`).
- 도구 권한: MCP 도구는 해당 서버 도구와 Read만, CLI 도구는 해당 CLI의 Bash 호출과 Read만 허용했습니다.
- 채점: 에이전트의 마지막 줄 `ANSWER:`를 정답과 비교합니다. `BLOCKED`는 실패입니다.
  - 시험 사이트([site.mjs](site.mjs))는 실행마다 정답 코드를 새로 정해, 페이지를 실제로 조작해야만 맞힐 수 있습니다.
  - 로그인 작업의 정답(계정 이름)은 저장소 밖의 `~/.nabitab/agentbench-expected.json`에 두고, 원자료에는 답을 `(가림)`으로 기록합니다.
- 시간: 에이전트 실행 시작부터 끝까지의 실제 시간입니다.
- 비용: Claude Code가 보고한 API 정가 기준 금액(`total_cost_usd`)입니다. 구독 요금제에서 실제로 청구되는 금액은 아닙니다.

## 작업 목록

| 종류 | 작업 |
|---|---|
| 시험 사이트 | 폼 제출, 단계형 마법사(늦게 나타나는 버튼), 다른 출처 iframe, 중첩 Shadow DOM, confirm·prompt 대화상자, 무한 스크롤에서 57번째 항목, 표 5쪽 합계, 리치 편집기, 파일 업로드, 팝업 창 인증, 호버 메뉴, 끌어 놓기 |
| 공개 사이트 | Wikipedia(Rust 첫 공개 연도), GitHub(Playwright 라이선스) |
| 봇 차단 | Reddit 스레드 작성자, G2 리뷰 페이지 제목, nowsecure(Cloudflare) 본문 |
| 로그인 | X·인스타그램·Gmail의 내 계정 이름 |

## 한계

- 모델은 haiku 하나만 썼습니다. 더 큰 모델에서는 시간과 비용이 달라집니다.
- ego 홈페이지의 수치(ego 398초, 93.5% 등)는 다른 작업 목록과 모델로 잰 것이라 이 표와 직접 비교할 수 없습니다.
- nowsecure 작업은 처음에 "큰 제목 문구"를 물었다가 답이 모호해 "BY 바로 뒤의 단어"로 바꾼 뒤 전체를 다시 실행했습니다.
- 로그인 작업은 각 도구가 쓰는 프로필의 상태에 따라 결과가 달라집니다. Nabitab은 사용자 크롬, ego·Aside는 각자의 프로필, playwright-cli·agent-browser는 빈 브라우저 기준입니다.
- 원자료: [results/2026-12-14T10-56-56-072Z.json](results/2026-12-14T10-56-56-072Z.json)
