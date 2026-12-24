// 사이드 채팅: 크롬 오른쪽 사이드 패널에서 PC의 에이전트(지금은 Claude Code)에게 일을 맡깁니다.
// 질문은 background.js를 거쳐 nabitab.exe로 가고, nabitab.exe가 Claude Code를 실행해 진행 사건을 실시간으로 돌려줍니다.
// 대화는 chrome.storage.local(chatSessions)에 남겨 대화 기록에서 다시 열 수 있습니다.
import { StrictMode, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import './theme.css';
import './chat.css';
import './neon.js';
import maskUrl from '../../assets/icon/icon-512.png';
import { call, type Lang, type State } from './api';
import { CHAT_TEXT, type ChatDict } from './chatText';
import { INSTALL_CMD } from './nav';

declare global {
  interface Window { neonGlyphs?: (el: HTMLElement, opts: Record<string, unknown>) => unknown }
}

type Tool = { k: 'tool'; id: string; name: string; input: string; state: 'run' | 'ok' | 'err' | 'halt' };
type Part = { k: 'text'; text: string } | { k: 'think'; text: string } | Tool;
// 호스트가 세션 파일을 읽어 보내는 변경입니다(불러오기·실시간 따라가기 공통).
type Op = { op: 'user'; text: string } | { op: 'parts'; parts: Part[] } | { op: 'done'; id: string; error: boolean };
type Loaded = { ops?: Op[]; offset?: number; age?: number; reset?: boolean };
// 파일이 이 시간 안에 바뀌었으면 그 세션이 지금 작업 중인 것으로 봅니다.
const LIVE_MS = 6000;

function applyOps(prev: Msg[], ops: Op[]): Msg[] {
  if (!ops.length) return prev;
  const all = [...prev];
  for (const o of ops) {
    const last = all[all.length - 1];
    if (o.op === 'user') all.push({ role: 'user', text: o.text });
    else if (o.op === 'parts') {
      if (last?.role === 'assistant') all[all.length - 1] = { ...last, parts: [...last.parts, ...o.parts] };
      else all.push({ role: 'assistant', parts: o.parts, status: 'done' });
    } else {
      for (let i = all.length - 1; i >= Math.max(0, all.length - 6); i--) {
        const m = all[i];
        if (m.role !== 'assistant' || !m.parts.some((p) => p.k === 'tool' && p.id === o.id)) continue;
        all[i] = { ...m, parts: m.parts.map((p) => (p.k === 'tool' && p.id === o.id ? { ...p, state: o.error ? ('err' as const) : ('ok' as const) } : p)) };
        break;
      }
    }
  }
  return all;
}
// 작업이 끝난 세션에서 결과가 없는 도구(중간에 멈춘 것)는 돌아가는 표시 대신 중립 표시로 바꿉니다.
const settle = (all: Msg[]): Msg[] => all.map((m) => (m.role === 'assistant' && m.parts.some((p) => p.k === 'tool' && p.state === 'run') ? { ...m, parts: m.parts.map((p) => (p.k === 'tool' && p.state === 'run' ? { ...p, state: 'halt' as const } : p)) } : m));
type Msg =
  | { role: 'user'; text: string; tab?: { title: string; url: string }; sent?: string[]; imgs?: string[]; nimg?: number }
  | { role: 'assistant'; parts: Part[]; status: 'run' | 'done' | 'stopped' | 'error'; error?: string; ms?: number };
type Session = { id: string; title: string; at: number; msgs: Msg[]; agent?: string };
// PC에 남은 Claude Code 세션(터미널·데스크톱 앱·사이드 채팅)입니다. 대화 내용은 고를 때 불러옵니다.
type Remote = { id: string; title: string; at: number; project: string; side: boolean };
type Opts = { agent: string; model: string; effort: string; mode: string };
// 호스트가 알려 주는 에이전트입니다(설치 여부와 모델 목록).
type Agent = { id: string; name: string; ok: boolean; models: string[]; effort?: boolean; why?: 'notInstalled' | 'needsCli' | 'unsupported' | null };
type ShareTab = { id: number; title: string; url: string; icon?: string; ok: boolean };

const MODELS = [{ id: 'opus', name: 'Opus 5.5' }, { id: 'sonnet', name: 'Sonnet 5.5' }, { id: 'haiku', name: 'Haiku 5.5' }];
const EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max'];
const CLAUDE: Agent = { id: 'claude', name: 'Claude Code', ok: true, models: MODELS.map((m) => m.id), effort: true };
// gpt-6.2-sol → GPT-6.2 Sol
// OpenCode 모델(제공자/모델)은 마지막 이름만 보여 줍니다.
const modelName = (id: string) => MODELS.find((m) => m.id === id)?.name || (id.includes('/') ? id.slice(id.lastIndexOf('/') + 1) : id).replace(/^gpt-/i, 'GPT-').split('-').map((w, i) => (i ? w[0].toUpperCase() + w.slice(1) : w)).join(' ').replace(/^GPT /, 'GPT-');
const MAX_SESSIONS = 30;
const TAB_TEXT = 20000;
const MAX_IMGS = 5;
const MAX_IMG_BYTES = 5 * 1024 * 1024; // Claude가 받는 이미지 한 장의 최대 크기
// 사용자가 우클릭 메뉴로 보낸 항목입니다(background.js의 inbox). 채팅에 붙이면 본문까지 함께 보냅니다.
type Sent = { id: string; kind: string; title: string; url: string; text?: string; selection?: string; link?: string; image?: string; note?: string; read?: boolean };
const SENT_TEXT = 60000; // 붙인 항목의 본문을 모두 합친 최대 길이
type Img = { mime: string; data: string; url: string };

const spring = { type: 'spring', stiffness: 520, damping: 34 } as const;
const press = { whileTap: { scale: 0.92 }, whileHover: { scale: 1.04 }, transition: spring } as const;

// ---- 작은 아이콘 ----
const PATHS: Record<string, string> = {
  history: 'M3 12a9 9 0 1 0 3-6.7L3 8 M3 3v5h5 M12 7v5l3 2',
  plusChat: 'M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z M12 9v6 M9 12h6',
  more: 'M12 5h.01 M12 12h.01 M12 19h.01',
  plus: 'M12 5v14 M5 12h14',
  up: 'M12 19V5 M5 12l7-7 7 7',
  down: 'M6 9l6 6 6-6',
  check: 'M5 12l5 5L20 7',
  x: 'M6 6l12 12 M18 6L6 18',
  window: 'M3 5h18v14H3z M3 9h18',
  gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z',
  lines: 'M4 6h16 M4 12h10 M4 18h7',
  mail: 'M3 5h18v14H3z M3 7l9 6 9-6',
  pen: 'M12 20h9 M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z',
  image: 'M3 5h18v14H3z M8.5 10a1.5 1.5 0 1 0 0-.01 M21 15l-5-5-9 9',
};
function I({ n, s = 16 }: { n: string; s?: number }) {
  return (
    <svg className="ci" viewBox="0 0 24 24" style={{ width: s, height: s }} aria-hidden="true">
      {PATHS[n].split(' M').map((d, i) => <path key={i} d={i ? `M${d}` : d} />)}
    </svg>
  );
}

// ---- 답변 표시: 굵게, 코드, 링크, 목록만 다루는 작은 마크다운 ----
function inline(s: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /\*\*([^*]+)\*\*|`([^`]+)`|\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g;
  let last = 0;
  for (let m; (m = re.exec(s));) {
    if (m.index > last) out.push(s.slice(last, m.index));
    if (m[1]) out.push(<strong key={m.index}>{m[1]}</strong>);
    else if (m[2]) out.push(<code key={m.index}>{m[2]}</code>);
    else out.push(<a key={m.index} href={m[4]} target="_blank" rel="noreferrer">{m[3]}</a>);
    last = re.lastIndex;
  }
  if (last < s.length) out.push(s.slice(last));
  return out;
}
function Markdown({ text }: { text: string }) {
  const blocks: ReactNode[] = [];
  const lines = text.split('\n');
  for (let i = 0; i < lines.length;) {
    // 블록 key는 시작 줄 번호입니다. 끝 줄 번호를 쓰면 스트리밍 중 목록과 바로 다음 문단의 key가 겹쳐, React가 지난 목록을 남겨 두 번 보입니다.
    const start = i;
    const l = lines[i];
    if (l.startsWith('```')) {
      const code: string[] = [];
      for (i++; i < lines.length && !lines[i].startsWith('```'); i++) code.push(lines[i]);
      i++;
      blocks.push(<pre key={start}>{code.join('\n')}</pre>);
    } else if (/^\s*([-*]|\d+\.)\s/.test(l)) {
      const ordered = /^\s*\d+\./.test(l);
      const items: string[] = [];
      for (; i < lines.length && /^\s*([-*]|\d+\.)\s/.test(lines[i]); i++) items.push(lines[i].replace(/^\s*([-*]|\d+\.)\s/, ''));
      const Tag = ordered ? 'ol' : 'ul';
      blocks.push(<Tag key={start}>{items.map((it, j) => <li key={j}>{inline(it)}</li>)}</Tag>);
    } else if (/^\s*\|/.test(l) && /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(lines[i + 1] ?? '')) {
      // 표: 머리 줄, 구분 줄(|---|:--:|), 본문 줄
      const cells = (row: string) => row.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
      const align = cells(lines[i + 1]).map((c) => (c.endsWith(':') ? (c.startsWith(':') ? 'center' : 'right') : 'left') as 'left' | 'center' | 'right');
      const head = cells(l);
      const rows: string[][] = [];
      for (i += 2; i < lines.length && /^\s*\|/.test(lines[i]); i++) rows.push(cells(lines[i]));
      blocks.push(
        <div key={start} className="md-table">
          <table>
            <thead><tr>{head.map((c, j) => <th key={j} style={{ textAlign: align[j] }}>{inline(c)}</th>)}</tr></thead>
            <tbody>{rows.map((r, k) => <tr key={k}>{head.map((_, j) => <td key={j} style={{ textAlign: align[j] }}>{inline(r[j] ?? '')}</td>)}</tr>)}</tbody>
          </table>
        </div>,
      );
    } else if (l.trim()) {
      const head = /^#{1,4}\s/.test(l);
      blocks.push(head ? <p key={start} className="md-h">{inline(l.replace(/^#+\s/, ''))}</p> : <p key={start}>{inline(l)}</p>);
      i++;
    } else i++;
  }
  return <div className="md">{blocks}</div>;
}

// ---- 네온 나비: 화면에서 사라지면 스스로 그리기를 멈추므로, 한 번만 만들고 숨겼다 보였다 합니다. ----
function NeonFly() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || el.dataset.on || !window.neonGlyphs) return;
    el.dataset.on = '1';
    if (!document.createElement('canvas').getContext('webgl2')) {
      el.classList.add('still');
      return;
    }
    window.neonGlyphs(el, { mask: maskUrl, density: 0, maskDensity: 0.75, maskBoost: 0.7, cellSize: 7, maskScale: 1.5, colors: ['#a6f3fa', '#6fd6f7', '#5aaef0', '#3a86ff', '#7fb2ff', '#ea6fe0'] });
  }, []);
  return <div className="fly" ref={ref} style={{ ['--mask' as string]: `url(${maskUrl})` }} />;
}

// ---- 펼침 메뉴 ----
function Menu({ open, onClose, className, children }: { open: boolean; onClose: () => void; className: string; children: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    addEventListener('keydown', k);
    return () => removeEventListener('keydown', k);
  }, [open, onClose]);
  // 버튼 위치에 맞춰 연 메뉴가 사이드 패널 밖으로 나가면, 안쪽으로 들어오도록 옆으로 옮깁니다.
  const ref = useRef<HTMLDivElement>(null);
  const [dx, setDx] = useState(0);
  useLayoutEffect(() => {
    if (!open) return setDx(0);
    const el = ref.current;
    if (!el) return;
    // 여는 애니메이션의 축소(scale)가 걸린 상태라 너비는 getBoundingClientRect 대신 offsetWidth로 잽니다.
    const left = el.getBoundingClientRect().left;
    const over = left + el.offsetWidth - (innerWidth - 8);
    setDx(over > 0 ? -Math.min(over, left - 8) : 0);
  }, [open]);
  return (
    <>
    {/* 입력창(.cp)은 backdrop-filter 때문에 그 안의 고정 위치 요소가 입력창 영역만 덮습니다.
        그래서 패널 전체(.side)를 덮는 막을 따로 두어, 메뉴 바깥 어디를 눌러도 닫히게 합니다.
        .side는 isolation: isolate라, body에 두면 입력창의 메뉴까지 덮습니다. */}
    {open && createPortal(<div className="scrim" onClick={onClose} />, document.querySelector('.side') || document.body)}
    <AnimatePresence>
      {open && (
        <>
          <motion.div className="scrim" onClick={onClose} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />
          <motion.div ref={ref} style={{ marginLeft: dx }} className={`menu ${className}`} initial={{ opacity: 0, y: 8, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 6, scale: 0.98 }} transition={spring}>
            {children}
          </motion.div>
        </>
      )}
    </AnimatePresence>
    </>
  );
}

function toolLabel(t: ChatDict, name: string) {
  const short = name.startsWith('mcp__') ? name.slice(name.lastIndexOf('__') + 2) : name;
  if (!name.startsWith('mcp__nabitab__') && name.startsWith('mcp__')) return short;
  return t.tools[short] || short;
}
// 도구 검색처럼 실제 작업이 아닌 단계만 숨깁니다.
const hidden = (name: string) => name === 'ToolSearch';

function Steps({ tools, t }: { tools: Tool[]; t: ChatDict }) {
  const shown = tools.filter((x) => !hidden(x.name));
  if (!shown.length) return null;
  return (
    <motion.div className="steps" layout initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={spring}>
      <AnimatePresence initial={false}>
        {shown.map((x) => (
          <motion.div key={x.id} className={`step ${x.state}`} layout initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} transition={spring}>
            <span className="mark">
              <AnimatePresence mode="wait" initial={false}>
                {x.state === 'run'
                  ? <motion.span key="r" className="spin" exit={{ scale: 0, opacity: 0 }} />
                  : <motion.span key="d" initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 700, damping: 18 }}><I n={x.state === 'ok' ? 'check' : x.state === 'halt' ? 'more' : 'x'} s={12} /></motion.span>}
              </AnimatePresence>
            </span>
            <span className="step-name">{toolLabel(t, x.name)}</span>
            {x.input && <span className="step-in">{x.input}</span>}
          </motion.div>
        ))}
      </AnimatePresence>
    </motion.div>
  );
}

function Assistant({ m, t, onWindow }: { m: Extract<Msg, { role: 'assistant' }>; t: ChatDict; onWindow: () => void }) {
  // 도구 단계는 연속된 것끼리 한 상자로 묶고, 글은 그 사이사이에 둡니다.
  const groups: (Tool[] | string | { think: string })[] = [];
  for (const p of m.parts) {
    if (p.k === 'tool') {
      const g = groups[groups.length - 1];
      if (Array.isArray(g)) g.push(p);
      else groups.push([p]);
    } else if (p.k === 'think') groups.push({ think: p.text });
    else if (p.text.trim()) groups.push(p.text);
  }
  const usedBrowser = m.parts.some((p) => p.k === 'tool' && p.name.startsWith('mcp__nabitab__'));
  return (
    <motion.div className="ai" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={spring}>
      {groups.map((g, i) =>
        Array.isArray(g) ? <Steps key={i} tools={g} t={t} />
          : typeof g === 'string' ? <Markdown key={i} text={g} />
            : (
              <motion.details key={i} className="think" initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={spring}>
                <summary><I n="more" s={12} />{t.thought}</summary>
                <div className="think-t">{g.think}</div>
              </motion.details>
            ))}
      <AnimatePresence>
        {m.status === 'run' && !groups.length && (
          <motion.div className="thinking" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <span className="dots"><i /><i /><i /></span>{t.thinking}
          </motion.div>
        )}
      </AnimatePresence>
      {m.status === 'error' && <div className="ai-err">{t.failed}{m.error ? `: ${m.error}` : ''}</div>}
      {m.status === 'stopped' && <div className="ai-note">{t.stopped}</div>}
      {m.status === 'done' && (usedBrowser || m.ms) && (
        <motion.div className="ai-foot" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
          {m.ms ? <span>{t.seconds(Math.max(1, Math.round(m.ms / 1000)))}</span> : null}
          {usedBrowser && <button className="link" onClick={onWindow}>{t.agentWindow} ↗</button>}
        </motion.div>
      )}
    </motion.div>
  );
}

function App() {
  const [lang, setLang] = useState<Lang>('en');
  const [connected, setConnected] = useState(true);
  const t = CHAT_TEXT[lang];
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [remote, setRemote] = useState<Remote[] | null>(null);
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [opts, setOpts] = useState<Opts>({ agent: 'claude', model: 'sonnet', effort: 'medium', mode: 'browser' });
  const [agents, setAgents] = useState<Agent[]>([CLAUDE]);
  const agentRef = useRef('claude');
  agentRef.current = opts.agent;
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<ShareTab | null>(null);
  const [share, setShare] = useState(true);
  const [imgs, setImgs] = useState<Img[]>([]);
  const [imgNote, setImgNote] = useState('');
  const [sent, setSent] = useState<Sent[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);
  const [menu, setMenu] = useState<'' | 'history' | 'more' | 'model' | 'mode' | 'plus'>('');
  const [copied, setCopied] = useState(false);
  const portRef = useRef<chrome.runtime.Port | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const boxRef = useRef<HTMLTextAreaElement>(null);
  // 대화 기록에서 연 세션을 실시간으로 따라갈 때 쓰는 위치(파일에서 다음에 읽을 곳)입니다.
  const followRef = useRef<{ id: string; offset: number } | null>(null);
  const [live, setLive] = useState(false);
  const sessionRef = useRef<string | null>(null);
  sessionRef.current = sessionId;

  // 상태·설정·대화 기록을 불러옵니다.
  useEffect(() => {
    call<State>('state').then((s) => { setLang(s.lang); setConnected(s.connected); }, () => setConnected(false));
    chrome.storage.local.get(['chatSessions', 'chatOpts']).then((r) => {
      setSessions(r.chatSessions || []);
      if (r.chatOpts) setOpts((o) => ({ ...o, ...r.chatOpts }));
    });
    call<Agent[]>('chatAgents').then((a) => a.length && setAgents(a), () => {});
  }, []);
  useEffect(() => { document.documentElement.lang = lang; }, [lang]);

  // 패널의 "이 n개로 채팅 시작"을 누르면 이 창의 채팅이 안 읽은 전달 항목을 붙여 새 대화를 엽니다(답을 받는 중이면 지금 대화에 붙입니다).
  const takeRef = useRef(async () => {});
  takeRef.current = async () => {
    const { chatInbox } = await chrome.storage.session.get('chatInbox');
    if (chatInbox == null || chatInbox !== (await chrome.windows.getCurrent()).id) return;
    await chrome.storage.session.remove('chatInbox');
    const { inbox = [] } = await chrome.storage.local.get('inbox');
    if (!busy) newChat();
    setSent((inbox as Sent[]).filter((x) => !x.read));
    boxRef.current?.focus();
  };
  useEffect(() => {
    takeRef.current();
    const on = (c: Record<string, chrome.storage.StorageChange>, area: string) => { if (area === 'session' && c.chatInbox?.newValue != null) takeRef.current(); };
    chrome.storage.onChanged.addListener(on);
    return () => chrome.storage.onChanged.removeListener(on);
  }, []);

  // 공유할 탭: 이 창에서 지금 보고 있는 탭입니다.
  useEffect(() => {
    let winId: number | undefined;
    const refresh = async () => {
      if (winId == null) winId = (await chrome.windows.getCurrent()).id;
      const [a] = await chrome.tabs.query({ active: true, windowId: winId });
      if (!a?.id) return setTab(null);
      setTab({ id: a.id, title: a.title || a.url || '', url: a.url || '', icon: a.favIconUrl, ok: /^https?:/.test(a.url || '') });
    };
    refresh();
    const onAct = () => refresh();
    const onUpd = (_: number, info: chrome.tabs.TabChangeInfo) => { if (info.title || info.url || info.favIconUrl || info.status === 'complete') refresh(); };
    chrome.tabs.onActivated.addListener(onAct);
    chrome.tabs.onUpdated.addListener(onUpd);
    return () => { chrome.tabs.onActivated.removeListener(onAct); chrome.tabs.onUpdated.removeListener(onUpd); };
  }, []);

  // 새 내용이 오면 맨 아래로 부드럽게 내립니다.
  useLayoutEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  }, [msgs]);

  // 입력창 높이를 내용에 맞춥니다. 크롬은 빈 입력창의 높이에 안내 문구까지 넣어 계산하므로,
  // 사이드 패널이 열리는 동안(폭이 아주 좁을 때) 잰 높이가 남지 않도록 폭이 바뀔 때마다 다시 잽니다.
  const fit = () => {
    const el = boxRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(input ? el.scrollHeight : 33, 160)}px`;
  };
  useLayoutEffect(fit, [input]);
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => fit());
    ro.observe(el);
    return () => ro.disconnect();
  }, [input]);

  const saveOpts = (o: Partial<Opts>) => {
    const next = { ...opts, ...o };
    setOpts(next);
    chrome.storage.local.set({ chatOpts: next });
  };
  // 대화(세션)는 에이전트마다 따로라서, 에이전트를 바꾸면 새 대화로 시작합니다.
  const pickAgent = (a: Agent) => {
    if (!a.ok || a.id === opts.agent) return;
    saveOpts({ agent: a.id, model: a.id === 'claude' ? 'sonnet' : a.models[0] || '' });
    if (msgs.length) newChat();
  };

  const persist = (id: string, all: Msg[]) => {
    const first = all.find((m) => m.role === 'user') as Extract<Msg, { role: 'user' }> | undefined;
    const done = all.map((m) => (m.role === 'assistant' && m.status === 'run' ? { ...m, status: 'stopped' as const } : m.role === 'user' && m.imgs ? { ...m, imgs: undefined, nimg: m.imgs.length } : m));
    setSessions((prev) => {
      const next = [{ id, title: (first?.text || '').slice(0, 60), at: Date.now(), msgs: done, agent: agentRef.current }, ...prev.filter((s) => s.id !== id)].slice(0, MAX_SESSIONS);
      chrome.storage.local.set({ chatSessions: next });
      return next;
    });
  };

  // 마지막 답변을 고칩니다.
  const patch = (fn: (m: Extract<Msg, { role: 'assistant' }>) => Extract<Msg, { role: 'assistant' }>) =>
    setMsgs((all) => {
      const last = all[all.length - 1];
      if (last?.role !== 'assistant') return all;
      return [...all.slice(0, -1), fn(last)];
    });

  const onEvent = (ev: Record<string, unknown>) => {
    if (ev.t === 'init' && typeof ev.session === 'string') return setSessionId(ev.session);
    patch((m) => {
      const parts = [...m.parts];
      const lastText = parts[parts.length - 1]?.k === 'text' ? (parts[parts.length - 1] as { k: 'text'; text: string }) : null;
      if (ev.t === 'block') parts.push({ k: 'text', text: '' });
      else if (ev.t === 'think') parts.push({ k: 'think', text: String(ev.text || '') });
      else if (ev.t === 'thinkDelta') {
        const lt = parts[parts.length - 1];
        if (lt?.k === 'think') parts[parts.length - 1] = { k: 'think', text: lt.text + String(ev.text || '') };
      }
      else if (ev.t === 'delta') {
        if (lastText) parts[parts.length - 1] = { k: 'text', text: lastText.text + String(ev.text || '') };
        else parts.push({ k: 'text', text: String(ev.text || '') });
      } else if (ev.t === 'tool') parts.push({ k: 'tool', id: String(ev.id), name: String(ev.name), input: String(ev.input || ''), state: 'run' });
      else if (ev.t === 'toolDone') {
        const i = parts.findIndex((p) => p.k === 'tool' && p.id === ev.id);
        if (i >= 0) parts[i] = { ...(parts[i] as Tool), state: ev.error ? 'err' : 'ok' };
      } else if (ev.t === 'result') {
        if (!parts.some((p) => p.k === 'text' && p.text.trim()) && typeof ev.text === 'string') parts.push({ k: 'text', text: ev.text });
        return { ...m, parts, ms: Number(ev.ms) || undefined };
      }
      return { ...m, parts };
    });
  };

  const port = () => {
    if (portRef.current) return portRef.current;
    const p = chrome.runtime.connect({ name: 'nabitab-chat' });
    p.onMessage.addListener((m) => {
      if (m.ev) return onEvent(m.ev);
      if (!m.done) return;
      setBusy(false);
      // 따라가던 세션에 이어 물었으면, 답이 파일에 남았으므로 파일에서 다시 불러와 계속 따라갑니다.
      if (followRef.current && sessionRef.current) setTimeout(() => sessionRef.current && loadRemote(sessionRef.current), 300);
      setMsgs((all) => {
        const last = all[all.length - 1];
        if (last?.role !== 'assistant') return all;
        const status = m.result?.stopped ? 'stopped' : m.ok && !m.result?.error ? 'done' : 'error';
        const error = m.ok ? (m.result?.error ? String(m.result.text || '') : undefined) : String(m.error || '');
        const next = [...all.slice(0, -1), { ...last, status, error, parts: last.parts.map((p) => (p.k === 'tool' && p.state === 'run' ? { ...p, state: status === 'stopped' ? ('halt' as const) : ('err' as const) } : p)) } as Msg];
        const id = sessionRef.current;
        if (id) persist(id, next);
        return next;
      });
    });
    p.onDisconnect.addListener(() => { portRef.current = null; setBusy(false); });
    portRef.current = p;
    return p;
  };

  // 공유한 탭의 본문과, 사용자가 지금 보고 있는 화면(스크롤 위치) 안의 글을 함께 읽습니다.
  type TabRead = { all: string; visible: string; y: number; vh: number; h: number };
  const readTab = async (): Promise<TabRead | null> => {
    if (!share || !tab?.ok) return null;
    const [r] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, args: [TAB_TEXT], func: (max: number) => {
      const vh = innerHeight, out: string[] = [], range = document.createRange();
      const w = document.createTreeWalker(document.body || document.documentElement, NodeFilter.SHOW_TEXT);
      let n = 0, seen = 0;
      while (w.nextNode() && n < 6000 && seen < 30000) {
        seen++;
        const node = w.currentNode, s = (node.textContent || '').replace(/\s+/g, ' ').trim();
        if (!s || node.parentElement?.closest('script,style,noscript')) continue;
        range.selectNodeContents(node);
        const b = range.getBoundingClientRect();
        if (b.width && b.bottom > 0 && b.top < vh) { out.push(s); n += s.length; }
      }
      return { all: (document.body?.innerText || '').slice(0, max), visible: out.join(' ').slice(0, 6000), y: Math.round(scrollY), vh, h: document.documentElement.scrollHeight };
    } }).catch(() => []);
    return (r?.result as TabRead) || null;
  };

  // 이미지 첨부: 파일 선택, 붙여넣기, 끌어다 놓기. 한 번에 5장, 장당 5MB까지입니다.
  const addImages = async (files: File[]) => {
    const pics = files.filter((f) => /^image\/(png|jpeg|gif|webp)$/.test(f.type));
    if (!pics.length) return;
    const room = MAX_IMGS - imgs.length;
    const ok = pics.filter((f) => f.size <= MAX_IMG_BYTES).slice(0, Math.max(0, room));
    setImgNote(pics.length > ok.length ? t.imageLimit : '');
    const read = await Promise.all(ok.map((f) => new Promise<Img>((res) => {
      const fr = new FileReader();
      fr.onload = () => { const url = String(fr.result); res({ mime: f.type, data: url.slice(url.indexOf(',') + 1), url }); };
      fr.readAsDataURL(f);
    })));
    setImgs((cur) => [...cur, ...read].slice(0, MAX_IMGS));
  };

  const send = async (text = input) => {
    const pics = text === input ? imgs : [];
    const q = text.trim() || (pics.length ? t.seeImage : sent.length ? t.seeSent : '');
    if (!q || busy) return;
    setInput('');
    setImgs([]);
    setSent([]);
    setImgNote('');
    setMenu('');
    const shared = share && tab?.ok ? { id: tab.id, title: tab.title, url: tab.url } : undefined;
    setMsgs((all) => [...all, { role: 'user', text: q, tab: shared && { title: shared.title, url: shared.url }, sent: sent.length ? sent.map((x) => x.title || x.url) : undefined, imgs: pics.length ? pics.map((p) => p.url) : undefined }, { role: 'assistant', parts: [], status: 'run' }]);
    setBusy(true);
    const r = await readTab();
    // 탭 번호를 함께 보내 에이전트가 새 탭을 열지 않고 사용자의 그 탭을 그대로 보게 합니다.
    const prompt = shared && r ? `${q}\n\n<shared_tab tab_id=${shared.id} title=${JSON.stringify(shared.title)} url=${JSON.stringify(shared.url)} scroll=${JSON.stringify(`${r.y}px of ${r.h}px, viewport ${r.vh}px`)}>\n<visible_area>\n${r.visible}\n</visible_area>\n<page_text>\n${r.all}\n</page_text>\n</shared_tab>` : q;
    const attr = (k: string, v?: string) => (v ? ` ${k}=${JSON.stringify(v)}` : '');
    const items = sent.map((x) => `<item kind="${x.kind}"${attr('title', x.title)}${attr('url', x.url)}${attr('link', x.link)}${attr('image', x.image)}>\n${(x.selection || x.text || x.note || '').slice(0, Math.floor(SENT_TEXT / sent.length))}\n</item>`);
    const full = items.length ? `${prompt}\n\n<sent_items>\n${items.join('\n')}\n</sent_items>` : prompt;
    port().postMessage({ send: { prompt: full, session: sessionRef.current, agent: opts.agent, model: opts.model, effort: opts.effort, mode: opts.mode === 'auto' ? 'auto' : 'browser', images: pics.map(({ mime, data }) => ({ mime, data })) } });
    if (sent.length) call('readInbox', { ids: sent.map((x) => x.id) }).catch(() => {});
  };

  const stop = () => portRef.current?.postMessage({ stop: true });
  const newChat = () => { if (busy) stop(); followRef.current = null; setLive(false); setMsgs([]); setSessionId(null); setMenu(''); boxRef.current?.focus(); };
  const loadRemote = async (id: string) => {
    const r = await call<Loaded>('chatLoad', { id });
    const fresh = (r.age ?? Infinity) < LIVE_MS;
    const loaded = applyOps([], r.ops || []);
    setMsgs(fresh ? loaded : settle(loaded));
    setSessionId(id);
    followRef.current = { id, offset: r.offset || 0 };
    setLive(fresh);
  };
  // 연 세션의 파일에 새 줄이 붙으면 1.5초마다 읽어 화면에 이어 붙입니다. 이 패널이 직접 답을 받는 동안은 쉽니다.
  useEffect(() => {
    if (busy) return;
    let alive = true;
    const tick = async () => {
      const f = followRef.current;
      if (!f || !alive) return;
      try {
        const r = await call<Loaded>('chatFollow', f);
        if (!alive || followRef.current !== f) return;
        if (r.reset) return void loadRemote(f.id);
        followRef.current = { id: f.id, offset: r.offset ?? f.offset };
        const fresh = (r.age ?? Infinity) < LIVE_MS;
        setLive(fresh);
        setMsgs((all) => { const next = applyOps(all, r.ops || []); return fresh ? next : settle(next); });
      } catch { /* 다음 차례에 다시 읽습니다. */ }
    };
    const timer = setInterval(tick, 1500);
    return () => { alive = false; clearInterval(timer); };
  }, [busy, sessionId]);
  // 대화 기록을 열 때마다 PC의 세션 목록을 새로 받습니다.
  const openHistory = () => {
    if (menu === 'history') return setMenu('');
    setMenu('history');
    call<Remote[]>('chatSessions').then(setRemote, () => setRemote([]));
  };
  // 사이드 채팅에서 나눈 대화는 단계 표시까지 남긴 사본을 쓰고, 그 밖의 세션은 파일에서 불러옵니다.
  const openSession = async (id: string) => {
    if (busy || loadingId) return;
    const local = sessions.find((s) => s.id === id);
    if (local) {
      followRef.current = null; setLive(false); setMsgs(local.msgs); setSessionId(id); setMenu('');
      const a = agents.find((x) => x.id === (local.agent || 'claude'));
      if (a && a.id !== opts.agent) saveOpts({ agent: a.id, model: a.id === 'claude' ? 'sonnet' : a.models[0] || '' });
      return;
    }
    if (opts.agent !== 'claude') saveOpts({ agent: 'claude', model: 'sonnet' });
    setLoadingId(id);
    try {
      await loadRemote(id);
      setMenu('');
    } catch { /* 목록을 다시 열면 됩니다. */ } finally { setLoadingId(null); }
  };
  const history: Remote[] = [...(remote || []), ...sessions.filter((s) => !remote?.some((r) => r.id === s.id)).map((s) => ({ id: s.id, title: s.title, at: s.at, project: '', side: true }))].sort((a, b) => b.at - a.at);
  const showWindow = () => call('focus', { name: 'sidechat' }).catch(() => {});
  const empty = msgs.length === 0;
  const title = sessions.find((s) => s.id === sessionId)?.title || remote?.find((s) => s.id === sessionId)?.title || (msgs[0]?.role === 'user' ? msgs[0].text : '');
  const agent = agents.find((a) => a.id === opts.agent) || CLAUDE;
  const models = agent.id === 'claude' ? MODELS.map((m) => m.id) : agent.models;

  return (
    <div className={`side ${busy ? 'busy' : ''}`}>
      <div className="aura" aria-hidden="true" />
      <header className="hd">
        <AnimatePresence>
          {!empty && (
            <motion.div className="hd-title" initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -8 }} transition={spring}>
              <span className="word-sm">nabitab</span><span className="hd-sub">{title}</span>
            </motion.div>
          )}
        </AnimatePresence>
        <span className="grow" />
        <motion.button className="ib" title={t.history} aria-label={t.history} onClick={openHistory} {...press}><I n="history" s={17} /></motion.button>
        <motion.button className="ib" title={t.newChat} aria-label={t.newChat} onClick={newChat} {...press}><I n="plusChat" s={17} /></motion.button>
        <motion.button className="ib" title={t.more} aria-label={t.more} onClick={() => setMenu(menu === 'more' ? '' : 'more')} {...press}><I n="more" s={17} /></motion.button>
      </header>

      <Menu open={menu === 'history'} onClose={() => setMenu('')} className="top">
        <div className="sec">{t.history}</div>
        {remote === null && <div className="none"><span className="spin" />{t.loading}</div>}
        {remote !== null && history.length === 0 && <div className="none">{t.noHistory}</div>}
        <div className="hist">
          {history.map((s, i) => (
            <motion.button key={s.id} className={`mi hist-row ${s.id === sessionId ? 'on' : ''}`} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={{ ...spring, delay: Math.min(i, 12) * 0.02 }} onClick={() => openSession(s.id)}>
              <span className="hist-main">
                <span className="hist-t">{s.title || '…'}</span>
                <span className="hist-p">{s.side ? t.sideChat : s.project || 'Claude Code'}</span>
              </span>
              {loadingId === s.id ? <span className="spin" /> : <span className="hist-d">{new Date(s.at).toLocaleDateString(lang, { month: 'short', day: 'numeric' })}</span>}
            </motion.button>
          ))}
        </div>
      </Menu>
      <Menu open={menu === 'more'} onClose={() => setMenu('')} className="top right">
        <button className="mi" onClick={() => { setMenu(''); showWindow(); }}><I n="window" s={14} />{t.agentWindow}</button>
        <button className="mi" onClick={() => { setMenu(''); chrome.runtime.openOptionsPage(); }}><I n="gear" s={14} />{t.settings}</button>
      </Menu>

      <div className="body" ref={listRef}>
        <motion.div className="hero" aria-hidden={!empty}
          animate={empty ? { opacity: 1, scale: 1, filter: 'blur(0px)', display: 'flex' } : { opacity: 0, scale: 0.92, filter: 'blur(6px)', transitionEnd: { display: 'none' } }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}>
          <NeonFly />
          <motion.div className="word" initial={{ opacity: 0, letterSpacing: '0.3em' }} animate={{ opacity: 1, letterSpacing: '0.04em' }} transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}>nabitab</motion.div>
          <motion.div className="tag" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.35, duration: 0.5 }}>{t.tagline}</motion.div>
        </motion.div>
        <div className="msgs">
          {msgs.map((m, i) =>
            m.role === 'user' ? (
              <motion.div key={i} className="me" initial={{ opacity: 0, y: 10, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={spring}>
                {m.tab && <div className="me-tab">{m.tab.title}</div>}
                {m.sent?.map((title, k) => <div key={k} className="me-tab">{title}</div>)}
                {m.imgs ? <div className="me-imgs">{m.imgs.map((u, k) => <img key={k} src={u} alt="" />)}</div> : m.nimg ? <div className="me-tab">{t.images(m.nimg)}</div> : null}
                {m.text}
              </motion.div>
            ) : (
              <Assistant key={i} m={m} t={t} onWindow={showWindow} />
            ),
          )}
          <AnimatePresence>
            {live && !busy && (
              <motion.div className="thinking live" initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={spring}>
                <span className="dots"><i /><i /><i /></span>{t.liveWorking}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      <AnimatePresence>
        {empty && connected && (
          <motion.div className="sug" exit={{ opacity: 0, y: 8, transition: { duration: 0.18 } }}>
            {[['lines', t.sugSummary], ['mail', t.sugMail], ['pen', t.sugFill]].map(([icon, text], i) => (
              <motion.button key={text} className="chip" onClick={() => send(text)} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ ...spring, delay: 0.25 + i * 0.07 }} whileHover={{ x: 3 }} whileTap={{ scale: 0.97 }}>
                <I n={icon} s={15} />{text}
              </motion.button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {!connected && (
          <motion.div className="off" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
            <p>{t.hostOff}</p>
            <div className="off-cmd"><code>{INSTALL_CMD}</code>
              <button className="pill white" onClick={() => navigator.clipboard.writeText(INSTALL_CMD).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); })}>{copied ? t.copied : t.copy}</button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <motion.div className="cp" layout transition={spring} onDragOver={(e) => { if ([...e.dataTransfer.items].some((i) => i.type.startsWith('image/'))) e.preventDefault(); }} onDrop={(e) => { const f = [...e.dataTransfer.files]; if (f.length) { e.preventDefault(); addImages(f); } }}>
        <AnimatePresence initial={false}>
          {tab && (
            <motion.div className="share" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={spring}>
              <div className="share-in">
                {tab.icon ? <img className="fav" src={tab.icon} alt="" /> : <span className="fav blank" />}
                <span className={`share-t ${share && tab.ok ? '' : 'off'}`}>{!tab.ok ? t.cantShare : share ? t.sharing : t.notSharing}</span>
                {tab.ok && <motion.button className="pill xs" onClick={() => setShare(!share)} {...press}>{share ? t.shareOff : t.shareOn}</motion.button>}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
        <AnimatePresence initial={false}>
          {sent.length > 0 && (
            <motion.div className="sent" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={spring}>
              {sent.map((x) => (
                <span key={x.id} className="sent-chip" title={x.url}><span>{x.title || x.url}</span>
                  <button aria-label={t.removeSent} title={t.removeSent} onClick={() => setSent((cur) => cur.filter((y) => y.id !== x.id))}><I n="x" s={11} /></button>
                </span>
              ))}
            </motion.div>
          )}
        </AnimatePresence>
        <AnimatePresence initial={false}>
          {(imgs.length > 0 || imgNote) && (
            <motion.div className="thumbs" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={spring}>
              {imgs.map((p, k) => (
                <motion.div key={p.url.slice(-40) + k} className="thumb" initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={spring}>
                  <img src={p.url} alt="" />
                  <button className="thumb-x" aria-label={t.removeImage} title={t.removeImage} onClick={() => setImgs((cur) => cur.filter((_, i) => i !== k))}><I n="x" s={11} /></button>
                </motion.div>
              ))}
              {imgNote && <span className="thumb-note">{imgNote}</span>}
            </motion.div>
          )}
        </AnimatePresence>
        <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/gif,image/webp" multiple hidden onChange={(e) => { addImages([...(e.target.files || [])]); e.target.value = ''; }} />
        <div className="row">
          <div className="plus-wrap">
            <motion.button className="ib round" aria-label={t.attachTab} title={t.attachTab} onClick={() => setMenu(menu === 'plus' ? '' : 'plus')} animate={{ rotate: menu === 'plus' ? 45 : 0 }} {...press}><I n="plus" s={17} /></motion.button>
            <Menu open={menu === 'plus'} onClose={() => setMenu('')} className="bottom left">
              <button className="mi" disabled={!tab?.ok} onClick={() => { setShare(!share); setMenu(''); }}>
                <span className="tick">{share && tab?.ok && <I n="check" s={13} />}</span>{t.attachTab}
              </button>
              <button className="mi" disabled={imgs.length >= MAX_IMGS} onClick={() => { setMenu(''); fileRef.current?.click(); }}>
                <span className="tick"><I n="image" s={13} /></span>{t.attachImage}
              </button>
            </Menu>
          </div>
          <textarea ref={boxRef} rows={1} value={input} placeholder={empty ? t.placeholder : t.placeholderMore} onChange={(e) => setInput(e.target.value)}
            onPaste={(e) => { const f = [...e.clipboardData.files]; if (f.some((x) => x.type.startsWith('image/'))) { e.preventDefault(); addImages(f); } }}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }} />
        </div>
        <div className="row tools">
          <div className="rel">
            <motion.button className="pill" onClick={() => setMenu(menu === 'model' ? '' : 'model')} {...press}>{agent.name}{opts.model ? ` · ${modelName(opts.model)}` : ''}<I n="down" s={12} /></motion.button>
            <Menu open={menu === 'model'} onClose={() => setMenu('')} className="bottom left wide">
              <div className="sec">{t.agent}</div>
              {agents.map((a) => (
                <button key={a.id} className={`mi ${a.id === opts.agent ? 'on' : ''}`} disabled={!a.ok} title={a.why ? t.whyNote[a.why] : undefined} onClick={() => pickAgent(a)}>
                  <span className="tick">{a.id === opts.agent && <I n="check" s={13} />}</span>{a.name}{a.why && <span className="soon">{t.why[a.why]}</span>}
                </button>
              ))}
              <div className="sec">{t.model}</div>
              {models.map((m) => (
                <button key={m} className={`mi ${opts.model === m ? 'on' : ''}`} onClick={() => saveOpts({ model: m })}>
                  <span className="tick">{opts.model === m && <I n="check" s={13} />}</span>{modelName(m)}
                </button>
              ))}
              {agent.effort && <div className="sec">{t.effort}</div>}
              {agent.effort && <div className="seg">
                {EFFORTS.map((e) => (
                  <button key={e} className={opts.effort === e ? 'on' : ''} onClick={() => saveOpts({ effort: e })}>
                    {opts.effort === e && <motion.span layoutId="seg-on" className="seg-on" transition={spring} />}
                    <span className="seg-t">{t.efforts[e]}</span>
                  </button>
                ))}
              </div>}
            </Menu>
          </div>
          <div className="rel">
            <motion.button className="pill" onClick={() => setMenu(menu === 'mode' ? '' : 'mode')} {...press}>{t.modes[opts.mode] || t.modes.browser}<I n="down" s={12} /></motion.button>
            <Menu open={menu === 'mode'} onClose={() => setMenu('')} className="bottom left wide">
              <div className="sec">{t.mode}</div>
              {['browser', 'auto'].map((m) => (
                <button key={m} className={`mi col ${opts.mode === m ? 'on' : ''}`} onClick={() => { saveOpts({ mode: m }); setMenu(''); }}>
                  <span className="mi-top"><span className="tick">{opts.mode === m && <I n="check" s={13} />}</span>{t.modes[m]}</span>
                  <span className="mi-desc">{t.modeDesc[m]}</span>
                </button>
              ))}
            </Menu>
          </div>
          <span className="grow" />
          <AnimatePresence mode="popLayout" initial={false}>
            {busy ? (
              <motion.button key="stop" className="go stop" aria-label={t.stop} title={t.stop} onClick={stop} initial={{ scale: 0.4, opacity: 0, rotate: -90 }} animate={{ scale: 1, opacity: 1, rotate: 0 }} exit={{ scale: 0.4, opacity: 0 }} transition={spring} whileTap={{ scale: 0.9 }}>
                <i className="sq" />
              </motion.button>
            ) : (
              <motion.button key="send" className={`go ${input.trim() || imgs.length || sent.length ? 'ready' : ''}`} aria-label={t.send} title={t.send} onClick={() => send()} initial={{ scale: 0.4, opacity: 0, rotate: 90 }} animate={{ scale: 1, opacity: 1, rotate: 0 }} exit={{ scale: 0.4, opacity: 0 }} transition={spring} whileTap={{ scale: 0.9 }}>
                <I n="up" s={16} />
              </motion.button>
            )}
          </AnimatePresence>
        </div>
      </motion.div>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode><MotionConfig reducedMotion="user"><App /></MotionConfig></StrictMode>,
);
