# WebArena-Verified 벤치마크 (2026-12-16)

Nabitab MCP 도구만 사용하는 Claude Code 에이전트가 WebArena-Verified의 하드 태스크를 얼마나 정확하고 빠르게, 얼마의 비용으로 수행하는지 측정한 기록입니다.

## 결과

| 지표 | 값 |
|---|---|
| 성공률 | **64.8% (46/71)** |
| 95% 신뢰구간(Wilson) | 53.2% ~ 74.9% |
| 태스크당 평균 시간 | 44.4초 (중앙값 26.0초, p95 150.8초, 최대 480.3초) |
| 태스크당 평균 비용 | $0.0064 |
| 평균 턴 수 | 18.0 |
| 채택 실행 총비용 | $0.4551 |

예비 실행(파일럿, 스모크, 상태값 수정 후 재실행)을 포함한 전체 지출은 약 $0.57입니다.

### 사이트별

| 사이트 | 성공 | 성공률 | 95% CI |
|---|---|---|---|
| GitLab | 15/16 | 93.8% | 71.7% ~ 98.9% |
| Magento 관리자 | 15/24 | 62.5% | 42.7% ~ 78.8% |
| Magento 스토어 | 14/25 | 56.0% | 37.1% ~ 73.3% |
| Reddit(Postmill) | 2/6 | 33.3% | 9.7% ~ 70.0% |

### 실패 25건 분류

| 유형 | 건수 | 내용 |
|---|---|---|
| 데이터 불일치 | 21 | 응답 형식은 맞지만 값이 틀림 |
| 포기·오류 응답 | 2 | 108(FAILED), 807(UNKNOWN_ERROR) |
| 시간 초과 | 1 | 184 (480초 상한 초과) |
| 상태값 오판 | 1 | 491 (지원되지 않는 작업을 SUCCESS로 응답) |

주요 실패 사례:

- 합계를 물었는데 구성 요소를 나열함: 193, 197, 320, 323.
- 목록 일부 누락 또는 중복: 21, 116, 163.
- 최댓값을 잘못 읽음: 124(298 대신 1496), 226(375.19 대신 216.32).
- 지원되지 않는 작업(`ACTION_NOT_ALLOWED_ERROR`)을 성공으로 오판: 491, 807.

## 측정 대상

- 벤치마크: [WebArena-Verified](https://servicenow.github.io/webarena-verified/) v1.2.3 (ServiceNow)
- 평가기 체크섬: `35c3385b1db4b3378657589f95f50defd4234bd36e5b93d44733fd561b01db4e`
- 데이터 체크섬: `d65275660814663375028e9017e1f929e3c38321041b125795e2713b52243d30`
- 서브셋: 하드 서브셋 258개 중 (1) `NetworkEventEvaluator`가 없고 (2) shopping, shopping_admin, reddit, gitlab만 쓰는 71개
- 에이전트: Claude Code 2.1.337, 모델 haiku, Nabitab MCP 도구와 Read만 허용
- Nabitab: `nabitab.exe` SHA-256 `75a9ae909c93974a760c516b4000de5e2f4c5ad8556afb6468155a34e05b8afe` (바이너리에 버전 출력 기능이 없어 해시로 고정)

## 환경

| 구성 요소 | 값 |
|---|---|
| OS | Windows (한국어 로케일) |
| Node.js | v24.22.1 |
| Docker Desktop | 29.9.2, VM 메모리 25GB |
| Chrome | 159.0.8154.59 |

| 사이트 | 포트 | 이미지 다이제스트 |
|---|---|---|
| shopping | 7770 | `sha256:3e8cb9b945ea9b1c94ab26dba53e8d12dd0406abbf4bf686fd3bb2b6a5908feb` |
| shopping_admin | 7780 | `sha256:d0531dd27ed98d0c459ff9e88118bf2ed8b660b0ed99c38837db46c065a5be13` |
| reddit | 9999 | `sha256:0594908059a03e5f610005689440a95c05e776e734006197c7b1eba12734cb46` |
| gitlab | 8023 | `sha256:673ba94d757c5b3f4bb55751ad8b745a33bad2b987349322403cbc41035a92e0` |

## 방법

1. **서브셋 선정** — `make_subset.py`가 WebArena-Verified 데이터셋에서 하드 서브셋 258개를 먼저 추린 뒤, 네트워크 이벤트 평가가 없는 태스크만 남깁니다. Nabitab은 HAR를 생성하지 않으므로, 응답만으로 채점되는 태스크로 범위를 한정했습니다. map과 wikipedia는 이번 측정에서 제외했습니다.
2. **사이트 기동** — WebArena-Verified의 최적화 Docker 이미지를 `docker compose up -d`로 띄웁니다. 모든 사이트는 `localhost`에서 HTTP로 동작합니다.
3. **에이전트 실행** — `run.mjs`가 태스크마다 `claude -p`를 새 세션으로 실행합니다. 시스템 프롬프트에는 Nabitab 사용 안내(`skills/nabitab/SKILL.md`)와 벤치마크 규칙만 넣고, 사용자 설정·스킬·다른 MCP 서버는 배제했습니다. 로그인 계정은 프롬프트에 함께 제공합니다.
4. **채점** — `score.mjs`가 `webarena-verified eval-tasks`를 호출합니다. 채점은 LLM 판정 없이 데이터셋에 정의된 결정론적 평가기가 수행합니다.
5. **집계** — `aggregate.py`가 사이트별로 나눠 실행한 런을 태스크 ID 기준으로 병합하고, Wilson 95% 신뢰구간과 시간·비용 통계를 계산합니다.

### 응답 형식

에이전트는 마지막 줄에 다음 형식으로 답합니다.

```
ANSWER: {"task_type":"retrieve","status":"SUCCESS","retrieved_data":[...]}
```

`status`는 `SUCCESS`, `NOT_FOUND_ERROR`, `ACTION_NOT_ALLOWED_ERROR`, `PERMISSION_DENIED_ERROR`, `DATA_VALIDATION_ERROR`, `UNKNOWN_ERROR` 중 하나입니다. `retrieved_data`는 태스크별 JSON Schema를 따라야 합니다.

### 실험 중 수정한 사항

- 첫 러너는 `status` 값을 `SUCCESS`/`FAILED`만 안내했습니다. 데이터셋에는 `NOT_FOUND_ERROR`(3건)와 `ACTION_NOT_ALLOWED_ERROR`(2건)를 요구하는 태스크가 있어, 상태값 전체 목록을 프롬프트에 추가한 뒤 해당 5건만 재실행했습니다. 재실행에서 166·191·235는 정답 처리됐고, 491·807은 모델이 지원 불가를 스스로 판단하지 못해 실패했습니다.
- 평가기는 응답 전용 태스크에도 `network.har` 파일 존재를 요구합니다. 이 서브셋은 네트워크 평가기가 없는 태스크만 골랐으므로 채점에 쓰이지 않는 자리표시 HAR 1건을 남겼습니다.
- 한국어 Windows에서 평가기가 UTF-8 로그를 cp949로 읽어 실패하는 문제가 있어, `score.mjs`가 `PYTHONUTF8=1`과 `PYTHONIOENCODING=utf-8`을 강제합니다.

## 재현

```bash
# 1. 사이트 기동 (webarena-verified 저장소)
docker compose up -d shopping shopping_admin reddit gitlab

# 2. 서브셋과 태스크 정의 생성
python bench/webarena/make_subset.py
webarena-verified agent-input-get --task-ids <subset ids> \
  --config bench/webarena/config.json --output bench/webarena/inputs.json
python bench/webarena/make_tasks.py

# 3. 실행 (태스크당 8분 상한)
node bench/webarena/run.mjs --tasks <ids> --model haiku --timeout 480 --out bench/webarena/runs/<name>

# 4. 채점과 집계
node bench/webarena/score.mjs --out bench/webarena/runs/<name>
python bench/webarena/aggregate.py
```

`config.json`의 URL은 로컬 포트에 맞춰져 있으며, 로그인 계정은 WebArena-Verified 문서의 기본 계정입니다.

## 한계

- **1회 실행입니다.** 태스크별 분산을 측정하지 않았습니다. 파일럿에서 성공했던 108번이 본 실행에서 실패하는 등 변동이 관찰됐습니다.
- **모델은 haiku 하나입니다.** 더 큰 모델에서는 성공률과 비용이 달라집니다. 이 수치는 Nabitab 도구 자체의 성능이 아니라 "haiku + Nabitab" 조합의 성능입니다.
- **응답만 채점하는 서브셋입니다.** 쓰기 작업의 실제 상태 변화는 네트워크 평가기로 검증하지 않았습니다. 491번은 지원되지 않는 작업에 SUCCESS로 답했지만, 실제 상태 변화는 채점 대상이 아닙니다.
- **하드 서브셋의 부분집합입니다.** 258개 중 71개이며, map·wikipedia와 네트워크 평가 태스크 488개가 빠져 있어 전체 WebArena-Verified 점수나 공개 리더보드와 직접 비교할 수 없습니다.
- **정적 데이터셋입니다.** 태스크와 정답이 공개되어 있어 모델이 학습 중에 본 내용에 의존할 가능성을 배제할 수 없습니다.
- **사전 로그인 세션의 영향을 받을 수 있습니다.** Nabitab은 사용자의 실제 Chrome 프로필을 사용하므로, 실험 전에 수동으로 로그인한 세션이 남아 있었습니다. 프롬프트에도 동일한 계정을 제공했으나, 공식 하네스처럼 요청마다 헤더로 로그인을 주입하지는 않았습니다.
- **시간 상한 8분**을 넘긴 태스크는 실패로 처리했습니다(184번).
- Reddit은 표본이 6개뿐이라 신뢰구간이 넓습니다.

## 원자료

- [final.json](final.json) — 태스크별 성공 여부, 시간, 비용, 응답, 사용한 런
- [subset.json](subset.json) — 서브셋 선정 결과와 태스크 ID 목록
- [tasks.json](tasks.json) — 에이전트 입력과 채점 스키마
- `runs/` — 사이트별 실행 원자료(`agent_response.json`, `eval_result.json`, `results.json`)
