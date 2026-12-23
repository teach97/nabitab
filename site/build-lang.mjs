// 언어별 페이지(ko.html, ja.html, zh.html)를 만듭니다: node site/build-lang.mjs
// 검색 엔진이 언어마다 다른 페이지로 읽도록, app.js의 번역을 index.html에 미리 채워 저장합니다.
// index.html이나 app.js의 문구를 고친 뒤에는 다시 실행하고 배포하십시오.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const site = dirname(fileURLToPath(import.meta.url));
const ORIGIN = 'https://nabitab.set-up.cloud';
const base = readFileSync(join(site, 'index.html'), 'utf8').replace(/\r\n/g, '\n');
const app = readFileSync(join(site, 'app.js'), 'utf8').replace(/\r\n/g, '\n');

const block = (name) => {
  const m = app.match(new RegExp(`^const ${name} = \\{[\\s\\S]*?\\};$`, 'm'));
  if (!m) throw new Error(`app.js에서 ${name}을 찾지 못했습니다.`);
  return m[0];
};
const { I18N, HEAD, CMD } = vm.runInNewContext(`${block('I18N')}\n${block('HEAD')}\n${block('CMD')}\n({ I18N, HEAD, CMD })`);

const attr = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
const swap = (html, from, to) => {
  if (html.split(from).length !== 2) throw new Error(`index.html에 한 번만 있어야 합니다: ${from}`);
  return html.replace(from, () => to);
};
const metaOf = (name) => base.match(new RegExp(`<meta ${name} content="([^"]*)">`))[0];

if (!base.includes(`<title>${HEAD.en.title}</title>`) || !base.includes(`content="${attr(HEAD.en.desc)}"`)) throw new Error('index.html과 app.js의 영어 제목·설명이 다릅니다.');

for (const lang of ['ko', 'ja', 'zh']) {
  const t = (k) => (I18N[lang][k] ?? I18N.en[k] ?? k).replace('{cmd}', CMD.win).replace('{shell}', 'PowerShell');
  const { title, desc } = HEAD[lang];
  let html = swap(base, '<html lang="en">', `<html lang="${lang === 'zh' ? 'zh-CN' : lang}">\n<!-- build-lang.mjs가 만든 파일입니다. 직접 고치지 마십시오. -->`);
  html = swap(html, `<title>${HEAD.en.title}</title>`, `<title>${title}</title>`);
  html = swap(html, metaOf('name="description"'), `<meta name="description" content="${attr(desc)}">`);
  html = swap(html, metaOf('property="og:title"'), `<meta property="og:title" content="${attr(title)}">`);
  html = swap(html, metaOf('property="og:description"'), `<meta property="og:description" content="${attr(desc)}">`);
  html = swap(html, `<link rel="canonical" href="${ORIGIN}/">`, `<link rel="canonical" href="${ORIGIN}/${lang}">`);
  html = html.replace(/<(\w+)([^>]*\sdata-i18n="([^"]+)"[^>]*)>[\s\S]*?<\/\1>/g, (_, tag, attrs, key) => `<${tag}${attrs}>${t(key)}</${tag}>`);
  html = html.replace(/src="[^"]*" data-lang-src="([^"]+)"/g, (_, src) => `src="${src.replace('{lang}', lang)}" data-lang-src="${src}"`);
  writeFileSync(join(site, `${lang}.html`), html);
  console.log(`${lang}.html`);
}
