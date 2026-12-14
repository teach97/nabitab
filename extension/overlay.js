// 에이전트 창 표시: 에이전트 작업 공간의 탭에만 넣습니다(확장의 격리 월드에서 실행되어 페이지 스크립트와 섞이지 않습니다).
// - 창 테두리와 상태 표시로 에이전트가 이 창을 쓰고 있음을 알리고, Stop·Resume 버튼으로 사용자가 제어를 가져가거나 돌려줍니다.
// - 에이전트 명령이 실행 중이 아닐 때 들어온 실제 클릭·키 입력은 사용자가 직접 조작한 것으로 보고 알립니다.
(() => {
  const prev = globalThis.__tabhandUi;
  if (prev) {
    if (!prev.host.isConnected) document.documentElement.append(prev.host);
    return;
  }
  const host = document.createElement('tabhand-ui');
  host.style.cssText = 'all: initial; position: fixed; inset: 0; z-index: 2147483647; pointer-events: none; display: block;';
  const root = host.attachShadow({ mode: 'closed' });
  root.innerHTML = `<style>
    /* 간접 조명: 테두리 선 대신 창 가장자리에서 안쪽으로 번지는 빛을 여러 겹 겹칩니다. */
    .frame { position: fixed; inset: 0; opacity: .55; transition: opacity .4s;
      box-shadow: inset 0 0 0 1px rgba(120,170,255,.35), inset 0 0 22px 2px rgba(64,140,255,.55),
                  inset 0 0 70px 10px rgba(110,110,255,.28), inset 0 0 160px 30px rgba(150,90,255,.12); }
    .busy .frame { animation: breathe 2.4s ease-in-out infinite; }
    .owned .frame { opacity: .35; filter: grayscale(1); animation: none; }
    @keyframes breathe { 0%, 100% { opacity: .6; } 50% { opacity: 1; } }
    .pill { position: fixed; left: 50%; bottom: 14px; transform: translateX(-50%); display: flex; align-items: center; gap: 10px;
      padding: 7px 8px 7px 14px; border-radius: 999px; background: rgba(18,22,28,.92); color: #f2f4f7; pointer-events: auto;
      font: 600 13px/1 'Segoe UI', system-ui, sans-serif; box-shadow: 0 6px 24px rgba(0,0,0,.28); user-select: none; }
    .busy .pill { pointer-events: none; }
    .dot { width: 8px; height: 8px; border-radius: 50%; background: #2f7cf6; }
    .busy .dot { animation: pulse .8s ease-in-out infinite; }
    .owned .dot { background: #9aa3ad; }
    @keyframes pulse { 50% { opacity: .3; } }
    button { all: unset; cursor: pointer; padding: 6px 12px; border-radius: 999px; background: #e5484d; color: #fff; font: 600 12px/1 'Segoe UI', system-ui, sans-serif; }
    .owned button { background: #2f7cf6; }
    button:hover { filter: brightness(1.1); }
  </style><div class="wrap"><div class="frame"></div><div class="pill"><span class="dot"></span><span class="label"></span><button></button></div></div>`;
  const wrap = root.querySelector('.wrap');
  const label = root.querySelector('.label');
  const button = root.querySelector('button');
  let state = { busy: false, owned: false, hidden: false };

  function render() {
    host.style.display = state.hidden ? 'none' : 'block';
    wrap.classList.toggle('busy', state.busy && !state.owned);
    wrap.classList.toggle('owned', !!state.owned);
    label.textContent = state.owned ? 'You are in control' : state.busy ? 'Tabhand agent is working' : 'Tabhand agent';
    button.textContent = state.owned ? 'Resume agent' : 'Stop';
  }

  const send = (what) => chrome.runtime.sendMessage({ tabhandUi: what }).catch(() => {});
  button.addEventListener('click', (e) => {
    e.stopPropagation();
    send(state.owned ? 'resume' : 'stop');
  });
  // 에이전트 명령이 실행 중일 때 들어오는 입력은 Tabhand가 보낸 것이므로 세지 않습니다.
  for (const type of ['pointerdown', 'keydown']) {
    addEventListener(type, (e) => {
      if (!e.isTrusted || state.busy || state.owned || e.composedPath().includes(host)) return;
      send('input');
    }, true);
  }
  chrome.runtime.onMessage.addListener((m, _sender, reply) => {
    if (!m || !m.tabhandUi) return;
    state = { ...state, ...m.tabhandUi };
    render();
    if (!('hidden' in m.tabhandUi)) return void reply(true);
    // 숨김은 다음 화면에 반영된 뒤에 답해야 스크린샷에 표시가 찍히지 않습니다. 가려진 창은 화면을 그리지 않으므로 오래 기다리지 않습니다.
    requestAnimationFrame(() => reply(true));
    setTimeout(() => reply(true), 100);
    return true;
  });
  render();
  document.documentElement.append(host);
  globalThis.__tabhandUi = { host };
})();
