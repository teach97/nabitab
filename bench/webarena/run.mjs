// WebArena-Verified ?쒖뒪?щ? Nabitab MCP留??⑥꽌 ?섑뻾?섍퀬 agent_response.json???④퉩?덈떎.
//
//   node bench/webarena/run.mjs [--tasks 170,171] [--model haiku] [--reps 1] [--timeout 600]
//                               [--out bench/webarena/runs/<stamp>]
//
// ?ㅽ뻾 ??梨꾩젏:
//   webarena-verified eval-tasks --output-dir <out> --config bench/webarena/config.json
//
// ?쒖뒪???뺤쓽??tasks.json(?섎뱶 ?쒕툕?????묐떟留?梨꾩젏 ??4媛?濡쒖뺄 ?ъ씠???먯꽌 ?쎌뒿?덈떎.
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { homedir, tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const HOME = homedir();
const WORK = join(tmpdir(), 'nabitab-webarena');
mkdirSync(WORK, { recursive: true });

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const MODEL = arg('model', 'haiku');
const REPS = Number(arg('reps', 1));
const TIMEOUT = Number(arg('timeout', 600)) * 1000;
const STAMP = new Date().toISOString().replace(/[:.]/g, '-');
const OUT = arg('out', join(HERE, 'runs', STAMP));
mkdirSync(OUT, { recursive: true });

// ?묐떟 ?꾩슜 ?쒖뒪?щ룄 梨꾩젏湲곌? network.har瑜??꾩닔濡??붽뎄?⑸땲??
// ???쒕툕?뗭? NetworkEventEvaluator媛 ?녿뒗 ?쒖뒪?щ쭔 怨⑤옄?쇰?濡?HAR ?댁슜? 梨꾩젏???곗씠吏 ?딆?留?
// ?뚯꽌媛 理쒖냼 1嫄댁쓽 request/response ??ぉ???붽뎄???먮━?쒖떆 ?대깽??1嫄댁쓣 ?④퉩?덈떎.
const EMPTY_HAR = JSON.stringify({
  log: {
    version: '1.2',
    creator: { name: 'nabitab', version: 'unknown' },
    pages: [],
    entries: [{
      startedDateTime: new Date().toISOString(),
      time: 0,
      request: { method: 'GET', url: 'about:blank', httpVersion: 'HTTP/1.1', headers: [], queryString: [], cookies: [], headersSize: -1, bodySize: 0 },
      response: { status: 0, statusText: '', httpVersion: 'HTTP/1.1', headers: [], cookies: [], content: { size: 0, mimeType: '' }, redirectURL: '', headersSize: -1, bodySize: 0 },
      cache: {},
      timings: { send: 0, wait: 0, receive: 0 },
    }],
  },
}, null, 1);

const TASKS = JSON.parse(readFileSync(join(HERE, 'tasks.json'), 'utf8'));
const selected = arg('tasks') ? TASKS.filter((t) => arg('tasks').split(',').includes(String(t.task_id))) : TASKS;

const BIN = { nabitab: join(HOME, '.nabitab', 'nabitab.exe'), claude: join(HOME, '.local', 'bin', 'claude.exe') };
const CREDS = {
  gitlab: 'byteblaze / hello1234',
  reddit: 'MarvelsGrantMan136 / test1234',
  shopping: 'emma.lopez@gmail.com / Password.123',
  shopping_admin: 'admin / admin1234',
};

const SKILL = readFileSync(join(HERE, '..', '..', 'skills', 'nabitab', 'SKILL.md'), 'utf8');
const RULES = `
# WebArena 踰ㅼ튂留덊겕 洹쒖튃
- ?덈뒗 ???묒뾽 ?먯씠?꾪듃?? 釉뚮씪?곗? ?묒뾽?먮뒗 諛섎뱶??Nabitab MCP ?꾧뎄(mcp__nabitab__*)留??대떎.
  curl쨌WebFetch쨌Read濡??뱀뿉 ?묎렐?섏? ?딅뒗??
- 二쇱뼱吏??쒖옉 URL?먯꽌 ?쒖옉?쒕떎. 濡쒓렇?몄씠 ?꾩슂?섎㈃ 二쇱뼱吏?怨꾩젙?쇰줈 濡쒓렇?명븳??
- ?ъ슜?먯뿉寃??섎Щ吏 留먭퀬 ?앷퉴吏 ?ㅼ뒪濡?吏꾪뻾?쒕떎.
- CAPTCHA???묎렐 李⑤떒??留됲엳硫??고쉶?섏? 留먭퀬 status瑜?UNKNOWN_ERROR濡??듯븳??
- ?묒뾽??留덉튂硫?留덉?留?以꾩뿉 ?뺥솗???꾨옒 ?뺤떇?쇰줈 ?듯븳?? ?ㅻⅨ ?띿뒪?몃? ?ㅼ뿉 遺숈씠吏 ?딅뒗??
  ANSWER: {"task_type":"<retrieve|navigate|mutate>","status":"<STATUS>","retrieved_data":<媛?}
- STATUS???ㅼ쓬 以??섎굹?? ?곹솴??留욌뒗 寃껋쓣 怨좊Ⅸ??
  SUCCESS: ?붿껌???묒뾽???뺤긽?곸쑝濡??꾨즺?덈떎.
  NOT_FOUND_ERROR: 議곌굔??留욌뒗 ??곸씠 議댁옱?섏? ?딅뒗??寃??寃곌낵 ?놁쓬, ?ъ슜?먃룹긽?댟룰쾶?쒕Ъ ?놁쓬).
  ACTION_NOT_ALLOWED_ERROR: ?ъ씠?멸? 洹??묒뾽 ?먯껜瑜?吏?먰븯吏 ?딅뒗??
  PERMISSION_DENIED_ERROR: 沅뚰븳???놁뼱 ?묒뾽?????녿떎.
  DATA_VALIDATION_ERROR: ?낅젰媛믪씠 ?뺤떇??留욎? ?딄굅???꾩닔媛믪씠 鍮좎죱??
  UNKNOWN_ERROR: 洹?諛뽰쓽 ?덉긽移?紐삵븳 ?ㅽ뙣(?ъ씠???묒냽 遺덇? ??.
- retrieved_data??諛섎뱶??二쇱뼱吏?JSON Schema瑜?留뚯”?댁빞 ?쒕떎. 媛믪씠 ?놁쑝硫?null.`;

function claude(prompt, docFile) {
  const args = ['-p', prompt, '--output-format', 'json', '--model', MODEL, '--setting-sources', 'project', '--strict-mcp-config',
    '--disable-slash-commands', '--no-session-persistence', '--append-system-prompt-file', docFile, '--max-budget-usd', '3',
    '--mcp-config', JSON.stringify({ mcpServers: { nabitab: { command: BIN.nabitab, args: ['mcp'] } } }),
    '--tools', 'Read', '--allowedTools', 'mcp__nabitab__*', 'Read'];
  return new Promise((resolve) => {
    const t0 = Date.now();
    const p = spawn(BIN.claude, args, { cwd: WORK, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '', err = '';
    p.stdout.on('data', (d) => { out += d; });
    p.stderr.on('data', (d) => { err += d; });
    const timer = setTimeout(() => spawnSync('taskkill', ['/PID', String(p.pid), '/T', '/F']), TIMEOUT);
    p.on('close', () => {
      clearTimeout(timer);
      const ms = Date.now() - t0;
      try { resolve({ ms, ...JSON.parse(out) }); } catch { resolve({ ms, is_error: true, result: '', error: ms >= TIMEOUT ? '?쒓컙 珥덇낵' : (err || out).slice(0, 300) }); }
    });
  });
}

// 留덉?留?ANSWER 以꾩뿉??JSON??爰쇰깄?덈떎. 肄붾뱶?쒖뒪媛 ?욎뿬??泥섎━?⑸땲??
function parseAnswer(text) {
  const m = /ANSWER:\s*(\{[\s\S]*\})\s*$/m.exec(text || '');
  if (!m) return null;
  const raw = m[1].replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
  try { return JSON.parse(raw); } catch { return null; }
}

const docFile = join(WORK, 'system.md');
writeFileSync(docFile, SKILL + RULES);

const rows = [];
for (let rep = 0; rep < REPS; rep++) {
  for (const t of selected) {
    const dir = join(OUT, String(t.task_id));
    mkdirSync(dir, { recursive: true });
    const prompt = `# WebArena 怨쇱젣 ${t.task_id}
- ?ъ씠?? ${t.sites.join(', ')}
- ?쒖옉 URL: ${t.start_urls.join(', ')}
- 濡쒓렇??怨꾩젙(?꾩슂 ??: ${t.sites.map((s) => `${s}: ${CREDS[s] || '?놁쓬'}`).join(' / ')}
- 怨쇱젣: ${t.intent}
- task_type: ${t.task_type}
- retrieved_data JSON Schema: ${JSON.stringify(t.results_schema)}`;
    const r = await claude(prompt, docFile);
    const ans = parseAnswer(r.result || '');
    const response = ans || { task_type: t.task_type, status: 'UNKNOWN_ERROR', retrieved_data: null };
    writeFileSync(join(dir, 'agent_response.json'), JSON.stringify(response, null, 2));
    writeFileSync(join(dir, 'network.har'), EMPTY_HAR);
    const row = {
      task_id: t.task_id, sites: t.sites, rep, ok: response.status === 'SUCCESS' && !!ans,
      ms: r.ms, cost: r.total_cost_usd ?? null, turns: r.num_turns ?? null,
      response, error: r.is_error ? (r.error || r.subtype || String(r.result || '').slice(0, 200)) : undefined,
    };
    rows.push(row);
    console.log(`${row.ok ? '?깃났' : '?ㅽ뙣'} ${t.task_id} ${(r.ms / 1000).toFixed(1)}s $${(r.total_cost_usd ?? 0).toFixed(3)} ${r.num_turns ?? '-'}??${JSON.stringify(response).slice(0, 120)}${row.error ? ' ?ㅻ쪟: ' + String(row.error).slice(0, 80) : ''}`);
    writeFileSync(join(OUT, 'results.json'), JSON.stringify({ model: MODEL, date: new Date().toISOString(), out: OUT, rows }, null, 1));
  }
}

console.log(`\n?먯옄猷? ${OUT}`);
console.log(`梨꾩젏: $env:PYTHONUTF8='1'; webarena-verified eval-tasks --output-dir "${OUT}" --config "${join(HERE, 'config.json')}"`);
console.log(`?먮뒗: node bench/webarena/score.mjs --out "${OUT}"`);

