// WebArena-Verified 채점 래퍼.
//
//   node bench/webarena/score.mjs [--out <run dir>] [--tasks 66,108]
//
// 한국어 Windows(cp949)에서 평가기가 UTF-8 로그를 못 읽는 문제를 막기 위해
// PYTHONUTF8/PYTHONIOENCODING을 항상 켜고 실행합니다.
import { spawnSync } from 'node:child_process';
import { readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };

const RUNS = join(HERE, 'runs');
let OUT = arg('out');
if (!OUT) {
  const dirs = existsSync(RUNS) ? readdirSync(RUNS).sort() : [];
  OUT = join(RUNS, dirs[dirs.length - 1]);
}
if (!OUT || !existsSync(OUT)) {
  console.error('실행 디렉터리를 찾지 못했습니다:', OUT);
  process.exit(1);
}

const args = ['eval-tasks', '--output-dir', OUT, '--config', join(HERE, 'config.json')];
if (arg('tasks')) args.push('--task-ids', arg('tasks'));

const r = spawnSync('webarena-verified', args, {
  stdio: 'inherit',
  env: { ...process.env, PYTHONUTF8: '1', PYTHONIOENCODING: 'utf-8' },
  shell: process.platform === 'win32',
});
process.exit(r.status ?? 1);
