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
    .working .frame { animation: breathe 2.4s ease-in-out infinite; }
    .owned .frame { opacity: .35; filter: grayscale(1); animation: none; }
    .asking .frame { opacity: 1; animation: none; box-shadow: inset 0 0 0 1px rgba(255,190,90,.5), inset 0 0 24px 2px rgba(255,170,60,.55), inset 0 0 90px 12px rgba(255,140,60,.2); }
    @keyframes breathe { 0%, 100% { opacity: .6; } 50% { opacity: 1; } }
    .box { position: fixed; left: 50%; bottom: 14px; transform: translateX(-50%); display: flex; flex-direction: column; align-items: center; gap: 8px; }
    .top .box { bottom: auto; top: 14px; flex-direction: column-reverse; }
    .pill, .ask { display: flex; align-items: center; gap: 10px; padding: 7px 8px 7px 14px; border-radius: 999px;
      background: rgba(18,22,28,.92); color: #f2f4f7; pointer-events: auto; user-select: none;
      font: 600 13px/1.2 'Segoe UI', system-ui, sans-serif; box-shadow: 0 6px 24px rgba(0,0,0,.28); }
    /* 상태 표시의 테두리 빛(Specular): 캔버스는 표시보다 사방 24px 크게 깔고, 글자와 버튼은 그 위에 둡니다. */
    .pill { position: relative; isolation: isolate; background: rgba(14,16,22,.82); backdrop-filter: blur(14px); }
    .pill > :not(canvas) { position: relative; z-index: 2; }
    .rim { position: absolute; inset: -24px; width: calc(100% + 48px); height: calc(100% + 48px); z-index: 1; pointer-events: none; }
    .busy .pill { pointer-events: none; }
    .ask { display: none; border-radius: 16px; padding: 10px 10px 10px 14px; max-width: min(560px, 90vw); }
    .asking .ask { display: flex; }
    .what { color: #ffcf8a; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 280px; }
    .label { white-space: nowrap; }
    .dot { width: 8px; height: 8px; border-radius: 50%; background: #2f7cf6; flex: none; }
    .working .dot { animation: pulse .8s ease-in-out infinite; }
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
  const rim = specular($('.pill'));
  let state = { busy: false, owned: false, hidden: false, approval: null, glow: true, pillPos: 'bottom', lang: 'en' };
  // busy는 명령 하나가 도는 동안만 켜지므로 명령 사이마다 꺼집니다. 글자·빛·숨쉬기 표시가 명령마다 바뀌어 깜빡이지 않도록,
  // 화면에는 마지막 명령이 끝나고 3초가 지날 때까지 "작업 중"으로 보여 줍니다. 클릭을 막는 것(.busy)은 실제 상태를 따릅니다.
  const LINGER = 3000;
  let workingUntil = 0, lingerTimer = 0, wasBusy = false;

  function render() {
    const t = TEXT[state.lang] || TEXT.en;
    host.style.display = state.hidden ? 'none' : 'block';
    const busy = state.busy && !state.owned;
    if (wasBusy && !busy) {
      workingUntil = Date.now() + LINGER;
      clearTimeout(lingerTimer);
      lingerTimer = setTimeout(render, LINGER + 20);
    }
    wasBusy = busy;
    const working = busy || (!state.owned && Date.now() < workingUntil);
    wrap.classList.toggle('busy', busy);
    wrap.classList.toggle('working', working);
    wrap.classList.toggle('owned', !!state.owned);
    wrap.classList.toggle('asking', !!state.approval);
    wrap.classList.toggle('noglow', !state.glow);
    wrap.classList.toggle('top', state.pillPos === 'top');
    $('.label').textContent = state.owned ? t.owned : working ? t.busy : t.idle;
    $('.toggle').textContent = state.owned ? t.resume : t.stop;
    $('.q').textContent = t.ask;
    $('.what').textContent = state.approval || '';
    $('.what').title = state.approval || '';
    $('.allow').textContent = t.allow;
    $('.deny').textContent = t.deny;
    rim?.set(working, !state.hidden);
  }

  const send = (what) => chrome.runtime.sendMessage({ nabitabUi: what }).catch(() => {});
  const on = (sel, what) => $(sel).addEventListener('click', (e) => {
    e.stopPropagation();
    send(typeof what === 'function' ? what() : what);
  });
  on('.toggle', () => (state.owned ? 'resume' : 'stop'));
  $('.toggle').addEventListener('pointerdown', () => rim?.press());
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
