"""선택한 71개 태스크의 에이전트 입력 + 채점 스키마를 tasks.json으로 만듭니다."""
import json
import pathlib

ROOT = pathlib.Path(r"C:\Users\rlagn\Desktop\project\webarena-verified")
HERE = pathlib.Path(__file__).parent

data = json.loads((ROOT / "assets/dataset/webarena-verified.json").read_text(encoding="utf-8"))
tasks = data["tasks"] if isinstance(data, dict) and "tasks" in data else data
by_id = {t["task_id"]: t for t in tasks}

subset = json.loads((HERE / "subset.json").read_text(encoding="utf-8"))
inputs = {t["task_id"]: t for t in json.loads((HERE / "inputs.json").read_text(encoding="utf-8"))}

out = []
for tid in subset["task_ids"]:
    t = by_id[tid]
    ev = t["eval"][0]  # response-only 서브셋이라 AgentResponseEvaluator 하나뿐
    expected = ev.get("expected", {})
    out.append(
        {
            "task_id": tid,
            "sites": t["sites"],
            "intent": inputs[tid]["intent"],
            "start_urls": inputs[tid]["start_urls"],
            "task_type": expected.get("task_type"),
            "results_schema": ev.get("results_schema"),
        }
    )

(HERE / "tasks.json").write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
print(f"wrote {len(out)} tasks")
print(json.dumps(out[0], ensure_ascii=False, indent=1))
print(json.dumps(out[50], ensure_ascii=False, indent=1))
