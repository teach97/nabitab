// Nabitab 확장: 네이티브 호스트가 보낸 명령을 에이전트 전용 창의 탭에 실행합니다.
const HOST = 'com.nabitab.host';
const attached = new Set();
const worlds = new Map(); // `${tabId}|${frameKey}` -> 격리 실행 컨텍스트 id
const tabState = new Map(); // tabId -> { sessions, dialog, refFrames, focusFrameKey }
let port = null;

function connect() {
  port = chrome.runtime.connectNative(HOST);
  port.onMessage.addListener(onMessage);
  sendHello();
  port.onDisconnect.addListener(() => {
    console.warn('호스트 연결이 끊어졌습니다:', chrome.runtime.lastError?.message);
    port = null;
    endChats(T('Nabitab 호스트와 연결이 끊어졌습니다.', 'Lost the connection to the Nabitab host.', 'Nabitab ホストとの接続が切れました。', '与 Nabitab 主机的连接已断开。'));
    setTimeout(connect, 3000);
  });
}
connect();

// 크롬은 열린 문서가 없는 확장을 가장 낮은 우선순위로 돌려, PC가 바쁘면 명령에 수십 초씩 답하지 못합니다.
// 보이지 않는 빈 문서를 하나 열어 두면 보통 우선순위를 유지합니다(이미 열려 있으면 나는 오류는 무시합니다).
chrome.offscreen.createDocument({ url: 'offscreen.html', reasons: ['WORKERS'], justification: 'Keeps the extension responsive to agent commands while the computer is under heavy load.' }).catch(() => {});

// ---- 확장 → 호스트 요청(에이전트 원클릭 연결 등) ----
let hostSeq = 0;
const hostWaits = new Map();
function hostRequest(op, agent, extra = {}) {
  if (!port) return Promise.reject(new Error(T('Nabitab 호스트가 연결되어 있지 않습니다. nabitab install을 실행했는지 확인하십시오.', 'The Nabitab host is not connected. Check that you ran nabitab install.', 'Nabitab ホストが接続されていません。nabitab install を実行したか確認してください。', 'Nabitab 主机未连接。请确认已运行 nabitab install。')));
  const id = ++hostSeq;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      hostWaits.delete(id);
      reject(new Error(T('호스트가 답하지 않습니다. 최신 Nabitab을 설치(nabitab install)한 뒤 확장을 다시 불러오십시오.', 'The host is not responding. Install the latest Nabitab (nabitab install), then reload the extension.', 'ホストが応答しません。最新の Nabitab をインストール(nabitab install)してから、拡張機能を再読み込みしてください。', '主机没有响应。请安装最新版 Nabitab（nabitab install）后重新加载扩展。')));
    }, 30000);
    hostWaits.set(id, (m) => {
      clearTimeout(timer);
      m.ok ? resolve(m.result) : reject(new Error(m.error));
    });
    port.postMessage({ hostReq: id, op, agent, ...extra });
  });
}

// ---- 사이드 채팅 ----
// 사이드 패널(ui/sidepanel.html)이 포트로 질문을 보내면 호스트가 Claude Code를 실행하고, 진행 사건을 그 포트로 돌려줍니다.
// 패널을 닫으면 진행 중인 질문을 멈춥니다.
const chatPorts = new Map(); // 호스트 요청 번호 -> 패널 포트
function postSafe(p, m) { try { p.postMessage(m); } catch { /* 패널이 이미 닫혔습니다. */ } }
function endChats(error) {
  for (const [id, p] of chatPorts) { hostWaits.delete(id); postSafe(p, { done: true, ok: false, error }); }
  chatPorts.clear();
}
function stopChat(id) {
  if (id != null && port) port.postMessage({ hostReq: ++hostSeq, op: 'chatStop', chat: id });
}
chrome.runtime.onConnect.addListener((p) => {
  if (p.name !== 'nabitab-chat' || p.sender?.id !== chrome.runtime.id || !p.sender.url?.startsWith(chrome.runtime.getURL('ui/sidepanel.html'))) return;
  let current = null;
  p.onMessage.addListener((m) => {
    if (m?.stop) return stopChat(current);
    if (!m?.send) return;
    if (!port) return postSafe(p, { done: true, ok: false, error: T('Nabitab 호스트가 연결되어 있지 않습니다.', 'The Nabitab host is not connected.', 'Nabitab ホストが接続されていません。', 'Nabitab 主机未连接。') });
    const id = ++hostSeq;
    current = id;
    chatPorts.set(id, p);
    hostWaits.set(id, (r) => {
      chatPorts.delete(id);
      if (current === id) current = null;
      postSafe(p, { done: true, ok: r.ok, result: r.result, error: r.error });
    });
    const { prompt, session, agent, model, effort, mode, images } = m.send;
    // "열린 탭 먼저 쓰기"를 켜면 에이전트에게 사용자 탭부터 찾으라고 알립니다.
    settings().then((st) => port?.postMessage({ hostReq: id, op: 'chat', prompt, session, agent, model, effort, mode, images, userTabsFirst: st.preferUserTabs && st.userTabs === 'allow' }));
  });
  p.onDisconnect.addListener(() => stopChat(current));
});
// 사이드 패널은 사용자 동작(단축키, 우클릭 메뉴, 패널의 채팅 버튼)에서만 열 수 있습니다.
function openChat(windowId) {
  if (windowId != null) chrome.sidePanel.open({ windowId }).catch((e) => console.warn('사이드 패널을 열지 못했습니다:', e?.message));
}
chrome.commands.onCommand.addListener((cmd, tab) => { if (cmd === 'open-chat') openChat(tab?.windowId); });

// ---- 설정(팝업·설정 페이지에서 바꿉니다) ----
const DEFAULT_SETTINGS = {
  blocked: [], // 에이전트가 손대지 못할 사이트(도메인)
  approval: 'ask', // 민감한 동작(보내기·게시·결제·삭제 등): allow(전부 허용) · ask(금전 관련 동작과 되돌릴 수 없는 동작만 묻기) · block(아예 막기)
  reclaim: 'auto', // 사용자에게 넘어간 작업 공간을 에이전트가 되찾을 때: auto(바로) · ask(사용자 승인)
  ownPages: 'ask', // 에이전트가 Nabitab 패널·설정 화면을 열거나 조작할 때: allow · ask(사용자 승인) · block
  userTabs: 'allow', // 사용자가 쓰는 일반 탭을 에이전트가 읽고 조작할 수 있는지: allow · block
  preferUserTabs: false, // 열린 탭 먼저 쓰기: 에이전트가 연 주소를 이미 보여 주는 사용자 탭이 있으면 새로 열지 않고 그 탭을 알려 줍니다(userTabs가 allow일 때만)
  detachNow: false, // 명령이 끝나면 디버거를 바로 끊습니다(끄면 30초 뒤)
  muteTabs: true, // 에이전트 탭 음소거
  glow: true, // 에이전트 창 가장자리 빛
  pillPos: 'bottom', // 상태 표시 위치: bottom · top
  placement: 'auto', // 새 에이전트 창: auto(다른 모니터 우선) · minimized
  autoCloseMin: 0, // 명령이 없는 작업 공간을 닫기까지의 분(0: 닫지 않음)
  notifyChallenge: true, // CAPTCHA·인증 화면 알림
  notifyApproval: true, // 승인 요청 알림
  logActions: true, // 동작 기록
  lang: '', // 화면 언어(빈 값: 브라우저 언어)
};
let settingsCache = null;
async function settings() {
  if (!settingsCache) {
    settingsCache = { ...DEFAULT_SETTINGS, ...((await chrome.storage.local.get('settings')).settings || {}) };
    // 예전 값: off(묻지 않음) → allow, sns·all(묻기) → ask
    settingsCache.approval = { off: 'allow', sns: 'ask', all: 'ask' }[settingsCache.approval] || settingsCache.approval;
  }
  return settingsCache;
}
function uiLang(set) {
  const l = (set.lang || chrome.i18n.getUILanguage() || 'en').slice(0, 2);
  return ['ko', 'ja', 'zh'].includes(l) ? l : 'en';
}
// 에이전트·CLI에 돌려주는 문구의 언어입니다. 설정의 화면 언어를 따르며, 설정이 바뀌면 다시 읽고 호스트에도 알립니다.
let LANG = uiLang({ lang: '' });
// 시작하자마자 connect()가 부르므로 끌어올려지는 함수 선언으로 둡니다(LANG은 await 뒤에 바꿉니다).
async function refreshLang() { await null; LANG = uiLang(await settings()); }
refreshLang();
// T('한국어', 'English', '日本語', '中文'): 지금 언어의 문구를 고릅니다.
const T = (ko, en, ja, zh) => ({ ko, en, ja, zh })[LANG] ?? en;
chrome.storage.onChanged.addListener((c, area) => {
  if (area !== 'local') return;
  if (c.pace) paceCache = null;
  if (c.settings) {
    settingsCache = null;
    refreshLang().then(sendHello);
    ready.then(() => { for (const name of spaces.keys()) refreshSpaceUi(name); });
    // 음소거 설정을 바꾸면 이미 열린 에이전트 탭에도 바로 적용합니다.
    const muted = c.settings.newValue?.muteTabs ?? true;
    if (muted !== (c.settings.oldValue?.muteTabs ?? true)) ready.then(() => muteOpenTabs(muted));
  }
});
const hostIn = (host, list) => list.some((h) => host === h || host.endsWith(`.${h}`));
const hostOf = (url) => { try { return new URL(url).hostname; } catch { return ''; } };
const OWN_PAGES = 'nabitab-ui';
async function blockedSite(url) {
  if (url?.startsWith(chrome.runtime.getURL(''))) return OWN_PAGES;
  const host = hostOf(url);
  return host && hostIn(host, (await settings()).blocked) ? host : null;
}

// ---- 동작 기록(설정 > 기록) ----
// 입력한 글자와 실행한 코드는 길이만 남깁니다.
const LOG_MAX = 1000;
let logBuf = null;
let logTimer = null;
async function logAction(msg, reply, ms, url) {
  if (!(await settings()).logActions || !msg.cmd || ['status', 'spaces', 'tabs'].includes(msg.cmd)) return;
  const argv = [...(msg.args?.argv || [])];
  if (['type', 'paste', 'eval'].includes(msg.cmd) && argv.length) argv[argv.length - 1] = T(`(${String(argv.at(-1)).length}자)`, `(${String(argv.at(-1)).length} chars)`, `(${String(argv.at(-1)).length} 文字)`, `(${String(argv.at(-1)).length} 字)`);
  if (!logBuf) logBuf = (await chrome.storage.local.get('actionLog')).actionLog || [];
  logBuf.push({ t: Date.now(), space: msg.args?.space || DEFAULT_SPACE, cmd: msg.cmd, argv: argv.map((v) => String(v).slice(0, 120)), site: hostOf(url || ''), ok: reply.ok, ms, error: reply.ok ? undefined : String(reply.error).slice(0, 200) });
  if (logBuf.length > LOG_MAX) logBuf.splice(0, logBuf.length - LOG_MAX);
  clearTimeout(logTimer);
  logTimer = setTimeout(() => chrome.storage.local.set({ actionLog: logBuf }), 1000);
}

// ---- 알림 ----
function notify(id, title, message) {
  chrome.notifications?.create(id, { type: 'basic', iconUrl: 'icons/icon-128.png', title, message, priority: 2 }, () => void chrome.runtime.lastError);
}
// 알림을 누르면 그 작업 공간의 창을 앞으로 가져옵니다. 알림 id는 "종류:공간 이름"입니다.
chrome.notifications?.onClicked.addListener(async (id) => {
  const name = id.split(':').slice(1).join(':');
  const s = spaces.get(name);
  if (s) await chrome.windows.update(s.winId, { focused: true, state: 'normal' }).catch(() => {});
  chrome.notifications.clear(id);
});

// ---- 명령이 없는 작업 공간 자동 닫기 ----
chrome.alarms?.create('autoclose', { periodInMinutes: 1 });
chrome.alarms?.onAlarm.addListener(async (al) => {
  if (al.name !== 'autoclose') return;
  const min = (await settings()).autoCloseMin;
  if (!min) return;
  await ready;
  for (const [name, s] of [...spaces]) {
    if (!s.busy && !s.userOwned && !s.approval && Date.now() - (s.lastUsed || 0) > min * 60000) await closeSpace(name);
  }
});

// 크롬 프로필마다 이 확장이 따로 실행되므로, 프로필을 구분하는 ID를 처음 한 번 만들어 둡니다.
// 호스트는 hello를 받은 뒤 프로필별 연결 정보 파일을 씁니다.
async function profileInfo() {
  let { profileId, profileName = '' } = await chrome.storage.local.get(['profileId', 'profileName']);
  if (!profileId) {
    profileId = 'p' + [...crypto.getRandomValues(new Uint8Array(4))].map((b) => b.toString(16).padStart(2, '0')).join('');
    await chrome.storage.local.set({ profileId });
  }
  return { id: profileId, name: profileName };
}

async function sendHello() {
  await refreshLang();
  const hello = { ...(await profileInfo()), lang: LANG };
  port?.postMessage({ hello });
}

// 창 번호는 브라우저를 다시 시작하면 다른 창을 가리킬 수 있으므로 넘겨 둔 값을 버립니다.
chrome.runtime.onStartup.addListener(() => chrome.storage.local.remove(['reloadSpaces', 'reloadGuests', 'reloadWinId']));

// 명령이 없는 동안에는 디버거를 떼어 크롬 상단의 디버깅 안내 바가 사라지게 합니다.
const IDLE_DETACH_MS = 30000;
// 선택자·참조 대상이 나타나고 조작 가능해질 때까지 기다리는 기본 시간입니다.
const DEFAULT_TIMEOUT = 5000;
// 대화상자가 열려 있는 동안 실행할 수 있는 명령입니다. 나머지는 페이지가 멈춰 있으므로 먼저 대화상자를 처리해야 합니다.
const DIALOG_OK = new Set(['task', 'status', 'tabs', 'use', 'close', 'dialog', 'shot', 'handoff', 'reload', 'downloads', 'spaces', 'release']);
let inflight = 0;
let idleTimer = null;
const dialogWaiters = new Set();
const eventWaiters = new Set(); // { tabId, method, resolve }
const downloads = []; // 에이전트 탭에서 시작된 다운로드
let lastCommandAt = 0;

// 동작 간격 제한: SNS 계정 보호를 위해, 규칙에 맞는 사이트에서는 쓰기 동작 사이에 무작위 간격을 둡니다.
// 사람이 낼 수 없는 연타(특히 batch)를 막는 것이 목적입니다. 규칙은 chrome.storage.local의 pace에 저장합니다.
// 작업 공간을 사용자가 쓰는 동안에도 쓸 수 있는 명령(읽기와 관리)입니다.
// 탭을 보지 않는 명령입니다(막은 사이트 확인을 하지 않습니다).
const NO_TAB = new Set(['inbox', 'task', 'status', 'tabs', 'spaces', 'release', 'reclaim', 'handoff', 'reload', 'profile', 'pace', 'downloads', 'close', 'use', 'open', 'go']);
// 마우스 입력을 보낼 수 있는 명령: 도는 동안 창의 상태 표시가 클릭을 통과시켜, 에이전트의 클릭이 표시에 걸리지 않게 합니다.
const POINTER = new Set(['click', 'dblclick', 'hover', 'drag', 'select', 'upload', 'type', 'paste', 'scroll', 'mouse', 'cdp']);
const USER_OK = new Set(['inbox', 'task', 'status', 'tabs', 'spaces', 'snap', 'text', 'extract', 'shot', 'downloads', 'net', 'log', 'pdf', 'profile', 'pace', 'release', 'reclaim', 'handoff', 'reload']);
const PACED = new Set(['click', 'dblclick', 'drag', 'type', 'paste', 'press', 'select', 'upload']);
const DEFAULT_PACE = { 'instagram.com': [1000, 3000], 'x.com': [1000, 3000], 'facebook.com': [1000, 3000], 'threads.com': [1000, 3000] };
const paceLast = new Map(); // 규칙(호스트) -> 마지막 쓰기 동작 시각(예약된 시각 포함)

let paceCache = null;
async function paceRules() {
  if (!paceCache) paceCache = (await chrome.storage.local.get('pace')).pace || DEFAULT_PACE;
  return paceCache;
}

// 명령 대상 탭의 사이트가 규칙에 맞으면 앞 동작으로부터 간격이 찰 때까지 기다리고, 기다린 시간을 돌려줍니다.
// 작업 공간이 여러 개여도 같은 사이트(같은 계정)의 동작은 하나의 간격을 공유합니다.
async function pace(a, scale = 1) {
  const tabId = await resolveTab(a).catch(() => null);
  if (tabId == null) return null;
  let host;
  try { host = new URL(a.__url).hostname; } catch { return null; }
  const rules = await paceRules();
  const rule = Object.keys(rules).find((h) => host === h || host.endsWith(`.${h}`));
  if (!rule) return null;
  const [min, max] = rules[rule].map((v) => v * scale);
  const now = Date.now();
  const last = paceLast.get(rule);
  const at = last == null ? now : Math.max(now, last + min + Math.random() * (max - min));
  paceLast.set(rule, at);
  if (at > now) await sleep(at - now);
  return at > now ? { rule, ms: at - now } : null;
}

// 탭에서 일하는 명령이 오면 그 작업 공간을 쓰는 에이전트를 적어 두고, 끝났다는 표시를 거둡니다(일을 다시 시작한 것이므로).
function noteWork(space, msg) {
  if (NO_TAB.has(msg.cmd) && msg.cmd !== 'open' && msg.cmd !== 'go') return;
  tasks.set(space, { ...tasks.get(space), agent: String(msg.args?.agent || '').slice(0, 40), done: null });
}

async function onMessage(msg) {
  if (msg.chat != null) {
    const p = chatPorts.get(msg.chat);
    if (p) postSafe(p, { ev: msg.ev });
    return;
  }
  if (msg.hostRes != null) {
    hostWaits.get(msg.hostRes)?.(msg);
    hostWaits.delete(msg.hostRes);
    return;
  }
  const started = Date.now();
  let busySpace = null;
  let busyTab = null;
  let guest = null;
  inflight++;
  lastCommandAt = Date.now();
  clearTimeout(idleTimer);
  let reply;
  try {
    const fn = COMMANDS[msg.cmd];
    if (!fn) throw new Error(T(`알 수 없는 명령입니다: ${msg.cmd}`, `Unknown command: ${msg.cmd}`, `不明なコマンドです: ${msg.cmd}`, `未知命令：${msg.cmd}`));
    const space = msg.args?.space || DEFAULT_SPACE;
    if (!SPACE_NAME.test(space)) throw new Error(T(`작업 공간 이름은 영문·숫자·_.-로 40자까지 쓸 수 있습니다: ${space}`, `Workspace names may use letters, digits, and _.- up to 40 characters: ${space}`, `作業スペース名には英数字と _.- を 40 文字まで使えます: ${space}`, `工作区名称只能使用字母、数字和 _.-，最多 40 个字符：${space}`));
    await ready;
    const owned = workOf(space)?.userOwned;
    if (owned && !USER_OK.has(msg.cmd)) {
      const why = owned === 'user' ? T('사용자가 창을 직접 조작하기 시작했습니다', 'the user started using the window directly', 'ユーザーがウィンドウを直接操作し始めました', '用户开始直接操作窗口')
        : owned === 'stopped' ? T('사용자가 Stop 버튼으로 에이전트를 멈췄습니다', 'the user stopped the agent with the Stop button', 'ユーザーが Stop ボタンでエージェントを停止しました', '用户用 Stop 按钮停止了代理')
        : T('handoff로 사용자에게 넘겼습니다', 'it was handed to the user with handoff', 'handoff でユーザーに渡しました', '已通过 handoff 交给用户');
      throw new Error(T(`${space} 작업 공간은 사용자가 쓰는 중입니다(${why}). 사용자가 끝났다고 하면 reclaim으로 되찾은 뒤 계속하십시오. 읽기 명령(snap, text, extract, shot, tabs)은 쓸 수 있습니다.`,
        `The user is using the ${space} workspace (${why}). When the user says they are done, take it back with reclaim and continue. Read commands (snap, text, extract, shot, tabs) still work.`,
        `${space} 作業スペースはユーザーが使用中です(${why})。ユーザーが終わったと言ったら reclaim で取り戻してから続けてください。読み取りコマンド(snap, text, extract, shot, tabs)は使えます。`,
        `${space} 工作区用户正在使用（${why}）。用户说完成后，请用 reclaim 收回再继续。读取命令（snap, text, extract, shot, tabs）仍可使用。`));
    }
    // 조작 명령이 도는 동안에는 창 표시를 '작업 중'으로 바꿉니다. 상태 표시가 클릭을 통과시키는 것은 마우스 입력을 실제로 보내는 동안뿐이고(inputGate),
    // 나머지 시간에는 사용자가 표시를 누르거나 끌 수 있습니다.
    busySpace = !USER_OK.has(msg.cmd) && spaces.get(space);
    noteWork(space, msg);
    if (busySpace) {
      busySpace.busy = (busySpace.busy || 0) + 1;
      if (POINTER.has(msg.cmd)) busySpace.pointer = (busySpace.pointer || 0) + 1;
      busyTab = busySpace.currentTab;
      await ensureUi(busyTab, space);
    }
    const args = { ...(msg.args || {}), space, __cmd: msg.cmd };
    if (spaces.has(space)) spaces.get(space).lastUsed = Date.now();
    // 설정의 '손대지 못할 사이트'는 이동도, 그 사이트 탭에서의 읽기·조작도 막습니다. 기록을 끝내는 것(net stop, log stop)은 내용을 읽지 않으므로 막지 않습니다.
    const endsRecording = ['net', 'log'].includes(msg.cmd) && args.argv?.[0] === 'stop';
    const blockedHost = ['open', 'go', 'crawl'].includes(msg.cmd) ? await blockedSite(normalizeUrl(args.argv?.[0] || '')) : !NO_TAB.has(msg.cmd) && !endsRecording && (spaces.has(space) || args.tab != null) && (await resolveTab(args).catch(() => null)) != null ? await blockedSite(args.__url) : null;
    // Nabitab 패널·설정 화면은 설정(안전 > Nabitab 설정 접근)에 따라 막거나 사용자 승인을 받습니다.
    if (blockedHost === OWN_PAGES) await approveOwnPages(space);
    else if (blockedHost) throw new Error(T(`${blockedHost}는 사용자가 설정에서 에이전트 접근을 막은 사이트입니다. 이 사이트에서는 작업할 수 없습니다.`, `The user blocked agent access to ${blockedHost} in settings. You cannot work on this site.`, `${blockedHost} はユーザーが設定でエージェントのアクセスを禁止したサイトです。このサイトでは作業できません。`, `用户已在设置中禁止代理访问 ${blockedHost}。无法在此网站上操作。`));
    // 작업 공간 창 없이 사용자 탭을 다루는 명령이면 패널에서 보고 멈출 수 있게 적어 둡니다.
    if (args.tab != null && (!NO_TAB.has(msg.cmd) || msg.cmd === 'go')) await resolveTab(args).catch(() => null);
    if (args.__userTab && !spaces.has(space)) {
      const g = (guest = guests.get(space) || { busy: 0, userOwned: false });
      const moved = g.tabId !== args.__tabId;
      Object.assign(g, { tabId: args.__tabId, busy: g.busy + 1, lastUsed: Date.now() });
      guests.set(space, g);
      if (moved) await saveSpaces();
    }
    const paced = PACED.has(msg.cmd) || ((msg.cmd === 'mouse' || msg.cmd === 'key') && args.argv?.[0] === 'down');
    const waited = paced ? await pace(args) : null;
    // 호스트가 이미 시간 초과로 알린 명령을 뒤늦게 실행하면, 에이전트가 다시 보낸 명령과 겹쳐 두 번 처리됩니다.
    if (msg.until && Date.now() > msg.until) throw new Error(T('시간이 지나 실행하지 않은 명령입니다.', 'This command expired before it could run.', '時間切れのため実行しなかったコマンドです。', '该命令已超时，未执行。'));
    let result = await raceDialog(fn(args), msg.cmd);
    msg.__url = args.__url;
    if (waited && typeof result === 'string') result += T(` (동작 간격 제한: ${waited.rule}에서 ${(waited.ms / 1000).toFixed(1)}초 기다렸습니다)`, ` (rate limit: waited ${(waited.ms / 1000).toFixed(1)}s on ${waited.rule})`, ` (動作間隔の制限: ${waited.rule} で ${(waited.ms / 1000).toFixed(1)} 秒待ちました)`, ` (操作间隔限制：在 ${waited.rule} 等待了 ${(waited.ms / 1000).toFixed(1)} 秒)`);
    const notes = spaces.get(space)?.notes.splice(0) || [];
    if (notes.length && typeof result === 'string') result += `\n${notes.join('\n')}`;
    reply = { id: msg.id, ok: true, result };
  } catch (e) {
    reply = { id: msg.id, ok: false, error: String(e?.message || e) };
  }
  if (guest) {
    guest.busy--;
    guest.lastUsed = Date.now();
  }
  if (busySpace) {
    const pointerDone = POINTER.has(msg.cmd) && !--busySpace.pointer;
    const idle = !--busySpace.busy;
    if (idle || pointerDone) for (const t of new Set([busyTab, busySpace.currentTab, ...(pointerDone ? inputOn : [])])) if (t != null) pushUi(t, idle ? { busy: false, input: false } : { input: false });
    if (pointerDone) inputOn.clear();
  } else if (!NO_TAB.has(msg.cmd)) {
    // 읽기 명령은 "작업 중"으로 바꾸지 않지만, 읽는 동안 표시가 쉬는 상태로 넘어가지 않게 마지막 사용 시각을 알립니다.
    const s = spaces.get(msg.args?.space || DEFAULT_SPACE);
    if (s?.currentTab != null) pushUi(s.currentTab, { since: 0, done: false });
  }
  port?.postMessage(reply);
  logAction(msg, reply, Date.now() - started, ['open', 'go', 'crawl'].includes(msg.cmd) ? String(msg.args?.argv?.[0] || '') : msg.__url);
  if (--inflight === 0) idleTimer = setTimeout(detachAll, settingsCache?.detachNow ? 0 : IDLE_DETACH_MS);
}

// 명령 도중 대화상자가 열리면 페이지가 멈춰 CDP 호출이 끝나지 않으므로, 열리는 즉시 안내를 돌려줍니다.
function raceDialog(promise, cmd) {
  if (cmd === 'dialog') return promise;
  let waiter;
  const opened = new Promise((r) => { waiter = r; dialogWaiters.add(r); });
  promise.catch(() => {}); // 대화상자 안내를 먼저 돌려준 뒤의 실패는 무시합니다.
  return Promise.race([promise, opened.then((d) => T(`대화상자가 열렸습니다. ${dialogText(d)}`, `A dialog opened. ${dialogText(d)}`, `ダイアログが開きました。${dialogText(d)}`, `对话框已打开。${dialogText(d)}`))])
    .finally(() => dialogWaiters.delete(waiter));
}

function dialogText(d) {
  const def = d.type === 'prompt' ? T(` (기본값 "${d.defaultPrompt ?? ''}")`, ` (default "${d.defaultPrompt ?? ''}")`, ` (既定値 "${d.defaultPrompt ?? ''}")`, ` (默认值 "${d.defaultPrompt ?? ''}")`) : '';
  return T(`${d.type} "${d.message}"${def} — dialog accept [입력값] 또는 dialog dismiss로 처리하십시오.`, `${d.type} "${d.message}"${def} — handle it with dialog accept [value] or dialog dismiss.`, `${d.type} "${d.message}"${def} — dialog accept [入力値] または dialog dismiss で処理してください。`, `${d.type} "${d.message}"${def} — 请用 dialog accept [输入值] 或 dialog dismiss 处理。`);
}

function addLog(log, level, source, text, where) {
  log.entries.push({ n: ++log.seq, level, source, text: String(text).slice(0, 2000), where });
  if (log.entries.length > 500) log.entries.shift();
}

async function detachAll() {
  for (const tabId of [...attached]) {
    if (tabState.get(tabId)?.dialog) continue; // 열린 대화상자를 계속 추적합니다.
    if (tabState.get(tabId)?.net?.on || tabState.get(tabId)?.log?.on) continue; // 네트워크 응답·로그를 기록하는 중입니다.
    await chrome.debugger.detach({ tabId }).catch(() => {});
    onDetached(tabId);
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// 앞말의 받침에 맞춰 조사를 붙입니다(pair: '을/를', '이/가'). 끝 글자가 한글이나 숫자가 아니면
// 읽는 법을 알 수 없으므로 '을(를)'처럼 함께 씁니다.
function josa(word, pair) {
  const [withFinal, withoutFinal] = pair.split('/');
  const ch = String(word).replace(/[\s)"'\]]+$/, '').at(-1) || '';
  const code = ch.charCodeAt(0);
  let hasFinal;
  if (code >= 0xac00 && code <= 0xd7a3) hasFinal = (code - 0xac00) % 28 !== 0;
  else if (/\d/.test(ch)) hasFinal = '013678'.includes(ch); // 영·일·삼·육·칠·팔
  else return `${word}${withFinal}(${withoutFinal})`;
  return word + (hasFinal ? withFinal : withoutFinal);
}

// ---- 사용자 방해 줄이기: 음소거, 팝업 흡수, 포커스 복구 ----

async function muteTab(id) {
  if ((await settings()).muteTabs) await chrome.tabs.update(id, { muted: true }).catch(() => {});
}
async function muteOpenTabs(muted) {
  for (const s of spaces.values()) {
    for (const winId of [s.winId, ...s.popupWins]) {
      for (const t of await chrome.tabs.query({ windowId: winId }).catch(() => [])) await chrome.tabs.update(t.id, { muted }).catch(() => {});
    }
  }
}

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
  noticeUserFocus(id);
});

// 사용자 개입: 에이전트 창의 표시(overlay.js)에서 사용자가 Stop 버튼을 눌렀을 때만 그 작업 공간을 사용자에게 넘깁니다.
// 포커스로는 판단하지 않습니다. 사용자가 쓰던 창이 닫히거나 최소화되면 Windows가 다음 창(에이전트 창일 수 있음)에 포커스를 넘기기 때문입니다.
// 에이전트 창에 포커스가 오면 표시가 들어 있는지만 확인합니다.
async function noticeUserFocus(id) {
  if (id === NONE) return;
  await ready;
  const name = spaceOfWindow(id);
  if (!name || spaces.get(name).userOwned) return;
  const [tab] = await chrome.tabs.query({ windowId: id, active: true }).catch(() => []);
  if (tab) ensureUi(tab.id, name);
}

// ---- 에이전트 창 표시(overlay.js) ----
// 크롬 내부 페이지와 웹스토어에는 확장 스크립트를 넣을 수 없습니다.
const UI_SKIP = /^(chrome|edge|about|devtools|chrome-extension|view-source):|^https:\/\/chromewebstore\.google\.com\//;
function uiState(name) {
  const s = spaces.get(name);
  const set = settingsCache || DEFAULT_SETTINGS;
  return { owned: s?.userOwned || false, done: !!tasks.get(name)?.done, busy: !!s?.busy, since: s?.lastUsed ? Date.now() - s.lastUsed : null, input: inputOn.has(s?.currentTab), approval: s?.approval?.desc || null, approvalKind: s?.approval?.kind || 'click', glow: set.glow, hideIdle: set.detachNow, pillPos: set.pillPos, lang: uiLang(set) };
}
// 대화상자가 열린 페이지나 멈춘 페이지는 답하지 않으므로, 표시 때문에 명령이 늦어지지 않게 짧게만 기다립니다.
const UI_WAIT_MS = 300;
async function pushUi(tabId, patch) {
  if (st(tabId).dialog) return false;
  const sent = chrome.tabs.sendMessage(tabId, { nabitabUi: patch }, { frameId: 0 }).catch(() => false);
  return Promise.race([sent, sleep(UI_WAIT_MS).then(() => 'late')]);
}
// 탭에 표시가 없으면 넣고 현재 상태를 보냅니다.
async function ensureUi(tabId, name) {
  if (tabId == null) return;
  await settings();
  if (await pushUi(tabId, uiState(name))) return;
  if (st(tabId).dialog) return;
  const tab = await chrome.tabs.get(tabId).catch(() => null);
  if (!tab || !tab.url || UI_SKIP.test(tab.url)) return;
  const injected = chrome.scripting.executeScript({ target: { tabId, frameIds: [0] }, files: ['overlay.js'] }).catch(() => {});
  if ((await Promise.race([injected, sleep(UI_WAIT_MS).then(() => 'late')])) === 'late') return;
  await pushUi(tabId, uiState(name));
}
async function refreshSpaceUi(name) {
  const s = spaces.get(name);
  if (!s) return;
  const tabs = await chrome.tabs.query({ windowId: s.winId }).catch(() => []);
  await Promise.all(tabs.map((t) => ensureUi(t.id, name)));
}
chrome.runtime.onMessage.addListener((m, sender) => {
  if (!m?.nabitabUi || !sender.tab) return;
  (async () => {
    await ready;
    const name = spaceOfWindow(sender.tab.windowId);
    const s = name && spaces.get(name);
    if (!s) return;
    if (m.nabitabUi === 'resume') s.userOwned = false;
    else if (m.nabitabUi === 'stop') s.userOwned = 'stopped';
    else if (m.nabitabUi === 'allow' || m.nabitabUi === 'deny') return void answerApproval(name, m.nabitabUi === 'allow');
    else if (m.nabitabUi === 'end') return void detachSpace(name);
    else return;
    await saveSpaces();
    await refreshSpaceUi(name);
  })();
});

// ---- 승인(설정 > 안전) ----
// 민감한 동작(RISKY)은 설정에 따라 그대로 누르거나(allow), 금전 관련 동작과 되돌릴 수 없는 동작(DANGER)만 에이전트 창에 허용·거부를 띄우고 기다리거나(ask), 아예 막습니다(block).
// 호스트가 명령 응답을 35초까지 기다리므로 25초만 기다리고, 그 뒤에 사용자가 허용하면 2분 안에 같은 동작을 다시 보낼 때 통과시킵니다.
const RISKY = /(보내기|전송|제출|게시|공유|올리기|등록|댓글|답글|결제|구매|주문|송금|이체|삭제|탈퇴|팔로우|좋아요|\b(send|post|tweet|reply|publish|share|submit|pay|buy|purchase|order|checkout|transfer|delete|remove|follow|like|retweet|repost)\b)/i;
const DANGER = /(결제|구매|주문|송금|이체|삭제|탈퇴|\b(pay|buy|purchase|order|checkout|transfer|delete|remove)\b)/i;
const APPROVAL_WAIT_MS = 25000;
const GRANT_MS = 120000;
const OWN_GRANT_MS = 600000; // Nabitab 설정 화면 접근을 허용하면 그 작업 공간에서 10분 동안 다시 묻지 않습니다.
const userTabSpace = new Map(); // 사용자 탭 id → 그 탭을 마지막으로 다룬 작업 공간(승인 표시를 띄울 곳)
const grants = new Map(); // `${tabId}|${desc}` -> 만료 시각
async function approveAction(tabId, desc) {
  const set = await settings();
  if (set.approval === 'allow' || !RISKY.test(desc)) return;
  if (set.approval === 'block') throw new Error(T(`사용자 설정(안전 > 민감한 동작: 끔)에서 ${desc} 같은 민감한 동작을 막아 두었습니다. 다시 시도하지 말고 사용자에게 직접 하도록 알리십시오.`, `The user's settings (Safety > Sensitive actions: Off) block sensitive actions such as ${desc}. Do not retry; tell the user to do it themselves.`, `ユーザー設定(安全 > 重要な操作: オフ)で ${desc} のような重要な操作は禁止されています。再試行せず、ユーザー自身で行うよう伝えてください。`, `用户设置(安全 > 敏感操作: 关闭)禁止了 ${desc} 等敏感操作。请勿重试,并告知用户自行操作。`));
  if (!DANGER.test(desc)) return;
  const tab = await chrome.tabs.get(tabId).catch(() => null);
  const host = hostOf(tab?.url || '');
  if (!tab) return;
  const key = `${tabId}|${desc}`;
  if (grants.get(key) > Date.now()) return void grants.delete(key);
  const inSpace = spaceOfWindow(tab.windowId);
  const name = inSpace || userTabSpace.get(tabId);
  if (name) await spaceWindow(name); // 사용자 탭만 다루던 중이면 승인을 띄울 창이 없으므로 먼저 엽니다.
  const s = name && spaces.get(name);
  if (!s) return;
  if (s.approval?.waiting) throw new Error(T(`이 작업 공간에서 다른 동작(${s.approval.desc})이 사용자 승인을 기다리고 있습니다. 그 결과를 받은 뒤에 다시 시도하십시오.`, `Another action (${s.approval.desc}) in this workspace is waiting for user approval. Try again after you get its result.`, `この作業スペースでは別の動作(${s.approval.desc})がユーザーの承認を待っています。その結果を受け取ってから再試行してください。`, `此工作区中的另一个操作（${s.approval.desc}）正在等待用户批准。请在收到其结果后重试。`));
  const ok = await new Promise((resolve) => {
    s.approval = { desc, tabId, key, resolve, waiting: true };
    setTimeout(() => resolve(null), APPROVAL_WAIT_MS);
    // 사용자 탭에는 상태 표시가 없으므로 작업 공간 창과 패널에 띄웁니다.
    if (inSpace) pushUi(tabId, uiState(name));
    else refreshSpaceUi(name);
    if (set.notifyApproval) notify(`approval:${name}`, 'Nabitab', T(`${host}: ${desc} — 허용할지 에이전트 창에서 골라 주십시오.`, `${host}: ${desc} — choose whether to allow it in the agent window.`, `${host}: ${desc} — 許可するかエージェントウィンドウで選んでください。`, `${host}: ${desc} — 请在代理窗口中选择是否允许。`));
  });
  if (ok === null) {
    s.approval.waiting = false; // 표시는 남겨 두고, 나중에 허용하면 다시 시도할 때 통과합니다.
    throw new Error(T(`${desc}을(를) 누르기 전에 사용자 승인이 필요한데 25초 안에 답이 없었습니다. 사용자에게 에이전트 창(또는 Nabitab 팝업)에서 허용해 달라고 말한 뒤 같은 동작을 다시 시도하십시오.`, `Clicking ${desc} needs user approval, but there was no answer within 25 seconds. Ask the user to allow it in the agent window (or the Nabitab popup), then try the same action again.`, `${desc} を押す前にユーザーの承認が必要ですが、25 秒以内に応答がありませんでした。エージェントウィンドウ(または Nabitab ポップアップ)で許可するようユーザーに伝えてから、同じ動作を再試行してください。`, `点击 ${desc} 前需要用户批准，但 25 秒内没有回应。请让用户在代理窗口（或 Nabitab 弹出窗口）中允许，然后重试同一操作。`));
  }
  if (!ok) throw new Error(T(`사용자가 ${desc}을(를) 누르는 것을 거부했습니다. 사용자에게 확인하기 전에는 다시 시도하지 마십시오.`, `The user declined clicking ${desc}. Do not try again before checking with the user.`, `ユーザーが ${desc} を押すことを拒否しました。ユーザーに確認するまで再試行しないでください。`, `用户拒绝点击 ${desc}。在与用户确认之前请勿重试。`));
}
// 에이전트가 Nabitab 패널·설정 화면을 열거나 조작하려 할 때입니다. allow면 그대로, block이면 막고,
// ask(기본)면 에이전트 창과 패널에 허용·거부를 띄워 사용자의 답을 기다립니다.
async function approveOwnPages(name) {
  const set = await settings();
  if (set.ownPages === 'allow') return;
  if (set.ownPages === 'block') throw new Error(T("사용자 설정(안전 > Nabitab 설정 접근: 차단)에서 에이전트가 Nabitab 패널·설정 화면을 열거나 조작하지 못하게 막아 두었습니다. 다시 시도하지 말고 사용자에게 직접 바꿔 달라고 하십시오.", "The user's settings (Safety > Nabitab settings access: Block) stop the agent from opening or operating the Nabitab panel and settings pages. Do not retry; ask the user to change the setting themselves.", "ユーザー設定(安全 > Nabitab 設定へのアクセス: ブロック)で、エージェントが Nabitab のパネル・設定画面を開いたり操作したりすることは禁止されています。再試行せず、ユーザー自身で変更するよう依頼してください。", "用户设置(安全 > Nabitab 设置访问: 阻止)禁止代理打开或操作 Nabitab 面板和设置页面。请勿重试,请让用户自行更改设置。"));
  await spaceWindow(name);
  const s = spaces.get(name);
  const key = `${name}|settings`;
  if (grants.get(key) > Date.now()) return;
  if (s.approval?.waiting) throw new Error(T(`이 작업 공간에서 다른 동작(${s.approval.desc})이 사용자 승인을 기다리고 있습니다. 그 결과를 받은 뒤에 다시 시도하십시오.`, `Another action (${s.approval.desc}) in this workspace is waiting for user approval. Try again after you get its result.`, `この作業スペースでは別の動作(${s.approval.desc})がユーザーの承認を待っています。その結果を受け取ってから再試行してください。`, `此工作区中的另一个操作（${s.approval.desc}）正在等待用户批准。请在收到其结果后重试。`));
  const ok = await new Promise((resolve) => {
    s.approval = { desc: 'Nabitab settings', kind: 'settings', tabId: s.currentTab, key, resolve, waiting: true };
    setTimeout(() => resolve(null), APPROVAL_WAIT_MS);
    refreshSpaceUi(name);
    if (set.notifyApproval) notify(`approval:${name}`, 'Nabitab', T("에이전트가 Nabitab 설정 화면을 열려고 합니다. 허용할지 에이전트 창이나 Nabitab 패널에서 골라 주십시오.", "The agent wants to open the Nabitab settings. Choose whether to allow it in the agent window or the Nabitab panel.", "エージェントが Nabitab の設定画面を開こうとしています。許可するかエージェントウィンドウか Nabitab パネルで選んでください。", "代理想要打开 Nabitab 设置。请在代理窗口或 Nabitab 面板中选择是否允许。"));
  });
  if (ok === null) {
    s.approval.waiting = false; // 표시는 남겨 두고, 나중에 허용하면 다시 시도할 때 통과합니다.
    throw new Error(T("Nabitab 설정 화면을 열려면 사용자 승인이 필요한데 25초 안에 답이 없었습니다. 사용자에게 에이전트 창(또는 Nabitab 패널)에서 허용해 달라고 말한 뒤 다시 시도하십시오.", "Opening the Nabitab settings needs user approval, but there was no answer within 25 seconds. Ask the user to allow it in the agent window (or the Nabitab panel), then try again.", "Nabitab の設定画面を開くにはユーザーの承認が必要ですが、25 秒以内に応答がありませんでした。エージェントウィンドウ(または Nabitab パネル)で許可するようユーザーに伝えてから再試行してください。", "打开 Nabitab 设置需要用户批准,但 25 秒内没有回应。请让用户在代理窗口(或 Nabitab 面板)中允许,然后重试。"));
  }
  if (!ok) throw new Error(T("사용자가 Nabitab 설정 화면 접근을 거부했습니다. 사용자에게 확인하기 전에는 다시 시도하지 마십시오.", "The user declined access to the Nabitab settings. Do not try again before checking with the user.", "ユーザーが Nabitab の設定画面へのアクセスを拒否しました。ユーザーに確認するまで再試行しないでください。", "用户拒绝了对 Nabitab 设置的访问。在与用户确认之前请勿重试。"));
  grants.set(key, Date.now() + OWN_GRANT_MS);
}

function answerApproval(name, allow) {
  const s = spaces.get(name);
  const ap = s?.approval;
  if (!ap) return;
  s.approval = null;
  chrome.notifications?.clear(`approval:${name}`);
  if (ap.waiting) ap.resolve(allow);
  else if (allow) grants.set(ap.key, Date.now() + (ap.kind === 'settings' ? OWN_GRANT_MS : GRANT_MS));
  refreshSpaceUi(name);
}

// ---- 받은 편지함: 사용자가 우클릭 메뉴로 에이전트에게 전달한 페이지·글·링크·이미지 ----
// 사용자가 직접 고른 것만 여기에 쌓고 에이전트가 inbox 명령으로 꺼내 읽습니다(일반 탭 접근을 막아도 이 경로는 열려 있습니다).
const INBOX_MAX = 50;
const INBOX_TEXT = 20000;
const MENU_TITLE = { en: 'Send to Nabitab agent', ko: 'Nabitab 에이전트에게 전달하기', ja: 'Nabitab エージェントに送る', zh: '发送给 Nabitab 代理' };
const CHAT_MENU_TITLE = { en: 'Open Nabitab chat', ko: 'Nabitab 채팅 열기', ja: 'Nabitab チャットを開く', zh: '打开 Nabitab 聊天' };
// 확장이 건 음소거는 크롬의 탭 메뉴로 풀 수 없어, 그 탭만 소리를 켜고 끄는 항목을 둡니다.
const SOUND_MENU_TITLE = { en: 'Turn sound on or off for this tab', ko: '이 탭 소리 켜기/끄기', ja: 'このタブの音をオン/オフ', zh: '打开/关闭此标签页的声音' };
async function setupMenus() {
  const lang = uiLang(await settings());
  await chrome.contextMenus.removeAll();
  chrome.contextMenus.create({ id: 'nabitab-forward', title: MENU_TITLE[lang], contexts: ['page', 'frame', 'selection', 'link', 'image'] }, () => void chrome.runtime.lastError);
  chrome.contextMenus.create({ id: 'nabitab-chat', title: CHAT_MENU_TITLE[lang], contexts: ['page', 'frame', 'selection', 'link', 'image'] }, () => void chrome.runtime.lastError);
  chrome.contextMenus.create({ id: 'nabitab-sound', title: SOUND_MENU_TITLE[lang], contexts: ['page', 'frame', 'selection', 'link', 'image', 'video', 'audio'] }, () => void chrome.runtime.lastError);
}
chrome.runtime.onInstalled.addListener(setupMenus);
// 처음 설치했을 때 도우미가 없으면 설치 안내가 있는 설정 화면을 한 번 엽니다.
// 도우미가 없으면 연결이 바로 끊어지므로 잠시 뒤의 연결 상태로 판단합니다.
chrome.runtime.onInstalled.addListener(({ reason }) => {
  if (reason !== 'install') return;
  setTimeout(() => { if (!port) chrome.tabs.create({ url: chrome.runtime.getURL('ui/options.html') }).catch(() => {}); }, 1000);
});
chrome.runtime.onStartup.addListener(setupMenus);
async function inboxItems() {
  return (await chrome.storage.local.get('inbox')).inbox || [];
}
async function saveInbox(items) {
  await chrome.storage.local.set({ inbox: items });
  const unread = items.filter((x) => !x.read).length;
  chrome.action.setBadgeBackgroundColor({ color: '#2f7cf6' });
  chrome.action.setBadgeText({ text: unread ? String(unread) : '' });
}
// 선택한 글은 줄바꿈을 살리려고 그 프레임에서 다시 읽고, 페이지 전체를 보낼 때는 본문 텍스트를 읽습니다.
async function readFrame(tabId, frameId, what) {
  const [r] = await chrome.scripting.executeScript({
    target: { tabId, frameIds: [frameId || 0] },
    func: (w, max) => (w === 'selection' ? getSelection().toString() : (document.body?.innerText || '')).slice(0, max),
    args: [what, INBOX_TEXT],
  }).catch(() => []);
  return r?.result || '';
}
chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId === 'nabitab-chat') return openChat(tab?.windowId);
  if (info.menuItemId === 'nabitab-sound') return void chrome.tabs.update(tab.id, { muted: !tab.mutedInfo?.muted }).catch(() => {});
  if (info.menuItemId !== 'nabitab-forward') return;
  if (tab?.windowId != null) await reattachSpace(tab.windowId);
  const item = { id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, at: new Date().toISOString(), url: info.pageUrl || tab?.url || '', title: tab?.title || '' };
  if (info.frameUrl && info.frameUrl !== item.url) item.frame = info.frameUrl;
  if (info.selectionText) Object.assign(item, { kind: 'selection', selection: (tab?.id != null && (await readFrame(tab.id, info.frameId, 'selection'))) || info.selectionText });
  else if (info.mediaType === 'image' && info.srcUrl) Object.assign(item, { kind: 'image', image: info.srcUrl }, info.linkUrl ? { link: info.linkUrl } : {});
  else if (info.linkUrl) Object.assign(item, { kind: 'link', link: info.linkUrl });
  else Object.assign(item, { kind: 'page', text: tab?.id != null ? await readFrame(tab.id, info.frameId, 'text') : '' });
  // 크롬 웹 스토어, chrome:// 같은 페이지는 크롬이 확장의 읽기를 막습니다. 주소와 제목만 갔다는 것을 에이전트에게 알립니다.
  const unreadable = item.kind === 'page' && !item.text;
  if (unreadable) item.note = T('이 페이지는 크롬이 확장의 읽기를 막아 본문을 읽지 못했습니다. 주소와 제목만 전달되었습니다.', 'Chrome blocks extensions from reading this page, so its content could not be read. Only the address and title were sent.', 'このページは Chrome が拡張機能の読み取りを禁止しているため、本文を読めませんでした。アドレスとタイトルだけを送りました。', 'Chrome 禁止扩展读取此页面，无法读取正文。只发送了地址和标题。');
  const box = [...(await inboxItems()), item].slice(-INBOX_MAX);
  await saveInbox(box);
  confirmSent(tab, item.kind, unreadable, box.filter((x) => !x.read).length);
});

// 전달했다는 것을 사용자에게 바로 보여 줍니다. 그 페이지에 잠깐 확인 표시를 띄우고, 띄울 수 없는 페이지면 알림으로 대신합니다.
const SENT_TEXT = {
  en: { page: 'Page sent to Nabitab agent', selection: 'Selected text sent to Nabitab agent', link: 'Link sent to Nabitab agent', image: 'Image sent to Nabitab agent', hint: (n) => `${n} waiting · your agent will check them when you message it`, partial: 'Only the address and title were sent (Chrome blocks reading this page).' },
  ko: { page: '페이지를 Nabitab 에이전트에게 전달했습니다', selection: '선택한 글을 Nabitab 에이전트에게 전달했습니다', link: '링크를 Nabitab 에이전트에게 전달했습니다', image: '이미지를 Nabitab 에이전트에게 전달했습니다', hint: (n) => `${n}개 대기 중 · 에이전트에게 메시지를 보내면 확인합니다`, partial: '이 페이지는 크롬이 읽기를 막아 주소와 제목만 전달했습니다.' },
  ja: { page: 'ページを Nabitab エージェントに送りました', selection: '選択したテキストを Nabitab エージェントに送りました', link: 'リンクを Nabitab エージェントに送りました', image: '画像を Nabitab エージェントに送りました', hint: (n) => `${n} 件待機中 · エージェントにメッセージを送ると確認します`, partial: 'このページは Chrome が読み取りを禁止しているため、アドレスとタイトルだけを送りました。' },
  zh: { page: '已将页面发送给 Nabitab 代理', selection: '已将选中文字发送给 Nabitab 代理', link: '已将链接发送给 Nabitab 代理', image: '已将图片发送给 Nabitab 代理', hint: (n) => `${n} 条待处理 · 给代理发消息后,它会查看`, partial: 'Chrome 禁止读取此页面,只发送了地址和标题。' },
};
async function confirmSent(tab, kind, unreadable, waiting) {
  const t = SENT_TEXT[uiLang(await settings())];
  const title = t[kind], hint = unreadable ? t.partial : t.hint(waiting);
  const shown = tab?.id != null && !unreadable && (await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: showSentToast, args: [title, hint] }).then(() => true, () => false));
  if (!shown) notify(`sent:${Date.now()}`, title, hint);
}
// 페이지 안에서 실행됩니다. 사이트 스타일과 섞이지 않게 닫힌 Shadow DOM에 그리고, 2.6초 뒤 사라집니다.
function showSentToast(title, hint) {
  for (const old of document.querySelectorAll('nabitab-toast')) old.remove();
  const host = document.createElement('nabitab-toast');
  const root = host.attachShadow({ mode: 'closed' });
  root.innerHTML = `<style>
    .t { position: fixed; top: 18px; left: 50%; z-index: 2147483647; transform: translate(-50%, -8px); opacity: 0;
      display: flex; align-items: center; gap: 11px; padding: 11px 16px 11px 12px; border-radius: 16px; max-width: min(460px, calc(100vw - 32px));
      background: rgba(32, 34, 39, .62); backdrop-filter: blur(28px) saturate(1.5); -webkit-backdrop-filter: blur(28px) saturate(1.5);
      border: .5px solid rgba(255, 255, 255, .16); box-shadow: 0 12px 40px rgba(0, 0, 0, .32);
      font: 500 13px/1.35 system-ui, 'Segoe UI', 'Malgun Gothic', sans-serif; color: #fff; transition: opacity .22s, transform .22s; pointer-events: none; }
    .t.on { opacity: 1; transform: translate(-50%, 0); }
    .ok { flex: none; width: 22px; height: 22px; border-radius: 50%; background: #2f7cf6; display: grid; place-items: center; box-shadow: 0 0 12px rgba(47, 124, 246, .6); }
    .ok svg { width: 12px; height: 12px; }
    small { display: block; margin-top: 2px; font-weight: 400; font-size: 11.5px; color: rgba(255, 255, 255, .66); }
    @media (prefers-reduced-motion: reduce) { .t { transition: none; } }
  </style><div class="t"><span class="ok"><svg viewBox="0 0 12 12" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 6.3 5 8.6l4.6-5.2"/></svg></span><div><b></b><small></small></div></div>`;
  root.querySelector('b').textContent = title;
  root.querySelector('small').textContent = hint;
  (document.body || document.documentElement).append(host);
  const el = root.querySelector('.t');
  requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('on')));
  setTimeout(() => { el.classList.remove('on'); setTimeout(() => host.remove(), 260); }, 2600);
}

// ---- 툴바 아이콘: 페이지 위 패널 ----
// 아이콘을 누르면 지금 보는 탭 위에 패널(ui/panel.js)을 띄웁니다. 다시 누르면 닫힙니다.
// 패널을 넣을 수 없는 탭(chrome:// 페이지, 새 탭, 웹스토어 등)과 에이전트 창의 탭에서는 기존 팝업을 엽니다.
// 에이전트 탭을 막는 것은 에이전트가 CDP 클릭으로 패널의 허용 버튼을 누르지 못하게 하려는 것입니다.
const panelTabs = new Set(); // 패널을 넣은 탭(이 탭의 최상위 문서에서 온 API 요청만 받습니다)
chrome.action.onClicked.addListener(async (tab) => {
  if (tab.id == null) return;
  if (!spaceOfWindow(tab.windowId) && /^https?:/.test(tab.url || '')) {
    try {
      panelTabs.add(tab.id);
      await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['ui/panel.js'] });
      return;
    } catch {
      panelTabs.delete(tab.id);
    }
  }
  try {
    await chrome.action.setPopup({ tabId: tab.id, popup: 'ui/popup.html' });
    await chrome.action.openPopup({ windowId: tab.windowId });
  } catch {
    await chrome.tabs.create({ url: chrome.runtime.getURL('ui/options.html') });
  } finally {
    chrome.action.setPopup({ tabId: tab.id, popup: '' }).catch(() => {});
  }
});
// 다른 페이지로 넘어가면 패널도 사라지므로 권한을 거둡니다.
chrome.tabs.onUpdated.addListener((id, info) => { if (info.status === 'loading') panelTabs.delete(id); });
chrome.tabs.onRemoved.addListener((id) => panelTabs.delete(id));

// ---- 팝업·설정 페이지·패널용 API ----
// 확장 자신의 화면(ui/)과, 사용자가 아이콘을 눌러 패널을 넣은 탭의 최상위 문서에서 온 요청만 받습니다.
// 에이전트 창에 넣은 표시(overlay.js)는 이 API를 쓸 수 없습니다.
const SECTIONS = new Set(['agents', 'safety', 'window', 'notify', 'general', 'feedback']);
function apiAllowed(sender) {
  if (sender.id !== chrome.runtime.id) return false;
  if (sender.url?.startsWith(chrome.runtime.getURL('ui/'))) return true;
  return sender.tab?.id != null && sender.frameId === 0 && panelTabs.has(sender.tab.id) && !spaceOfWindow(sender.tab.windowId);
}
async function spaceSummary() {
  const out = [];
  for (const [name, s] of spaces) {
    const tabs = await spaceTabs(name, { create: false }).catch(() => []);
    const cur = tabs.find((t) => t.id === s.currentTab) || tabs.find((t) => t.active);
    out.push({ name, tabs: tabs.length, title: cur?.title || '', url: cur?.url || '', busy: !!s.busy, owned: s.userOwned || false, approval: s.approval?.desc || null, approvalKind: s.approval?.kind || 'click', lastUsed: s.lastUsed || null, task: tasks.get(name) || null });
  }
  for (const [name, g] of guests) {
    if (spaces.has(name)) continue;
    const tab = await chrome.tabs.get(g.tabId).catch(() => null);
    // 탭이 닫혔으면 목록에서 뺍니다. 사용자가 멈춘 것은 다시 시작하게 할 때까지 남겨 둡니다.
    if (!tab && !g.userOwned) { guests.delete(name); continue; }
    out.push({ name, userTab: true, tabs: 1, title: tab?.title || '', url: tab?.url || '', busy: g.busy > 0, owned: g.userOwned, approval: null, approvalKind: 'click', lastUsed: g.lastUsed, task: tasks.get(name) || null });
  }
  return out;
}
const API = {
  async state() {
    const set = await settings();
    // 패널에는 전달한 항목을 본문 없이 최근 것부터 보냅니다.
    const inbox = (await inboxItems()).reverse().map(({ id, kind, title, url, link, image, at, read }) => ({ id, kind, title, url: link || image || url, at, read: !!read }));
    return { connected: !!port, version: chrome.runtime.getManifest().version, profile: await profileInfo(), spaces: await spaceSummary(), inbox, settings: set, lang: uiLang(set) };
  },
  // 채팅에 붙여 보낸 항목을 읽음으로 표시합니다.
  async readInbox({ ids }) { await saveInbox((await inboxItems()).map((x) => (ids.includes(x.id) ? { ...x, read: true } : x))); },
  async removeInbox({ id }) { await saveInbox((await inboxItems()).filter((x) => x.id !== id)); },
  // 전달한 항목을 누르면 그 페이지가 열린 사용자 탭으로 갑니다. 탭이 닫혔으면 새 탭으로 엽니다(에이전트 창의 탭은 제외).
  async openInbox({ id }) {
    const item = (await inboxItems()).find((x) => x.id === id);
    if (!item) return;
    const target = item.kind === 'link' ? item.link : item.url;
    if (!/^https?:/i.test(target || '')) return;
    const bare = (u) => String(u || '').split('#')[0];
    const tab = (await chrome.tabs.query({})).find((t) => bare(t.url) === bare(target) && !spaceOfWindow(t.windowId));
    if (tab) {
      await chrome.tabs.update(tab.id, { active: true });
      await chrome.windows.update(tab.windowId, { focused: true });
    } else {
      await chrome.tabs.create({ url: target, active: true });
    }
  },
  async stop({ name }) { const s = workOf(name); if (s && !s.userOwned) { s.userOwned = 'stopped'; await saveSpaces(); await refreshSpaceUi(name); } },
  async resume({ name }) { const s = workOf(name); if (s) { s.userOwned = false; await saveSpaces(); await refreshSpaceUi(name); } },
  async stopAll() { for (const name of new Set([...spaces.keys(), ...guests.keys()])) await API.stop({ name }); },
  // 사용자 탭만 다루는 작업은 탭을 닫지 않고 목록에서만 뺍니다.
  async close({ name }) { if (spaces.has(name)) await closeSpace(name); else if (guests.delete(name)) { tasks.delete(name); await saveSpaces(); } },
  async focus({ name }) {
    const s = spaces.get(name);
    if (s) return void (await chrome.windows.update(s.winId, { focused: true, state: 'normal' }));
    const tab = guests.has(name) && (await chrome.tabs.update(guests.get(name).tabId, { active: true }).catch(() => null));
    if (tab) await chrome.windows.update(tab.windowId, { focused: true });
  },
  async approve({ name, allow }) { answerApproval(name, allow); },
  agents: () => hostRequest('agents'),
  connect: ({ agent }) => hostRequest('connect', agent),
  disconnect: ({ agent }) => hostRequest('disconnect', agent),
  agentPrompt: () => hostRequest('prompt'),
  // 사이드 채팅의 대화 기록: PC에 남은 Claude Code 세션 목록과 한 세션의 대화입니다.
  chatSessions: () => hostRequest('chatSessions'),
  chatLoad: ({ id }) => hostRequest('chatLoad', null, { session: String(id || '') }),
  chatFollow: ({ id, offset }) => hostRequest('chatFollow', null, { session: String(id || ''), offset: Number(offset) || 0 }),
  async getSettings() { return settings(); },
  // 설정과 상태 표시 위치를 기본값으로 되돌립니다. 동작 기록, 받은 편지함, 작업 공간, 에이전트 연결은 그대로 둡니다.
  async resetSettings() {
    await chrome.storage.local.remove(['settings', 'pillDrag']);
    settingsCache = null;
    await setupMenus();
    for (const name of spaces.keys()) refreshSpaceUi(name);
    return settings();
  },
  async setSettings({ patch }) {
    const next = { ...(await settings()), ...patch };
    await chrome.storage.local.set({ settings: next });
    settingsCache = next;
    if ('lang' in patch) setupMenus();
    return next;
  },
  async getPace() { return paceRules(); },
  async setPace({ rules }) { await chrome.storage.local.set({ pace: rules }); paceCache = null; return paceRules(); },
  async resetPace() { await chrome.storage.local.remove('pace'); paceCache = null; return paceRules(); },
  async getLog() { if (logBuf) return logBuf; return (await chrome.storage.local.get('actionLog')).actionLog || []; },
  async clearLog() { logBuf = []; await chrome.storage.local.set({ actionLog: [] }); },
  // 피드백 화면에서 쓴 내용을 사이트의 문의 API(사이트 설정에서 set-up.cloud로 전달)로 보냅니다.
  // 패널은 웹페이지 안에서 돌아 그 페이지의 보안 정책을 받으므로, 전송은 여기서 합니다.
  async sendFeedback({ email, message, privacyAgreed, lang }) {
    const res = await fetch('https://nabitab.set-up.cloud/api/inquiry', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, message, privacyAgreed, website: '', lang }) });
    const j = await res.json().catch(() => ({}));
    return { ok: res.ok && !!j.ok, error: j.error, field: j.field };
  },
  // 설정 페이지의 한 메뉴를 엽니다. 이미 열린 설정 탭이 있으면 그 탭에서 메뉴만 바꿉니다(탭이 쌓이지 않게).
  async openSection({ id }) {
    if (!SECTIONS.has(id)) throw new Error(T(`알 수 없는 메뉴입니다: ${id}`, `Unknown menu: ${id}`, `不明なメニューです: ${id}`, `未知菜单：${id}`));
    const base = chrome.runtime.getURL('ui/options.html');
    const tab = (await chrome.tabs.query({})).find((t) => t.url?.startsWith(base));
    if (tab) {
      await chrome.tabs.update(tab.id, { url: `${base}#${id}`, active: true });
      await chrome.windows.update(tab.windowId, { focused: true });
    } else await chrome.tabs.create({ url: `${base}#${id}` });
  },
};
chrome.runtime.onMessage.addListener((m, sender, reply) => {
  if (!m?.nabitabApi || !apiAllowed(sender)) return;
  // 패널의 채팅 버튼: 사용자 동작이 이어지도록 기다리지 않고 바로 엽니다.
  if (m.nabitabApi === 'openChat') {
    const windowId = sender.tab?.windowId ?? m.args?.windowId;
    openChat(windowId);
    // 안 읽은 전달 항목을 붙여 시작할 창입니다. 사이드 채팅(sidepanel.tsx)이 읽고 지웁니다.
    if (m.args?.inbox) chrome.storage.session.set({ chatInbox: windowId });
    return void reply({ ok: true, result: null });
  }
  const fn = API[m.nabitabApi];
  if (!fn) return void reply({ ok: false, error: T(`알 수 없는 요청입니다: ${m.nabitabApi}`, `Unknown request: ${m.nabitabApi}`, `不明なリクエストです: ${m.nabitabApi}`, `未知请求：${m.nabitabApi}`) });
  ready.then(() => fn(m.args || {})).then((result) => reply({ ok: true, result }), (e) => reply({ ok: false, error: String(e?.message || e) }));
  return true;
});

// ---- 작업 공간 ----
// 작업 공간마다 에이전트 전용 창이 하나씩 있습니다. 에이전트 여러 개가 서로의 탭을 건드리지 않고 동시에 일할 수 있습니다.
// 이름 -> { winId, currentTab, popupWins, notes(명령 사이에 생긴 안내), userOwned(handoff로 사용자에게 넘김) }
const DEFAULT_SPACE = 'default';
const spaces = new Map();
// 에이전트가 알려 준 일의 이름과 결과입니다(task 명령). 창을 열기 전에도 받으므로 작업 공간과 따로 둡니다.
// 이름 -> { agent(에이전트 이름), title(하는 일), done({ text, at } 또는 null) }
const tasks = new Map();
// 작업 공간 창 없이 사용자 탭만 다루는 작업입니다. 창 위 표시가 없으므로 툴바 패널에서 보고 멈춥니다. 창이 생기면 spaces로 옮겨 갑니다.
// 이름 -> { tabId(마지막으로 다룬 탭), busy(도는 명령 수), lastUsed, userOwned(false 또는 'stopped') }
const guests = new Map();
const workOf = (name) => spaces.get(name) || guests.get(name);
const creating = new Map(); // 이름 -> 창을 만드는 중인 Promise(같은 공간의 창이 두 번 생기지 않게 합니다)

const SPACE_NAME = /^[\w.-]{1,40}$/;

// 브라우저를 다시 시작하면 작업 공간 정보(session 저장소)가 사라지고 창 번호도 바뀝니다. 그래서 작업 공간 창마다
// 탭 주소 목록과 창 위치·크기를 local 저장소(spaceSig)에 남겨 두고, 세션 복원으로 되살아난 창 중 둘 다 같은 창이
// 하나뿐이면 그 공간으로 이어받습니다. 서명은 Nabitab이 공간을 닫을 때만 지웁니다(크롬 종료 중의 창 닫힘으로 지워지지 않게).
function sigOf(w) {
  return { urls: w.tabs.map((t) => t.url || t.pendingUrl || ''), left: w.left, top: w.top, width: w.width, height: w.height };
}
const sameSig = (a, b) => a.urls.length === b.urls.length && a.urls.every((u, i) => u === b.urls[i])
  && ['left', 'top', 'width', 'height'].every((k) => Math.abs(a[k] - b[k]) <= 8);
let sigTimer = null;
function saveSigsSoon() {
  clearTimeout(sigTimer);
  sigTimer = setTimeout(saveSigs, 1000);
}
async function saveSigs(forget) {
  const { spaceSig = {} } = await chrome.storage.local.get('spaceSig');
  if (forget) delete spaceSig[forget];
  for (const [name, s] of spaces) {
    const w = await chrome.windows.get(s.winId, { populate: true }).catch(() => null);
    if (w) spaceSig[name] = sigOf(w);
  }
  await chrome.storage.local.set({ spaceSig });
}
async function adoptRestored() {
  const { spaceSig = {} } = await chrome.storage.local.get('spaceSig');
  const wins = await chrome.windows.getAll({ populate: true, windowTypes: ['normal'] });
  let changed = false;
  for (const [name, sig] of Object.entries(spaceSig)) {
    if (spaces.has(name) || !SPACE_NAME.test(name)) continue;
    const hits = wins.filter((w) => !spaceOfWindow(w.id) && sameSig(sigOf(w), sig));
    if (hits.length !== 1) continue;
    const w = hits[0];
    spaces.set(name, { winId: w.id, currentTab: w.tabs.find((t) => t.active)?.id ?? null, popupWins: [], notes: [], userOwned: false, lastUsed: Date.now() });
    for (const t of w.tabs) await muteTab(t.id);
    changed = true;
  }
  if (changed) await saveSpaces();
}
// 네트워크·로그를 기록하던 탭이 차단한 사이트로 넘어가면 기록을 멈춥니다. 나중에 다른 사이트에서 그 내용을 읽지 못하게 합니다.
chrome.tabs.onUpdated.addListener(async (id, info) => {
  const s = tabState.get(id);
  if (!info.url || !(s?.net?.on || s?.log?.on) || !(await blockedSite(info.url))) return;
  if (s.net) s.net.on = false;
  if (s.log) s.log.on = s.log.console = false;
  if (!inflight) detachAll();
});
chrome.tabs.onUpdated.addListener((id, info, tab) => {
  if (info.url && spaceOfWindow(tab.windowId)) saveSigsSoon();
  if (info.status === 'complete') {
    const name = spaceOfWindow(tab.windowId);
    if (name) ensureUi(id, name);
  }
});
chrome.tabs.onRemoved.addListener((id, info) => {
  if (!info.isWindowClosing && spaceOfWindow(info.windowId)) saveSigsSoon();
});
chrome.tabs.onMoved.addListener((id, info) => {
  if (spaceOfWindow(info.windowId)) saveSigsSoon();
});
chrome.windows.onBoundsChanged.addListener((w) => {
  if (spaceOfWindow(w.id)) saveSigsSoon();
});

// 서비스 워커가 다시 시작되면 session 저장소에서, 확장을 다시 불러왔으면 reload 직전에 넘겨 둔 값에서 복원합니다.
// 브라우저를 다시 시작했으면 둘 다 없으므로 주소 목록과 창 위치로 찾습니다.
const ready = (async () => {
  const { spaces: saved = {}, guests: savedGuests = {}, detached: cut = [] } = await chrome.storage.session.get(['spaces', 'guests', 'detached']);
  for (const [winId, name] of cut) if (await chrome.windows.get(winId).catch(() => null)) detached.set(winId, name);
  const local = await chrome.storage.local.get(['reloadSpaces', 'reloadGuests', 'reloadWinId']);
  await chrome.storage.local.remove(['reloadSpaces', 'reloadGuests', 'reloadWinId']);
  // reloadWinId는 작업 공간이 없던 0.5.0 이전 형식입니다.
  const carried = local.reloadSpaces || (local.reloadWinId != null ? { [DEFAULT_SPACE]: { winId: local.reloadWinId } } : {});
  for (const [name, v] of Object.entries({ ...carried, ...saved })) {
    if (!(await chrome.windows.get(v.winId).catch(() => null))) continue;
    spaces.set(name, { winId: v.winId, currentTab: v.currentTab ?? null, popupWins: v.popupWins || [], notes: [], userOwned: v.userOwned || false, lastUsed: Date.now() });
    if (v.task) tasks.set(name, v.task);
    // 확장을 다시 불러오면 확장이 건 음소거가 풀리므로 다시 겁니다.
    if (carried[name]) {
      for (const t of await chrome.tabs.query({ windowId: v.winId })) await muteTab(t.id);
    }
  }
  for (const [name, { task, ...g }] of Object.entries({ ...local.reloadGuests, ...savedGuests })) {
    guests.set(name, { ...g, busy: 0 });
    if (task) tasks.set(name, task);
  }
  await adoptRestored();
  await saveSpaces();
})();

async function saveSpaces() {
  const out = {};
  for (const [name, s] of spaces) out[name] = { winId: s.winId, currentTab: s.currentTab, popupWins: s.popupWins, userOwned: s.userOwned, task: tasks.get(name) };
  await chrome.storage.session.set({ spaces: out, guests: guestsOut(), detached: [...detached] });
  saveSigsSoon();
}
const guestsOut = () => Object.fromEntries([...guests].map(([name, g]) => [name, { tabId: g.tabId, lastUsed: g.lastUsed, userOwned: g.userOwned, task: tasks.get(name) }]));

// 창이 속한 작업 공간의 이름입니다(전용 창 또는 그 공간의 탭이 띄운 팝업 창).
function spaceOfWindow(winId) {
  for (const [name, s] of spaces) if (s.winId === winId || s.popupWins.includes(winId)) return name;
  return null;
}

function note(name, text) {
  spaces.get(name)?.notes.push(text);
}

chrome.tabs.onCreated.addListener(async (tab) => {
  await ready;
  const own = spaceOfWindow(tab.windowId);
  if (own) {
    await muteTab(tab.id);
    if (tab.windowId === spaces.get(own).winId) saveSigsSoon();
    if (tab.openerTabId != null) note(own, T(`새 탭이 열렸습니다: [${tab.id}] ${tab.pendingUrl || tab.url || ''}`, `A new tab opened: [${tab.id}] ${tab.pendingUrl || tab.url || ''}`, `新しいタブが開きました: [${tab.id}] ${tab.pendingUrl || tab.url || ''}`, `新标签页已打开：[${tab.id}] ${tab.pendingUrl || tab.url || ''}`));
    return;
  }
  // 에이전트 탭이 띄운 팝업 창입니다. 로그인 팝업의 opener 연결을 유지하기 위해 탭을 옮기지 않고
  // 창을 그 공간의 창 위치로 보낸 뒤, 사용자가 쓰던 크롬 창에 포커스를 돌려줍니다.
  const opener = tab.openerTabId != null ? await chrome.tabs.get(tab.openerTabId).catch(() => null) : null;
  const name = opener && spaceOfWindow(opener.windowId);
  if (!name) return;
  const s = spaces.get(name);
  s.popupWins.push(tab.windowId);
  s.currentTab = tab.id;
  await saveSpaces();
  await muteTab(tab.id);
  const agent = await chrome.windows.get(s.winId);
  await chrome.windows.update(tab.windowId, { left: agent.left + 40, top: agent.top + 40 }).catch(() => {});
  // 팝업은 생성 뒤에 포커스를 받으므로, 받은 것을 확인한 뒤(최대 1초) 직전에 쓰던 사용자 창을 찾아 돌려줍니다.
  // 사용자가 크롬 밖의 앱을 쓰고 있었다면(NONE) 크롬이 그 앱에 포커스를 돌려줄 수 없어 그대로 둡니다.
  for (let i = 0; i < 20 && focusHistory.at(-1)?.id !== tab.windowId; i++) await sleep(50);
  const back = [...focusHistory].reverse().find((f) => f.id !== tab.windowId && spaceOfWindow(f.id) == null)?.id;
  if (back != null && back !== NONE) await chrome.windows.update(back, { focused: true }).catch(() => {});
  note(name, T(`새 팝업 창이 열려 현재 탭으로 전환했습니다: [${tab.id}]`, `A new popup window opened; switched the current tab to it: [${tab.id}]`, `新しいポップアップウィンドウが開いたため、現在のタブを切り替えました: [${tab.id}]`, `新弹出窗口已打开，已切换为当前标签页：[${tab.id}]`));
});

chrome.windows.onRemoved.addListener(async (id) => {
  await ready;
  detached.delete(id);
  for (const [name, s] of spaces) {
    if (s.winId === id) { spaces.delete(name); tasks.delete(name); }
    else s.popupWins = s.popupWins.filter((w) => w !== id);
  }
  await saveSpaces();
});

chrome.tabs.onRemoved.addListener((tabId) => {
  tabState.delete(tabId);
  onDetached(tabId);
});

// 작업 공간의 전용 창입니다. 없으면 url을 연 창을 만듭니다(create가 false면 만들지 않고 null).
async function spaceWindow(name, { create = true, url = 'about:blank' } = {}) {
  await ready;
  let s = spaces.get(name);
  if (s && (await chrome.windows.get(s.winId).catch(() => null))) return s.winId;
  if (s) spaces.delete(name);
  // 세션 복원은 서비스 워커가 시작된 뒤에 창을 되살릴 수 있으므로, 새 창을 만들기 전에 한 번 더 찾아봅니다.
  await adoptRestored();
  s = spaces.get(name);
  if (s) return s.winId;
  if (!create) return null;
  if (!creating.has(name)) creating.set(name, createSpaceWindow(name, url).finally(() => creating.delete(name)));
  return creating.get(name);
}

async function createSpaceWindow(name, url) {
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
  // 작업 공간이 여러 개면 창이 정확히 겹치지 않도록 조금씩 비켜 엽니다.
  const shift = 40 * (spaces.size % 6);
  const w = (await settings()).placement === 'minimized'
    ? await chrome.windows.create({ url, focused: false, state: 'minimized' })
    : await chrome.windows.create({
      url, focused: false, left: wa.left + shift, top: wa.top + shift,
      width: Math.min(1280, wa.width - shift), height: Math.min(900, wa.height - shift),
    });
  // 사용자 탭만 다루던 작업을 사용자가 멈췄으면 창이 생겨도 멈춘 상태를 이어받습니다.
  spaces.set(name, { winId: w.id, currentTab: null, popupWins: [], notes: [], userOwned: guests.get(name)?.userOwned || false, lastUsed: Date.now() });
  guests.delete(name);
  await saveSpaces();
  await muteTab(w.tabs[0].id);
  return w.id;
}

// 작업 공간의 전용 창과, 그 공간의 탭이 띄운 팝업 창의 탭입니다. create가 false면 창이 없을 때 빈 목록입니다.
async function spaceTabs(name, opts) {
  const winId = await spaceWindow(name, opts);
  if (winId == null) return [];
  const lists = await Promise.all([winId, ...spaces.get(name).popupWins].map((id) => chrome.tabs.query({ windowId: id }).catch(() => [])));
  return lists.flat();
}

// 사용자가 쓰는 일반 탭(작업 공간 창이 아닌 창의 탭)입니다. 설정(안전 > 일반 탭 접근)에서 막았으면 null입니다.
async function userTab(id) {
  if ((await settings()).userTabs !== 'allow') return null;
  const t = await chrome.tabs.get(id).catch(() => null);
  return t && !spaceOfWindow(t.windowId) ? t : null;
}

// "열린 탭 먼저 쓰기"가 켜져 있으면, 열려는 주소를 이미 보여 주는 사용자 탭을 찾아 새로 열지 않고 그 탭을 알려 줍니다.
async function openUserTab(a, url) {
  const st = await settings();
  if (!st.preferUserTabs || st.userTabs !== 'allow' || a.tab != null) return null;
  const key = (u) => { try { const x = new URL(u); x.hash = ''; return x.href.replace(/\/$/, ''); } catch { return u; } };
  const t = (await chrome.tabs.query({})).find((t) => !spaceOfWindow(t.windowId) && key(t.url || '') === key(url));
  if (!t) return null;
  userTabSpace.set(t.id, a.space);
  return T(`사용자가 이 페이지를 이미 탭 [${t.id}] ${t.title || ''} — ${t.url} 에 열어 두었습니다. "열린 탭 먼저 쓰기"가 켜져 있어 새로 열지 않았습니다. tab ${t.id}을(를) 지정해 읽거나 조작하십시오.`,
    `The user already has this page open in tab [${t.id}] ${t.title || ''} — ${t.url}. "Use your open tabs first" is on, so nothing new was opened: pass tab ${t.id} to read or act on it.`,
    `ユーザーはこのページをタブ [${t.id}] ${t.title || ''} — ${t.url} ですでに開いています。「開いているタブを先に使う」がオンのため、新しく開きませんでした。tab ${t.id} を指定して読み取り・操作してください。`,
    `用户已在标签页 [${t.id}] ${t.title || ''} — ${t.url} 中打开了此页面。"优先使用已打开的标签页"已开启，因此没有新开页面：请指定 tab ${t.id} 来读取或操作它。`);
}

// 사용자가 창 표시의 닫기(×)로 연결을 끊은 창입니다(창 id → 작업 공간 이름). 창과 탭은 일반 창으로 그대로 두고,
// 그 창에서 우클릭 메뉴로 에이전트에게 전달하면 같은 작업 공간으로 다시 붙입니다.
const detached = new Map();
async function detachSpace(name) {
  const s = spaces.get(name);
  if (!s) return;
  const tabs = await chrome.tabs.query({ windowId: s.winId }).catch(() => []);
  spaces.delete(name);
  tasks.delete(name);
  detached.set(s.winId, name);
  await saveSpaces();
  await saveSigs(name);
  for (const t of tabs) {
    pushUi(t.id, { hidden: true });
    chrome.debugger.detach({ tabId: t.id }).catch(() => {}).finally(() => onDetached(t.id));
    chrome.tabs.update(t.id, { muted: false }).catch(() => {});
  }
}
async function reattachSpace(winId) {
  const name = detached.get(winId);
  if (!name) return;
  detached.delete(winId);
  const w = await chrome.windows.get(winId, { populate: true }).catch(() => null);
  // 그사이 에이전트가 같은 이름으로 새 창을 열었으면 그 창을 그대로 씁니다.
  if (!w || spaces.has(name)) return void (await saveSpaces());
  spaces.set(name, { winId, currentTab: w.tabs.find((t) => t.active)?.id ?? null, popupWins: [], notes: [], userOwned: false, lastUsed: Date.now() });
  for (const t of w.tabs) await muteTab(t.id);
  await saveSpaces();
  for (const t of w.tabs) pushUi(t.id, { hidden: false });
  await refreshSpaceUi(name);
}

async function closeSpace(name) {
  const s = spaces.get(name);
  spaces.delete(name);
  tasks.delete(name);
  await saveSpaces();
  await saveSigs(name);
  for (const id of [s.winId, ...s.popupWins]) await chrome.windows.remove(id).catch(() => {});
}

// 작업 공간의 탭을 조작합니다. 다른 작업 공간의 탭은 건드리지 않습니다.
// 사용자가 쓰는 탭은 설정(안전 > 일반 탭 접근)이 허용일 때 탭 번호를 지정한 경우에만 쓰고, 앞으로 가져오지 않습니다.
// 탭을 지정하지 않으면 마지막으로 연 탭(팝업 포함), 없으면 전용 창의 활성 탭을 씁니다.
async function resolveTab(a) {
  // 한 명령 안에서는 처음 찾은 탭을 다시 씁니다(간격 제한 확인과 명령 본문이 같은 탭을 봅니다).
  if (a.__tabId != null) return a.__tabId;
  // 탭 번호를 지정하면 작업 공간이 없어도 되므로(사용자 탭) 빈 창을 만들지 않습니다.
  const tabs = await spaceTabs(a.space, { create: a.tab == null });
  const s = spaces.get(a.space);
  let t;
  let user = false;
  if (a.tab != null) {
    t = tabs.find((t) => t.id === a.tab);
    if (!t && (t = await userTab(a.tab))) user = true;
    if (!t && (await chrome.tabs.get(a.tab).then((x) => !spaceOfWindow(x.windowId), () => false))) throw new Error(T("사용자 설정(안전 > 일반 탭 접근: 차단)에서 에이전트가 사용자의 탭을 쓰지 못하게 막아 두었습니다.", "The user's settings (Safety > Access to your tabs: Block) stop the agent from using the user's tabs.", "ユーザー設定(安全 > 通常のタブへのアクセス: ブロック)で、エージェントがユーザーのタブを使うことは禁止されています。", "用户设置(安全 > 访问你的标签页: 阻止)禁止代理使用用户的标签页。"));
  } else {
    t = tabs.find((t) => t.id === s.currentTab) || tabs.find((t) => t.windowId === s.winId && t.active);
  }
  if (!t) throw new Error(a.tab != null
    ? T(`${a.space} 작업 공간에 ${a.tab}번 탭이 없습니다.`, `The ${a.space} workspace has no tab ${a.tab}.`, `${a.space} 作業スペースにタブ ${a.tab} はありません。`, `${a.space} 工作区中没有标签页 ${a.tab}。`)
    : T(`${a.space} 작업 공간에 활성 탭이 없습니다.`, `The ${a.space} workspace has no active tab.`, `${a.space} 作業スペースにアクティブなタブがありません。`, `${a.space} 工作区中没有活动标签页。`));
  const dialog = tabState.get(t.id)?.dialog;
  if (dialog && !DIALOG_OK.has(a.__cmd)) throw new Error(T(`대화상자가 열려 있어 페이지가 멈춰 있습니다. ${dialogText(dialog)}`, `A dialog is open and the page is paused. ${dialogText(dialog)}`, `ダイアログが開いているため、ページが止まっています。${dialogText(dialog)}`, `对话框处于打开状态，页面已暂停。${dialogText(dialog)}`));
  if (user) userTabSpace.set(t.id, a.space);
  else {
    if (!t.active) await chrome.tabs.update(t.id, { active: true });
    if (s.currentTab !== t.id) {
      s.currentTab = t.id;
      await saveSpaces();
    }
  }
  a.__userTab = user;
  a.__tabId = t.id;
  a.__url = t.url;
  return t.id;
}

// 이동을 시작하는 start()를 실행하고, 그 이동이 끝날 때(complete)까지 기다립니다. start는 탭 id를 돌려줍니다.
// 이벤트를 start 전에 받기 시작해야 빠른 이동의 loading·complete를 놓치지 않습니다.
async function navigate(start, timeout = 15000) {
  const seen = new Map(); // 탭 id → loading을 본 뒤 complete가 왔는지
  let wake = () => {};
  const onUpdated = (id, info) => {
    if (info.status === 'loading') seen.set(id, false);
    else if (info.status === 'complete' && seen.has(id)) { seen.set(id, true); wake(); }
  };
  chrome.tabs.onUpdated.addListener(onUpdated);
  try {
    const tabId = await start();
    const end = Date.now() + timeout;
    // 같은 문서 안의 이동(#해시)이나 이미 있는 주소는 loading 없이 끝나므로, 200ms 안에 시작하지 않으면 끝난 것으로 봅니다.
    const quietUntil = Date.now() + 200;
    while (Date.now() < end) {
      if (seen.get(tabId) === true) break;
      if (!seen.has(tabId) && Date.now() >= quietUntil && (await chrome.tabs.get(tabId)).status === 'complete') break;
      await new Promise((res) => { wake = res; setTimeout(res, seen.has(tabId) ? 250 : 50); });
    }
    return chrome.tabs.get(tabId);
  } finally {
    chrome.tabs.onUpdated.removeListener(onUpdated);
  }
}

// 이동 결과입니다. 요청한 주소에 그대로 도착했으면 주소를 생략하고(에이전트가 이미 압니다), 리다이렉트 등으로 바뀌었을 때만 적습니다.
function arrived(t, requested) {
  const same = t.url.replace(/\/$/, '') === requested.replace(/\/$/, '');
  return same ? `[${t.id}] ${t.title}` : `[${t.id}] ${t.title} — ${t.url}`;
}

// ---- 인증 화면(CAPTCHA·봇 확인) 감지 ----
// 인증 화면은 풀거나 우회하지 않습니다. 에이전트가 헤매지 않도록 알려 주어 사용자에게 넘기게 합니다.
// 보이지 않는 reCAPTCHA v3·hCaptcha 배지와 화면에 없는 위젯은 세지 않습니다.
const challengeJs = () => `(() => {
  const shown = (el) => { const r = el.getBoundingClientRect(); return r.width >= 30 && r.height >= 30 && (!el.checkVisibility || el.checkVisibility({ visibilityProperty: true, opacityProperty: true })); };
  const frame = (re) => [...document.querySelectorAll('iframe')].some((f) => re.test(f.src) && !/size=invisible/.test(f.src) && shown(f));
  if (/^(Just a moment|잠시만 기다리십시오|잠시만 기다려 주세요|Attention Required)/i.test(document.title) || document.querySelector('#challenge-form, #cf-challenge-running, #challenge-stage')) return { kind: ${JSON.stringify(T('Cloudflare 확인 화면', 'Cloudflare check page', 'Cloudflare 確認画面', 'Cloudflare 验证页面'))}, auto: true };
  if (frame(/captcha-delivery\\.com/)) return { kind: 'DataDome' };
  const px = document.querySelector('#px-captcha'); if (px && shown(px)) return { kind: 'PerimeterX' };
  if (frame(/challenges\\.cloudflare\\.com/)) return { kind: 'Cloudflare Turnstile' };
  if (frame(/\\/recaptcha\\/(api2|enterprise)\\/(anchor|bframe)/)) return { kind: 'reCAPTCHA' };
  if (frame(/hcaptcha\\.com/)) return { kind: 'hCaptcha' };
  if (frame(/arkoselabs\\.com|funcaptcha\\.com/)) return { kind: 'Arkose(FunCaptcha)' };
  return null;
})()`;

async function detectChallenge(tabId) {
  return evalMain(tabId, challengeJs()).catch(() => null);
}

// 이동 뒤에 붙일 안내입니다. Cloudflare 확인 화면은 보통 몇 초 안에 저절로 넘어가므로 최대 10초 기다려 봅니다.
async function challengeNote(tabId) {
  let c = await detectChallenge(tabId);
  if (!c) return '';
  if (c.auto) {
    const t0 = Date.now();
    while (c?.auto && Date.now() - t0 < 10000) {
      await sleep(500);
      c = await detectChallenge(tabId);
    }
    if (!c) {
      const tab = await chrome.tabs.get(tabId);
      const sec = ((Date.now() - t0) / 1000).toFixed(1);
      return T(` Cloudflare 확인 화면이 ${sec}초 만에 저절로 넘어갔습니다: [${tab.id}] ${tab.title} — ${tab.url}`, ` The Cloudflare check page cleared by itself in ${sec}s: [${tab.id}] ${tab.title} — ${tab.url}`, ` Cloudflare 確認画面は ${sec} 秒で自動的に通過しました: [${tab.id}] ${tab.title} — ${tab.url}`, ` Cloudflare 验证页面在 ${sec} 秒后自动通过：[${tab.id}] ${tab.title} — ${tab.url}`);
    }
  }
  const tab = await chrome.tabs.get(tabId).catch(() => null);
  const name = tab && spaceOfWindow(tab.windowId);
  if (name && (await settings()).notifyChallenge) notify(`challenge:${name}`, 'Nabitab', T(`${hostOf(tab.url)}에 인증 화면(${c.kind})이 있습니다. 에이전트 창에서 직접 처리해 주십시오.`, `${hostOf(tab.url)} shows a verification page (${c.kind}). Please handle it yourself in the agent window.`, `${hostOf(tab.url)} に認証画面(${c.kind})があります。エージェントウィンドウで直接対応してください。`, `${hostOf(tab.url)} 出现验证页面（${c.kind}）。请在代理窗口中亲自处理。`));
  return T(` ⚠ 인증 화면(${c.kind})이 있습니다. 풀거나 우회하지 말고 handoff로 사용자에게 넘긴 뒤, 사용자가 끝났다고 하면 reclaim하십시오.`, ` ⚠ Verification page (${c.kind}). Do not solve or bypass it; hand it to the user with handoff, and reclaim when the user says they are done.`, ` ⚠ 認証画面(${c.kind})があります。解いたり回避したりせず、handoff でユーザーに渡し、ユーザーが終わったと言ったら reclaim してください。`, ` ⚠ 验证页面（${c.kind}）。不要破解或绕过，请用 handoff 交给用户，用户说完成后再 reclaim。`);
}

function normalizeUrl(u) {
  if (!u) throw new Error(T('URL이 필요합니다.', 'A URL is required.', 'URL が必要です。', '需要 URL。'));
  return /^[a-z][a-z0-9+.-]*:/i.test(u) ? u : `https://${u}`;
}

// ---- CDP 세션 ----

function st(tabId) {
  let s = tabState.get(tabId);
  // net: 네트워크 응답 기록, mods·buttons: key down·mouse down으로 누르고 있는 수정 키와 마우스 버튼
  if (!s) tabState.set(tabId, (s = { sessions: new Map(), dialog: null, refFrames: new Map(), focusFrameKey: null, net: null, log: null, mods: 0, buttons: 0 }));
  return s;
}

function onDetached(tabId) {
  attached.delete(tabId);
  const net = tabState.get(tabId)?.net;
  if (net) net.on = false; // 디버거가 떨어지면(사용자가 안내 바에서 취소 등) 기록도 끝납니다.
  const log = tabState.get(tabId)?.log;
  if (log) log.on = false;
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
  // 폼 제출처럼 입력 처리 뒤에 시작되는 이동을 settleNavigation이 알 수 있게 기록합니다.
  if (method === 'Page.frameRequestedNavigation' && !src.sessionId && params.disposition === 'currentTab') s.navReq = { t: Date.now(), frameId: params.frameId };
  if (!src.sessionId && ((method === 'Page.frameNavigated' && !params.frame.parentId) || (method === 'Page.navigatedWithinDocument' && params.frameId === s.navReq?.frameId))) s.navDone = Date.now();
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
  } else if (method === 'Log.entryAdded' && s.log?.on) {
    const e = params.entry;
    addLog(s.log, e.level, e.source, e.text, e.url ? `${e.url}${e.lineNumber != null ? `:${e.lineNumber + 1}` : ''}` : '');
  } else if (method === 'Runtime.consoleAPICalled' && s.log?.console) {
    const level = { warning: 'warning', error: 'error', assert: 'error', debug: 'verbose' }[params.type] || 'info';
    const text = (params.args || []).map((v) => (v.type === 'string' ? v.value : v.unserializableValue ?? (v.value !== undefined ? JSON.stringify(v.value) : v.description ?? v.type))).join(' ');
    const fr = params.stackTrace?.callFrames?.[0];
    addLog(s.log, level, `console.${params.type}`, text, fr ? `${fr.url}:${fr.lineNumber + 1}` : '');
  } else if (method === 'Runtime.exceptionThrown' && s.log?.console) {
    const d = params.exceptionDetails;
    addLog(s.log, 'error', 'exception', d.exception?.description || d.text, d.url ? `${d.url}:${d.lineNumber + 1}` : '');
  } else if (method === 'Network.responseReceived' && s.net?.on) {
    const r = params.response;
    if ((!s.net.filter || r.url.includes(s.net.filter)) && (s.net.all || params.type === 'XHR' || params.type === 'Fetch')) {
      s.net.entries.push({ n: ++s.net.seq, id: params.requestId, sid: src.sessionId, url: r.url, status: r.status, mime: r.mimeType, type: params.type, done: false, failed: null });
      if (s.net.entries.length > 500) s.net.entries.shift();
    }
  } else if ((method === 'Network.loadingFinished' || method === 'Network.loadingFailed') && s.net?.on) {
    const e = s.net.entries.find((x) => x.id === params.requestId);
    if (e) Object.assign(e, { done: true, failed: params.errorText || null });
  } else if (method === 'Page.downloadWillBegin') {
    // 에이전트 탭에서 시작된 다운로드라는 표시입니다. 상태와 저장 경로는 chrome.downloads로 추적합니다.
    const d = { tabId: src.tabId, space: null, url: params.url, name: params.suggestedFilename, state: 'inProgress', t: Date.now(), id: null, path: null, bytes: 0 };
    downloads.push(d);
    if (downloads.length > 20) downloads.shift();
    chrome.tabs.get(src.tabId).then((t) => {
      d.space = spaceOfWindow(t.windowId);
      note(d.space, T(`다운로드가 시작되었습니다: ${d.name} (downloads --wait로 완료를 기다릴 수 있습니다)`, `Download started: ${d.name} (use downloads --wait to wait for it to finish)`, `ダウンロードが始まりました: ${d.name} (downloads --wait で完了を待てます)`, `下载已开始：${d.name}（可用 downloads --wait 等待完成）`));
    }).catch(() => {});
  }
  for (const w of eventWaiters) {
    if (w.tabId === src.tabId && w.method === method) { eventWaiters.delete(w); w.resolve({ params, sid: src.sessionId }); }
  }
});

// 에이전트 탭의 다운로드는 사용자 파일과 섞이지 않게 기본 다운로드 폴더 안의 nabitab 폴더에 저장합니다.
// 확장 API는 기본 다운로드 폴더 밖의 경로를 지정할 수 없습니다.
chrome.downloads.onDeterminingFilename.addListener((item, suggest) => {
  const match = () => downloads.find((d) => d.id == null && (d.url === item.url || d.url === item.finalUrl) && Date.now() - d.t < 15000);
  const decide = (d) => {
    if (!d) return suggest();
    d.id = item.id;
    suggest({ filename: `nabitab/${item.filename.split(/[\\/]/).pop()}`, conflictAction: 'uniquify' });
  };
  if (match()) return decide(match());
  // 시작 이벤트가 조금 늦게 올 수 있으므로, 에이전트가 방금 명령을 실행했을 때만 잠깐(최대 0.5초) 기다립니다.
  if (Date.now() - lastCommandAt > 15000) return suggest();
  (async () => {
    for (let i = 0; i < 10 && !match(); i++) await sleep(50);
    decide(match());
  })();
  return true;
});

chrome.downloads.onChanged.addListener(async (delta) => {
  const d = downloads.find((x) => x.id === delta.id);
  if (!d || !delta.state) return;
  const state = { complete: 'completed', interrupted: 'canceled' }[delta.state.current] || 'inProgress';
  // 경로를 먼저 채운 뒤 상태를 바꿉니다. downloads --wait가 완료를 보는 순간 경로가 비어 있지 않게 합니다.
  const [item] = await chrome.downloads.search({ id: delta.id });
  if (item) Object.assign(d, { path: item.filename, bytes: item.bytesReceived });
  d.state = state;
});

// 다음에 오는 CDP 이벤트를 기다립니다. 시간이 지나면 null을 돌려줍니다.
function waitEvent(tabId, method, timeout) {
  return new Promise((resolve) => {
    const w = { tabId, method, resolve };
    eventWaiters.add(w);
    setTimeout(() => { if (eventWaiters.delete(w)) resolve(null); }, timeout);
  });
}

// 마우스 입력을 실제로 보내기 직전에만 상태 표시가 클릭을 통과시킵니다(에이전트의 클릭이 정지 버튼에 걸리지 않게).
// 대상을 찾으며 기다리는 동안에는 사용자가 정지 버튼을 누를 수 있습니다.
const inputOn = new Set();
async function inputGate(tabId) {
  if (inputOn.has(tabId)) return;
  inputOn.add(tabId);
  await pushUi(tabId, { input: true });
}

async function send(tabId, sessionId, method, params = {}) {
  await ensureAttached(tabId);
  if (/^Input\.dispatch(Mouse|Drag|Touch)Event$/.test(method)) await inputGate(tabId);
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
  if (!owner) throw new Error(T(`iframe 위치를 알 수 없습니다: ${frame.url}`, `Cannot find the iframe position: ${frame.url}`, `iframe の位置がわかりません: ${frame.url}`, `无法确定 iframe 的位置：${frame.url}`));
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
// handle이 true면 값 대신 원격 객체 id를 돌려줍니다(파일 입력에 파일을 넣을 때).
async function evalIn(tabId, frame, fn, arg, handle = false) {
  // 페이지 함수도 T(...)로 문구를 고를 수 있도록 지금 언어와 T를 함께 넣습니다.
  const expression = `(() => { const LANG = ${JSON.stringify(LANG)}; const T = ${T}; return (${fn})((${pageLib})(), ${JSON.stringify(arg ?? null)}); })()`;
  const key = `${tabId}|${frame.key}`;
  for (let attempt = 0; attempt < 2; attempt++) {
    let ctx = worlds.get(key);
    if (ctx == null) {
      ({ executionContextId: ctx } = await send(tabId, frame.sid, 'Page.createIsolatedWorld', { frameId: frame.frameId, worldName: 'nabitab' }));
      worlds.set(key, ctx);
    }
    try {
      // userGesture: 대체 경로의 클릭이 팝업·파일 선택 창을 열 수 있도록 사용자 동작으로 취급합니다.
      const r = await send(tabId, frame.sid, 'Runtime.evaluate', { expression, contextId: ctx, returnByValue: !handle, awaitPromise: true, userGesture: true });
      if (handle) { if (r.exceptionDetails) unwrap(r); return r.result.objectId; }
      return unwrap(r);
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
    if (t === 'select') return el.multiple || el.size > 1 ? 'listbox' : 'combobox';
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
  // any가 true면 숨겨진 요소도 고릅니다(파일 입력처럼 숨겨 두고 쓰는 요소).
  const query = (selector, any = false) => {
    const shown = (el) => any || visible(el);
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
      list = [];
      for (const el of walk()) {
        if (!(el.textContent || '').toLowerCase().includes(want.toLowerCase())) continue; // 빠른 거름
        if (!visible(el) || !matches(el)) continue;
        if ([...el.children].some((c) => visible(c) && matches(c))) continue; // 가장 안쪽 요소만
        list.push(el);
      }
    } else if (sel.startsWith('role=')) {
      const m = /^role=([\w-]+)(?:\[name(\*?)="(.*)"\])?$/.exec(sel);
      if (!m) throw new Error(T(`role 선택자 형식이 잘못되었습니다: ${sel} (예: role=button[name="제출"])`, `Invalid role selector: ${sel} (e.g. role=button[name="Submit"])`, `role セレクターの形式が正しくありません: ${sel} (例: role=button[name="送信"])`, `role 选择器格式错误：${sel}（例：role=button[name="提交"]）`));
      const [, role, partial, name] = m;
      list = [...walk()].filter((el) => {
        if (roleOf(el) !== role || !shown(el)) return false;
        if (name === undefined) return true;
        const actual = fullName(el, role);
        return partial ? actual.toLowerCase().includes(name.toLowerCase()) : actual === name;
      });
    } else {
      const css = sel.startsWith('css=') ? sel.slice(4) : sel;
      const roots = [document, ...[...walk()].filter((el) => el.shadowRoot).map((el) => el.shadowRoot)];
      list = roots.flatMap((r) => [...r.querySelectorAll(css)]).filter(shown);
    }
    if (nth !== null) list = [list.at(nth)].filter(Boolean);
    return list;
  };
  const refs = () => globalThis.__nabitabRefs || (globalThis.__nabitabRefs = new Map());
  // 대상 { ref } · { selector } · { x, y } 에 해당하는 요소입니다.
  const pick = (t) => {
    const el = t.ref ? refs().get(t.ref) : t.selector ? query(t.selector, t.any)[0] : document.elementFromPoint(t.x, t.y);
    return el?.isConnected ? el : null;
  };
  return { ROLES, clean, cut, walk, roleOf, fullName, visible, describe, query, refs, pick };
}

function pageSnapshot(L, o) {
  const refs = new Map();
  globalThis.__nabitabRefs = refs;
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
    const value = el.localName === 'select' ? [...el.selectedOptions].map((op) => op.label).join(', ')
      : el.isContentEditable ? el.innerText : el.value;
    if (['textbox', 'searchbox', 'combobox', 'listbox'].includes(role) && L.clean(value)) line += ` value="${L.cut(L.clean(value))}"`;
    if (el.checked || el.getAttribute('aria-checked') === 'true') line += ' checked';
    if (el.hasAttribute('aria-expanded')) line += ` expanded=${el.getAttribute('aria-expanded')}`;
    if (el.disabled || el.getAttribute('aria-disabled') === 'true') line += ' disabled';
    if (role === 'link') {
      const h = el.getAttribute('href');
      if (h && !h.startsWith('javascript:')) line += ` -> ${L.cut(h)}`;
    }
    if (off) line += T(' (화면 밖)', ' (off-screen)', ' (画面外)', ' (屏幕外)');
    lines.push(line);
    if (lines.length >= limit) { lines.push(T(`… ${limit}개에서 잘렸습니다.`, `… Truncated at ${limit}.`, `… ${limit} 件で打ち切りました。`, `… 已在 ${limit} 项处截断。`)); break; }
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
    if (!el || !el.isConnected) return { error: T(`${t.ref} 참조가 만료되었습니다. snap을 다시 실행하십시오.`, `Ref ${t.ref} has expired. Run snap again.`, `参照 ${t.ref} は期限切れです。snap を再実行してください。`, `引用 ${t.ref} 已失效。请重新运行 snap。`) };
  } else {
    let list;
    try { list = L.query(t.selector, t.any); } catch (e) { return { error: T(`선택자를 해석할 수 없습니다: ${e.message}`, `Cannot parse the selector: ${e.message}`, `セレクターを解釈できません: ${e.message}`, `无法解析选择器：${e.message}`) }; }
    if (list.length !== 1) return { count: list.length, candidates: list.slice(0, 5).map(L.describe) };
    el = list[0];
  }
  const desc = L.describe(el);
  if (t.any) return { count: 1, x: 0, y: 0, desc, covered: null, problem: null }; // 숨겨진 요소도 허용: 위치는 쓰지 않습니다.
  if (!L.visible(el)) return { count: 1, desc, problem: T('보이지 않습니다', 'is not visible', '表示されていません', '不可见') };
  if (el.disabled || el.getAttribute('aria-disabled') === 'true') return { count: 1, desc, problem: T('비활성 상태입니다', 'is disabled', '無効になっています', '已禁用') };
  el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
  let r = el.getBoundingClientRect();
  const hidden = document.visibilityState === 'hidden';
  const animating = () => {
    const chain = new Set();
    for (let n = el; n; n = n.parentNode || n.host) chain.add(n);
    const roots = new Set([document, el.getRootNode()]);
    return [...roots].some((root) => root.getAnimations?.().some((a) => a.playState === 'running' && chain.has(a.effect?.target)));
  };
  // iframe은 부모 문서의 스크롤이 다른 프로세스에서 늦게 반영되므로 항상 50ms를 기다립니다.
  // 최상위 문서는 요소나 조상이 애니메이션 중일 때만 다음 프레임에서 다시 잽니다.
  if (t.stable && !hidden && (window.top !== window || animating())) {
    if (window.top === window) await new Promise((res) => { requestAnimationFrame(() => requestAnimationFrame(() => res())); setTimeout(res, 100); });
    else await new Promise((res) => setTimeout(res, 50));
    const r2 = el.getBoundingClientRect();
    if (r2.x !== r.x || r2.y !== r.y || r2.width !== r.width || r2.height !== r.height) return { count: 1, desc, problem: T('움직이는 중입니다', 'is moving', '動いています', '正在移动') };
    r = r2;
  }
  const x = r.left + r.width / 2, y = r.top + r.height / 2;
  if (t.hit === false) return { count: 1, x, y, w: r.width, h: r.height, desc, covered: null, problem: null, hidden }; // 마우스로 누르지 않는 동작(select·업로드)
  const root = el.getRootNode();
  const hit = (root.elementFromPoint ? root : document).elementFromPoint(x, y);
  const covered = hit && hit !== el && !el.contains(hit) && !hit.contains(el) ? L.describe(hit) : null;
  // 링크이거나 폼을 제출하는 버튼일 때만 이동이 늦게 시작될 수 있습니다(입력란을 누르는 것은 이동하지 않습니다).
  const nav = !!el.closest('a[href], area[href]') || (!!el.form && (el.type === 'submit' || el.type === 'image'));
  return { count: 1, x, y, desc, covered, problem: covered ? T(`${covered} 요소에 가려져 있습니다`, `is covered by ${covered}`, `${covered} に覆われています`, `被 ${covered} 遮挡`) : null, hidden, nav };
}

// 글을 쓰는 요소(텍스트 입력란, textarea, 편집 가능한 요소)면 포커스하고 커서를 끝에 둡니다. 아니면 ok: false.
function pageFocusEditable(L, t) {
  const el = L.pick(t);
  if (!el) return { ok: false };
  const TEXT = /^(text|search|email|url|tel|password|number|)$/;
  const field = (el.localName === 'input' && TEXT.test(el.getAttribute('type') || '')) || el.localName === 'textarea';
  if (!field && !el.isContentEditable) return { ok: false };
  el.focus({ preventScroll: true });
  const root = el.getRootNode();
  if (root.activeElement !== el && !el.contains(root.activeElement)) return { ok: false };
  if (t.select && field) {
    el.select();
    return { ok: true, selected: true, plain: true };
  }
  if (t.select) {
    let host = el;
    while (host.parentElement?.isContentEditable) host = host.parentElement;
    getSelection().selectAllChildren(host);
    return { ok: true, selected: true };
  }
  if (field) {
    try { el.setSelectionRange(el.value.length, el.value.length); } catch {} // number 등은 선택 범위를 지원하지 않습니다.
  } else {
    let host = el;
    while (host.parentElement?.isContentEditable) host = host.parentElement;
    const sel = getSelection();
    if (!host.contains(sel.anchorNode)) { sel.selectAllChildren(host); sel.collapseToEnd(); }
  }
  return { ok: true };
}

function pageIsFileInput(L, t) {
  const el = L.pick(t);
  return el?.localName === 'input' && el.type === 'file';
}

function pageElement(L, t) {
  return L.pick(t);
}

function pageSelect(L, t) {
  const el = L.pick(t);
  if (!el) return { error: T('대상을 찾을 수 없습니다.', 'Cannot find the target.', '対象が見つかりません。', '找不到目标。') };
  if (el.localName !== 'select') return { error: T(`select 요소가 아닙니다: ${L.describe(el)}. 사용자 정의 드롭다운은 click으로 열고 항목을 클릭하십시오.`, `Not a select element: ${L.describe(el)}. For a custom dropdown, open it with click and click an option.`, `select 要素ではありません: ${L.describe(el)}。カスタムドロップダウンは click で開いて項目をクリックしてください。`, `不是 select 元素：${L.describe(el)}。自定义下拉菜单请用 click 打开后点击选项。`) };
  const opts = [...el.options];
  const picked = [];
  for (const v of t.values) {
    let op = opts.find((o) => o.value === v) || opts.find((o) => L.clean(o.label) === v);
    if (!op && /^#\d+$/.test(v)) op = opts[Number(v.slice(1))];
    if (!op) {
      const all = opts.map((o) => `${o.value}(${L.clean(o.label)})`).join(', ');
      return { error: T(`"${v}"에 맞는 항목이 없습니다. 항목: ${all}`, `No option matches "${v}". Options: ${all}`, `"${v}" に一致する項目がありません。項目: ${all}`, `没有与 "${v}" 匹配的选项。选项：${all}`) };
    }
    picked.push(op);
  }
  if (picked.length > 1 && !el.multiple) return { error: T('여러 항목은 multiple select에서만 고를 수 있습니다.', 'Multiple options can be picked only in a multiple select.', '複数の項目は multiple select でのみ選べます。', '只有 multiple select 才能选择多个选项。') };
  for (const op of opts) op.selected = picked.includes(op);
  el.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
  return { picked: picked.map((o) => L.clean(o.label)) };
}

// 본문을 마크다운에 가까운 텍스트(제목 #, 목록 -, 링크 [글자](주소), 표 |)로 바꿉니다.
// 대상이 없으면 main(없으면 body)을 읽고 nav·footer는 뺍니다. 화면 밖 내용도 포함하고, 숨겨진 요소는 뺍니다.
function pageText(L, t) {
  let root = document.querySelector('main, [role=main]') || document.body;
  if (t.target) {
    root = L.pick(t);
    if (!root) return { error: T('대상을 찾지 못했습니다. snap을 다시 실행하십시오.', 'Cannot find the target. Run snap again.', '対象が見つかりませんでした。snap を再実行してください。', '找不到目标。请重新运行 snap。') };
  }
  const SKIP = /^(script|style|noscript|template|svg|canvas|iframe|button|select|input|textarea)$/;
  const BLOCK = /^(p|div|section|article|header|aside|main|ul|ol|li|h[1-6]|tr|table|blockquote|pre|figure|figcaption|dl|dt|dd|form|fieldset|details|summary|hr)$/;
  const lines = [];
  let cur = '';
  let prefix = '';
  const flush = () => {
    const s = cur.replace(/\s+/g, ' ').trim();
    if (s) {
      lines.push(prefix + s);
      prefix = '';
    }
    cur = '';
  };
  const hidden = (el) => el.checkVisibility && !el.checkVisibility({ visibilityProperty: true }) && getComputedStyle(el).display !== 'contents';
  const walk = (node) => {
    if (node.nodeType === Node.TEXT_NODE) { cur += node.data; return; }
    if (node.nodeType === Node.DOCUMENT_FRAGMENT_NODE) { node.childNodes.forEach(walk); return; }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const el = node;
    const tag = el.localName;
    if (SKIP.test(tag) || (!t.target && /^(nav|footer)$/.test(tag)) || hidden(el)) return;
    if (tag === 'br') { flush(); return; }
    if (/^h[1-6]$/.test(tag)) {
      flush();
      const s = L.clean(el.innerText);
      if (s) lines.push(`${'#'.repeat(Number(tag[1]))} ${s}`);
      return;
    }
    if (tag === 'pre') { flush(); lines.push(el.innerText); return; }
    if (tag === 'a' && el.hasAttribute('href')) {
      const s = L.clean(el.innerText) || el.getAttribute('aria-label') || el.querySelector('img[alt]')?.alt || '';
      if (s) cur += el.href.startsWith('javascript:') ? ` ${s} ` : ` [${s}](${el.href}) `;
      return;
    }
    const block = BLOCK.test(tag);
    if (block) flush();
    if (tag === 'li') prefix = '- ';
    const kids = el.shadowRoot ? el.shadowRoot.childNodes : tag === 'slot' ? el.assignedNodes({ flatten: true }) : el.childNodes;
    kids.forEach(walk);
    if (tag === 'td' || tag === 'th') cur += ' | ';
    if (block) flush();
  };
  walk(root);
  flush();
  let text = lines.join('\n');
  const max = t.max || 20000;
  if (text.length > max) text = text.slice(0, max) + T(`\n… (이하 ${text.length - max}자 생략. --max로 늘릴 수 있습니다)`, `\n… (${text.length - max} more characters omitted. Raise the limit with --max)`, `\n… (以下 ${text.length - max} 文字省略。--max で増やせます)`, `\n…（以下省略 ${text.length - max} 个字符。可用 --max 增加）`);
  return { url: location.href, title: document.title, text };
}

// 항목 선택자에 맞는 요소마다 필드 값을 뽑습니다(화면 밖 항목 포함).
// 필드 { 이름: '하위 CSS[@속성]' }: ''는 항목 자신의 글자, '@속성'은 항목 자신의 속성입니다.
// href·src는 절대 주소로 돌려줍니다. 필드가 없으면 항목의 글자와 첫 링크를 뽑습니다.
function pageExtract(L, t) {
  let items;
  try { items = L.query(t.items); } catch (e) { return { error: T(`항목 선택자를 해석할 수 없습니다: ${e.message}`, `Cannot parse the item selector: ${e.message}`, `項目セレクターを解釈できません: ${e.message}`, `无法解析项目选择器：${e.message}`) }; }
  const value = (el, spec) => {
    const m = /^(.*?)(?:@([\w-]+))?$/.exec(spec.trim());
    const sel = m[1].trim();
    const target = sel ? el.querySelector(sel) : el;
    if (!target) return null;
    if (!m[2]) return L.clean(target.innerText || target.textContent).slice(0, 1000);
    if (m[2] === 'href' || m[2] === 'src') return target[m[2]] || target.getAttribute(m[2]);
    return target.getAttribute(m[2]);
  };
  const entries = Object.entries(t.fields || {});
  const rows = [];
  try {
    for (const el of items.slice(0, t.limit ?? 100)) {
      rows.push(entries.length
        ? Object.fromEntries(entries.map(([k, spec]) => [k, value(el, spec)]))
        : { text: L.clean(el.innerText).slice(0, 300), link: (el.closest('a[href]') || el.querySelector('a[href]'))?.href || null });
    }
  } catch (e) {
    return { error: T(`필드 선택자를 해석할 수 없습니다: ${e.message}`, `Cannot parse the field selector: ${e.message}`, `フィールドセレクターを解釈できません: ${e.message}`, `无法解析字段选择器：${e.message}`) };
  }
  const root = document.scrollingElement || document.documentElement;
  // gap: 문서 끝까지 남은 높이. collect가 끝에 닿았는지 판단합니다.
  // sig: 화면에 그려진 목록이 바뀌었는지 싸게 비교하는 값입니다(가상 목록은 개수가 그대로여도 내용이 바뀝니다).
  const sig = `${items.length}|${L.clean(items[0]?.textContent || '').slice(0, 40)}|${L.clean(items.at(-1)?.textContent || '').slice(0, 40)}`;
  return { total: items.length, rows, height: root.scrollHeight, gap: root.scrollHeight - root.scrollTop - innerHeight, vh: innerHeight, sig };
}

function pageCount(L, selector) {
  return L.query(selector).length;
}

// 창이 가려져 페이지가 숨김 상태일 때 쓰는 DOM 이벤트 대체 경로입니다(isTrusted는 false가 됩니다).
function pageDomClick(L, t) {
  const el = L.pick(t);
  if (!el) return { error: T('클릭할 요소를 찾을 수 없습니다.', 'Cannot find the element to click.', 'クリックする要素が見つかりません。', '找不到要点击的元素。') };
  el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
  const r = el.getBoundingClientRect();
  const o = { bubbles: true, cancelable: true, composed: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, button: 0 };
  const p = { ...o, pointerId: 1, pointerType: 'mouse', isPrimary: true };
  for (let i = 1; i <= (t.double ? 2 : 1); i++) {
    el.dispatchEvent(new PointerEvent('pointerdown', { ...p, buttons: 1 }));
    el.dispatchEvent(new MouseEvent('mousedown', { ...o, buttons: 1, detail: i }));
    el.focus?.({ preventScroll: true });
    el.dispatchEvent(new PointerEvent('pointerup', p));
    el.dispatchEvent(new MouseEvent('mouseup', { ...o, detail: i }));
    el.click();
  }
  if (t.double) el.dispatchEvent(new MouseEvent('dblclick', { ...o, detail: 2 }));
  return {};
}

function pageDomHover(L, t) {
  const el = L.pick(t);
  if (!el) return { error: T('호버할 요소를 찾을 수 없습니다.', 'Cannot find the element to hover over.', 'ホバーする要素が見つかりません。', '找不到要悬停的元素。') };
  el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
  const r = el.getBoundingClientRect();
  const o = { bubbles: true, composed: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 };
  const p = { ...o, pointerId: 1, pointerType: 'mouse', isPrimary: true };
  el.dispatchEvent(new PointerEvent('pointerover', p));
  el.dispatchEvent(new PointerEvent('pointerenter', { ...p, bubbles: false }));
  el.dispatchEvent(new MouseEvent('mouseover', o));
  el.dispatchEvent(new MouseEvent('mouseenter', { ...o, bubbles: false }));
  el.dispatchEvent(new PointerEvent('pointermove', p));
  el.dispatchEvent(new MouseEvent('mousemove', o));
  return {};
}

// HTML5 끌어놓기와 포인터 기반 끌기를 모두 흉내 냅니다. 두 요소가 같은 프레임에 있어야 합니다.
function pageDomDrag(L, t) {
  const src = L.pick(t.from), dst = L.pick(t.to);
  if (!src || !dst) return { error: T('끌 요소 또는 놓을 요소를 찾을 수 없습니다.', 'Cannot find the element to drag or the element to drop on.', 'ドラッグする要素またはドロップ先の要素が見つかりません。', '找不到要拖动的元素或放置目标元素。') };
  const at = (el) => { const r = el.getBoundingClientRect(); return { clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 }; };
  const base = { bubbles: true, cancelable: true, composed: true };
  const p = { pointerId: 1, pointerType: 'mouse', isPrimary: true };
  const dt = new DataTransfer();
  src.dispatchEvent(new PointerEvent('pointerdown', { ...base, ...p, ...at(src), buttons: 1 }));
  src.dispatchEvent(new MouseEvent('mousedown', { ...base, ...at(src), buttons: 1 }));
  src.dispatchEvent(new DragEvent('dragstart', { ...base, ...at(src), dataTransfer: dt }));
  dst.dispatchEvent(new PointerEvent('pointermove', { ...base, ...p, ...at(dst), buttons: 1 }));
  dst.dispatchEvent(new MouseEvent('mousemove', { ...base, ...at(dst), buttons: 1 }));
  dst.dispatchEvent(new DragEvent('dragenter', { ...base, ...at(dst), dataTransfer: dt }));
  dst.dispatchEvent(new DragEvent('dragover', { ...base, ...at(dst), dataTransfer: dt }));
  dst.dispatchEvent(new DragEvent('drop', { ...base, ...at(dst), dataTransfer: dt }));
  src.dispatchEvent(new DragEvent('dragend', { ...base, ...at(dst), dataTransfer: dt }));
  dst.dispatchEvent(new PointerEvent('pointerup', { ...base, ...p, ...at(dst) }));
  dst.dispatchEvent(new MouseEvent('mouseup', { ...base, ...at(dst) }));
  return {};
}

// 포커스된 입력란의 내용을 모두 선택합니다. 리치 편집기에서는 Ctrl+A가 문단 하나만 고르기도 하므로
// 편집 영역(contenteditable 최상위)의 자식 전체를 DOM 선택으로 고르고, 편집기가 selectionchange로 따라오게 합니다.
function pageSelectAll(L) {
  let el = document.activeElement;
  while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
  if (el && (el.localName === 'input' || el.localName === 'textarea')) {
    el.select();
    return { ok: true, plain: true };
  }
  if (el?.isContentEditable) {
    let host = el;
    while (host.parentElement?.isContentEditable) host = host.parentElement;
    getSelection().selectAllChildren(host);
    return { ok: true };
  }
  return { ok: false };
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
    if (t.clear) document.execCommand('delete'); // pageSelectAll로 미리 전체를 골라 둡니다.
    document.execCommand('insertText', false, t.text);
    return {};
  }
  return { error: T('입력할 요소에 포커스가 없습니다. 먼저 입력란을 클릭하십시오.', 'No element to type into has focus. Click an input field first.', '入力する要素にフォーカスがありません。先に入力欄をクリックしてください。', '没有可输入的元素获得焦点。请先点击输入框。') };
}

// 포커스된 요소에 붙여넣기 이벤트를 보냅니다. 사용자 클립보드는 쓰지 않습니다.
// 리치 편집기는 이벤트의 clipboardData를 읽어 처리하고(preventDefault), 처리하지 않으면 handled가 false입니다.
function pagePaste(L, t) {
  let el = document.activeElement;
  while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
  const editable = !!el && (el.localName === 'input' || el.localName === 'textarea' || el.isContentEditable);
  if (!el || el === document.body) return { handled: false, editable: false };
  const dt = new DataTransfer();
  dt.setData('text/plain', t.text);
  if (t.html) dt.setData('text/html', t.html);
  const ev = new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true, composed: true });
  el.dispatchEvent(ev);
  return { handled: ev.defaultPrevented, editable };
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

const hiddenNote = () => T(' (에이전트 창이 가려져 있어 DOM 이벤트로 대체했습니다. 실제 입력이 필요하면 창이 보이게 하십시오.)',
  ' (The agent window is hidden, so this fell back to DOM events. If real input is needed, make the window visible.)',
  ' (エージェントウィンドウが隠れているため、DOM イベントで代替しました。実際の入力が必要ならウィンドウを見えるようにしてください。)',
  ' (代理窗口被遮挡，已改用 DOM 事件。如需真实输入，请让窗口可见。)');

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
// o: { timeout, stable(움직임 확인), hit(가려짐 확인, 기본 true), any(숨겨진 요소도 허용: 파일 입력) }
async function locate(tabId, target, o = {}) {
  const { timeout, stable = false, hit = true, any = false } = o;
  const s = st(tabId);
  const start = Date.now();
  const end = start + (timeout ?? DEFAULT_TIMEOUT);
  for (;;) {
    const frames = await listFrames(tabId);
    let found = null;
    if (isRef(target)) {
      const frame = frames.find((f) => f.key === s.refFrames.get(target));
      if (!frame) throw new Error(T(`${target} 참조가 만료되었습니다. snap을 다시 실행하십시오.`, `Ref ${target} has expired. Run snap again.`, `参照 ${target} は期限切れです。snap を再実行してください。`, `引用 ${target} 已失效。请重新运行 snap。`));
      const r = await evalIn(tabId, frame, pageLocate, { ref: target, stable, hit, any });
      if (r.error) throw new Error(r.error);
      found = { frame, r };
    } else {
      // 최상위 문서에 있으면 그것을 쓰고, 없을 때만 iframe 전체에서 찾습니다. 여러 iframe에 걸쳐 겹쳐도 후보를 보여 줍니다.
      const hits = [];
      for (const frame of frames) {
        if (!frame.isMain && hits.length && hits[0].frame.isMain) break;
        const r = await evalIn(tabId, frame, pageLocate, { selector: target, stable, hit, any }).catch(() => null);
        if (!r) continue;
        if (r.error) throw new Error(r.error);
        if (r.count > 0) hits.push({ frame, r });
      }
      const total = hits.reduce((n, h) => n + h.r.count, 0);
      if (total > 1) {
        const lines = hits.flatMap((h) => (h.r.candidates || [h.r.desc]).map((c) => `  ${c}${h.frame.isMain ? '' : ` (iframe ${h.frame.url})`}`));
        const hint = hits.length > 1
          ? T('여러 프레임에 걸쳐 있으므로 snap의 참조(e12)를 쓰십시오.', 'They span several frames, so use a ref (e12) from snap.', '複数のフレームにまたがっているため、snap の参照(e12)を使ってください。', '它们分布在多个框架中，请使用 snap 的引用(e12)。')
          : T('더 구체적으로 지정하거나 >> nth=N을 붙이십시오.', 'Be more specific or add >> nth=N.', 'より具体的に指定するか、>> nth=N を付けてください。', '请指定得更具体，或加上 >> nth=N。');
        throw new Error(T(`"${target}"에 맞는 요소가 ${total}개입니다. ${hint}\n${lines.join('\n')}`, `${total} elements match "${target}". ${hint}\n${lines.join('\n')}`, `"${target}" に一致する要素が ${total} 個あります。${hint}\n${lines.join('\n')}`, `有 ${total} 个元素匹配 "${target}"。${hint}\n${lines.join('\n')}`));
      }
      if (total === 1) found = hits[0];
    }
    const now = Date.now();
    if (found && (!found.r.problem || (found.r.covered && now - start > 2000))) {
      const o = await frameOrigin(tabId, frames, found.frame);
      return { frame: found.frame, x: o.x + found.r.x, y: o.y + found.r.y, w: found.r.w, h: found.r.h, desc: found.r.desc, covered: found.r.covered, hidden: !!found.r.hidden, nav: !!found.r.nav };
    }
    if (now >= end) {
      const ms = timeout ?? DEFAULT_TIMEOUT;
      throw new Error(found
        ? T(`${josa(`${target}(${found.r.desc})`, '이/가')} ${found.r.problem}.`, `${target}(${found.r.desc}) ${found.r.problem}.`, `${target}(${found.r.desc}) は${found.r.problem}。`, `${target}(${found.r.desc}) ${found.r.problem}。`)
        : T(`"${target}"에 맞는 요소를 ${ms}ms 안에 찾지 못했습니다.`, `No element matching "${target}" was found within ${ms}ms.`, `"${target}" に一致する要素が ${ms}ms 以内に見つかりませんでした。`, `在 ${ms}ms 内未找到匹配 "${target}" 的元素。`));
    }
    await sleep(100);
  }
}

const tgt = (target) => (isRef(target) ? { ref: target } : { selector: target });
const COORD = /^(-?[\d.]+),(-?[\d.]+)$/;

// kind: click · double(더블클릭) · hover(마우스만 올림)
async function mouseAt(tabId, x, y, kind) {
  const modifiers = st(tabId).mods; // key down Shift 뒤의 클릭은 Shift+클릭입니다.
  // 같은 세션의 CDP 명령은 보낸 순서대로 처리되므로, 이동·누름·뗌을 연달아 보내고 응답은 한꺼번에 기다립니다(Puppeteer와 같은 방식).
  const events = [cdp(tabId, 'Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, modifiers })];
  if (kind !== 'hover') {
    for (let n = 1; n <= (kind === 'double' ? 2 : 1); n++) {
      events.push(cdp(tabId, 'Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: n, modifiers }));
      events.push(cdp(tabId, 'Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: n, modifiers }));
    }
  }
  await Promise.all(events);
}

// select가 true면 포커스하면서 내용 전체를 선택하고, 그 결과를 st(tabId).preSelected에 남깁니다(type --clear가 왕복을 줄이려고 씁니다).
async function focusTarget(tabId, target, timeout, select = false) {
  st(tabId).covered = false;
  if (!COORD.exec(target)) {
    const loc = await locate(tabId, target, { timeout, hit: false });
    const r = await evalIn(tabId, loc.frame, pageFocusEditable, { ...tgt(target), select });
    if (r?.ok) {
      st(tabId).preSelected = r.selected ? r : null;
      st(tabId).hidden = loc.hidden;
      st(tabId).focusFrameKey = loc.frame.key;
      const label = isRef(target) ? target : `${target}(${loc.desc})`;
      return T(`${label}에 포커스했습니다.`, `Focused ${label}.`, `${label} にフォーカスしました。`, `已聚焦 ${label}。`);
    }
  }
  return clickTarget(tabId, target, timeout);
}

async function clickTarget(tabId, target, timeout, kind = 'click') {
  const verb = { click: '클릭', double: '더블클릭', hover: '호버' }[kind];
  const did = (label) => T(`${josa(label, '을/를')} ${verb}했습니다.`,
    `${{ click: 'Clicked', double: 'Double-clicked', hover: 'Hovered over' }[kind]} ${label}.`,
    `${label} ${{ click: 'をクリック', double: 'をダブルクリック', hover: 'にホバー' }[kind]}しました。`,
    `已${{ click: '点击', double: '双击', hover: '悬停于' }[kind]} ${label}。`);
  if (!target) throw new Error(T(`${verb}할 대상이 필요합니다. 참조(e12), 좌표(x,y), 선택자(text=…, role=…, css=…) 중 하나를 주십시오.`, 'A target is needed: a ref (e12), coordinates (x,y), or a selector (text=…, role=…, css=…).', '対象が必要です。参照(e12)、座標(x,y)、セレクター(text=…, role=…, css=…)のいずれかを指定してください。', '需要目标。请提供引用(e12)、坐标(x,y)或选择器(text=…, role=…, css=…)之一。'));
  const fallback = (frame, t) => domFallback(tabId, frame, kind === 'hover' ? pageDomHover : pageDomClick, { ...t, double: kind === 'double' });
  const since = Date.now();
  const settle = (fence = true) => (kind === 'hover' ? '' : settleNavigation(tabId, since, fence));
  const m = COORD.exec(target);
  if (m) {
    const hidden = (st(tabId).hidden = await isHidden(tabId));
    const main = await mainFrame(tabId);
    st(tabId).focusFrameKey = main.key;
    if (hidden) {
      await fallback(main, { x: +m[1], y: +m[2] });
      return did(`(${m[1]}, ${m[2]})`) + hiddenNote() + (await settle());
    }
    await mouseAt(tabId, +m[1], +m[2], kind);
    return did(`(${m[1]}, ${m[2]})`) + (await settle());
  }
  const loc = await locate(tabId, target, { timeout, stable: true });
  const hidden = (st(tabId).hidden = loc.hidden);
  st(tabId).focusFrameKey = loc.frame.key;
  const label = isRef(target) ? target : `${target}(${loc.desc})`;
  await approveAction(tabId, loc.desc);
  if (hidden) {
    await fallback(loc.frame, tgt(target));
    return did(label) + hiddenNote() + (await settle());
  }
  await mouseAt(tabId, loc.x, loc.y, kind);
  // type·paste가 이 경고를 결과에 붙일지 언어와 상관없이 알 수 있도록 표시해 둡니다.
  st(tabId).covered = !!loc.covered;
  return did(label) + (loc.covered ? T(` 주의: 해당 위치를 ${loc.covered} 요소가 가리고 있습니다.`, ` Warning: ${loc.covered} is covering that spot.`, ` 注意: その位置を ${loc.covered} が覆っています。`, ` 注意：该位置被 ${loc.covered} 遮挡。`) : '') + (await settle(loc.nav));
}

// 클릭·키 입력으로 페이지 이동이 시작됐으면 끝날 때까지(최대 5초) 기다리고, 이동한 페이지를 알려 줍니다.
// 입력 이벤트가 처리된 뒤에 묻기 때문에, 이동이 시작됐다면 탭은 이미 loading 상태입니다.
async function settleNavigation(tabId, since, fence = true) {
  const s = st(tabId);
  // 탭 상태만 보면 iframe·파비콘 때문에 잠깐 loading이 되는 것을 이동으로 착각하므로, 이 동작 뒤에 최상위 문서의 이동이 요청됐는지로 판단합니다.
  const requested = () => s.navReq && s.navReq.t >= since;
  // 폼 제출은 입력 처리 뒤의 작업으로 미뤄지므로, 링크·제출 버튼과 Enter는 페이지의 작업 큐를 한 번 비운 뒤에 다시 봅니다.
  if (!requested() && fence) await evalMain(tabId, 'new Promise((r) => setTimeout(r, 0))').catch(() => {});
  if (!requested()) return '';
  const { frameTree } = await cdp(tabId, 'Page.getFrameTree');
  if (s.navReq.frameId !== frameTree.frame.id) return '';
  // 이동이 시작(loading)되거나 이미 반영(같은 문서 안의 이동 포함)될 때까지 최대 1초, 그 뒤 불러오기가 끝날 때까지 최대 5초 기다립니다.
  const committed = () => s.navDone != null && s.navDone >= s.navReq.t;
  let tab = await chrome.tabs.get(tabId);
  const startBy = Date.now() + 1000;
  while (tab.status !== 'loading' && !committed() && Date.now() < startBy) {
    await sleep(30);
    tab = await chrome.tabs.get(tabId);
  }
  if (tab.status !== 'loading' && !committed()) return '';
  const endBy = Date.now() + 5000;
  while (tab.status === 'loading' && Date.now() < endBy) {
    await sleep(50);
    tab = await chrome.tabs.get(tabId);
  }
  return tab.status === 'loading'
    ? T(` 페이지가 아직 불러오는 중입니다: ${tab.pendingUrl || tab.url}`, ` The page is still loading: ${tab.pendingUrl || tab.url}`, ` ページはまだ読み込み中です: ${tab.pendingUrl || tab.url}`, ` 页面仍在加载：${tab.pendingUrl || tab.url}`)
    : T(` 페이지가 바뀌었습니다: [${tab.id}] ${tab.title} — ${tab.url}`, ` The page changed: [${tab.id}] ${tab.title} — ${tab.url}`, ` ページが変わりました: [${tab.id}] ${tab.title} — ${tab.url}`, ` 页面已变化：[${tab.id}] ${tab.title} — ${tab.url}`) + await challengeNote(tab.id);
}

// 실제 마우스로 끌어놓습니다. HTML5 끌어놓기(draggable)는 크롬이 가로챈 끌기 데이터를 놓을 위치에 전달하고,
// 포인터 이벤트로 구현한 끌기(정렬 목록 등)는 마우스 이동만으로 동작합니다.
async function mouseDrag(tabId, from, to) {
  await cdp(tabId, 'Input.setInterceptDrags', { enabled: true });
  try {
    const intercepted = waitEvent(tabId, 'Input.dragIntercepted', 1500);
    await cdp(tabId, 'Input.dispatchMouseEvent', { type: 'mouseMoved', x: from.x, y: from.y });
    await cdp(tabId, 'Input.dispatchMouseEvent', { type: 'mousePressed', x: from.x, y: from.y, button: 'left', buttons: 1, clickCount: 1 });
    const steps = 10;
    for (let i = 1; i <= steps; i++) {
      const x = from.x + ((to.x - from.x) * i) / steps, y = from.y + ((to.y - from.y) * i) / steps;
      await cdp(tabId, 'Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'left', buttons: 1 });
    }
    const drag = await Promise.race([intercepted, sleep(300).then(() => null)]);
    if (drag) {
      for (const type of ['dragEnter', 'dragOver', 'drop']) {
        await cdp(tabId, 'Input.dispatchDragEvent', { type, x: to.x, y: to.y, data: drag.params.data });
      }
    }
    await cdp(tabId, 'Input.dispatchMouseEvent', { type: 'mouseReleased', x: to.x, y: to.y, button: 'left', buttons: 0, clickCount: 1 });
    return drag ? T('HTML5 끌어놓기', 'HTML5 drag and drop', 'HTML5 ドラッグ&ドロップ', 'HTML5 拖放') : T('마우스 끌기', 'mouse drag', 'マウスドラッグ', '鼠标拖动');
  } finally {
    await cdp(tabId, 'Input.setInterceptDrags', { enabled: false }).catch(() => {});
  }
}

const NAMED_KEYS = { Enter: [13, '\r'], Tab: [9], Escape: [27], Backspace: [8], Delete: [46], ArrowUp: [38], ArrowDown: [40],
  ArrowLeft: [37], ArrowRight: [39], Home: [36], End: [35], PageUp: [33], PageDown: [34], Space: [32, ' '] };
const MODS = { Alt: 1, Control: 2, Ctrl: 2, Meta: 4, Shift: 8 };
const MOD_KEYS = { Shift: [16, 'ShiftLeft'], Control: [17, 'ControlLeft'], Ctrl: [17, 'ControlLeft'], Alt: [18, 'AltLeft'], Meta: [91, 'MetaLeft'] };

function keyInfo(k) {
  if (MOD_KEYS[k]) return { key: k === 'Ctrl' ? 'Control' : k, code: MOD_KEYS[k][1], vk: MOD_KEYS[k][0] };
  if (NAMED_KEYS[k]) {
    const [vk, text] = NAMED_KEYS[k];
    return { key: k === 'Space' ? ' ' : k, code: k, vk, text };
  }
  if (k.length === 1) {
    const up = k.toUpperCase();
    return { key: k, code: /[A-Z]/.test(up) ? `Key${up}` : /\d/.test(k) ? `Digit${k}` : '', vk: up.charCodeAt(0), text: k };
  }
  throw new Error(T(`알 수 없는 키입니다: ${k}`, `Unknown key: ${k}`, `不明なキーです: ${k}`, `未知按键：${k}`));
}

async function pressKey(tabId, combo) {
  const parts = combo.split('+');
  const k = parts.pop();
  let modifiers = st(tabId).mods; // key down으로 누르고 있는 수정 키
  for (const p of parts) {
    if (!MODS[p]) throw new Error(T(`알 수 없는 수정 키입니다: ${p}`, `Unknown modifier key: ${p}`, `不明な修飾キーです: ${p}`, `未知修饰键：${p}`));
    modifiers |= MODS[p];
  }
  let { vk, text, code, key } = keyInfo(k);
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

// CLI 인자 "이름=하위CSS[@속성]"들을 필드 객체로 바꿉니다.
function parseFields(args) {
  const fields = {};
  for (const arg of args) {
    const i = arg.indexOf('=');
    if (i < 1) throw new Error(T(`필드는 이름=하위CSS[@속성]으로 쓰십시오: ${arg}`, `Write fields as name=childCSS[@attr]: ${arg}`, `フィールドは 名前=子CSS[@属性] の形で書いてください: ${arg}`, `字段请写成 名称=子CSS[@属性]：${arg}`));
    fields[arg.slice(0, i)] = arg.slice(i + 1);
  }
  return fields;
}

const COMMANDS = {
  // 상태·목록 조회는 작업 공간 창이 없어도 새로 만들지 않습니다(빈 창이 남지 않도록).
  async status(a) {
    const tabs = await spaceTabs(a.space, { create: false });
    const muted = tabs.filter((t) => t.mutedInfo?.muted).length;
    return T(`연결되었습니다. 작업 공간 ${a.space}(전체 ${spaces.size}개), 탭 ${tabs.length}개(음소거 ${muted}개), 디버거 연결 ${attached.size}개.`,
      `Connected. Workspace ${a.space} (${spaces.size} total), ${tabs.length} tabs (${muted} muted), ${attached.size} debugger attachments.`,
      `接続しました。作業スペース ${a.space}(全 ${spaces.size} 個)、タブ ${tabs.length} 個(ミュート ${muted} 個)、デバッガー接続 ${attached.size} 個。`,
      `已连接。工作区 ${a.space}（共 ${spaces.size} 个），标签页 ${tabs.length} 个（静音 ${muted} 个），调试器连接 ${attached.size} 个。`);
  },

  async tabs(a) {
    const line = (t) => `${t.active ? '*' : ' '} [${t.id}] ${t.title || T('(제목 없음)', '(untitled)', '(タイトルなし)', '(无标题)')} — ${t.url}`;
    let out = (await spaceTabs(a.space, { create: false })).map(line).join('\n');
    // 설정에서 허용하면 사용자가 쓰는 탭도 보여 줍니다(작업 공간 창의 탭은 빼고).
    const st = await settings();
    if (st.userTabs === 'allow') {
      const mine = (await chrome.tabs.query({})).filter((t) => !spaceOfWindow(t.windowId));
      if (mine.length && st.preferUserTabs) out += `\n${T('"열린 탭 먼저 쓰기"가 켜져 있습니다. 아래 사용자 탭 중 요청한 내용을 이미 보여 주는 탭이 있으면 새로 열지 말고 그 탭에서 작업하십시오.', '"Use your open tabs first" is on: if one of the user\'s tabs below already shows what the user asked about, work in that tab instead of opening a page.', '「開いているタブを先に使う」がオンです。下のユーザーのタブに依頼された内容をすでに表示しているものがあれば、新しく開かずにそのタブで作業してください。', '"优先使用已打开的标签页"已开启：如果下面用户的某个标签页已显示所请求的内容，请在该标签页中操作，不要新开页面。')}`;
      if (mine.length) out += `\n${T("사용자 탭(tab 값으로 지정하면 읽고 조작할 수 있습니다. 앞으로 가져오거나 닫지는 않습니다):", "User's tabs (pass the tab number to read or act on one; they are never brought to the front or closed):", "ユーザーのタブ(tab の値で指定すると読み取り・操作できます。前面に出したり閉じたりはしません):", "用户的标签页(用 tab 值指定即可读取和操作;不会切到前台或关闭):")}\n${mine.map(line).join('\n')}`;
    }
    return out;
  },

  async open(a) {
    const url = normalizeUrl(a.argv?.[0]);
    const mine = await openUserTab(a, url);
    if (mine) return mine;
    // 창이 없으면 빈 창을 먼저 띄우지 않고, 열려는 주소로 바로 창을 만듭니다.
    if (url !== 'about:blank' && (await spaceWindow(a.space, { create: false })) == null) {
      const t = await navigate(async () => {
        const [tab] = await chrome.tabs.query({ windowId: await spaceWindow(a.space, { url }) });
        // 다른 명령이 같은 순간 빈 창을 만들었으면 그 탭에서 엽니다.
        if ((tab.pendingUrl || tab.url) === 'about:blank') await chrome.tabs.update(tab.id, { url });
        spaces.get(a.space).currentTab = tab.id;
        await saveSpaces();
        return tab.id;
      });
      return arrived(t, url) + await challengeNote(t.id);
    }
    const windowId = await spaceWindow(a.space);
    const tabs = await chrome.tabs.query({ windowId });
    const blank = tabs.length === 1 && tabs[0].url === 'about:blank' ? tabs[0] : null;
    // 새 창의 빈 탭에 빈 페이지를 여는 것은 이동이 아니므로 기다리지 않습니다.
    if (blank && url === 'about:blank') {
      spaces.get(a.space).currentTab = blank.id;
      await saveSpaces();
      return `[${blank.id}] ${blank.title || 'about:blank'} — about:blank`;
    }
    const t = await navigate(async () => {
      // tabs.create에 active: true를 주면 크롬이 창을 앞으로 가져오므로, 비활성으로 만든 뒤 활성화합니다.
      let tab = blank ? await chrome.tabs.update(blank.id, { url }) : await chrome.tabs.create({ windowId, url, active: false });
      tab = await chrome.tabs.update(tab.id, { active: true });
      spaces.get(a.space).currentTab = tab.id;
      await saveSpaces();
      return tab.id;
    });
    return arrived(t, url) + await challengeNote(t.id);
  },

  async go(a) {
    const url = normalizeUrl(a.argv?.[0]);
    const mine = await openUserTab(a, url);
    if (mine) return mine;
    const tabId = await resolveTab(a);
    const t = await navigate(async () => { await chrome.tabs.update(tabId, { url }); return tabId; });
    return arrived(t, url) + await challengeNote(t.id);
  },

  async back(a) {
    const tabId = await resolveTab(a);
    const t = await navigate(async () => { await chrome.tabs.goBack(tabId); return tabId; });
    return `[${t.id}] ${t.title} — ${t.url}` + await challengeNote(t.id);
  },

  async use(a) {
    const id = Number(a.argv?.[0]);
    const o = { space: a.space, tab: id, __cmd: 'use' };
    const tabId = await resolveTab(o);
    if (o.__userTab) throw new Error(T("사용자 탭은 활성 탭으로 바꾸지 않습니다. 명령마다 tab 값으로 그 탭을 지정하십시오.", "The user's tabs are not made the active tab. Pass the tab number with each command instead.", "ユーザーのタブはアクティブなタブにしません。コマンドごとに tab の値でそのタブを指定してください。", "不会把用户的标签页设为活动标签页。请在每条命令中用 tab 值指定该标签页。"));
    return T(`${tabId}번 탭을 활성화했습니다.`, `Activated tab ${tabId}.`, `タブ ${tabId} をアクティブにしました。`, `已激活标签页 ${tabId}。`);
  },

  async close(a) {
    const tabId = await resolveTab(a);
    if (a.__userTab) throw new Error(T("사용자가 쓰는 탭은 닫지 않습니다. 닫아야 하면 사용자에게 직접 닫아 달라고 하십시오.", "The agent does not close the user's tabs. Ask the user to close it if needed.", "ユーザーが使っているタブは閉じません。必要ならユーザー自身で閉じるよう依頼してください。", "不会关闭用户正在使用的标签页。如有需要,请让用户自行关闭。"));
    await chrome.tabs.remove(tabId);
    return T(`${tabId}번 탭을 닫았습니다.`, `Closed tab ${tabId}.`, `タブ ${tabId} を閉じました。`, `已关闭标签页 ${tabId}。`);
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
        .catch((e) => ({ text: T(`(이 프레임을 읽을 수 없습니다: ${e.message})`, `(Cannot read this frame: ${e.message})`, `(このフレームを読み取れません: ${e.message})`, `(无法读取此框架：${e.message})`), refs: [] }));
      for (const ref of r.refs) refFrames.set(ref, f.key);
      count += r.refs.length;
      if (f.isMain) out.push(r.text);
      else if (r.text) out.push(`[iframe] ${f.url}${off ? T(' (화면 밖)', ' (off-screen)', ' (画面外)', ' (屏幕外)') : ''}\n${r.text.split('\n').map((l) => `  ${l}`).join('\n')}`);
    }
    s.refFrames = refFrames;
    // 클릭 등으로 나중에 뜬 인증 위젯도 에이전트가 알 수 있도록 맨 위에 적습니다.
    const c = await detectChallenge(tabId);
    if (c) out.unshift(T(`captcha: ${c.kind} — 풀거나 우회하지 말고 handoff로 사용자에게 넘기십시오.`, `captcha: ${c.kind} — do not solve or bypass it; hand it to the user with handoff.`, `captcha: ${c.kind} — 解いたり回避したりせず、handoff でユーザーに渡してください。`, `captcha: ${c.kind} — 不要破解或绕过，请用 handoff 交给用户。`));
    return out.join('\n');
  },

  // 페이지 본문(또는 대상 요소)을 텍스트로 읽습니다. --max로 글자 수 상한을 바꿉니다(기본 20000).
  async text(a) {
    const tabId = await resolveTab(a);
    const target = a.argv?.[0];
    let frame = await mainFrame(tabId);
    let t = {};
    if (target) {
      const loc = await locate(tabId, target, { timeout: a.timeout, hit: false });
      frame = loc.frame;
      t = { ...tgt(target), target: true };
    }
    const r = await evalIn(tabId, frame, pageText, { ...t, max: a.max });
    if (r.error) throw new Error(r.error);
    return `url: ${r.url}\ntitle: ${r.title}\n\n${r.text}`;
  },

  // 같은 사이트 안에서 링크를 따라가며 페이지마다 본문을 읽습니다(너비 우선).
  // crawl <시작 주소> [--depth N] [--limit N] [--max N] [--match 패턴] [--timeout ms]
  // 로그인한 상태 그대로 읽으므로 공개 크롤러가 못 보는 페이지도 모읍니다. 동작 간격 규칙이 있는 사이트는 페이지 사이에 그 간격을 둡니다.
  async crawl(a) {
    const start = normalizeUrl(a.argv?.[0]);
    if (!/^https?:/i.test(start)) throw new Error(T('crawl은 http·https 주소만 받습니다.', 'crawl accepts only http and https URLs.', 'crawl は http・https のアドレスのみ受け付けます。', 'crawl 只接受 http 和 https 地址。'));
    const depthMax = a.depth ?? 2;
    const limit = Math.min(a.limit ?? 20, 200);
    const max = a.max ?? 3000;
    const budget = a.timeout ?? 120000;
    let match = null;
    if (a.match) {
      const m = /^\/(.+)\/([a-z]*)$/.exec(a.match);
      match = m ? new RegExp(m[1], m[2]) : { test: (u) => u.includes(a.match) };
    }
    const key = (u) => { const x = new URL(u); x.hash = ''; return x.href.replace(/\/$/, ''); };
    const SKIP_EXT = /\.(pdf|zip|gz|rar|7z|exe|msi|dmg|apk|jpe?g|png|gif|webp|avif|svg|ico|mp[34]|mov|avi|webm|wav|woff2?|ttf|css|js|json|xml|rss|txt)$/i;
    const tabId = await resolveTab(a).catch(async () => {
      await COMMANDS.open({ ...a, argv: ['about:blank'] });
      return resolveTab({ space: a.space, __cmd: 'crawl' });
    });
    const t0 = Date.now();
    const queue = [{ url: start, depth: 0 }];
    const seen = new Set([key(start)]);
    const pages = [];
    const notes = [];
    let host = null;
    let waited = 0;
    while (queue.length && pages.length < limit) {
      if (Date.now() - t0 > budget) { notes.push(T(`시간 제한(${budget / 1000}초)에 걸려 멈췄습니다. 남은 링크 ${queue.length}개는 읽지 않았습니다.`, `Stopped at the time limit (${budget / 1000}s). ${queue.length} remaining links were not read.`, `時間制限(${budget / 1000} 秒)に達したため停止しました。残りのリンク ${queue.length} 件は読んでいません。`, `已达到时间限制（${budget / 1000} 秒），已停止。剩余 ${queue.length} 个链接未读取。`)); break; }
      if (workOf(a.space)?.userOwned) { notes.push(T('사용자가 창을 넘겨받아 멈췄습니다.', 'Stopped because the user took over the window.', 'ユーザーがウィンドウを引き継いだため停止しました。', '用户接管了窗口，已停止。')); break; }
      const { url, depth } = queue.shift();
      if (await blockedSite(url)) continue;
      const w = await pace({ ...a, __tabId: tabId, __url: url });
      if (w) waited += w.ms;
      const t = await navigate(async () => { await chrome.tabs.update(tabId, { url }); return tabId; });
      // 시작 주소가 리다이렉트되면(example.com → www.example.com) 도착한 호스트를 사이트 범위로 씁니다.
      if (host == null) host = hostOf(t.url);
      else if (hostOf(t.url) !== host) { notes.push(T(`${url}는 다른 사이트(${t.url})로 넘어가서 건너뛰었습니다.`, `Skipped ${url} because it went to another site (${t.url}).`, `${url} は別のサイト(${t.url})に移動したためスキップしました。`, `${url} 跳转到了其他网站（${t.url}），已跳过。`)); continue; }
      const c = await challengeNote(tabId);
      if (c) { notes.push(`${t.url}:${c}`); break; }
      // 문서를 다 받은 뒤에 본문과 링크를 그리는 사이트(Next.js 등)가 많아, 링크 수와 본문 길이가 멈출 때까지 최대 3초 기다립니다.
      // 링크 수만 봅니다(본문 길이는 시계·광고처럼 계속 바뀌는 사이트가 있어 기다림이 길어집니다).
      let prev = -1;
      for (const until = Date.now() + 3000; Date.now() < until;) {
        const now = await evalMain(tabId, 'document.links.length').catch(() => 0);
        if (now === prev && now > 0) break;
        prev = now;
        await sleep(100);
      }
      const r = await evalIn(tabId, await mainFrame(tabId), pageText, { max }).catch((e) => ({ error: e.message }));
      pages.push({ url: t.url, title: t.title, depth, ...(r.error ? { error: r.error } : { text: r.text }) });
      if (depth >= depthMax) continue;
      const links = await evalMain(tabId, '[...document.querySelectorAll("a[href]:not([download])")].map((l) => l.href)').catch(() => []);
      for (const l of links) {
        let u;
        try { u = new URL(l); } catch { continue; }
        if (!/^https?:$/.test(u.protocol) || u.hostname !== host || SKIP_EXT.test(u.pathname)) continue;
        const k = key(u.href);
        if (seen.has(k) || (match && !match.test(u.href))) continue;
        seen.add(k);
        queue.push({ url: u.href.replace(/#.*$/, ''), depth: depth + 1 });
      }
    }
    if (waited) notes.push(T(`동작 간격 제한으로 ${(waited / 1000).toFixed(1)}초 기다렸습니다.`, `Waited ${(waited / 1000).toFixed(1)}s for the rate limit.`, `動作間隔の制限で ${(waited / 1000).toFixed(1)} 秒待ちました。`, `因操作间隔限制等待了 ${(waited / 1000).toFixed(1)} 秒。`));
    const note = notes.length ? notes.join(' ') : undefined;
    return { count: pages.length, left: queue.length, seconds: +((Date.now() - t0) / 1000).toFixed(1), ...(note && { note }), pages };
  },

  // 반복되는 항목(게시물, 검색 결과 등)을 목록으로 뽑습니다. extract <항목 선택자> [이름=하위CSS[@속성]...] [--limit N]
  async extract(a) {
    const tabId = await resolveTab(a);
    const [items, ...rest] = a.argv || [];
    if (!items) throw new Error(T('extract <항목 선택자> [이름=하위CSS[@속성]...]로 쓰십시오. 예: extract css=article link=a@href 글=h2', 'Usage: extract <item selector> [name=childCSS[@attr]...]. Example: extract css=article link=a@href title=h2', '使い方: extract <項目セレクター> [名前=子CSS[@属性]...]。例: extract css=article link=a@href title=h2', '用法：extract <项目选择器> [名称=子CSS[@属性]...]。例：extract css=article link=a@href title=h2'));
    const r = await evalIn(tabId, await mainFrame(tabId), pageExtract, { items, fields: parseFields(rest), limit: a.limit ?? 100 });
    if (r.error) throw new Error(r.error);
    return { count: r.rows.length, total: r.total, rows: r.rows };
  },

  // 무한 스크롤 목록을 아래로 내리며 모읍니다. 같은 항목은 한 번만 넣고, 새 항목이 두 번 연속 없으면 멈춥니다.
  // collect <항목 선택자> [필드...] [--limit N(기본 50)] [--scrolls N(기본 10)]
  // 동작 간격 제한 규칙이 있는 사이트(SNS)에서는 스크롤 사이에도 그 간격을 둡니다.
  async collect(a) {
    const tabId = await resolveTab(a);
    const [items, ...rest] = a.argv || [];
    if (!items) throw new Error(T('collect <항목 선택자> [이름=하위CSS[@속성]...]로 쓰십시오.', 'Usage: collect <item selector> [name=childCSS[@attr]...].', '使い方: collect <項目セレクター> [名前=子CSS[@属性]...]。', '用法：collect <项目选择器> [名称=子CSS[@属性]...]。'));
    const fields = parseFields(rest);
    const limit = a.limit ?? 50;
    const scrolls = a.scrolls ?? 10;
    const frame = await mainFrame(tabId);
    const seen = new Set();
    const rows = [];
    let idle = 0;
    let endWaited = false;
    let done = 0;
    let waited = 0;
    let hiddenSeen = false;
    for (;;) {
      const r = await evalIn(tabId, frame, pageExtract, { items, fields, limit: 1000 });
      if (r.error) throw new Error(r.error);
      let added = 0;
      for (const row of r.rows) {
        const key = JSON.stringify(row);
        if (seen.has(key)) continue;
        seen.add(key);
        rows.push(row);
        added++;
        if (rows.length >= limit) break;
      }
      if (rows.length >= limit || done >= scrolls) break;
      // 끝에서 3초를 다 기다렸는데도 새 항목이 없으면 멈춥니다. 그렇지 않으면 끝에서 한 번 더 기다려 봅니다.
      idle = added || r.gap > 50 ? 0 : idle + 1;
      if (idle >= (endWaited ? 1 : 2)) break;
      endWaited = false;
      // 간격 제한은 서버 요청이 몰리지 않게 하려는 것이므로, 다음 묶음을 불러올 수 있는 문서 끝 근처(남은 높이가 화면 2장 이하)에서만
      // 간격 규칙의 40%를 기다립니다. 이미 받은 피드를 내려 읽는 동안에는 요청이 생기지 않습니다.
      const p = r.gap <= r.vh * 2 ? await pace(a, 0.4) : null;
      if (p) waited += p.ms;
      // 가려진 창은 크롬이 화면 갱신을 멈춰 scroll 이벤트가 나지 않으므로, 스크롤한 뒤 이벤트를 직접 보냅니다.
      if (await isHidden(tabId)) {
        hiddenSeen = true;
        await evalMain(tabId, "scrollBy(0, innerHeight * 0.9); dispatchEvent(new Event('scroll')); document.dispatchEvent(new Event('scroll'))");
      } else {
        const { w, h } = await evalMain(tabId, '({ w: innerWidth, h: innerHeight })');
        await cdp(tabId, 'Input.dispatchMouseEvent', { type: 'mouseWheel', x: w / 2, y: h / 2, deltaX: 0, deltaY: h * 0.9 });
      }
      done++;
      // 목록이 바뀌면 바로 다음으로 넘어갑니다. 바뀌지 않으면 문서 끝에 닿았을 때만 다음 묶음을 최대 3초 기다리고,
      // 중간이면 그려질 시간(최대 0.08초)만 줍니다.
      const started = Date.now();
      for (;;) {
        await sleep(40);
        const now = await evalIn(tabId, frame, pageExtract, { items, limit: 0 });
        if (now.sig !== r.sig || now.height !== r.height) break;
        if (Date.now() - started >= (now.gap <= 50 ? 3000 : 80)) { endWaited = now.gap <= 50; break; }
      }
    }
    const notes = [];
    if (waited) notes.push(T(`동작 간격 제한으로 ${(waited / 1000).toFixed(1)}초 기다렸습니다.`, `Waited ${(waited / 1000).toFixed(1)}s for the rate limit.`, `動作間隔の制限で ${(waited / 1000).toFixed(1)} 秒待ちました。`, `因操作间隔限制等待了 ${(waited / 1000).toFixed(1)} 秒。`));
    if (hiddenSeen && rows.length < limit) {
      notes.push(T('에이전트 창이 가려져 크롬이 화면 갱신을 멈춘 상태였습니다. 목록이 실제로 끝났을 수도 있지만, IntersectionObserver로 새 항목을 불러오는 사이트라면 더 오지 않은 것일 수 있습니다. 그때는 에이전트 창이 다른 창에 완전히 가려지지 않게 두고 다시 실행하십시오.',
        'The agent window was hidden, so Chrome had paused rendering. The list may really have ended, but on sites that load new items with IntersectionObserver, more may simply not have arrived. In that case, keep the agent window from being fully covered by other windows and run it again.',
        'エージェントウィンドウが隠れていたため、Chrome が画面の更新を止めていました。リストが本当に終わった可能性もありますが、IntersectionObserver で新しい項目を読み込むサイトなら、続きが来なかっただけかもしれません。その場合は、エージェントウィンドウが他のウィンドウに完全に隠れないようにして再実行してください。',
        '代理窗口被遮挡，Chrome 暂停了页面渲染。列表可能确实已结束，但如果网站用 IntersectionObserver 加载新项目，可能只是后续内容没有加载出来。此时请让代理窗口不被其他窗口完全遮挡，然后重新运行。'));
    }
    const note = notes.length ? notes.join(' ') : undefined;
    return { count: rows.length, scrolls: done, ...(note && { note }), rows };
  },

  async click(a) {
    const tabId = await resolveTab(a);
    return clickTarget(tabId, a.argv?.[0], a.timeout);
  },

  async dblclick(a) {
    const tabId = await resolveTab(a);
    return clickTarget(tabId, a.argv?.[0], a.timeout, 'double');
  },

  async hover(a) {
    const tabId = await resolveTab(a);
    return clickTarget(tabId, a.argv?.[0], a.timeout, 'hover');
  },

  async drag(a) {
    const tabId = await resolveTab(a);
    const [from, to] = a.argv || [];
    if (!from || !to) throw new Error(T('drag <끌 대상> <놓을 대상>으로 쓰십시오.', 'Usage: drag <source> <destination>.', '使い方: drag <ドラッグ対象> <ドロップ先>。', '用法：drag <拖动目标> <放置目标>。'));
    const hidden = await isHidden(tabId);
    const point = async (t) => {
      const m = COORD.exec(t);
      return m ? { x: +m[1], y: +m[2], frame: await mainFrame(tabId), t: { x: +m[1], y: +m[2] } } : { ...(await locate(tabId, t, { timeout: a.timeout, stable: !hidden })), t: tgt(t) };
    };
    const dst = await point(to);
    const src = await point(from); // 놓을 곳을 먼저 화면에 들인 뒤 끌 대상을 찾아, 둘 다 보이는 위치에서 끕니다.
    if (hidden) {
      if (src.frame.key !== dst.frame.key) throw new Error(T('창이 가려진 상태에서는 같은 프레임 안에서만 끌 수 있습니다.', 'While the window is hidden, you can drag only within the same frame.', 'ウィンドウが隠れている間は、同じフレーム内でのみドラッグできます。', '窗口被遮挡时，只能在同一框架内拖动。'));
      await domFallback(tabId, src.frame, pageDomDrag, { from: src.t, to: dst.t });
      return T(`${josa(from, '을/를')} ${to}에 끌어 놓았습니다.`, `Dragged ${from} to ${to}.`, `${from} を ${to} にドラッグしました。`, `已将 ${from} 拖到 ${to}。`) + hiddenNote();
    }
    const how = await mouseDrag(tabId, src, dst);
    return T(`${josa(from, '을/를')} ${to}에 끌어 놓았습니다(${how}).`, `Dragged ${from} to ${to} (${how}).`, `${from} を ${to} にドラッグしました(${how})。`, `已将 ${from} 拖到 ${to}（${how}）。`);
  },

  // 값, 보이는 이름, #순번(0부터) 중 하나로 고릅니다. multiple select는 여러 개를 줄 수 있습니다.
  async select(a) {
    const tabId = await resolveTab(a);
    const [target, ...values] = a.argv || [];
    if (!target || !values.length) throw new Error(T('select <대상> <값 또는 이름...>으로 쓰십시오. 순번은 #0처럼 씁니다.', 'Usage: select <target> <value or label...>. Write an index like #0.', '使い方: select <対象> <値または名前...>。順番は #0 のように書きます。', '用法：select <目标> <值或名称...>。序号写成 #0 这样。'));
    const loc = await locate(tabId, target, { timeout: a.timeout, hit: false });
    const r = await evalIn(tabId, loc.frame, pageSelect, { ...tgt(target), values });
    if (r.error) throw new Error(r.error);
    const label = isRef(target) ? target : `${target}(${loc.desc})`;
    const picked = r.picked.join(', ');
    return T(`${label}에서 ${josa(picked, '을/를')} 선택했습니다.`, `Selected ${picked} in ${label}.`, `${label} で ${picked} を選択しました。`, `已在 ${label} 中选择 ${picked}。`);
  },

  // 파일 입력(숨겨져 있어도)에는 파일을 바로 넣고, 파일 선택 창을 여는 버튼이면 창을 가로채 넣습니다.
  async upload(a) {
    const tabId = await resolveTab(a);
    const [target, ...files] = a.argv || [];
    if (!target || !files.length) throw new Error(T('upload <대상> <파일 경로...>로 쓰십시오.', 'Usage: upload <target> <file path...>.', '使い方: upload <対象> <ファイルパス...>。', '用法：upload <目标> <文件路径...>。'));
    // 웹스토어에서 설치한 확장은 '파일 URL에 대한 액세스 허용'이 기본으로 꺼져 있고, 꺼져 있으면 크롬이 파일 넣기를 "Not allowed"로 막습니다.
    if (!(await chrome.extension.isAllowedFileSchemeAccess())) throw new Error(T("파일을 올리려면 크롬의 chrome://extensions에서 Nabitab의 '세부정보'를 열고 '파일 URL에 대한 액세스 허용'을 켜야 합니다. 사용자에게 켜 달라고 한 뒤 다시 시도하십시오.", "To upload files, Nabitab needs \"Allow access to file URLs\" turned on (chrome://extensions > Nabitab > Details). Ask the user to turn it on, then try again.", "ファイルをアップロードするには、chrome://extensions で Nabitab の「詳細」を開き、「ファイルの URL へのアクセスを許可する」をオンにする必要があります。ユーザーにオンにしてもらってから再試行してください。", "要上传文件，需要在 chrome://extensions 中打开 Nabitab 的「详情」，并开启「允许访问文件网址」。请让用户开启后再重试。"));
    const loc = await locate(tabId, target, { timeout: a.timeout, any: true });
    const t = { ...tgt(target), any: true };
    const label = isRef(target) ? target : `${target}(${loc.desc})`;
    if (await evalIn(tabId, loc.frame, pageIsFileInput, t)) {
      const objectId = await evalIn(tabId, loc.frame, pageElement, t, true);
      await send(tabId, loc.frame.sid, 'DOM.setFileInputFiles', { files, objectId });
      return T(`${label}에 파일 ${files.length}개를 넣었습니다.`, `Added ${files.length} files to ${label}.`, `${label} にファイルを ${files.length} 個入れました。`, `已向 ${label} 添加 ${files.length} 个文件。`);
    }
    await send(tabId, loc.frame.sid, 'Page.setInterceptFileChooserDialog', { enabled: true });
    try {
      const chooser = waitEvent(tabId, 'Page.fileChooserOpened', (a.timeout ?? DEFAULT_TIMEOUT) + 2000);
      await clickTarget(tabId, target, a.timeout);
      const ev = await chooser;
      if (!ev) throw new Error(T(`${josa(label, '을/를')} 눌렀지만 파일 선택 창이 열리지 않았습니다.`, `Clicked ${label}, but no file chooser opened.`, `${label} を押しましたが、ファイル選択ダイアログが開きませんでした。`, `已点击 ${label}，但文件选择窗口没有打开。`));
      await send(tabId, ev.sid, 'DOM.setFileInputFiles', { files, backendNodeId: ev.params.backendNodeId });
      return T(`${josa(label, '이/가')} 연 파일 선택 창에 파일 ${files.length}개를 넣었습니다.`, `Added ${files.length} files to the file chooser opened by ${label}.`, `${label} が開いたファイル選択ダイアログにファイルを ${files.length} 個入れました。`, `已向 ${label} 打开的文件选择窗口添加 ${files.length} 个文件。`);
    } finally {
      await send(tabId, loc.frame.sid, 'Page.setInterceptFileChooserDialog', { enabled: false }).catch(() => {});
    }
  },

  // 에이전트 탭에서 받은 최근 파일입니다(기본 다운로드 폴더\nabitab). --wait면 진행 중인 다운로드가 끝날 때까지 기다립니다(기본 30초).
  async downloads(a) {
    const mine = () => downloads.filter((d) => d.space === a.space);
    if (a.wait) {
      const end = Date.now() + (a.timeout ?? 30000);
      // 클릭 직후에는 시작 이벤트가 아직 안 왔을 수 있으므로, 진행 중인 것이 없으면 새 다운로드를 최대 3초 기다립니다.
      const before = mine().at(-1);
      const startBy = Date.now() + 3000;
      while (!mine().some((d) => d.state === 'inProgress') && mine().at(-1) === before && Date.now() < startBy) await sleep(100);
      while (mine().some((d) => d.state === 'inProgress') && Date.now() < end) await sleep(200);
    }
    if (!mine().length) return T('이 작업 공간의 탭에서 받은 파일이 없습니다.', 'No files were downloaded from tabs in this workspace.', 'この作業スペースのタブでダウンロードしたファイルはありません。', '此工作区的标签页没有下载过文件。');
    const label = { inProgress: T('받는 중', 'downloading', 'ダウンロード中', '下载中'), completed: T('완료', 'done', '完了', '完成'), canceled: T('취소됨', 'canceled', 'キャンセル済み', '已取消') };
    return mine().slice(-10).map((d) => `${label[d.state] || d.state}: ${d.name}${d.path ? ` -> ${d.path} (${T(`${d.bytes}바이트`, `${d.bytes} bytes`, `${d.bytes} バイト`, `${d.bytes} 字节`)})` : ''}`).join('\n');
  },

  // 첫 인자가 참조나 선택자이면 먼저 클릭해 포커스를 옮긴 뒤 입력합니다.
  async type(a) {
    const tabId = await resolveTab(a);
    const argv = a.argv || [];
    let text = argv.join(' ');
    let note = '';
    st(tabId).preSelected = null;
    if (argv.length > 1 && (a.has_target || isRef(argv[0]) || isSelector(argv[0]))) {
      note = await focusTarget(tabId, argv[0], a.timeout, !!a.clear);
      text = argv.slice(1).join(' ');
    }
    if (note ? st(tabId).hidden : await isHidden(tabId)) {
      const frame = await focusFrame(tabId);
      if (a.clear) {
        await evalIn(tabId, frame, pageSelectAll);
        await sleep(50); // 리치 편집기가 selectionchange를 반영할 시간을 줍니다.
      }
      await domFallback(tabId, frame, pageDomType, { text, clear: !!a.clear });
      return T(`${text.length}자를 입력했습니다.`, `Typed ${text.length} characters.`, `${text.length} 文字を入力しました。`, `已输入 ${text.length} 个字符。`) + hiddenNote();
    }
    if (a.clear) {
      const sel = st(tabId).preSelected || (await evalIn(tabId, await focusFrame(tabId), pageSelectAll));
      if (!sel?.ok) await pressKey(tabId, 'Control+a');
      if (!sel?.plain) await sleep(50); // 리치 편집기가 selectionchange를 반영할 시간을 줍니다(일반 입력란은 즉시 반영됩니다).
      // 선택한 내용은 새 글자를 넣으면 그 글자로 바뀌므로, 넣을 글자가 있으면 지우는 키를 따로 보내지 않습니다.
      if (!text) await pressKey(tabId, 'Backspace');
    }
    await cdp(tabId, 'Input.insertText', { text });
    return T(`${text.length}자를 입력했습니다.`, `Typed ${text.length} characters.`, `${text.length} 文字を入力しました。`, `已输入 ${text.length} 个字符。`) + (note && st(tabId).covered ? ` ${note}` : '');
  },

  // 붙여넣기입니다. 리치 편집기(Draft.js, Lexical, ProseMirror 등)는 붙여넣기 이벤트로 처리하므로
  // 서식(--html)과 편집기 고유 동작(링크 미리보기, 멘션 등)이 살아납니다. 이벤트를 처리하지 않는 입력란에는 일반 입력으로 넣습니다.
  async paste(a) {
    const tabId = await resolveTab(a);
    const argv = a.argv || [];
    let text = argv.join(' ');
    let note = '';
    if (argv.length > 1 && (a.has_target || isRef(argv[0]) || isSelector(argv[0]))) {
      note = await focusTarget(tabId, argv[0], a.timeout);
      text = argv.slice(1).join(' ');
    }
    const frame = await focusFrame(tabId);
    const r = await evalIn(tabId, frame, pagePaste, { text, html: a.html || null });
    const warn = note && st(tabId).covered ? ` ${note}` : '';
    if (r.handled) return T(`${text.length}자를 붙여 넣었습니다(편집기가 붙여넣기를 처리).`, `Pasted ${text.length} characters (the editor handled the paste).`, `${text.length} 文字を貼り付けました(エディターが貼り付けを処理)。`, `已粘贴 ${text.length} 个字符（编辑器处理了粘贴）。`) + warn;
    if (!r.editable) throw new Error(T('붙여 넣을 요소에 포커스가 없습니다. 대상을 주거나 먼저 입력란을 클릭하십시오.', 'No element to paste into has focus. Give a target or click an input field first.', '貼り付ける要素にフォーカスがありません。対象を指定するか、先に入力欄をクリックしてください。', '没有可粘贴的元素获得焦点。请指定目标或先点击输入框。'));
    if (await isHidden(tabId)) {
      await domFallback(tabId, frame, pageDomType, { text, clear: false });
      return T(`${text.length}자를 붙여 넣었습니다(일반 입력).`, `Pasted ${text.length} characters (as plain input).`, `${text.length} 文字を貼り付けました(通常入力)。`, `已粘贴 ${text.length} 个字符（普通输入）。`) + hiddenNote();
    }
    await cdp(tabId, 'Input.insertText', { text });
    return T(`${text.length}자를 붙여 넣었습니다(일반 입력).`, `Pasted ${text.length} characters (as plain input).`, `${text.length} 文字を貼り付けました(通常入力)。`, `已粘贴 ${text.length} 个字符（普通输入）。`) + warn;
  },

  async press(a) {
    const tabId = await resolveTab(a);
    const combo = a.argv?.[0];
    if (!combo) throw new Error(T('누를 키가 필요합니다. 예: Enter, Control+a', 'A key to press is required. Example: Enter, Control+a', '押すキーが必要です。例: Enter, Control+a', '需要要按的键。例：Enter, Control+a'));
    const since = Date.now();
    const fallback = await pressKey(tabId, combo);
    return T(`${josa(combo, '을/를')} 눌렀습니다.`, `Pressed ${combo}.`, `${combo} を押しました。`, `已按下 ${combo}。`) + (fallback ? hiddenNote() : '') + (await settleNavigation(tabId, since, /^(Enter|NumpadEnter)$/.test(combo.split('+').pop())));
  },

  async scroll(a) {
    const tabId = await resolveTab(a);
    const v = a.argv?.[0];
    const dy = v == null || v === 'down' ? 600 : v === 'up' ? -600 : Number(v);
    if (!Number.isFinite(dy)) throw new Error(T('스크롤 양은 숫자, up, down 중 하나여야 합니다.', 'The scroll amount must be a number, up, or down.', 'スクロール量は数値、up、down のいずれかにしてください。', '滚动量必须是数字、up 或 down。'));
    if (await isHidden(tabId)) {
      await evalMain(tabId, `scrollBy(0, ${dy})`);
    } else {
      const { w, h } = await evalMain(tabId, '({ w: innerWidth, h: innerHeight })');
      await cdp(tabId, 'Input.dispatchMouseEvent', { type: 'mouseWheel', x: w / 2, y: h / 2, deltaX: 0, deltaY: dy });
      await sleep(300);
    }
    const pos = await evalMain(tabId, 'Math.round(scrollY)');
    return T(`스크롤 위치: ${pos}`, `Scroll position: ${pos}`, `スクロール位置: ${pos}`, `滚动位置：${pos}`);
  },

  // 시간(ms), 텍스트, 선택자(text=, role=, css=), 주소(url=일부)를 기다립니다. --gone이면 사라질 때까지 기다립니다.
  async wait(a) {
    const v = (a.argv || []).join(' ');
    if (/^\d+$/.test(v)) { await sleep(Number(v)); return T(`${v}ms 기다렸습니다.`, `Waited ${v}ms.`, `${v}ms 待ちました。`, `已等待 ${v}ms。`); }
    if (!v) throw new Error(T('기다릴 시간(ms), 텍스트, 선택자, url=주소 중 하나가 필요합니다.', 'Give a time (ms), text, a selector, or url=address to wait for.', '待つ時間(ms)、テキスト、セレクター、url=アドレスのいずれかが必要です。', '需要等待时间(ms)、文本、选择器或 url=地址之一。'));
    const tabId = await resolveTab(a);
    const timeout = a.timeout ?? 10000;
    const end = Date.now() + timeout;
    const gone = !!a.gone;
    let check;
    if (v.startsWith('url=')) {
      check = async () => (await chrome.tabs.get(tabId)).url.includes(v.slice(4));
    } else if (v.startsWith('js=')) {
      // 페이지에서 식이 참이 될 때까지 기다립니다(Promise면 결과를 기다림, 오류는 거짓으로 봄).
      const expr = `(async () => { try { return !!(await (${v.slice(3)})); } catch { return false; } })()`;
      check = async () => evalMain(tabId, expr).catch(() => false);
    } else if (isSelector(v)) {
      check = async () => {
        let n = 0;
        for (const f of await listFrames(tabId)) n += await evalIn(tabId, f, pageCount, v).catch((e) => { if (/^Error: /.test(e.message)) throw e; return 0; });
        return n > 0;
      };
    } else {
      const expr = `!!document.body && document.body.innerText.includes(${JSON.stringify(v)})`;
      check = async () => evalMain(tabId, expr).catch(() => false);
    }
    while (Date.now() < end) {
      if ((await check()) !== gone) {
        return v.startsWith('js=')
          ? T(`조건이 ${gone ? '거짓' : '참'}이 되었습니다: ${v.slice(3)}`, `The condition became ${gone ? 'false' : 'true'}: ${v.slice(3)}`, `条件が${gone ? '偽' : '真'}になりました: ${v.slice(3)}`, `条件已变为${gone ? '假' : '真'}：${v.slice(3)}`)
          : T(`${josa(`"${v}"`, '이/가')} ${gone ? '사라졌습니다' : '나타났습니다'}.`, `"${v}" ${gone ? 'disappeared' : 'appeared'}.`, `"${v}" が${gone ? '消えました' : '現れました'}。`, `"${v}" 已${gone ? '消失' : '出现'}。`);
      }
      await sleep(200);
    }
    throw new Error(v.startsWith('js=')
      ? T(`조건이 ${timeout}ms 안에 ${gone ? '거짓' : '참'}이 되지 않았습니다: ${v.slice(3)}`, `The condition did not become ${gone ? 'false' : 'true'} within ${timeout}ms: ${v.slice(3)}`, `条件が ${timeout}ms 以内に${gone ? '偽' : '真'}になりませんでした: ${v.slice(3)}`, `条件未在 ${timeout}ms 内变为${gone ? '假' : '真'}：${v.slice(3)}`)
      : T(`${josa(`"${v}"`, '이/가')} ${timeout}ms 안에 ${gone ? '사라지지' : '나타나지'} 않았습니다.`, `"${v}" did not ${gone ? 'disappear' : 'appear'} within ${timeout}ms.`, `"${v}" は ${timeout}ms 以内に${gone ? '消えません' : '現れません'}でした。`, `"${v}" 未在 ${timeout}ms 内${gone ? '消失' : '出现'}。`));
  },

  async dialog(a) {
    const tabId = await resolveTab(a);
    const s = st(tabId);
    const d = s.dialog;
    if (!d) throw new Error(T('열린 대화상자가 없습니다.', 'No dialog is open.', '開いているダイアログはありません。', '没有打开的对话框。'));
    const [action, ...rest] = a.argv || [];
    if (action !== 'accept' && action !== 'dismiss') throw new Error(T('dialog accept [입력값] 또는 dialog dismiss로 쓰십시오.', 'Usage: dialog accept [value] or dialog dismiss.', '使い方: dialog accept [入力値] または dialog dismiss。', '用法：dialog accept [输入值] 或 dialog dismiss。'));
    const params = { accept: action === 'accept' };
    if (rest.length) params.promptText = rest.join(' ');
    await send(tabId, d.sessionId, 'Page.handleJavaScriptDialog', params);
    // confirm 직후 prompt처럼 다음 대화상자가 응답보다 먼저 열릴 수 있으므로, 처리한 대화상자일 때만 지웁니다.
    if (s.dialog === d) s.dialog = null;
    return T(`${d.type} 대화상자를 ${params.accept ? '수락' : '거절'}했습니다.`, `${params.accept ? 'Accepted' : 'Dismissed'} the ${d.type} dialog.`, `${d.type} ダイアログを${params.accept ? '承認' : '拒否'}しました。`, `已${params.accept ? '接受' : '拒绝'} ${d.type} 对话框。`);
  },

  async shot(a) {
    const tabId = await resolveTab(a);
    // 숨김 상태의 창은 화면을 그리지 않아 캡처가 끝나지 않으므로 먼저 확인합니다.
    // 최소화된 창은 restore 옵션이 있을 때만 잠시 복원했다가 다시 최소화합니다(화면에 잠시 나타납니다).
    let reminimize = null;
    if (!st(tabId).dialog && await isHidden(tabId)) {
      const { windowId } = await chrome.tabs.get(tabId);
      if ((await chrome.windows.get(windowId)).state === 'minimized') {
        if (!a.restore) throw new Error(T('에이전트 창이 최소화되어 있어 스크린샷을 찍을 수 없습니다. restore 옵션을 주면 창을 잠시 복원해 찍습니다.', 'The agent window is minimized, so a screenshot cannot be taken. With the restore option, the window is briefly restored to take it.', 'エージェントウィンドウが最小化されているため、スクリーンショットを撮れません。restore オプションを付けると、ウィンドウを一時的に復元して撮ります。', '代理窗口已最小化，无法截图。加上 restore 选项会暂时恢复窗口再截图。'));
        await chrome.windows.update(windowId, { state: 'normal' });
        await sleep(300);
        reminimize = windowId;
      }
      if (await isHidden(tabId)) throw new Error(T('에이전트 창이 다른 창에 가려져 있어 스크린샷을 찍을 수 없습니다. handoff로 창을 보이게 하십시오.', 'The agent window is covered by another window, so a screenshot cannot be taken. Make the window visible with handoff.', 'エージェントウィンドウが他のウィンドウに隠れているため、スクリーンショットを撮れません。handoff でウィンドウを見えるようにしてください。', '代理窗口被其他窗口遮挡，无法截图。请用 handoff 让窗口可见。'));
    }
    let resized = false;
    try {
      // 대상(참조·선택자)을 주면 그 요소만 찍습니다. 화면 가운데로 스크롤한 뒤 요소의 상자를 잘라냅니다.
      const target = (a.argv || [])[0];
      let clip;
      if (target && (isRef(target) || isSelector(target))) {
        let loc = await locate(tabId, target, { timeout: a.timeout, hit: false });
        let m = await cdp(tabId, 'Page.getLayoutMetrics');
        // 창에 보이는 크기보다 큰 요소는 창 밖 부분이 그려지지 않아 같은 화면이 반복되어 찍히므로,
        // 잠시 화면 크기를 페이지 크기로 늘려 찍은 뒤 되돌립니다(창 자체의 크기는 바뀌지 않습니다).
        const cv = m.cssVisualViewport;
        if (loc.x - loc.w / 2 < 0 || loc.y - loc.h / 2 < 0 || loc.x + loc.w / 2 > cv.clientWidth || loc.y + loc.h / 2 > cv.clientHeight) {
          const cs = m.cssContentSize;
          await cdp(tabId, 'Emulation.setDeviceMetricsOverride', {
            width: Math.ceil(Math.min(Math.max(cv.clientWidth, cs.width), 16384)),
            height: Math.ceil(Math.min(Math.max(cv.clientHeight, cs.height), 16384)),
            deviceScaleFactor: 0, mobile: false,
          });
          resized = true;
          loc = await locate(tabId, target, { timeout: a.timeout, hit: false });
          m = await cdp(tabId, 'Page.getLayoutMetrics');
        }
        // clip은 CSS 픽셀에 배율(Windows 화면 배율 등, zoom)을 곱한 단위입니다.
        const v = m.cssVisualViewport;
        const z = v.zoom || 1;
        clip = { x: (v.pageX + loc.x - loc.w / 2) * z, y: (v.pageY + loc.y - loc.h / 2) * z, width: Math.max(1, loc.w * z), height: Math.max(1, loc.h * z), scale: 1 };
      }
      await pushUi(tabId, { hidden: true }); // 창 표시는 스크린샷에 넣지 않습니다.
      const { data } = await cdp(tabId, 'Page.captureScreenshot', { format: 'png', ...(clip && { clip, captureBeyondViewport: true }) });
      return { png: data };
    } finally {
      pushUi(tabId, { hidden: false });
      if (resized) await cdp(tabId, 'Emulation.clearDeviceMetricsOverride').catch(() => {});
      if (reminimize != null) await chrome.windows.update(reminimize, { state: 'minimized' }).catch(() => {});
    }
  },

  async eval(a) {
    const tabId = await resolveTab(a);
    return evalMain(tabId, (a.argv || []).join(' '));
  },

  // --fresh면 작업 공간 정보를 넘기지 않아, 브라우저를 다시 시작한 것과 같은 상태(주소 목록과 창 위치로 찾기)가 됩니다.
  async reload(a) {
    if (!a.fresh) {
      const out = {};
      for (const [name, s] of spaces) out[name] = { winId: s.winId, currentTab: s.currentTab, popupWins: s.popupWins, userOwned: s.userOwned, task: tasks.get(name) };
      await chrome.storage.local.set({ reloadSpaces: out, reloadGuests: guestsOut() });
    }
    setTimeout(() => chrome.runtime.reload(), 100);
    return a.fresh
      ? T('확장 프로그램을 다시 불러옵니다(작업 공간 정보를 넘기지 않음).', 'Reloading the extension (without carrying over workspace info).', '拡張機能を再読み込みします(作業スペースの情報は引き継ぎません)。', '正在重新加载扩展（不保留工作区信息）。')
      : T('확장 프로그램을 다시 불러옵니다.', 'Reloading the extension.', '拡張機能を再読み込みします。', '正在重新加载扩展。');
  },

  async handoff(a) {
    const winId = await spaceWindow(a.space);
    await chrome.windows.update(winId, { focused: true, drawAttention: true });
    spaces.get(a.space).userOwned = 'handoff'; // 조작 명령을 막고, release가 사용자가 쓰는 창을 닫지 않게 합니다.
    await saveSpaces();
    await refreshSpaceUi(a.space);
    return T(`${a.space} 작업 공간의 창을 앞으로 가져왔습니다. 사용자가 작업을 이어받을 수 있습니다.`, `Brought the ${a.space} workspace window to the front. The user can take over now.`, `${a.space} 作業スペースのウィンドウを前面に出しました。ユーザーが作業を引き継げます。`, `已将 ${a.space} 工作区的窗口置于前台。用户可以接手操作。`);
  },

  // 작업 공간 목록입니다. spaces close <이름>은 그 공간의 창(팝업 포함)을 닫습니다.
  async spaces(a) {
    const [action, name] = a.argv || [];
    if (action === 'close') {
      if (!spaces.has(name)) throw new Error(T(`${name} 작업 공간이 없습니다.`, `There is no ${name} workspace.`, `${name} 作業スペースはありません。`, `没有 ${name} 工作区。`));
      await closeSpace(name);
      return T(`${name} 작업 공간을 닫았습니다.`, `Closed the ${name} workspace.`, `${name} 作業スペースを閉じました。`, `已关闭 ${name} 工作区。`);
    }
    if (action) throw new Error(T('spaces 또는 spaces close <이름>으로 쓰십시오.', 'Usage: spaces or spaces close <name>.', '使い方: spaces または spaces close <名前>。', '用法：spaces 或 spaces close <名称>。'));
    if (!spaces.size) return T('작업 공간이 없습니다.', 'There are no workspaces.', '作業スペースはありません。', '没有工作区。');
    const lines = [];
    for (const [n, s] of spaces) {
      const tabs = await spaceTabs(n, { create: false });
      const cur = tabs.find((t) => t.id === s.currentTab) || tabs.find((t) => t.active);
      const owner = s.userOwned === 'user' ? T(', 사용자가 조작 중', ', in use by the user', '、ユーザーが操作中', '，用户正在操作')
        : s.userOwned === 'stopped' ? T(', 사용자가 멈춤', ', stopped by the user', '、ユーザーが停止', '，用户已停止')
        : s.userOwned ? T(', 사용자에게 넘김', ', handed to the user', '、ユーザーに引き渡し済み', '，已交给用户') : '';
      lines.push(`${n === a.space ? '*' : ' '} ${n}: ${T(`탭 ${tabs.length}개`, `${tabs.length} tabs`, `タブ ${tabs.length} 個`, `${tabs.length} 个标签页`)}${owner} — ${cur?.url || ''}`);
    }
    return lines.join('\n');
  },

  async refresh(a) {
    const tabId = await resolveTab(a);
    const t = await navigate(async () => { await chrome.tabs.reload(tabId); return tabId; });
    return `[${t.id}] ${t.title} — ${t.url}` + await challengeNote(t.id);
  },

  async forward(a) {
    const tabId = await resolveTab(a);
    const t = await navigate(async () => { await chrome.tabs.goForward(tabId); return tabId; });
    return `[${t.id}] ${t.title} — ${t.url}` + await challengeNote(t.id);
  },

  // 마우스를 단계별로 다룹니다: mouse move|down|up x,y [--button left|right|middle] · mouse wheel x,y [세로] [가로]
  // 좌표는 최상위 화면 기준 CSS 픽셀입니다. 누른 버튼은 up 전까지 이동(move)에 함께 실립니다.
  async mouse(a) {
    const tabId = await resolveTab(a);
    const [action, at, dy, dx] = a.argv || [];
    const m = COORD.exec(at || '');
    const type = { move: 'mouseMoved', down: 'mousePressed', up: 'mouseReleased', wheel: 'mouseWheel' }[action];
    if (!type || !m) throw new Error(T('mouse move|down|up|wheel x,y ...로 쓰십시오. 예: mouse down 100,200', 'Usage: mouse move|down|up|wheel x,y ... Example: mouse down 100,200', '使い方: mouse move|down|up|wheel x,y ...。例: mouse down 100,200', '用法：mouse move|down|up|wheel x,y ...。例：mouse down 100,200'));
    if (await isHidden(tabId)) throw new Error(T('에이전트 창이 가려져 있어 크롬이 마우스 입력을 버립니다. 창이 보이게 하거나 click·drag를 쓰십시오.', 'The agent window is hidden, so Chrome drops mouse input. Make the window visible or use click or drag.', 'エージェントウィンドウが隠れているため、Chrome がマウス入力を破棄します。ウィンドウを見えるようにするか、click・drag を使ってください。', '代理窗口被遮挡，Chrome 会丢弃鼠标输入。请让窗口可见，或使用 click、drag。'));
    const s = st(tabId);
    const button = a.button || 'left';
    const bit = { left: 1, right: 2, middle: 4 }[button];
    if (!bit) throw new Error(T('--button은 left, right, middle 중 하나입니다.', '--button must be left, right, or middle.', '--button は left、right、middle のいずれかです。', '--button 必须是 left、right 或 middle。'));
    if (action === 'down') s.buttons |= bit;
    const p = { type, x: Number(m[1]), y: Number(m[2]), modifiers: s.mods, buttons: s.buttons };
    if (action === 'down' || action === 'up') Object.assign(p, { button, clickCount: 1 });
    if (action === 'move') p.button = s.buttons & 1 ? 'left' : s.buttons & 2 ? 'right' : s.buttons & 4 ? 'middle' : 'none';
    if (action === 'wheel') Object.assign(p, { deltaY: Number(dy ?? 100), deltaX: Number(dx ?? 0) });
    if (action === 'up') p.buttons = s.buttons & ~bit;
    await cdp(tabId, 'Input.dispatchMouseEvent', p);
    if (action === 'up') s.buttons &= ~bit;
    return `${T('마우스', 'Mouse', 'マウス', '鼠标')} ${action}: (${p.x}, ${p.y})${action === 'down' || action === 'up' ? ` ${button}` : ''}`;
  },

  // 키를 누른 채로 두거나 뗍니다: key down|up <키>. 수정 키(Shift 등)를 누르고 있는 동안의 click·press에는 그 키가 함께 실립니다.
  async key(a) {
    const tabId = await resolveTab(a);
    const [action, k] = a.argv || [];
    if (!['down', 'up'].includes(action) || !k) throw new Error(T('key down|up <키>로 쓰십시오. 예: key down Shift', 'Usage: key down|up <key>. Example: key down Shift', '使い方: key down|up <キー>。例: key down Shift', '用法：key down|up <键>。例：key down Shift'));
    if (await isHidden(tabId)) throw new Error(T('에이전트 창이 가려져 있어 크롬이 키 입력을 버립니다. 창이 보이게 하거나 press를 쓰십시오.', 'The agent window is hidden, so Chrome drops key input. Make the window visible or use press.', 'エージェントウィンドウが隠れているため、Chrome がキー入力を破棄します。ウィンドウを見えるようにするか、press を使ってください。', '代理窗口被遮挡，Chrome 会丢弃键盘输入。请让窗口可见，或使用 press。'));
    const s = st(tabId);
    const info = keyInfo(k);
    if (MODS[k] && action === 'down') s.mods |= MODS[k];
    const text = s.mods & 7 ? undefined : info.text;
    const base = { key: info.key, code: info.code, windowsVirtualKeyCode: info.vk, modifiers: s.mods };
    await cdp(tabId, 'Input.dispatchKeyEvent', action === 'down' ? { ...base, type: text ? 'keyDown' : 'rawKeyDown', text, unmodifiedText: text } : { ...base, type: 'keyUp' });
    if (MODS[k] && action === 'up') s.mods &= ~MODS[k];
    return T(`${k} 키 ${action === 'down' ? '누름' : '뗌'}`, `${k} key ${action === 'down' ? 'down' : 'up'}`, `${k} キー${action === 'down' ? 'を押下' : 'を解放'}`, `${k} 键${action === 'down' ? '按下' : '松开'}`);
  },

  // 네트워크 응답 엿보기: net start [주소 일부] [--all] · net list [주소 일부] · net wait <주소 일부> · net body <번호> [--max N] · net stop
  // 기본은 XHR·fetch 응답만 기록합니다(--all: 문서·이미지 등 모두). 기록하는 동안에는 디버거를 떼지 않으므로 안내 바가 계속 보입니다.
  async net(a) {
    const tabId = await resolveTab(a);
    const s = st(tabId);
    const [action = 'list', arg] = a.argv || [];
    const line = (e) => `#${e.n} ${e.status} ${e.type} ${e.done ? '' : T('(받는 중) ', '(loading) ', '(受信中) ', '(接收中) ')}${e.failed ? T(`(실패: ${e.failed}) `, `(failed: ${e.failed}) `, `(失敗: ${e.failed}) `, `(失败：${e.failed}) `) : ''}${e.url}`;
    if (action === 'start') {
      await send(tabId, undefined, 'Network.enable', { maxTotalBufferSize: 50e6, maxResourceBufferSize: 10e6 });
      s.net = { on: true, filter: arg || '', all: !!a.all, entries: [], seq: 0, mark: 0 };
      return T(`네트워크 응답 기록을 시작했습니다(${arg ? `주소에 "${arg}" 포함` : '모든 주소'}, ${a.all ? '모든 종류' : 'XHR·fetch'}). 기록하는 동안에는 디버깅 안내 바가 계속 보입니다.`,
        `Started recording network responses (${arg ? `URLs containing "${arg}"` : 'all URLs'}, ${a.all ? 'all types' : 'XHR/fetch'}). The debugging info bar stays visible while recording.`,
        `ネットワーク応答の記録を始めました(${arg ? `アドレスに "${arg}" を含む` : 'すべてのアドレス'}, ${a.all ? 'すべての種類' : 'XHR・fetch'})。記録中はデバッグの通知バーが表示されたままになります。`,
        `已开始记录网络响应（${arg ? `地址包含 "${arg}"` : '所有地址'}，${a.all ? '所有类型' : 'XHR·fetch'}）。记录期间调试提示栏会一直显示。`);
    }
    if (action === 'stop') {
      if (s.net?.on) await send(tabId, undefined, 'Network.disable').catch(() => {});
      s.net = null;
      return T('네트워크 응답 기록을 멈췄습니다.', 'Stopped recording network responses.', 'ネットワーク応答の記録を停止しました。', '已停止记录网络响应。');
    }
    if (!s.net) throw new Error(T('먼저 net start로 기록을 시작하십시오.', 'Start recording with net start first.', '先に net start で記録を始めてください。', '请先用 net start 开始记录。'));
    const stopped = s.net.on ? '' : T('\n(디버거가 떨어져 기록이 멈췄습니다. net start로 다시 시작하십시오.)', '\n(The debugger detached and recording stopped. Restart it with net start.)', '\n(デバッガーが切断されたため記録が止まりました。net start で再開してください。)', '\n(调试器已断开，记录已停止。请用 net start 重新开始。)');
    if (action === 'list') {
      const list = s.net.entries.filter((e) => !arg || e.url.includes(arg)).slice(-50);
      return (list.length ? list.map(line).join('\n') : T('기록된 응답이 없습니다.', 'No responses recorded.', '記録された応答はありません。', '没有记录到响应。')) + stopped;
    }
    if (action === 'wait') {
      // 직전 net wait(또는 start) 뒤에 들어온 응답 중 주소가 맞고 다 받은 것을 기다립니다.
      if (!arg) throw new Error(T('net wait <주소 일부>로 쓰십시오.', 'Usage: net wait <part of URL>.', '使い方: net wait <アドレスの一部>。', '用法：net wait <地址的一部分>。'));
      const end = Date.now() + (a.timeout ?? 10000);
      while (Date.now() < end) {
        const e = s.net.entries.find((x) => x.n > s.net.mark && x.done && x.url.includes(arg));
        if (e) {
          s.net.mark = e.n;
          return line(e);
        }
        await sleep(100);
      }
      throw new Error(T(`주소에 "${arg}"가 들어간 응답이 ${a.timeout ?? 10000}ms 안에 오지 않았습니다.${stopped}`, `No response with "${arg}" in its URL arrived within ${a.timeout ?? 10000}ms.${stopped}`, `アドレスに "${arg}" を含む応答が ${a.timeout ?? 10000}ms 以内に来ませんでした。${stopped}`, `${a.timeout ?? 10000}ms 内没有收到地址包含 "${arg}" 的响应。${stopped}`));
    }
    if (action === 'body') {
      const n = Number(String(arg).replace('#', ''));
      const e = s.net.entries.find((x) => x.n === n);
      if (!e) throw new Error(T(`#${arg} 응답이 없습니다. net list로 번호를 확인하십시오.`, `No response #${arg}. Check the numbers with net list.`, `#${arg} の応答はありません。net list で番号を確認してください。`, `没有 #${arg} 响应。请用 net list 查看编号。`));
      if (!e.done) throw new Error(T(`#${n} 응답을 아직 받는 중입니다.`, `Response #${n} is still loading.`, `#${n} の応答はまだ受信中です。`, `#${n} 响应仍在接收中。`));
      const r = await send(tabId, e.sid, 'Network.getResponseBody', { requestId: e.id });
      let body = r.body;
      if (r.base64Encoded) {
        if (!/json|text|javascript|xml|html/.test(e.mime)) return T(`#${n}은 ${e.mime} 바이너리 응답입니다(base64 ${r.body.length}자).`, `#${n} is a binary ${e.mime} response (${r.body.length} base64 characters).`, `#${n} は ${e.mime} のバイナリ応答です(base64 ${r.body.length} 文字)。`, `#${n} 是 ${e.mime} 二进制响应（base64 ${r.body.length} 个字符）。`);
        body = new TextDecoder().decode(Uint8Array.from(atob(r.body), (c) => c.charCodeAt(0)));
      }
      const max = a.max ?? 20000;
      return body.length > max ? body.slice(0, max) + T(`\n… (이하 ${body.length - max}자 생략. --max로 늘릴 수 있습니다)`, `\n… (${body.length - max} more characters omitted. Raise the limit with --max)`, `\n… (以下 ${body.length - max} 文字省略。--max で増やせます)`, `\n…（以下省略 ${body.length - max} 个字符。可用 --max 增加）`) : body;
    }
    throw new Error(T('net start|list|wait|body|stop 중 하나를 쓰십시오.', 'Use one of net start|list|wait|body|stop.', 'net start|list|wait|body|stop のいずれかを使ってください。', '请使用 net start|list|wait|body|stop 之一。'));
  },

  // 콘솔·오류 로그: log start [--console] · log list [error|warning] [--limit N] · log clear · log stop
  // 기본은 브라우저가 남기는 메시지(네트워크 실패, CSP, 사용 중단 경고 등)만 받는 Log 도메인을 씁니다.
  // --console은 console.* 호출과 잡히지 않은 예외까지 받지만 Runtime.enable을 쓰므로 사이트가 자동화를 알아챌 수 있습니다.
  async log(a) {
    const tabId = await resolveTab(a);
    const s = st(tabId);
    const [action = 'list', level] = a.argv || [];
    if (action === 'start') {
      await send(tabId, undefined, 'Log.enable');
      if (a.console) await send(tabId, undefined, 'Runtime.enable');
      s.log = { on: true, console: !!a.console, entries: [], seq: 0 };
      return T(`로그 기록을 시작했습니다(${a.console ? '브라우저 메시지와 console·예외. 사이트가 자동화를 알아챌 수 있으니 디버깅에만 쓰십시오' : '브라우저 메시지. console.* 출력까지 보려면 --console'}). 기록하는 동안에는 디버깅 안내 바가 계속 보입니다.`,
        `Started recording logs (${a.console ? 'browser messages plus console and exceptions. Sites may detect automation, so use this only for debugging' : 'browser messages. Add --console to include console.* output'}). The debugging info bar stays visible while recording.`,
        `ログの記録を始めました(${a.console ? 'ブラウザーのメッセージと console・例外。サイトに自動化を気付かれる可能性があるため、デバッグにのみ使ってください' : 'ブラウザーのメッセージ。console.* の出力も見るには --console'})。記録中はデバッグの通知バーが表示されたままになります。`,
        `已开始记录日志（${a.console ? '浏览器消息以及 console 和异常。网站可能会察觉自动化，请仅用于调试' : '浏览器消息。如需查看 console.* 输出，请加 --console'}）。记录期间调试提示栏会一直显示。`);
    }
    if (action === 'stop') {
      if (s.log?.on) {
        await send(tabId, undefined, 'Log.disable').catch(() => {});
        if (s.log.console) await send(tabId, undefined, 'Runtime.disable').catch(() => {});
      }
      s.log = null;
      return T('로그 기록을 멈췄습니다.', 'Stopped recording logs.', 'ログの記録を停止しました。', '已停止记录日志。');
    }
    if (!s.log) throw new Error(T('먼저 log start로 기록을 시작하십시오.', 'Start recording with log start first.', '先に log start で記録を始めてください。', '请先用 log start 开始记录。'));
    if (action === 'clear') {
      s.log.entries = [];
      return T('기록한 로그를 비웠습니다.', 'Cleared the recorded logs.', '記録したログを消去しました。', '已清空记录的日志。');
    }
    if (action !== 'list') throw new Error(T('log start|list|clear|stop 중 하나를 쓰십시오.', 'Use one of log start|list|clear|stop.', 'log start|list|clear|stop のいずれかを使ってください。', '请使用 log start|list|clear|stop 之一。'));
    const want = { error: ['error'], warning: ['error', 'warning'] }[level];
    if (level && !want) throw new Error(T('log list 뒤에는 error 또는 warning만 쓸 수 있습니다.', 'After log list, only error or warning is allowed.', 'log list の後には error または warning のみ指定できます。', 'log list 后面只能写 error 或 warning。'));
    const list = s.log.entries.filter((e) => !want || want.includes(e.level)).slice(-(a.limit ?? 50));
    const stopped = s.log.on ? '' : T('\n(디버거가 떨어져 기록이 멈췄습니다. log start로 다시 시작하십시오.)', '\n(The debugger detached and recording stopped. Restart it with log start.)', '\n(デバッガーが切断されたため記録が止まりました。log start で再開してください。)', '\n(调试器已断开，记录已停止。请用 log start 重新开始。)');
    return (list.length ? list.map((e) => `#${e.n} [${e.level}] ${e.source}: ${e.text}${e.where ? ` (${e.where})` : ''}`).join('\n') : T('기록된 로그가 없습니다.', 'No logs recorded.', '記録されたログはありません。', '没有记录到日志。')) + stopped;
  },

  // 현재 탭을 PDF로 만듭니다(배경 포함). 파일 저장은 CLI·MCP 서버가 합니다.
  async pdf(a) {
    const tabId = await resolveTab(a);
    await pushUi(tabId, { hidden: true });
    try {
      const { data } = await cdp(tabId, 'Page.printToPDF', { printBackground: true, transferMode: 'ReturnAsBase64' });
      return { pdf: data };
    } finally {
      pushUi(tabId, { hidden: false });
    }
  },

  // 에이전트가 하는 일의 이름(start)과, 끝났다는 것과 결과 한 줄(done)을 사용자의 패널과 창 표시에 남깁니다.
  async task(a) {
    const [action, ...rest] = a.argv || [];
    const text = rest.join(' ').replace(/\s+/g, ' ').trim().slice(0, 120);
    if (action !== 'done' && (action !== 'start' || !text)) throw new Error(T('task start <하는 일> 또는 task done [결과 한 줄]로 쓰십시오.', 'Usage: task start <what you are doing> or task done [one-line result].', '使い方: task start <作業名> または task done [結果を 1 行で]。', '用法：task start <正在做的事> 或 task done [一行结果]。'));
    const agent = String(a.agent || '').slice(0, 40);
    tasks.set(a.space, action === 'start' ? { agent, title: text, done: null } : { ...tasks.get(a.space), agent, done: { text, at: Date.now() } });
    await saveSpaces();
    await refreshSpaceUi(a.space);
    return action === 'start'
      ? T('사용자 패널에 하는 일을 표시했습니다. 끝나면 task done으로 알려 주십시오.', 'The user\'s panel now shows what you are doing. Report with task done when you finish.', 'ユーザーのパネルに作業名を表示しました。終わったら task done で知らせてください。', '已在用户面板显示正在做的事。完成后请用 task done 告知。')
      : T('사용자 패널에 끝났다고 표시했습니다. 창은 그대로 열려 있습니다.', 'The user\'s panel now shows this as finished. The window stays open.', 'ユーザーのパネルに完了と表示しました。ウィンドウは開いたままです。', '已在用户面板标记为完成。窗口保持打开。');
  },

  // 사용자가 쓰던 작업 공간을 에이전트가 되찾습니다. 사용자가 끝났다고 확인한 뒤에만 쓰십시오.
  // 사용자가 우클릭 메뉴로 전달한 것을 읽습니다. 기본은 아직 읽지 않은 것만(읽으면 읽음으로 표시), all은 전부, clear는 비우기.
  async inbox(a) {
    const mode = a.argv?.[0] || 'new';
    if (!['new', 'all', 'clear'].includes(mode)) throw new Error(T('inbox 뒤에는 new(기본), all, clear 중 하나를 쓰십시오.', 'After inbox, use new (default), all, or clear.', 'inbox の後には new(既定)、all、clear のいずれかを指定してください。', 'inbox 后面请写 new（默认）、all 或 clear 之一。'));
    const box = await inboxItems();
    if (mode === 'clear') {
      await saveInbox([]);
      return T(`받은 편지함을 비웠습니다(${box.length}개).`, `Cleared the inbox (${box.length} items).`, `受信箱を空にしました(${box.length} 件)。`, `已清空收件箱（${box.length} 项）。`);
    }
    const items = mode === 'all' ? box : box.filter((x) => !x.read);
    if (!items.length) {
      return mode === 'all'
        ? T('받은 편지함이 비어 있습니다.', 'The inbox is empty.', '受信箱は空です。', '收件箱为空。')
        : T('새로 전달된 것이 없습니다. 사용자는 페이지·글·링크·이미지를 우클릭해 "Nabitab 에이전트에게 전달하기"로 보낼 수 있습니다.', 'Nothing new has been sent. The user can right-click a page, text, link, or image and choose "Send to Nabitab agent".', '新しく送られたものはありません。ユーザーはページ・テキスト・リンク・画像を右クリックし、「Nabitab エージェントに送る」で送れます。', '没有新发送的内容。用户可以右键点击页面、文字、链接或图片，选择"发送给 Nabitab 代理"来发送。');
    }
    await saveInbox(box.map((x) => ({ ...x, read: true })));
    return { count: items.length, items: items.map(({ read, ...x }) => x) };
  },

  async reclaim(a) {
    // 승인을 받아야 되찾는 설정이면 승인을 띄울 창이 필요합니다.
    if (guests.get(a.space)?.userOwned && (await settings()).reclaim === 'ask') await spaceWindow(a.space);
    const s = workOf(a.space);
    if (!s) throw new Error(T(`${a.space} 작업 공간이 없습니다.`, `There is no ${a.space} workspace.`, `${a.space} 作業スペースはありません。`, `没有 ${a.space} 工作区。`));
    if (!s.userOwned) return T(`${a.space} 작업 공간은 이미 에이전트가 쓰고 있습니다.`, `The agent is already using the ${a.space} workspace.`, `${a.space} 作業スペースはすでにエージェントが使用しています。`, `${a.space} 工作区已由代理使用。`);
    // 설정 > 안전에서 '되찾기 전에 묻기'를 고르면, 에이전트 창과 패널에 허용·거부를 띄우고 사용자의 답을 기다립니다.
    const set = await settings();
    if (set.reclaim === 'ask') {
      const tabId = s.currentTab;
      const key = `${tabId}|reclaim`;
      if (grants.get(key) > Date.now()) grants.delete(key);
      else {
        if (s.approval?.waiting) throw new Error(T(`이 작업 공간에서 다른 동작(${s.approval.desc})이 사용자 승인을 기다리고 있습니다. 그 결과를 받은 뒤에 다시 시도하십시오.`, `Another action (${s.approval.desc}) in this workspace is waiting for user approval. Try again after you get its result.`, `この作業スペースでは別の動作(${s.approval.desc})がユーザーの承認を待っています。その結果を受け取ってから再試行してください。`, `此工作区中的另一个操作（${s.approval.desc}）正在等待用户批准。请在收到其结果后重试。`));
        const ok = await new Promise((resolve) => {
          s.approval = { desc: 'reclaim', kind: 'reclaim', tabId, key, resolve, waiting: true };
          setTimeout(() => resolve(null), APPROVAL_WAIT_MS);
          refreshSpaceUi(a.space);
          if (set.notifyApproval) notify(`approval:${a.space}`, 'Nabitab', T(`에이전트가 ${a.space} 작업 공간을 돌려받으려고 합니다. 허용할지 에이전트 창에서 골라 주십시오.`, `The agent wants to take back the ${a.space} workspace. Choose whether to allow it in the agent window.`, `エージェントが ${a.space} 作業スペースを取り戻そうとしています。許可するかエージェントウィンドウで選んでください。`, `代理想要收回 ${a.space} 工作区。请在代理窗口中选择是否允许。`));
        });
        if (ok === null) {
          s.approval.waiting = false; // 표시는 남겨 두고, 나중에 허용하면 다시 시도할 때 통과합니다.
          throw new Error(T('작업 공간을 되찾으려면 사용자 승인이 필요한데 25초 안에 답이 없었습니다. 사용자에게 에이전트 창(또는 Nabitab 패널)에서 허용해 달라고 말한 뒤 다시 시도하십시오.', 'Taking back the workspace needs user approval, but there was no answer within 25 seconds. Ask the user to allow it in the agent window (or the Nabitab panel), then try again.', '作業スペースを取り戻すにはユーザーの承認が必要ですが、25 秒以内に応答がありませんでした。エージェントウィンドウ(または Nabitab パネル)で許可するようユーザーに伝えてから再試行してください。', '收回工作区需要用户批准，但 25 秒内没有回应。请让用户在代理窗口（或 Nabitab 面板）中允许，然后重试。'));
        }
        if (!ok) throw new Error(T('사용자가 작업 공간을 돌려주는 것을 거부했습니다. 사용자가 끝났다고 말하기 전에는 다시 시도하지 마십시오.', 'The user declined to give the workspace back. Do not try again until the user says they are done.', 'ユーザーが作業スペースを返すことを拒否しました。ユーザーが終わったと言うまで再試行しないでください。', '用户拒绝交还工作区。在用户说完成之前请勿重试。'));
      }
    }
    s.userOwned = false;
    await saveSpaces();
    await refreshSpaceUi(a.space);
    return T(`${a.space} 작업 공간을 되찾았습니다. 사용자가 바꾼 내용이 있을 수 있으니 snap으로 다시 확인하십시오.`, `Took back the ${a.space} workspace. The user may have changed things, so check again with snap.`, `${a.space} 作業スペースを取り戻しました。ユーザーが変更した内容があるかもしれないので、snap で確認し直してください。`, `已收回 ${a.space} 工作区。用户可能做了更改，请用 snap 重新确认。`);
  },

  // 작업을 마친 에이전트가 자기 작업 공간을 정리합니다. handoff로 사용자에게 넘긴 공간은 닫지 않습니다.
  async release(a) {
    const s = spaces.get(a.space);
    // 사용자가 멈춘 것은 에이전트가 release로 풀지 못하게 남겨 둡니다.
    if (!s && !guests.get(a.space)?.userOwned) {
      tasks.delete(a.space);
      if (guests.delete(a.space)) await saveSpaces();
    }
    if (!s) return T(`${a.space} 작업 공간이 없습니다.`, `There is no ${a.space} workspace.`, `${a.space} 作業スペースはありません。`, `没有 ${a.space} 工作区。`);
    if (s.userOwned) return T(`${a.space} 작업 공간은 사용자에게 넘겼으므로 닫지 않았습니다.`, `Did not close the ${a.space} workspace because it was handed to the user.`, `${a.space} 作業スペースはユーザーに渡したため閉じませんでした。`, `${a.space} 工作区已交给用户，因此未关闭。`);
    await closeSpace(a.space);
    return T(`${a.space} 작업 공간을 닫았습니다.`, `Closed the ${a.space} workspace.`, `${a.space} 作業スペースを閉じました。`, `已关闭 ${a.space} 工作区。`);
  },

  // 동작 간격 제한 규칙입니다. pace(목록) · pace <사이트> <최소>-<최대>(ms) · pace <사이트> off · pace reset(기본값)
  async pace(a) {
    const [host, value] = a.argv || [];
    const rules = { ...(await paceRules()) };
    if (host === 'reset') {
      await chrome.storage.local.remove('pace');
      paceCache = null;
      return T('동작 간격 제한을 기본값으로 되돌렸습니다.', 'Reset the rate limits to the defaults.', '動作間隔の制限を既定値に戻しました。', '已将操作间隔限制恢复为默认值。');
    }
    if (host) {
      if (!/^[a-z0-9.-]+$/i.test(host)) throw new Error(T('사이트는 도메인으로 쓰십시오. 예: instagram.com', 'Write the site as a domain. Example: instagram.com', 'サイトはドメインで書いてください。例: instagram.com', '网站请写成域名。例：instagram.com'));
      if (value === 'off') {
        delete rules[host];
      } else {
        const m = /^(\d+)(?:-(\d+))?$/.exec(value || '');
        if (!m) throw new Error(T('pace <사이트> <최소>-<최대>(ms) 또는 pace <사이트> off로 쓰십시오. 예: pace instagram.com 1000-3000', 'Usage: pace <site> <min>-<max>(ms) or pace <site> off. Example: pace instagram.com 1000-3000', '使い方: pace <サイト> <最小>-<最大>(ms) または pace <サイト> off。例: pace instagram.com 1000-3000', '用法：pace <网站> <最小>-<最大>(ms) 或 pace <网站> off。例：pace instagram.com 1000-3000'));
        const min = Number(m[1]), max = Number(m[2] ?? m[1]);
        if (max < min || max > 60000) throw new Error(T('간격은 최소 이상, 60000ms 이하여야 합니다.', 'The max interval must be at least the min and at most 60000ms.', '間隔の最大は最小以上、60000ms 以下にしてください。', '最大间隔必须不小于最小值，且不超过 60000ms。'));
        rules[host.toLowerCase()] = [min, max];
      }
      await chrome.storage.local.set({ pace: rules });
      paceCache = null;
    }
    const lines = Object.entries(rules).map(([h, [min, max]]) => `${h}: ${min}-${max}ms`);
    return lines.length
      ? T(`쓰기 동작(${[...PACED].join(', ')}) 사이 간격:\n${lines.join('\n')}`, `Interval between write actions (${[...PACED].join(', ')}):\n${lines.join('\n')}`, `書き込み動作(${[...PACED].join(', ')})の間隔:\n${lines.join('\n')}`, `写入操作（${[...PACED].join(', ')}）之间的间隔：\n${lines.join('\n')}`)
      : T('동작 간격 제한 규칙이 없습니다.', 'There are no rate limit rules.', '動作間隔の制限ルールはありません。', '没有操作间隔限制规则。');
  },

  // 이 크롬 프로필의 ID·이름과, 알아보기 쉽도록 사용자가 마지막으로 쓴 창의 탭 제목입니다.
  // profile name <이름>으로 이름을 붙입니다.
  async profile(a) {
    const [action, name] = a.argv || [];
    if (action === 'name') {
      if (name === '-') await chrome.storage.local.remove('profileName'); // 이름 지우기
      else if (!name || !/^[\p{L}\p{N}_.-]{1,40}$/u.test(name)) throw new Error(T('이름은 글자·숫자·_.-로 40자까지 쓸 수 있습니다(지우려면 -).', 'Names may use letters, digits, and _.- up to 40 characters (use - to clear).', '名前には文字・数字・_.- を 40 文字まで使えます(消すには -)。', '名称只能使用字母、数字和 _.-，最多 40 个字符（清除请用 -）。'));
      else await chrome.storage.local.set({ profileName: name });
      await sendHello();
    } else if (action) {
      throw new Error(T('profile 또는 profile name <이름>으로 쓰십시오.', 'Usage: profile or profile name <name>.', '使い方: profile または profile name <名前>。', '用法：profile 或 profile name <名称>。'));
    }
    const p = await profileInfo();
    const wins = (await chrome.windows.getAll({ populate: true })).filter((w) => spaceOfWindow(w.id) == null && w.type === 'normal');
    const recent = [...focusHistory].reverse().map((f) => wins.find((w) => w.id === f.id)).find(Boolean) || wins[0];
    const title = recent?.tabs.find((t) => t.active)?.title || '';
    return T(`${p.name ? `이름 ${p.name}, ` : ''}사용자 창 ${wins.length}개${title ? `, 최근 창: ${title}` : ''}`,
      `${p.name ? `Name ${p.name}, ` : ''}${wins.length} user windows${title ? `, recent window: ${title}` : ''}`,
      `${p.name ? `名前 ${p.name}、` : ''}ユーザーウィンドウ ${wins.length} 個${title ? `、最近のウィンドウ: ${title}` : ''}`,
      `${p.name ? `名称 ${p.name}，` : ''}用户窗口 ${wins.length} 个${title ? `，最近的窗口：${title}` : ''}`);
  },

  // 원시 CDP 명령을 현재 탭에 보냅니다. 브라우저 수준 명령은 크롬이 확장에 허용하지 않습니다.
  async cdp(a) {
    const [method, ...rest] = a.argv || [];
    if (!method || !/^\w+\.\w+$/.test(method)) throw new Error(T('cdp <도메인.명령> [JSON 인자]로 쓰십시오. 예: cdp Page.getLayoutMetrics', 'Usage: cdp <Domain.command> [JSON params]. Example: cdp Page.getLayoutMetrics', '使い方: cdp <ドメイン.コマンド> [JSON 引数]。例: cdp Page.getLayoutMetrics', '用法：cdp <域.命令> [JSON 参数]。例：cdp Page.getLayoutMetrics'));
    let params = {};
    if (rest.length) {
      try { params = JSON.parse(rest.join(' ')); } catch (e) { throw new Error(T(`JSON 인자를 해석할 수 없습니다: ${e.message}`, `Cannot parse the JSON params: ${e.message}`, `JSON 引数を解釈できません: ${e.message}`, `无法解析 JSON 参数：${e.message}`)); }
    }
    const tabId = await resolveTab(a);
    return send(tabId, undefined, method, params);
  },
};
