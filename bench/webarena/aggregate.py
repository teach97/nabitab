"""WebArena-Verified 런들을 하나로 합쳐 성공률·시간·비용을 집계합니다.

여러 번에 나눠 실행한 런(사이트별, 상태값 수정 전/후)을 태스크 ID 기준으로 병합합니다.
같은 태스크가 여러 런에 있으면 PRIORITY 순서에서 먼저 나온 런을 채택합니다.

사용:
    python aggregate.py
결과:
    final.json  (태스크별 성공 여부·시간·비용·응답)
"""
import json
import math
import pathlib
import statistics
from collections import Counter

HERE = pathlib.Path(__file__).parent
RUNS = HERE / "runs"

# 뒤에 있는 런이 우선합니다(수정 후 재실행이 앞선 런을 덮어씀).
PRIORITY = ["main-nogitlab", "gitlab", "status-fix"]
EXTRA = ["pilot"]  # 참고용, 채택하지 않음


def wilson(success: int, total: int, z: float = 1.96) -> tuple[float, float]:
    if total == 0:
        return (0.0, 0.0)
    p = success / total
    denom = 1 + z * z / total
    center = (p + z * z / (2 * total)) / denom
    margin = z * math.sqrt(p * (1 - p) / total + z * z / (4 * total * total)) / denom
    return (max(0.0, center - margin), min(1.0, center + margin))


def load_run(name: str) -> dict[int, dict]:
    root = RUNS / name
    if not root.exists():
        return {}
    rows = {}
    results_path = root / "results.json"
    if results_path.exists():
        for row in json.loads(results_path.read_text(encoding="utf-8"))["rows"]:
            rows[row["task_id"]] = row
    out = {}
    for task_dir in root.iterdir():
        if not task_dir.is_dir() or not task_dir.name.isdigit():
            continue
        tid = int(task_dir.name)
        eval_path = task_dir / "eval_result.json"
        eval_result = json.loads(eval_path.read_text(encoding="utf-8")) if eval_path.exists() else None
        response_path = task_dir / "agent_response.json"
        response = json.loads(response_path.read_text(encoding="utf-8")) if response_path.exists() else None
        row = rows.get(tid, {})
        out[tid] = {
            "task_id": tid,
            "run": name,
            "success": bool(eval_result and eval_result.get("status") == "success"),
            "eval_status": (eval_result or {}).get("status"),
            "error_msg": (eval_result or {}).get("error_msg"),
            "response": response,
            "ms": row.get("ms"),
            "cost": row.get("cost"),
            "turns": row.get("turns"),
        }
    return out


def main() -> None:
    subset = json.loads((HERE / "subset.json").read_text(encoding="utf-8"))
    tasks = {t["task_id"]: t for t in json.loads((HERE / "tasks.json").read_text(encoding="utf-8"))}

    merged: dict[int, dict] = {}
    # 뒤에 나열한 런이 우선하도록 순서대로 덮어씁니다.
    for name in PRIORITY:
        merged.update(load_run(name))

    missing = [tid for tid in subset["task_ids"] if tid not in merged]
    final = [merged[tid] for tid in subset["task_ids"] if tid in merged]
    for item in final:
        item["sites"] = tasks[item["task_id"]]["sites"]

    total = len(final)
    success = sum(1 for x in final if x["success"])
    lo, hi = wilson(success, total)
    times = [x["ms"] / 1000 for x in final if x["ms"]]
    costs = [x["cost"] or 0 for x in final]

    by_site = {}
    for site in sorted({s for x in final for s in x["sites"]}):
        items = [x for x in final if site in x["sites"]]
        ok = sum(1 for x in items if x["success"])
        s_lo, s_hi = wilson(ok, len(items))
        by_site[site] = {
            "total": len(items),
            "success": ok,
            "rate": ok / len(items) if items else 0.0,
            "ci95": [round(s_lo, 4), round(s_hi, 4)],
        }

    statuses = Counter((x["response"] or {}).get("status") for x in final)
    payload = {
        "benchmark": "WebArena-Verified",
        "subset": subset["name"],
        "subset_count": subset["count"],
        "evaluated": total,
        "missing": missing,
        "success": success,
        "rate": success / total if total else 0.0,
        "ci95": [round(lo, 4), round(hi, 4)],
        "time": {
            "avg_s": round(statistics.mean(times), 1) if times else None,
            "median_s": round(statistics.median(times), 1) if times else None,
            "p95_s": round(sorted(times)[int(len(times) * 0.95) - 1], 1) if times else None,
            "max_s": round(max(times), 1) if times else None,
        },
        "cost": {
            "total_usd": round(sum(costs), 4),
            "avg_usd": round(statistics.mean(costs), 4) if costs else None,
        },
        "turns_avg": round(statistics.mean([x["turns"] or 0 for x in final]), 1) if final else None,
        "by_site": by_site,
        "status_counts": dict(statuses),
        "tasks": [
            {
                "task_id": x["task_id"],
                "sites": x["sites"],
                "run": x["run"],
                "success": x["success"],
                "status": (x["response"] or {}).get("status"),
                "ms": x["ms"],
                "cost": x["cost"],
                "turns": x["turns"],
                "retrieved_data": (x["response"] or {}).get("retrieved_data"),
                "error_msg": x["error_msg"],
            }
            for x in final
        ],
    }
    (HERE / "final.json").write_text(json.dumps(payload, ensure_ascii=False, indent=1), encoding="utf-8")

    print(f"채택 {total}개 / 서브셋 {subset['count']}개, 누락 {missing}")
    print(f"성공 {success}/{total} = {payload['rate']*100:.1f}% (95% CI {lo*100:.1f}~{hi*100:.1f}%)")
    print(f"시간 평균 {payload['time']['avg_s']}s, 중앙값 {payload['time']['median_s']}s, p95 {payload['time']['p95_s']}s, 최대 {payload['time']['max_s']}s")
    print(f"비용 총 ${payload['cost']['total_usd']}, 태스크당 평균 ${payload['cost']['avg_usd']}, 평균 턴 {payload['turns_avg']}")
    print("\n사이트별:")
    for site, d in by_site.items():
        print(f"  {site:14s} {d['success']:3d}/{d['total']:3d} = {d['rate']*100:5.1f}% (95% CI {d['ci95'][0]*100:.1f}~{d['ci95'][1]*100:.1f}%)")
    print("\n응답 상태:", dict(statuses))


if __name__ == "__main__":
    main()
