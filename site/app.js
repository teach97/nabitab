// Nabitab 소개 사이트의 언어 전환, 나비 그림, 에이전트 창 데모, 스크롤 효과입니다.

// 웹스토어 등록이 끝나면 여기에 주소를 넣습니다. 비어 있으면 설치 버튼은 아래 설치 영역으로 이동합니다.
const STORE_URL = 'https://chromewebstore.google.com/detail/hgkfdnhnmlhecnejdcbcmkpgolaklkif';
const REPO_INSTALL_URL = 'https://github.com/teach97/nabitab#quick-start';
// 설치를 에이전트에게 맡기는 프롬프트입니다(확장 패널·README와 같은 문구).
const AGENT_INSTALL_PROMPT = [
  'Install Nabitab for me (https://github.com/teach97/nabitab). It lets you use my signed-in Chrome.',
  '1. On Windows, if you are running inside the Claude desktop app, do not run the installer yourself: Chrome cannot see a registration made from inside that app. Ask me to open a regular PowerShell window and run the command in step 2.',
  '2. Otherwise run the installer. Windows (PowerShell): irm https://nabitab.set-up.cloud/install.ps1 | iex — macOS (Terminal): curl -fsSL https://nabitab.set-up.cloud/install.sh | sh',
  '3. If the Nabitab extension is not in my Chrome yet, ask me to add it from the Chrome Web Store: https://chromewebstore.google.com/detail/hgkfdnhnmlhecnejdcbcmkpgolaklkif',
  '4. Remind me to restart you so the Nabitab tools appear.',
].join('\n');

const I18N = {
  en: {
    'nav.how': 'How it works', 'nav.features': 'Features', 'nav.bench': 'Benchmarks', 'nav.privacy': 'Privacy',
    'cta.add': 'Add to Chrome', 'cta.addFree': "Add to Chrome — it's free", copy: 'Copy', copied: 'Copied',
    'hero.eyebrow': 'Connect Claude Code, Codex, Antigravity, and many more agents',
    'hero.title': 'Your AI agent,<br>in your own Chrome',
    'hero.sub': "Nabitab lets your agent use the Chrome you're already signed in to — in its own window, with a Stop button always in reach.",
    'hero.note': 'Windows 10/11 · macOS (beta) · Free and open source (MIT)', 'shell.mac': 'Terminal',
    'show.prev': 'Previous',
    'show.next': 'Next',
    'cmp.title': 'What each tool can do',
    'cmp.sub': 'From our measurement (2026-12-15) and each tool’s public documentation.',
    'cmp.legend': '✓ supported · △ possible in a separate mode (Playwright MCP extension mode can attach to your Chrome) · ✕ not supported · ? not confirmed in public docs',
    'cmp.d1': 'Chrome extension + local host',
    'cmp.d2': 'AI browser',
    'cmp.d3': 'Browser CLI',
    'cmp.r1': 'Works with any agent (Claude Code, Codex, …)',
    'cmp.r2': 'Uses your live Chrome logins as-is',
    'cmp.r3': 'No new browser: your Chrome and extensions',
    'cmp.r4': 'Usable as your everyday browser',
    'cmp.r5': 'Zero automation flags (sannysoft)',
    'cmp.r6': 'Passes all 5 bot-protected sites',
    'cmp.r7': 'Automatic CAPTCHA detection',
    'cmp.r8': 'Hand off to the user and take back',
    'cmp.r9': 'Social account protection (auto pacing)',
    'cmp.r10': 'Smallest default snapshot (fewer tokens)',
    'cmp.r11': 'Built-in scraping (text, lists, infinite scroll)',
    'film.title': 'See it work in 25 seconds.', 'film.play': 'Play the demo video',
    'film.note': 'Recorded with a real agent in a made-up shop app. The cursor and window layout are composited, and waits are sped up. Voice and music are AI-generated.',
    'how.title': 'Three steps, then just ask.',
    'how.1t': 'Add the extension', 'how.1d': 'Install Nabitab from the Chrome Web Store. It works in the Chrome profile you already use.',
    'how.2t': 'Paste one line', 'how.2d': 'Paste <code>{cmd}</code> into {shell}. It installs the helper, connects Chrome to your computer, and connects your AI agents.',
    'how.3t': 'Ask your agent', 'how.3d': '"Summarize today\'s unread email in my Gmail." Your agent opens its own window, signed in as you.',
    'demo.title': 'You can always see it. You can always stop it.',
    'demo.sub': 'The agent works in its own window with a glowing edge, so your view and focus stay yours. Press Stop and the window is yours until you hand it back.',
    'demo.hint': 'Try it: press Stop in the window.', 'demo.yourTabs': 'Your tabs', 'demo.agentTab': 'Agent window',
    'demo.to': 'To', 'demo.subject': 'Subject', 'demo.send': 'Send', 'demo.sent': 'Sent',
    'demo.inUse': 'Nabitab agent in use', 'demo.stop': 'Stop', 'demo.user': "You're in control", 'demo.back': 'Hand back',
    'demo.typeTo': 'team@example.com', 'demo.typeSubj': 'Weekly report', 'demo.typeBody': 'Hi team,\nThis week\'s numbers are attached. Signups are up 18%.',
    'feat.title': 'Built for the browser you actually use.',
    'feat.1t': 'Your real logins', 'feat.1d': 'Gmail, Instagram, X, your company tools. No new browser, no signing in again.',
    'feat.2t': 'Its own window', 'feat.2d': 'The agent works in its own window and never steals focus. With your permission, it can also read one of your tabs without bringing it to the front.',
    'feat.3t': 'Stop anytime', 'feat.3d': 'One click takes the window back. The agent can only read until you return it.',
    'feat.4t': 'Any MCP agent', 'feat.4d': 'One-click setup for Claude Code, Codex, Gemini CLI, Antigravity, OpenCode, Cursor and VS Code.',
    'feat.5t': 'Send a page by right-click', 'feat.5d': "Share the page, text, link or image you're looking at. Nothing else is visible to the agent.",
    'feat.7t': 'Chat in the side panel', 'feat.7d': 'Press Alt+Shift+N or right-click to open a chat beside the page. Claude Code or Codex runs on your computer with your own sign-in, so no API key is needed.',
    'feat.8t': 'Ask before it acts', 'feat.8d': 'Before the agent pays, buys, or deletes something, the agent window asks you to allow or deny. You can also allow every action or block sensitive ones entirely. Blocked sites stay off limits.',
    'feat.9t': 'Many agents at once', 'feat.9d': 'Each agent session gets its own window, so sessions never touch each other’s tabs.',
    'feat.6t': 'Local only', 'feat.6d': 'The extension has no servers and no analytics. Data goes from Chrome to the agent on your computer and nowhere else.',
    'bench.title': 'Faster, and it finishes the job.', 'bench.sub': 'An agent ran 20 real web tasks end to end with each tool.',
    'bench.s1': 'Tasks fully completed', 'bench.s2': 'Average time per task', 'bench.s3': 'Average cost per task',
    'bench.mem': 'Extra memory to open one page, with Chrome already open',
    'bench.memNote': 'The Nabitab number is only the page and its host; the others include the page plus the whole browser they start. Nabitab adds a window to the Chrome you already run (about 240 to 280 MB in a profile with many extensions). The others start a second browser. If you use ego lite or Aside as your main browser instead of Chrome, one more page costs about the same (ego lite about 210 MB). Measured on Windows 11.',
    'bench.c1': 'Full success rate <em>higher is better</em>', 'bench.c2': 'Average time per task <em>shorter is better</em>', 'bench.c3': 'Average cost per task <em>lower is better</em>',
    'bench.cmpNote': 'A Claude agent ran 20 real web tasks 3 times with each tool: forms, iframes, dialogs, uploads, bot-protected sites, and signed-in X, Instagram and Gmail. ego lite was re-measured on 2026-12-21 after fixing a permission setting that had blocked some of its commands (Nabitab that day: 100%, 10.1 s, $0.0020). The other rows are from one run on 2026-12-20.',
    'agents.title': 'Works with the agents you already use',
    'install.title': 'Give your agent your Chrome.', 'install.soon': 'The Chrome Web Store listing is under review. Until then, install from GitHub.',
    'os.agent': 'Prompt', 'install.agentCode': 'Install prompt for your AI agent', 'install.promptNote': 'Paste it into Claude Code in a terminal, Codex, Gemini CLI, or any agent that can run commands.',
    'cta.gh': 'Install from GitHub', 'cta.ghFree': "Install from GitHub — it's free",
    'contact.title': 'Send an inquiry', 'contact.lead': 'Questions, bug reports, or ideas about Nabitab are all welcome. It is fine if your thoughts are not fully organized yet. We reply by email.', 'contact.email': 'Email for our reply', 'contact.message': 'Message', 'contact.hint': 'Including your OS, the agent you use, and what happened helps us reply faster.', 'contact.counter': '{length} / {max}', 'contact.consent': '[Required] I agree to the collection and use of personal information for replying to my inquiry.', 'contact.more': 'View details', 'contact.itemsK': 'Items collected: ', 'contact.itemsV': 'Email address, message, and a hash of your IP address to prevent spam', 'contact.purposeK': 'Purpose: ', 'contact.purposeV': 'Reviewing and replying to your inquiry', 'contact.keepK': 'Retention: ', 'contact.keepV': 'Deleted without delay once the purpose is fulfilled. Records on consumer complaints and dispute handling are kept for 3 years under the Act on the Consumer Protection in Electronic Commerce and then deleted.', 'contact.decline': 'You may decline, but you will not be able to use the inquiry form. Inquiries are handled by SET-UP, the maker of Nabitab. For details, see the <a href="https://set-up.cloud/privacy" target="_blank" rel="noopener">Privacy Policy</a>.', 'contact.submit': 'Send inquiry', 'contact.sending': 'Sending…', 'contact.sent': 'Your inquiry has been sent. We will reply to the email address you provided.', 'contact.check': 'Please check what you entered.', 'contact.kept': '{error} What you wrote is still here.', 'contact.failed': 'We could not send your inquiry. Please try again shortly.', 'contact.offline': 'We could not send your inquiry. Please check your internet connection and try again. What you wrote is still here.', 'contact.emailInvalid': 'Please check the email address format. Example: name@example.com', 'contact.emailEmpty': 'Please enter the email address where you want to receive our reply.', 'contact.short': 'Please write at least {min} characters.', 'contact.long': 'Your message can be up to {max} characters. It is now {n} characters.', 'contact.consentMissing': 'You need to agree to the collection and use of personal information to send an inquiry.',
    'foot.license': 'MIT License', 'foot.support': 'Support on Ko-fi',
  },
  ko: {
    'nav.how': '사용 방법', 'nav.features': '기능', 'nav.bench': '벤치마크', 'nav.privacy': '개인정보처리방침',
    'cta.add': 'Chrome에 추가', 'cta.addFree': 'Chrome에 무료로 추가', copy: '복사', copied: '복사됨',
    'hero.eyebrow': 'Claude Code, Codex, Antigravity 등 다양한 에이전트를 연결하세요',
    'hero.title': '내 AI 에이전트가,<br>내 크롬에서',
    'hero.sub': 'Nabitab은 에이전트가 이미 로그인된 내 크롬을 쓰게 합니다. 에이전트는 자기 창에서 일하고, 정지 버튼은 언제나 손 닿는 곳에 있습니다.',
    'hero.note': 'Windows 10/11 · macOS(베타) · 무료 오픈소스(MIT)', 'shell.mac': '터미널',
    'show.prev': '이전',
    'show.next': '다음',
    'cmp.title': '도구별 기능 비교',
    'cmp.sub': '직접 측정한 결과(2026-12-15)와 각 도구의 공개 문서를 기준으로 했습니다.',
    'cmp.legend': '✓ 지원 · △ 별도 모드로 가능(Playwright MCP 확장 모드는 내 크롬에 붙을 수 있음) · ✕ 미지원 · ? 공개 문서로 확인 못 함',
    'cmp.d1': '크롬 확장 + 로컬 호스트',
    'cmp.d2': 'AI 브라우저',
    'cmp.d3': '브라우저 CLI',
    'cmp.r1': '모든 에이전트와 연결(Claude Code, Codex 등)',
    'cmp.r2': '크롬 로그인을 실시간 그대로 사용',
    'cmp.r3': '새 브라우저 없이 내 크롬과 확장 그대로',
    'cmp.r4': '평소 브라우저로 사용 가능',
    'cmp.r5': '자동화 흔적 0개(sannysoft)',
    'cmp.r6': '봇 차단 사이트 5곳 모두 통과',
    'cmp.r7': 'CAPTCHA 자동 감지',
    'cmp.r8': '사용자에게 넘기고 다시 받아 오기',
    'cmp.r9': 'SNS 계정 보호(동작 간격 자동 조절)',
    'cmp.r10': '가장 작은 기본 스냅샷(토큰 절약)',
    'cmp.r11': '내장 스크래핑(글, 목록, 무한 스크롤)',
    'film.title': '25초면 어떻게 일하는지 보입니다.', 'film.play': '데모 영상 재생',
    'film.note': '가상의 가게 앱에서 실제 에이전트가 일하는 화면을 녹화했습니다. 커서와 창 배치는 합성했고, 기다리는 구간은 빠르게 돌렸습니다. 목소리와 음악은 AI로 만들었습니다.',
    'how.title': '세 단계면 됩니다. 그다음엔 말만 하세요.',
    'how.1t': '확장 추가', 'how.1d': '크롬 웹스토어에서 Nabitab을 설치합니다. 지금 쓰는 크롬 프로필에서 그대로 작동합니다.',
    'how.2t': '한 줄 붙여넣기', 'how.2d': '{shell}에 <code>{cmd}</code>를 붙여 넣으세요. 도우미를 설치하고 크롬과 내 컴퓨터, AI 에이전트를 연결합니다.',
    'how.3t': '에이전트에게 요청', 'how.3d': '"오늘 온 지메일 안 읽은 메일을 요약해 줘." 에이전트가 내 계정으로 로그인된 자기 창을 엽니다.',
    'demo.title': '언제든 보이고, 언제든 멈출 수 있습니다.',
    'demo.sub': '에이전트는 빛나는 테두리가 있는 자기 창에서 일합니다. 내 화면과 포커스는 그대로입니다. 정지를 누르면 돌려줄 때까지 그 창은 내 것입니다.',
    'demo.hint': '창 안의 Stop을 눌러 보세요.', 'demo.yourTabs': '내 탭', 'demo.agentTab': '에이전트 창',
    'demo.to': '받는 사람', 'demo.subject': '제목', 'demo.send': '보내기', 'demo.sent': '보냄',
    'demo.inUse': 'Nabitab 에이전트 사용 중', 'demo.stop': 'Stop', 'demo.user': '사용자가 조작 중', 'demo.back': '에이전트에게 돌려주기',
    'demo.typeTo': 'team@example.com', 'demo.typeSubj': '주간 보고', 'demo.typeBody': '팀 여러분,\n이번 주 지표를 첨부합니다. 가입자가 18% 늘었습니다.',
    'feat.title': '실제로 쓰는 브라우저를 위해 만들었습니다.',
    'feat.1t': '내 로그인 그대로', 'feat.1d': '지메일, 인스타그램, X, 회사 도구까지. 새 브라우저도, 다시 로그인할 필요도 없습니다.',
    'feat.2t': '에이전트 전용 창', 'feat.2d': '에이전트는 자기 창에서 일하고 포커스를 뺏지 않습니다. 허용하면 내 탭도 앞으로 가져오지 않고 읽을 수 있습니다.',
    'feat.3t': '언제든 정지', 'feat.3d': '클릭 한 번으로 창을 넘겨받습니다. 돌려줄 때까지 에이전트는 읽기만 할 수 있습니다.',
    'feat.4t': '모든 MCP 에이전트', 'feat.4d': 'Claude Code, Codex, Gemini CLI, Antigravity, OpenCode, Cursor, VS Code를 클릭 한 번으로 연결합니다.',
    'feat.5t': '우클릭으로 페이지 전달', 'feat.5d': '보고 있는 페이지, 글, 링크, 이미지를 에이전트에게 보냅니다. 그 밖의 것은 에이전트가 볼 수 없습니다.',
    'feat.7t': '사이드 패널 채팅', 'feat.7d': 'Alt+Shift+N이나 우클릭으로 페이지 옆에 채팅을 엽니다. 내 컴퓨터의 Claude Code나 Codex를 내 로그인 그대로 써서 API 키가 필요 없습니다.',
    'feat.8t': '누르기 전에 물어보기', 'feat.8d': '결제·구매 같은 금전 관련 동작과 삭제 같은 되돌릴 수 없는 동작은 누르기 전에 에이전트 창이 허용할지 묻습니다. 전부 허용하거나 민감한 동작을 아예 막을 수도 있습니다. 차단한 사이트는 열지도 읽지도 못합니다.',
    'feat.9t': '여러 에이전트를 동시에', 'feat.9d': '에이전트 세션마다 창이 따로 열려서 서로의 탭을 건드리지 않습니다.',
    'feat.6t': '내 컴퓨터 안에서만', 'feat.6d': '확장에는 서버도, 분석 도구도 없습니다. 데이터는 크롬에서 내 컴퓨터의 에이전트로만 갑니다.',
    'bench.title': '더 빠르고, 끝까지 해냅니다.', 'bench.sub': '에이전트가 도구마다 실제 웹 작업 20개를 처음부터 끝까지 수행했습니다.',
    'bench.s1': '작업 완수율', 'bench.s2': '작업당 평균 시간', 'bench.s3': '작업당 평균 비용',
    'bench.mem': '크롬을 켜 둔 PC에서 페이지 하나를 열 때 추가 메모리',
    'bench.memNote': 'Nabitab 값은 페이지와 호스트만이고, 다른 도구 값에는 페이지에 더해 새로 띄운 브라우저 전체가 들어 있습니다. Nabitab은 켜 둔 크롬에 창 하나만 더합니다(확장이 많은 프로필에서는 약 240~280MB). 다른 도구는 브라우저를 하나 더 띄웁니다. 크롬 대신 ego lite나 Aside를 주 브라우저로 쓴다면 페이지 하나는 비슷합니다(ego lite 약 210MB). Windows 11에서 측정했습니다.',
    'bench.c1': '작업 완수율 <em>높을수록 좋음</em>', 'bench.c2': '작업당 평균 시간 <em>짧을수록 좋음</em>', 'bench.c3': '작업당 평균 비용 <em>낮을수록 좋음</em>',
    'bench.cmpNote': 'Claude 에이전트가 도구마다 실제 웹 작업 20개를 3번씩 수행했습니다. 폼, iframe, 대화상자, 업로드, 봇 차단 사이트, 로그인된 X·인스타그램·Gmail이 포함됩니다. ego lite는 일부 명령을 막던 권한 설정을 고친 뒤 2026-12-21에 다시 쟀습니다(그날 Nabitab은 100%, 10.1초, $0.0020). 나머지는 2026-12-20의 같은 회차 값입니다.',
    'agents.title': '지금 쓰는 에이전트와 함께 작동합니다',
    'install.title': '에이전트에게 내 크롬을 맡기세요.', 'install.soon': '크롬 웹스토어 등록 심사가 진행 중입니다. 그 전에는 GitHub에서 설치할 수 있습니다.',
    'os.agent': '프롬프트', 'install.agentCode': 'AI 에이전트에게 붙여 넣을 설치 프롬프트', 'install.promptNote': '터미널의 Claude Code, Codex, Gemini CLI 등 명령을 실행할 수 있는 에이전트에 붙여 넣으세요.',
    'cta.gh': 'GitHub에서 설치', 'cta.ghFree': 'GitHub에서 무료로 설치',
    'contact.title': '문의 보내기', 'contact.lead': 'Nabitab에 관한 질문, 버그 제보, 제안 모두 좋습니다. 정리가 덜 됐어도 괜찮습니다. 답장은 메일로 드립니다.', 'contact.email': '답장받을 이메일', 'contact.message': '문의 내용', 'contact.hint': '사용 중인 OS와 에이전트, 겪은 일을 적어 주시면 답이 빨라집니다.', 'contact.counter': '{length} / {max}자', 'contact.consent': '[필수] 문의 답변을 위한 개인정보 수집·이용에 동의합니다.', 'contact.more': '내용 보기', 'contact.itemsK': '수집 항목: ', 'contact.itemsV': '이메일 주소, 문의 내용, 도배 방지를 위한 접속 IP의 해시값', 'contact.purposeK': '이용 목적: ', 'contact.purposeV': '문의 확인과 답변', 'contact.keepK': '보관 기간: ', 'contact.keepV': '목적을 이룬 뒤 지체 없이 파기합니다. 소비자 불만·분쟁 처리에 관한 기록은 전자상거래법에 따라 3년간 보관 후 파기합니다.', 'contact.decline': '동의하지 않으실 수 있으나, 이 경우 문의 폼을 쓸 수 없습니다. 문의는 Nabitab을 만든 셋업(SET-UP)이 처리합니다. 자세한 내용은 <a href="https://set-up.cloud/privacy" target="_blank" rel="noopener">개인정보 처리방침</a>을 확인해 주세요.', 'contact.submit': '문의 보내기', 'contact.sending': '보내는 중…', 'contact.sent': '문의를 보냈습니다. 적어 주신 메일로 답장드리겠습니다.', 'contact.check': '입력한 내용을 확인해 주세요.', 'contact.kept': '{error} 적은 내용은 그대로 남아 있습니다.', 'contact.failed': '문의를 보내지 못했습니다. 잠시 뒤 다시 보내 주세요.', 'contact.offline': '문의를 보내지 못했습니다. 인터넷 연결을 확인한 뒤 다시 보내 주세요. 적은 내용은 그대로 남아 있습니다.', 'contact.emailInvalid': '이메일 주소 형식을 확인해 주세요. 예: name@example.com', 'contact.emailEmpty': '답장받을 이메일 주소를 적어 주세요.', 'contact.short': '문의 내용을 {min}자 이상 적어 주세요.', 'contact.long': '문의 내용은 {max}자까지 보낼 수 있습니다. 지금 {n}자입니다.', 'contact.consentMissing': '개인정보 수집·이용에 동의해야 문의를 보낼 수 있습니다.',
    'foot.license': 'MIT 라이선스', 'foot.support': 'Ko-fi로 후원하기',
  },
  ja: {
    'nav.how': '使い方', 'nav.features': '機能', 'nav.bench': 'ベンチマーク', 'nav.privacy': 'プライバシー',
    'cta.add': 'Chrome に追加', 'cta.addFree': 'Chrome に無料で追加', copy: 'コピー', copied: 'コピー済み',
    'hero.eyebrow': 'Claude Code、Codex、Antigravity など、さまざまなエージェントを接続しましょう',
    'hero.title': 'あなたの AI エージェントを、<br>あなたの Chrome で',
    'hero.sub': 'Nabitab は、ログイン済みの Chrome をエージェントが使えるようにします。エージェントは専用ウィンドウで動き、停止ボタンはいつでも手の届く所にあります。',
    'hero.note': 'Windows 10/11 · macOS(ベータ)· 無料のオープンソース(MIT)', 'shell.mac': 'ターミナル',
    'show.prev': '前へ',
    'show.next': '次へ',
    'cmp.title': 'ツールごとの機能比較',
    'cmp.sub': '実測(2026-12-15)と各ツールの公開ドキュメントに基づきます。',
    'cmp.legend': '✓ 対応 · △ 別モードで可能(Playwright MCP の拡張機能モードは手元の Chrome に接続できます) · ✕ 非対応 · ? 公開ドキュメントで確認できず',
    'cmp.d1': 'Chrome 拡張機能 + ローカルホスト',
    'cmp.d2': 'AI ブラウザ',
    'cmp.d3': 'ブラウザ CLI',
    'cmp.r1': 'どのエージェントでも使える(Claude Code、Codex など)',
    'cmp.r2': 'Chrome のログインをそのまま使う',
    'cmp.r3': '新しいブラウザ不要: いつもの Chrome と拡張機能',
    'cmp.r4': '普段使いのブラウザとして使える',
    'cmp.r5': '自動化フラグ 0 件(sannysoft)',
    'cmp.r6': 'ボット対策サイト 5 つすべて通過',
    'cmp.r7': 'CAPTCHA の自動検出',
    'cmp.r8': 'ユーザーに渡して取り戻す',
    'cmp.r9': 'SNS アカウント保護(操作間隔の自動調整)',
    'cmp.r10': '最小の標準スナップショット(トークン節約)',
    'cmp.r11': '組み込みスクレイピング(テキスト、リスト、無限スクロール)',
    'film.title': '25秒でわかる、働く様子。', 'film.play': 'デモ動画を再生',
    'film.note': '架空のショップアプリで、実際のエージェントが作業する画面を録画しました。カーソルとウィンドウの配置は合成で、待ち時間は早送りしています。音声と音楽は AI で作成しました。',
    'how.title': '3 ステップで準備完了。あとは頼むだけ。',
    'how.1t': '拡張機能を追加', 'how.1d': 'Chrome ウェブストアから Nabitab をインストールします。いつもの Chrome プロファイルでそのまま動きます。',
    'how.2t': '1 行を貼り付ける', 'how.2d': '{shell} に <code>{cmd}</code> を貼り付けてください。ヘルパーをインストールし、Chrome とパソコン、AI エージェントをつなぎます。',
    'how.3t': 'エージェントに頼む', 'how.3d': '「今日の Gmail の未読メールを要約して」。エージェントがあなたとしてログインした専用ウィンドウを開きます。',
    'demo.title': 'いつでも見えて、いつでも止められる。',
    'demo.sub': 'エージェントは光る枠のある専用ウィンドウで作業します。あなたの画面とフォーカスはそのままです。Stop を押せば、返すまでそのウィンドウはあなたのものです。',
    'demo.hint': 'ウィンドウ内の Stop を押してみてください。', 'demo.yourTabs': 'あなたのタブ', 'demo.agentTab': 'エージェントのウィンドウ',
    'demo.to': '宛先', 'demo.subject': '件名', 'demo.send': '送信', 'demo.sent': '送信済み',
    'demo.inUse': 'Nabitab エージェント使用中', 'demo.stop': 'Stop', 'demo.user': 'ユーザーが操作中', 'demo.back': 'エージェントに戻す',
    'demo.typeTo': 'team@example.com', 'demo.typeSubj': '週次レポート', 'demo.typeBody': 'チームの皆さん\n今週の数値を添付します。登録者は 18% 増えました。',
    'feat.title': '実際に使っているブラウザのために。',
    'feat.1t': 'いつものログインのまま', 'feat.1d': 'Gmail、Instagram、X、社内ツールまで。新しいブラウザも再ログインも不要です。',
    'feat.2t': '専用ウィンドウ', 'feat.2d': 'エージェントは専用ウィンドウで作業し、フォーカスを奪いません。許可すれば、あなたのタブも前面に出さずに読み取れます。',
    'feat.3t': 'いつでも停止', 'feat.3d': 'ワンクリックでウィンドウを取り戻せます。返すまでエージェントは読むことしかできません。',
    'feat.4t': 'あらゆる MCP エージェント', 'feat.4d': 'Claude Code、Codex、Gemini CLI、Antigravity、OpenCode、Cursor、VS Code にワンクリックで接続できます。',
    'feat.5t': '右クリックでページを送る', 'feat.5d': '見ているページ、テキスト、リンク、画像をエージェントに渡せます。それ以外はエージェントから見えません。',
    'feat.7t': 'サイドパネルでチャット', 'feat.7d': 'Alt+Shift+N か右クリックで、ページの横にチャットを開きます。パソコンの Claude Code や Codex を自分のログインのまま使うので、API キーは不要です。',
    'feat.8t': '押す前に確認', 'feat.8d': '決済・購入などの金銭に関わる操作と、削除などの取り消せない操作は、押す前にエージェントのウィンドウが許可するか確認します。すべて許可したり、重要な操作をまったく行えないようにしたりもできます。ブロックしたサイトは開くことも読むこともできません。',
    'feat.9t': '複数のエージェントを同時に', 'feat.9d': 'エージェントのセッションごとに別のウィンドウを使うので、互いのタブに触れません。',
    'feat.6t': 'ローカルだけで完結', 'feat.6d': '拡張機能にはサーバーも分析ツールもありません。データは Chrome からパソコン上のエージェントにだけ届きます。',
    'bench.title': 'より速く、最後までやり遂げる。', 'bench.sub': 'エージェントが各ツールで実際の Web タスク 20 件を最後まで実行しました。',
    'bench.s1': 'タスク完了率', 'bench.s2': 'タスクあたりの平均時間', 'bench.s3': 'タスクあたりの平均コスト',
    'bench.mem': 'Chrome 起動中の PC でページを 1 つ開くときの追加メモリ',
    'bench.memNote': 'Nabitab の値はページとホストだけで、ほかのツールの値にはページに加えて新しく起動したブラウザ全体が含まれます。Nabitab は起動中の Chrome にウィンドウを 1 つ足すだけです(拡張機能が多いプロファイルでは約 240〜280 MB)。ほかのツールはブラウザをもう 1 つ起動します。Chrome の代わりに ego lite や Aside をメインのブラウザにしている場合、ページ 1 つ分はほぼ同じです(ego lite は約 210 MB)。Windows 11 で測定しました。',
    'bench.c1': 'タスク完了率 <em>高いほど良い</em>', 'bench.c2': 'タスクあたりの平均時間 <em>短いほど良い</em>', 'bench.c3': 'タスクあたりの平均コスト <em>低いほど良い</em>',
    'bench.cmpNote': 'Claude エージェントが各ツールで実際の Web タスク 20 件を 3 回ずつ実行しました。フォーム、iframe、ダイアログ、アップロード、ボット対策のあるサイト、ログイン済みの X・Instagram・Gmail を含みます。 ego lite は、一部のコマンドを妨げていた権限設定を直したうえで 2026-12-21 に測り直しました(その日の Nabitab は 100%、10.1 秒、$0.0020)。ほかは 2026-12-20 の同じ回の値です。',
    'agents.title': 'いつものエージェントで動きます',
    'install.title': 'エージェントにあなたの Chrome を。', 'install.soon': 'Chrome ウェブストアの審査中です。それまでは GitHub からインストールできます。',
    'os.agent': 'プロンプト', 'install.agentCode': 'AI エージェントに貼り付けるインストール用プロンプト', 'install.promptNote': 'ターミナルの Claude Code、Codex、Gemini CLI など、コマンドを実行できるエージェントに貼り付けてください。',
    'cta.gh': 'GitHub からインストール', 'cta.ghFree': 'GitHub から無料でインストール',
    'contact.title': 'お問い合わせを送る', 'contact.lead': 'Nabitab についての質問、不具合の報告、ご提案など、なんでもお送りください。まとまっていなくても大丈夫です。返信はメールでお送りします。', 'contact.email': '返信先のメールアドレス', 'contact.message': 'お問い合わせ内容', 'contact.hint': 'お使いの OS とエージェント、起きたことを書いていただくと、返信が早くなります。', 'contact.counter': '{length} / {max}文字', 'contact.consent': '［必須］お問い合わせへの回答のための個人情報の収集・利用に同意します。', 'contact.more': '詳細を見る', 'contact.itemsK': '収集項目：', 'contact.itemsV': 'メールアドレス、お問い合わせ内容、連続投稿防止のための接続IPのハッシュ値', 'contact.purposeK': '利用目的：', 'contact.purposeV': 'お問い合わせの確認と回答', 'contact.keepK': '保管期間：', 'contact.keepV': '目的を達成した後、遅滞なく破棄します。消費者の苦情・紛争処理に関する記録は、電子商取引等における消費者保護に関する法律に基づき3年間保管した後に破棄します。', 'contact.decline': '同意しないこともできますが、その場合はお問い合わせフォームをご利用いただけません。お問い合わせは Nabitab を開発した SET-UP が対応します。詳しくは<a href="https://set-up.cloud/privacy" target="_blank" rel="noopener">プライバシーポリシー</a>をご確認ください。', 'contact.submit': 'お問い合わせを送信', 'contact.sending': '送信中…', 'contact.sent': 'お問い合わせを送信しました。ご入力いただいたメールアドレスに返信いたします。', 'contact.check': '入力内容をご確認ください。', 'contact.kept': '{error}入力した内容はそのまま残っています。', 'contact.failed': 'お問い合わせを送信できませんでした。しばらくしてから再度お送りください。', 'contact.offline': 'お問い合わせを送信できませんでした。インターネット接続を確認してから再度お送りください。入力した内容はそのまま残っています。', 'contact.emailInvalid': 'メールアドレスの形式をご確認ください。例：name@example.com', 'contact.emailEmpty': '返信を受け取るメールアドレスを入力してください。', 'contact.short': 'お問い合わせ内容を{min}文字以上入力してください。', 'contact.long': 'お問い合わせ内容は{max}文字まで送信できます。現在{n}文字です。', 'contact.consentMissing': 'お問い合わせを送信するには、個人情報の収集・利用への同意が必要です。',
    'foot.license': 'MIT ライセンス', 'foot.support': 'Ko-fi で支援する',
  },
  zh: {
    'nav.how': '使用方法', 'nav.features': '功能', 'nav.bench': '基准测试', 'nav.privacy': '隐私政策',
    'cta.add': '添加到 Chrome', 'cta.addFree': '免费添加到 Chrome', copy: '复制', copied: '已复制',
    'hero.eyebrow': '连接 Claude Code、Codex、Antigravity 等各种代理',
    'hero.title': '你的 AI 代理，<br>就在你自己的 Chrome 里',
    'hero.sub': 'Nabitab 让代理使用你已经登录的 Chrome。代理在自己的窗口里工作，停止按钮始终触手可及。',
    'hero.note': 'Windows 10/11 · macOS(测试版)· 免费开源(MIT)', 'shell.mac': '终端',
    'show.prev': '上一个',
    'show.next': '下一个',
    'cmp.title': '各工具功能对比',
    'cmp.sub': '依据我们的实测(2026-12-15)和各工具的公开文档。',
    'cmp.legend': '✓ 支持 · △ 需另外模式(Playwright MCP 扩展模式可连接你的 Chrome) · ✕ 不支持 · ? 公开文档中未确认',
    'cmp.d1': 'Chrome 扩展 + 本地宿主',
    'cmp.d2': 'AI 浏览器',
    'cmp.d3': '浏览器 CLI',
    'cmp.r1': '适配任何代理(Claude Code、Codex 等)',
    'cmp.r2': '直接使用 Chrome 中的实时登录状态',
    'cmp.r3': '无需新浏览器:就用你的 Chrome 和扩展',
    'cmp.r4': '可作为日常浏览器使用',
    'cmp.r5': '零自动化痕迹(sannysoft)',
    'cmp.r6': '通过全部 5 个反机器人网站',
    'cmp.r7': '自动检测 CAPTCHA',
    'cmp.r8': '交给用户并收回控制',
    'cmp.r9': '社交账号保护(自动控制操作间隔)',
    'cmp.r10': '默认快照最小(更省 token)',
    'cmp.r11': '内置抓取(文本、列表、无限滚动)',
    'film.title': '25 秒看懂它如何工作。', 'film.play': '播放演示视频',
    'film.note': '录制的是真实代理在虚构商店应用中的操作。光标和窗口布局为合成，等待时间已加速。配音和音乐由 AI 生成。',
    'how.title': '三步即可，然后只管开口。',
    'how.1t': '添加扩展', 'how.1d': '从 Chrome 应用商店安装 Nabitab。它就在你现在使用的 Chrome 配置文件中运行。',
    'how.2t': '粘贴一行命令', 'how.2d': '把 <code>{cmd}</code> 粘贴到{shell}中运行。它会安装助手程序，并把 Chrome 与你的电脑和 AI 代理连接起来。',
    'how.3t': '告诉你的代理', 'how.3d': '"总结一下我 Gmail 里今天的未读邮件。"代理会打开以你的身份登录的专属窗口。',
    'demo.title': '随时看得见，随时停得下。',
    'demo.sub': '代理在带有发光边框的专属窗口中工作，你的画面和焦点不受影响。按下停止后，在你交还之前，这个窗口归你。',
    'demo.hint': '试试按下窗口里的 Stop。', 'demo.yourTabs': '你的标签页', 'demo.agentTab': '代理窗口',
    'demo.to': '收件人', 'demo.subject': '主题', 'demo.send': '发送', 'demo.sent': '已发送',
    'demo.inUse': 'Nabitab 代理使用中', 'demo.stop': 'Stop', 'demo.user': '用户操作中', 'demo.back': '交还给代理',
    'demo.typeTo': 'team@example.com', 'demo.typeSubj': '周报', 'demo.typeBody': '各位好，\n附上本周数据，注册用户增长了 18%。',
    'feat.title': '为你真正使用的浏览器打造。',
    'feat.1t': '沿用你的登录', 'feat.1d': 'Gmail、Instagram、X、公司工具都可以。无需新浏览器，也无需重新登录。',
    'feat.2t': '专属窗口', 'feat.2d': '代理在自己的窗口中工作，不会抢走焦点。经你允许后，也能在不切到前台的情况下读取你的标签页。',
    'feat.3t': '随时停止', 'feat.3d': '一键收回窗口。在你交还之前，代理只能读取。',
    'feat.4t': '任何 MCP 代理', 'feat.4d': '一键连接 Claude Code、Codex、Gemini CLI、Antigravity、OpenCode、Cursor 和 VS Code。',
    'feat.5t': '右键发送页面', 'feat.5d': '把正在看的页面、文字、链接或图片发给代理。除此之外，代理什么也看不到。',
    'feat.7t': '侧边栏聊天', 'feat.7d': '按 Alt+Shift+N 或右键，在页面旁打开聊天。直接用你电脑上已登录的 Claude Code 或 Codex，不需要 API 密钥。',
    'feat.8t': '操作前先询问', 'feat.8d': '付款、购买等涉及资金的操作,以及删除等无法撤销的操作,代理点击之前会先在代理窗口中请你允许或拒绝。你也可以全部允许,或完全禁止敏感操作。被屏蔽的网站无法打开或读取。',
    'feat.9t': '多个代理同时工作', 'feat.9d': '每个代理会话都有自己的窗口，互不干扰彼此的标签页。',
    'feat.6t': '只在本地', 'feat.6d': '扩展没有服务器，也没有统计分析。数据只从 Chrome 流向你电脑上的代理。',
    'bench.title': '更快，而且能把事做完。', 'bench.sub': '代理用每个工具从头到尾完成了 20 个真实的网页任务。',
    'bench.s1': '任务完成率', 'bench.s2': '每个任务的平均用时', 'bench.s3': '每个任务的平均成本',
    'bench.mem': '已打开 Chrome 时打开一个页面的额外内存',
    'bench.memNote': 'Nabitab 的数值只包括页面和宿主程序，其他工具的数值还包括它们新启动的整个浏览器。Nabitab 只在你已打开的 Chrome 里多开一个窗口(扩展很多的配置文件中约 240~280 MB)。其他工具要再启动一个浏览器。如果你用 ego lite 或 Aside 代替 Chrome 作为主浏览器，多开一个页面的内存差不多(ego lite 约 210 MB)。在 Windows 11 上测得。',
    'bench.c1': '任务完成率 <em>越高越好</em>', 'bench.c2': '每个任务的平均用时 <em>越短越好</em>', 'bench.c3': '每个任务的平均成本 <em>越低越好</em>',
    'bench.cmpNote': 'Claude 代理用每个工具把 20 个真实网页任务各执行 3 次，包括表单、iframe、对话框、上传、有机器人防护的网站，以及已登录的 X、Instagram 和 Gmail。 ego lite 在修正了阻止其部分命令的权限设置后，于 2026-12-21 重新测量(当天 Nabitab 为 100%、10.1 秒、$0.0020)。其余数据来自 2026-12-20 的同一轮测试。',
    'agents.title': '支持你正在使用的代理',
    'install.title': '把你的 Chrome 交给代理。', 'install.soon': 'Chrome 应用商店上架审核中。在此之前可以从 GitHub 安装。',
    'os.agent': '提示词', 'install.agentCode': '粘贴给 AI 代理的安装提示词', 'install.promptNote': '粘贴给终端里的 Claude Code、Codex、Gemini CLI 等能运行命令的代理。',
    'cta.gh': '从 GitHub 安装', 'cta.ghFree': '从 GitHub 免费安装',
    'contact.title': '发送咨询', 'contact.lead': '关于 Nabitab 的问题、错误反馈或建议都欢迎发来。还没整理好也没关系。我们会通过邮件回复。', 'contact.email': '接收回复的邮箱', 'contact.message': '咨询内容', 'contact.hint': '写明您使用的操作系统、代理以及遇到的情况，我们能更快回复。', 'contact.counter': '{length} / {max} 字', 'contact.consent': '[必填] 我同意为答复咨询而收集和使用个人信息。', 'contact.more': '查看详情', 'contact.itemsK': '收集项目：', 'contact.itemsV': '邮箱地址、咨询内容，以及用于防止刷屏的访问 IP 哈希值', 'contact.purposeK': '使用目的：', 'contact.purposeV': '确认并答复咨询', 'contact.keepK': '保存期限：', 'contact.keepV': '目的达成后立即销毁。有关消费者投诉和纠纷处理的记录，依据《电子商务等消费者保护法》保存 3 年后销毁。', 'contact.decline': '您可以不同意，但这样将无法使用咨询表单。咨询由 Nabitab 的开发者 SET-UP 处理。详情请查看<a href="https://set-up.cloud/privacy" target="_blank" rel="noopener">隐私政策</a>。', 'contact.submit': '发送咨询', 'contact.sending': '发送中…', 'contact.sent': '咨询已发送。我们会回复到您填写的邮箱。', 'contact.check': '请检查您填写的内容。', 'contact.kept': '{error}您填写的内容仍会保留。', 'contact.failed': '咨询未能发送。请稍后再试。', 'contact.offline': '咨询未能发送。请检查网络连接后重试。您填写的内容仍会保留。', 'contact.emailInvalid': '请检查邮箱地址格式。例如：name@example.com', 'contact.emailEmpty': '请填写用于接收回复的邮箱地址。', 'contact.short': '咨询内容请至少填写 {min} 个字。', 'contact.long': '咨询内容最多可发送 {max} 个字，当前为 {n} 个字。', 'contact.consentMissing': '需同意收集和使用个人信息后才能发送咨询。',
    'foot.license': 'MIT 许可证', 'foot.support': '在 Ko-fi 上赞助',
  },
};

// ── 웹스토어·npm 준비 전: 설치 버튼과 명령을 GitHub 안내로 바꿉니다(번역 적용 전에 키를 바꿉니다) ──
if (!STORE_URL) {
  document.querySelectorAll('.store-link').forEach((a) => {
    a.href = REPO_INSTALL_URL; a.target = '_blank'; a.rel = 'noopener';
    a.querySelectorAll('[data-i18n]').forEach((el) => { el.dataset.i18n = { 'cta.add': 'cta.gh', 'cta.addFree': 'cta.ghFree' }[el.dataset.i18n] || el.dataset.i18n; });
    if (a.dataset.i18n === 'cta.add') a.dataset.i18n = 'cta.gh';
  });
}

// ── 언어 ──
const langSel = document.querySelector('.lang');
// /ko·/ja·/zh 주소는 언어별 판입니다(검색 결과에 그 언어 제목이 나오도록 따로 둔 주소). 그 밖에는 저장한 언어, 없으면 브라우저 언어를 씁니다.
const pathLang = location.pathname.match(/^\/(ko|ja|zh)\/?$/)?.[1] || null;
let lang = pathLang || localStorage.getItem('lang') || ({ ko: 'ko', ja: 'ja', zh: 'zh' }[navigator.language.slice(0, 2)] || 'en');
// 검색 결과와 탭에 보이는 제목·설명입니다. 영어는 index.html과 같아야 합니다. 여기나 번역을 고치면 build-lang.mjs로 언어별 페이지를 다시 만드십시오.
const metaDesc = document.querySelector('meta[name="description"]');
const HEAD = { en: { title: 'Nabitab — The best browser-use tool for AI agents', desc: 'Nabitab lets AI agents like Claude Code, Codex and Gemini CLI use the Chrome you\'re already signed in to, in their own window, with a Stop button always in reach.' },
  ko: { title: 'Nabitab(나비탭) — 최고의 AI 에이전트 브라우저 유즈 도구', desc: 'Claude Code, Codex, Gemini CLI 같은 AI 에이전트가 이미 로그인된 내 크롬을 전용 창에서 그대로 씁니다. 정지 버튼으로 언제든 멈출 수 있습니다.' },
  ja: { title: 'Nabitab — AI エージェント向けの最高のブラウザ操作ツール', desc: 'Claude Code、Codex、Gemini CLI などの AI エージェントが、ログイン済みの自分の Chrome を専用ウィンドウでそのまま使えます。停止ボタンでいつでも止められます。' },
  zh: { title: 'Nabitab — 最好的 AI 代理浏览器操控工具', desc: '让 Claude Code、Codex、Gemini CLI 等 AI 代理在专用窗口中直接使用你已登录的 Chrome，随时可以用停止按钮中断。' } };
// 설치는 기본으로 에이전트에게 맡기는 프롬프트를 보여 줍니다(프롬프트에 두 운영체제 명령이 다 있어 에이전트가 고릅니다).
// 스위치로 Windows·macOS 명령을 직접 고를 수도 있습니다. 설명 문구의 명령은 접속한 기기 기준입니다.
const CMD = { win: 'irm https://nabitab.set-up.cloud/install.ps1 | iex', mac: 'curl -fsSL https://nabitab.set-up.cloud/install.sh | sh' };
const deviceOs = /Mac/i.test(navigator.platform || navigator.userAgent) ? 'mac' : 'win';
let os = 'agent';
const cmdOs = () => (os === 'agent' ? deviceOs : os);
const t = (k) => (I18N[lang][k] ?? I18N.en[k] ?? k).replace('{cmd}', CMD[cmdOs()]).replace('{shell}', cmdOs() === 'mac' ? (I18N[lang]['shell.mac'] ?? 'Terminal') : 'PowerShell');
function applyOs() {
  const agent = os === 'agent';
  document.querySelectorAll('.install-cmd').forEach((b) => { b.dataset.copy = agent ? AGENT_INSTALL_PROMPT : CMD[os]; b.querySelector('code').textContent = agent ? t('install.agentCode') : CMD[os]; b.classList.toggle('is-prompt', agent); });
  document.querySelectorAll('.os-switch button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.os === os)));
  document.querySelectorAll('.prompt-note').forEach((el) => { el.hidden = !agent; });
}
document.querySelectorAll('.os-switch button').forEach((b) => b.addEventListener('click', () => {
  os = b.dataset.os; applyOs();
  document.querySelectorAll('[data-i18n="how.2d"]').forEach((el) => { el.innerHTML = t('how.2d'); });
}));
function applyLang() {
  document.documentElement.lang = lang === 'zh' ? 'zh-CN' : lang;
  const head = HEAD[lang] || HEAD.en;
  document.title = head.title;
  if (metaDesc) metaDesc.content = head.desc;
  document.querySelectorAll('[data-i18n]').forEach((el) => { el.innerHTML = t(el.dataset.i18n); });
  document.querySelectorAll('[data-blur]').forEach(blurText);
  // 언어마다 따로 찍은 화면 이미지(패널 스크린샷)로 바꿉니다.
  document.querySelectorAll('[data-lang-src]').forEach((img) => { img.src = img.dataset.langSrc.replace('{lang}', lang); });
  document.querySelectorAll('[data-i18n-title]').forEach((el) => { el.title = t(el.dataset.i18nTitle); el.setAttribute('aria-label', el.title); });
  if (langSel) langSel.value = lang;
  applyOs();
  demo?.relabel();
  window.nbShow?.relabel();
  window.nbCmp?.();
}
langSel?.addEventListener('change', () => { lang = langSel.value; localStorage.setItem('lang', lang); applyLang(); });

// ── 제목 흐림 효과 ──
// React Bits의 Blur Text(https://reactbits.dev/text-animations/blur-text)를 React 없이 옮겼습니다.
// 단어마다 흐리고 투명하게 위에서 시작해, 0.2초 간격으로 차례로 또렷해집니다. 화면에 들어올 때 한 번 재생합니다.
const blurIO = new IntersectionObserver((es) => es.forEach((e) => {
  if (!e.isIntersecting) return;
  e.target.dataset.seen = '1'; e.target.classList.add('bt-in'); blurIO.unobserve(e.target);
}), { threshold: 0.1 });
function blurText(el) {
  let i = 0;
  el.innerHTML = el.innerHTML.split(/(<br\s*\/?>)/i).map((part) => /^<br/i.test(part) ? part
    : part.split(/(\s+)/).map((w) => (!w || /^\s+$/.test(w)) ? w : `<span class="bt" style="--i:${i++}">${w}</span>`).join('')).join('');
  el.classList.remove('bt-in');
  // 언어를 바꿔 다시 쓸 때는 이미 본 제목이므로 바로 다시 재생합니다.
  if (el.dataset.seen) requestAnimationFrame(() => el.classList.add('bt-in')); else blurIO.observe(el);
}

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
  el.querySelectorAll?.('.track i').forEach((i) => { i.style.width = (i.dataset.w / (+i.closest('[data-max]')?.dataset.max || 1100) * 100) + '%'; });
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

// ── 문의 보내기: set-up.cloud의 문의 양식과 같은 규칙·문구로, 같은 API(/api/inquiry, vercel.json에서 set-up.cloud로 전달)에 보냅니다.
// 문의 내용 앞에 [Nabitab]을 붙여 어느 사이트에서 왔는지 알 수 있게 합니다. website 칸은 사람에게 보이지 않는 스팸 방지용입니다.
(function contact() {
  const form = document.getElementById('ask');
  if (!form) return;
  const MIN = 10, MAX = 3000, PREFIX = '[Nabitab] ';
  const el = (id) => document.getElementById(id);
  const fields = { email: el('ask-email'), message: el('ask-message'), consent: el('ask-consent') };
  const status = el('ask-status'), count = el('ask-count'), send = form.querySelector('.ask-send');
  const fill = (k, v) => t(k).replace(/\{(\w+)\}/g, (_, n) => v[n] ?? '');
  const showCount = () => { const n = fields.message.value.trim().length; count.textContent = fill('contact.counter', { length: n, max: MAX }); count.dataset.over = n > MAX; };
  const setErrors = (errs) => {
    for (const k of Object.keys(fields)) {
      const box = el('ask-' + k + '-err'), msg = errs[k];
      box.hidden = !msg; box.textContent = msg || '';
      fields[k].toggleAttribute('aria-invalid', !!msg);
    }
    const first = Object.keys(fields).find((k) => errs[k]);
    if (first) { status.textContent = t('contact.check'); fields[first].focus(); }
  };
  fields.message.addEventListener('input', showCount);
  langSel?.addEventListener('change', showCount);
  showCount();
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (form.getAttribute('aria-busy') === 'true') return;
    const data = { email: fields.email.value.trim(), message: fields.message.value.trim(), privacyAgreed: fields.consent.checked, website: el('ask-website').value };
    const errs = {};
    if (!data.email) errs.email = t('contact.emailEmpty');
    else if (fields.email.validity.typeMismatch) errs.email = t('contact.emailInvalid');
    if (data.message.length < MIN) errs.message = fill('contact.short', { min: MIN });
    else if (data.message.length > MAX) errs.message = fill('contact.long', { max: MAX, n: data.message.length });
    if (!data.privacyAgreed) errs.consent = t('contact.consentMissing');
    status.textContent = ''; status.classList.remove('ok');
    setErrors(errs);
    if (Object.keys(errs).length) return;
    form.setAttribute('aria-busy', 'true'); send.textContent = t('contact.sending');
    try {
      const res = await fetch('/api/inquiry', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...data, message: PREFIX + data.message, lang }) });
      const j = await res.json().catch(() => ({}));
      if (res.ok && j.ok) { form.reset(); showCount(); status.textContent = t('contact.sent'); status.classList.add('ok'); return; }
      if (j.field && fields[j.field]) setErrors({ [j.field]: j.error });
      else status.textContent = fill('contact.kept', { error: j.error || t('contact.failed') });
    } catch { status.textContent = t('contact.offline'); }
    finally { form.setAttribute('aria-busy', 'false'); send.textContent = t('contact.submit'); }
  });
})();

// ── 워드마크: 글자가 무작위 기호에서 왼쪽부터 차례로 해독됩니다. 처음 한 번과 마우스를 올릴 때 재생합니다 ──
(function wordmark() {
  const el = document.getElementById('wordmark');
  if (!el || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const word = el.textContent, pool = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghkmnpqrstuvwxyz0123456789', pick = () => pool[Math.floor(Math.random() * pool.length)];
  let timer = 0;
  const play = () => {
    clearInterval(timer);
    let frame = 0;
    timer = setInterval(() => {
      const done = Math.floor(frame / 3);
      el.textContent = [...word].map((c, i) => (i < done ? c : pick())).join('');
      if (done >= word.length) { el.textContent = word; clearInterval(timer); }
      frame++;
    }, 45);
  };
  (document.fonts ? document.fonts.ready : Promise.resolve()).then(() => setTimeout(play, 300));
  el.addEventListener('mouseenter', play);
})();

// ── 나비: 네온 글자로 된 나비입니다(neon.js). WebGL2를 못 쓰면 아이콘을 글자로 다시 그린 멈춘 그림을 보여 줍니다 ──
(function butterfly() {
  const cv = document.getElementById('butterfly');
  if (!cv) return;
  if (window.neonGlyphs && document.createElement('canvas').getContext('webgl2')) {
    cv.parentElement.classList.add('neon');
    neonGlyphs(cv.parentElement, {
      density: 0, maskDensity: 0.7, maskBoost: 0.6, cellSize: innerWidth < 640 ? 8 : 13,
      colors: ['#a6f3fa', '#6fd6f7', '#5aaef0', '#3a86ff', '#7fb2ff', '#ea6fe0'],
    });
    return;
  }
  const g = cv.getContext('2d'), RAMP = ' .:-=+*#%@', BODY_X = 0.55, BODY_Y = 0.52, N = 96;
  const img = new Image();
  img.src = '/img/icon-512.png';
  img.onload = draw;
  addEventListener('resize', draw);

  function draw() {
    if (!img.complete) return;
    const dpr = Math.min(2, devicePixelRatio || 1), W = cv.clientWidth, H = cv.clientHeight;
    cv.width = W * dpr; cv.height = H * dpr;
    const scale = Math.min(W * 0.5, H * 0.8) * 0.62;
    const c = document.createElement('canvas');
    c.width = N; c.height = N;
    const s = c.getContext('2d'); s.drawImage(img, 40, 40, 432, 432, 0, 0, N, N);
    const px = s.getImageData(0, 0, N, N).data;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.font = `700 ${Math.max(7, scale / 40)}px ui-monospace, Consolas, monospace`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = (y * N + x) * 4, v = (px[i] + px[i + 1] + px[i + 2]) / 765;
      if (v < 0.14) continue;
      g.fillStyle = `rgba(${(170 + 85 * v) | 0},${(212 + 43 * v) | 0},255,${Math.min(1, v * 1.3)})`;
      g.fillText(RAMP[Math.min(RAMP.length - 1, Math.floor(v * RAMP.length))], W / 2 + (x / N - BODY_X) * 2 * scale, H * 0.5 + (y / N - BODY_Y) * 2 * scale);
    }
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

// ── 기능 슬라이드: 카드 한 장과 그 내용에 맞는 화면이 함께 넘어갑니다. 위의 칩, 화살표, 스와이프, 키보드 ←→로 넘깁니다 ──
(function show() {
  const box = document.querySelector('[data-show]');
  if (!box) return;
  const track = box.querySelector('.show-track'), slides = [...track.children], tabs = box.querySelector('.show-tabs'), count = box.querySelector('.show-count');
  let cur = 0, raf = 0;
  const mark = () => {
    count.textContent = `${cur + 1} / ${slides.length}`;
    tabs.querySelectorAll('.show-tab').forEach((b, i) => { b.classList.toggle('on', i === cur); b.setAttribute('aria-selected', i === cur); });
    const on = tabs.children[cur];
    if (on && tabs.scrollWidth > tabs.clientWidth) tabs.scrollTo({ left: on.offsetLeft - (tabs.clientWidth - on.offsetWidth) / 2, behavior: 'smooth' });
  };
  const go = (i) => { cur = (i + slides.length) % slides.length; track.scrollTo({ left: cur * track.clientWidth, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); mark(); };
  track.addEventListener('scroll', () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { const i = Math.round(track.scrollLeft / track.clientWidth); if (i !== cur) { cur = i; mark(); } }); });
  box.querySelectorAll('.show-btn').forEach((b) => b.addEventListener('click', () => go(cur + Number(b.dataset.dir))));
  tabs.addEventListener('click', (e) => { const b = e.target.closest('.show-tab'); if (b) go(Number(b.dataset.i)); });
  track.addEventListener('keydown', (e) => { if (e.key === 'ArrowRight') { e.preventDefault(); go(cur + 1); } if (e.key === 'ArrowLeft') { e.preventDefault(); go(cur - 1); } });
  addEventListener('resize', () => track.scrollTo({ left: cur * track.clientWidth }));
  window.nbShow = { relabel() { tabs.innerHTML = slides.map((s, i) => `<button type="button" role="tab" class="show-tab" data-i="${i}">${s.querySelector('h3').textContent}</button>`).join(''); mark(); } };
})();

// ── 기능 비교표(벤치마크 보고서의 기능 비교와 같은 내용): 1 지원, 2 별도 모드로 가능, 0 미지원, null 확인 못 함 ──
(function cmp() {
  const table = document.querySelector('.cmp-table');
  if (!table) return;
  const TOOLS = [['Nabitab', '/img/icon-128.png', 'cmp.d1'], ['ego lite', '/logos/tools/ego-lite.svg', 'cmp.d2'], ['Aside', '/logos/tools/aside.png', 'cmp.d2'], ['Playwright CLI', '/logos/tools/playwright.svg', 'cmp.d3'], ['agent-browser', '/logos/tools/agent-browser.png', 'cmp.d3']];
  const V = [[1, 1, 1, 1, 1], [1, 0, 0, 2, 0], [1, 0, 0, 2, 0], [1, 1, 1, 0, 0], [1, 1, 1, 0, 0], [1, 1, 1, 0, 0], [1, null, null, 0, 0], [1, 1, null, 0, 0], [1, 0, null, 0, 0], [1, 0, 0, 0, 0], [1, null, null, 0, 0]];
  const cell = (v) => (v === 1 ? '<span class="cmp-ck">✓</span>' : v === 2 ? '<span class="cmp-part">△</span>' : v === 0 ? '<span class="cmp-x">✕</span>' : '<span class="cmp-no">?</span>');
  window.nbCmp = () => {
    table.innerHTML = `<thead><tr><th></th>${TOOLS.map(([n, img, d], i) => `<th class="${i ? '' : 'me'}"><img src="${img}" alt="">${n}<small>${t(d)}</small></th>`).join('')}</tr></thead><tbody>${V.map((row, r) => `<tr><th>${t('cmp.r' + (r + 1))}</th>${row.map((v, i) => `<td class="${i ? '' : 'me'}">${cell(v)}</td>`).join('')}</tr>`).join('')}</tbody>`;
  };
})();

// ── 반짝임: 구역 뒤의 흐린 네온 글자 별빛과 작은 네온 나비. 화면 밖에서는 neon.js가 스스로 멈춥니다. 모바일·움직임 줄이기에서는 그리지 않습니다 ──
(function sparkles() {
  if (!window.neonGlyphs || innerWidth < 720 || matchMedia('(prefers-reduced-motion: reduce)').matches || !document.createElement('canvas').getContext('webgl2')) return;
  const colors = ['#a6f3fa', '#6fd6f7', '#5aaef0', '#3a86ff', '#7fb2ff', '#ea6fe0'];
  document.querySelectorAll('.sparkle').forEach((el) => neonGlyphs(el, { density: 0.05, maskDensity: 0, maskBoost: 0, cellSize: 15, speed: 0.08, intro: false, mouseInteraction: false, burstOnClick: false, colors }));
  document.querySelectorAll('.mini-fly').forEach((el) => neonGlyphs(el, { density: 0, maskDensity: 0.75, maskBoost: 0.7, cellSize: 6, burstOnClick: false, colors }));
})();

applyLang();

// ── 데모 영상: 가운데 재생 버튼으로 시작하고, 끝나면 표지로 돌아갑니다 ──
const film = document.getElementById('film');
if (film) {
  const play = document.querySelector('.film-play');
  const idle = (on) => { film.controls = !on; play.hidden = !on; };
  play.addEventListener('click', () => film.play());
  film.addEventListener('play', () => idle(false));
  film.addEventListener('ended', () => { film.load(); idle(true); });
  idle(true);
}
