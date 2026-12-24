// 설정 메뉴(에이전트·안전·창·알림·일반)와 피드백 화면의 내용입니다. 설정 페이지와 툴바 패널이 함께 씁니다.
import { useEffect, useId, useState, type FormEvent, type ReactNode } from 'react';
import { motion } from 'motion/react';
import { call, type Agent, type Lang, type LogEntry, type Settings, type State } from './api';
import { DICTS, type Dict } from './i18n';
import { Icon } from './icons';
import { AGENT_ICONS } from './agentIcons';
import { envLine, issueUrl, REPO_URL, type Section } from './nav';
import { UPDATES } from './updates';
import SpotlightCard from './reactbits/SpotlightCard';
import './sections.css';

const knob = { type: 'spring', stiffness: 700, damping: 34 } as const;
// 고른 칸의 흰 배경이 다른 칸으로 미끄러져 갑니다.
function Seg<T extends string | number>({ value, options, onChange }: { value: T; options: [T, string][]; onChange: (v: T) => void }) {
  const id = useId();
  return (
    <div className="seg" role="radiogroup">
      {options.map(([v, label]) => (
        <button key={String(v)} role="radio" aria-checked={v === value} className={v === value ? 'on' : ''} onClick={() => onChange(v)}>
          {v === value && <motion.span layoutId={`seg-${id}`} className="seg-bg" transition={knob} />}
          <span className="seg-label">{label}</span>
        </button>
      ))}
    </div>
  );
}
function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button className={`toggle ${on ? 'on' : ''}`} role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)}>
      <motion.span initial={false} animate={{ x: on ? 18 : 0 }} whileTap={{ scaleX: 1.2 }} transition={knob} />
    </button>
  );
}
// 긴 설명은 ? 아이콘 뒤에 두고, 마우스를 올린 동안에만 보입니다.
// 줄마다 하나의 항목이며, "이름: 설명" 형식이면 이름을 굵게 나눠 보여 줍니다.
function Help({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  const [top, setTop] = useState(0);
  const id = useId();
  return (
    <>
      <span className={`help ${open ? 'on' : ''}`} role="img" aria-label="?" aria-describedby={open ? id : undefined}
        onMouseEnter={(e) => { setTop(e.currentTarget.offsetTop + e.currentTarget.offsetHeight + 6); setOpen(true); }}
        onMouseLeave={() => setOpen(false)}>?</span>
      {open && (
        <div className="help-tip" role="tooltip" id={id} style={{ top }}>
          {text.split('\n').map((line, i) => {
            const m = line.match(/^([^:：]{1,12})[:：]\s*(.+)$/);
            return m
              ? <div className="help-row" key={i}><span className="help-key">{m[1]}</span><span>{m[2]}</span></div>
              : <div className="help-row plain" key={i}>{line}</div>;
          })}
        </div>
      )}
    </>
  );
}

function Title({ title, help }: { title: string; help?: string }) {
  return <div className="item-title">{title}{help && <Help text={help} />}</div>;
}

function Item({ title, desc, help, children }: { title: string; desc?: string; help?: string; children: ReactNode }) {
  return (
    <div className="item">
      <div className="item-text"><Title title={title} help={help} />{desc && <div className="item-desc">{desc}</div>}</div>
      <div className="item-ctl">{children}</div>
    </div>
  );
}

function Agents({ t, connected }: { t: Dict; connected: boolean }) {
  const [agents, setAgents] = useState<Agent[] | null>(null);
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState<{ id: string; text: string; bad?: boolean } | null>(null);
  const [prompt, setPrompt] = useState('');
  const [copied, setCopied] = useState(false);
  useEffect(() => { call<string>('agentPrompt').then(setPrompt, () => {}); }, [connected]);
  // 패널은 사이트 페이지 안에서 돌기 때문에 클립보드 API가 막힐 수 있어, 그때는 선택 후 복사로 대신합니다.
  const copyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(prompt);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = prompt;
      ta.style.cssText = 'position:fixed;opacity:0';
      document.body.append(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };
  // WSL에 있는 에이전트의 ID는 `claude-code@배포판`이라, 로고는 앞부분으로 찾습니다.
  const icon = (id: string) => id.split('@')[0];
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
  // 설치되어 있고 아직 연결하지 않은 에이전트를 차례로 연결합니다. 실패한 것은 그 카드에 이유를 남깁니다.
  const pending = (agents || []).filter((a) => a.installed && !a.connected);
  const connectAll = async () => {
    setBusy('*');
    const failed: string[] = [];
    let done = 0;
    for (const a of pending) {
      try {
        await call<string>('connect', { agent: a.id });
        done++;
      } catch (e) {
        failed.push(a.name);
        setMsg({ id: a.id, text: (e as Error).message, bad: true });
      }
    }
    if (!failed.length) setMsg({ id: '', text: t.connectAllDone(done) });
    else setMsg({ id: '', text: (done ? t.connectAllDone(done) + ' ' : '') + t.connectAllFailed(failed.join(', ')), bad: true });
    setBusy('');
    load();
  };
  return (
    <>
      <h1>{t.agentsTitle}</h1>
      <div className="lead-row">
        <p className="lead">{t.agentsDesc}</p>
        <button className="pill white sm" disabled={!!busy || !pending.length} title={pending.length ? '' : t.allConnected} onClick={connectAll}>
          {busy === '*' ? t.working : t.connectAll}
        </button>
      </div>
      {msg && !msg.id && <div className={`banner ${msg.bad ? 'bad' : 'ok'}`}>{msg.text}</div>}
      <div className="cards">
        {(agents || []).map((a) => (
          <SpotlightCard key={a.id} className={`agent ${a.connected ? 'linked' : ''} ${a.installed ? '' : 'absent'}`} spotlightColor="rgba(133, 183, 235, 0.22)" theme="dark">
            <div className="agent-top">
              <span className="agent-name">{AGENT_ICONS[icon(a.id)] && <span className="agent-ico" aria-hidden="true" dangerouslySetInnerHTML={{ __html: AGENT_ICONS[icon(a.id)] }} />}{a.name}</span>
              {a.connected && <span className="ok-mark"><Icon name="check" size={14} /></span>}
            </div>
            <div className="agent-state">{a.connected ? t.connected : a.installed ? t.available : t.missing}</div>
            {a.installed && (
              <button className={`pill sm ${a.connected ? 'ghost' : 'white'}`} disabled={busy === a.id || busy === '*'} onClick={() => run(a)}>
                {busy === a.id ? t.working : a.connected ? t.disconnect : t.connect}
              </button>
            )}
            {msg?.id === a.id && <div className={`agent-msg ${msg.bad ? 'bad' : ''}`}>{msg.text}</div>}
          </SpotlightCard>
        ))}
      </div>
      <p className="note">{t.restartNote}</p>
      {prompt && (
        <div className="group prompt-box">
          <div className="prompt-head">
            <div>
              <div className="item-title">{t.promptTitle}</div>
              <div className="item-desc">{t.promptDesc}</div>
            </div>
            <button className="pill white sm" onClick={copyPrompt}>{copied ? t.copiedPrompt : t.copyPrompt}</button>
          </div>
          <pre className="prompt-text">{prompt}</pre>
        </div>
      )}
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
        <Item title={t.approvalTitle} desc={t.approvalDesc} help={t.approvalHelp}>
          <Seg value={s.approval} onChange={(approval) => save({ approval })} options={[['allow', t.approvalAllow], ['ask', t.approvalAsk], ['block', t.approvalBlock]]} />
        </Item>
        <Item title={t.reclaimTitle} desc={t.reclaimDesc} help={t.reclaimHelp}>
          <Seg value={s.reclaim || 'auto'} onChange={(reclaim) => save({ reclaim })} options={[['auto', t.reclaimAuto], ['ask', t.reclaimAsk]]} />
        </Item>
        <Item title={t.ownPagesTitle} desc={t.ownPagesDesc} help={t.ownPagesHelp}>
          <Seg value={s.ownPages || 'ask'} onChange={(ownPages) => save({ ownPages })} options={[['allow', t.ownPagesAllow], ['ask', t.ownPagesAsk], ['block', t.ownPagesBlock]]} />
        </Item>
        <Item title={t.userTabsTitle} desc={t.userTabsDesc} help={t.userTabsHelp}>
          <Seg value={s.userTabs || 'allow'} onChange={(userTabs) => save({ userTabs })} options={[['allow', t.userTabsAllow], ['block', t.userTabsBlock]]} />
        </Item>
        <Item title={t.preferTabsTitle} desc={t.preferTabsDesc} help={t.preferTabsHelp}>
          <Toggle on={!!s.preferUserTabs} label={t.preferTabsTitle} onChange={(preferUserTabs) => save({ preferUserTabs })} />
        </Item>
        <Item title={t.detachTitle} desc={t.detachDesc} help={t.detachHelp}>
          <Toggle on={!!s.detachNow} label={t.detachTitle} onChange={(detachNow) => save({ detachNow })} />
        </Item>
      </div>
      <div className="group">
        <Title title={t.blockedTitle} help={t.blockedHelp} />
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
        <Title title={t.paceTitle} help={t.paceHelp} />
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
        <Item title={t.muteTitle} desc={t.muteDesc}><Toggle on={s.muteTabs} label={t.muteTitle} onChange={(muteTabs) => save({ muteTabs })} /></Item>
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

// 피드백: 사이트의 문의 양식과 같은 곳으로 보냅니다(서버가 받는 내용은 3,000자까지).
// 내용 뒤에 환경 정보 한 줄을 붙이고, 사용자가 고르면 최근 동작 기록을 남은 글자 수만큼 붙입니다.
// 기록에는 시각·명령·사이트·결과·오류만 넣고, 명령에 넘긴 값(주소, 선택자, 입력한 글자)은 넣지 않습니다.
const FB_MAX = 3000, FB_MIN = 10, FB_PREFIX = '[Nabitab] ';
const pad = (n: number) => String(n).padStart(2, '0');
const fbTime = (t: number) => { const d = new Date(t); return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`; };
type FbField = 'email' | 'message' | 'consent';
function Feedback({ t, state }: { t: Dict; state: State }) {
  const [email, setEmail] = useState('');
  const [text, setText] = useState('');
  const [withLog, setWithLog] = useState(false);
  const [agree, setAgree] = useState(false);
  const [log, setLog] = useState<LogEntry[]>([]);
  const [errs, setErrs] = useState<Partial<Record<FbField, string>>>({});
  const [status, setStatus] = useState<{ ok?: boolean; text: string }>({ text: '' });
  const [busy, setBusy] = useState(false);
  useEffect(() => { call<LogEntry[]>('getLog').then(setLog); }, []);
  // 고친 칸의 오류 문구는 바로 지웁니다.
  const fix = (k: FbField) => { if (errs[k]) setErrs({ ...errs, [k]: undefined }); };
  const body = text.trim();
  const env = `\n\n---\n${envLine(state.connected ? state.version : undefined, state.lang)}`;
  const room = FB_MAX - FB_PREFIX.length - env.length;
  const lines: string[] = [];
  if (withLog) {
    let left = room - body.length - 24;
    for (const r of [...log].reverse()) {
      const line = `${fbTime(r.t)} ${r.cmd} ${r.site || '-'} ${r.ok ? 'ok' : 'FAIL'} ${r.ms}ms${r.error ? ' ' + r.error.replace(/\s+/g, ' ').slice(0, 120) : ''}`;
      if (line.length + 1 > left) break;
      lines.push(line);
      left -= line.length + 1;
    }
  }
  const attach = env + (lines.length ? `\n--- log (${lines.length}) ---\n${lines.join('\n')}` : '');
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const next: Partial<Record<FbField, string>> = {};
    if (!email.trim()) next.email = t.fbEmailEmpty;
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) next.email = t.fbEmailInvalid;
    if (body.length < FB_MIN) next.message = t.fbShort(FB_MIN);
    else if (body.length > room) next.message = t.fbLong(room, body.length);
    if (!agree) next.consent = t.fbConsentMissing;
    setErrs(next);
    setStatus({ text: Object.keys(next).length ? t.fbCheck : '' });
    if (Object.keys(next).length) return;
    setBusy(true);
    try {
      const r = await call<{ ok: boolean; error?: string; field?: string }>('sendFeedback', { email: email.trim(), message: FB_PREFIX + body + attach, privacyAgreed: agree, lang: state.lang });
      if (r.ok) { setText(''); setWithLog(false); setAgree(false); setStatus({ ok: true, text: t.fbSent }); return; }
      if (r.field === 'email' || r.field === 'message' || r.field === 'consent') setErrs({ [r.field]: r.error });
      setStatus({ text: t.fbKept(r.error || t.fbFailed) });
    } catch {
      setStatus({ text: t.fbOffline });
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <h1>{t.feedback}</h1>
      <p className="fb-lead muted">{t.fbLead}</p>
      <form className="fb" onSubmit={submit} noValidate>
        <label className="fb-field">
          <span className="fb-label">{t.fbEmail}</span>
          <input type="email" value={email} autoComplete="email" placeholder="name@example.com" aria-invalid={!!errs.email} onChange={(e) => { setEmail(e.target.value); fix('email'); }} />
          {errs.email && <span className="fb-err">{errs.email}</span>}
        </label>
        <label className="fb-field">
          <span className="fb-label">{t.fbMessage}</span>
          <textarea rows={6} value={text} placeholder={t.fbPlaceholder} aria-invalid={!!errs.message} onChange={(e) => { setText(e.target.value); fix('message'); }} />
          <span className="fb-meta"><span>{t.fbEnv}</span><span className={body.length > room ? 'fb-over' : ''}>{body.length.toLocaleString()} / {room.toLocaleString()}</span></span>
          {errs.message && <span className="fb-err">{errs.message}</span>}
        </label>
        <label className="fb-check">
          <input type="checkbox" checked={withLog} disabled={!log.length} onChange={(e) => setWithLog(e.target.checked)} />
          <span>{t.fbLog}<small>{log.length ? t.fbLogDesc : t.logEmpty}</small></span>
        </label>
        <details className="fb-more">
          <summary>{t.fbPreview}</summary>
          <pre className="fb-preview">{(body || '…') + attach}</pre>
        </details>
        <label className="fb-check">
          <input type="checkbox" checked={agree} aria-invalid={!!errs.consent} onChange={(e) => { setAgree(e.target.checked); fix('consent'); }} />
          <span>{t.fbConsent}</span>
        </label>
        <details className="fb-more">
          <summary>{t.fbMore}</summary>
          <p><b>{t.fbItemsK}</b>{t.fbItemsV}<br /><b>{t.fbPurposeK}</b>{t.fbPurposeV}<br /><b>{t.fbKeepK}</b>{t.fbKeepV}</p>
        </details>
        {errs.consent && <span className="fb-err">{errs.consent}</span>}
        <div className="fb-send">
          <button className="pill white sm" type="submit" disabled={busy}>{busy ? t.fbSending : t.fbSend}</button>
          <a className="pill ghost sm fb-issue" href={issueUrl(state.connected ? state.version : undefined, state.lang)} target="_blank" rel="noopener noreferrer"><Icon name="github" size={13} />{t.fbGithub}</a>
          <span className={`fb-status ${status.ok ? 'ok' : ''}`} role="status">{status.text}</span>
        </div>
      </form>
    </>
  );
}

function General({ t, s, save, state }: { t: Dict; s: Settings; save: (p: Partial<Settings>) => void; state: State }) {
  const [confirming, setConfirming] = useState(false);
  const [cleared, setCleared] = useState(false);
  // 설정을 기본값으로 되돌린 뒤, 언어(기본: 자동)를 저장하는 경로로 화면 상태 전체를 다시 불러옵니다.
  const reset = async () => {
    setConfirming(false);
    await call('resetSettings');
    save({ lang: '' });
  };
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
        <Item title={t.logTitle} desc={t.logDesc}><Toggle on={s.logActions} label={t.logTitle} onChange={(logActions) => save({ logActions })} /></Item>
        <Item title={t.clearLogTitle} desc={cleared ? t.clearLogDone : t.clearLogDesc}>
          <button className="pill ghost sm" onClick={() => call('clearLog').then(() => setCleared(true))}>{t.clearLog}</button>
        </Item>
      </div>
      <div className="group">
        <div className="item-title">{t.about}</div>
        <div className="kv"><span className="muted">{t.version}</span><span>{state.version}</span></div>
        <div className="kv"><span className="muted">{t.profile}</span><span>{state.profile.name || state.profile.id}</span></div>
      </div>
      <div className="group">
        <div className="item-title">{t.updatesTitle}</div>
        {UPDATES.map((u) => (
          <div className="update" key={u.version}>
            <b>v{u.version}</b>
            <ul>{u.notes[state.lang].map((n) => <li key={n}>{n}</li>)}</ul>
          </div>
        ))}
        <a className="pill ghost sm fb-issue" href={`${REPO_URL}/releases`} target="_blank" rel="noopener noreferrer"><Icon name="github" size={13} />{t.updatesAll}</a>
      </div>
      <div className="group">
        <Item title={confirming ? t.resetConfirm : t.resetTitle} desc={t.resetDesc}>
          {confirming ? (
            <span className="reset-actions">
              <button className="pill ghost sm" onClick={() => setConfirming(false)}>{t.resetCancel}</button>
              <button className="pill red sm" onClick={reset}>{t.resetBtn}</button>
            </span>
          ) : (
            <button className="pill ghost sm" onClick={() => setConfirming(true)}>{t.resetBtn}</button>
          )}
        </Item>
      </div>
    </>
  );
}

// 메뉴 하나의 내용을 그립니다.
export function SectionBody({ id, t, state, save }: { id: Section; t: Dict; state: State; save: (p: Partial<Settings>) => void }) {
  const s = state.settings;
  return (
    <>
      {id === 'agents' && <Agents t={t} connected={state.connected} />}
      {id === 'safety' && <Safety t={t} s={s} save={save} />}
      {id === 'window' && <WindowSec t={t} s={s} save={save} />}
      {id === 'notify' && <Notify t={t} s={s} save={save} />}
      {id === 'general' && <General t={t} s={s} save={save} state={state} />}
      {id === 'feedback' && <Feedback t={t} state={state} />}
    </>
  );
}

// 설정을 저장하고, 바뀐 설정(언어 포함)을 반영한 상태를 돌려줍니다.
export async function saveSettings(state: State, patch: Partial<Settings>): Promise<State> {
  const settings = await call<Settings>('setSettings', { patch });
  if ('lang' in patch) return call<State>('state');
  return { ...state, settings };
}
export const savedText = (state: State) => DICTS[state.lang].saved;
