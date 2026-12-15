// 설정 페이지의 메뉴입니다. 팝업도 같은 목록으로 각 메뉴에 바로 들어갑니다.
import type { Icon } from './icons';
import type { Dict } from './i18n';

export type Section = 'agents' | 'safety' | 'window' | 'notify' | 'log' | 'general';
export const NAV: { id: Section; icon: Parameters<typeof Icon>[0]['name']; key: keyof Dict }[] = [
  { id: 'agents', icon: 'plug', key: 'navAgents' },
  { id: 'safety', icon: 'shield', key: 'navSafety' },
  { id: 'window', icon: 'window', key: 'navWindow' },
  { id: 'notify', icon: 'bell', key: 'navNotify' },
  { id: 'log', icon: 'history', key: 'navLog' },
  { id: 'general', icon: 'adjust', key: 'navGeneral' },
];
