// 크롬 프로필 여러 개 스모크 테스트: node tests/profiles-smoke.mjs <nabitab.exe 경로>
// 실제 크롬 프로필 하나가 연결된 상태에서, 확장 역할을 하는 가짜 프로필 호스트를 하나 더 띄워
// 프로필 고르기가 맞게 동작하는지 확인합니다. 크롬 프로필을 새로 만들 필요가 없습니다.
import { spawn } from 'node:child_process';

const exe = process.argv[2];
// 가짜 확장이 이 프로세스 안에서 응답하므로, CLI는 이벤트 루프를 막지 않는 비동기 실행으로 부릅니다.
const run = (args, env = {}) => new Promise((resolve) => {
  const p = spawn(exe, args, { env: { ...process.env, NABITAB_PROFILE: '', ...env } });
  let out = '';
  p.stdout.on('data', (d) => (out += d));
  p.stderr.on('data', (d) => (out += d));
  p.on('exit', (code) => resolve({ ok: code === 0, out: out.trim() }));
});

let failures = 0;
function check(label, ok, detail = '') {
  console.log(`${ok ? '통과' : '실패'}: ${label}${detail ? ` (${detail})` : ''}`);
  if (!ok) failures++;
}

const before = await run(['profiles']);
check('실제 프로필 연결', before.ok, before.out);
const real = before.out.split(/\s+/)[0];

// 크롬이 하는 것처럼 확장 출처를 인자로 주어 호스트를 실행하고, 네이티브 메시징으로 확장 역할을 합니다.
const host = spawn(exe, ['chrome-extension://jebaojjmbohjmdpcikjiigmlkdbggjdf/'], { stdio: ['pipe', 'pipe', 'inherit'] });
const send = (msg) => {
  const body = Buffer.from(JSON.stringify(msg));
  const len = Buffer.alloc(4);
  len.writeUInt32LE(body.length);
  host.stdin.write(Buffer.concat([len, body]));
};
let buf = Buffer.alloc(0);
host.stdout.on('data', (d) => {
  buf = Buffer.concat([buf, d]);
  while (buf.length >= 4 && buf.length >= 4 + buf.readUInt32LE(0)) {
    const msg = JSON.parse(buf.subarray(4, 4 + buf.readUInt32LE(0)));
    buf = buf.subarray(4 + buf.readUInt32LE(0));
    const result = msg.cmd === 'profile' ? '가짜 프로필' : `가짜 응답: ${msg.cmd}`;
    send({ id: msg.id, ok: true, result });
  }
});
send({ hello: { id: 'pfake0001', name: '가짜' } });
await new Promise((r) => setTimeout(r, 500));

const list = await run(['profiles']);
check('프로필 2개 표시', list.out.includes(real) && list.out.includes('pfake0001 (가짜)'), list.out.replace(/\n/g, ' | '));
const ambiguous = await run(['status']);
check('지정하지 않으면 거부', !ambiguous.ok && /--profile/.test(ambiguous.out));
check('이름으로 고르기', (await run(['status', '--profile', '가짜'])).out === '가짜 응답: status');
check('ID로 고르기', (await run(['status', '--profile', 'pfake0001'])).out === '가짜 응답: status');
check('환경 변수로 고르기', (await run(['status'], { NABITAB_PROFILE: real })).out.startsWith('연결되었습니다'));
const missing = await run(['status', '--profile', 'nope']);
check('없는 프로필은 거부', !missing.ok && missing.out.includes('pfake0001'));

host.stdin.end(); // 크롬이 연결을 끊은 것과 같습니다. 호스트는 자기 연결 정보 파일을 지우고 끝납니다.
await new Promise((r) => host.on('exit', r));
const after = await run(['status']);
check('가짜 프로필 종료 뒤 하나만 남음', after.ok && after.out.startsWith('연결되었습니다'), after.out);

console.log(failures ? `실패 ${failures}건` : '모두 통과');
process.exit(failures ? 1 : 0);
