// Tabhand 확장: 네이티브 호스트가 보낸 명령을 에이전트 전용 창의 탭에 실행합니다.
const HOST = 'com.tabhand.host';
const attached = new Set();
const worlds = new Map(); // `${tabId}|${frameKey}` -> 격리 실행 컨텍스트 id
const tabState = new Map(); // tabId -> { sessions, dialog, refFrames, focusFrameKey }
let port = null;

function connect() {
  port = chrome.runtime.connectNative(HOST);
  port.onMessage.addListener(onMessage);
  port.onDisconnect.addListener(() => {
    console.warn('호스트 연결이 끊어졌습니다:', chrome.runtime.lastError?.message);
    port = null;
    setTimeout(connect, 3000);
  });
}
connect();

// 창 번호는 브라우저를 다시 시작하면 다른 창을 가리킬 수 있으므로 넘겨 둔 값을 버립니다.
chrome.runtime.onStartup.addListener(() => chrome.storage.local.remove('reloadWinId'));

// 명령이 없는 동안에는 디버거를 떼어 크롬 상단의 디버깅 안내 바가 사라지게 합니다.
const IDLE_DETACH_MS = 30000;
// 선택자·참조 대상이 나타나고 조작 가능해질 때까지 기다리는 기본 시간입니다.
const DEFAULT_TIMEOUT = 5000;
// 대화상자가 열려 있는 동안 실행할 수 있는 명령입니다. 나머지는 페이지가 멈춰 있으므로 먼저 대화상자를 처리해야 합니다.
const DIALOG_OK = new Set(['status', 'tabs', 'use', 'close', 'dialog', 'shot', 'handoff', 'reload']);
let inflight = 0;
let idleTimer = null;
const openedNotes = []; // 명령 사이에 새로 열린 탭 안내
const dialogWaiters = new Set();

async function onMessage(msg) {
  inflight++;
  clearTimeout(idleTimer);
  let reply;
  try {
    const fn = COMMANDS[msg.cmd];
    if (!fn) throw new Error(`알 수 없는 명령입니다: ${msg.cmd}`);
    let result = await raceDialog(fn({ ...(msg.args || {}), __cmd: msg.cmd }), msg.cmd);
    if (openedNotes.length && typeof result === 'string') result += `\n${openedNotes.splice(0).join('\n')}`;
    reply = { id: msg.id, ok: true, result };
  } catch (e) {
    reply = { id: msg.id, ok: false, error: String(e?.message || e) };
  }
  port?.postMessage(reply);
  if (--inflight === 0) idleTimer = setTimeout(detachAll, IDLE_DETACH_MS);
}

// 명령 도중 대화상자가 열리면 페이지가 멈춰 CDP 호출이 끝나지 않으므로, 열리는 즉시 안내를 돌려줍니다.
function raceDialog(promise, cmd) {
  if (cmd === 'dialog') return promise;
  let waiter;
  const opened = new Promise((r) => { waiter = r; dialogWaiters.add(r); });
  promise.catch(() => {}); // 대화상자 안내를 먼저 돌려준 뒤의 실패는 무시합니다.
  return Promise.race([promise, opened.then((d) => `대화상자가 열렸습니다. ${dialogText(d)}`)])
    .finally(() => dialogWaiters.delete(waiter));
}

function dialogText(d) {
  const def = d.type === 'prompt' ? ` (기본값 "${d.defaultPrompt ?? ''}")` : '';
  return `${d.type} "${d.message}"${def} — dialog accept [입력값] 또는 dialog dismiss로 처리하십시오.`;
}

async function detachAll() {
  for (const tabId of [...attached]) {
    if (tabState.get(tabId)?.dialog) continue; // 열린 대화상자를 계속 추적합니다.
    await chrome.debugger.detach({ tabId }).catch(() => {});
    onDetached(tabId);
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---- 사용자 방해 줄이기: 음소거, 팝업 흡수, 포커스 복구 ----

// 최근 포커스 기록입니다. chrome.windows.WINDOW_ID_NONE(-1)은 크롬 밖의 앱에 포커스가 있다는 뜻입니다.
const NONE = chrome.windows.WINDOW_ID_NONE;
const focusHistory = [];
// 시작 직후에는 포커스 변경 이벤트가 없으므로 현재 포커스 창을 기록해 둡니다.
chrome.windows.getLastFocused().then((w) => { if (w.focused) focusHistory.unshift({ id: w.id, t: 0 }); }).catch(() => {});
chrome.windows.onFocusChanged.addListener((id) => {
  const now = Date.now();
  const prev = focusHistory.at(-1);
  // 크롬 창 사이를 옮길 때 Windows는 잠깐 NONE을 거칩니다. 이 중간 상태는 기록에서 뺍니다.
  if (id !== NONE && prev?.id === NONE && now - prev.t < 300) focusHistory.pop();
  focusHistory.push({ id, t: now });
  if (focusHistory.length > 5) focusHistory.shift();
});

chrome.tabs.onCreated.addListener(async (tab) => {
  const { winId, popupWins = [] } = await chrome.storage.session.get(['winId', 'popupWins']);
  if (winId == null) return;
  if (tab.windowId === winId || popupWins.includes(tab.windowId)) {
    await chrome.tabs.update(tab.id, { muted: true }).catch(() => {});
    if (tab.openerTabId != null) openedNotes.push(`새 탭이 열렸습니다: [${tab.id}] ${tab.pendingUrl || tab.url || ''}`);
    return;
  }
  // 에이전트 탭이 띄운 팝업 창입니다. 로그인 팝업의 opener 연결을 유지하기 위해 탭을 옮기지 않고
  // 창을 에이전트 창 위치로 보낸 뒤, 사용자가 쓰던 크롬 창에 포커스를 돌려줍니다.
  const opener = tab.openerTabId != null ? await chrome.tabs.get(tab.openerTabId).catch(() => null) : null;
  if (!opener || !(opener.windowId === winId || popupWins.includes(opener.windowId))) return;
  await chrome.storage.session.set({ popupWins: [...popupWins, tab.windowId], currentTab: tab.id });
  await chrome.tabs.update(tab.id, { muted: true }).catch(() => {});
  const agent = await chrome.windows.get(winId);
  await chrome.windows.update(tab.windowId, { left: agent.left + 40, top: agent.top + 40 }).catch(() => {});
  // 팝업은 생성 뒤에 포커스를 받으므로, 받은 것을 확인한 뒤(최대 1초) 직전에 쓰던 창을 찾아 돌려줍니다.
  // 사용자가 크롬 밖의 앱을 쓰고 있었다면(NONE) 크롬이 그 앱에 포커스를 돌려줄 수 없어 그대로 둡니다.
  for (let i = 0; i < 20 && focusHistory.at(-1)?.id !== tab.windowId; i++) await sleep(50);
  const back = [...focusHistory].reverse().find((f) => f.id !== tab.windowId && f.id !== winId && !popupWins.includes(f.id))?.id;
  if (back != null && back !== NONE) await chrome.windows.update(back, { focused: true }).catch(() => {});
  openedNotes.push(`새 팝업 창이 열려 현재 탭으로 전환했습니다: [${tab.id}]`);
});

chrome.windows.onRemoved.addListener(async (id) => {
  const { popupWins = [] } = await chrome.storage.session.get('popupWins');
  if (popupWins.includes(id)) await chrome.storage.session.set({ popupWins: popupWins.filter((w) => w !== id) });
});

chrome.tabs.onRemoved.addListener((tabId) => {
  tabState.delete(tabId);
  onDetached(tabId);
});

// ---- 에이전트 전용 창과 탭 ----

async function agentWindowId() {
  let { winId } = await chrome.storage.session.get('winId');
  if (winId == null) {
    // reload 직전에 넘겨 둔 창을 이어받습니다(session 저장소는 확장을 다시 불러오면 비워집니다).
    ({ reloadWinId: winId } = await chrome.storage.local.get('reloadWinId'));
    await chrome.storage.local.remove('reloadWinId');
    // 확장을 다시 불러오면 확장이 건 음소거가 풀리므로 다시 겁니다.
    if (winId != null) {
      for (const t of await chrome.tabs.query({ windowId: winId }).catch(() => [])) await chrome.tabs.update(t.id, { muted: true });
    }
  }
  if (winId != null) {
    try {
      await chrome.windows.get(winId);
      await chrome.storage.session.set({ winId });
      return winId;
    } catch {}
  }
  // 크롬은 다른 창에 가려진 창을 숨김 처리하고 그 창의 입력을 버립니다.
  // 그래서 사용자가 마지막으로 쓰던 창과 다른 모니터가 있으면 그쪽에 엽니다.
  const displays = await chrome.system.display.getInfo();
  const last = await chrome.windows.getLastFocused().catch(() => null);
  const contains = (d, w) => {
    const cx = w.left + w.width / 2, cy = w.top + w.height / 2, b = d.bounds;
    return cx >= b.left && cx < b.left + b.width && cy >= b.top && cy < b.top + b.height;
  };
  const display = (last && displays.find((d) => !contains(d, last))) || displays.find((d) => d.isPrimary) || displays[0];
  const wa = display.workArea;
  const w = await chrome.windows.create({
    url: 'about:blank', focused: false, left: wa.left, top: wa.top,
    width: Math.min(1280, wa.width), height: Math.min(900, wa.height),
  });
  await chrome.storage.session.set({ winId: w.id });
  await chrome.tabs.update(w.tabs[0].id, { muted: true });
  return w.id;
}

// 에이전트 창과, 에이전트 탭이 띄운 팝업 창의 탭입니다.
async function agentTabs() {
  const winId = await agentWindowId();
  const { popupWins = [] } = await chrome.storage.session.get('popupWins');
  const lists = await Promise.all([winId, ...popupWins].map((id) => chrome.tabs.query({ windowId: id }).catch(() => [])));
  return lists.flat();
}

// 에이전트의 탭만 조작합니다. 사용자가 쓰는 다른 창의 탭은 건드리지 않습니다.
// 탭을 지정하지 않으면 마지막으로 연 탭(팝업 포함), 없으면 에이전트 창의 활성 탭을 씁니다.
async function resolveTab(a) {
  const tabs = await agentTabs();
  let t;
  if (a.tab != null) {
    t = tabs.find((t) => t.id === a.tab);
  } else {
    const { winId, currentTab } = await chrome.storage.session.get(['winId', 'currentTab']);
    t = tabs.find((t) => t.id === currentTab) || tabs.find((t) => t.windowId === winId && t.active);
  }
  if (!t) throw new Error(a.tab != null ? `에이전트 창에 ${a.tab}번 탭이 없습니다.` : '에이전트 창에 활성 탭이 없습니다.');
  const dialog = tabState.get(t.id)?.dialog;
  if (dialog && !DIALOG_OK.has(a.__cmd)) throw new Error(`대화상자가 열려 있어 페이지가 멈춰 있습니다. ${dialogText(dialog)}`);
  if (!t.active) await chrome.tabs.update(t.id, { active: true });
  await chrome.storage.session.set({ currentTab: t.id });
  return t.id;
}

async function waitLoaded(tabId, timeout = 15000) {
  const end = Date.now() + timeout;
  await sleep(200);
  while (Date.now() < end) {
    if ((await chrome.tabs.get(tabId)).status === 'complete') break;
    await sleep(100);
  }
  return chrome.tabs.get(tabId);
}

function normalizeUrl(u) {
  if (!u) throw new Error('URL이 필요합니다.');
  return /^[a-z][a-z0-9+.-]*:/i.test(u) ? u : `https://${u}`;
}

// ---- CDP 세션 ----

function st(tabId) {
  let s = tabState.get(tabId);
  if (!s) tabState.set(tabId, (s = { sessions: new Map(), dialog: null, refFrames: new Map(), focusFrameKey: null }));
  return s;
}

function onDetached(tabId) {
  attached.delete(tabId);
  tabState.get(tabId)?.sessions.clear();
  for (const k of worlds.keys()) if (k.startsWith(`${tabId}|`)) worlds.delete(k);
}

chrome.debugger.onDetach.addListener((src) => onDetached(src.tabId));

async function ensureAttached(tabId) {
  if (attached.has(tabId)) return;
  try { await chrome.debugger.attach({ tabId }, '1.3'); }
  catch (e) { if (!/already attached/i.test(e.message)) throw e; }
  attached.add(tabId);
  await setupSession(tabId, undefined);
}

// 대화상자 이벤트를 받고, 다른 프로세스에서 도는 iframe(다른 사이트의 iframe)에도 자동으로 붙습니다.
// Runtime.enable은 페이지가 CDP를 감지하는 흔적이 되므로 쓰지 않습니다.
async function setupSession(tabId, sessionId) {
  const target = sessionId ? { tabId, sessionId } : { tabId };
  await chrome.debugger.sendCommand(target, 'Page.enable').catch(() => {});
  await chrome.debugger.sendCommand(target, 'Target.setAutoAttach', {
    autoAttach: true, waitForDebuggerOnStart: false, flatten: true, filter: [{ type: 'iframe' }, { exclude: true }],
  }).catch((e) => console.warn('iframe 자동 연결 실패:', e.message));
}

chrome.debugger.onEvent.addListener((src, method, params) => {
  const s = st(src.tabId);
  if (method === 'Target.attachedToTarget') {
    if (params.targetInfo.type !== 'iframe') return;
    s.sessions.set(params.sessionId, params.targetInfo.targetId);
    setupSession(src.tabId, params.sessionId);
  } else if (method === 'Target.detachedFromTarget') {
    s.sessions.delete(params.sessionId);
  } else if (method === 'Page.javascriptDialogOpening') {
    s.dialog = { type: params.type, message: params.message, defaultPrompt: params.defaultPrompt, sessionId: src.sessionId };
    for (const w of dialogWaiters) w(s.dialog);
  } else if (method === 'Page.javascriptDialogClosed') {
    s.dialog = null;
  }
});

async function send(tabId, sessionId, method, params = {}) {
  await ensureAttached(tabId);
  return chrome.debugger.sendCommand(sessionId ? { tabId, sessionId } : { tabId }, method, params);
}

const cdp = (tabId, method, params) => send(tabId, undefined, method, params);

function unwrap(r) {
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result.value;
}

// 페이지의 메인 월드에서 실행합니다(eval, 대기 조건 등).
async function evalMain(tabId, expression) {
  return unwrap(await cdp(tabId, 'Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }));
}

// ---- 프레임 ----

// 탭의 모든 프레임입니다. 같은 프로세스의 프레임은 탭 세션에서, 다른 프로세스의 iframe은 그 iframe의 세션에서 다룹니다.
async function listFrames(tabId) {
  await ensureAttached(tabId);
  const s = st(tabId);
  const oopif = new Set(s.sessions.values()); // 다른 프로세스 iframe의 대상 id는 프레임 id와 같습니다.
  const frames = [];
  const seen = new Set();
  const add = (sid, tree) => {
    const visit = (node, isRoot) => {
      const id = node.frame.id;
      if (!isRoot && oopif.has(id)) return; // 그 iframe의 세션에서 다룹니다.
      if (!seen.has(id)) {
        seen.add(id);
        frames.push({ key: `${sid || ''}|${id}`, sid, frameId: id, parentId: node.frame.parentId, url: node.frame.url, isMain: !sid && isRoot, isSessionRoot: isRoot });
      }
      for (const c of node.childFrames || []) visit(c, false);
    };
    visit(tree, true);
  };
  add(undefined, (await cdp(tabId, 'Page.getFrameTree')).frameTree);
  for (const sid of [...s.sessions.keys()]) {
    const r = await send(tabId, sid, 'Page.getFrameTree').catch(() => null);
    if (r) add(sid, r.frameTree);
  }
  return frames;
}

// 프레임의 내용 영역이 최상위 화면에서 시작하는 좌표입니다. 보이지 않는 iframe이면 예외가 납니다.
async function frameOrigin(tabId, frames, frame, memo = new Map()) {
  if (frame.isMain) return { x: 0, y: 0, w: Infinity, h: Infinity };
  if (memo.has(frame.key)) return memo.get(frame.key);
  const parent = frames.find((f) => f.frameId === frame.parentId);
  const candidates = parent ? [parent.sid] : [...new Set(frames.map((f) => f.sid))];
  let owner = null;
  for (const sid of candidates) {
    try {
      const { backendNodeId } = await send(tabId, sid, 'DOM.getFrameOwner', { frameId: frame.frameId });
      const { model } = await send(tabId, sid, 'DOM.getBoxModel', { backendNodeId });
      owner = { sid, model };
      break;
    } catch {}
  }
  if (!owner) throw new Error(`iframe 위치를 알 수 없습니다: ${frame.url}`);
  // 상자 좌표는 그 세션의 최상위 프레임 기준이므로, 그 프레임의 위치를 더합니다.
  const root = frames.find((f) => f.sid === owner.sid && f.isSessionRoot);
  const base = await frameOrigin(tabId, frames, root, memo);
  const c = owner.model.content;
  const o = { x: base.x + c[0], y: base.y + c[1], w: c[2] - c[0], h: c[5] - c[1] };
  memo.set(frame.key, o);
  return o;
}

// 프레임의 격리 월드에서 페이지 함수를 실행합니다. 페이지 스크립트는 이 월드를 볼 수 없습니다.
// 같은 이름의 월드는 크롬이 재사용하므로, 디버거를 다시 붙여도 참조가 유지됩니다.
async function evalIn(tabId, frame, fn, arg) {
  const expression = `(${fn})((${pageLib})(), ${JSON.stringify(arg ?? null)})`;
  const key = `${tabId}|${frame.key}`;
  for (let attempt = 0; attempt < 2; attempt++) {
    let ctx = worlds.get(key);
    if (ctx == null) {
      ({ executionContextId: ctx } = await send(tabId, frame.sid, 'Page.createIsolatedWorld', { frameId: frame.frameId, worldName: 'tabhand' }));
      worlds.set(key, ctx);
    }
    try {
      return unwrap(await send(tabId, frame.sid, 'Runtime.evaluate', { expression, contextId: ctx, returnByValue: true, awaitPromise: true }));
    } catch (e) {
      if (attempt === 0 && /context/i.test(e.message)) { worlds.delete(key); continue; }
      throw e;
    }
  }
}

async function mainFrame(tabId) {
  return (await listFrames(tabId)).find((f) => f.isMain);
}

// ---- 페이지 안에서 실행되는 함수(격리 월드) ----

// 페이지 함수들이 함께 쓰는 도구입니다. 매 호출마다 새로 만들어 확장 코드가 바뀌어도 옛 코드가 남지 않습니다.
function pageLib() {
  const ROLES = new Set(['button', 'link', 'textbox', 'searchbox', 'checkbox', 'radio', 'combobox', 'listbox', 'option',
    'menuitem', 'menuitemcheckbox', 'menuitemradio', 'tab', 'switch', 'slider', 'spinbutton', 'heading', 'dialog', 'file', 'clickable']);
  const clean = (s) => (s || '').replace(/\s+/g, ' ').trim();
  const cut = (s) => (s.length > 80 ? s.slice(0, 79) + '…' : s);
  // 열린 Shadow DOM 안까지 문서 순서대로 훑습니다.
  function* walk(root = document.body || document.documentElement) {
    for (const el of root.querySelectorAll('*')) {
      yield el;
      if (el.shadowRoot) yield* walk(el.shadowRoot);
    }
  }
  const roleOf = (el) => {
    const r = el.getAttribute('role');
    if (r) return r.split(' ')[0];
    const t = el.localName;
    if (t === 'a') return el.hasAttribute('href') ? 'link' : null;
    if (t === 'button' || t === 'summary') return 'button';
    if (t === 'select') return 'combobox';
    if (t === 'textarea') return 'textbox';
    if (t === 'input') {
      if (el.type === 'hidden') return null;
      return { checkbox: 'checkbox', radio: 'radio', submit: 'button', button: 'button', reset: 'button', image: 'button',
        range: 'slider', file: 'file', search: 'searchbox' }[el.type] || 'textbox';
    }
    if (/^h[1-6]$/.test(t)) return 'heading';
    if (el.isContentEditable && !el.parentElement?.isContentEditable) return 'textbox';
    if (el.hasAttribute('onclick') || (el.hasAttribute('tabindex') && el.tabIndex >= 0)) return 'clickable';
    return null;
  };
  const fullName = (el, role) => {
    let n = el.getAttribute('aria-label');
    if (!n) {
      const ids = el.getAttribute('aria-labelledby');
      const root = el.getRootNode();
      if (ids) n = ids.split(' ').map((id) => root.getElementById?.(id)?.innerText || '').join(' ');
    }
    if (!n && el.labels?.length) n = el.labels[0].innerText;
    if (!n && role !== 'textbox' && role !== 'searchbox') n = el.innerText;
    if (!n) {
      n = el.getAttribute('placeholder') || el.getAttribute('title') || el.getAttribute('alt') || el.querySelector('img[alt]')?.alt
        || el.querySelector('[aria-label]')?.getAttribute('aria-label') || el.querySelector('svg title')?.textContent || '';
    }
    return clean(n);
  };
  const visible = (el) => {
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return false;
    const cs = getComputedStyle(el);
    return cs.visibility !== 'hidden' && cs.display !== 'none';
  };
  const describe = (el) => {
    const role = roleOf(el) || el.localName;
    const name = cut(fullName(el, role));
    return name ? `${role} "${name}"` : role;
  };
  // 선택자: text=문구(부분 일치) · text="문구"(정확히 일치) · role=역할[name="이름"] · role=역할[name*="이름 일부"]
  //         · css=선택자 또는 CSS 선택자. 끝에 >> nth=N을 붙이면 N번째(0부터, -1은 마지막) 요소만 고릅니다.
  const query = (selector) => {
    let sel = selector;
    let nth = null;
    const n = /\s*>>\s*nth=(-?\d+)\s*$/.exec(sel);
    if (n) { nth = Number(n[1]); sel = sel.slice(0, n.index); }
    let list;
    if (sel.startsWith('text=')) {
      let want = sel.slice(5);
      const exact = /^".*"$/.test(want);
      want = exact ? want.slice(1, -1) : want.toLowerCase();
      const matches = (el) => {
        const s = clean(el.innerText);
        return exact ? s === want : s.toLowerCase().includes(want);
      };
      const rough = exact ? want : want;
      list = [];
      for (const el of walk()) {
        if (!(el.textContent || '').toLowerCase().includes(rough.toLowerCase())) continue; // 빠른 거름
        if (!visible(el) || !matches(el)) continue;
        if ([...el.children].some((c) => visible(c) && matches(c))) continue; // 가장 안쪽 요소만
        list.push(el);
      }
    } else if (sel.startsWith('role=')) {
      const m = /^role=([\w-]+)(?:\[name(\*?)="(.*)"\])?$/.exec(sel);
      if (!m) throw new Error(`role 선택자 형식이 잘못되었습니다: ${sel} (예: role=button[name="제출"])`);
      const [, role, partial, name] = m;
      list = [...walk()].filter((el) => {
        if (roleOf(el) !== role || !visible(el)) return false;
        if (name === undefined) return true;
        const actual = fullName(el, role);
        return partial ? actual.toLowerCase().includes(name.toLowerCase()) : actual === name;
      });
    } else {
      const css = sel.startsWith('css=') ? sel.slice(4) : sel;
      const roots = [document, ...[...walk()].filter((el) => el.shadowRoot).map((el) => el.shadowRoot)];
      list = roots.flatMap((r) => [...r.querySelectorAll(css)]).filter(visible);
    }
    if (nth !== null) list = [list.at(nth)].filter(Boolean);
    return list;
  };
  const refs = () => globalThis.__tabhandRefs || (globalThis.__tabhandRefs = new Map());
  return { ROLES, clean, cut, walk, roleOf, fullName, visible, describe, query, refs };
}

function pageSnapshot(L, o) {
  const refs = new Map();
  globalThis.__tabhandRefs = refs;
  const vw = innerWidth, vh = innerHeight;
  const lines = [];
  const limit = o.all ? 2000 : 300;
  for (const el of L.walk()) {
    const role = L.roleOf(el);
    if (!role || !L.ROLES.has(role)) continue;
    if (el.closest('[aria-hidden="true"],[inert]')) continue;
    if (!L.visible(el)) continue;
    const rect = el.getBoundingClientRect();
    const off = rect.bottom < 0 || rect.top > vh || rect.right < 0 || rect.left > vw;
    if (off && !o.all) continue;
    const name = L.cut(L.fullName(el, role));
    if (!name && role === 'clickable') continue;
    const ref = 'e' + (o.start + refs.size + 1);
    refs.set(ref, el);
    let line = `[${ref}] ${role}`;
    if (name) line += ` "${name}"`;
    const value = el.isContentEditable ? el.innerText : el.value;
    if ((role === 'textbox' || role === 'searchbox' || role === 'combobox') && L.clean(value)) line += ` value="${L.cut(L.clean(value))}"`;
    if (el.checked || el.getAttribute('aria-checked') === 'true') line += ' checked';
    if (el.hasAttribute('aria-expanded')) line += ` expanded=${el.getAttribute('aria-expanded')}`;
    if (el.disabled || el.getAttribute('aria-disabled') === 'true') line += ' disabled';
    if (role === 'link') {
      const h = el.getAttribute('href');
      if (h && !h.startsWith('javascript:')) line += ` -> ${L.cut(h)}`;
    }
    if (off) line += ' (화면 밖)';
    lines.push(line);
    if (lines.length >= limit) { lines.push(`… ${limit}개에서 잘렸습니다.`); break; }
  }
  const head = o.main
    ? [`url: ${location.href}`, `title: ${document.title}`, `scroll: ${Math.round(scrollY)}/${Math.max(0, document.documentElement.scrollHeight - vh)}`]
    : [];
  return { text: [...head, ...lines].join('\n'), refs: [...refs.keys()] };
}

// 대상 요소를 찾아 화면에 보이게 하고, 클릭할 프레임 기준 좌표와 조작 가능 여부를 돌려줍니다.
async function pageLocate(L, t) {
  let el;
  if (t.ref) {
    el = L.refs().get(t.ref);
    if (!el || !el.isConnected) return { error: `${t.ref} 참조가 만료되었습니다. snap을 다시 실행하십시오.` };
  } else {
    let list;
    try { list = L.query(t.selector); } catch (e) { return { error: `선택자를 해석할 수 없습니다: ${e.message}` }; }
    if (list.length !== 1) return { count: list.length, candidates: list.slice(0, 5).map(L.describe) };
    el = list[0];
  }
  const desc = L.describe(el);
  if (!L.visible(el)) return { count: 1, desc, problem: '보이지 않습니다' };
  if (el.disabled || el.getAttribute('aria-disabled') === 'true') return { count: 1, desc, problem: '비활성 상태입니다' };
  el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
  let r = el.getBoundingClientRect();
  if (t.stable) {
    await new Promise((res) => setTimeout(res, 50));
    const r2 = el.getBoundingClientRect();
    if (r2.x !== r.x || r2.y !== r.y || r2.width !== r.width || r2.height !== r.height) return { count: 1, desc, problem: '움직이는 중입니다' };
    r = r2;
  }
  const x = r.left + r.width / 2, y = r.top + r.height / 2;
  const root = el.getRootNode();
  const hit = (root.elementFromPoint ? root : document).elementFromPoint(x, y);
  const covered = hit && hit !== el && !el.contains(hit) && !hit.contains(el) ? L.describe(hit) : null;
  return { count: 1, x, y, desc, covered, problem: covered ? `${covered} 요소에 가려져 있습니다` : null };
}

function pageCount(L, selector) {
  return L.query(selector).length;
}

// 창이 가려져 페이지가 숨김 상태일 때 쓰는 DOM 이벤트 대체 경로입니다(isTrusted는 false가 됩니다).
function pageDomClick(L, t) {
  const el = t.ref ? L.refs().get(t.ref) : t.selector ? L.query(t.selector)[0] : document.elementFromPoint(t.x, t.y);
  if (!el || !el.isConnected) return { error: '클릭할 요소를 찾을 수 없습니다.' };
  el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
  const r = el.getBoundingClientRect();
  const o = { bubbles: true, cancelable: true, composed: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, button: 0 };
  const p = { ...o, pointerId: 1, pointerType: 'mouse', isPrimary: true };
  el.dispatchEvent(new PointerEvent('pointerdown', { ...p, buttons: 1 }));
  el.dispatchEvent(new MouseEvent('mousedown', { ...o, buttons: 1 }));
  el.focus?.({ preventScroll: true });
  el.dispatchEvent(new PointerEvent('pointerup', p));
  el.dispatchEvent(new MouseEvent('mouseup', o));
  el.click();
  return {};
}

function pageDomType(L, t) {
  let el = document.activeElement;
  while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
  if (el && (el.localName === 'input' || el.localName === 'textarea')) {
    const proto = el.localName === 'input' ? HTMLInputElement.prototype : HTMLTextAreaElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, (t.clear ? '' : el.value) + t.text);
    el.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true, inputType: 'insertText', data: t.text }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    return {};
  }
  if (el?.isContentEditable) {
    if (t.clear) document.execCommand('selectAll');
    document.execCommand('insertText', false, t.text);
    return {};
  }
  return { error: '입력할 요소에 포커스가 없습니다. 먼저 입력란을 클릭하십시오.' };
}

function pageDomPress(L, t) {
  let el = document.activeElement || document.body;
  while (el.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
  const o = { key: t.key, code: t.code, bubbles: true, cancelable: true, composed: true,
    altKey: !!(t.modifiers & 1), ctrlKey: !!(t.modifiers & 2), metaKey: !!(t.modifiers & 4), shiftKey: !!(t.modifiers & 8) };
  const proceed = el.dispatchEvent(new KeyboardEvent('keydown', o));
  if (proceed && t.key === 'Enter' && el.localName === 'input' && el.form) el.form.requestSubmit();
  el.dispatchEvent(new KeyboardEvent('keyup', o));
  return {};
}

const HIDDEN_NOTE = ' (에이전트 창이 가려져 있어 DOM 이벤트로 대체했습니다. 실제 입력이 필요하면 창이 보이게 하십시오.)';

async function isHidden(tabId) {
  return (await evalMain(tabId, 'document.visibilityState')) === 'hidden';
}

async function domFallback(tabId, frame, fn, arg) {
  const r = await evalIn(tabId, frame, fn, arg);
  if (r?.error) throw new Error(r.error);
}

// 마지막으로 클릭한 요소가 있는 프레임입니다. 숨김 상태의 입력·키 대체 경로가 그 프레임에서 실행됩니다.
async function focusFrame(tabId) {
  const frames = await listFrames(tabId);
  return frames.find((f) => f.key === st(tabId).focusFrameKey) || frames.find((f) => f.isMain);
}

// ---- 대상 찾기와 입력 ----

const isRef = (s) => /^e\d+$/.test(s);
const isSelector = (s) => /^(text|role|css)=/.test(s);

// 참조나 선택자로 요소를 찾고, 보이고·활성 상태이고·멈춰 있을 때까지 기다린 뒤 최상위 화면 좌표를 돌려줍니다.
// 선택자는 최상위 문서에서 먼저 찾고, 없으면 iframe에서 찾습니다. 여러 개가 맞으면 후보를 보여 주고 실패합니다.
// 다른 요소에 가려진 경우는 최대 2초 기다린 뒤 경고와 함께 그대로 진행합니다.
async function locate(tabId, target, timeout, stable) {
  const s = st(tabId);
  const start = Date.now();
  const end = start + (timeout ?? DEFAULT_TIMEOUT);
  for (;;) {
    const frames = await listFrames(tabId);
    let found = null;
    if (isRef(target)) {
      const frame = frames.find((f) => f.key === s.refFrames.get(target));
      if (!frame) throw new Error(`${target} 참조가 만료되었습니다. snap을 다시 실행하십시오.`);
      const r = await evalIn(tabId, frame, pageLocate, { ref: target, stable });
      if (r.error) throw new Error(r.error);
      found = { frame, r };
    } else {
      // 최상위 문서에 있으면 그것을 쓰고, 없을 때만 iframe 전체에서 찾습니다. 여러 iframe에 걸쳐 겹쳐도 후보를 보여 줍니다.
      const hits = [];
      for (const frame of frames) {
        if (!frame.isMain && hits.length && hits[0].frame.isMain) break;
        const r = await evalIn(tabId, frame, pageLocate, { selector: target, stable }).catch(() => null);
        if (!r) continue;
        if (r.error) throw new Error(r.error);
        if (r.count > 0) hits.push({ frame, r });
      }
      const total = hits.reduce((n, h) => n + h.r.count, 0);
      if (total > 1) {
        const lines = hits.flatMap((h) => (h.r.candidates || [h.r.desc]).map((c) => `  ${c}${h.frame.isMain ? '' : ` (iframe ${h.frame.url})`}`));
        const hint = hits.length > 1 ? '여러 프레임에 걸쳐 있으므로 snap의 참조(e12)를 쓰십시오.' : '더 구체적으로 지정하거나 >> nth=N을 붙이십시오.';
        throw new Error(`"${target}"에 맞는 요소가 ${total}개입니다. ${hint}\n${lines.join('\n')}`);
      }
      if (total === 1) found = hits[0];
    }
    const now = Date.now();
    if (found && (!found.r.problem || (found.r.covered && now - start > 2000))) {
      const o = await frameOrigin(tabId, frames, found.frame);
      return { frame: found.frame, x: o.x + found.r.x, y: o.y + found.r.y, desc: found.r.desc, covered: found.r.covered };
    }
    if (now >= end) {
      throw new Error(found ? `${target}(${found.r.desc})이 ${found.r.problem}.` : `"${target}"에 맞는 요소를 ${timeout ?? DEFAULT_TIMEOUT}ms 안에 찾지 못했습니다.`);
    }
    await sleep(100);
  }
}

async function mouseClick(tabId, x, y) {
  await cdp(tabId, 'Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
  await cdp(tabId, 'Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 });
  await cdp(tabId, 'Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 });
}

async function clickTarget(tabId, target, timeout) {
  if (!target) throw new Error('클릭할 대상이 필요합니다. 참조(e12), 좌표(x,y), 선택자(text=…, role=…, css=…) 중 하나를 주십시오.');
  const hidden = await isHidden(tabId);
  const m = /^(-?[\d.]+),(-?[\d.]+)$/.exec(target);
  if (m) {
    const main = await mainFrame(tabId);
    st(tabId).focusFrameKey = main.key;
    if (hidden) {
      await domFallback(tabId, main, pageDomClick, { x: +m[1], y: +m[2] });
      return `(${m[1]}, ${m[2]})을 클릭했습니다.${HIDDEN_NOTE}`;
    }
    await mouseClick(tabId, +m[1], +m[2]);
    return `(${m[1]}, ${m[2]})을 클릭했습니다.`;
  }
  const loc = await locate(tabId, target, timeout, !hidden);
  st(tabId).focusFrameKey = loc.frame.key;
  const label = isRef(target) ? target : `${target}(${loc.desc})`;
  if (hidden) {
    await domFallback(tabId, loc.frame, pageDomClick, isRef(target) ? { ref: target } : { selector: target });
    return `${label}을 클릭했습니다.${HIDDEN_NOTE}`;
  }
  await mouseClick(tabId, loc.x, loc.y);
  return `${label}을 클릭했습니다.` + (loc.covered ? ` 주의: 해당 위치를 ${loc.covered} 요소가 가리고 있습니다.` : '');
}

const NAMED_KEYS = { Enter: [13, '\r'], Tab: [9], Escape: [27], Backspace: [8], Delete: [46], ArrowUp: [38], ArrowDown: [40],
  ArrowLeft: [37], ArrowRight: [39], Home: [36], End: [35], PageUp: [33], PageDown: [34], Space: [32, ' '] };
const MODS = { Alt: 1, Control: 2, Ctrl: 2, Meta: 4, Shift: 8 };

async function pressKey(tabId, combo) {
  const parts = combo.split('+');
  const k = parts.pop();
  let modifiers = 0;
  for (const p of parts) {
    if (!MODS[p]) throw new Error(`알 수 없는 수정 키입니다: ${p}`);
    modifiers |= MODS[p];
  }
  let vk, text, code, key = k;
  if (NAMED_KEYS[k]) {
    [vk, text] = NAMED_KEYS[k];
    code = k;
    if (k === 'Space') key = ' ';
  } else if (k.length === 1) {
    const up = k.toUpperCase();
    vk = up.charCodeAt(0);
    code = /[A-Z]/.test(up) ? `Key${up}` : /\d/.test(k) ? `Digit${k}` : '';
    text = k;
  } else {
    throw new Error(`알 수 없는 키입니다: ${k}`);
  }
  if (modifiers & 7) text = undefined; // Alt·Ctrl·Meta 조합은 문자를 입력하지 않습니다.
  if (await isHidden(tabId)) {
    await domFallback(tabId, await focusFrame(tabId), pageDomPress, { key, code, modifiers });
    return true;
  }
  const commands = modifiers === MODS.Control && k.toLowerCase() === 'a' ? ['selectAll'] : undefined;
  const base = { key, code, windowsVirtualKeyCode: vk, modifiers };
  await cdp(tabId, 'Input.dispatchKeyEvent', { ...base, type: text ? 'keyDown' : 'rawKeyDown', text, unmodifiedText: text, commands });
  await cdp(tabId, 'Input.dispatchKeyEvent', { ...base, type: 'keyUp' });
  return false;
}

// ---- 명령 ----

const COMMANDS = {
  async status() {
    const tabs = await agentTabs();
    const muted = tabs.filter((t) => t.mutedInfo?.muted).length;
    return `연결되었습니다. 에이전트 탭 ${tabs.length}개(음소거 ${muted}개), 디버거 연결 ${attached.size}개.`;
  },

  async tabs() {
    const tabs = await agentTabs();
    return tabs.map((t) => `${t.active ? '*' : ' '} [${t.id}] ${t.title || '(제목 없음)'} — ${t.url}`).join('\n');
  },

  async open(a) {
    const url = normalizeUrl(a.argv?.[0]);
    const windowId = await agentWindowId();
    const tabs = await chrome.tabs.query({ windowId });
    const blank = tabs.length === 1 && tabs[0].url === 'about:blank' ? tabs[0] : null;
    // tabs.create에 active: true를 주면 크롬이 창을 앞으로 가져오므로, 비활성으로 만든 뒤 활성화합니다.
    let tab = blank ? await chrome.tabs.update(blank.id, { url }) : await chrome.tabs.create({ windowId, url, active: false });
    tab = await chrome.tabs.update(tab.id, { active: true });
    await chrome.storage.session.set({ currentTab: tab.id });
    const t = await waitLoaded(tab.id);
    return `[${t.id}] ${t.title} — ${t.url}`;
  },

  async go(a) {
    const url = normalizeUrl(a.argv?.[0]);
    const tabId = await resolveTab(a);
    await chrome.tabs.update(tabId, { url });
    const t = await waitLoaded(tabId);
    return `[${t.id}] ${t.title} — ${t.url}`;
  },

  async back(a) {
    const tabId = await resolveTab(a);
    await chrome.tabs.goBack(tabId);
    const t = await waitLoaded(tabId);
    return `[${t.id}] ${t.title} — ${t.url}`;
  },

  async use(a) {
    const id = Number(a.argv?.[0]);
    const tabId = await resolveTab({ tab: id, __cmd: 'use' });
    return `${tabId}번 탭을 활성화했습니다.`;
  },

  async close(a) {
    const tabId = await resolveTab(a);
    await chrome.tabs.remove(tabId);
    return `${tabId}번 탭을 닫았습니다.`;
  },

  // 최상위 문서, 열린 Shadow DOM, 화면에 보이는 iframe(다른 사이트 포함)의 요소를 한 번에 보여 줍니다.
  async snap(a) {
    const tabId = await resolveTab(a);
    const s = st(tabId);
    const frames = await listFrames(tabId);
    const top = await evalMain(tabId, '({ w: innerWidth, h: innerHeight })');
    const memo = new Map();
    const refFrames = new Map();
    const out = [];
    let count = 0;
    for (const f of frames) {
      let off = false;
      if (!f.isMain) {
        const o = await frameOrigin(tabId, frames, f, memo).catch(() => null);
        if (!o || o.w < 1 || o.h < 1) continue; // 보이지 않는 iframe
        off = o.x + o.w < 0 || o.y + o.h < 0 || o.x > top.w || o.y > top.h;
        if (off && !a.all) continue;
      }
      const r = await evalIn(tabId, f, pageSnapshot, { all: !!a.all, start: count, main: f.isMain })
        .catch((e) => ({ text: `(이 프레임을 읽을 수 없습니다: ${e.message})`, refs: [] }));
      for (const ref of r.refs) refFrames.set(ref, f.key);
      count += r.refs.length;
      if (f.isMain) out.push(r.text);
      else if (r.text) out.push(`[iframe] ${f.url}${off ? ' (화면 밖)' : ''}\n${r.text.split('\n').map((l) => `  ${l}`).join('\n')}`);
    }
    s.refFrames = refFrames;
    return out.join('\n');
  },

  async click(a) {
    const tabId = await resolveTab(a);
    return clickTarget(tabId, a.argv?.[0], a.timeout);
  },

  // 첫 인자가 참조나 선택자이면 먼저 클릭해 포커스를 옮긴 뒤 입력합니다.
  async type(a) {
    const tabId = await resolveTab(a);
    const argv = a.argv || [];
    let text = argv.join(' ');
    let note = '';
    if (argv.length > 1 && (a.has_target || isRef(argv[0]) || isSelector(argv[0]))) {
      note = await clickTarget(tabId, argv[0], a.timeout);
      text = argv.slice(1).join(' ');
    }
    if (await isHidden(tabId)) {
      await domFallback(tabId, await focusFrame(tabId), pageDomType, { text, clear: !!a.clear });
      return `${text.length}자를 입력했습니다.${HIDDEN_NOTE}`;
    }
    if (a.clear) {
      await pressKey(tabId, 'Control+a');
      await pressKey(tabId, 'Backspace');
    }
    await cdp(tabId, 'Input.insertText', { text });
    return `${text.length}자를 입력했습니다.` + (note.includes('주의') ? ` ${note}` : '');
  },

  async press(a) {
    const tabId = await resolveTab(a);
    const combo = a.argv?.[0];
    if (!combo) throw new Error('누를 키가 필요합니다. 예: Enter, Control+a');
    const fallback = await pressKey(tabId, combo);
    return `${combo}를 눌렀습니다.` + (fallback ? HIDDEN_NOTE : '');
  },

  async scroll(a) {
    const tabId = await resolveTab(a);
    const v = a.argv?.[0];
    const dy = v == null || v === 'down' ? 600 : v === 'up' ? -600 : Number(v);
    if (!Number.isFinite(dy)) throw new Error('스크롤 양은 숫자, up, down 중 하나여야 합니다.');
    if (await isHidden(tabId)) {
      await evalMain(tabId, `scrollBy(0, ${dy})`);
    } else {
      const { w, h } = await evalMain(tabId, '({ w: innerWidth, h: innerHeight })');
      await cdp(tabId, 'Input.dispatchMouseEvent', { type: 'mouseWheel', x: w / 2, y: h / 2, deltaX: 0, deltaY: dy });
      await sleep(300);
    }
    return `스크롤 위치: ${await evalMain(tabId, 'Math.round(scrollY)')}`;
  },

  // 시간(ms), 텍스트, 선택자(text=, role=, css=), 주소(url=일부)를 기다립니다. --gone이면 사라질 때까지 기다립니다.
  async wait(a) {
    const v = (a.argv || []).join(' ');
    if (/^\d+$/.test(v)) { await sleep(Number(v)); return `${v}ms 기다렸습니다.`; }
    if (!v) throw new Error('기다릴 시간(ms), 텍스트, 선택자, url=주소 중 하나가 필요합니다.');
    const tabId = await resolveTab(a);
    const timeout = a.timeout ?? 10000;
    const end = Date.now() + timeout;
    const gone = !!a.gone;
    let check;
    if (v.startsWith('url=')) {
      check = async () => (await chrome.tabs.get(tabId)).url.includes(v.slice(4));
    } else if (isSelector(v)) {
      check = async () => {
        let n = 0;
        for (const f of await listFrames(tabId)) n += await evalIn(tabId, f, pageCount, v).catch((e) => { if (/선택자|형식/.test(e.message)) throw e; return 0; });
        return n > 0;
      };
    } else {
      const expr = `!!document.body && document.body.innerText.includes(${JSON.stringify(v)})`;
      check = async () => evalMain(tabId, expr).catch(() => false);
    }
    while (Date.now() < end) {
      if ((await check()) !== gone) return gone ? `"${v}"이 사라졌습니다.` : `"${v}"이 나타났습니다.`;
      await sleep(200);
    }
    throw new Error(`"${v}"이 ${timeout}ms 안에 ${gone ? '사라지지' : '나타나지'} 않았습니다.`);
  },

  async dialog(a) {
    const tabId = await resolveTab(a);
    const s = st(tabId);
    const d = s.dialog;
    if (!d) throw new Error('열린 대화상자가 없습니다.');
    const [action, ...rest] = a.argv || [];
    if (action !== 'accept' && action !== 'dismiss') throw new Error('dialog accept [입력값] 또는 dialog dismiss로 쓰십시오.');
    const params = { accept: action === 'accept' };
    if (rest.length) params.promptText = rest.join(' ');
    await send(tabId, d.sessionId, 'Page.handleJavaScriptDialog', params);
    s.dialog = null;
    return `${d.type} 대화상자를 ${params.accept ? '수락' : '거절'}했습니다.`;
  },

  async shot(a) {
    const tabId = await resolveTab(a);
    // 숨김 상태의 창은 화면을 그리지 않아 캡처가 끝나지 않으므로 먼저 확인합니다.
    // 최소화된 창은 restore 옵션이 있을 때만 잠시 복원했다가 다시 최소화합니다(화면에 잠시 나타납니다).
    let reminimize = null;
    if (!st(tabId).dialog && await isHidden(tabId)) {
      const { windowId } = await chrome.tabs.get(tabId);
      if ((await chrome.windows.get(windowId)).state === 'minimized') {
        if (!a.restore) throw new Error('에이전트 창이 최소화되어 있어 스크린샷을 찍을 수 없습니다. restore 옵션을 주면 창을 잠시 복원해 찍습니다.');
        await chrome.windows.update(windowId, { state: 'normal' });
        await sleep(300);
        reminimize = windowId;
      }
      if (await isHidden(tabId)) throw new Error('에이전트 창이 다른 창에 가려져 있어 스크린샷을 찍을 수 없습니다. handoff로 창을 보이게 하십시오.');
    }
    try {
      const { data } = await cdp(tabId, 'Page.captureScreenshot', { format: 'png' });
      return { png: data };
    } finally {
      if (reminimize != null) await chrome.windows.update(reminimize, { state: 'minimized' }).catch(() => {});
    }
  },

  async eval(a) {
    const tabId = await resolveTab(a);
    return evalMain(tabId, (a.argv || []).join(' '));
  },

  async reload() {
    const { winId } = await chrome.storage.session.get('winId');
    if (winId != null) await chrome.storage.local.set({ reloadWinId: winId });
    setTimeout(() => chrome.runtime.reload(), 100);
    return '확장 프로그램을 다시 불러옵니다.';
  },

  async handoff() {
    const winId = await agentWindowId();
    await chrome.windows.update(winId, { focused: true, drawAttention: true });
    return '에이전트 창을 앞으로 가져왔습니다. 사용자가 작업을 이어받을 수 있습니다.';
  },
};
