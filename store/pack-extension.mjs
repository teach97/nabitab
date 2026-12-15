// 크롬 웹스토어에 올릴 확장 zip을 만듭니다: node store/pack-extension.mjs
// UI를 빌드한 뒤 extension 폴더를 복사하고, 웹스토어가 받지 않는 manifest의 key를 빼고 압축합니다.
import { execSync } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const out = join(here, 'dist');
const stage = join(out, 'extension');

execSync('npm run build', { cwd: join(root, 'ui'), stdio: 'inherit' });
rmSync(stage, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
cpSync(join(root, 'extension'), stage, { recursive: true });

const manifestPath = join(stage, 'manifest.json');
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
delete manifest.key;
writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');

const zip = join(out, `nabitab-extension-${manifest.version}.zip`);
rmSync(zip, { force: true });
// Windows 기본 tar.exe(bsdtar)로 압축합니다. Compress-Archive와 달리 zip 안 경로를 /로 저장합니다.
execSync(`"${join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe')}" -a -c -f "${zip}" -C "${stage}" *`, { stdio: 'inherit' });
rmSync(stage, { recursive: true, force: true });
console.log(zip);
