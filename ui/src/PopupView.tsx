// 툴바 팝업 화면: 지금 작업 중인 공간 수, 승인 요청, 상태별 작업 공간 목록과 정지·재개·닫기, 전달한 항목으로 채팅 시작, 설정 메뉴.
import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { AnimatePresence, MotionConfig, motion, type Variants } from 'motion/react';
import { call, type Agent, type InboxItem, type Settings, type Space, type State } from './api';
import { DICTS, type Dict } from './i18n';
import { Icon } from './icons';
import { AGENT_INSTALL_PROMPT, ALL_SECTIONS, INSTALL_CMD, IS_MAC, NAV, REPO_URL, SITE_URL, SUPPORT_URL, type Section } from './nav';
import Counter from './reactbits/Counter';
import { SectionBody, saveSettings } from './sections';
import iconUrl from '../../extension/icons/icon-32.png';

const ACTIVE_MS = 30000;
const SENT_SHOWN = 5; // 안 읽은 전달 항목은 이만큼만 보여 주고 나머지는 개수로 알립니다.
// 작업 공간을 셋으로 나눕니다: 사용자가 맡은 것(mine), 에이전트가 일하는 것(working), 끝났거나 쉬는 것(idle).
// 명령이 돌고 있거나 마지막 명령 뒤 30초 안이면 일하는 것으로 봅니다(창 위 상태 표시와 같은 기준).
function phaseOf(s: Space): 'mine' | 'working' | 'idle' {
  if (s.owned) return 'mine';
  if (s.task?.done) return 'idle';
  return s.busy || s.approval || (s.lastUsed != null && Date.now() - s.lastUsed < ACTIVE_MS) ? 'working' : 'idle';
}
const minutes = (at: number) => Math.max(0, Math.floor((Date.now() - at) / 60000));
function detailOf(s: Space, t: Dict) {
  const done = s.task?.done;
  const result = done?.text ? `“${done.text}”` : '';
  if (s.owned) return [s.owned === 'handoff' ? t.handoff : t.stopped, result || site(s.url)];
  if (done) return [t.finished, t.ago(minutes(done.at)), result];
  const page = site(s.url) || t.noPage;
  return phaseOf(s) === 'working' ? [page, t.tabCount(s.tabs)] : [t.quiet(minutes(s.lastUsed ?? Date.now())), page];
}
const join = (parts: (string | undefined)[]) => parts.filter(Boolean).join(' · ');
const nameOf = (s: Space) => join([s.task?.agent, s.task?.title || s.name]);
const site = (url: string) => {
  try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return url; }
};

// 화면 전환: 메뉴로 들어가면 오른쪽에서, 뒤로 나오면 왼쪽에서 밀려 들어옵니다.
const slide: Variants = {
  enter: (dir: number) => ({ x: dir * 28, opacity: 0 }),
  center: { x: 0, opacity: 1, transition: { duration: 0.2, ease: [0.2, 0.8, 0.2, 1] } },
  exit: (dir: number) => ({ x: dir * -28, opacity: 0, transition: { duration: 0.12, ease: 'easeIn' } }),
};
const spring = { type: 'spring', stiffness: 520, damping: 38 } as const;
const rowMotion = { initial: { opacity: 0, height: 0 }, animate: { opacity: 1, height: 'auto' }, exit: { opacity: 0, height: 0, transition: { duration: 0.15 } }, transition: spring } as const;
const press = { whileTap: { scale: 0.94 }, transition: { type: 'spring', stiffness: 600, damping: 30 } } as const;

// 팝업과 페이지 위 패널이 같이 쓰는 화면입니다. 메뉴를 누르면 그 설정을 이 화면 안에서 바로 바꿉니다.
// onClose는 전체 설정 페이지를 연 뒤 화면을 닫습니다.
// 사이드 채팅을 엽니다. 팝업(확장 페이지)은 직접 열고, 페이지 위 패널은 background에 부탁합니다.
// 사이드 패널은 사용자 동작 안에서만 열리므로 창 번호는 미리 받아 둡니다.
let currentWindow: number | undefined;
chrome.windows?.getCurrent().then((w) => { currentWindow = w.id; }, () => {});
// inbox면 안 읽은 전달 항목을 채팅에 붙여 시작합니다. 어느 창의 채팅이 받을지는 chatInbox에 적습니다.
function openChat(inbox = false) {
  if (chrome.sidePanel && currentWindow != null) {
    if (inbox) chrome.storage.session.set({ chatInbox: currentWindow });
    chrome.sidePanel.open({ windowId: currentWindow }).then(() => window.close(), () => {});
  } else call('openChat', { inbox }).catch(() => {});
}

export function PopupView({ onClose, panel = false }: { onClose: () => void; panel?: boolean }) {
  const [state, setState] = useState<State | null>(null);
  const [linked, setLinked] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState<'' | 'cmd' | 'prompt'>('');
  const copy = (what: 'cmd' | 'prompt', text: string) => navigator.clipboard.writeText(text).then(() => { setCopied(what); setTimeout(() => setCopied(''), 1600); }, () => {});
  const [section, setSection] = useState<Section | null>(null);
  const [dir, setDir] = useState(1);
  const [saved, setSaved] = useState(false);
  const [hover, setHover] = useState<Section | null>(null);
  const [showRead, setShowRead] = useState(false);

  const refresh = () => call<State>('state').then(setState, (e) => setError(String(e.message)));
  useEffect(() => {
    refresh();
    const timer = setInterval(refresh, 1000);
    call<Agent[]>('agents').then((a) => setLinked(a.filter((x) => x.connected).length), () => setLinked(null));
    return () => clearInterval(timer);
  }, []);

  // 패널은 내용이 바뀔 때 높이가 부드럽게 늘고 줄게 합니다. 팝업 창은 크롬이 창 크기를 내용에 맞추므로 하지 않습니다.
  const glassRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState<number | undefined>(undefined);
  useLayoutEffect(() => {
    const glass = glassRef.current, inner = innerRef.current;
    if (!panel || !glass || !inner) return;
    const cs = getComputedStyle(glass);
    const pad = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
    const ro = new ResizeObserver(() => setHeight(inner.offsetHeight + pad));
    ro.observe(inner);
    return () => ro.disconnect();
  }, [panel]);

  // 유리 면 위에 마우스를 따라다니는 은은한 빛을 둡니다.
  const onMove = (e: PointerEvent) => {
    const g = glassRef.current;
    if (!g) return;
    const r = g.getBoundingClientRect();
    g.style.setProperty('--mx', `${e.clientX - r.left}px`);
    g.style.setProperty('--my', `${e.clientY - r.top + g.scrollTop}px`);
  };

  const t = DICTS[state?.lang || 'en'];
  const act = (op: string, args = {}) => call(op, args).then(refresh, (e) => setError(String(e.message)));
  const openSection = (id: Section) => call('openSection', { id }).then(onClose, (e) => setError(String(e.message)));
  const go = (id: Section | null) => { setError(''); setDir(id ? 1 : -1); setSection(id); setHover(null); };
  const save = async (patch: Partial<Settings>) => {
    if (!state) return;
    try {
      setState(await saveSettings(state, patch));
      setSaved(true);
      setTimeout(() => setSaved(false), 1200);
    } catch (e) {
      setError(String((e as Error).message));
    }
  };

  const spaces = state?.spaces || [];

  const unread = (state?.inbox || []).filter((x) => !x.read);
  const read = (state?.inbox || []).filter((x) => x.read);
  const mine = spaces.filter((s) => phaseOf(s) === 'mine');
  const working = spaces.filter((s) => phaseOf(s) === 'working');
  const idle = spaces.filter((s) => phaseOf(s) === 'idle');
  const asking = spaces.filter((s) => s.approval);
  const closeAll = () => Promise.all(idle.map((s) => call('close', { name: s.name }))).then(refresh, (e) => setError(String(e.message)));

  const spaceRow = (s: Space) => {
    const phase = phaseOf(s);
    return (
      <motion.div className="row" key={s.name} {...rowMotion}>
        <button className="row-main" title={t.show} onClick={() => act('focus', { name: s.name })}>
          {phase === 'idle' && s.task?.done ? <span className="done"><Icon name="check" size={13} /></span> : <span className={`dot ${phase === 'working' ? 'on' : phase === 'mine' ? 'own' : ''}`} />}
          <span className="row-col">
            <span className="row-name">{nameOf(s)}</span>
            <span className="row-site">{join(detailOf(s, t))}</span>
          </span>
        </button>
        {phase === 'mine' && <motion.button className="icon-btn" title={t.resume} aria-label={t.resume} onClick={() => act('resume', { name: s.name })} {...press}><Icon name="play" size={14} /></motion.button>}
        {phase === 'working' && <motion.button className="icon-btn" title={t.stop} aria-label={t.stop} onClick={() => act('stop', { name: s.name })} {...press}><Icon name="pause" size={14} /></motion.button>}
        <motion.button className="icon-btn" title={t.close} aria-label={t.close} onClick={() => act('close', { name: s.name })} {...press}><Icon name="x" size={14} /></motion.button>
      </motion.div>
    );
  };
  const spaceList = (title: string, list: Space[], head?: ReactNode) => !!list.length && (
    <div className="list">
      <div className="list-title">{title}{head}</div>
      <AnimatePresence initial={false}>{list.map(spaceRow)}</AnimatePresence>
    </div>
  );
  const inboxRow = (x: InboxItem) => (
    <motion.div className="row" key={x.id} {...rowMotion}>
      <button className="row-main row-open" title={`${t.sentOpen}\n${x.url}`} onClick={() => call('openInbox', { id: x.id }).then(onClose, (e) => setError(String(e.message)))}>
        <span className={`dot ${x.read ? '' : 'sent'}`} />
        <span className="row-name sent-title">{x.title || site(x.url)}</span>
        {x.kind !== 'page' && <span className="row-site sent-kind">{t.sentKind[x.kind]}</span>}
      </button>
      <motion.button className="icon-btn" title={t.sentRemove} aria-label={t.sentRemove} onClick={() => act('removeInbox', { id: x.id })} {...press}><Icon name="x" size={14} /></motion.button>
    </motion.div>
  );

  let view;
  if (section && state) {
    const nav = ALL_SECTIONS.find((n) => n.id === section)!;
    view = (
      <motion.div key={section} className="sec-view" custom={dir} variants={slide} initial="enter" animate="center" exit="exit">
        <div className="sec-head">
          <motion.button className="icon-btn" aria-label={t.back} title={t.back} onClick={() => go(null)} {...press}><Icon name="back" size={14} /></motion.button>
          <span className="sec-title">{t[nav.key] as string}</span>
          <AnimatePresence>
            {saved && <motion.span className="sec-saved" initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>{t.saved}</motion.span>}
          </AnimatePresence>
          <motion.button className="icon-btn" aria-label={t.openFull} title={t.openFull} onClick={() => openSection(section)} {...press}><Icon name="external" size={14} /></motion.button>
        </div>
        <SectionBody id={section} t={t} state={state} save={save} />
        {error && <div className="err">{error}</div>}
      </motion.div>
    );
  } else {
    view = (
      <motion.div key="main" custom={dir} variants={slide} initial="enter" animate="center" exit="exit">
        <div className="chip-row">
          <span className={`chip ${state && !state.connected ? 'bad' : ''}`}>
            {state && !state.connected ? t.hostOff : linked == null ? 'Nabitab' : t.agentsLinked(linked)}
          </span>
        </div>
        <div className="head-row">
          <a className="pill white brand" href={SITE_URL} target="_blank" rel="noopener noreferrer">
            <img src={iconUrl} alt="" width={16} height={16} />
            Nabitab
          </a>
          <motion.button className="pill chat-open" onClick={() => openChat()} {...press}><Icon name="arrow" size={13} />{t.openChat}</motion.button>
          <motion.button className="pill chat-open" title={t.dashboard} onClick={() => openSection('agents')} {...press}><Icon name="dashboard" size={13} />{t.dashboard}</motion.button>
        </div>

        <div className="now">
          <div className="now-top">
            <span>{working.length ? t.workingNow : t.idleNow}</span>
            <span className="now-site">{working[0] ? join([working[0].task?.title || working[0].name, site(working[0].url)]) : ''}</span>
          </div>
          <div className="now-num">
            <Counter value={working.length} minDigits={2} fontSize={56} textColor="#f2f2f3" fontWeight={400}
              digitStyle={{ fontFamily: "'Bitcount Single', monospace" }} intro={false} />
            <span className="unit">{t.spacesUnit}</span>
          </div>
        </div>

        {state && !state.connected && (
          <div className="setup">
            <div className="setup-title">{t.setupTitle}</div>
            <div className="setup-desc">{IS_MAC ? t.setupDescMac : t.setupDesc}</div>
            <div className="setup-cmd">
              <code>{INSTALL_CMD}</code>
              <motion.button className="pill white sm" onClick={() => copy('cmd', INSTALL_CMD)} {...press}>
                {copied === 'cmd' ? t.copiedPrompt : t.copyCmd}
              </motion.button>
            </div>
            <button className="setup-alt" onClick={() => copy('prompt', AGENT_INSTALL_PROMPT)}>{copied === 'prompt' ? t.copiedPrompt : t.copyAgentPrompt}</button>
          </div>
        )}

        <AnimatePresence initial={false}>
          {asking.map((s) => (
            <motion.div className="ask" key={s.name} initial={{ opacity: 0, y: -8, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, scale: 0.97, transition: { duration: 0.12 } }} transition={spring}>
              <div className="ask-text"><span className="muted">{s.name} · {s.approvalKind === 'reclaim' ? t.wantsReclaim : s.approvalKind === 'settings' ? t.wantsSettings : t.wantsToClick}</span>{s.approvalKind === 'click' && <b>{s.approval}</b>}</div>
              <div className="ask-btns">
                <motion.button className="pill white sm" onClick={() => act('approve', { name: s.name, allow: true })} {...press}>{t.allow}</motion.button>
                <motion.button className="pill ghost sm" onClick={() => act('approve', { name: s.name, allow: false })} {...press}>{t.deny}</motion.button>
              </div>
            </motion.div>
          ))}
        </AnimatePresence>

        {!spaces.length && (
          <div className="list">
            <div className="list-title">{t.spaces}</div>
            <div className="empty">{t.noSpaces}</div>
          </div>
        )}
        {spaceList(t.groupMine, mine)}
        {spaceList(t.groupWorking, working, working.length > 1 && <motion.button className="pill ghost sm" onClick={() => act('stopAll')} {...press}>{t.stopAll}</motion.button>)}
        {spaceList(t.groupIdle, idle, <><em>{idle.length}</em><motion.button className="pill ghost sm" onClick={closeAll} {...press}>{t.closeAll}</motion.button></>)}

        {!!(unread.length || read.length) && (
          <div className="list">
            <div className="list-title">{t.sentTitle}{!!unread.length && <em>{t.unread(unread.length)}</em>}</div>
            <AnimatePresence initial={false}>{unread.slice(0, SENT_SHOWN).map(inboxRow)}</AnimatePresence>
            {unread.length > SENT_SHOWN && <div className="empty">{t.sentMore(unread.length - SENT_SHOWN)}</div>}
            {!!unread.length && <motion.button className="pill white wide" onClick={() => openChat(true)} {...press}>{t.sentChat(unread.length)}</motion.button>}
            {!!read.length && (
              <button className="fold" aria-expanded={showRead} onClick={() => setShowRead(!showRead)}><i>▸</i>{t.sentReadCount(read.length)}</button>
            )}
            <AnimatePresence initial={false}>{showRead && read.map(inboxRow)}</AnimatePresence>
          </div>
        )}

        {error && <div className="err">{error}</div>}
        <nav className="menu" onPointerLeave={() => setHover(null)}>
          {NAV.map((n, i) => (
            <motion.button key={n.id} className="menu-item" onClick={() => go(n.id)} onPointerEnter={() => setHover(n.id)} onFocus={() => setHover(n.id)}
              initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0, transition: { delay: 0.03 * i, duration: 0.2 } }} whileTap={{ scale: 0.98 }}>
              {/* 마우스를 올린 메뉴로 배경이 미끄러지듯 따라옵니다. */}
              {hover === n.id && <motion.span layoutId="menu-hl" className="menu-hl" transition={spring} />}
              <span className="menu-ico"><Icon name={n.icon} size={16} /></span>
              <span className="menu-label">{t[n.key] as string}</span>
              <motion.span className="menu-go" initial={false} animate={{ opacity: hover === n.id ? 1 : 0, x: hover === n.id ? 0 : -6 }} transition={spring}>
                <Icon name="arrow" size={14} />
              </motion.span>
            </motion.button>
          ))}
        </nav>
        <div className="foot">
          <a href="#general" onClick={(e) => { e.preventDefault(); go('general'); }} title={t.updatesTitle}>v{state?.version}</a>
          <span className="ext-links">
            <a href={REPO_URL} target="_blank" rel="noopener noreferrer" title={t.repo}><Icon name="github" size={13} />{t.repo}</a>
            <a href={SUPPORT_URL} target="_blank" rel="noopener noreferrer" title={t.support}><Icon name="heart" size={13} />{t.support}</a>
            <a href="#feedback" onClick={(e) => { e.preventDefault(); go('feedback'); }} title={t.feedback}><Icon name="message" size={13} />{t.feedback}</a>
          </span>
        </div>
      </motion.div>
    );
  }

  return (
    <MotionConfig reducedMotion="user">
      <div className="stage" lang={state?.lang || 'en'}>
        {!panel && <div className="blob a" />}
        {!panel && <div className="blob b" />}
        <div className="glass" ref={glassRef} onPointerMove={onMove} style={panel && height ? { height } : undefined}>
          <div className="glass-inner" ref={innerRef}>
            <AnimatePresence mode="wait" initial={false} custom={dir}>{view}</AnimatePresence>
          </div>
        </div>
      </div>
    </MotionConfig>
  );
}
