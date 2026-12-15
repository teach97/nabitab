// 설정 페이지의 메뉴입니다. 팝업도 같은 목록으로 각 메뉴에 바로 들어갑니다.
import type { Icon } from './icons';
import type { Dict } from './i18n';

// 저장소와 후원 페이지입니다. 팝업과 설정 페이지 아래쪽에 함께 보여 줍니다.
export const REPO_URL = 'https://github.com/teach97/nabitab';
export const SITE_URL = 'https://nabitab.set-up.cloud';
export const SUPPORT_URL = 'https://ko-fi.com/setup_cloud';
// 피드백: 서버를 두지 않으므로 GitHub 이슈 양식(.github/ISSUE_TEMPLATE/feedback.yml)을 엽니다.
// 환경 칸에는 버전·OS·크롬 버전·화면 언어만 미리 채웁니다(방문 기록이나 작업 내용은 넣지 않습니다).
export function feedbackUrl(hostVersion: string | undefined, lang: string): string {
  const ext = chrome.runtime?.getManifest?.().version || '?';
  const os = /Mac/i.test(navigator.platform || navigator.userAgent) ? 'macOS' : /Win/i.test(navigator.platform || navigator.userAgent) ? 'Windows' : navigator.platform || '?';
  const chromeVer = navigator.userAgent.match(/Chrome\/([\d.]+)/)?.[1] || '?';
  const env = `Extension ${ext} · Host ${hostVersion || 'not connected'} · ${os} · Chrome ${chromeVer} · UI ${lang}`;
  return `${REPO_URL}/issues/new?template=feedback.yml&environment=${encodeURIComponent(env)}`;
}
// 도우미(nabitab.exe)가 없을 때 패널이 보여 주는 한 줄 설치 명령입니다. macOS에서는 터미널용 명령을 보여 줍니다.
export const IS_MAC = /Mac/i.test(navigator.platform || navigator.userAgent);
export const INSTALL_CMD = IS_MAC ? 'curl -fsSL https://nabitab.set-up.cloud/install.sh | sh' : 'irm https://nabitab.set-up.cloud/install.ps1 | iex';
// 같은 설치를 에이전트에게 맡기는 프롬프트입니다(사이트·README와 같은 문구).
export const AGENT_INSTALL_PROMPT = [
  'Install Nabitab for me (https://github.com/teach97/nabitab). It lets you use my signed-in Chrome.',
  '1. On Windows, if you are running inside the Claude desktop app, do not run the installer yourself: Chrome cannot see a registration made from inside that app. Ask me to open a regular PowerShell window and run the command in step 2.',
  '2. Otherwise run the installer. Windows (PowerShell): irm https://nabitab.set-up.cloud/install.ps1 | iex — macOS (Terminal): curl -fsSL https://nabitab.set-up.cloud/install.sh | sh',
  '3. Tell me the extension folder it printed and how to load it: open chrome://extensions, turn on Developer mode, click Load unpacked, and pick that folder.',
  '4. Remind me to restart you so the Nabitab tools appear.',
].join('\n');

export type Section = 'agents' | 'safety' | 'window' | 'notify' | 'log' | 'general';
export const NAV: { id: Section; icon: Parameters<typeof Icon>[0]['name']; key: keyof Dict }[] = [
  { id: 'agents', icon: 'plug', key: 'navAgents' },
  { id: 'safety', icon: 'shield', key: 'navSafety' },
  { id: 'window', icon: 'window', key: 'navWindow' },
  { id: 'notify', icon: 'bell', key: 'navNotify' },
  { id: 'log', icon: 'history', key: 'navLog' },
  { id: 'general', icon: 'adjust', key: 'navGeneral' },
];
