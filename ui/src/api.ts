// 확장 서비스 워커(background.js)의 API를 부르는 얇은 래퍼입니다.
// 에이전트가 알려 준 일의 이름과 결과입니다. 알리지 않은 에이전트면 title과 done이 비어 있습니다.
export type Task = { agent?: string; title?: string; done?: { text: string; at: number } | null };
// userTab: 작업 공간 창 없이 사용자 탭만 다루는 작업입니다.
export type Space = { name: string; userTab?: boolean; tabs: number; title: string; url: string; busy: boolean; owned: false | 'user' | 'stopped' | 'handoff'; approval: string | null; approvalKind: 'click' | 'reclaim' | 'settings'; lastUsed: number | null; task?: Task | null };
export type Settings = {
  blocked: string[]; approval: 'allow' | 'ask' | 'block'; reclaim: 'auto' | 'ask'; ownPages: 'allow' | 'ask' | 'block'; userTabs: 'allow' | 'block'; preferUserTabs: boolean; detachNow: boolean; muteTabs: boolean; glow: boolean; pillPos: 'bottom' | 'top'; placement: 'auto' | 'minimized';
  autoCloseMin: number; notifyChallenge: boolean; notifyApproval: boolean; logActions: boolean; lang: string;
};
export type InboxItem = { id: string; kind: 'page' | 'selection' | 'link' | 'image'; title: string; url: string; at: string; read: boolean };
export type State = { connected: boolean; version: string; profile: { id: string; name: string }; spaces: Space[]; inbox: InboxItem[]; settings: Settings; lang: Lang };
export type Agent = { id: string; name: string; installed: boolean; connected: boolean; config: string };
export type LogEntry = { t: number; space: string; cmd: string; argv: string[]; site: string; ok: boolean; ms: number; error?: string };
export type Lang = 'en' | 'ko' | 'ja' | 'zh';

// 페이지 위 패널을 열어 둔 채 확장이 업데이트되거나 다시 불러와지면, 그 패널은 확장과 연결이 끊깁니다.
// 크롬의 "Extension context invalidated" 대신 다시 열라는 안내를 보여 줍니다.
const STALE: Record<Lang, string> = {
  en: 'Nabitab was updated. Close this panel and click the Nabitab icon again.',
  ko: 'Nabitab이 업데이트되었습니다. 이 패널을 닫고 Nabitab 아이콘을 다시 눌러 주세요.',
  ja: 'Nabitab が更新されました。このパネルを閉じて、Nabitab アイコンをもう一度押してください。',
  zh: 'Nabitab 已更新。请关闭此面板并再次点击 Nabitab 图标。',
};
function staleError(): Error {
  const l = (document.documentElement.lang || navigator.language || 'en').slice(0, 2) as Lang;
  return new Error(STALE[l] || STALE.en);
}

export async function call<T = unknown>(op: string, args: Record<string, unknown> = {}): Promise<T> {
  if (!chrome.runtime?.id) throw staleError();
  let r;
  try {
    r = await chrome.runtime.sendMessage({ nabitabApi: op, args });
  } catch (e) {
    if (/context invalidated/i.test(String((e as Error)?.message))) throw staleError();
    throw e;
  }
  if (!r) throw new Error('No response from the extension.');
  if (!r.ok) throw new Error(r.error);
  return r.result as T;
}
