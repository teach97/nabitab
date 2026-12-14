// 시험 페이지 서버입니다. 단독 실행: node tests/server.mjs [포트]
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const pages = {
  '/': 'fixture.html',
  '/frame.html': 'frame.html',
  '/list.html': 'list.html',
  '/captcha.html': 'captcha.html',
};

export function startServer(port = 0) {
  const server = createServer((req, res) => {
    if (req.url === '/download.txt') {
      res.setHeader('content-type', 'text/plain; charset=utf-8');
      res.setHeader('content-disposition', 'attachment; filename="tabhand-test.txt"');
      res.end('Tabhand 다운로드 시험 파일\n');
      return;
    }
    if (req.url.startsWith('/api/data')) {
      res.setHeader('content-type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ message: '안녕 API', items: [1, 2, 3] }));
      return;
    }
    // 인증 위젯 자리에 넣는 빈 iframe 문서입니다(주소의 쿼리로 위젯 주소를 흉내 냅니다).
    if (req.url.startsWith('/blank')) { res.setHeader('content-type', 'text/html; charset=utf-8'); res.end('<!doctype html><title>blank</title>'); return; }
    const file = pages[new URL(req.url, 'http://x').pathname];
    if (!file) { res.statusCode = 404; res.end(); return; }
    res.setHeader('content-type', 'text/html; charset=utf-8');
    res.end(readFileSync(new URL(`./${file}`, import.meta.url)));
  });
  return new Promise((resolve) => server.listen(port, '127.0.0.1', () => resolve(server)));
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const server = await startServer(Number(process.argv[2] || 8765));
  console.log(`listening ${server.address().port}`);
}
