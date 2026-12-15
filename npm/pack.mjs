// npm 패키지를 만듭니다: node npm/pack.mjs
// release 빌드한 nabitab.exe를 넣고 버전을 Cargo.toml과 맞춘 뒤 npm pack으로 .tgz를 만듭니다.
import { execSync } from 'node:child_process';
import { copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const version = readFileSync(join(root, 'Cargo.toml'), 'utf8').match(/^version\s*=\s*"([^"]+)"/m)[1];

execSync('cargo build --release', { cwd: root, stdio: 'inherit' });
copyFileSync(join(root, 'target', 'release', 'nabitab.exe'), join(here, 'nabitab.exe'));
copyFileSync(join(root, 'LICENSE'), join(here, 'LICENSE'));

const pkgPath = join(here, 'package.json');
const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
pkg.version = version;
writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n');

execSync('npm pack', { cwd: here, stdio: 'inherit' });
