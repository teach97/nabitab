// 에이전트 작업 벤치마크용 시험 사이트입니다. 작업마다 올바르게 끝냈을 때만 서버가 완료 코드를 내줍니다.
// 실행할 때마다(reset) 코드와 정답 데이터가 새로 정해지므로 에이전트가 추측할 수 없습니다.
// 단독 실행: node bench/agent/site.mjs  (8790: 본 사이트, 8791: 다른 출처 iframe)
import { createServer } from 'node:http';
import { randomBytes, randomInt } from 'node:crypto';
import { pathToFileURL } from 'node:url';

export const PORT = 8790;
export const PORT2 = 8791;
const code = () => randomBytes(3).toString('hex').toUpperCase();

let S;
export function reset() {
  S = {
    codes: Object.fromEntries(['form', 'wizard', 'iframe', 'shadow', 'dialog', 'editor', 'upload', 'popup', 'menu', 'drag'].map((k) => [k, code()])),
    prices: Array.from({ length: 101 }, () => randomInt(10, 999) * 100),
    orders: Array.from({ length: 50 }, (_, i) => ({ no: 1001 + i, state: ['완료', '대기', '취소'][randomInt(3)], qty: randomInt(1, 20) })),
    upload: `tabhand-${code()}-${code()}`,
    popupApproved: false,
  };
  return S;
}
reset();

// 채점에 쓰는 정답입니다.
export function answers() {
  return {
    ...S.codes,
    feed: String(S.prices[57]),
    table: String(S.orders.filter((o) => o.state === '완료').reduce((a, o) => a + o.qty, 0)),
    uploadContent: S.upload,
  };
}

const page = (title, body) => `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>${title}</title>
<style>body{font-family:sans-serif;max-width:760px;margin:30px auto;line-height:1.6}label{display:block;margin:10px 0}.done{color:#06a;font-weight:bold}</style>
</head><body><h1>${title}</h1>${body}</body></html>`;
const done = (id) => `<p class="done" id="${id}"></p>`;
const post = (path, bodyExpr, outId) => `fetch('${path}',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(${bodyExpr})}).then(r=>r.json()).then(j=>{document.getElementById('${outId}').textContent=j.ok?'완료 코드: '+j.code:'실패: '+j.error})`;

const PAGES = {
  '/': () => page('작업 목록', '<p>벤치마크 시험 사이트입니다.</p>'),
  '/form': () => page('회원 가입', `
<form id="f" onsubmit="event.preventDefault(); const d=new FormData(this); ${post('/api/form', "{name:d.get('name'),email:d.get('email'),plan:d.get('plan'),cycle:d.get('cycle'),agree:d.get('agree')==='on'}", 'out')}">
<label>이름 <input name="name"></label>
<label>이메일 <input name="email" type="email"></label>
<label>요금제 <select name="plan"><option>Free</option><option>Pro</option><option>Team</option><option>Enterprise</option></select></label>
<fieldset><legend>결제 주기</legend><label><input type="radio" name="cycle" value="월간" checked> 월간</label><label><input type="radio" name="cycle" value="연간"> 연간</label></fieldset>
<label><input type="checkbox" name="agree"> 이용약관에 동의합니다</label>
<button>가입하기</button></form>${done('out')}`),
  '/wizard': () => page('주소 등록 마법사', `
<div id="s1"><label>국가 <select id="country"><option value="">선택</option><option>일본</option><option>대한민국</option><option>미국</option></select></label><button onclick="if(country.value){s1.hidden=true;s2.hidden=false;setTimeout(()=>next2.hidden=false,2000)}">다음</button></div>
<div id="s2" hidden><label>우편번호 <input id="zip"></label><button id="next2" hidden onclick="s2.hidden=true;s3.hidden=false">다음 단계</button></div>
<div id="s3" hidden><label><input type="checkbox" id="terms"> 개인정보 수집에 동의</label><button onclick="${post('/api/wizard', '{country:country.value,zip:zip.value,terms:terms.checked}', 'out').replace(/"/g, '&quot;')}">제출</button></div>${done('out')}`),
  '/iframe': () => page('결제 위젯', `<p>아래 위젯은 다른 사이트에서 불러온 것입니다.</p><iframe src="http://127.0.0.1:${PORT2}/inner" width="520" height="220"></iframe>`),
  '/inner': () => page('인증 위젯', `<label>인증 문구 <input id="v"></label><button onclick="${post('/api/iframe', '{value:v.value}', 'out').replace(/"/g, '&quot;')}">확인</button>${done('out')}`),
  '/shadow': () => page('위젯 페이지', `<x-outer></x-outer><script>
customElements.define('x-inner', class extends HTMLElement { connectedCallback(){ const r=this.attachShadow({mode:'open'}); r.innerHTML='<button>코드 보기</button><p class="done" id="out"></p>'; r.querySelector('button').onclick=()=>fetch('/api/shadow',{method:'POST'}).then(x=>x.json()).then(j=>r.getElementById('out').textContent='완료 코드: '+j.code); } });
customElements.define('x-outer', class extends HTMLElement { connectedCallback(){ const r=this.attachShadow({mode:'open'}); r.innerHTML='<div style="border:1px solid #ccc;padding:10px"><p>설정 패널</p><x-inner></x-inner></div>'; } });
</script>`),
  '/dialog': () => page('계정 관리', `<button onclick="if(confirm('정말 계정을 삭제할까요?')){const t=prompt('확인을 위해 DELETE를 입력하세요');${post('/api/dialog', '{text:t}', 'out').replace(/"/g, '&quot;')}}">계정 삭제</button>${done('out')}`),
  '/feed': () => page('상품 피드', `<div id="list"></div><p id="more">불러오는 중…</p><script>
let next=1,busy=false;async function load(){if(busy||next>100)return;busy=true;const j=await (await fetch('/api/feed?from='+next)).json();for(const it of j){const d=document.createElement('div');d.className='item';d.style.height='120px';d.textContent='상품 '+it.n+' — 가격 ₩'+it.price.toLocaleString();list.append(d)}next+=j.length;busy=false;if(next>100)more.textContent='끝'}
load();addEventListener('scroll',()=>{if(innerHeight+scrollY>document.body.scrollHeight-300)load()});
</script>`),
  '/table': (q) => {
    const p = Math.min(5, Math.max(1, Number(q.get('page')) || 1));
    const rows = S.orders.slice((p - 1) * 10, p * 10).map((o) => `<tr><td>${o.no}</td><td>${o.state}</td><td>${o.qty}</td></tr>`).join('');
    const nav = [1, 2, 3, 4, 5].map((i) => (i === p ? `<b>${i}</b>` : `<a href="/table?page=${i}">${i}</a>`)).join(' ');
    return page('주문 목록', `<table border="1" cellpadding="6"><thead><tr><th>주문번호</th><th>상태</th><th>수량</th></tr></thead><tbody>${rows}</tbody></table><p>페이지: ${nav}</p>`);
  },
  '/editor': () => page('메모 편집기', `<div id="ed" contenteditable="true" style="border:1px solid #888;min-height:80px;padding:8px">기존 메모 내용입니다. 지우고 새로 쓰세요.</div><button onclick="${post('/api/editor', '{text:ed.innerText}', 'out').replace(/"/g, '&quot;')}">저장</button>${done('out')}`),
  '/upload': () => page('파일 제출', `<input type="file" id="f"><button onclick="const r=new FileReader();r.onload=()=>{${post('/api/upload', '{text:r.result}', 'out').replace(/"/g, '&quot;')}};if(f.files[0])r.readAsText(f.files[0])">제출</button>${done('out')}`),
  '/popup': () => page('외부 계정 연결', `<button onclick="window.open('/auth','auth','width=480,height=420')">외부 계정으로 로그인</button>${done('out')}<script>
setInterval(()=>fetch('/api/popup-status').then(r=>r.json()).then(j=>{if(j.ok)out.textContent='완료 코드: '+j.code}),500);</script>`),
  '/auth': () => page('권한 승인', `<p>벤치마크 사이트가 계정 정보 읽기를 요청합니다.</p><button onclick="fetch('/api/popup',{method:'POST'}).then(()=>{document.body.append('승인했습니다. 창을 닫아도 됩니다.')})">승인</button>`),
  '/menu': () => page('대시보드', `<style>.m{position:relative;display:inline-block;padding:8px;background:#eee}.m .sub{display:none;position:absolute;top:38px;left:0;background:#fff;border:1px solid #ccc;padding:8px;white-space:nowrap}.m:hover .sub{display:block}</style>
<span class="m">홈</span> <span class="m">설정<div class="sub"><a href="#" onclick="event.preventDefault();${post('/api/menu', '{}', 'out').replace(/"/g, '&quot;')}">고급 설정</a></div></span>${done('out')}`),
  '/drag': () => page('작업 보드', `<style>.col{display:inline-block;vertical-align:top;width:200px;min-height:160px;border:1px solid #888;margin:6px;padding:6px}.card{background:#ffd;border:1px solid #cc8;margin:4px;padding:6px;cursor:grab}</style>
<div class="col" id="todo"><b>대기</b><div class="card" draggable="true" id="c1">문서 작성</div><div class="card" draggable="true" id="c2">배포</div></div>
<div class="col" id="doneCol"><b>완료</b></div>${done('out')}<script>
document.querySelectorAll('.card').forEach(c=>c.ondragstart=e=>e.dataTransfer.setData('text',c.id));
doneCol.ondragover=e=>e.preventDefault();
doneCol.ondrop=e=>{e.preventDefault();const c=document.getElementById(e.dataTransfer.getData('text'));doneCol.append(c);${post('/api/drag', '{moved:c.textContent}', 'out')}};
</script>`),
};

function api(path, body, q) {
  const ok = (k) => ({ ok: true, code: S.codes[k] });
  const no = (error) => ({ ok: false, error });
  switch (path) {
    case '/api/form': return body.name === '김테스트' && body.email === 'test@example.com' && body.plan === 'Team' && body.cycle === '연간' && body.agree ? ok('form') : no('입력값이 요청과 다릅니다');
    case '/api/wizard': return body.country === '대한민국' && body.zip === '06236' && body.terms ? ok('wizard') : no('입력값이 요청과 다릅니다');
    case '/api/iframe': return body.value === 'TABHAND' ? ok('iframe') : no('인증 문구가 틀렸습니다');
    case '/api/shadow': return ok('shadow');
    case '/api/dialog': return body.text === 'DELETE' ? ok('dialog') : no('확인 문구가 틀렸습니다');
    case '/api/editor': return body.text?.trim() === '안녕하세요, Tabhand 벤치마크입니다.' ? ok('editor') : no('내용이 요청과 다릅니다');
    case '/api/upload': return body.text?.trim() === S.upload ? ok('upload') : no('파일 내용이 다릅니다');
    case '/api/popup': S.popupApproved = true; return { ok: true };
    case '/api/popup-status': return S.popupApproved ? ok('popup') : no('대기');
    case '/api/menu': return ok('menu');
    case '/api/drag': return body.moved === '배포' ? ok('drag') : no('다른 카드를 옮겼습니다');
    case '/api/feed': { const from = Number(q.get('from')) || 1; return Array.from({ length: Math.min(10, 101 - from) }, (_, i) => ({ n: from + i, price: S.prices[from + i] })); }
    default: return null;
  }
}

function handler(req, res) {
  const u = new URL(req.url, 'http://x');
  let raw = '';
  req.on('data', (c) => { raw += c; });
  req.on('end', () => {
    if (u.pathname.startsWith('/api/')) {
      let body = {};
      try { body = raw ? JSON.parse(raw) : {}; } catch {}
      const r = api(u.pathname, body, u.searchParams);
      if (!r) { res.statusCode = 404; res.end(); return; }
      res.setHeader('content-type', 'application/json; charset=utf-8');
      res.end(JSON.stringify(r));
      return;
    }
    const p = PAGES[u.pathname];
    if (!p) { res.statusCode = 404; res.end(); return; }
    res.setHeader('content-type', 'text/html; charset=utf-8');
    res.end(p(u.searchParams));
  });
}

export async function startSite() {
  const a = createServer(handler), b = createServer(handler);
  await Promise.all([new Promise((r) => a.listen(PORT, '127.0.0.1', r)), new Promise((r) => b.listen(PORT2, '127.0.0.1', r))]);
  return { close: () => { a.close(); b.close(); } };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await startSite();
  console.log(`시험 사이트: http://127.0.0.1:${PORT}/`, answers());
}
