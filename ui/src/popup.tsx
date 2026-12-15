// 툴바 팝업: 지금 작업 중인 공간 수, 승인 요청, 작업 공간 목록과 정지·재개·닫기, 전체 정지.
import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './theme.css';
import './popup.css';
import { call, type Agent, type Space, type State } from './api';
import { DICTS, type Dict } from './i18n';
import { Icon } from './icons';
import { NAV, type Section } from './nav';
import Counter from './reactbits/Counter';

function statusOf(s: Space, t: Dict) {
  if (s.owned === 'handoff') return t.handoff;
  if (s.owned) return t.stopped;
  return s.busy ? t.busy : t.idle;
}
const site = (url: string) => {
  try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return url; }
};

function Popup() {
  const [state, setState] = useState<State | null>(null);
  const [linked, setLinked] = useState<number | null>(null);
  const [error, setError] = useState('');

  const refresh = () => call<State>('state').then(setState, (e) => setError(String(e.message)));
  useEffect(() => {
    refresh();
    const timer = setInterval(refresh, 1000);
    call<Agent[]>('agents').then((a) => setLinked(a.filter((x) => x.connected).length), () => setLinked(null));
    return () => clearInterval(timer);
  }, []);

  const t = DICTS[state?.lang || 'en'];
  const act = (op: string, args = {}) => call(op, args).then(refresh, (e) => setError(String(e.message)));
  // 설정 페이지가 이미 열려 있으면 그 탭에서 메뉴만 바꿉니다(탭이 쌓이지 않게).
  const openSection = async (id: Section) => {
    const base = chrome.runtime.getURL('ui/options.html');
    const [tab] = await chrome.tabs.query({ url: `${base}*` });
    if (tab?.id != null) {
      await chrome.tabs.update(tab.id, { url: `${base}#${id}`, active: true });
      if (tab.windowId != null) await chrome.windows.update(tab.windowId, { focused: true });
    } else await chrome.tabs.create({ url: `${base}#${id}` });
    close();
  };

  const spaces = state?.spaces || [];
  const working = spaces.filter((s) => s.busy && !s.owned);
  const asking = spaces.filter((s) => s.approval);
  const stoppable = spaces.some((s) => !s.owned);

  return (
    <div className="stage">
      <div className="blob a" />
      <div className="blob b" />
      <div className="glass">
        <div className="chip-row">
          <span className={`chip ${state && !state.connected ? 'bad' : ''}`}>
            {state && !state.connected ? t.hostOff : linked == null ? 'Nabitab' : t.agentsLinked(linked)}
          </span>
        </div>
        <div className="head-row">
          <div className="pill white brand">
            <img src="../icons/icon-32.png" alt="" width={16} height={16} />
            Nabitab
          </div>
        </div>

        <div className="now">
          <div className="now-top">
            <span>{working.length ? t.workingNow : t.idleNow}</span>
            <span className="now-site">{working[0] ? `${working[0].name} · ${site(working[0].url)}` : ''}</span>
          </div>
          <div className="now-num">
            <Counter value={working.length} minDigits={2} fontSize={56} textColor="#f2f2f3" fontWeight={400}
              digitStyle={{ fontFamily: "'Bitcount Single', monospace" }} intro={false} />
            <span className="unit">{t.spacesUnit}</span>
          </div>
        </div>

        {asking.map((s) => (
          <div className="ask" key={s.name}>
            <div className="ask-text"><span className="muted">{s.name} · {t.wantsToClick}</span><b>{s.approval}</b></div>
            <div className="ask-btns">
              <button className="pill white sm" onClick={() => act('approve', { name: s.name, allow: true })}>{t.allow}</button>
              <button className="pill ghost sm" onClick={() => act('approve', { name: s.name, allow: false })}>{t.deny}</button>
            </div>
          </div>
        ))}

        <div className="list">
          <div className="list-title">{t.spaces}</div>
          {!spaces.length && <div className="empty">{t.noSpaces}</div>}
          {spaces.map((s) => (
            <div className="row" key={s.name}>
              <button className="row-main" title={t.show} onClick={() => act('focus', { name: s.name })}>
                <span className={`dot ${s.busy && !s.owned ? 'on' : ''} ${s.owned ? 'own' : ''}`} />
                <span className="row-name">{s.name}</span>
                <span className="row-site">{site(s.url)}</span>
              </button>
              <span className="row-state">{statusOf(s, t)}</span>
              {s.owned
                ? <button className="icon-btn" title={t.resume} aria-label={t.resume} onClick={() => act('resume', { name: s.name })}><Icon name="play" size={14} /></button>
                : <button className="icon-btn" title={t.stop} aria-label={t.stop} onClick={() => act('stop', { name: s.name })}><Icon name="pause" size={14} /></button>}
              <button className="icon-btn" title={t.close} aria-label={t.close} onClick={() => act('close', { name: s.name })}><Icon name="x" size={14} /></button>
            </div>
          ))}
        </div>

        {stoppable && <button className="pill white wide" onClick={() => act('stopAll')}>{t.stopAll}</button>}
        {error && <div className="err">{error}</div>}
        <nav className="menu">
          {NAV.map((n) => (
            <button key={n.id} className="menu-item" onClick={() => openSection(n.id)}>
              <Icon name={n.icon} size={16} /> {t[n.key] as string}
            </button>
          ))}
        </nav>
        <div className="foot">
          <span className={`host-dot ${state && !state.connected ? 'off' : ''}`} />
          <span>v{state?.version}</span>
        </div>
      </div>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<StrictMode><Popup /></StrictMode>);
