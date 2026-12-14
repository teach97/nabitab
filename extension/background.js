// Tabhand 확장: 네이티브 호스트가 보낸 명령을 에이전트 전용 창의 탭에 실행합니다.
const HOST = 'com.tabhand.host';
const attached = new Set();
const worlds = new Map(); // tabId -> 격리 실행 컨텍스트 id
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
let inflight = 0;
let idleTimer = null;
const openedNotes = []; // 명령 사이에 새로 열린 탭 안내

async function onMessage(msg) {
  inflight++;
  clearTimeout(idleTimer);
  let reply;
  try {
    const fn = COMMANDS[msg.cmd];
    if (!fn) throw new Error(`알 수 없는 명령입니다: ${msg.cmd}`);
    let result = await fn(msg.args || {});
    if (openedNotes.length && typeof result === 'string') result += `\n${openedNotes.splice(0).join('\n')}`;
    reply = { id: msg.id, ok: true, result };
  } catch (e) {
    reply = { id: msg.id, ok: false, error: String(e?.message || e) };
  }
  port?.postMessage(reply);
  if (--inflight === 0) idleTimer = setTimeout(detachAll, IDLE_DETACH_MS);
}

async function detachAll() {
  for (const tabId of [...attached]) {
    await chrome.debugger.detach({ tabId }).catch(() => {});
    attached.delete(tabId);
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

// ---- CDP ----

async function cdp(tabId, method, params = {}) {
  if (!attached.has(tabId)) {
    try { await chrome.debugger.attach({ tabId }, '1.3'); }
    catch (e) { if (!/already attached/i.test(e.message)) throw e; }
    attached.add(tabId);
  }
  return chrome.debugger.sendCommand({ tabId }, method, params);
}

chrome.debugger.onDetach.addListener((src) => {
  attached.delete(src.tabId);
  worlds.delete(src.tabId);
});

function unwrap(r) {
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result.value;
}

// 페이지의 메인 월드에서 실행합니다(eval, 대기 조건 등).
// Runtime.enable을 호출하지 않아 CDP 탐지 흔적을 줄입니다.
async function evalMain(tabId, expression) {
  return unwrap(await cdp(tabId, 'Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }));
}

// 페이지 스크립트가 볼 수 없는 격리 월드에서 실행합니다(스냅샷, 참조 위치 계산).
async function evalIsolated(tabId, fn, arg) {
  const expression = `(${fn.toString()})(${JSON.stringify(arg ?? null)})`;
  for (let attempt = 0; attempt < 2; attempt++) {
    let ctx = worlds.get(tabId);
    if (ctx == null) {
      const { frameTree } = await cdp(tabId, 'Page.getFrameTree');
      ({ executionContextId: ctx } = await cdp(tabId, 'Page.createIsolatedWorld', { frameId: frameTree.frame.id, worldName: 'tabhand' }));
      worlds.set(tabId, ctx);
    }
    try {
      return unwrap(await cdp(tabId, 'Runtime.evaluate', { expression, contextId: ctx, returnByValue: true, awaitPromise: true }));
    } catch (e) {
      if (attempt === 0 && /context/i.test(e.message)) { worlds.delete(tabId); continue; }
      throw e;
    }
  }
}

// ---- 페이지 안에서 실행되는 함수(격리 월드) ----

function pageSnapshot(all) {
  const ROLES = new Set(['button', 'link', 'textbox', 'searchbox', 'checkbox', 'radio', 'combobox', 'listbox', 'option',
    'menuitem', 'menuitemcheckbox', 'menuitemradio', 'tab', 'switch', 'slider', 'spinbutton', 'heading', 'dialog', 'file', 'clickable']);
  const refs = new Map();
  globalThis.__tabhand = refs;
  const vw = innerWidth, vh = innerHeight;
  const clean = (s) => (s || '').replace(/\s+/g, ' ').trim();
  const cut = (s) => (s.length > 80 ? s.slice(0, 79) + '…' : s);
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
  const nameOf = (el, role) => {
    let n = el.getAttribute('aria-label');
    if (!n) {
      const ids = el.getAttribute('aria-labelledby');
      if (ids) n = ids.split(' ').map((id) => document.getElementById(id)?.innerText || '').join(' ');
    }
    if (!n && el.labels?.length) n = el.labels[0].innerText;
    if (!n && role !== 'textbox' && role !== 'searchbox') n = el.innerText;
    if (!n) {
      n = el.getAttribute('placeholder') || el.getAttribute('title') || el.getAttribute('alt') || el.querySelector('img[alt]')?.alt
        || el.querySelector('[aria-label]')?.getAttribute('aria-label') || el.querySelector('svg title')?.textContent || '';
    }
    return cut(clean(n));
  };
  const lines = [];
  const limit = all ? 2000 : 300;
  for (const el of document.querySelectorAll('body *')) {
    const role = roleOf(el);
    if (!role || !ROLES.has(role)) continue;
    if (el.closest('[aria-hidden="true"],[inert]')) continue;
    const rect = el.getBoundingClientRect();
    if (rect.width < 1 || rect.height < 1) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || cs.display === 'none') continue;
    const off = rect.bottom < 0 || rect.top > vh || rect.right < 0 || rect.left > vw;
    if (off && !all) continue;
    const name = nameOf(el, role);
    if (!name && role === 'clickable') continue;
    const ref = 'e' + (refs.size + 1);
    refs.set(ref, el);
    let line = `[${ref}] ${role}`;
    if (name) line += ` "${name}"`;
    const value = el.isContentEditable ? el.innerText : el.value;
    if ((role === 'textbox' || role === 'searchbox' || role === 'combobox') && clean(value)) line += ` value="${cut(clean(value))}"`;
    if (el.checked || el.getAttribute('aria-checked') === 'true') line += ' checked';
    if (el.hasAttribute('aria-expanded')) line += ` expanded=${el.getAttribute('aria-expanded')}`;
    if (el.disabled || el.getAttribute('aria-disabled') === 'true') line += ' disabled';
    if (role === 'link') {
      const h = el.getAttribute('href');
      if (h && !h.startsWith('javascript:')) line += ` -> ${cut(h)}`;
    }
    if (off) line += ' (화면 밖)';
    lines.push(line);
    if (lines.length >= limit) { lines.push(`… ${limit}개에서 잘렸습니다.`); break; }
  }
  const maxScroll = Math.max(0, document.documentElement.scrollHeight - vh);
  return [`url: ${location.href}`, `title: ${document.title}`, `scroll: ${Math.round(scrollY)}/${maxScroll}`, ...lines].join('\n');
}

function pageLocate(ref) {
  const el = globalThis.__tabhand?.get(ref);
  if (!el || !el.isConnected) return { error: `${ref} 참조가 만료되었습니다. snap을 다시 실행하십시오.` };
  el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
  const r = el.getBoundingClientRect();
  const x = r.left + r.width / 2, y = r.top + r.height / 2;
  const hit = document.elementFromPoint(x, y);
  const covered = hit && hit !== el && !el.contains(hit) && !hit.contains(el)
    ? `${hit.localName}${hit.getAttribute('aria-label') ? ` "${hit.getAttribute('aria-label')}"` : ''}` : null;
  return { x, y, covered };
}

// 창이 가려져 페이지가 숨김 상태일 때 쓰는 DOM 이벤트 대체 경로입니다(isTrusted는 false가 됩니다).
function pageDomClick(t) {
  const el = t.ref ? globalThis.__tabhand?.get(t.ref) : document.elementFromPoint(t.x, t.y);
  if (!el || !el.isConnected) return { error: t.ref ? `${t.ref} 참조가 만료되었습니다. snap을 다시 실행하십시오.` : '해당 좌표에 요소가 없습니다.' };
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

function pageDomType(t) {
  const el = document.activeElement;
  if (el && (el.localName === 'input' || el.localName === 'textarea')) {
    const proto = el.localName === 'input' ? HTMLInputElement.prototype : HTMLTextAreaElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, (t.clear ? '' : el.value) + t.text);
    el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: t.text }));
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

function pageDomPress(t) {
  const el = document.activeElement || document.body;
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

async function domFallback(tabId, fn, arg) {
  const r = await evalIsolated(tabId, fn, arg);
  if (r?.error) throw new Error(r.error);
}

// ---- 입력 ----

async function mouseClick(tabId, x, y) {
  await cdp(tabId, 'Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
  await cdp(tabId, 'Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 });
  await cdp(tabId, 'Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 });
}

async function clickTarget(tabId, target) {
  if (!target) throw new Error('클릭할 참조(e12) 또는 좌표(x,y)가 필요합니다.');
  const m = /^(-?[\d.]+),(-?[\d.]+)$/.exec(target);
  if (await isHidden(tabId)) {
    await domFallback(tabId, pageDomClick, m ? { x: +m[1], y: +m[2] } : { ref: target });
    return `${target}을 클릭했습니다.${HIDDEN_NOTE}`;
  }
  if (m) { await mouseClick(tabId, +m[1], +m[2]); return `(${m[1]}, ${m[2]})을 클릭했습니다.`; }
  const loc = await evalIsolated(tabId, pageLocate, target);
  if (loc.error) throw new Error(loc.error);
  await mouseClick(tabId, loc.x, loc.y);
  return `${target}을 클릭했습니다.` + (loc.covered ? ` 주의: 해당 위치를 ${loc.covered} 요소가 가리고 있습니다.` : '');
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
    await domFallback(tabId, pageDomPress, { key, code, modifiers });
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
    worlds.delete(tab.id);
    const t = await waitLoaded(tab.id);
    return `[${t.id}] ${t.title} — ${t.url}`;
  },

  async go(a) {
    const url = normalizeUrl(a.argv?.[0]);
    const tabId = await resolveTab(a);
    await chrome.tabs.update(tabId, { url });
    worlds.delete(tabId);
    const t = await waitLoaded(tabId);
    return `[${t.id}] ${t.title} — ${t.url}`;
  },

  async back(a) {
    const tabId = await resolveTab(a);
    await chrome.tabs.goBack(tabId);
    worlds.delete(tabId);
    const t = await waitLoaded(tabId);
    return `[${t.id}] ${t.title} — ${t.url}`;
  },

  async use(a) {
    const id = Number(a.argv?.[0]);
    const tabId = await resolveTab({ tab: id });
    return `${tabId}번 탭을 활성화했습니다.`;
  },

  async close(a) {
    const tabId = await resolveTab(a);
    await chrome.tabs.remove(tabId);
    return `${tabId}번 탭을 닫았습니다.`;
  },

  async snap(a) {
    const tabId = await resolveTab(a);
    return evalIsolated(tabId, pageSnapshot, !!a.all);
  },

  async click(a) {
    const tabId = await resolveTab(a);
    return clickTarget(tabId, a.argv?.[0]);
  },

  async type(a) {
    const tabId = await resolveTab(a);
    const argv = a.argv || [];
    let text = argv.join(' ');
    let note = '';
    if (argv.length > 1 && /^e\d+$/.test(argv[0])) {
      note = await clickTarget(tabId, argv[0]);
      text = argv.slice(1).join(' ');
    }
    if (await isHidden(tabId)) {
      await domFallback(tabId, pageDomType, { text, clear: !!a.clear });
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

  async wait(a) {
    const v = (a.argv || []).join(' ');
    if (/^\d+$/.test(v)) { await sleep(Number(v)); return `${v}ms 기다렸습니다.`; }
    if (!v) throw new Error('기다릴 시간(ms) 또는 텍스트가 필요합니다.');
    const tabId = await resolveTab(a);
    const end = Date.now() + (a.timeout ?? 10000);
    const expr = `!!document.body && document.body.innerText.includes(${JSON.stringify(v)})`;
    while (Date.now() < end) {
      if (await evalMain(tabId, expr).catch(() => false)) return `"${v}" 텍스트가 나타났습니다.`;
      await sleep(250);
    }
    throw new Error(`"${v}" 텍스트가 시간 안에 나타나지 않았습니다.`);
  },

  async shot(a) {
    const tabId = await resolveTab(a);
    // 숨김 상태의 창은 화면을 그리지 않아 캡처가 끝나지 않으므로 먼저 확인합니다.
    // 최소화된 창은 restore 옵션이 있을 때만 잠시 복원했다가 다시 최소화합니다(화면에 잠시 나타납니다).
    let reminimize = null;
    if (await isHidden(tabId)) {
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
