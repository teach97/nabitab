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
    en: { use: 'Nabitab agent in use', idle: 'Nabitab agent standing by', done: 'Nabitab agent is done', owned: 'You are in control', stop: 'Stop', resume: 'Resume agent', end: 'Disconnect Nabitab from this window. To reconnect, send a page to the agent from the right-click menu.', ask: 'Agent wants to click', askReclaim: 'Agent wants to take the window back', askSettings: 'Agent wants to open Nabitab settings', allow: 'Allow', deny: 'Deny', drag: 'Drag to move · double-click to reset' },
    ko: { use: 'Nabitab 에이전트 사용 중', idle: 'Nabitab 에이전트 대기 중', done: 'Nabitab 에이전트 작업 끝남', owned: '사용자가 조작 중', stop: '정지', resume: '에이전트에게 돌려주기', end: '이 창에서 Nabitab 연결을 끊습니다. 다시 연결하려면 우클릭 메뉴로 에이전트에게 전달하십시오.', ask: '에이전트가 누르려고 합니다', askReclaim: '에이전트가 창을 돌려받으려고 합니다', askSettings: '에이전트가 Nabitab 설정을 열려고 합니다', allow: '허용', deny: '거부', drag: '끌어서 옮기기 · 두 번 눌러 제자리' },
    ja: { use: 'Nabitab エージェント使用中', idle: 'Nabitab エージェント待機中', done: 'Nabitab エージェント作業完了', owned: 'ユーザーが操作中', stop: '停止', resume: 'エージェントに戻す', end: 'このウィンドウの Nabitab 接続を切ります。再接続するには右クリックメニューからエージェントに送ってください。', ask: 'エージェントがクリックしようとしています', askReclaim: 'エージェントがウィンドウを戻してほしいと求めています', askSettings: 'エージェントが Nabitab の設定を開こうとしています', allow: '許可', deny: '拒否', drag: 'ドラッグで移動 · ダブルクリックで元に戻す' },
    zh: { use: 'Nabitab 代理使用中', idle: 'Nabitab 代理待命中', done: 'Nabitab 代理已完成', owned: '由你控制', stop: '停止', resume: '交还代理', end: '断开此窗口的 Nabitab 连接。要重新连接，请用右键菜单发送给代理。', ask: '代理想要点击', askReclaim: '代理想要取回窗口', askSettings: '代理想要打开 Nabitab 设置', allow: '允许', deny: '拒绝', drag: '拖动以移动 · 双击复位' },
  };
  // 확장을 다시 불러오거나 업데이트하면 예전 스크립트가 넣은 표시가 페이지에 남습니다. 새 표시와 겹치지 않도록 먼저 지웁니다.
  for (const old of document.querySelectorAll('nabitab-ui')) old.remove();
  const host = document.createElement('nabitab-ui');
  host.style.cssText = 'all: initial; position: fixed; inset: 0; z-index: 2147483647; pointer-events: none; display: block;';
  const root = host.attachShadow({ mode: 'closed' });
  root.innerHTML = `<style>
    /* 간접 조명: 테두리 선 대신 창 가장자리에서 안쪽으로 번지는 빛을 여러 겹 겹칩니다. */
    .frame { position: fixed; inset: 0; opacity: .55; transition: opacity .4s;
      box-shadow: inset 0 0 0 1px rgba(120,170,255,.35), inset 0 0 22px 2px rgba(64,140,255,.55),
                  inset 0 0 70px 10px rgba(110,110,255,.28), inset 0 0 160px 30px rgba(150,90,255,.12); }
    .noglow .frame { display: none; }
    .working .frame { animation: breathe 2.4s ease-in-out infinite; }
    .owned .frame { opacity: .35; filter: grayscale(1); animation: none; }
    .asking .frame { opacity: 1; animation: none; box-shadow: inset 0 0 0 1px rgba(255,190,90,.5), inset 0 0 24px 2px rgba(255,170,60,.55), inset 0 0 90px 12px rgba(255,140,60,.2); }
    @keyframes breathe { 0%, 100% { opacity: .6; } 50% { opacity: 1; } }
    /* 끌어서 옮긴 거리(--dx, --dy)만큼 기본 위치(아래·위 가운데)에서 떨어뜨립니다. */
    .box { position: fixed; left: 50%; bottom: 56px; transform: translate(calc(-50% + var(--dx, 0px)), var(--dy, 0px)); display: flex; flex-direction: column; align-items: center; gap: 8px; }
    .top .box { bottom: auto; top: 14px; flex-direction: column-reverse; }
    /* 툴바 패널과 같은 반투명 유리: 뒤 페이지가 흐리게 비칩니다. */
    .pill, .ask { display: flex; align-items: center; gap: 10px; padding: 7px 8px 7px 12px; border-radius: 999px;
      background: rgba(32,34,39,.58); color: #f2f4f7; pointer-events: auto; user-select: none;
      backdrop-filter: blur(28px) saturate(1.5); border: .5px solid rgba(255,255,255,.16);
      font: 600 13px/1.2 'Segoe UI', system-ui, sans-serif; box-shadow: 0 12px 36px rgba(0,0,0,.3), inset 0 .5px 0 rgba(255,255,255,.12); }
    /* 일본어·중국어는 그 언어의 시스템 글꼴을 씁니다(Segoe UI에는 가나·한자가 없어 글자마다 다른 글꼴로 대체됩니다). */
    .wrap[lang|=ja] .pill, .wrap[lang|=ja] .ask, .wrap[lang|=ja] button { font-family: 'Yu Gothic UI', Meiryo, 'Hiragino Sans', sans-serif; }
    .wrap[lang|=zh] .pill, .wrap[lang|=zh] .ask, .wrap[lang|=zh] button { font-family: 'Microsoft YaHei UI', 'Microsoft YaHei', 'PingFang SC', sans-serif; }
    /* 상태 표시의 테두리 빛(Specular): 캔버스는 표시보다 사방 24px 크게 깔고, 글자와 버튼은 그 위에 둡니다. */
    .pill { position: relative; isolation: isolate; cursor: grab; }
    .dragging .pill { cursor: grabbing; }
    .pill > :not(canvas) { position: relative; z-index: 2; }
    .rim { position: absolute; inset: -24px; width: calc(100% + 48px); height: calc(100% + 48px); z-index: 1; pointer-events: none; }
    .input .pill { pointer-events: none; }
    .ask { display: none; border-radius: 16px; padding: 10px 10px 10px 14px; max-width: min(560px, 90vw); }
    .asking .ask { display: flex; }
    .what { color: #ffcf8a; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 280px; }
    .label { white-space: nowrap; }
    /* 나비 아이콘: 일하는 동안 날갯짓하고, 사용자가 멈추면 색이 빠지고 멈춥니다. */
    .fly { width: 20px; height: 20px; flex: none; display: inline-flex; transform-origin: 46% 58%; transition: filter .3s, opacity .3s; }
    .fly canvas { width: 100%; height: 100%; }
    .working .fly { animation: flap 2.4s infinite; }
    .owned .fly { filter: grayscale(1) brightness(.85); opacity: .7; animation: none; }
    .owned .rim { filter: grayscale(1); opacity: .6; }
    /* 실제 나비처럼: 날개를 빠르게 내리치고(접힘) 천천히 펴며 살짝 떠오르기를 두 번 한 뒤, 날개를 편 채 잠깐 미끄러지듯 납니다. */
    @keyframes flap {
      0%   { transform: translateY(0) rotate(-3deg) scaleX(1); animation-timing-function: cubic-bezier(.5, 0, .9, .6); }
      8%   { transform: translateY(.8px) rotate(-1deg) scaleX(.38); animation-timing-function: cubic-bezier(.2, .5, .4, 1); }
      22%  { transform: translateY(-1.6px) rotate(2deg) scaleX(1); animation-timing-function: cubic-bezier(.5, 0, .9, .6); }
      30%  { transform: translateY(-.6px) rotate(0) scaleX(.42); animation-timing-function: cubic-bezier(.2, .5, .4, 1); }
      46%  { transform: translateY(-2.2px) rotate(3deg) scaleX(1); animation-timing-function: ease-in-out; }
      75%  { transform: translateY(-.8px) rotate(-1deg) scaleX(.93); animation-timing-function: ease-in-out; }
      100% { transform: translateY(0) rotate(-3deg) scaleX(1); }
    }
    @media (prefers-reduced-motion: reduce) { .working .fly { animation: none; } }
    button { all: unset; cursor: pointer; padding: 6px 12px; border-radius: 999px; background: #e5484d; color: #fff; font: 600 12px/1 'Segoe UI', system-ui, sans-serif; white-space: nowrap; }
    /* Stop 버튼 글로우: 붉은 빛이 은은하게 번집니다. */
    .toggle { box-shadow: 0 0 10px 1px rgba(229,72,77,.55), 0 0 22px 4px rgba(229,72,77,.22), inset 0 .5px 0 rgba(255,255,255,.35); transition: box-shadow .25s, filter .15s; }
    .toggle:hover { box-shadow: 0 0 14px 2px rgba(229,72,77,.75), 0 0 30px 8px rgba(229,72,77,.32), inset 0 .5px 0 rgba(255,255,255,.4); }
    .owned .pill button { background: rgba(255,255,255,.9); color: #111; box-shadow: 0 0 12px 1px rgba(255,255,255,.28); }
    /* 닫기(×)는 사용자가 조작 중일 때만 보입니다. */
    .pill .end { display: none; padding: 6px 9px; }
    .owned .pill .end { display: inline-block; background: rgba(255,255,255,.14); color: #f2f4f7; box-shadow: none; }
    .allow { background: #fff; color: #111; }
    .deny { background: rgba(255,255,255,.14); }
    button:hover { filter: brightness(1.1); }
  </style><div class="wrap"><div class="frame"></div><div class="box">
    <div class="ask"><span class="q"></span><span class="what"></span><button class="allow"></button><button class="deny"></button></div>
    <div class="pill"><span class="fly"><canvas width="40" height="40"></canvas></span><span class="label"></span><button class="toggle"></button><button class="end">✕</button></div>
  </div></div>`;
  const $ = (s) => root.querySelector(s);
  const wrap = $('.wrap');
  const rim = specular($('.pill'));
  let state = { approvalKind: 'click', busy: false, input: false, owned: false, done: false, hidden: false, approval: null, glow: true, pillPos: 'bottom', lang: 'en' };
  // busy는 명령 하나가 도는 동안만 켜지므로 명령 사이마다 꺼집니다. 글자·빛·숨쉬기 표시가 명령마다 바뀌어 깜빡이지 않도록,
  // 화면에는 마지막 명령이 끝나고 3초가 지날 때까지 "작업 중"으로 보여 줍니다. 클릭 통과(.input)는 마우스 명령 동안만입니다.
  const LINGER = 3000;
  let workingUntil = 0, lingerTimer = 0, wasBusy = false;
  // 글자는 에이전트가 명령 사이에 생각하는 동안 바뀌지 않도록, 마지막 명령 뒤 30초가 지나야 "대기 중"으로 바꿉니다.
  const ACTIVE_MS = 30000;
  let activeUntil = 0, activeTimer = 0;

  function render() {
    const t = TEXT[state.lang] || TEXT.en;
    const busy = state.busy && !state.owned;
    if (wasBusy && !busy) {
      workingUntil = Date.now() + LINGER;
      clearTimeout(lingerTimer);
      lingerTimer = setTimeout(render, LINGER + 20);
      activeUntil = Date.now() + ACTIVE_MS;
      clearTimeout(activeTimer);
      activeTimer = setTimeout(render, ACTIVE_MS + 20);
    }
    wasBusy = busy;
    // 새로 열린 페이지의 표시는 직전 명령을 모르므로, 작업 공간이 마지막으로 쓰인 시각(usedAt)으로 "사용 중"을 이어 갑니다.
    if (!busy && state.usedAt != null && state.usedAt + ACTIVE_MS > activeUntil) {
      activeUntil = state.usedAt + ACTIVE_MS;
      clearTimeout(activeTimer);
      activeTimer = setTimeout(render, Math.max(0, activeUntil - Date.now()) + 20);
    }
    const working = busy || (!state.owned && Date.now() < workingUntil);
    wrap.lang = state.lang;
    wrap.classList.toggle('input', !!state.input && !state.owned);
    wrap.classList.toggle('working', working);
    wrap.classList.toggle('owned', !!state.owned);
    wrap.classList.toggle('asking', !!state.approval);
    wrap.classList.toggle('noglow', !state.glow);
    wrap.classList.toggle('top', state.pillPos === 'top');
    const active = busy || Date.now() < activeUntil;
    // "명령이 끝나면 바로 연결 끊기"를 켰으면 에이전트가 쉬는 동안 표시와 빛을 숨깁니다. 다음 명령이 오면 다시 나타납니다.
    const shown = !state.hidden && (active || !state.hideIdle || !!state.owned || !!state.approval);
    host.style.display = shown ? 'block' : 'none';
    $('.label').textContent = state.owned ? t.owned : state.done ? t.done : active ? t.use : t.idle;
    $('.toggle').textContent = state.owned ? t.resume : t.stop;
    $('.end').title = t.end;
    $('.end').setAttribute('aria-label', t.end);
    const kind = state.approvalKind;
    $('.q').textContent = kind === 'reclaim' ? t.askReclaim : kind === 'settings' ? t.askSettings : t.ask;
    $('.what').textContent = kind === 'click' ? state.approval || '' : '';
    $('.what').title = kind === 'click' ? state.approval || '' : '';
    $('.allow').textContent = t.allow;
    $('.deny').textContent = t.deny;
    $('.pill').title = t.drag;
    rim?.set(working, shown);
  }

  // 확장을 다시 불러오거나 업데이트하면 이 페이지에 남은 예전 스크립트의 chrome API 호출이 'Extension context invalidated'를
  // 동기적으로 던집니다(.catch로는 못 잡음). 그때는 조용히 무시합니다.
  const ext = (call) => { try { call()?.catch?.(() => {}); } catch {} };
  const send = (what) => ext(() => chrome.runtime.sendMessage({ nabitabUi: what }));
  const on = (sel, what) => $(sel).addEventListener('click', (e) => {
    e.stopPropagation();
    send(typeof what === 'function' ? what() : what);
  });
  on('.toggle', () => (state.owned ? 'resume' : 'stop'));
  $('.toggle').addEventListener('pointerdown', () => rim?.press());
  on('.allow', 'allow');
  on('.end', 'end');
  drawIcon($('.fly canvas'));
  draggable($('.box'), $('.pill'));
  on('.deny', 'deny');
  chrome.runtime.onMessage.addListener((m, _sender, reply) => {
    if (!m || !m.nabitabUi) return;
    state = { ...state, ...m.nabitabUi };
    // since는 보낸 순간의 경과 시간이므로, 나중에 다시 그릴 때도 맞도록 받은 즉시 시각으로 바꿉니다.
    if (m.nabitabUi.since != null) state.usedAt = Date.now() - m.nabitabUi.since;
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

  // ---- 나비 아이콘: 확장 파일을 사이트에 열어 두지 않도록(web_accessible_resources 없음) 아이콘을 이 파일에 넣고,
  // 페이지의 CSP와 상관없도록 이미지 주소 대신 캔버스에 그립니다.
  function drawIcon(canvas) {
    const bytes = Uint8Array.from(atob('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'), (c) => c.charCodeAt(0));
    const paint = () => createImageBitmap(new Blob([bytes], { type: 'image/png' })).then((img) => canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height), () => {});
    // 그래픽 드라이버가 재설정되면 그린 그림이 지워지므로 다시 그립니다.
    canvas.addEventListener('contextrestored', paint);
    paint();
  }

  // ---- 상태 표시 끌어서 옮기기: 위치는 모든 에이전트 탭이 함께 쓰며(chrome.storage), 두 번 누르면 제자리로 돌아갑니다 ----
  function draggable(box, handle) {
    let pos = { x: 0, y: 0 };
    const apply = () => {
      box.style.setProperty('--dx', `${pos.x}px`);
      box.style.setProperty('--dy', `${pos.y}px`);
      // 창 밖으로 나가지 않게 붙잡습니다.
      const r = box.getBoundingClientRect();
      const fx = r.left < 4 ? 4 - r.left : r.right > innerWidth - 4 ? innerWidth - 4 - r.right : 0;
      const fy = r.top < 4 ? 4 - r.top : r.bottom > innerHeight - 4 ? innerHeight - 4 - r.bottom : 0;
      if (fx || fy) {
        pos = { x: pos.x + fx, y: pos.y + fy };
        box.style.setProperty('--dx', `${pos.x}px`);
        box.style.setProperty('--dy', `${pos.y}px`);
      }
    };
    const store = chrome.storage?.local;
    store?.get('pillDrag').then((v) => { if (v.pillDrag) { pos = v.pillDrag; apply(); } }, () => {});
    chrome.storage?.onChanged.addListener((c, area) => { if (area === 'local' && 'pillDrag' in c) { pos = c.pillDrag.newValue || { x: 0, y: 0 }; apply(); } });
    addEventListener('resize', apply);
    handle.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || e.target.closest('button')) return;
      e.preventDefault();
      const sx = e.clientX, sy = e.clientY, start = pos;
      let moved = false;
      // 끄는 도중에 에이전트의 마우스 명령이 오면 상태 표시가 클릭을 통과시키므로, 움직임은 창 전체에서 받습니다.
      const move = (ev) => {
        const dx = ev.clientX - sx, dy = ev.clientY - sy;
        if (!moved && Math.hypot(dx, dy) < 3) return;
        moved = true;
        wrap.classList.add('dragging');
        pos = { x: start.x + dx, y: start.y + dy };
        apply();
      };
      const up = () => {
        removeEventListener('pointermove', move, true);
        removeEventListener('pointerup', up, true);
        wrap.classList.remove('dragging');
        if (moved) ext(() => store?.set({ pillDrag: pos }));
      };
      addEventListener('pointermove', move, true);
      addEventListener('pointerup', up, true);
    });
    handle.addEventListener('dblclick', (e) => {
      if (e.target.closest('button')) return;
      pos = { x: 0, y: 0 };
      apply();
      ext(() => store?.remove('pillDrag'));
    });
  }

  // ---- 테두리 빛: React Bits의 SpecularButton(MIT + Commons Clause, ui/src/reactbits/LICENSE.md)을 일반 JS로 옮긴 것입니다 ----
  // 설정값은 사용자가 고른 프리셋(pill, autoAnimate, followMouse 끔)입니다. 마우스를 따라가는 기능은 쓰지 않아 뺐습니다.
  // 에이전트가 일하는 동안 빛이 테두리를 돌고, 일이 끝나고 몇 초 지나면 왼쪽 위에서 은은하게 멈춥니다.
  function specular(pill) {
    const O = { radius: 40, lineColor: [0, 126 / 255, 1], baseColor: [37 / 255, 37 / 255, 1], intensity: 1.1, idleIntensity: 0.3,
      shineSize: 14, shineFade: 90, thickness: 1.6, glow: 2, speed: 2 };
    const PAD = 24, TAU = Math.PI * 2;
    const canvas = document.createElement('canvas');
    canvas.className = 'rim';
    const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false });
    if (!gl) return null;
    const FRAG = `#version 300 es
precision highp float;
uniform vec2 uCenter; uniform vec2 uHalf; uniform float uRadius; uniform float uPx; uniform float uSpot; uniform vec2 uEntry;
uniform vec3 uLineColor; uniform vec3 uBaseColor; uniform float uIntensity; uniform vec2 uWindow; uniform float uThickness; uniform float uGlow;
out vec4 outColor;
float roundedBox(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
float loopPosition(vec2 p, vec2 b, float r) {
  vec2 inner = b - r; float arc = 1.5707963 * r; float quarter = inner.x + inner.y + arc; vec2 a = abs(p); vec2 q = a - inner;
  float s = q.x > 0.0 && q.y > 0.0 ? inner.y + atan(q.y, q.x) * r : (q.x > q.y ? min(a.y, inner.y) : inner.y + arc + inner.x - min(a.x, inner.x));
  if (p.x < 0.0) s = p.y >= 0.0 ? 2.0 * quarter - s : 2.0 * quarter + s; else if (p.y < 0.0) s = 4.0 * quarter - s;
  return s / max(4.0 * quarter, 0.0001);
}
float lobe(float position, float center) { float gap = abs(fract(position - center + 0.5) - 0.5); return 1.0 - smoothstep(uWindow.x, uWindow.x + uWindow.y, gap); }
void main() {
  vec2 p = gl_FragCoord.xy - uCenter; float d = roundedBox(p, uHalf, uRadius); float position = loopPosition(p, uHalf, uRadius);
  float key = lobe(position, uSpot); float back = lobe(position, uSpot + 0.5); float streak = key + back * 0.45;
  float width = max(uThickness * uPx * mix(1.0, max(key, back), 0.6), 0.35);
  float band = smoothstep(-width - 0.6, -width + 0.6, d) * (1.0 - smoothstep(-0.6, 0.6, d));
  float hair = smoothstep(-uPx - 0.6, -uPx + 0.6, d) * (1.0 - smoothstep(-0.6, 0.6, d));
  float inside = 1.0 - smoothstep(-0.6, 0.6, d);
  vec2 pool = (p - uEntry) / (uHalf.y * vec2(1.6, 1.1));
  float glow = streak * 0.2 * exp(-abs(d + width * 0.5) / (5.0 * uPx)) + inside * 0.08 * exp(-dot(pool, pool));
  float light = clamp((band * streak + glow * uGlow) * uIntensity, 0.0, 1.0);
  vec4 base = vec4(uBaseColor, 1.0) * hair * 0.6;
  outColor = vec4(uLineColor, 1.0) * light + base * (1.0 - light);
}`;
    const shader = (type, src) => { const sh = gl.createShader(type); gl.shaderSource(sh, src); gl.compileShader(sh); return gl.getShaderParameter(sh, gl.COMPILE_STATUS) ? sh : null; };
    const vs = shader(gl.VERTEX_SHADER, '#version 300 es\nin vec2 aPosition;\nvoid main() { gl_Position = vec4(aPosition, 0.0, 1.0); }');
    const fs = shader(gl.FRAGMENT_SHADER, FRAG);
    if (!vs || !fs) return null;
    const prog = gl.createProgram();
    gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.bindAttribLocation(prog, 0, 'aPosition'); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
    const U = {};
    for (const n of ['uCenter', 'uHalf', 'uRadius', 'uPx', 'uSpot', 'uEntry', 'uLineColor', 'uBaseColor', 'uIntensity', 'uWindow', 'uThickness', 'uGlow']) U[n] = gl.getUniformLocation(prog, n);
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
    // 그래픽 드라이버가 재설정되거나 페이지가 WebGL을 너무 많이 쓰면 이 캔버스의 WebGL이 끊깁니다. 크롬은 끊긴 캔버스를
    // 흰 상자와 깨진 아이콘으로 그려 글자를 가리므로, 테두리 빛만 빼고 표시는 그대로 둡니다.
    canvas.addEventListener('webglcontextlost', () => canvas.remove());
    pill.prepend(canvas);

    const wrap01 = (v) => v - Math.floor(v);
    const loopPos = (x, y, hx, hy, r) => {
      const ix = hx - r, iy = hy - r, arc = (Math.PI / 2) * r, quarter = ix + iy + arc, ax = Math.abs(x), ay = Math.abs(y), qx = ax - ix, qy = ay - iy;
      let s = qx > 0 && qy > 0 ? iy + Math.atan2(qy, qx) * r : qx > qy ? Math.min(ay, iy) : iy + arc + ix - Math.min(ax, ix);
      if (x < 0) s = y >= 0 ? 2 * quarter - s : 2 * quarter + s; else if (y < 0) s = 4 * quarter - s;
      return wrap01(s / Math.max(4 * quarter, 0.0001));
    };
    const rimPoint = (pos, hx, hy, r) => {
      const ix = hx - r, iy = hy - r, arc = (Math.PI / 2) * r, quarter = ix + iy + arc;
      let s = wrap01(pos) * 4 * quarter, sx = 1, sy = 1;
      if (s > 3 * quarter) { s = 4 * quarter - s; sy = -1; } else if (s > 2 * quarter) { s -= 2 * quarter; sx = -1; sy = -1; } else if (s > quarter) { s = 2 * quarter - s; sx = -1; }
      let x = ix - (s - iy - arc), y = hy;
      if (s <= iy) { x = hx; y = s; } else if (s <= iy + arc) { const a = (s - iy) / Math.max(r, 0.0001); x = ix + Math.cos(a) * r; y = iy + Math.sin(a) * r; }
      return [x * sx, y * sy];
    };
    const view = { w: 1, h: 1, ratio: 1 };
    const st = { spot: 0, level: O.idleIntensity, press: 0, ready: false };
    let active = false, shown = true, raf = 0, last = 0;
    const radius = () => Math.min(O.radius, view.w / 2, view.h / 2);
    const restSpot = () => { const r = radius(), inset = r * (1 - Math.SQRT1_2); return loopPos(inset - view.w / 2, view.h / 2 - inset, view.w / 2, view.h / 2, r); };
    const draw = () => {
      const sx = canvas.width / (view.w + PAD * 2), sy = canvas.height / (view.h + PAD * 2), r = radius();
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(prog);
      gl.uniform2f(U.uCenter, (PAD + view.w / 2) * sx, (PAD + view.h / 2) * sy);
      gl.uniform2f(U.uHalf, (view.w / 2) * sx, (view.h / 2) * sy);
      gl.uniform1f(U.uRadius, r * sx);
      gl.uniform1f(U.uPx, view.ratio);
      const [rx, ry] = rimPoint(st.spot, view.w / 2, view.h / 2, r);
      const len = Math.max(Math.hypot(rx, ry), 0.0001), pull = 1 - Math.min(0.35 * (view.h / 2), len) / len;
      gl.uniform1f(U.uSpot, st.spot);
      gl.uniform2f(U.uEntry, rx * pull * sx, ry * pull * sy);
      gl.uniform3fv(U.uLineColor, O.lineColor);
      gl.uniform3fv(U.uBaseColor, O.baseColor);
      gl.uniform1f(U.uIntensity, O.intensity * (st.level + st.press * 0.8));
      gl.uniform2f(U.uWindow, O.shineSize / 360 + st.press * 0.06, O.shineFade / 360 + 0.0001);
      gl.uniform1f(U.uThickness, O.thickness);
      gl.uniform1f(U.uGlow, O.glow);
      gl.bindVertexArray(vao);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindVertexArray(null);
    };
    const frame = (now) => {
      raf = 0;
      if (!shown) return;
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
      last = now;
      if (!st.ready) { st.spot = restSpot(); st.ready = true; }
      const spinning = active;
      let diff = 0;
      if (spinning) st.spot = wrap01(st.spot + (O.speed / TAU) * dt);
      else { diff = restSpot() - st.spot; diff -= Math.round(diff); st.spot = wrap01(st.spot + diff * (1 - Math.exp(-dt * 8))); }
      const level = spinning ? 1 : O.idleIntensity;
      st.level += (level - st.level) * (1 - Math.exp(-dt * 7));
      st.press *= Math.exp(-dt * 5);
      draw();
      if (spinning || Math.abs(diff) > 0.0002 || Math.abs(level - st.level) > 0.001 || st.press > 0.002) raf = requestAnimationFrame(frame);
      else last = 0;
    };
    const wake = () => { if (!raf && shown) raf = requestAnimationFrame(frame); };
    new ResizeObserver((entries) => {
      const box = entries[entries.length - 1]?.borderBoxSize?.[0];
      view.w = Math.max(1, box ? box.inlineSize : pill.offsetWidth);
      view.h = Math.max(1, box ? box.blockSize : pill.offsetHeight);
      view.ratio = Math.min(devicePixelRatio || 1, 3);
      canvas.width = Math.max(1, Math.round((view.w + PAD * 2) * view.ratio));
      canvas.height = Math.max(1, Math.round((view.h + PAD * 2) * view.ratio));
      if (st.ready) draw();
      wake();
    }).observe(pill);
    return {
      set(on, visible) {
        active = on;
        shown = visible;
        if (!visible) { cancelAnimationFrame(raf); raf = 0; last = 0; }
        wake();
      },
      press() { st.press = 1; wake(); },
    };
  }
})();
