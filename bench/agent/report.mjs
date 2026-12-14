// 에이전트 작업 벤치마크 결과(JSON)로 속도·성공률·비용 그래프 페이지를 만듭니다.
//   node bench/agent/report.mjs [results/파일.json]   → bench/agent/report.html
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const file = process.argv[2] || join(HERE, 'results', readdirSync(join(HERE, 'results')).filter((f) => f.endsWith('.json')).sort().pop());
const { model, date, rows } = JSON.parse(readFileSync(file, 'utf8'));
const NAMES = { tabhand: 'Tabhand', playwright: 'playwright-cli', 'agent-browser': 'agent-browser', ego: 'ego-browser', aside: 'Aside' };
const tools = [...new Set(rows.map((r) => r.tool))];
const kinds = [...new Set(rows.map((r) => r.kind))];
const KINDS = { '시험 사이트': 'Test site (12)', '공개 사이트': 'Public site (2)', '봇 차단': 'Bot-protected (3)', '로그인': 'Login (3)' };
const stat = (rs) => ({
  n: rs.length, ok: rs.filter((r) => r.ok).length,
  sec: rs.reduce((a, r) => a + r.ms, 0) / rs.length / 1000,
  cost: rs.reduce((a, r) => a + (r.cost || 0), 0) / rs.length,
  turns: rs.reduce((a, r) => a + (r.turns || 0), 0) / rs.length,
});
const S = Object.fromEntries(tools.map((t) => [t, stat(rows.filter((r) => r.tool === t))]));
const reps = new Set(rows.map((r) => r.rep)).size;

// 막대 하나: 가장 좋은 도구는 파란색으로 강조합니다.
function bars(title, key, fmt, lowerBetter) {
  const vals = tools.map((t) => [t, key === 'rate' ? S[t].ok / S[t].n * 100 : S[t][key]]).sort((a, b) => (lowerBetter ? a[1] - b[1] : b[1] - a[1]));
  const max = Math.max(...vals.map((v) => v[1]));
  return `<section><h2>${title}</h2><p class="hint">${lowerBetter ? 'Lower is better' : 'Higher is better'}</p>` + vals.map(([t, v], i) =>
    `<div class="bar ${i === 0 ? 'best' : ''}" style="width:${Math.max(28, v / max * 100)}%"><span>${NAMES[t] || t}</span><b>${fmt(v)}</b></div>`).join('') + '</section>';
}

const table = `<table><thead><tr><th>Task type</th>${tools.map((t) => `<th>${NAMES[t] || t}</th>`).join('')}</tr></thead><tbody>` +
  kinds.map((k) => `<tr><td>${KINDS[k] || k}</td>${tools.map((t) => { const s = stat(rows.filter((r) => r.tool === t && r.kind === k)); return `<td>${s.ok}/${s.n}</td>`; }).join('')}</tr>`).join('') +
  `<tr class="sum"><td>Total</td>${tools.map((t) => `<td>${S[t].ok}/${S[t].n}</td>`).join('')}</tr>` +
  `<tr><td>Avg. turns</td>${tools.map((t) => `<td>${S[t].turns.toFixed(1)}</td>`).join('')}</tr></tbody></table>`;

const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Agent task benchmark</title><style>
body{margin:0;background:#22262b;color:#e8e8e8;font-family:'Segoe UI','Malgun Gothic',sans-serif;padding:36px}
#wrap{width:1100px}
h1{color:#6fa8ef;font-size:44px;margin:0 0 6px} .sub{color:#9aa;margin:0 0 28px}
section{background:#1c1f23;border-radius:14px;padding:22px 28px;margin-bottom:22px}
h2{margin:0;font-size:22px} .hint{color:#9aa;font-size:13px;margin:4px 0 14px}
.bar{background:#2a2e33;border-radius:999px;margin:10px 0;padding:14px 22px;display:flex;justify-content:space-between;box-sizing:border-box}
.bar span{color:#bbb;font-weight:600} .bar b{color:#8db8f0;font-size:20px}
.bar.best{background:#0a66c8} .bar.best span{color:#fff} .bar.best b{color:#cfe2ff}
table{border-collapse:collapse;width:100%;font-size:15px} th,td{padding:10px 12px;border-bottom:1px solid #333;text-align:center} td:first-child,th:first-child{text-align:left}
tr.sum td{font-weight:700;color:#fff} .note{color:#8a8f96;font-size:13px;line-height:1.7}
</style></head><body><div id="wrap">
<h1>Faster, more successful, cheaper</h1>
<p class="sub">A Claude agent (${model}) completed ${new Set(rows.map((r) => r.task)).size} real web tasks end to end, ${reps} times each, using one browser tool at a time.</p>
${bars('Average time per task', 'sec', (v) => v.toFixed(1) + 's', true)}
${bars('Full success rate', 'rate', (v) => v.toFixed(1) + '%', false)}
${bars('Average cost per task', 'cost', (v) => '$' + v.toFixed(4), true)}
<section><h2>Successes by task type</h2><p class="hint">Test site: form, wizard, iframe, Shadow DOM, dialogs, infinite scroll, table, rich editor, upload, popup, hover menu, drag and drop. Public: Wikipedia, GitHub. Bot-protected: Reddit, G2, nowsecure. Login: X, Instagram, Gmail.</p>${table}</section>
<p class="note">Measured ${date.slice(0, 10)}. Time is wall-clock time from agent start to finish. Cost is the API list-price amount reported by Claude Code (total_cost_usd). Each run had no user settings, skills, or other MCP servers, only the tool's official usage guide. Test-site answer codes are randomized per run, so they cannot be guessed. Login tasks use the user's own Chrome (Tabhand), each tool's own profile (ego, Aside), or a fresh browser (playwright-cli, agent-browser).</p>
</div></body></html>`;
writeFileSync(join(HERE, 'report.html'), html);
console.log(join(HERE, 'report.html'));
for (const t of tools) console.log(`${NAMES[t]}: ${S[t].ok}/${S[t].n}, ${S[t].sec.toFixed(1)}s, $${S[t].cost.toFixed(4)}`);
