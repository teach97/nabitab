// 확장 서비스 워커(background.js)의 API를 부르는 얇은 래퍼입니다.
export type Space = { name: string; tabs: number; title: string; url: string; busy: boolean; owned: false | 'user' | 'stopped' | 'handoff'; approval: string | null; approvalKind: 'click' | 'reclaim'; lastUsed: number | null };
export type Settings = {
  blocked: string[]; approval: 'off' | 'sns' | 'all'; reclaim: 'auto' | 'ask'; glow: boolean; pillPos: 'bottom' | 'top'; placement: 'auto' | 'minimized';
  autoCloseMin: number; notifyChallenge: boolean; notifyApproval: boolean; logActions: boolean; lang: string;
};
export type State = { connected: boolean; version: string; profile: { id: string; name: string }; spaces: Space[]; settings: Settings; lang: Lang };
export type Agent = { id: string; name: string; installed: boolean; connected: boolean; config: string };
export type LogEntry = { t: number; space: string; cmd: string; argv: string[]; site: string; ok: boolean; ms: number; error?: string };
export type Lang = 'en' | 'ko' | 'ja' | 'zh';

export async function call<T = unknown>(op: string, args: Record<string, unknown> = {}): Promise<T> {
  const r = await chrome.runtime.sendMessage({ nabitabApi: op, args });
  if (!r) throw new Error('No response from the extension.');
  if (!r.ok) throw new Error(r.error);
  return r.result as T;
}
