#!/usr/bin/env node
// npm으로 설치한 nabitab.exe를 그대로 실행합니다. 입출력은 그대로 넘기므로 MCP 서버(nabitab mcp)로도 쓸 수 있습니다.
const { spawnSync } = require('node:child_process');
const path = require('node:path');

if (process.platform !== 'win32' || process.arch !== 'x64') {
  console.error('Nabitab currently supports Windows x64 only.');
  process.exit(1);
}
const exe = path.join(__dirname, '..', 'nabitab.exe');
const r = spawnSync(exe, process.argv.slice(2), { stdio: 'inherit', windowsHide: true });
if (r.error) {
  console.error(r.error.message);
  process.exit(1);
}
process.exit(r.status ?? 1);
