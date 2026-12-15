// Nabitab 소개 사이트의 언어 전환, 나비 입자 효과, 에이전트 창 데모, 스크롤 효과입니다.

// 웹스토어 등록이 끝나면 여기에 주소를 넣습니다. 비어 있으면 설치 버튼은 아래 설치 영역으로 이동합니다.
const STORE_URL = '';

const I18N = {
  en: {
    'nav.how': 'How it works', 'nav.features': 'Features', 'nav.bench': 'Benchmarks', 'nav.privacy': 'Privacy',
    'cta.add': 'Add to Chrome', 'cta.addFree': "Add to Chrome — it's free", copy: 'Copy', copied: 'Copied',
    'hero.eyebrow': 'Works with Claude Code, Codex, Gemini CLI and more',
    'hero.title': 'Your AI agent,<br>in your own Chrome.',
    'hero.sub': "Nabitab lets your agent use the Chrome you're already signed in to — in its own window, with a Stop button always in reach.",
    'hero.note': 'Windows 10/11 · Free and open source (MIT)', 'hero.hint': 'Move your cursor over the butterfly',
    'how.title': 'Three steps, then just ask.',
    'how.1t': 'Add the extension', 'how.1d': 'Install Nabitab from the Chrome Web Store. It works in the Chrome profile you already use.',
    'how.2t': 'Run one command', 'how.2d': '<code>npx nabitab install</code> connects Chrome to your computer. Or paste the setup prompt from the panel into your agent and let it do the rest.',
    'how.3t': 'Ask your agent', 'how.3d': '"Summarize today\'s unread email in my Gmail." Your agent opens its own window, signed in as you.',
    'demo.title': 'You can always see it. You can always stop it.',
    'demo.sub': 'The agent works in its own window with a glowing edge, so your tabs and focus stay yours. Press Stop and the window is yours until you hand it back.',
    'demo.hint': 'Try it: press Stop in the window.', 'demo.yourTabs': 'Your tabs', 'demo.agentTab': 'Agent window',
    'demo.to': 'To', 'demo.subject': 'Subject', 'demo.send': 'Send', 'demo.sent': 'Sent',
    'demo.inUse': 'Nabitab agent in use', 'demo.stop': 'Stop', 'demo.user': "You're in control", 'demo.back': 'Hand back',
    'demo.typeTo': 'team@example.com', 'demo.typeSubj': 'Weekly report', 'demo.typeBody': 'Hi team,\nThis week\'s numbers are attached. Signups are up 18%.',
    'feat.title': 'Built for the browser you actually use.',
    'feat.1t': 'Your real logins', 'feat.1d': 'Gmail, Instagram, X, your company tools. No new browser, no signing in again.',
    'feat.2t': 'Its own window', 'feat.2d': 'The agent never touches your tabs and never steals focus while you work.',
    'feat.3t': 'Stop anytime', 'feat.3d': 'One click takes the window back. The agent can only read until you return it.',
    'feat.4t': 'Any MCP agent', 'feat.4d': 'One-click setup for Claude Code, Codex, Gemini CLI, Antigravity, OpenCode, Cursor and VS Code.',
    'feat.5t': 'Send a page by right-click', 'feat.5d': "Share the page, text, link or image you're looking at. Nothing else is visible to the agent.",
    'feat.6t': 'Local only', 'feat.6d': 'No servers, no analytics. Data goes from Chrome to the agent on your computer and nowhere else.',
    'bench.title': 'Faster, lighter, and it finishes the job.', 'bench.sub': 'An agent ran 20 real web tasks end to end with each tool.',
    'bench.s1': 'Tasks fully completed', 'bench.s2': 'Average time per task', 'bench.s3': 'Average cost per task',
    'bench.mem': 'Extra memory to open one page',
    'bench.memNote': 'Nabitab adds one tab to the Chrome you already run. The others start a whole browser. Measured on Windows 11 with extensions off.',
    'agents.title': 'Works with the agents you already use',
    'install.title': 'Give your agent your Chrome.', 'install.soon': 'The Chrome Web Store listing is under review.',
    'foot.license': 'MIT License',
  },
  ko: {
    'nav.how': '사용 방법', 'nav.features': '기능', 'nav.bench': '벤치마크', 'nav.privacy': '개인정보처리방침',
    'cta.add': 'Chrome에 추가', 'cta.addFree': 'Chrome에 무료로 추가', copy: '복사', copied: '복사됨',
    'hero.eyebrow': 'Claude Code, Codex, Gemini CLI 등과 함께 작동',
    'hero.title': '내 AI 에이전트가,<br>내 크롬에서.',
    'hero.sub': 'Nabitab은 에이전트가 이미 로그인된 내 크롬을 쓰게 합니다. 에이전트는 자기 창에서 일하고, 정지 버튼은 언제나 손 닿는 곳에 있습니다.',
    'hero.note': 'Windows 10/11 · 무료 오픈소스(MIT)', 'hero.hint': '나비 위로 마우스를 움직여 보세요',
    'how.title': '세 단계면 됩니다. 그다음엔 말만 하세요.',
    'how.1t': '확장 추가', 'how.1d': '크롬 웹스토어에서 Nabitab을 설치합니다. 지금 쓰는 크롬 프로필에서 그대로 작동합니다.',
    'how.2t': '명령 하나 실행', 'how.2d': '<code>npx nabitab install</code>이 크롬과 내 컴퓨터를 연결합니다. 패널의 설정 프롬프트를 에이전트에 붙여 넣어 맡길 수도 있습니다.',
    'how.3t': '에이전트에게 요청', 'how.3d': '"오늘 온 지메일 안 읽은 메일을 요약해 줘." 에이전트가 내 계정으로 로그인된 자기 창을 엽니다.',
    'demo.title': '언제든 보이고, 언제든 멈출 수 있습니다.',
    'demo.sub': '에이전트는 빛나는 테두리가 있는 자기 창에서 일합니다. 내 탭과 포커스는 그대로입니다. 정지를 누르면 돌려줄 때까지 그 창은 내 것입니다.',
    'demo.hint': '창 안의 Stop을 눌러 보세요.', 'demo.yourTabs': '내 탭', 'demo.agentTab': '에이전트 창',
    'demo.to': '받는 사람', 'demo.subject': '제목', 'demo.send': '보내기', 'demo.sent': '보냄',
    'demo.inUse': 'Nabitab 에이전트 사용 중', 'demo.stop': 'Stop', 'demo.user': '사용자가 조작 중', 'demo.back': '에이전트에게 돌려주기',
    'demo.typeTo': 'team@example.com', 'demo.typeSubj': '주간 보고', 'demo.typeBody': '팀 여러분,\n이번 주 지표를 첨부합니다. 가입자가 18% 늘었습니다.',
    'feat.title': '실제로 쓰는 브라우저를 위해 만들었습니다.',
    'feat.1t': '내 로그인 그대로', 'feat.1d': '지메일, 인스타그램, X, 회사 도구까지. 새 브라우저도, 다시 로그인할 필요도 없습니다.',
    'feat.2t': '에이전트 전용 창', 'feat.2d': '에이전트는 내 탭을 건드리지 않고, 작업 중에 포커스를 뺏지 않습니다.',
    'feat.3t': '언제든 정지', 'feat.3d': '클릭 한 번으로 창을 넘겨받습니다. 돌려줄 때까지 에이전트는 읽기만 할 수 있습니다.',
    'feat.4t': '모든 MCP 에이전트', 'feat.4d': 'Claude Code, Codex, Gemini CLI, Antigravity, OpenCode, Cursor, VS Code를 클릭 한 번으로 연결합니다.',
    'feat.5t': '우클릭으로 페이지 전달', 'feat.5d': '보고 있는 페이지, 글, 링크, 이미지를 에이전트에게 보냅니다. 그 밖의 것은 에이전트가 볼 수 없습니다.',
    'feat.6t': '내 컴퓨터 안에서만', 'feat.6d': '서버도, 분석 도구도 없습니다. 데이터는 크롬에서 내 컴퓨터의 에이전트로만 갑니다.',
    'bench.title': '더 빠르고, 더 가볍고, 끝까지 해냅니다.', 'bench.sub': '에이전트가 도구마다 실제 웹 작업 20개를 처음부터 끝까지 수행했습니다.',
    'bench.s1': '작업 완수율', 'bench.s2': '작업당 평균 시간', 'bench.s3': '작업당 평균 비용',
    'bench.mem': '페이지 하나를 열 때 늘어나는 메모리',
    'bench.memNote': 'Nabitab은 이미 켜진 크롬에 탭 하나만 더합니다. 다른 도구는 브라우저를 통째로 띄웁니다. Windows 11에서 확장을 끄고 측정했습니다.',
    'agents.title': '지금 쓰는 에이전트와 함께 작동합니다',
    'install.title': '에이전트에게 내 크롬을 맡기세요.', 'install.soon': '크롬 웹스토어 등록 심사가 진행 중입니다.',
    'foot.license': 'MIT 라이선스',
  },
  ja: {
    'nav.how': '使い方', 'nav.features': '機能', 'nav.bench': 'ベンチマーク', 'nav.privacy': 'プライバシー',
    'cta.add': 'Chrome に追加', 'cta.addFree': 'Chrome に無料で追加', copy: 'コピー', copied: 'コピー済み',
    'hero.eyebrow': 'Claude Code、Codex、Gemini CLI などに対応',
    'hero.title': 'あなたの AI エージェントを、<br>あなたの Chrome で。',
    'hero.sub': 'Nabitab は、ログイン済みの Chrome をエージェントが使えるようにします。エージェントは専用ウィンドウで動き、停止ボタンはいつでも手の届く所にあります。',
    'hero.note': 'Windows 10/11 · 無料のオープンソース(MIT)', 'hero.hint': '蝶の上でカーソルを動かしてみてください',
    'how.title': '3 ステップで準備完了。あとは頼むだけ。',
    'how.1t': '拡張機能を追加', 'how.1d': 'Chrome ウェブストアから Nabitab をインストールします。いつもの Chrome プロファイルでそのまま動きます。',
    'how.2t': 'コマンドを 1 つ実行', 'how.2d': '<code>npx nabitab install</code> で Chrome とパソコンをつなぎます。パネルのセットアップ用プロンプトをエージェントに貼り付けて任せることもできます。',
    'how.3t': 'エージェントに頼む', 'how.3d': '「今日の Gmail の未読メールを要約して」。エージェントがあなたとしてログインした専用ウィンドウを開きます。',
    'demo.title': 'いつでも見えて、いつでも止められる。',
    'demo.sub': 'エージェントは光る枠のある専用ウィンドウで作業します。あなたのタブとフォーカスはそのままです。Stop を押せば、返すまでそのウィンドウはあなたのものです。',
    'demo.hint': 'ウィンドウ内の Stop を押してみてください。', 'demo.yourTabs': 'あなたのタブ', 'demo.agentTab': 'エージェントのウィンドウ',
    'demo.to': '宛先', 'demo.subject': '件名', 'demo.send': '送信', 'demo.sent': '送信済み',
    'demo.inUse': 'Nabitab エージェント使用中', 'demo.stop': 'Stop', 'demo.user': 'ユーザーが操作中', 'demo.back': 'エージェントに戻す',
    'demo.typeTo': 'team@example.com', 'demo.typeSubj': '週次レポート', 'demo.typeBody': 'チームの皆さん\n今週の数値を添付します。登録者は 18% 増えました。',
    'feat.title': '実際に使っているブラウザのために。',
    'feat.1t': 'いつものログインのまま', 'feat.1d': 'Gmail、Instagram、X、社内ツールまで。新しいブラウザも再ログインも不要です。',
    'feat.2t': '専用ウィンドウ', 'feat.2d': 'エージェントはあなたのタブに触れず、作業中にフォーカスを奪いません。',
    'feat.3t': 'いつでも停止', 'feat.3d': 'ワンクリックでウィンドウを取り戻せます。返すまでエージェントは読むことしかできません。',
    'feat.4t': 'あらゆる MCP エージェント', 'feat.4d': 'Claude Code、Codex、Gemini CLI、Antigravity、OpenCode、Cursor、VS Code にワンクリックで接続できます。',
    'feat.5t': '右クリックでページを送る', 'feat.5d': '見ているページ、テキスト、リンク、画像をエージェントに渡せます。それ以外はエージェントから見えません。',
    'feat.6t': 'ローカルだけで完結', 'feat.6d': 'サーバーも分析ツールもありません。データは Chrome からパソコン上のエージェントにだけ届きます。',
    'bench.title': 'より速く、より軽く、最後までやり遂げる。', 'bench.sub': 'エージェントが各ツールで実際の Web タスク 20 件を最後まで実行しました。',
    'bench.s1': 'タスク完了率', 'bench.s2': 'タスクあたりの平均時間', 'bench.s3': 'タスクあたりの平均コスト',
    'bench.mem': 'ページを 1 つ開くときに増えるメモリ',
    'bench.memNote': 'Nabitab は起動中の Chrome にタブを 1 つ足すだけです。ほかのツールはブラウザを丸ごと起動します。Windows 11 で拡張機能をオフにして測定しました。',
    'agents.title': 'いつものエージェントで動きます',
    'install.title': 'エージェントにあなたの Chrome を。', 'install.soon': 'Chrome ウェブストアの審査中です。',
    'foot.license': 'MIT ライセンス',
  },
  zh: {
    'nav.how': '使用方法', 'nav.features': '功能', 'nav.bench': '基准测试', 'nav.privacy': '隐私政策',
    'cta.add': '添加到 Chrome', 'cta.addFree': '免费添加到 Chrome', copy: '复制', copied: '已复制',
    'hero.eyebrow': '支持 Claude Code、Codex、Gemini CLI 等',
    'hero.title': '你的 AI 代理，<br>就在你自己的 Chrome 里。',
    'hero.sub': 'Nabitab 让代理使用你已经登录的 Chrome。代理在自己的窗口里工作，停止按钮始终触手可及。',
    'hero.note': 'Windows 10/11 · 免费开源(MIT)', 'hero.hint': '把鼠标移到蝴蝶上试试',
    'how.title': '三步即可，然后只管开口。',
    'how.1t': '添加扩展', 'how.1d': '从 Chrome 应用商店安装 Nabitab。它就在你现在使用的 Chrome 配置文件中运行。',
    'how.2t': '运行一条命令', 'how.2d': '<code>npx nabitab install</code> 把 Chrome 与你的电脑连接起来。也可以把面板里的设置提示词粘贴给代理，让它自己完成。',
    'how.3t': '告诉你的代理', 'how.3d': '"总结一下我 Gmail 里今天的未读邮件。"代理会打开以你的身份登录的专属窗口。',
    'demo.title': '随时看得见，随时停得下。',
    'demo.sub': '代理在带有发光边框的专属窗口中工作，你的标签页和焦点不受影响。按下停止后，在你交还之前，这个窗口归你。',
    'demo.hint': '试试按下窗口里的 Stop。', 'demo.yourTabs': '你的标签页', 'demo.agentTab': '代理窗口',
    'demo.to': '收件人', 'demo.subject': '主题', 'demo.send': '发送', 'demo.sent': '已发送',
    'demo.inUse': 'Nabitab 代理使用中', 'demo.stop': 'Stop', 'demo.user': '用户操作中', 'demo.back': '交还给代理',
    'demo.typeTo': 'team@example.com', 'demo.typeSubj': '周报', 'demo.typeBody': '各位好，\n附上本周数据，注册用户增长了 18%。',
    'feat.title': '为你真正使用的浏览器打造。',
    'feat.1t': '沿用你的登录', 'feat.1d': 'Gmail、Instagram、X、公司工具都可以。无需新浏览器，也无需重新登录。',
    'feat.2t': '专属窗口', 'feat.2d': '代理不会碰你的标签页，也不会在你工作时抢走焦点。',
    'feat.3t': '随时停止', 'feat.3d': '一键收回窗口。在你交还之前，代理只能读取。',
    'feat.4t': '任何 MCP 代理', 'feat.4d': '一键连接 Claude Code、Codex、Gemini CLI、Antigravity、OpenCode、Cursor 和 VS Code。',
    'feat.5t': '右键发送页面', 'feat.5d': '把正在看的页面、文字、链接或图片发给代理。除此之外，代理什么也看不到。',
    'feat.6t': '只在本地', 'feat.6d': '没有服务器，没有统计分析。数据只从 Chrome 流向你电脑上的代理。',
    'bench.title': '更快、更轻，而且能把事做完。', 'bench.sub': '代理用每个工具从头到尾完成了 20 个真实的网页任务。',
    'bench.s1': '任务完成率', 'bench.s2': '每个任务的平均用时', 'bench.s3': '每个任务的平均成本',
    'bench.mem': '打开一个页面增加的内存',
    'bench.memNote': 'Nabitab 只是在正在运行的 Chrome 里多开一个标签页，其他工具则要启动整个浏览器。在 Windows 11 上关闭扩展后测得。',
    'agents.title': '支持你正在使用的代理',
    'install.title': '把你的 Chrome 交给代理。', 'install.soon': 'Chrome 应用商店上架审核中。',
    'foot.license': 'MIT 许可证',
  },
};

// ── 언어 ──
const langSel = document.querySelector('.lang');
let lang = localStorage.getItem('lang') || ({ ko: 'ko', ja: 'ja', zh: 'zh' }[navigator.language.slice(0, 2)] || 'en');
const t = (k) => I18N[lang][k] ?? I18N.en[k] ?? k;
function applyLang() {
  document.documentElement.lang = lang === 'zh' ? 'zh-CN' : lang;
  document.querySelectorAll('[data-i18n]').forEach((el) => { el.innerHTML = t(el.dataset.i18n); });
  if (langSel) langSel.value = lang;
  demo?.relabel();
}
langSel?.addEventListener('change', () => { lang = langSel.value; localStorage.setItem('lang', lang); applyLang(); });

// ── 설치 버튼, 명령 복사 ──
if (STORE_URL) {
  document.querySelectorAll('.store-link').forEach((a) => { a.href = STORE_URL; a.target = '_blank'; a.rel = 'noopener'; });
  document.querySelector('.store-soon')?.remove();
}
document.querySelectorAll('[data-copy]').forEach((b) => b.addEventListener('click', async () => {
  await navigator.clipboard.writeText(b.dataset.copy).catch(() => {});
  const tip = b.querySelector('.cmd-tip');
  b.classList.add('copied'); tip.textContent = t('copied');
  setTimeout(() => { b.classList.remove('copied'); tip.textContent = t('copy'); }, 1600);
}));
const nav = document.querySelector('.nav');
addEventListener('scroll', () => nav.classList.toggle('scrolled', scrollY > 10), { passive: true });

// ── 스크롤하면 나타나기, 숫자 세기, 막대 늘리기 ──
const io = new IntersectionObserver((es) => es.forEach((e) => {
  if (!e.isIntersecting) return;
  const el = e.target; el.classList.add('in'); io.unobserve(el);
  el.querySelectorAll?.('[data-count]').forEach(countUp);
  if (el.dataset.count) countUp(el);
  el.querySelectorAll?.('.track i').forEach((i) => { i.style.width = (i.dataset.w / 1100 * 100) + '%'; });
}), { threshold: 0.2 });
document.querySelectorAll('.reveal').forEach((el) => io.observe(el));
function countUp(b) {
  const end = +b.dataset.count, dec = +(b.dataset.dec || 0), pre = b.dataset.prefix || '', suf = b.dataset.suffix || '';
  const t0 = performance.now();
  const step = (now) => {
    const p = Math.min(1, (now - t0) / 1400), v = end * (1 - Math.pow(1 - p, 3));
    b.textContent = pre + v.toFixed(dec) + suf;
    if (p < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

// ── 나비: 아이콘을 글자 입자로 다시 그립니다. 몇 번 날갯짓한 뒤 활공하고, 커서 쪽으로 살짝 기울며, 커서에 닿은 입자는 흩어졌다 돌아옵니다. 누르면 터졌다가 다시 모입니다 ──
(function butterfly() {
  const cv = document.getElementById('butterfly');
  if (!cv) return;
  const g = cv.getContext('2d'), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const RAMP = ' .:-=+*#%@', BODY_X = 0.445, BODY_Y = 0.52;
  const pts = [], dust = [];
  let W = 0, H = 0, dpr = 1, scale = 1, mouse = null, lean = 0, t0 = 0, running = false, lastBeat = -1;
  const img = new Image();
  img.src = '/img/icon-512.png';
  img.onload = () => { sample(); resize(); t0 = performance.now(); start(); };

  function sample() {
    const n = 96, c = document.createElement('canvas');
    c.width = n; c.height = n;
    const s = c.getContext('2d'); s.drawImage(img, 40, 40, 432, 432, 0, 0, n, n);
    const px = s.getImageData(0, 0, n, n).data;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const i = (y * n + x) * 4, v = (px[i] + px[i + 1] + px[i + 2]) / 765;
      if (v < 0.14) continue;
      pts.push({ ox: (x / n - BODY_X) * 2, oy: (y / n - BODY_Y) * 2, x: 0, y: 0, vx: 0, vy: 0, v,
        ch: RAMP[Math.min(RAMP.length - 1, Math.floor(v * RAMP.length))], ph: Math.random() * 6.28 });
    }
  }
  function resize() {
    dpr = Math.min(2, devicePixelRatio || 1);
    W = cv.clientWidth; H = cv.clientHeight;
    cv.width = W * dpr; cv.height = H * dpr;
    scale = Math.min(W * 0.5, H * 0.8) * 0.62;
    // 처음에는 입자가 화면에 흩어져 있다가 나비 모양으로 모입니다.
    if (!t0) for (const p of pts) { p.x = Math.random() * W; p.y = Math.random() * H; }
  }
  addEventListener('resize', resize);
  cv.addEventListener('pointermove', (e) => { const r = cv.getBoundingClientRect(); mouse = { x: e.clientX - r.left, y: e.clientY - r.top }; });
  cv.addEventListener('pointerleave', () => { mouse = null; });
  cv.addEventListener('click', (e) => {
    const r = cv.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
    for (const p of pts) { const dx = p.x - mx, dy = p.y - my, d = Math.hypot(dx, dy) || 1, f = 18 + Math.random() * 22; p.vx += dx / d * f; p.vy += dy / d * f; }
  });
  // 화면 밖에서는 멈춥니다.
  new IntersectionObserver(([e]) => { if (e.isIntersecting) start(); else running = false; }).observe(cv);
  function start() { if (running || !pts.length) return; running = true; requestAnimationFrame(frame); }

  // 날갯짓 각도: 세 번 퍼덕인 뒤(접는 쪽이 조금 느림) 1.4초 동안 날개를 편 채 활공합니다.
  function wingAngle(tt) {
    const BEAT = 0.42, BEATS = 3, GLIDE = 1.4, cycle = BEAT * BEATS + GLIDE, u = tt % cycle;
    if (u >= BEAT * BEATS) return { a: 0.12 + 0.06 * Math.sin((u - BEAT * BEATS) * 4), beat: -1 };
    const k = (u % BEAT) / BEAT, beat = Math.floor(tt / cycle) * BEATS + Math.floor(u / BEAT);
    const e = k < 0.55 ? 0.5 - 0.5 * Math.cos(Math.PI * k / 0.55) : 0.5 + 0.5 * Math.cos(Math.PI * (k - 0.55) / 0.45);
    return { a: 0.12 + 1.05 * e, beat };
  }

  function frame(now) {
    if (!running) return;
    const tt = (now - t0) / 1000, intro = Math.min(1, tt / 1.6);
    const { a, beat } = still ? { a: 0.12, beat: -1 } : wingAngle(tt);
    const fold = Math.cos(a), lift = Math.sin(a);
    // 몸 전체: 천천히 8자로 떠다니고, 날개를 내려칠 때 살짝 떠오르며, 커서 쪽으로 기웁니다.
    const want = mouse ? (mouse.x - W / 2) / W : 0;
    lean += (want - lean) * 0.04;
    const cx = W / 2 + (still ? 0 : Math.sin(tt * 0.55) * scale * 0.07) + lean * scale * 0.35;
    const cy = H * 0.5 + (still ? 0 : Math.sin(tt * 1.1) * scale * 0.04) - lift * scale * 0.05;
    const rot = (still ? 0 : Math.sin(tt * 0.55) * 0.05) + lean * 0.25, cr = Math.cos(rot), sr = Math.sin(rot);
    // 날개를 내려칠 때마다 날개 끝에서 빛가루가 떨어집니다.
    if (beat !== lastBeat && beat >= 0) {
      lastBeat = beat;
      for (let i = 0; i < 14 && dust.length < 260; i++) {
        const p = pts[(Math.random() * pts.length) | 0];
        if (Math.abs(p.ox) < 0.3) continue;
        dust.push({ x: p.x, y: p.y, vx: (Math.random() - 0.5) * 0.6, vy: 0.3 + Math.random() * 0.6, life: 1 });
      }
    }

    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    const fs = Math.max(7, scale / 40);
    g.font = `700 ${fs}px ui-monospace, Consolas, monospace`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    const k = 0.035 + 0.045 * intro, R = scale * 0.3;
    for (const p of pts) {
      // 날개는 몸통(세로축)을 중심으로 접히고, 접힐수록 날개 끝이 위로 들립니다.
      const wing = Math.abs(p.ox) > 0.035;
      const lx = wing ? p.ox * fold : p.ox, ly = p.oy - (wing ? Math.abs(p.ox) * lift * 0.42 : 0);
      const tx = cx + (lx * cr - ly * sr) * scale, ty = cy + (lx * sr + ly * cr) * scale;
      if (mouse) {
        const dx = p.x - mouse.x, dy = p.y - mouse.y, d2 = dx * dx + dy * dy;
        if (d2 < R * R) { const d = Math.sqrt(d2) || 1, f = (1 - d / R) * 4.5; p.vx += dx / d * f; p.vy += dy / d * f; }
      }
      p.vx = (p.vx + (tx - p.x) * k) * 0.8; p.vy = (p.vy + (ty - p.y) * k) * 0.8;
      p.x += p.vx; p.y += p.vy;
      // 접힌 날개는 빛을 덜 받아 어두워지고, 입자는 저마다 조금씩 반짝입니다.
      const shade = wing ? 0.62 + 0.38 * fold : 1;
      const tw = still ? 1 : 0.8 + 0.2 * Math.sin(tt * 3 + p.ph);
      const hot = Math.min(1, Math.hypot(p.vx, p.vy) / 7);
      const al = Math.min(1, p.v * 1.3 * shade * tw + hot * 0.6) * (0.3 + 0.7 * intro);
      g.fillStyle = hot > 0.08 ? `rgba(255,255,255,${al})` : `rgba(${(170 + 85 * p.v) | 0},${(212 + 43 * p.v) | 0},255,${al})`;
      g.fillText(p.ch, p.x, p.y);
    }
    for (let i = dust.length - 1; i >= 0; i--) {
      const d = dust[i];
      d.x += d.vx; d.y += d.vy; d.vy += 0.02; d.life -= 0.012;
      if (d.life <= 0) { dust.splice(i, 1); continue; }
      g.fillStyle = `rgba(200,230,255,${d.life * 0.9})`;
      g.fillText('·', d.x, d.y);
    }
    if (still && intro >= 1) { running = false; return; }
    requestAnimationFrame(frame);
  }
})();

// ── 에이전트 창 데모: 에이전트가 메일을 쓰고, Stop을 누르면 창이 사용자에게 넘어옵니다 ──
const demo = (function () {
  const win = document.getElementById('win');
  if (!win) return null;
  const $ = (id) => document.getElementById(id);
  const cursor = $('cursor'), stopBtn = $('stopBtn'), pillText = win.querySelector('.pill-text'), send = $('sendBtn');
  const fields = [['typeTo', 'demo.typeTo'], ['typeSubj', 'demo.typeSubj'], ['typeBody', 'demo.typeBody']];
  let user = false, run = 0;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const moveTo = (el) => {
    const b = win.querySelector('.win-body').getBoundingClientRect(), r = el.getBoundingClientRect();
    cursor.style.left = (r.left - b.left + Math.min(40, r.width / 3)) + 'px';
    cursor.style.top = (r.top - b.top + r.height / 2) + 'px';
  };
  async function loop(id) {
    while (id === run) {
      fields.forEach(([f]) => { $(f).textContent = ''; });
      send.classList.remove('done'); send.textContent = t('demo.send');
      for (const [f, k] of fields) {
        const el = $(f); moveTo(el); await sleep(800);
        el.classList.add('typing');
        for (const ch of t(k)) { if (id !== run) return; el.textContent += ch; await sleep(f === 'typeBody' ? 28 : 55); }
        el.classList.remove('typing');
      }
      moveTo(send); await sleep(800); if (id !== run) return;
      send.classList.add('pressed'); await sleep(160); send.classList.remove('pressed');
      send.classList.add('done'); send.textContent = t('demo.sent');
      await sleep(2600);
    }
  }
  function setUser(on) {
    user = on; run++;
    win.classList.toggle('user', on);
    fields.forEach(([f]) => $(f).classList.remove('typing'));
    relabel();
    if (!on) loop(run);
  }
  function relabel() {
    pillText.textContent = t(user ? 'demo.user' : 'demo.inUse');
    stopBtn.textContent = t(user ? 'demo.back' : 'demo.stop');
  }
  stopBtn.addEventListener('click', () => setUser(!user));
  // 화면에 보일 때만 돌립니다.
  new IntersectionObserver(([e]) => { if (e.isIntersecting && !user) { run++; loop(run); } else if (!e.isIntersecting) run++; }, { threshold: 0.3 }).observe(win);
  return { relabel };
})();

applyLang();
