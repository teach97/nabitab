// Tabhand · Playwright CLI · agent-browser · ego lite 비교 벤치마크입니다.
// 사용법: node bench/run.mjs [tabhand] [playwright] [agent-browser] [ego]   (생략하면 넷 다)
// 결과는 bench/results/<시각>.json에 저장하고 요약표를 출력합니다.
// 모든 사이트에서 읽기만 합니다(시험 페이지의 폼 입력 제외). SNS 쓰기 동작은 하지 않습니다.
import { spawnSync, spawn } from 'node:child_process';
import { openSync, closeSync, readFileSync, writeFileSync, mkdirSync, rmSync, existsSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const HOME = process.env.USERPROFILE;
const TMP = mkdtempSync(join(tmpdir(), 'tabhand-bench-'));
const BIN = {
  tabhand: join(HOME, '.tabhand', 'tabhand.exe'),
  playwright: join(process.env.APPDATA, 'npm', 'node_modules', '@playwright', 'cli', 'playwright-cli.js'),
  agentBrowser: join(process.env.APPDATA, 'npm', 'node_modules', 'agent-browser', 'bin', 'agent-browser-win32-x64.exe'),
  ego: join(HOME, '.local', 'share', 'ego', 'active_version_dir', 'ego-browser.exe'),
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// 출력은 파이프 대신 파일로 받습니다. 데몬을 띄우는 CLI가 파이프를 물고 있으면 끝나지 않기 때문입니다.
let seq = 0;
function run(cmd, args, input, timeout = 90000) {
  const out = join(TMP, `out-${++seq}.txt`);
  const fd = openSync(out, 'w');
  const t0 = performance.now();
  const r = spawnSync(cmd, args, { stdio: [input == null ? 'ignore' : 'pipe', fd, fd], input, timeout, cwd: TMP, windowsHide: true });
  const ms = performance.now() - t0;
  closeSync(fd);
  const text = readFileSync(out, 'utf8');
  if (process.env.BENCH_DEBUG) process.stdout.write(`    [${Math.round(ms)}ms] ${args.filter((x) => x.length < 80).slice(-4).join(' ')}${r.error ? ' ERROR ' + r.error.code : ''}\n`);
  return { ms, text, ok: r.status === 0 && !r.error };
}

// 모든 도구에서 같은 식으로 확인합니다.
const EXPR = {
  out: "document.getElementById('out').textContent",
  dlg: "document.getElementById('dlg').textContent",
  files: "document.getElementById('files').textContent",
  late: "document.getElementById('late').textContent",
  removeSame: "document.getElementById('same').remove(), 1",
  dc: "JSON.stringify({ title: document.querySelector('.title_subject')?.innerText, comments: [...document.querySelectorAll('li.ub-content p.usertxt')].map((p) => p.innerText) })",
  lexical: "document.querySelector('div[contenteditable=true]').innerText.trim()",
  login: {
    instagram: "!!document.querySelector('a[href*=\"/direct/inbox\"]') && !document.querySelector('input[name=\"username\"]')",
    x: "!!document.querySelector('[data-testid=\"AppTabBar_Profile_Link\"]')",
    gmail: "location.hostname === 'mail.google.com' && !!document.querySelector('[role=\"main\"]')",
  },
  detect: "JSON.stringify({ failed: document.querySelectorAll('td.failed').length, passed: document.querySelectorAll('td.passed').length, webdriver: navigator.webdriver, headless: /Headless/.test(navigator.userAgent) })",
  feedCount: "document.querySelectorAll('#feed > *').length",
};
const LOGIN_URL = { instagram: 'https://www.instagram.com/', x: 'https://x.com/home', gmail: 'https://mail.google.com/mail/u/0/#inbox' };
const DC_URL = 'https://gall.dcinside.com/mgallery/board/view/?id=ai_utilize&no=244042';
const LEXICAL_URL = 'https://playground.lexical.dev/';
const SANNY_URL = 'https://bot.sannysoft.com/';

// 결과 문자열에서 JSON이나 값을 꺼냅니다.
function lastJson(text) {
  const m = text.match(/(\{[\s\S]*\}|\[[\s\S]*\]|true|false|-?\d+(\.\d+)?|"[\s\S]*")\s*$/);
  if (!m) return null;
  try { return JSON.parse(m[1]); } catch { return null; }
}
const asObj = (v) => (typeof v === 'string' ? (() => { try { return JSON.parse(v); } catch { return v; } })() : v);

// ---------------- 도구별 어댑터 ----------------
// 각 어댑터는 사람이 쓰는 에이전트가 그 도구를 쓰는 자연스러운 방식(문서에 나온 명령)으로 시나리오를 수행합니다.

function tabhandAdapter(base) {
  const T = (...a) => run(BIN.tabhand, ['--space', 'bench', ...a]);
  // tabhand eval은 문자열을 따옴표 없이 출력합니다.
  const ev = (e) => { const t = T('eval', e).text.trim(); try { return asObj(JSON.parse(t)); } catch { return t; } };
  return {
    name: 'tabhand',
    async startup() { T('release'); return T('open', 'about:blank').ms; },
    snap() { return T('snap').ms; },
    snapText() { return T('snap').text; },
    open(url) { return T('go', url); },
    eval: ev,
    form() {
      const calls = [T('type', 'css=#name', '벤치', '--clear'), T('click', 'css=#agree'), T('click', 'role=button[name="제출"]')];
      return { calls, ok: ev(EXPR.out) === '제출됨: 벤치' };
    },
    iframe() { ev(EXPR.removeSame); T('type', 'css=#fin', '프레임값'); T('click', 'text=프레임 버튼'); return T('snap', '--all').text.includes('프레임 눌림: 프레임값'); },
    shadow() { T('type', 'css=input[placeholder="섀도 입력"]', '섀도값'); T('click', 'text=섀도 버튼'); return T('snap', '--all').text.includes('섀도 눌림: 섀도값'); },
    confirm() { T('click', 'text=확인 띄우기'); T('dialog', 'accept'); return ev(EXPR.dlg) === 'confirm: true'; },
    prompt() { T('click', 'text=입력 띄우기'); T('dialog', 'accept', '벤치값'); return ev(EXPR.dlg) === 'prompt: 벤치값'; },
    upload(file) { T('upload', 'css=#file', file); return String(ev(EXPR.files)).includes('bench.txt'); },
    late() { T('click', 'text=지연 표시'); T('click', 'text=늦게 나타난 버튼'); return String(ev(EXPR.late)).includes('늦은 버튼 눌림'); },
    collect() {
      const r = T('collect', 'css=#feed > *', '제목=h2', '--limit', '60', '--scrolls', '30');
      return { ms: r.ms, count: lastJson(r.text.replace(/\n\(.*\)\s*$/s, ''))?.rows?.length ?? 0, calls: 1 };
    },
    lexical() { T('type', 'css=div[contenteditable=true]', '새 내용', '--clear'); return ev(EXPR.lexical) === '새 내용'; },
    xfeed() {
      const r = T('collect', 'css=article[data-testid=tweet]', '본문=[data-testid=tweetText]', '--limit', '10', '--scrolls', '10');
      return { ms: r.ms, count: lastJson(r.text.replace(/\n\(.*\)\s*$/s, ''))?.rows?.length ?? 0 };
    },
    wait(ms) { return T('wait', String(ms)); },
    cleanup() { T('release'); },
  };
}

function playwrightAdapter() {
  const P = (...a) => run('node', [BIN.playwright, '--session', 'bench', ...a]);
  const code = (fn) => {
    const r = P('run-code', fn);
    const m = r.text.match(/### Result\s*\n([\s\S]*?)\n###/);
    return { r, v: m ? asObj(lastJson(m[1].trim())) : null };
  };
  const ev = (e) => code(`async page => await page.evaluate(${JSON.stringify(e)})`).v;
  return {
    name: 'playwright',
    async startup() { P('close'); return P('open', 'about:blank').ms; },
    snap() { return P('snapshot').ms; },
    snapText() { return P('snapshot').text; },
    open(url) { return code(`async page => { await page.goto(${JSON.stringify(url)}); return 1; }`).r; },
    eval: ev,
    form() {
      const { r } = code(`async page => { await page.locator('#name').fill('벤치'); await page.locator('#agree').check(); await page.getByRole('button', { name: '제출' }).click(); return 1; }`);
      return { calls: [r], ok: ev(EXPR.out) === '제출됨: 벤치' };
    },
    iframe() { ev(EXPR.removeSame); return code(`async page => { const f = page.frameLocator('#cross'); await f.locator('#fin').fill('프레임값'); await f.getByText('프레임 버튼').click(); return await f.locator('button').textContent(); }`).v === '프레임 눌림: 프레임값'; },
    shadow() { return code(`async page => { await page.locator('input[placeholder="섀도 입력"]').fill('섀도값'); await page.getByText('섀도 버튼').click(); return await page.getByText(/섀도 눌림/).textContent(); }`).v === '섀도 눌림: 섀도값'; },
    confirm() { code(`async page => { page.once('dialog', (d) => d.accept()); await page.getByText('확인 띄우기').click(); return 1; }`); return ev(EXPR.dlg) === 'confirm: true'; },
    prompt() { code(`async page => { page.once('dialog', (d) => d.accept('벤치값')); await page.getByText('입력 띄우기').click(); return 1; }`); return ev(EXPR.dlg) === 'prompt: 벤치값'; },
    upload(file) { code(`async page => { await page.locator('#file').setInputFiles(${JSON.stringify(file)}); return 1; }`); return String(ev(EXPR.files)).includes('bench.txt'); },
    late() { return code(`async page => { await page.getByText('지연 표시').click(); await page.getByText('늦게 나타난 버튼').click(); return await page.locator('#late').textContent(); }`).v?.includes?.('늦은 버튼 눌림') ?? false; },
    collect() {
      const { r, v } = code(`async page => { const seen = new Set(); for (let i = 0; i < 30 && seen.size < 60; i++) { for (const t of await page.locator('#feed > * h2').allTextContents()) seen.add(t); await page.mouse.wheel(0, 600); await page.waitForTimeout(300); } return seen.size; }`);
      return { ms: r.ms, count: Number(v) || 0, calls: 1 };
    },
    lexical() { code(`async page => { await page.locator('div[contenteditable=true]').first().fill('새 내용'); return 1; }`); return ev(EXPR.lexical) === '새 내용'; },
    xfeed() {
      const { r, v } = code(`async page => { const seen = new Set(); for (let i = 0; i < 10 && seen.size < 10; i++) { for (const t of await page.locator('article[data-testid=tweet] [data-testid=tweetText]').allTextContents()) seen.add(t); await page.mouse.wheel(0, 800); await page.waitForTimeout(800); } return seen.size; }`);
      return { ms: r.ms, count: Number(v) || 0 };
    },
    wait(ms) { return code(`async page => { await page.waitForTimeout(${ms}); return 1; }`).r; },
    cleanup() { P('close'); },
  };
}

function agentBrowserAdapter() {
  const refs = (snap) => (name) => (snap.split('\n').filter((l) => l.includes(`"${name}"`)).pop()?.match(/ref=(e\d+)/) || [])[1];
  const A = (...a) => run(BIN.agentBrowser, ['--session', 'bench', ...a]);
  const ev = (e) => {
    const r = A('--json', 'eval', e);
    try { return asObj(JSON.parse(r.text.trim().split('\n').pop()).data.result); } catch { return null; }
  };
  return {
    name: 'agent-browser',
    async startup() { A('close'); return A('open', 'about:blank').ms; },
    snap() { return A('snapshot').ms; },
    // agent-browser 문서가 에이전트에게 권하는 대화형 요소만의 스냅샷입니다.
    snapText() { return A('snapshot', '-i').text; },
    open(url) { return A('open', url); },
    eval: ev,
    form() {
      const calls = [A('fill', '#name', '벤치'), A('check', '#agree'), A('find', 'role', 'button', 'click', '--name', '제출')];
      return { calls, ok: ev(EXPR.out) === '제출됨: 벤치' };
    },
    // agent-browser는 스냅샷 참조(@e12)로 조작하는 것이 기본입니다. iframe·Shadow DOM 안은 CSS 선택자로 찾지 못합니다.
    iframe() { ev(EXPR.removeSame); const r = refs(A('snapshot', '-i').text); A('fill', '@' + r('프레임 입력'), '프레임값'); A('click', '@' + r('프레임 버튼')); return A('snapshot').text.includes('프레임 눌림: 프레임값'); },
    shadow() { const r = refs(A('snapshot', '-i').text); A('fill', '@' + r('섀도 입력'), '섀도값'); A('click', '@' + r('섀도 버튼')); return A('snapshot').text.includes('섀도 눌림: 섀도값'); },
    confirm() { A('find', 'text', '확인 띄우기', 'click'); A('dialog', 'accept'); return ev(EXPR.dlg) === 'confirm: true'; },
    prompt() { A('find', 'text', '입력 띄우기', 'click'); A('dialog', 'accept', '벤치값'); return ev(EXPR.dlg) === 'prompt: 벤치값'; },
    upload(file) { A('upload', '#file', file); return String(ev(EXPR.files)).includes('bench.txt'); },
    late() { A('find', 'text', '지연 표시', 'click'); A('find', 'text', '늦게 나타난 버튼', 'click'); return String(ev(EXPR.late)).includes('늦은 버튼 눌림'); },
    collect() {
      const t0 = performance.now();
      let calls = 0, count = 0;
      for (let i = 0; i < 30 && count < 60; i++) {
        A('scroll', 'down', '600'); calls++;
        A('wait', '300'); calls++;
        count = Number(ev(EXPR.feedCount)) || 0; calls++;
      }
      return { ms: performance.now() - t0, count, calls };
    },
    lexical() { A('fill', 'div[contenteditable=true]', '새 내용'); return ev(EXPR.lexical) === '새 내용'; },
    xfeed() {
      const t0 = performance.now();
      A('wait', '3000');
      return { ms: performance.now() - t0, count: Number(ev("document.querySelectorAll('article[data-testid=tweet] [data-testid=tweetText]').length")) || 0 };
    },
    wait(ms) { return A('wait', String(ms)); },
    cleanup() { A('close'); },
  };
}

function egoAdapter() {
  let spaceId = null;
  // ego는 스크립트 하나에 여러 동작을 넣는 방식입니다. 마지막 줄에 "@@JSON"으로 결과를 남깁니다.
  const E = (body) => {
    const prelude = spaceId == null
      ? `const task = await taskSpace("tabhand-bench-${Date.now()}");`
      : `const task = await taskSpace(${spaceId});`;
    const r = run(BIN.ego, ['nodejs'], `${prelude}\nconst page = task.page("p1");\nconst __r = await (async () => { ${body} })();\nconsole.log("@@" + JSON.stringify({ id: task.spaceId, r: __r ?? null }));\n`);
    const m = r.text.match(/@@(.*)\s*$/);
    let v = null;
    if (m) { try { const o = JSON.parse(m[1]); spaceId = o.id; v = asObj(o.r); } catch {} }
    return { r, v };
  };
  const ev = (e) => E(`return await page.evaluate(${JSON.stringify(e)});`).v;
  return {
    name: 'ego',
    async startup() { return E(`await page.goto("about:blank"); return 1;`).r.ms; },
    snap() { return E(`await page.snapshot(); return 1;`).r.ms; },
    snapText() { return String(E(`return await page.snapshot();`).v ?? ''); },
    open(url) { return E(`await page.goto(${JSON.stringify(url)}); return 1;`).r; },
    eval: ev,
    form() {
      const { r } = E(`await page.fill("#name", "벤치"); await page.click("#agree"); await page.click("loc=role:button[name='제출']"); return 1;`);
      return { calls: [r], ok: ev(EXPR.out) === '제출됨: 벤치' };
    },
    iframe() { ev(EXPR.removeSame); E(`await page.fill("#fin", "프레임값"); await page.click("text=프레임 버튼"); return 1;`); return (E(`return await page.snapshot();`).v || '').includes('프레임 눌림: 프레임값'); },
    shadow() { E(`await page.fill('input[placeholder="섀도 입력"]', "섀도값"); await page.click("text=섀도 버튼"); return 1;`); return (E(`return await page.snapshot();`).v || '').includes('섀도 눌림: 섀도값'); },
    confirm() { E(`await page.click("text=확인 띄우기"); await page.acceptDialog(); return 1;`); return ev(EXPR.dlg) === 'confirm: true'; },
    prompt() { E(`await page.click("text=입력 띄우기"); await page.acceptDialog("벤치값"); return 1;`); return ev(EXPR.dlg) === 'prompt: 벤치값'; },
    upload(file) { E(`await page.setInputFiles("#file", [${JSON.stringify(file.replace(/\\/g, '/'))}]); return 1;`); return String(ev(EXPR.files)).includes('bench.txt'); },
    late() { E(`await page.click("text=지연 표시"); await page.click("text=늦게 나타난 버튼"); return 1;`); return String(ev(EXPR.late)).includes('늦은 버튼 눌림'); },
    collect() {
      const { r, v } = E(`const seen = new Set(); await page.mouse.move(400, 400); for (let i = 0; i < 30 && seen.size < 60; i++) { for (const t of await page.evaluate(() => [...document.querySelectorAll('#feed > * h2')].map((h) => h.textContent))) seen.add(t); await page.mouse.wheel(0, 600); await page.waitForTimeout(300); } return seen.size;`);
      return { ms: r.ms, count: Number(v) || 0, calls: 1 };
    },
    lexical() { E(`await page.fill("div[contenteditable=true]", "새 내용"); return 1;`); return ev(EXPR.lexical) === '새 내용'; },
    xfeed() {
      const { r, v } = E(`const seen = new Set(); await page.mouse.move(400, 400); for (let i = 0; i < 10 && seen.size < 10; i++) { for (const t of await page.evaluate(() => [...document.querySelectorAll('article[data-testid=tweet] [data-testid=tweetText]')].map((h) => h.textContent))) seen.add(t); await page.mouse.wheel(0, 800); await page.waitForTimeout(800); } return seen.size;`);
      return { ms: r.ms, count: Number(v) || 0 };
    },
    wait(ms) { return E(`await page.waitForTimeout(${ms}); return 1;`).r; },
    cleanup() { if (spaceId != null) E(`await task.finish({ keep: [] }); return 1;`); },
  };
}

// ---------------- 시나리오 ----------------

function startFgWatch(file) {
  return spawn('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', join(HERE, 'fgwatch.ps1'), file], { stdio: 'ignore', windowsHide: true });
}
function fgSummary(file) {
  if (!existsSync(file)) return { switches: 0, titles: [] };
  const rows = readFileSync(file, 'utf8').replace(/^﻿/, '').trim().split(/\r?\n/).map((l) => l.slice(l.indexOf('|') + 1));
  const first = rows[0];
  const away = rows.slice(1).filter((t) => t && t !== first);
  return { switches: Math.max(0, rows.length - 1), titles: [...new Set(away)].slice(0, 8) };
}

async function bench(a, base, file) {
  const res = { tool: a.name };
  const step = (label) => process.stdout.write(`  ${a.name}: ${label}\n`);
  const fg = join(TMP, `fg-${a.name}.txt`);
  const watch = startFgWatch(fg);
  try {
    step('시작'); res.startup_ms = Math.round(await a.startup());
    a.open(`${base}/`);
    step('명령 지연(snapshot 10회)');
    const lat = Array.from({ length: 10 }, () => a.snap());
    res.snap_avg_ms = Math.round(lat.reduce((x, y) => x + y, 0) / lat.length);
    res.snap_max_ms = Math.round(Math.max(...lat));
    step('폼 입력(열기·스냅샷 뒤, 5회 중앙값)');
    const forms = [];
    let form;
    // 실제 에이전트처럼 페이지를 연 뒤 스냅샷을 한 번 보고 나서 조작합니다(스냅샷 시간은 재지 않습니다).
    for (let i = 0; i < 5; i++) {
      a.open(`${base}/`);
      a.snap();
      const t0 = performance.now();
      form = a.form();
      forms.push({ ms: performance.now() - t0, ok: form.ok });
    }
    const sorted = forms.map((x) => x.ms).sort((x, y) => x - y);
    res.form = { ok: forms.every((x) => x.ok), ms: Math.round(sorted[2]), min_ms: Math.round(sorted[0]), max_ms: Math.round(sorted[4]), calls: form.calls.length };
    step('정확도');
    const acc = {};
    for (const k of ['iframe', 'shadow', 'confirm', 'prompt', 'upload', 'late']) {
      if (k === 'iframe' || k === 'shadow' || k === 'late') a.open(`${base}/`);
      try { acc[k] = !!(k === 'upload' ? a.upload(file) : a[k]()); } catch (e) { acc[k] = false; }
    }
    res.accuracy = acc;
    step('무한 스크롤 수집(60개)');
    a.open(`${base}/list.html`);
    const col = a.collect();
    res.collect = { count: col.count, ms: Math.round(col.ms), calls: col.calls };
    step('공개 글 읽기(디시)');
    const t1 = performance.now();
    const o = a.open(DC_URL);
    const dcRaw = a.eval(EXPR.dc);
    const dc = asObj(dcRaw) || {};
    res.dc = { ms: Math.round(performance.now() - t1), title: dc.title || null, comments: dc.comments?.length ?? 0, out_chars: (o.text?.length ?? 0) + JSON.stringify(dcRaw ?? '').length };
    // 에이전트가 페이지를 처음 볼 때 받는 기본 스냅샷의 크기(토큰 비용)입니다.
    res.dc.snap_chars = a.snapText().length;
    step('리치 편집기(Lexical)');
    a.open(LEXICAL_URL); a.wait(2500);
    res.lexical = !!a.lexical();
    step('로그인 상태');
    res.login = {};
    for (const [site, url] of Object.entries(LOGIN_URL)) {
      a.open(url); a.wait(4000);
      res.login[site] = a.eval(EXPR.login[site]) === true;
    }
    step('X 피드 수집(10개)');
    a.open(LOGIN_URL.x); a.wait(3000);
    const xf = a.xfeed();
    res.xfeed = { count: xf.count, ms: Math.round(xf.ms) };
    step('자동화 감지(sannysoft)');
    a.open(SANNY_URL); a.wait(5000);
    res.detect = asObj(a.eval(EXPR.detect));
  } catch (e) {
    res.error = String(e.stack || e);
  } finally {
    step('정리');
    try { a.cleanup(); } catch {}
    await sleep(500);
    watch.kill();
    res.focus = fgSummary(fg);
  }
  return res;
}

const ADAPTERS = { tabhand: tabhandAdapter, playwright: playwrightAdapter, 'agent-browser': agentBrowserAdapter, ego: egoAdapter };
const pick = process.argv.slice(2).filter((n) => ADAPTERS[n]);
const names = pick.length ? pick : Object.keys(ADAPTERS);
// 서버는 따로 띄웁니다. spawnSync가 이벤트 루프를 막으므로 같은 프로세스의 서버는 응답하지 못합니다.
const server = spawn(process.execPath, [join(HERE, '..', 'tests', 'server.mjs'), '8765'], { stdio: 'ignore', windowsHide: true });
await sleep(800);
const base = 'http://127.0.0.1:8765';
const file = join(TMP, 'bench.txt');
writeFileSync(file, 'tabhand bench');
const all = [];
try {
  for (const n of names) {
    console.log(`[${n}]`);
    all.push(await bench(ADAPTERS[n](base), base, file));
  }
} finally {
  server.kill();
}
mkdirSync(join(HERE, 'results'), { recursive: true });
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const outFile = join(HERE, 'results', `${stamp}.json`);
writeFileSync(outFile, JSON.stringify(all, null, 2));
rmSync(TMP, { recursive: true, force: true });
console.log(JSON.stringify(all, null, 2));
console.log(`저장: ${outFile}`);
