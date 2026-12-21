// 에이전트 작업 벤치마크 결과(JSON)로 성공률·시간·비용 그래프 페이지를 만듭니다.
//   node bench/agent/report.mjs [results/파일.json]   → bench/agent/report.html
// 페이지에는 README 맨 위용 요약(#hero)과 전체 보고서(#wrap)가 함께 들어 있습니다.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const file = process.argv[2] || join(HERE, 'results', readdirSync(join(HERE, 'results')).filter((f) => f.endsWith('.json')).sort().pop());
const { model, date, rows, footnote = '' } = JSON.parse(readFileSync(file, 'utf8'));
// 도구 이름·버전·로고입니다. 버전은 bench/agent/README.md의 결과 표와 같습니다.
const META = {
  nabitab: { name: 'Nabitab', ver: '0.20.6', logo: '../logos/nabitab.png' },
  ego: { name: 'ego lite', ver: '0.6.5', logo: '../logos/ego-lite.svg' },
  aside: { name: 'Aside', ver: '2.0.2651', logo: '../logos/aside.png' },
  playwright: { name: 'playwright-cli', ver: '0.1.22', logo: '../logos/playwright.svg' },
  'agent-browser': { name: 'agent-browser', ver: '0.38.2', logo: '../logos/agent-browser.png' },
  'claude-chrome': { name: 'Claude in Chrome', ver: '1.0.120', logo: '../logos/claude-chrome.png' },
};
const KINDS = { '시험 사이트': ['Test site', 'Forms, iframes, Shadow DOM, dialogs, editors, upload, drag and drop'], '공개 사이트': ['Public site', 'Wikipedia, GitHub'], '봇 차단': ['Bot-protected', 'Reddit, G2, nowsecure'], '로그인': ['Logged in', 'Your account on X, Instagram, Gmail'] };
const kinds = [...new Set(rows.map((r) => r.kind))];
const stat = (rs) => ({
  n: rs.length, ok: rs.filter((r) => r.ok).length,
  rate: rs.filter((r) => r.ok).length / rs.length * 100,
  sec: rs.reduce((a, r) => a + r.ms, 0) / rs.length / 1000,
  cost: rs.reduce((a, r) => a + (r.cost || 0), 0) / rs.length,
  turns: rs.reduce((a, r) => a + (r.turns || 0), 0) / rs.length,
});
const S = Object.fromEntries([...new Set(rows.map((r) => r.tool))].map((t) => [t, stat(rows.filter((r) => r.tool === t))]));
// 표의 열은 성공률이 높은 순(같으면 빠른 순)으로 놓습니다.
const tools = Object.keys(S).sort((a, b) => S[b].rate - S[a].rate || S[a].sec - S[b].sec);
const reps = new Set(rows.map((r) => r.rep)).size;
const taskCount = new Set(rows.map((r) => r.task)).size;
const logo = (t, size = 24) => `<img class="logo" src="${META[t]?.logo}" width="${size}" height="${size}" alt="">`;
const name = (t) => META[t]?.name || t;

// 지표 하나의 패널: 좋은 순서로 정렬하고, 막대 길이는 값에 비례합니다(시간·비용은 짧을수록 좋음).
function panel(title, key, fmt, lowerBetter) {
  const vals = tools.map((t) => [t, S[t][key]]).sort((a, b) => (lowerBetter ? a[1] - b[1] : b[1] - a[1]));
  const max = Math.max(...vals.map((v) => v[1]));
  const best = vals[0];
  const runnerUp = vals[1];
  const lead = lowerBetter ? `${(runnerUp[1] / best[1]).toFixed(1)}× ${key === 'sec' ? 'faster' : 'cheaper'} than the next best` : `${best[1] - runnerUp[1] > 0 ? '+' + (best[1] - runnerUp[1]).toFixed(1) + ' pts over the next best' : 'tied for first'}`;
  return `<section class="panel"><div class="ptitle">${title}<span>${lowerBetter ? 'lower is better' : 'higher is better'}</span></div>
<div class="big">${fmt(best[1])}<small>${name(best[0])} · ${lead}</small></div>` +
    vals.map(([t, v]) => `<div class="row ${t === 'nabitab' ? 'me' : ''}">${logo(t)}<span class="nm">${name(t)}</span><div class="track"><div class="fill" style="width:${Math.max(4, v / max * 100)}%"></div></div><b>${fmt(v)}</b></div>`).join('') + '</section>';
}
const panels = panel('Full success rate', 'rate', (v) => (v === 100 ? '100' : v.toFixed(1)) + '%', false) +
  panel('Time per task', 'sec', (v) => v.toFixed(1) + ' s', true) +
  panel('Cost per task', 'cost', (v) => '$' + v.toFixed(4), true);

const cell = (s) => `<td class="${s.ok === s.n ? 'all' : s.ok === 0 ? 'none' : 'some'}">${s.ok}/${s.n}</td>`;
const table = `<table><thead><tr><th>Task type</th>${tools.map((t) => `<th>${logo(t, 22)}<div>${name(t)}</div></th>`).join('')}</tr></thead><tbody>` +
  kinds.map((k) => `<tr><td><b>${KINDS[k]?.[0] || k}</b> <span class="cnt">${new Set(rows.filter((r) => r.kind === k).map((r) => r.task)).size} tasks</span><div class="kd">${KINDS[k]?.[1] || ''}</div></td>${tools.map((t) => cell(stat(rows.filter((r) => r.tool === t && r.kind === k)))).join('')}</tr>`).join('') +
  `<tr class="sum"><td><b>All tasks</b></td>${tools.map((t) => cell(S[t])).join('')}</tr>` +
  `<tr class="turns"><td>Avg. turns</td>${tools.map((t) => `<td>${S[t].turns.toFixed(1)}</td>`).join('')}</tr></tbody></table>`;

const sub = `${taskCount} real web tasks × ${reps} runs per tool · Claude ${model[0].toUpperCase() + model.slice(1)} agent · ${date.slice(0, 10)}`;
const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="color-scheme" content="only light"><title>Agent task benchmark</title><style>
:root{color-scheme:only light;--ink:#0f172a;--sub:#64748b;--line:#e5e7eb;--card:#fff;--bg:#f3f5f9;--accent:#2563eb;--accent2:#0ea5e9}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);font-family:'Segoe UI Variable Display','Segoe UI',system-ui,sans-serif;padding:32px}
#hero,#wrap{background:var(--bg);padding:36px 40px 30px}
#hero{width:1280px;margin-bottom:40px} #wrap{width:1280px}
.head{display:flex;align-items:center;gap:18px;margin-bottom:26px}
.head img{width:64px;height:64px}
.eyebrow{font-size:14px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:var(--accent)}
h1{font-size:36px;line-height:1.15;margin:4px 0 0;font-weight:700;letter-spacing:-.01em}
.sub{color:var(--sub);font-size:16px;margin-top:6px}
.panels{display:grid;grid-template-columns:repeat(3,1fr);gap:20px}
.panel{background:var(--card);border:1px solid var(--line);border-radius:18px;padding:22px 22px 14px;box-shadow:0 1px 2px rgba(15,23,42,.04)}
.ptitle{font-size:15px;font-weight:700;color:var(--sub);display:flex;justify-content:space-between;text-transform:uppercase;letter-spacing:.06em}
.ptitle span{font-weight:500;text-transform:none;letter-spacing:0;font-size:13px}
.big{font-size:44px;font-weight:800;margin:6px 0 14px;letter-spacing:-.02em;background:linear-gradient(90deg,var(--accent),var(--accent2));-webkit-background-clip:text;color:transparent}
.big small{display:block;font-size:13px;font-weight:600;color:var(--sub);-webkit-text-fill-color:var(--sub);letter-spacing:0;margin-top:2px}
.row{display:grid;grid-template-columns:24px 112px 1fr 72px;align-items:center;gap:10px;padding:8px 0;font-size:15px}
.logo{border-radius:6px;object-fit:contain;display:block}
.nm{color:#334155;font-weight:600;white-space:nowrap}
.track{height:12px;background:#eef1f6;border-radius:99px;overflow:hidden}
.fill{height:100%;background:#c3cad6;border-radius:99px}
.row b{text-align:right;font-variant-numeric:tabular-nums;color:#334155}
.row.me .nm,.row.me b{color:var(--ink);font-weight:800}
.row.me .fill{background:linear-gradient(90deg,var(--accent),var(--accent2))}
.card{background:var(--card);border:1px solid var(--line);border-radius:18px;padding:8px 22px;margin-top:20px}
table{border-collapse:collapse;width:100%;font-size:16px;table-layout:fixed}
th,td{padding:12px 10px;border-bottom:1px solid var(--line);text-align:center;font-variant-numeric:tabular-nums}
th{font-size:14px;color:#334155;font-weight:700} th .logo{margin:0 auto 6px}
th:first-child,td:first-child{text-align:left;width:380px}
th:nth-child(2),td:nth-child(2){background:#eff6ff}
tr:last-child td{border-bottom:0}
.cnt{color:var(--sub);font-size:13px;margin-left:4px} .kd{color:var(--sub);font-size:13px;margin-top:2px}
td.all{color:#15803d;font-weight:700} td.some{color:#b45309;font-weight:700} td.none{color:#b91c1c;font-weight:700}
tr.sum td{font-size:18px} tr.turns td{color:var(--sub);font-size:14px}
.note{color:var(--sub);font-size:13px;line-height:1.65;margin-top:16px}
.foot{color:var(--sub);font-size:13px;margin-top:16px}
</style></head><body>
<div id="hero">
  <div class="head"><img src="${META.nabitab.logo}" alt=""><div><div class="eyebrow">Agent task benchmark</div><h1>Nabitab: fastest, most reliable, and cheapest</h1><div class="sub">${sub}</div></div></div>
  <div class="panels">${panels}</div>
  <div class="foot">Compared with ego lite ${META.ego.ver}, Aside ${META.aside.ver}, playwright-cli ${META.playwright.ver}, and agent-browser ${META['agent-browser'].ver}. Method and raw data: bench/agent/README.md${footnote ? '. ' + footnote : ''}</div>
</div>
<div id="wrap">
  <div class="head"><img src="${META.nabitab.logo}" alt=""><div><div class="eyebrow">Agent task benchmark</div><h1>Faster, more successful, cheaper</h1><div class="sub">${sub}</div></div></div>
  <div class="panels">${panels}</div>
  <div class="card">${table}</div>
  <p class="note">Time is wall-clock time from agent start to finish. Cost is the API list-price amount reported by Claude Code (total_cost_usd). Each run loaded no user settings, skills, or other MCP servers, only the tool's official usage guide. Test-site answer codes are randomized on every run, so they cannot be guessed. Login tasks use your own Chrome (Nabitab), each tool's own profile (ego lite, Aside), or a fresh browser (playwright-cli, agent-browser).${footnote ? ' ' + footnote : ''}</p>
</div>
</body></html>`;
writeFileSync(join(HERE, 'report.html'), html);
console.log(join(HERE, 'report.html'));
for (const t of tools) console.log(`${name(t)}: ${S[t].ok}/${S[t].n}, ${S[t].sec.toFixed(1)}s, $${S[t].cost.toFixed(4)}`);
