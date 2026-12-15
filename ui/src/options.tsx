// 설정 페이지: 왼쪽 메뉴(에이전트·안전·창·알림·기록·일반)와 내용. 주소의 #으로 메뉴를 고릅니다.
import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './theme.css';
import './options.css';
import { call, type Settings, type State } from './api';
import { DICTS } from './i18n';
import { Icon } from './icons';
import { NAV, REPO_URL, SUPPORT_URL, feedbackUrl, type Section } from './nav';
import DecryptedText from './reactbits/DecryptedText';
import GradientASCII from './reactbits/GradientASCII';
import { SectionBody, saveSettings } from './sections';

const sectionFromHash = (): Section => (NAV.some((n) => `#${n.id}` === location.hash) ? (location.hash.slice(1) as Section) : 'agents');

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
    const next = await saveSettings(state, patch);
    setState(next);
    setToast(DICTS[next.lang].saved);
    setTimeout(() => setToast(''), 1200);
  };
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
          <div className={`host ${state.connected ? '' : 'off'}`}><span className="dot" />{state.connected ? `v${state.version}` : t.hostOff}</div>
          <span className="ext-links">
            <a href={REPO_URL} target="_blank" rel="noopener noreferrer" title={t.repo}><Icon name="github" size={13} />{t.repo}</a>
            <a href={SUPPORT_URL} target="_blank" rel="noopener noreferrer" title={t.support}><Icon name="heart" size={13} />{t.support}</a>
            <a href={feedbackUrl(state.connected ? state.version : undefined, state?.lang || 'en')} target="_blank" rel="noopener noreferrer" title={t.feedback}><Icon name="message" size={13} />{t.feedback}</a>
          </span>
        </nav>
        <main className="content">
          <SectionBody id={section} t={t} state={state} save={save} />
        </main>
      </div>
      {toast && <div className="toast">{toast}</div>}
    </>
  );
}

createRoot(document.getElementById('root')!).render(<StrictMode><Options /></StrictMode>);
