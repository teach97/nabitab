// 툴바 팝업 화면: 지금 작업 중인 공간 수, 승인 요청, 작업 공간 목록과 정지·재개·닫기, 전체 정지, 설정 메뉴.
import { useEffect, useState } from 'react';
import { call, type Agent, type Settings, type Space, type State } from './api';
import { DICTS, type Dict } from './i18n';
import { Icon } from './icons';
import { NAV, type Section } from './nav';
import Counter from './reactbits/Counter';
import { SectionBody, saveSettings } from './sections';
import iconUrl from '../../extension/icons/icon-32.png';

function statusOf(s: Space, t: Dict) {
  if (s.owned === 'handoff') return t.handoff;
  if (s.owned) return t.stopped;
  return s.busy ? t.busy : t.idle;
}
const site = (url: string) => {
  try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return url; }
};

// 팝업과 페이지 위 패널이 같이 쓰는 화면입니다. 메뉴를 누르면 그 설정을 이 화면 안에서 바로 바꿉니다.
// onClose는 전체 설정 페이지를 연 뒤 화면을 닫습니다.
export function PopupView({ onClose, panel = false }: { onClose: () => void; panel?: boolean }) {
  const [state, setState] = useState<State | null>(null);
  const [linked, setLinked] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [section, setSection] = useState<Section | null>(null);
  const [saved, setSaved] = useState(false);

  const refresh = () => call<State>('state').then(setState, (e) => setError(String(e.message)));
  useEffect(() => {
    refresh();
    const timer = setInterval(refresh, 1000);
    call<Agent[]>('agents').then((a) => setLinked(a.filter((x) => x.connected).length), () => setLinked(null));
    return () => clearInterval(timer);
  }, []);

  const t = DICTS[state?.lang || 'en'];
  const act = (op: string, args = {}) => call(op, args).then(refresh, (e) => setError(String(e.message)));
  const openSection = (id: Section) => call('openSection', { id }).then(onClose, (e) => setError(String(e.message)));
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
  const working = spaces.filter((s) => s.busy && !s.owned);
  const asking = spaces.filter((s) => s.approval);
  const stoppable = spaces.some((s) => !s.owned);

  if (section && state) {
    const nav = NAV.find((n) => n.id === section)!;
    return (
      <div className="stage">
        {!panel && <div className="blob a" />}
        {!panel && <div className="blob b" />}
        <div className="glass sec-view">
          <div className="sec-head">
            <button className="icon-btn" aria-label={t.back} title={t.back} onClick={() => setSection(null)}><Icon name="back" size={14} /></button>
            <span className="sec-title">{t[nav.key] as string}</span>
            {saved && <span className="sec-saved">{t.saved}</span>}
            <button className="icon-btn" aria-label={t.openFull} title={t.openFull} onClick={() => openSection(section)}><Icon name="external" size={14} /></button>
          </div>
          <SectionBody id={section} t={t} state={state} save={save} />
          {error && <div className="err">{error}</div>}
        </div>
      </div>
    );
  }

  return (
    <div className="stage">
      {!panel && <div className="blob a" />}
      {!panel && <div className="blob b" />}
      <div className="glass">
        <div className="chip-row">
          <span className={`chip ${state && !state.connected ? 'bad' : ''}`}>
            {state && !state.connected ? t.hostOff : linked == null ? 'Nabitab' : t.agentsLinked(linked)}
          </span>
        </div>
        <div className="head-row">
          <div className="pill white brand">
            <img src={iconUrl} alt="" width={16} height={16} />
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
            <button key={n.id} className="menu-item" onClick={() => { setError(''); setSection(n.id); }}>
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
