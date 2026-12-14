// MCP 스모크 테스트: node tests/mcp-smoke.mjs <tabhand.exe 경로>
// 크롬과 Tabhand 확장이 실행 중이어야 합니다. 시험 페이지 서버는 이 스크립트가 띄우고 닫습니다.
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { createInterface } from 'node:readline';

const exe = process.argv[2];
const html = readFileSync(new URL('./fixture.html', import.meta.url));
const server = createServer((_, res) => { res.setHeader('content-type', 'text/html; charset=utf-8'); res.end(html); });
await new Promise((r) => server.listen(0, '127.0.0.1', r));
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
check('initialize', init.result?.serverInfo?.name === 'tabhand');
child.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n');

const list = await rpc('tools/list', {});
check('tools/list', list.result.tools.length === 12, `${list.result.tools.length}개`);

const nav = await tool('navigate', { url, new_tab: true });
check('navigate', !nav.isError, `${nav.ms}ms`);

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
check('screenshot 이미지 반환', img.type === 'image' && img.mimeType === 'image/png' && img.data.length > 1000, `${shot.ms}ms, ${img.data?.length}자`);

const bad = await tool('click', { target: 'e999' });
check('오류는 isError로 반환', bad.isError === true, bad.content[0].text);

const badBatch = await tool('batch', { steps: [{ tool: 'snapshot' }, { tool: 'click', args: { target: 'e999' } }, { tool: 'snapshot' }] });
check('batch는 실패 단계에서 멈춤', badBatch.isError && badBatch.content.length === 2);

const snapTimes = [];
for (let i = 0; i < 10; i++) snapTimes.push((await tool('snapshot', {})).ms);
console.log(`snapshot 10회 평균: ${(snapTimes.reduce((a, b) => a + b) / 10).toFixed(1)}ms`);

const close = await tool('tabs', { action: 'close' });
check('tabs close', !close.isError);

child.stdin.end();
server.close();
console.log(failures ? `실패 ${failures}건` : '모두 통과');
process.exit(failures ? 1 : 0);
