"""WebArena-Verified 1차 서브셋을 고릅니다.

조건:
- 하드 서브셋(258)에 포함
- NetworkEventEvaluator가 없는 태스크(응답만으로 채점 가능, HAR 불필요)
- 4개 로컬 환경(shopping, shopping_admin, reddit, gitlab)만 쓰는 태스크
  (map, wikipedia는 이번 사이클에서 제외)

결과: subset.json (task_ids, 사이트 분포, 선택 사유)
"""
import collections
import json
import pathlib

ROOT = pathlib.Path(r"C:\Users\rlagn\Desktop\project\webarena-verified")
OUT = pathlib.Path(__file__).parent / "subset.json"
SITES = {"shopping", "shopping_admin", "reddit", "gitlab"}

data = json.loads((ROOT / "assets/dataset/webarena-verified.json").read_text(encoding="utf-8"))
tasks = data["tasks"] if isinstance(data, dict) and "tasks" in data else data
hard = json.loads((ROOT / "assets/dataset/subsets/webarena-verified-hard.json").read_text(encoding="utf-8"))
hard_ids = set(hard.get("task_ids") or hard.get("ids") or hard)

picked = []
for t in tasks:
    evs = {e["evaluator"] for e in t["eval"]}
    if t["task_id"] not in hard_ids:
        continue
    if "NetworkEventEvaluator" in evs:
        continue
    if not set(t["sites"]).issubset(SITES):
        continue
    picked.append(t)

picked.sort(key=lambda t: (t["sites"][0], t["task_id"]))
by_site = collections.Counter(t["sites"][0] for t in picked)

payload = {
    "name": "webarena-verified-response-only",
    "source": "webarena-verified hard subset (258)",
    "filter": "no NetworkEventEvaluator; sites in {shopping, shopping_admin, reddit, gitlab}",
    "count": len(picked),
    "by_primary_site": dict(by_site),
    "task_ids": [t["task_id"] for t in picked],
}
OUT.write_text(json.dumps(payload, ensure_ascii=False, indent=1), encoding="utf-8")
print(json.dumps(payload, ensure_ascii=False, indent=1))
print("\nIDS=" + ",".join(str(t["task_id"]) for t in picked))
