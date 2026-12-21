// 에이전트 작업 벤치마크: Claude 에이전트(claude -p)가 도구 하나만 써서 실제 웹 작업을 끝까지 하게 하고,
// 작업당 시간·성공 여부·비용(API 정가 기준 total_cost_usd)을 잽니다.
//
//   node bench/agent/run.mjs [--tools nabitab,playwright,agent-browser,ego,ego-bash,aside,claude-chrome] [--tasks form,iframe,...]
//                            [--model haiku] [--reps 1] [--timeout 600]
//
// ego-bash는 ego와 같은 안내서에 Bash 전체를 허용한 조건입니다. 결과에는 토큰 사용량과, Bash 명령 중 도구 명령이 아닌 것의 첫 단어(otherCommands)도 남깁니다.
// 각 실행은 사용자 설정·스킬·MCP를 읽지 않는 깨끗한 세션에서, 해당 도구의 공식 사용 안내만 시스템 프롬프트에 붙여 돌립니다.
// 로그인 작업의 정답은 저장소 밖 ~/.nabitab/agentbench-expected.json({x, instagram, gmail})에서 읽고, 결과에는 답을 남기지 않습니다.
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { homedir, tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { startSite, reset, answers } from './site.mjs';
import { TASKS } from './tasks.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const HOME = homedir();
const WORK = join(tmpdir(), 'nabitab-agentbench');
mkdirSync(WORK, { recursive: true });
const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const MODEL = arg('model', 'haiku');
const REPS = Number(arg('reps', 1));
const TIMEOUT = Number(arg('timeout', 600)) * 1000;
const ASIDE_PROFILE = process.env.ASIDE_PROFILE || '9fc3d9cf-ef35-4c92-a136-bbc1fd3c7946';
const EXPECTED = existsSync(join(HOME, '.nabitab', 'agentbench-expected.json')) ? JSON.parse(readFileSync(join(HOME, '.nabitab', 'agentbench-expected.json'), 'utf8')) : {};

const BIN = {
  nabitab: join(HOME, '.nabitab', 'nabitab.exe'),
  aside: join(process.env.LOCALAPPDATA, 'Aside', 'CLI', 'current', 'aside.exe'),
};
const sh = (cmd) => spawnSync(cmd, { shell: true, encoding: 'utf8', timeout: 60000 }).stdout || '';

const RULES = (tool) => `

# 벤치마크 규칙
- 너는 웹 작업 에이전트다. 브라우저 작업에는 반드시 ${tool}만 쓴다. curl·WebFetch 등 다른 방법으로 웹에 접근하지 않는다.
- 사용자에게 되묻지 말고 끝까지 스스로 진행한다.
- CAPTCHA·로그인 요구 화면에 막히면 풀거나 우회하지 말고 BLOCKED로 답한다.
- 작업을 마치면 마지막 줄에 정확히 "ANSWER: <답>" 형식으로 답을 쓴다.`;

// 도구마다 공식 사용 안내, 허용할 도구, 정리 명령을 정합니다.
const TOOLS = {
  nabitab: {
    doc: () => readFileSync(join(HERE, '..', '..', 'skills', 'nabitab', 'SKILL.md'), 'utf8') + RULES('Nabitab MCP 도구(mcp__nabitab__*)'),
    args: () => ['--mcp-config', JSON.stringify({ mcpServers: { nabitab: { command: BIN.nabitab, args: ['mcp'] } } }), '--tools', 'Read', '--allowedTools', 'mcp__nabitab__*', 'Read'],
    cleanup: () => {},
  },
  playwright: {
    doc: () => readFileSync(join(process.env.APPDATA, 'npm', 'node_modules', '@playwright', 'cli', 'node_modules', 'playwright-core', 'lib', 'tools', 'skills', 'playwright-cli', 'SKILL.md'), 'utf8') + RULES('playwright-cli 명령'),
    args: () => ['--tools', 'Bash,Read', '--allowedTools', 'Bash(playwright-cli:*)', 'Read'],
    cleanup: () => sh('playwright-cli close'),
  },
  'agent-browser': {
    doc: () => sh('agent-browser skills get core') + RULES('agent-browser 명령'),
    args: () => ['--tools', 'Bash,Read', '--allowedTools', 'Bash(agent-browser:*)', 'Read'],
    cleanup: () => sh('agent-browser close --all'),
  },
  ego: {
    doc: () => sh('ego-browser skill') + RULES('ego-browser 명령'),
    args: () => ['--tools', 'Bash,Read', '--allowedTools', 'Bash(ego-browser:*)', 'Read'],
    cleanup: () => {},
  },
  // ego와 같은 안내서이지만 Bash 전체를 허용합니다. 안내서가 권하는 heredoc(ego-browser nodejs <<'EOF')이
  // Bash(ego-browser:*) 허용 규칙에 일부 걸려 거부되는 문제(2026-12-21 확인)를 뺀 조건입니다.
  'ego-bash': {
    doc: () => sh('ego-browser skill') + RULES('ego-browser 명령'),
    args: () => ['--tools', 'Bash,Read', '--allowedTools', 'Bash', 'Read'],
    cleanup: () => {},
  },
  aside: {
    // Aside 공식 스킬(~/.claude/skills/aside-browser)이 가리키는 순서대로 붙입니다: 스킬 → aside guide → aside guide repl.
    doc: () => [join(HOME, '.claude', 'skills', 'aside-browser', 'SKILL.md')].filter(existsSync).map((f) => readFileSync(f, 'utf8')).join('') + sh(`"${BIN.aside}" guide`) + sh(`"${BIN.aside}" guide repl`) + `\n\nrepl 도구를 부를 때 profile_id는 "${ASIDE_PROFILE}"를 쓴다.` + RULES('Aside MCP 도구(mcp__aside__*)'),
    args: () => ['--mcp-config', JSON.stringify({ mcpServers: { aside: { command: BIN.aside, args: ['mcp'] } } }), '--tools', 'Read', '--allowedTools', 'mcp__aside__*', 'Read'],
    cleanup: () => {},
  },
  // Claude in Chrome: Claude Code의 --chrome으로 사용자 크롬의 Claude 확장을 씁니다. 따로 배포되는 안내서가 없어 규칙만 붙입니다.
  'claude-chrome': {
    doc: () => RULES('Claude in Chrome 도구(mcp__claude-in-chrome__*)'),
    args: () => ['--chrome', '--tools', 'Read', '--allowedTools', 'mcp__claude-in-chrome', 'Read'],
    // Claude in Chrome은 연 탭을 그대로 두므로, 사용자 크롬에 남은 시험 사이트 탭을 Nabitab으로 닫습니다.
    cleanup: () => {
      const ids = [...sh(`"${BIN.nabitab}" --space benchclean tabs`).matchAll(/\[(\d+)\][^\n]*127\.0\.0\.1:8790/g)].map((m) => m[1]);
      for (const id of ids) sh(`"${BIN.nabitab}" --space benchclean --tab ${id} cdp Page.close`);
      sh(`"${BIN.nabitab}" --space benchclean release`);
    },
  },
};

function claude(prompt, tool, docFile) {
  // stream-json으로 받아 마지막 result 이벤트를 결과로 쓰고, 에이전트가 보낸 Bash 명령의 첫 단어를 함께 남깁니다.
  const args = ['-p', prompt, '--output-format', 'stream-json', '--verbose', '--model', MODEL, '--setting-sources', 'project', '--strict-mcp-config',
    '--disable-slash-commands', '--no-session-persistence', '--append-system-prompt-file', docFile, '--max-budget-usd', '3', ...TOOLS[tool].args()];
  return new Promise((resolve) => {
    const t0 = Date.now();
    const p = spawn(join(HOME, '.local', 'bin', 'claude.exe'), args, { cwd: WORK, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '', err = '';
    p.stdout.on('data', (d) => { out += d; });
    p.stderr.on('data', (d) => { err += d; });
    const timer = setTimeout(() => spawnSync('taskkill', ['/PID', String(p.pid), '/T', '/F']), TIMEOUT);
    p.on('close', () => {
      clearTimeout(timer);
      const ms = Date.now() - t0;
      try {
        const events = out.split('\n').filter((l) => l.trim().startsWith('{')).map((l) => JSON.parse(l));
        const uses = events.filter((e) => e.type === 'assistant').flatMap((e) => e.message?.content || []).filter((c) => c.type === 'tool_use');
        const commands = uses.filter((c) => c.name === 'Bash').map((c) => String(c.input?.command || '').trim().split(/\s+/)[0]);
        const result = events.findLast((e) => e.type === 'result');
        if (!result) throw new Error('no result');
        resolve({ ms, ...result, toolCalls: uses.length, commands });
      } catch { resolve({ ms, is_error: true, result: '', error: ms >= TIMEOUT ? '시간 초과' : (err || out).slice(0, 300) }); }
    });
  });
}

const tools = arg('tools', Object.keys(TOOLS).join(',')).split(',');
const tasks = arg('tasks') ? TASKS.filter((t) => arg('tasks').split(',').includes(t.id)) : TASKS;
const site = await startSite();
const docs = {};
for (const tool of tools) { docs[tool] = join(WORK, `doc-${tool}.md`); writeFileSync(docs[tool], TOOLS[tool].doc()); }
const uploadPath = join(WORK, 'upload.txt').replace(/\\/g, '/');

const rows = [];
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const outFile = join(HERE, 'results', `${stamp}.json`);
mkdirSync(join(HERE, 'results'), { recursive: true });
for (let rep = 0; rep < REPS; rep++) {
  for (const task of tasks) {
    for (const tool of tools) {
      reset();
      const A = answers();
      writeFileSync(uploadPath, A.uploadContent);
      const prompt = typeof task.prompt === 'function' ? task.prompt({ uploadPath }) : task.prompt;
      const r = await claude(prompt, tool, docs[tool]);
      TOOLS[tool].cleanup();
      const ans = (/ANSWER:\s*(.+)\s*$/im.exec(r.result || '') || [])[1]?.trim() || '';
      const ok = !!ans && !/^BLOCKED/i.test(ans) && task.judge(ans, A, EXPECTED);
      const row = { tool, task: task.id, kind: task.kind, rep, ok, ms: r.ms, cost: r.total_cost_usd ?? null, turns: r.num_turns ?? null,
        denials: r.permission_denials?.length ?? 0, toolCalls: r.toolCalls ?? null,
        otherCommands: (r.commands || []).filter((c) => c !== 'ego-browser' && c !== 'playwright-cli' && c !== 'agent-browser'),
        tokens: r.usage ? { input: r.usage.input_tokens, cacheWrite: r.usage.cache_creation_input_tokens, cacheRead: r.usage.cache_read_input_tokens, output: r.usage.output_tokens } : null,
        answer: task.redact ? (/^BLOCKED/i.test(ans) ? 'BLOCKED' : ans ? '(가림)' : '') : ans.slice(0, 120), error: r.is_error ? (r.error || r.subtype || r.result?.slice(0, 200)) : undefined };
      rows.push(row);
      console.log(`${ok ? '성공' : '실패'} ${tool} ${task.id} ${(r.ms / 1000).toFixed(1)}s $${(r.total_cost_usd ?? 0).toFixed(3)} ${r.num_turns ?? '-'}턴 ${row.answer}${row.error ? ' 오류: ' + String(row.error).slice(0, 80) : ''}`);
      writeFileSync(outFile, JSON.stringify({ model: MODEL, date: new Date().toISOString(), rows }, null, 1));
    }
  }
}
site.close();

console.log('\n도구 | 성공률 | 작업당 평균 시간 | 작업당 평균 비용');
for (const tool of tools) {
  const rs = rows.filter((r) => r.tool === tool);
  const avg = (k) => rs.reduce((a, r) => a + (r[k] || 0), 0) / rs.length;
  console.log(`${tool} | ${(rs.filter((r) => r.ok).length / rs.length * 100).toFixed(1)}% (${rs.filter((r) => r.ok).length}/${rs.length}) | ${(avg('ms') / 1000).toFixed(1)}s | $${avg('cost').toFixed(3)}`);
}
console.log(`\n원자료: ${outFile}`);
