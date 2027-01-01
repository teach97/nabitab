// 작업 공간이 없을 때 사용자 탭(--tab)을 다루는 명령을 확인합니다: 빈 창을 만들지 않는지, 차단 사이트·설정 화면·승인 확인이 빠지지 않는지 봅니다.
// Playwright의 시험용 Chromium을 임시 프로필과 임시 사용자 폴더로 직접 띄우므로, 사용자의 크롬과 기록은 건드리지 않습니다(네이티브 호스트는 등록되어 있어야 합니다).
// 사용법: node tests/user-tab-smoke.mjs [nabitab 실행 파일] [확장 폴더]
import { spawn, execFile, spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const exe = path.resolve(process.argv[2] ?? 'target/release/nabitab.exe');
const ext = path.resolve(process.argv[3] ?? 'extension');
const ID = 'jebaojjmbohjmdpcikjiigmlkdbggjdf'; // manifest.json의 key로 정해지는 개발용 확장 ID
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (fn, ms = 15000) => {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(100)) { const v = await fn(); if (v) return v; }
  throw new Error(`시간 초과: ${fn}`);
};
let failures = 0;
const check = (label, ok, detail = '') => {
  console.log(`${ok ? '통과' : '실패'}: ${label}${detail ? ` (${String(detail).replace(/\s+/g, ' ').slice(0, 160)})` : ''}`);
  if (!ok) failures++;
};

const root = path.join(process.env.LOCALAPPDATA, 'ms-playwright');
const chrome = fs.readdirSync(root).filter((d) => /^chromium-\d+$/.test(d)).sort((a, b) => b.split('-')[1] - a.split('-')[1])
  .flatMap((d) => ['chrome-win64', 'chrome-win'].map((w) => path.join(root, d, w, 'chrome.exe'))).find((p) => fs.existsSync(p));
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'nabitab-usertab-'));
const sessions = path.join(home, '.nabitab', 'sessions');
fs.mkdirSync(sessions, { recursive: true });
const env = { ...process.env, USERPROFILE: home, HOME: home };

const server = createServer((req, res) => {
  res.setHeader('content-type', 'text/html; charset=utf-8');
  res.end('<!doctype html><title>사용자 탭</title><p>사용자 탭 본문</p><button onclick="this.dataset.hit=1">계정 삭제</button><button onclick="document.title=\'평범한 버튼 눌림\'">평범한 버튼</button>');
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}/`;

const browser = spawn(chrome, [`--user-data-dir=${path.join(home, 'chrome')}`, `--disable-extensions-except=${ext}`, `--load-extension=${ext}`,
  '--remote-debugging-port=0', '--no-first-run', '--no-default-browser-check', '--lang=ko', '--mute-audio', '--disable-backgrounding-occluded-windows',
  '--disable-features=CalculateNativeWinOcclusion', '--window-size=1200,900', 'about:blank'], { env, stdio: 'ignore' });
try {
  const session = (await until(() => fs.readdirSync(sessions).find((f) => f.endsWith('.json')))).replace('.json', '');
  const run = (...args) => new Promise((r) => execFile(exe, ['--profile', session, ...args], { env, encoding: 'utf8' }, (e, out, err) => r({ ok: !e, text: (out + err).trim() })));

  // 시험에 필요한 설정과 확인은 확장의 서비스 워커에서 직접 합니다.
  const port = Number(fs.readFileSync(path.join(home, 'chrome', 'DevToolsActivePort'), 'utf8').split('\n')[0]);
  const worker = await until(async () => (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'service_worker' && t.url === `chrome-extension://${ID}/background.js`));
  const ws = new WebSocket(worker.webSocketDebuggerUrl);
  await new Promise((r, x) => { ws.onopen = r; ws.onerror = x; });
  const waiting = new Map();
  ws.onmessage = (m) => { const d = JSON.parse(m.data); waiting.get(d.id)?.(d.result); waiting.delete(d.id); };
  let seq = 0;
  const sw = async (expression) => {
    const r = await new Promise((done) => { waiting.set(++seq, done); ws.send(JSON.stringify({ id: seq, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } })); });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };
  const set = (s) => sw(`chrome.storage.local.set({ settings: ${JSON.stringify(s)} }).then(() => { settingsCache = null; })`);
  const noSpace = async () => (await sw('spaces.size')) === 0 && (await sw('chrome.windows.getAll().then((w) => w.length)')) === 1;
  const hit = (tab) => sw(`chrome.scripting.executeScript({ target: { tabId: ${tab} }, func: () => document.querySelector('button').dataset.hit || '' }).then((r) => r[0].result)`);
  const tab = await sw(`chrome.tabs.create({ url: ${JSON.stringify(url)} }).then((t) => t.id)`);
  await until(() => sw(`chrome.tabs.get(${tab}).then((t) => t.url === ${JSON.stringify(url)} && t.status === 'complete')`));
  // 시험마다 작업 공간이 없고 버튼이 눌리지 않은 상태에서 시작합니다.
  const fresh = async (s = {}) => {
    await run('release');
    await set(s);
    await sw(`chrome.scripting.executeScript({ target: { tabId: ${tab} }, func: () => { delete document.querySelector('button').dataset.hit; } })`);
    await until(noSpace);
  };
  let r;

  for (const [cmd, ...args] of [['text'], ['snap'], ['eval', 'document.title'], ['click', 'text=평범한 버튼']]) {
    await fresh();
    r = await run(cmd, ...args, '--tab', String(tab));
    check(`${cmd} --tab은 작업 창을 만들지 않음`, r.ok && await noSpace(), r.text);
  }
  await fresh();
  r = await run('text', '--tab', '999999999');
  check('없는 탭 번호는 창을 만들지 않고 오류', !r.ok && /탭이 없습니다/.test(r.text) && await noSpace(), r.text);

  for (const [cmd, ...args] of [['text'], ['click', 'text=계정 삭제']]) {
    await fresh({ blocked: ['127.0.0.1'], approval: 'allow' });
    r = await run(cmd, ...args, '--tab', String(tab));
    check(`차단 사이트는 첫 ${cmd} --tab부터 막음`, !r.ok && /접근을 막은 사이트/.test(r.text) && !(await hit(tab)) && await noSpace(), r.text);
  }
  await fresh({ userTabs: 'block' });
  r = await run('text', '--tab', String(tab));
  check('일반 탭 접근을 끄면 막음', !r.ok && /사용자의 탭을 쓰지 못하게/.test(r.text) && await noSpace(), r.text);

  const own = await sw(`chrome.tabs.create({ url: chrome.runtime.getURL('ui/options.html'), active: false }).then((t) => t.id)`);
  await until(() => sw(`chrome.tabs.get(${own}).then((t) => t.status === 'complete')`));
  await fresh({ ownPages: 'block' });
  r = await run('text', '--tab', String(own));
  check('설정 화면은 첫 명령부터 막음', !r.ok && /설정 접근: 차단/.test(r.text), r.text);
  await sw(`chrome.tabs.remove(${own})`);

  for (const allow of [false, true]) {
    await fresh({ approval: 'ask', notifyApproval: false });
    const click = run('click', 'text=계정 삭제', '--tab', String(tab));
    const asked = await until(() => sw(`spaces.get('default')?.approval?.waiting === true`), 8000).catch(() => false);
    const early = await hit(tab);
    if (asked) await sw(`API.approve({ name: 'default', allow: ${allow} })`);
    r = await click;
    check(`민감한 버튼은 승인 창을 띄우고, ${allow ? '허용하면 누름' : '거부하면 누르지 않음'}`, asked && !early && r.ok === allow && !!(await hit(tab)) === allow, r.text);
  }

  await fresh();
  r = await run('snap');
  check('탭을 지정하지 않은 명령은 전처럼 작업 창을 씀', r.ok && (await sw('spaces.size')) === 1, r.text);
  ws.close();
} catch (e) {
  check('시험 진행', false, e.stack);
} finally {
  spawnSync('taskkill', ['/PID', String(browser.pid), '/T', '/F'], { stdio: 'ignore' });
  server.close();
  await sleep(1000);
  fs.rmSync(home, { recursive: true, force: true, maxRetries: 8 });
}
console.log(failures ? `실패 ${failures}건` : '모두 통과');
process.exit(failures ? 1 : 0);
