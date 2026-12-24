// MCP 스모크 테스트: node tests/mcp-smoke.mjs <nabitab.exe 경로>
// 크롬과 Nabitab 확장이 실행 중이어야 합니다. 시험 페이지 서버는 이 스크립트가 띄우고 닫습니다.
import { spawn, execFileSync } from 'node:child_process';
import { createInterface } from 'node:readline';
import fs, { mkdtempSync, writeFileSync, readFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { startServer } from './server.mjs';

const exe = process.argv[2];
const server = await startServer();
const url = `http://127.0.0.1:${server.address().port}/`;

const child = spawn(exe, ['mcp'], { stdio: ['pipe', 'pipe', 'inherit'] });
const waiting = new Map();
createInterface({ input: child.stdout }).on('line', (line) => {
  const msg = JSON.parse(line);
  waiting.get(msg.id)?.(msg);
  waiting.delete(msg.id);
});
let nextId = 1;
function rpc(method, params) {
  const id = nextId++;
  child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
  return new Promise((r) => waiting.set(id, r));
}
async function tool(name, args) {
  const t = Date.now();
  const r = (await rpc('tools/call', { name, arguments: args })).result;
  return { ...r, ms: Date.now() - t };
}

let failures = 0;
function check(label, ok, detail = '') {
  console.log(`${ok ? '통과' : '실패'}: ${label}${detail ? ` (${detail})` : ''}`);
  if (!ok) failures++;
}

const init = await rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'smoke', version: '0' } });
check('initialize', init.result?.serverInfo?.name === 'nabitab');
child.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n');

const list = await rpc('tools/list', {});
check('tools/list', list.result.tools.length === 32, `${list.result.tools.length}개`);

const nav = await tool('navigate', { url, new_tab: true });
check('navigate', !nav.isError, `${nav.ms}ms`);
// MCP 서버는 따로 정하지 않으면 프로세스마다 자기 작업 공간(mcp-<pid>)을 씁니다.
const space = `mcp-${child.pid}`;
const spacesNow = () => execFileSync(exe, ['spaces'], { encoding: 'utf8' });
check('MCP 전용 작업 공간', spacesNow().includes(space), space);

const b = await tool('batch', { steps: [
  { tool: 'snapshot' },
  { tool: 'type', args: { ref: 'e2', text: 'MCP 입력', clear: true } },
  { tool: 'click', args: { target: 'e3' } },
  { tool: 'click', args: { target: 'e4' } },
  { tool: 'wait', args: { text: '제출됨: MCP 입력' } },
  { tool: 'eval', args: { expression: "({ agree: document.getElementById('agree').checked, trusted: document.getElementById('trusted').textContent })" } },
] });
const last = b.content.at(-1).text;
check('batch 6단계', !b.isError && b.content.length === 6, `${b.ms}ms`);
check('batch 결과 반영', /"agree": true/.test(last), last.replace(/\s+/g, ' '));

const shot = await tool('screenshot', {});
const img = shot.content[0];
if (shot.isError && /가려져|최소화/.test(img.text)) {
  console.log(`건너뜀: screenshot (에이전트 창이 가려져 있음: ${img.text})`);
} else {
  check('screenshot 이미지 반환', img.type === 'image' && img.mimeType === 'image/png' && img.data.length > 1000, `${shot.ms}ms, ${img.data?.length}자`);
}

const bad = await tool('click', { target: 'e999' });
check('오류는 isError로 반환', bad.isError === true, bad.content[0].text);

const badBatch = await tool('batch', { steps: [{ tool: 'snapshot' }, { tool: 'click', args: { target: 'e999' } }, { tool: 'snapshot' }] });
check('batch는 실패 단계에서 멈춤', badBatch.isError && badBatch.content.length === 2);

// ---- 1단계: Shadow DOM·iframe, 대화상자, 선택자·자동 대기 ----
const textOf = (r) => r.content.map((c) => c.text).join('\n');
const page = async (expr) => textOf(await tool('eval', { expression: expr }));

const snap = textOf(await tool('snapshot', {}));
const crossRef = /\[iframe\] http:\/\/localhost[^\n]*\n\s+\[(e\d+)\] textbox[^\n]*\n\s+\[(e\d+)\] button/.exec(snap);
check('snapshot: Shadow DOM', /textbox "섀도 입력"/.test(snap));
check('snapshot: 같은 출처 iframe', /\[iframe\] http:\/\/127\.0\.0\.1/.test(snap));
check('snapshot: 다른 사이트 iframe', !!crossRef);

const fr = await tool('batch', { steps: [
  { tool: 'type', args: { ref: 'role=textbox[name="섀도 입력"]', text: '섀도MCP' } },
  { tool: 'click', args: { target: 'text=섀도 버튼' } },
  { tool: 'type', args: { ref: crossRef[1], text: '교차MCP' } },
  { tool: 'click', args: { target: crossRef[2] } },
  { tool: 'snapshot' },
] });
check('Shadow DOM 입력·클릭', !fr.isError && (await page("document.querySelector('shadow-box').shadowRoot.querySelector('button').textContent")) === '섀도 눌림: 섀도MCP');
check('다른 사이트 iframe 입력·클릭', /button "프레임 눌림: 교차MCP"/.test(fr.content.at(-1).text));

const amb = await tool('click', { target: 'text=프레임' });
check('여러 iframe에 걸친 선택자는 후보 안내', amb.isError && /2개/.test(textOf(amb)));

const opened = await tool('click', { target: 'text=확인 띄우기' });
check('confirm 감지', /대화상자가 열렸습니다. confirm "계속할까요\?"/.test(textOf(opened)));
const blocked = await tool('snapshot', {});
check('대화상자가 열린 동안 다른 동작은 즉시 안내', blocked.isError && /대화상자가 열려 있어/.test(textOf(blocked)));
await tool('dialog', { action: 'accept' });
check('confirm 수락', (await page("document.getElementById('dlg').textContent")) === 'confirm: true');
await tool('click', { target: 'text=입력 띄우기' });
await tool('dialog', { action: 'accept', text: 'MCP값' });
check('prompt 입력값', (await page("document.getElementById('dlg').textContent")) === 'prompt: MCP값');
// confirm을 수락하자마자 prompt가 열리는 경우: 응답보다 다음 대화상자가 먼저 열려도 상태를 잃지 않아야 합니다(경쟁 상태라 여러 번 확인).
let chained = 0;
for (let i = 0; i < 8; i++) {
  await tool('click', { target: 'text=연속 띄우기' });
  await tool('dialog', { action: 'accept' });
  const next = await tool('snapshot', {});
  const done = !(await tool('dialog', { action: 'accept', text: 'DELETE' })).isError;
  if (/prompt "DELETE를 입력하세요"/.test(textOf(next)) && done && (await page("document.getElementById('dlg').textContent")) === 'chain: DELETE') chained++;
}
check('confirm 직후 열린 prompt 감지', chained === 8, `${chained}/8`);

// 에이전트 창 표시: 페이지에 들어가 있고, 에이전트의 클릭·입력은 사용자 조작으로 세지 않으며, 읽기 결과에 섞이지 않아야 합니다.
check('에이전트 창 표시', (await page("!!document.querySelector('nabitab-ui')")) === 'true');
await tool('click', { target: 'text=확인 띄우기' });
await tool('dialog', { action: 'dismiss' });
await tool('press', { key: 'Tab' });
const afterAgent = await tool('press', { key: 'Tab' });
check('에이전트 입력은 사용자 조작으로 세지 않음', !afterAgent.isError, textOf(afterAgent).slice(0, 80));
const pageText = textOf(await tool('text', {}));
check('창 표시는 text에 섞이지 않음', !/Nabitab agent|Stop/.test(pageText));

await tool('click', { target: 'text=지연 표시' });
const late = await tool('click', { target: 'role=button[name="늦게 나타난 버튼"]' });
check('늦게 나타나는 요소 자동 대기', !late.isError, `${late.ms}ms`);

await tool('click', { target: 'text=움직이기' });
const mover = await tool('click', { target: 'css=#mover' });
check('움직이는 요소는 멈춘 뒤 클릭', !mover.isError && (await page("document.getElementById('mover').textContent")) === '움직인 버튼 눌림', `${mover.ms}ms ${textOf(mover)}`);

// 클릭·Enter로 시작된 이동은 끝날 때까지 기다리므로, 곧바로 back을 해도 됩니다.
const navClick = await tool('click', { target: 'css=#nav' });
check('링크 클릭은 이동을 기다림', textOf(navClick).includes('페이지가 바뀌었습니다') && textOf(navClick).includes('list.html'), textOf(navClick));
const backNow = await tool('tabs', { action: 'back' });
check('이동 직후 back', !backNow.isError && (await page('location.pathname')) === '/', textOf(backNow));
await tool('type', { ref: 'css=#navq', text: '검색어' });
const enter = await tool('press', { key: 'Enter' });
check('Enter 제출은 이동을 기다림', textOf(enter).includes('list.html?q='), textOf(enter));
await tool('tabs', { action: 'back' });
const gone = await tool('wait', { selector: 'text=늦게 나타난 버튼', gone: true, timeout: 3000 });
check('wait gone', !gone.isError);
const miss = await tool('click', { target: 'text=없는 버튼', timeout: 800 });
check('못 찾으면 시간 안에 실패', miss.isError && miss.ms < 3000, `${miss.ms}ms`);

// ---- 네트워크 응답·JS 조건 대기·키 누름 유지 ----
await tool('network', { action: 'start', filter: '/api/' });
await tool('click', { target: 'css=#api' });
const got = await tool('network', { action: 'wait', filter: '/api/data' });
check('network wait', !got.isError && /#1 200 Fetch/.test(textOf(got)), textOf(got));
const netBody = await tool('network', { action: 'body', index: 1 });
check('network body', JSON.parse(textOf(netBody)).message === '안녕 API');
await tool('network', { action: 'stop' });
check('wait js', !(await tool('wait', { js: "document.getElementById('apiout').textContent === '안녕 API'" })).isError);
check('wait js 시간 초과', (await tool('wait', { js: 'false', timeout: 300 })).isError);
await tool('key', { action: 'down', key: 'Shift' });
await tool('click', { target: 'css=#agree' });
await tool('key', { action: 'up', key: 'Shift' });
check('key down 수정 키 유지', (await page("document.getElementById('mods').textContent")) === 'shift:true');

// ---- 로그·요소 스크린샷·PDF ----
await tool('logs', { action: 'start' });
await page("fetch('/nope-404').catch(() => 0)");
await new Promise((r) => setTimeout(r, 500));
check('logs 브라우저 메시지', /404/.test(textOf(await tool('logs', { action: 'list', level: 'error' }))));
await tool('logs', { action: 'stop' });
await tool('logs', { action: 'start', console: true });
await page("console.warn('스모크 경고'); 1");
await new Promise((r) => setTimeout(r, 300));
check('logs console', /console\.warning: 스모크 경고/.test(textOf(await tool('logs', { action: 'list', level: 'warning' }))));
await tool('logs', { action: 'stop' });
const el = await tool('screenshot', { target: 'css=#api' });
const whole = await tool('screenshot', {});
const pngSize = (r) => { const b = Buffer.from(r.content[0].data, 'base64'); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };
check('요소 스크린샷이 전체보다 작음', el.content?.[0]?.type === 'image' && pngSize(el)[0] < pngSize(whole)[0], `${pngSize(el)} / ${pngSize(whole)}`);
// 창보다 넓고 높은 요소도 반복 없이 한 장에 찍혀야 합니다(줄무늬 색으로 반복 여부를 봅니다).
await page("(() => { const d = document.createElement('div'); d.id = 'wide'; d.style.cssText = 'width:3000px;height:2400px;background:linear-gradient(90deg,#f00 0 50%,#00f 50% 100%)'; document.body.append(d); return 1 })()");
const wide = await tool('screenshot', { target: 'css=#wide' });
const zoom = Number(await page('devicePixelRatio'));
const [ww, wh] = pngSize(wide);
check('창보다 큰 요소 스크린샷', Math.abs(ww - 3000 * zoom) <= 2 && Math.abs(wh - 2400 * zoom) <= 2 && Number(await page('innerWidth')) < 3000, `${ww}x${wh}, 배율 ${zoom}`);
// 오른쪽 끝(창 밖이던 부분)이 파란색이어야 반복이 아니라 실제 내용입니다.
const px = await page(`new Promise((r) => { const i = new Image(); i.onload = () => { const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i, 0, 0); r([...g.getImageData(i.width * 0.9 | 0, i.height * 0.9 | 0, 1, 1).data].slice(0, 3).join(',')); }; i.src = 'data:image/png;base64,${wide.content[0].data}'; })`);
const [pr, , pb] = px.replace(/"/g, '').split(',').map(Number); // 색 프로필에 따라 파란색 값이 조금 달라집니다.
check('창 밖 부분도 실제 내용으로 찍힘', pr < 60 && pb > 150, px);
check('스크린샷 뒤 화면 크기 복구', Number(await page('innerWidth')) < 3000);
await page("document.getElementById('wide').remove(), 1");
const pdfPath = join(tmpdir(), `nabitab-smoke-${process.pid}.pdf`);
const pdf = await tool('pdf', { path: pdfPath });
check('pdf 저장', !pdf.isError && readFileSync(pdfPath).subarray(0, 5).toString() === '%PDF-');
rmSync(pdfPath, { force: true });

// ---- 2단계: select, 업로드, 호버·더블클릭·끌어놓기, 다운로드 ----
await tool('select', { target: 'role=combobox[name="과일"]', values: ['체리'] });
check('select 이름으로 선택', (await page("document.getElementById('s2').textContent")) === '선택: c');
await tool('select', { target: 'css=#many', values: ['y', '#2'] });
check('multiple select 값·순번', (await page("document.getElementById('s2').textContent")) === '여러: y,z');

const tmp = mkdtempSync(join(tmpdir(), 'nabitab-smoke-'));
const f1 = join(tmp, 'a.txt'), f2 = join(tmp, 'b.txt');
writeFileSync(f1, 'abc');
writeFileSync(f2, 'nabitab');
await tool('upload', { target: 'css=#file', files: [f1, f2] });
check('파일 입력에 업로드', (await page("document.getElementById('files').textContent")) === 'a.txt:3,b.txt:7');
await tool('upload', { target: 'text=파일 고르기', files: [f1] });
check('파일 선택 창 가로채 업로드', (await page("document.getElementById('files').textContent")) === '숨김: a.txt');
const noFile = await tool('upload', { target: 'css=#file', files: [join(tmp, 'none.txt')] });
check('없는 파일은 거부', noFile.isError);
rmSync(tmp, { recursive: true });

await tool('hover', { target: 'css=#hov' });
await tool('click', { target: 'css=#dbl', double: true });
await tool('drag', { from: 'css=#drag', to: 'css=#drop' });
check('호버·더블클릭·끌어놓기', (await page('[hov.textContent, dbl.textContent, drop.textContent].join("|")')) === '호버됨|더블클릭됨|놓임: nabitab');

await tool('click', { target: 'text=다운로드 받기' });
const dl = textOf(await tool('downloads', { wait: true, timeout: 10000 }));
const saved = /완료: nabitab-test\.txt -> (.+) \(35바이트\)/.exec(dl)?.[1];
check('다운로드는 nabitab 하위 폴더에 저장', !!saved && /[\\/]nabitab[\\/]/.test(saved), saved || dl);
if (saved && existsSync(saved)) {
  rmSync(saved); // 시험으로 받은 파일을 지웁니다.
  try { fs.rmdirSync(dirname(saved)); } catch {} // 비어 있을 때만 지워집니다.
}

// ---- 붙여넣기: 리치 편집기는 붙여넣기 이벤트, 그 밖에는 일반 입력 ----
const p1 = await tool('paste', { ref: 'css=#rich', text: '붙여넣기 시험' });
check('리치 편집기 붙여넣기', /편집기가 붙여넣기를 처리/.test(textOf(p1)) && (await page("document.getElementById('pasted').textContent")) === 'text:붙여넣기 시험');
await tool('paste', { ref: 'css=#rich', text: '굵게', html: '<b>굵게</b>' });
check('서식(html) 붙여넣기', (await page("document.getElementById('pasted').textContent")) === 'html:<b>굵게</b>');
await tool('type', { ref: 'css=#name', text: '', clear: true });
const p3 = await tool('paste', { ref: 'css=#name', text: '일반칸' });
check('일반 입력란은 일반 입력으로', /일반 입력/.test(textOf(p3)) && (await page("document.getElementById('name').value")) === '일반칸');

// ---- 동작 간격 제한: 시험 사이트에 규칙을 잠시 걸고, 쓰기 동작만 기다리는지 봅니다 ----
execFileSync(exe, ['pace', '127.0.0.1', '400-400']);
try {
  await tool('click', { target: 'css=#agree' });
  const paced = await tool('click', { target: 'css=#agree' });
  check('쓰기 동작 사이 간격', paced.ms >= 350 && /동작 간격 제한/.test(textOf(paced)), `${paced.ms}ms`);
  const read = await tool('snapshot', {});
  check('읽기 동작은 기다리지 않음', read.ms < 350, `${read.ms}ms`);
} finally {
  execFileSync(exe, ['pace', '127.0.0.1', 'off']);
}

// ---- 3단계: 원시 CDP ----
const metrics = await tool('cdp', { method: 'Page.getLayoutMetrics' });
check('cdp 결과 반환', !metrics.isError && /contentSize/.test(textOf(metrics)));
const doc = await tool('cdp', { method: 'DOM.getDocument', params: { depth: 0 } });
check('cdp 인자 전달', /"nodeName": "#document"/.test(textOf(doc)));
const denied = await tool('cdp', { method: 'Browser.getVersion' });
check('cdp 브라우저 수준 명령은 오류', denied.isError, textOf(denied));

// ---- 크롤링: 본문 텍스트, 목록 뽑기, 무한 스크롤 모으기 ----
await tool('navigate', { url: url + 'list.html' });
const body = textOf(await tool('text', {}));
check('text 본문 구조', body.includes('# 목록 시험') && body.includes('- 첫째 줄') && body.includes('[자세히](' + url + 'item/1)'));
check('text는 숨김·nav·footer 제외', !body.includes('숨겨진 문단') && !body.includes('바닥글') && !body.includes('메뉴 링크'));
const ex = JSON.parse(textOf(await tool('extract', { items: 'css=article', fields: { 제목: 'h2', 주소: 'a@href', 날짜: 'time@datetime' }, limit: 2 })));
check('extract 필드', ex.count === 2 && ex.rows[0].제목 === '항목 1' && ex.rows[0].주소 === url + 'item/1' && ex.rows[0].날짜 === '2026-12-02', JSON.stringify(ex.rows[0]));
const col = await tool('collect', { items: 'css=article', fields: { 제목: 'h2' }, limit: 100, scrolls: 30 });
const colRows = JSON.parse(textOf(col)).rows;
check('collect 무한 스크롤 끝까지 중복 없이', colRows.length === 60 && new Set(colRows.map((r) => r.제목)).size === 60, `${colRows.length}개, ${col.ms}ms`);
const cr = JSON.parse(textOf(await tool('crawl', { url, depth: 1, limit: 10, max: 100 })));
const crUrls = cr.pages.map((p) => p.url);
check('crawl 같은 사이트 링크 따라가기', crUrls[0] === url && crUrls.includes(url + 'list.html') && !crUrls.some((u) => u.includes('download.txt')) && cr.pages.every((p) => p.depth <= 1), `${cr.count}쪽, ${cr.seconds}초`);
const crMatch = JSON.parse(textOf(await tool('crawl', { url: url + 'list.html', depth: 1, limit: 3, max: 50, match: '/item/' })));
check('crawl match·limit', crMatch.count === 3 && crMatch.pages.slice(1).every((p) => p.url.includes('/item/')), crMatch.pages.map((p) => p.url).join(' '));

// ---- 인증 화면 감지: 알리기만 하고 풀지 않습니다 ----
const cap = async (kind) => textOf(await tool('navigate', { url: url + 'captcha.html?kind=' + kind }));
for (const [kind, label] of [['recaptcha', 'reCAPTCHA'], ['turnstile', 'Cloudflare Turnstile'], ['datadome', 'DataDome'], ['hcaptcha', 'hCaptcha']]) {
  const r = await cap(kind);
  check(`인증 감지: ${label}`, r.includes(`인증 화면(${label})`) && r.includes('handoff'), r);
}
for (const kind of ['invisible', 'none']) {
  const r = await cap(kind);
  check(`인증 오탐 없음: ${kind}`, !r.includes('인증 화면'), r);
}
const cfAuto = await cap('cf');
check('Cloudflare 확인 화면 자동 통과 대기', cfAuto.includes('저절로 넘어갔습니다') && cfAuto.includes('확인 통과'), cfAuto);
const cfStuck = await cap('cfstuck');
check('Cloudflare 확인 화면이 남으면 넘기라고 안내', cfStuck.includes('인증 화면(Cloudflare 확인 화면)'), cfStuck);
await cap('later');
await tool('click', { target: 'text=위젯 띄우기' });
const capSnap = textOf(await tool('snapshot', {}));
check('나중에 뜬 위젯은 snapshot 맨 위에 표시', capSnap.startsWith('captcha: reCAPTCHA'), capSnap.split('\n')[0]);

const snapTimes = [];
for (let i = 0; i < 10; i++) snapTimes.push((await tool('snapshot', {})).ms);
console.log(`snapshot 10회 평균: ${(snapTimes.reduce((a, b) => a + b) / 10).toFixed(1)}ms`);

await tool('navigate', { url: 'about:blank', new_tab: true });
const firstTab = Number(/\[(\d+)\]/.exec(textOf(await tool('tabs', {})))[1]);
const used = await tool('tabs', { action: 'use', tab: firstTab });
check('tabs use', !used.isError && (await page('location.href')) !== 'about:blank', textOf(used));
await tool('tabs', { action: 'use', tab: Number([...textOf(await tool('tabs', {})).matchAll(/\[(\d+)\] about:blank/g)].pop()[1]) });
const close = await tool('tabs', { action: 'close' });
check('tabs close', !close.isError);

const started = await tool('task', { action: 'start', text: '스모크 시험' });
const finished = await tool('task', { action: 'done', text: '모두 확인함' });
check('task로 하는 일과 끝남 알리기', /표시했습니다/.test(textOf(started)) && /끝났다고 표시했습니다/.test(textOf(finished)), textOf(finished));
check('이름 없는 task start는 오류', (await tool('task', { action: 'start' })).isError);

// 연결을 끊으면 MCP 서버가 자기 작업 공간의 창을 닫습니다.
child.stdin.end();
await new Promise((r) => child.on('exit', r));
check('종료 시 작업 공간 정리', !spacesNow().includes(space));
server.close();
console.log(failures ? `실패 ${failures}건` : '모두 통과');
process.exit(failures ? 1 : 0);
