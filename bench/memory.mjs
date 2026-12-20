// 메모리 벤치마크: 같은 페이지 하나를 열 때 각 도구 때문에 늘어나는 메모리(작업 집합)를 잽니다.
//
//   node bench/memory.mjs [--tools nabitab,claude-chrome,playwright,agent-browser,ego,aside] [--reps 2] [--settle 7]
//
// 방법
// - 열기 전 프로세스 목록을 찍고, 페이지를 연 지 settle초 뒤 다시 찍은 다음, 닫고 3초 뒤 한 번 더 찍습니다.
// - 새로 생긴 프로세스는 모두 더합니다. 열기 전부터 있었지만 닫은 뒤 사라진 프로세스(크롬이 미리 띄워 둔
//   예비 렌더러를 새 탭이 쓴 경우)도 그 도구 몫으로 더합니다.
// - 측정 스크립트 자신과 에이전트(claude.exe 중 크롬이 띄우지 않은 것), PowerShell·conhost는 뺍니다.
// - ego·Aside는 브라우저 전체가 도구이므로 확장 없이 빈 임시 프로필로 띄웁니다. Aside는 REPL에 쓰는 데몬도 더합니다.
// - Nabitab·Claude in Chrome은 사용자가 이미 켜 둔 크롬(확장 포함)에 탭을 더하므로, 그 탭과 네이티브 호스트를 셉니다.
import { spawnSync, spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { homedir, tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const HOME = homedir();
const URL_ = 'https://en.wikipedia.org/wiki/Rust_(programming_language)';
const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const REPS = Number(arg('reps', 2));
const SETTLE = Number(arg('settle', 7)) * 1000;
const NABITAB = join(HOME, '.nabitab', 'nabitab.exe');
const ASIDE = join(process.env.LOCALAPPDATA, 'Aside', 'CLI', 'current', 'aside.exe');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const run = (cmd, args, opts = {}) => spawnSync(cmd, args, { encoding: 'utf8', timeout: 180000, shell: false, ...opts });
const MB = (b) => Math.round(b / 1048576);

function sample() {
  const ps = run('powershell', ['-NoProfile', '-Command',
    'Get-CimInstance Win32_Process | Select-Object ProcessId,ParentProcessId,Name,WorkingSetSize,CommandLine | ConvertTo-Json -Compress']);
  const list = JSON.parse(ps.stdout);
  return new Map(list.map((p) => [p.ProcessId, { pid: p.ProcessId, ppid: p.ParentProcessId, name: p.Name, ws: p.WorkingSetSize, cmd: p.CommandLine || '' }]));
}
const IGNORE = new Set(['powershell.exe', 'conhost.exe', 'WmiPrvSE.exe', 'taskkill.exe', 'cmd.exe', 'SearchProtocolHost.exe', 'SearchFilterHost.exe', 'backgroundTaskHost.exe', 'RuntimeBroker.exe', 'dllhost.exe', 'svchost.exe', 'audiodg.exe', 'smartscreen.exe', 'git.exe', 'rg.exe']);
function counted(p, snap) {
  if (IGNORE.has(p.name) || p.pid === process.pid) return false;
  // 에이전트(claude.exe)는 빼고, 크롬이 띄운 Claude in Chrome 네이티브 호스트는 셉니다.
  if (p.name === 'claude.exe') return /chrome-native-host|ChromeNativeHost/i.test(p.cmd) || snap.get(p.ppid)?.name === 'chrome.exe';
  if (p.name === 'node.exe' && p.cmd.includes('memory.mjs')) return false;
  return true;
}

async function measure(tool, act) {
  const base = sample();
  await act.open();
  await sleep(SETTLE);
  const open = sample();
  await act.close();
  await sleep(3000);
  const after = sample();
  const added = [...open.values()].filter((p) => !base.has(p.pid) && counted(p, open));
  const reused = [...open.values()].filter((p) => base.has(p.pid) && !after.has(p.pid) && /chrome\.exe|Aside\.exe|ego\.exe/i.test(p.name));
  const extra = act.extra ? act.extra(open) : [];
  // 그 도구의 프로세스만 셉니다(같은 시각에 돌던 업데이트 프로그램·다른 브라우저 등은 뺌).
  const parts = [...new Map([...added, ...reused, ...extra].map((p) => [p.pid, p])).values()].filter(act.mine);
  const total = parts.reduce((a, p) => a + p.ws, 0);
  const byName = {};
  for (const p of parts) byName[p.name] = (byName[p.name] || 0) + p.ws;
  return { tool, mb: MB(total), parts: Object.fromEntries(Object.entries(byName).map(([k, v]) => [k, MB(v)])), processes: parts.length };
}

function browserApp(exe, name) {
  let dir;
  let proc;
  return {
    open: async () => {
      dir = mkdtempSync(join(tmpdir(), `mem-${name}-`));
      proc = spawn(exe, ['--disable-extensions', `--user-data-dir=${dir}`, '--no-first-run', '--no-default-browser-check', URL_], { detached: true, stdio: 'ignore' });
      proc.unref();
    },
    close: async () => {
      const s = sample();
      for (const p of s.values()) if (p.cmd.includes(dir)) run('taskkill', ['/PID', String(p.pid), '/T', '/F']);
      await sleep(1500);
      try { rmSync(dir, { recursive: true, force: true }); } catch {}
    },
  };
}

const claudeChrome = (prompt) => run(join(HOME, '.local', 'bin', 'claude.exe'), ['-p', prompt, '--chrome', '--model', 'haiku', '--setting-sources', 'project',
  '--strict-mcp-config', '--disable-slash-commands', '--no-session-persistence', '--tools', 'Read', '--allowedTools', 'mcp__claude-in-chrome', 'Read'], { timeout: 300000 });

const TOOLS = {
  nabitab: {
    open: async () => { run(NABITAB, ['--space', 'memtest', 'open', URL_]); },
    close: async () => { run(NABITAB, ['--space', 'memtest', 'release']); },
    // 호스트(nabitab.exe)는 크롬이 연결되어 있는 동안 늘 떠 있으므로 따로 더합니다.
    extra: (s) => [...s.values()].filter((p) => p.name === 'nabitab.exe' && p.cmd.includes('chrome-extension://')),
    mine: (p) => p.name === 'nabitab.exe' || (p.name === 'chrome.exe' && !/--headless|--user-data-dir/.test(p.cmd)),
  },
  'claude-chrome': {
    open: async () => { claudeChrome(`Using only the Claude in Chrome browser tools, open ${URL_} in a new tab and leave it open. Do nothing else. Reply DONE.`); },
    close: async () => { claudeChrome(`Using only the Claude in Chrome browser tools, close the tab showing ${URL_} that is in your tab group. Reply DONE.`); },
  },
  playwright: {
    open: async () => { run('playwright-cli', ['open', URL_], { shell: true }); },
    close: async () => { run('playwright-cli', ['close'], { shell: true }); },
    mine: (p) => (p.name === 'node.exe' && /playwright/i.test(p.cmd)) || (/chrome/i.test(p.name) && /--headless|--user-data-dir|ms-playwright/i.test(p.cmd)),
  },
  'agent-browser': {
    open: async () => { run('agent-browser', ['open', URL_], { shell: true }); },
    close: async () => { run('agent-browser', ['close', '--all'], { shell: true }); },
    mine: (p) => /agent-browser/i.test(p.name) || (/chrome/i.test(p.name) && /--headless|--user-data-dir|agent-browser|ms-playwright/i.test(p.cmd)),
  },
  ego: { ...browserApp('C:\\Program Files\\Citro Labs\\ego lite\\Application\\ego.exe', 'ego'), mine: (p) => p.name === 'ego.exe' && p.cmd.includes('mem-ego-') },
  aside: {
    ...browserApp('C:\\Program Files\\Aside\\Application\\Aside.exe', 'aside'),
    // REPL은 Aside 데몬을 거치므로, 떠 있는 데몬도 Aside 몫으로 더합니다.
    extra: (s) => [...s.values()].filter((p) => p.name === 'aside-daemon.exe'),
    mine: (p) => p.name === 'aside-daemon.exe' || (p.name === 'Aside.exe' && p.cmd.includes('mem-aside-')),
  },
};

const tools = arg('tools', Object.keys(TOOLS).join(',')).split(',');
const rows = [];
for (let rep = 0; rep < REPS; rep++) {
  for (const tool of tools) {
    const r = await measure(tool, TOOLS[tool]);
    rows.push({ ...r, rep });
    console.log(`${tool} #${rep + 1}: ${r.mb} MB ${JSON.stringify(r.parts)}`);
    await sleep(3000);
  }
}
mkdirSync(join(HERE, 'results'), { recursive: true });
const out = join(HERE, 'results', `memory-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
writeFileSync(out, JSON.stringify({ url: URL_, settleMs: SETTLE, date: new Date().toISOString(), rows }, null, 1));
console.log(`\n원자료: ${out}`);
