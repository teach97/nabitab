// 설정 페이지의 메뉴입니다. 팝업도 같은 목록으로 각 메뉴에 바로 들어갑니다.
import type { Icon } from './icons';
import type { Dict } from './i18n';

// 저장소와 후원 페이지입니다. 팝업과 설정 페이지 아래쪽에 함께 보여 줍니다.
export const REPO_URL = 'https://github.com/teach97/nabitab';
export const SUPPORT_URL = 'https://ko-fi.com/setup_cloud';

export type Section = 'agents' | 'safety' | 'window' | 'notify' | 'log' | 'general';
export const NAV: { id: Section; icon: Parameters<typeof Icon>[0]['name']; key: keyof Dict }[] = [
  { id: 'agents', icon: 'plug', key: 'navAgents' },
  { id: 'safety', icon: 'shield', key: 'navSafety' },
  { id: 'window', icon: 'window', key: 'navWindow' },
  { id: 'notify', icon: 'bell', key: 'navNotify' },
  { id: 'log', icon: 'history', key: 'navLog' },
  { id: 'general', icon: 'adjust', key: 'navGeneral' },
];
