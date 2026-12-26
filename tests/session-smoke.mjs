// 호스트가 살아 있는데 연결 정보 파일(sessions/<ID>.json)이 지워지면 스스로 다시 쓰는지, 끝날 때는 지우는지 확인합니다.
// 임시 홈에서 호스트만 실행하므로 크롬과 실제 설치본은 건드리지 않습니다.
// 사용법: node tests/session-smoke.mjs [nabitab 실행 파일]
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const exe = path.resolve(process.argv[2] ?? (process.platform === 'win32' ? 'target/release/nabitab.exe' : 'target/release/nabitab'));
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'nabitab-session-'));
const file = path.join(home, '.nabitab', 'sessions', 'ptest0001.json');
const until = async (ok) => {
  for (const end = Date.now() + 5000; Date.now() < end; await new Promise((r) => setTimeout(r, 50))) if (ok()) return true;
  return false;
};
let failed = 0;
const check = (name, ok) => { console.log(ok ? '통과' : '실패', name); if (!ok) failed++; };

const host = spawn(exe, ['chrome-extension://test/'], { env: { ...process.env, USERPROFILE: home, HOME: home, APPDATA: home }, stdio: ['pipe', 'ignore', 'inherit'] });
try {
  const hello = Buffer.from(JSON.stringify({ hello: { id: 'ptest0001', name: 'test' } }));
  const len = Buffer.alloc(4);
  len.writeUInt32LE(hello.length);
  host.stdin.write(Buffer.concat([len, hello]));
  check('연결 정보를 씀', await until(() => fs.existsSync(file)));
  const before = fs.readFileSync(file, 'utf8');
  fs.rmSync(file);
  check('지워진 연결 정보를 다시 씀', await until(() => fs.existsSync(file) && fs.readFileSync(file, 'utf8') === before));
  const exited = new Promise((r) => host.once('exit', r));
  host.stdin.end();
  await exited;
  check('끝날 때 연결 정보를 지움', !fs.existsSync(file));
} finally {
  host.kill();
  fs.rmSync(home, { recursive: true, force: true, maxRetries: 5 });
}
process.exit(failed ? 1 : 0);
