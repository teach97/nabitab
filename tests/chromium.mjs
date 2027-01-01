// 사용자 탭 시험들이 함께 쓰는 실행기입니다. Playwright의 시험용 Chromium을 임시 프로필과 임시 사용자 폴더로 직접 띄우므로,
// 사용자의 크롬과 기록은 건드리지 않습니다(네이티브 호스트는 등록되어 있어야 합니다). 창이 뜨므로 화면을 쓰는 중이면 보이지 않는 데스크톱에서 실행합니다.
// 시험 파일의 인자: [nabitab 실행 파일] [확장 폴더]
import { spawn, execFile, spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const ID = 'jebaojjmbohjmdpcikjiigmlkdbggjdf'; // manifest.json의 key로 정해지는 개발용 확장 ID
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const until = async (fn, ms = 15000) => {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(100)) { const v = await fn(); if (v) return v; }
  throw new Error(`시간 초과: ${fn}`);
};
let failures = 0;
export const check = (label, ok, detail = '') => {
  console.log(`${ok ? '통과' : '실패'}: ${label}${detail ? ` (${String(detail).replace(/\s+/g, ' ').slice(0, 160)})` : ''}`);
  if (!ok) failures++;
};

// 시험 페이지가 열린 사용자 탭 하나를 준비하고 test를 실행한 뒤, 모두 정리하고 끝냅니다.
export async function withChromium(test) {
  const exe = path.resolve(process.argv[2] ?? 'target/release/nabitab.exe');
  const ext = path.resolve(process.argv[3] ?? 'extension');
  const root = path.join(process.env.LOCALAPPDATA, 'ms-playwright');
  const chrome = fs.readdirSync(root).filter((d) => /^chromium-\d+$/.test(d)).sort((a, b) => b.split('-')[1] - a.split('-')[1])
    .flatMap((d) => ['chrome-win64', 'chrome-win'].map((w) => path.join(root, d, w, 'chrome.exe'))).find((p) => fs.existsSync(p));
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'nabitab-usertab-'));
  const sessions = path.join(home, '.nabitab', 'sessions');
  fs.mkdirSync(sessions, { recursive: true });
  const env = { ...process.env, USERPROFILE: home, HOME: home };

  const server = createServer((req, res) => {
    if (req.url.startsWith('/api')) { res.setHeader('content-type', 'application/json'); return void res.end('{"secret":1}'); }
    res.setHeader('content-type', 'text/html; charset=utf-8');
    res.end('<!doctype html><title>사용자 탭</title><p>사용자 탭 본문</p><button onclick="this.dataset.hit=1">계정 삭제</button><button onclick="document.title=\'평범한 버튼 눌림\'">평범한 버튼</button><script>setInterval(() => fetch("/api?" + location.hostname), 300)</script>');
  });
  await new Promise((r) => server.listen(0, r));
  const url = `http://127.0.0.1:${server.address().port}/`;
  const browser = spawn(chrome, [`--user-data-dir=${path.join(home, 'chrome')}`, `--disable-extensions-except=${ext}`, `--load-extension=${ext}`,
    '--remote-debugging-port=0', '--no-first-run', '--no-default-browser-check', '--lang=ko', '--mute-audio', '--disable-backgrounding-occluded-windows',
    '--disable-features=CalculateNativeWinOcclusion', '--window-size=1200,900', 'about:blank'], { env, stdio: 'ignore' });
  const sockets = [];
  try {
    const session = (await until(() => fs.readdirSync(sessions).find((f) => f.endsWith('.json')))).replace('.json', '');
    const run = (...args) => new Promise((r) => execFile(exe, ['--profile', session, ...args], { env, encoding: 'utf8' }, (e, out, err) => r({ ok: !e, text: (out + err).trim() })));
    const port = Number(fs.readFileSync(path.join(home, 'chrome', 'DevToolsActivePort'), 'utf8').split('\n')[0]);
    // CDP 대상(확장의 서비스 워커나 화면)에 붙어 식을 실행하는 함수를 돌려줍니다.
    const attach = async (match) => {
      const target = await until(async () => (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(match));
      const ws = new WebSocket(target.webSocketDebuggerUrl);
      sockets.push(ws);
      await new Promise((r, x) => { ws.onopen = r; ws.onerror = x; });
      const waiting = new Map();
      ws.onmessage = (m) => { const d = JSON.parse(m.data); waiting.get(d.id)?.(d.result); waiting.delete(d.id); };
      let seq = 0;
      const send = (method, params) => new Promise((done) => { waiting.set(++seq, done); ws.send(JSON.stringify({ id: seq, method, params })); });
      const evaluate = async (expression) => {
        const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
        if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
        return r.result.value;
      };
      return Object.assign(evaluate, { send });
    };
    const sw = await attach((t) => t.type === 'service_worker' && t.url === `chrome-extension://${ID}/background.js`);
    const tab = await sw(`chrome.tabs.create({ url: ${JSON.stringify(url)} }).then((t) => t.id)`);
    const loaded = (u) => until(() => sw(`chrome.tabs.get(${tab}).then((t) => t.url === ${JSON.stringify(u)} && t.status === 'complete')`));
    await loaded(url);
    const set = (s) => sw(`chrome.storage.local.set({ settings: ${JSON.stringify(s)} }).then(() => { settingsCache = null; })`);
    const noSpace = async () => (await sw('spaces.size')) === 0 && (await sw('chrome.windows.getAll().then((w) => w.length)')) === 1;
    const hit = () => sw(`chrome.scripting.executeScript({ target: { tabId: ${tab} }, func: () => document.querySelector('button').dataset.hit || '' }).then((r) => r[0].result)`);
    // 시험마다 작업 공간이 없고 버튼이 눌리지 않은 상태에서 시작합니다.
    const fresh = async (s = {}) => {
      await run('release');
      await set(s);
      await sw(`chrome.scripting.executeScript({ target: { tabId: ${tab} }, func: () => { delete document.querySelector('button').dataset.hit; } })`);
      await until(noSpace);
    };
    await test({ run, attach, sw, url, ID, tab: String(tab), loaded, set, noSpace, hit, fresh });
  } catch (e) {
    check('시험 진행', false, e.stack);
  } finally {
    for (const ws of sockets) ws.close();
    spawnSync('taskkill', ['/PID', String(browser.pid), '/T', '/F'], { stdio: 'ignore' });
    server.close();
    await sleep(1000);
    fs.rmSync(home, { recursive: true, force: true, maxRetries: 8 });
  }
  console.log(failures ? `실패 ${failures}건` : '모두 통과');
  process.exit(failures ? 1 : 0);
}
