// Nabitab과 ego lite의 메모리를 같은 조건 세 가지로 비교합니다(2026-12-21).
//
//   node bench/memory-pair.mjs [--modes live,tab,cold] [--reps 3] [--settle 7]
//
// live: 각 도구가 이미 켜져 있는 사용자 브라우저에 페이지 하나를 엽니다(도구를 실제로 써서).
//       Nabitab은 사용자 크롬(확장 포함)에 에이전트 창 탭을, ego는 사용자 ego(ego-browser CLI)에 작업 공간 탭을 엽니다.
// tab:  확장 없는 빈 임시 프로필로 브라우저를 미리 띄워 둔 뒤(about:blank), 같은 페이지를 새 탭으로 열 때 늘어나는 메모리입니다.
//       크롬과 ego 엔진의 "페이지 하나" 비용만 비교합니다. Nabitab 호스트는 따로 재서 표에 더합니다.
// cold: 확장 없는 빈 임시 프로필로 브라우저 전체를 새로 띄워 같은 페이지를 열 때의 메모리입니다(bench/memory.mjs의 ego 측정과 같은 방법).
//
// 측정 방법은 bench/memory.mjs와 같습니다: 열기 전·연 지 settle초 뒤·닫고 3초 뒤의 프로세스 작업 집합을 찍어,
// 새로 생긴 프로세스와, 열기 전부터 있었지만 닫은 뒤 사라진 프로세스(미리 띄워 둔 예비 렌더러)를 더합니다.
import { spawnSync, spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { homedir, tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const URL_ = 'https://en.wikipedia.org/wiki/Rust_(programming_language)';
const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const REPS = Number(arg('reps', 3));
const SETTLE = Number(arg('settle', 7)) * 1000;
const OUT = arg('out', join(HERE, 'results'));
const NABITAB = join(homedir(), '.nabitab', 'nabitab.exe');
const EXE = { chrome: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', ego: 'C:\\Program Files\\Citro Labs\\ego lite\\Application\\ego.exe' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const run = (cmd, args, opts = {}) => spawnSync(cmd, args, { encoding: 'utf8', timeout: 180000, ...opts });
const MB = (b) => Math.round(b / 1048576);

function sample() {
  const ps = run('powershell', ['-NoProfile', '-Command', 'Get-CimInstance Win32_Process | Select-Object ProcessId,ParentProcessId,Name,WorkingSetSize,CommandLine | ConvertTo-Json -Compress']);
  return new Map(JSON.parse(ps.stdout).map((p) => [p.ProcessId, { pid: p.ProcessId, ppid: p.ParentProcessId, name: p.Name, ws: p.WorkingSetSize, cmd: p.CommandLine || '' }]));
}

async function measure(act) {
  const base = sample();
  await act.open();
  await sleep(SETTLE);
  const open = sample();
  await act.close();
  await sleep(3000);
  const after = sample();
  const added = [...open.values()].filter((p) => !base.has(p.pid));
  const reused = [...open.values()].filter((p) => base.has(p.pid) && !after.has(p.pid));
  const extra = act.extra ? act.extra(open) : [];
  const parts = [...new Map([...added, ...reused, ...extra].map((p) => [p.pid, p])).values()].filter(act.mine);
  const byName = {};
  for (const p of parts) byName[p.name] = (byName[p.name] || 0) + p.ws;
  const list = parts.map((p) => ({ name: p.name, mb: MB(p.ws), type: (/--type=([\w-]+)/.exec(p.cmd) || [])[1] || 'browser', extension: /--extension-process/.test(p.cmd), reused: base.has(p.pid) }));
  return { mb: MB(parts.reduce((a, p) => a + p.ws, 0)), parts: Object.fromEntries(Object.entries(byName).map(([k, v]) => [k, MB(v)])), processes: parts.length, list };
}

// 확장 없는 빈 임시 프로필 브라우저. 창은 서브 모니터에 띄웁니다.
function launch(kind, port, url) {
  const dir = mkdtempSync(join(tmpdir(), `mempair-${kind}-`));
  const p = spawn(EXE[kind], ['--disable-extensions', `--user-data-dir=${dir}`, '--no-first-run', '--no-default-browser-check', '--window-position=-1800,80', '--window-size=1280,900',
    ...(port ? [`--remote-debugging-port=${port}`] : []), url], { detached: true, stdio: 'ignore' });
  p.unref();
  return dir;
}
async function kill(dir) {
  for (const p of sample().values()) if (p.cmd.includes(dir) && /chrome\.exe|ego\.exe/i.test(p.name)) run('taskkill', ['/PID', String(p.pid), '/T', '/F']);
  await sleep(2000);
  try { rmSync(dir, { recursive: true, force: true }); } catch {}
}

const ACTS = {
  // live
  'nabitab-live': () => ({
    open: async () => { run(NABITAB, ['--space', 'memtest', 'open', URL_]); },
    close: async () => { run(NABITAB, ['--space', 'memtest', 'release']); },
    extra: (s) => [...s.values()].filter((p) => p.name === 'nabitab.exe' && p.cmd.includes('chrome-extension://')),
    mine: (p) => p.name === 'nabitab.exe' || (p.name === 'chrome.exe' && !/--headless|--user-data-dir/.test(p.cmd)),
  }),
  'ego-live': () => ({
    // 공식 안내서의 첫 예제와 같은 방식: createTaskSpace → p1에서 goto.
    open: async () => { run('ego-browser', ['nodejs'], { shell: true, input: `const task = await createTaskSpace("memtest");\nawait task.page("p1").goto(${JSON.stringify(URL_)});\nconsole.log("opened");\n` }); },
    close: async () => { run('ego-browser', ['nodejs'], { shell: true, input: 'const task = await useTaskSpace("memtest");\nawait task.finish({ keep: [] });\n' }); },
    // ego-browser 명령은 한 번 실행하고 끝나므로, 남아 있는 ego 쪽 프로세스(ego.exe 등)만 셉니다. 사용자의 다른 임시 프로필 ego는 뺍니다.
    mine: (p) => /^ego/i.test(p.name) && !p.cmd.includes('mempair-') && !p.cmd.includes('mem-ego-'),
  }),
  // tab: 미리 띄운 브라우저에 CDP로 새 탭을 엽니다.
  ...Object.fromEntries(['chrome', 'ego'].map((kind, i) => [`${kind}-tab`, () => {
    const port = 9341 + i;
    let dir, id;
    return {
      before: async () => { dir = launch(kind, port, 'about:blank'); await sleep(12000); },
      open: async () => { id = (await (await fetch(`http://127.0.0.1:${port}/json/new?${encodeURIComponent(URL_)}`, { method: 'PUT' })).json()).id; },
      close: async () => { await fetch(`http://127.0.0.1:${port}/json/close/${id}`); },
      after: async () => kill(dir),
      mine: (p) => new RegExp(`^${kind}\\.exe$`, 'i').test(p.name) && p.cmd.includes(dir),
    };
  }])),
  // clean: 확장 없는 빈 임시 프로필 크롬에 Nabitab 확장(저장소의 extension 폴더)만 올리고, Nabitab으로 페이지를 엽니다.
  // 크롬 137부터 --load-extension이 막혀서 디버깅 파이프의 Extensions.loadUnpacked로 올립니다.
  'nabitab-clean': () => {
    let dir, proc, profile;
    return {
      before: async () => {
        const known = run(NABITAB, ['profiles']).stdout;
        dir = mkdtempSync(join(tmpdir(), 'mempair-nabclean-'));
        proc = spawn(EXE.chrome, ['--remote-debugging-pipe', '--enable-unsafe-extension-debugging', `--user-data-dir=${dir}`, '--no-first-run', '--no-default-browser-check',
          '--window-position=-1800,80', '--window-size=1280,900', 'about:blank'], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
        proc.stdio[4].on('data', () => {});
        proc.stdio[3].write(JSON.stringify({ id: 1, method: 'Extensions.loadUnpacked', params: { path: join(HERE, '..', 'extension') } }) + '\0');
        for (let i = 0; i < 30 && !profile; i++) {
          await sleep(1000);
          profile = (run(NABITAB, ['profiles']).stdout.match(/^\s*(p[0-9a-f]+)/gm) || []).map((s) => s.trim()).find((id) => !known.includes(id));
        }
        if (!profile) throw new Error('Nabitab 확장이 호스트에 연결되지 않았습니다');
        await sleep(8000);
      },
      open: async () => { run(NABITAB, ['--profile', profile, '--space', 'memtest', 'open', URL_]); },
      close: async () => { run(NABITAB, ['--profile', profile, '--space', 'memtest', 'release']); },
      after: async () => { proc.kill(); await kill(dir); },
      // 이 크롬의 프로세스와, 이 크롬이 띄운 Nabitab 호스트를 셉니다.
      extra: (s) => [...s.values()].filter((p) => p.name === 'nabitab.exe' && s.get(p.ppid)?.cmd.includes(dir)),
      mine: (p) => (p.name === 'chrome.exe' && p.cmd.includes(dir)) || p.name === 'nabitab.exe',
    };
  },
  // cold: 브라우저 전체를 새로 띄웁니다.
  ...Object.fromEntries(['chrome', 'ego'].map((kind) => [`${kind}-cold`, () => {
    let dir;
    return {
      open: async () => { dir = launch(kind, 0, URL_); },
      close: async () => kill(dir),
      mine: (p) => new RegExp(`^${kind}\\.exe$`, 'i').test(p.name) && p.cmd.includes(dir),
    };
  }])),
};

const modes = arg('modes', 'live,tab,cold').split(',');
const names = Object.keys(ACTS).filter((n) => modes.some((m) => n.endsWith(`-${m}`)));
const rows = [];
for (let rep = 0; rep < REPS; rep++) {
  for (const name of names) {
    const act = ACTS[name]();
    if (act.before) await act.before();
    const r = await measure(act);
    if (act.after) await act.after();
    rows.push({ name, rep, ...r });
    console.log(`${name} #${rep + 1}: ${r.mb} MB ${JSON.stringify(r.parts)} (${r.processes}개 프로세스)`);
    await sleep(3000);
  }
}
// Nabitab 호스트(크롬이 연결된 동안 늘 떠 있는 nabitab.exe)
const host = [...sample().values()].filter((p) => p.name === 'nabitab.exe' && p.cmd.includes('chrome-extension://'));
const hostMb = MB(host.reduce((a, p) => a + p.ws, 0));
console.log(`Nabitab 호스트: ${hostMb} MB`);
mkdirSync(OUT, { recursive: true });
const out = join(OUT, `memory-pair-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
writeFileSync(out, JSON.stringify({ url: URL_, settleMs: SETTLE, date: new Date().toISOString(), nabitabHostMb: hostMb, rows }, null, 1));
console.log(`\n원자료: ${out}`);
