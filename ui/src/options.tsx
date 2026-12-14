// 설정 페이지: 왼쪽 메뉴(에이전트·안전·창·알림·기록·일반)와 내용. 주소의 #으로 메뉴를 고릅니다.
import { StrictMode, useEffect, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import './theme.css';
import './options.css';
import { call, type Agent, type Lang, type LogEntry, type Settings, type State } from './api';
import { DICTS, type Dict } from './i18n';
import { Icon } from './icons';
import DecryptedText from './reactbits/DecryptedText';
import GradientASCII from './reactbits/GradientASCII';
import SpotlightCard from './reactbits/SpotlightCard';

type Section = 'agents' | 'safety' | 'window' | 'notify' | 'log' | 'general';
const NAV: { id: Section; icon: Parameters<typeof Icon>[0]['name']; key: keyof Dict }[] = [
  { id: 'agents', icon: 'plug', key: 'navAgents' },
  { id: 'safety', icon: 'shield', key: 'navSafety' },
  { id: 'window', icon: 'window', key: 'navWindow' },
  { id: 'notify', icon: 'bell', key: 'navNotify' },
  { id: 'log', icon: 'history', key: 'navLog' },
  { id: 'general', icon: 'adjust', key: 'navGeneral' },
];
const sectionFromHash = (): Section => (NAV.some((n) => `#${n.id}` === location.hash) ? (location.hash.slice(1) as Section) : 'agents');

function Seg<T extends string | number>({ value, options, onChange }: { value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="seg" role="radiogroup">
      {options.map(([v, label]) => (
        <button key={String(v)} role="radio" aria-checked={v === value} className={v === value ? 'on' : ''} onClick={() => onChange(v)}>{label}</button>
      ))}
    </div>
  );
}
function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return <button className={`toggle ${on ? 'on' : ''}`} role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)}><span /></button>;
}
function Item({ title, desc, children }: { title: string; desc?: string; children: ReactNode }) {
  return (
    <div className="item">
      <div className="item-text"><div className="item-title">{title}</div>{desc && <div className="item-desc">{desc}</div>}</div>
      <div className="item-ctl">{children}</div>
    </div>
  );
}

function Agents({ t, connected }: { t: Dict; connected: boolean }) {
  const [agents, setAgents] = useState<Agent[] | null>(null);
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState<{ id: string; text: string; bad?: boolean } | null>(null);
  const load = () => call<Agent[]>('agents').then(setAgents, (e) => setMsg({ id: '', text: e.message, bad: true }));
  useEffect(() => { load(); }, [connected]);
  const run = async (a: Agent) => {
    setBusy(a.id);
    try {
      const text = await call<string>(a.connected ? 'disconnect' : 'connect', { agent: a.id });
      setMsg({ id: a.id, text });
    } catch (e) {
      setMsg({ id: a.id, text: (e as Error).message, bad: true });
    }
    setBusy('');
    load();
  };
  return (
    <>
      <h1>{t.agentsTitle}</h1>
      <p className="lead">{t.agentsDesc}</p>
      {msg && !msg.id && <div className="banner bad">{msg.text}</div>}
      <div className="cards">
        {(agents || []).map((a) => (
          <SpotlightCard key={a.id} className={`agent ${a.connected ? 'linked' : ''} ${a.installed ? '' : 'absent'}`} spotlightColor="rgba(133, 183, 235, 0.22)" theme="dark">
            <div className="agent-top">
              <span className="agent-name">{a.name}</span>
              {a.connected && <span className="ok-mark"><Icon name="check" size={14} /></span>}
            </div>
            <div className="agent-state">{a.connected ? t.connected : a.installed ? t.available : t.missing}</div>
            {a.installed && (
              <button className={`pill sm ${a.connected ? 'ghost' : 'white'}`} disabled={busy === a.id} onClick={() => run(a)}>
                {busy === a.id ? t.working : a.connected ? t.disconnect : t.connect}
              </button>
            )}
            {msg?.id === a.id && <div className={`agent-msg ${msg.bad ? 'bad' : ''}`}>{msg.text}</div>}
          </SpotlightCard>
        ))}
      </div>
      <p className="note">{t.restartNote}</p>
    </>
  );
}

function Safety({ t, s, save }: { t: Dict; s: Settings; save: (p: Partial<Settings>) => void }) {
  const [site, setSite] = useState('');
  const [pace, setPace] = useState<Record<string, [number, number]>>({});
  const [paceHost, setPaceHost] = useState('');
  useEffect(() => { call<Record<string, [number, number]>>('getPace').then(setPace); }, []);
  const clean = (v: string) => v.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '').replace(/^www\./, '');
  const addSite = () => {
    const h = clean(site);
    if (/^[a-z0-9.-]+\.[a-z]{2,}$/.test(h) && !s.blocked.includes(h)) save({ blocked: [...s.blocked, h] });
    setSite('');
  };
  const putPace = (rules: Record<string, [number, number]>) => call<Record<string, [number, number]>>('setPace', { rules }).then(setPace);
  const setRange = (h: string, i: 0 | 1, v: number) => {
    const r: [number, number] = [...pace[h]] as [number, number];
    r[i] = Math.max(0, Math.min(60000, v || 0));
    if (r[1] < r[0]) r[i === 0 ? 1 : 0] = r[i];
    putPace({ ...pace, [h]: r });
  };
  return (
    <>
      <h1>{t.navSafety}</h1>
      <div className="group">
        <Item title={t.approvalTitle} desc={t.approvalDesc}>
          <Seg value={s.approval} onChange={(approval) => save({ approval })} options={[['off', t.approvalOff], ['sns', t.approvalSns], ['all', t.approvalAll]]} />
        </Item>
      </div>
      <div className="group">
        <div className="item-title">{t.blockedTitle}</div>
        <div className="item-desc">{t.blockedDesc}</div>
        <div className="chips">
          {s.blocked.map((h) => (
            <span className="tag" key={h}>{h}<button aria-label={`${t.remove} ${h}`} onClick={() => save({ blocked: s.blocked.filter((x) => x !== h) })}><Icon name="x" size={12} /></button></span>
          ))}
        </div>
        <form className="add" onSubmit={(e) => { e.preventDefault(); addSite(); }}>
          <input value={site} onChange={(e) => setSite(e.target.value)} placeholder={t.blockedPlaceholder} />
          <button className="pill white sm" type="submit">{t.add}</button>
        </form>
      </div>
      <div className="group">
        <div className="item-title">{t.paceTitle}</div>
        <div className="item-desc">{t.paceDesc}</div>
        <div className="pace">
          {Object.entries(pace).map(([h, [min, max]]) => (
            <div className="pace-row" key={h}>
              <span className="pace-host">{h}</span>
              <input type="number" min={0} max={60000} step={100} value={min} onChange={(e) => setRange(h, 0, +e.target.value)} aria-label={`${h} min`} />
              <span className="muted">–</span>
              <input type="number" min={0} max={60000} step={100} value={max} onChange={(e) => setRange(h, 1, +e.target.value)} aria-label={`${h} max`} />
              <span className="muted">ms</span>
              <button className="icon-btn" aria-label={`${t.remove} ${h}`} onClick={() => { const { [h]: _, ...rest } = pace; putPace(rest); }}><Icon name="x" size={12} /></button>
            </div>
          ))}
        </div>
        <form className="add" onSubmit={(e) => { e.preventDefault(); const h = clean(paceHost); if (/^[a-z0-9.-]+\.[a-z]{2,}$/.test(h)) putPace({ ...pace, [h]: [1000, 3000] }); setPaceHost(''); }}>
          <input value={paceHost} onChange={(e) => setPaceHost(e.target.value)} placeholder="linkedin.com" />
          <button className="pill white sm" type="submit">{t.add}</button>
          <button className="pill ghost sm" type="button" onClick={() => call<Record<string, [number, number]>>('resetPace').then(setPace)}>{t.reset}</button>
        </form>
      </div>
    </>
  );
}

function WindowSec({ t, s, save }: { t: Dict; s: Settings; save: (p: Partial<Settings>) => void }) {
  return (
    <>
      <h1>{t.navWindow}</h1>
      <div className="group">
        <Item title={t.glowTitle}><Toggle on={s.glow} label={t.glowTitle} onChange={(glow) => save({ glow })} /></Item>
        <Item title={t.pillTitle}><Seg value={s.pillPos} onChange={(pillPos) => save({ pillPos })} options={[['bottom', t.bottom], ['top', t.top]]} /></Item>
        <Item title={t.placementTitle} desc={s.placement === 'minimized' ? t.placementNote : undefined}>
          <Seg value={s.placement} onChange={(placement) => save({ placement })} options={[['auto', t.placementAuto], ['minimized', t.placementMin]]} />
        </Item>
        <Item title={t.autoCloseTitle}>
          <Seg value={s.autoCloseMin} onChange={(autoCloseMin) => save({ autoCloseMin })} options={[[0, t.never], [10, t.minutes(10)], [30, t.minutes(30)], [60, t.minutes(60)]]} />
        </Item>
      </div>
    </>
  );
}

function Notify({ t, s, save }: { t: Dict; s: Settings; save: (p: Partial<Settings>) => void }) {
  return (
    <>
      <h1>{t.navNotify}</h1>
      <p className="lead">{t.notifyDesc}</p>
      <div className="group">
        <Item title={t.notifyChallengeTitle}><Toggle on={s.notifyChallenge} label={t.notifyChallengeTitle} onChange={(notifyChallenge) => save({ notifyChallenge })} /></Item>
        <Item title={t.notifyApprovalTitle}><Toggle on={s.notifyApproval} label={t.notifyApprovalTitle} onChange={(notifyApproval) => save({ notifyApproval })} /></Item>
      </div>
    </>
  );
}

function Log({ t, s, save, lang }: { t: Dict; s: Settings; save: (p: Partial<Settings>) => void; lang: Lang }) {
  const [log, setLog] = useState<LogEntry[]>([]);
  useEffect(() => {
    const load = () => call<LogEntry[]>('getLog').then(setLog);
    load();
    const timer = setInterval(load, 2000);
    return () => clearInterval(timer);
  }, []);
  const exportLog = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(log, null, 2)], { type: 'application/json' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: `nabitab-log-${new Date().toISOString().slice(0, 10)}.json` });
    a.click();
    URL.revokeObjectURL(url);
  };
  const time = new Intl.DateTimeFormat(lang, { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
  const full = new Intl.DateTimeFormat(lang, { dateStyle: 'medium', timeStyle: 'medium' });
  const rows = [...log].reverse().slice(0, 300);
  return (
    <>
      <h1>{t.navLog}</h1>
      <div className="group">
        <Item title={t.logTitle} desc={t.logDesc}><Toggle on={s.logActions} label={t.logTitle} onChange={(logActions) => save({ logActions })} /></Item>
      </div>
      <div className="log-tools">
        <span className="muted">{log.length.toLocaleString(lang)}</span>
        <button className="pill ghost sm" onClick={exportLog} disabled={!log.length}>{t.exportLog}</button>
        <button className="pill ghost sm" onClick={() => call('clearLog').then(() => setLog([]))} disabled={!log.length}>{t.clearLog}</button>
      </div>
      {!rows.length ? <div className="empty">{t.logEmpty}</div> : (
        <div className="table-wrap">
          <table className="log">
            <colgroup><col className="c-time" /><col className="c-space" /><col /><col className="c-site" /><col className="c-res" /></colgroup>
            <thead><tr><th>{t.colTime}</th><th>{t.colSpace}</th><th>{t.colAction}</th><th>{t.colSite}</th><th>{t.colResult}</th></tr></thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i}>
                  <td className="muted" title={full.format(r.t)}>{time.format(r.t)}</td>
                  <td>{r.space}</td>
                  <td title={`${r.cmd} ${r.argv.join(' ')}`}><b>{r.cmd}</b> <span className="muted">{r.argv.join(' ')}</span></td>
                  <td className="muted">{r.site}</td>
                  <td className={r.ok ? 'ok' : 'bad'} title={r.error}>{r.ok ? t.ok : t.failed} <span className="muted">{r.ms}ms</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

function General({ t, s, save, state }: { t: Dict; s: Settings; save: (p: Partial<Settings>) => void; state: State }) {
  return (
    <>
      <h1>{t.navGeneral}</h1>
      <div className="group">
        <Item title={t.langTitle}>
          <select value={s.lang} onChange={(e) => save({ lang: e.target.value })}>
            <option value="">{t.langAuto}</option>
            <option value="en">English</option>
            <option value="ko">한국어</option>
            <option value="ja">日本語</option>
            <option value="zh">中文</option>
          </select>
        </Item>
      </div>
      <div className="group">
        <div className="item-title">{t.about}</div>
        <div className="kv"><span className="muted">{t.version}</span><span>{state.version}</span></div>
        <div className="kv"><span className="muted">{t.profile}</span><span>{state.profile.name || state.profile.id}</span></div>
      </div>
    </>
  );
}

function Options() {
  const [state, setState] = useState<State | null>(null);
  const [section, setSection] = useState<Section>(sectionFromHash());
  const [toast, setToast] = useState('');
  useEffect(() => {
    const load = () => call<State>('state').then(setState);
    load();
    const timer = setInterval(load, 3000);
    const onHash = () => setSection(sectionFromHash());
    addEventListener('hashchange', onHash);
    return () => { clearInterval(timer); removeEventListener('hashchange', onHash); };
  }, []);
  if (!state) return null;
  const t = DICTS[state.lang];
  document.documentElement.lang = state.lang;
  const save = async (patch: Partial<Settings>) => {
    const settings = await call<Settings>('setSettings', { patch });
    const lang = (settings.lang || state.lang) as Lang;
    setState({ ...state, settings, lang: settings.lang ? lang : state.lang });
    if ('lang' in patch) call<State>('state').then(setState);
    setToast(DICTS[lang].saved);
    setTimeout(() => setToast(''), 1200);
  };
  const s = state.settings;
  return (
    <>
      <div className="bg" aria-hidden="true">
        <GradientASCII colors={['#0e0f11', '#1b2a44', '#2a4f86']} shape="horizon" cellSize={16} glyphOpacity={0.5} gradientOpacity={0.55} speed={0.4} clickEffect="none" mouseInteraction={false} intro={false} />
      </div>
      <div className="layout">
        <nav className="side">
          <div className="brand">
            <span className="logo"><img src="../icons/icon-32.png" alt="" width={20} height={20} /></span>
            <DecryptedText text="Nabitab" animateOn="view" speed={45} sequential className="brand-name" encryptedClassName="brand-enc" />
          </div>
          {NAV.map((n) => (
            <a key={n.id} href={`#${n.id}`} className={`nav ${section === n.id ? 'on' : ''}`}>
              <Icon name={n.icon} />{t[n.key] as string}
            </a>
          ))}
          <div className="side-line" />
          <div className="nav pro">{t.pro}</div>
          <div className={`host ${state.connected ? '' : 'off'}`}><span className="dot" />{state.connected ? `v${state.version}` : t.hostOff}</div>
        </nav>
        <main className="content">
          {section === 'agents' && <Agents t={t} connected={state.connected} />}
          {section === 'safety' && <Safety t={t} s={s} save={save} />}
          {section === 'window' && <WindowSec t={t} s={s} save={save} />}
          {section === 'notify' && <Notify t={t} s={s} save={save} />}
          {section === 'log' && <Log t={t} s={s} save={save} lang={state.lang} />}
          {section === 'general' && <General t={t} s={s} save={save} state={state} />}
        </main>
      </div>
      {toast && <div className="toast">{toast}</div>}
    </>
  );
}

createRoot(document.getElementById('root')!).render(<StrictMode><Options /></StrictMode>);
