// 에이전트 창 표시: 에이전트 작업 공간의 탭에만 넣습니다(확장의 격리 월드에서 실행되어 페이지 스크립트와 섞이지 않습니다).
// - 창 테두리와 상태 표시로 에이전트가 이 창을 쓰고 있음을 알리고, Stop·Resume 버튼으로 사용자가 제어를 가져가거나 돌려줍니다.
// - 승인이 필요한 동작(보내기·게시·결제 등)은 허용·거부 버튼을 보여 주고 사용자의 답을 기다립니다.
(() => {
  const prev = globalThis.__nabitabUi;
  if (prev) {
    if (!prev.host.isConnected) document.documentElement.append(prev.host);
    return;
  }
  const TEXT = {
    en: { idle: 'Nabitab agent', busy: 'Nabitab agent is working', owned: 'You are in control', stop: 'Stop', resume: 'Resume agent', ask: 'Agent wants to click', allow: 'Allow', deny: 'Deny' },
    ko: { idle: 'Nabitab 에이전트', busy: 'Nabitab 에이전트 작업 중', owned: '사용자가 조작 중', stop: '정지', resume: '에이전트에게 돌려주기', ask: '에이전트가 누르려고 합니다', allow: '허용', deny: '거부' },
    ja: { idle: 'Nabitab エージェント', busy: 'Nabitab エージェント作業中', owned: 'ユーザーが操作中', stop: '停止', resume: 'エージェントに戻す', ask: 'エージェントがクリックしようとしています', allow: '許可', deny: '拒否' },
    zh: { idle: 'Nabitab 代理', busy: 'Nabitab 代理工作中', owned: '由你控制', stop: '停止', resume: '交还代理', ask: '代理想要点击', allow: '允许', deny: '拒绝' },
  };
  const host = document.createElement('nabitab-ui');
  host.style.cssText = 'all: initial; position: fixed; inset: 0; z-index: 2147483647; pointer-events: none; display: block;';
  const root = host.attachShadow({ mode: 'closed' });
  root.innerHTML = `<style>
    /* 간접 조명: 테두리 선 대신 창 가장자리에서 안쪽으로 번지는 빛을 여러 겹 겹칩니다. */
    .frame { position: fixed; inset: 0; opacity: .55; transition: opacity .4s;
      box-shadow: inset 0 0 0 1px rgba(120,170,255,.35), inset 0 0 22px 2px rgba(64,140,255,.55),
                  inset 0 0 70px 10px rgba(110,110,255,.28), inset 0 0 160px 30px rgba(150,90,255,.12); }
    .noglow .frame { display: none; }
    .busy .frame { animation: breathe 2.4s ease-in-out infinite; }
    .owned .frame { opacity: .35; filter: grayscale(1); animation: none; }
    .asking .frame { opacity: 1; animation: none; box-shadow: inset 0 0 0 1px rgba(255,190,90,.5), inset 0 0 24px 2px rgba(255,170,60,.55), inset 0 0 90px 12px rgba(255,140,60,.2); }
    @keyframes breathe { 0%, 100% { opacity: .6; } 50% { opacity: 1; } }
    .box { position: fixed; left: 50%; bottom: 14px; transform: translateX(-50%); display: flex; flex-direction: column; align-items: center; gap: 8px; }
    .top .box { bottom: auto; top: 14px; flex-direction: column-reverse; }
    .pill, .ask { display: flex; align-items: center; gap: 10px; padding: 7px 8px 7px 14px; border-radius: 999px;
      background: rgba(18,22,28,.92); color: #f2f4f7; pointer-events: auto; user-select: none;
      font: 600 13px/1.2 'Segoe UI', system-ui, sans-serif; box-shadow: 0 6px 24px rgba(0,0,0,.28); }
    .busy .pill { pointer-events: none; }
    .ask { display: none; border-radius: 16px; padding: 10px 10px 10px 14px; max-width: min(560px, 90vw); }
    .asking .ask { display: flex; }
    .what { color: #ffcf8a; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 280px; }
    .dot { width: 8px; height: 8px; border-radius: 50%; background: #2f7cf6; flex: none; }
    .busy .dot { animation: pulse .8s ease-in-out infinite; }
    .owned .dot { background: #9aa3ad; }
    @keyframes pulse { 50% { opacity: .3; } }
    button { all: unset; cursor: pointer; padding: 6px 12px; border-radius: 999px; background: #e5484d; color: #fff; font: 600 12px/1 'Segoe UI', system-ui, sans-serif; white-space: nowrap; }
    .owned .pill button { background: #2f7cf6; }
    .allow { background: #fff; color: #111; }
    .deny { background: rgba(255,255,255,.14); }
    button:hover { filter: brightness(1.1); }
  </style><div class="wrap"><div class="frame"></div><div class="box">
    <div class="ask"><span class="q"></span><span class="what"></span><button class="allow"></button><button class="deny"></button></div>
    <div class="pill"><span class="dot"></span><span class="label"></span><button class="toggle"></button></div>
  </div></div>`;
  const $ = (s) => root.querySelector(s);
  const wrap = $('.wrap');
  let state = { busy: false, owned: false, hidden: false, approval: null, glow: true, pillPos: 'bottom', lang: 'en' };

  function render() {
    const t = TEXT[state.lang] || TEXT.en;
    host.style.display = state.hidden ? 'none' : 'block';
    wrap.classList.toggle('busy', state.busy && !state.owned);
    wrap.classList.toggle('owned', !!state.owned);
    wrap.classList.toggle('asking', !!state.approval);
    wrap.classList.toggle('noglow', !state.glow);
    wrap.classList.toggle('top', state.pillPos === 'top');
    $('.label').textContent = state.owned ? t.owned : state.busy ? t.busy : t.idle;
    $('.toggle').textContent = state.owned ? t.resume : t.stop;
    $('.q').textContent = t.ask;
    $('.what').textContent = state.approval || '';
    $('.what').title = state.approval || '';
    $('.allow').textContent = t.allow;
    $('.deny').textContent = t.deny;
  }

  const send = (what) => chrome.runtime.sendMessage({ nabitabUi: what }).catch(() => {});
  const on = (sel, what) => $(sel).addEventListener('click', (e) => {
    e.stopPropagation();
    send(typeof what === 'function' ? what() : what);
  });
  on('.toggle', () => (state.owned ? 'resume' : 'stop'));
  on('.allow', 'allow');
  on('.deny', 'deny');
  chrome.runtime.onMessage.addListener((m, _sender, reply) => {
    if (!m || !m.nabitabUi) return;
    state = { ...state, ...m.nabitabUi };
    render();
    if (!('hidden' in m.nabitabUi)) return void reply(true);
    // 숨김은 다음 화면에 반영된 뒤에 답해야 스크린샷에 표시가 찍히지 않습니다. 가려진 창은 화면을 그리지 않으므로 오래 기다리지 않습니다.
    requestAnimationFrame(() => reply(true));
    setTimeout(() => reply(true), 100);
    return true;
  });
  render();
  document.documentElement.append(host);
  globalThis.__nabitabUi = { host };
})();
