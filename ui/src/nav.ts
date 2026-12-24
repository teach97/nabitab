// 설정 페이지의 메뉴입니다. 팝업도 같은 목록으로 각 메뉴에 바로 들어갑니다.
import type { Icon } from './icons';
import type { Dict } from './i18n';

// 저장소와 후원 페이지입니다. 팝업과 설정 페이지 아래쪽에 함께 보여 줍니다.
export const REPO_URL = 'https://github.com/teach97/nabitab';
export const SITE_URL = 'https://nabitab.set-up.cloud';
export const SUPPORT_URL = 'https://ko-fi.com/setup_cloud';
// 피드백 화면에서 내용과 함께 보내는 환경 정보입니다. 버전·OS·크롬 버전·화면 언어만 넣습니다(방문 기록이나 작업 내용은 넣지 않습니다).
export function envLine(hostVersion: string | undefined, lang: string): string {
  const ext = chrome.runtime?.getManifest?.().version || '?';
  const os = /Mac/i.test(navigator.platform || navigator.userAgent) ? 'macOS' : /Win/i.test(navigator.platform || navigator.userAgent) ? 'Windows' : navigator.platform || '?';
  const chromeVer = navigator.userAgent.match(/Chrome\/([\d.]+)/)?.[1] || '?';
  return `Extension ${ext} · Host ${hostVersion || 'not connected'} · ${os} · Chrome ${chromeVer} · UI ${lang}`;
}
// 피드백 화면의 GitHub 버튼: 이슈 양식(.github/ISSUE_TEMPLATE/feedback.yml)을 열고 환경 칸만 미리 채웁니다.
export function issueUrl(hostVersion: string | undefined, lang: string): string {
  return `${REPO_URL}/issues/new?template=feedback.yml&environment=${encodeURIComponent(envLine(hostVersion, lang))}`;
}
// 도우미(nabitab.exe)가 없을 때 패널이 보여 주는 한 줄 설치 명령입니다. macOS에서는 터미널용 명령을 보여 줍니다.
export const IS_MAC = /Mac/i.test(navigator.platform || navigator.userAgent);
export const INSTALL_CMD = IS_MAC ? 'curl -fsSL https://nabitab.set-up.cloud/install.sh | sh' : 'irm https://nabitab.set-up.cloud/install.ps1 | iex';
// 같은 설치를 에이전트에게 맡기는 프롬프트입니다(사이트·README와 같은 문구).
export const AGENT_INSTALL_PROMPT = [
  'Install Nabitab for me (https://github.com/teach97/nabitab). It lets you use my signed-in Chrome.',
  '1. On Windows, if you are running inside the Claude desktop app, do not run the installer yourself: Chrome cannot see a registration made from inside that app. Ask me to open a regular PowerShell window and run the command in step 2.',
  '2. Otherwise run the installer. Windows (PowerShell): irm https://nabitab.set-up.cloud/install.ps1 | iex — macOS (Terminal): curl -fsSL https://nabitab.set-up.cloud/install.sh | sh',
  '3. If the Nabitab extension is not in my Chrome yet, ask me to add it from the Chrome Web Store: https://chromewebstore.google.com/detail/hgkfdnhnmlhecnejdcbcmkpgolaklkif',
  '4. Remind me to restart you so the Nabitab tools appear.',
].join('\n');

export type Section = 'agents' | 'safety' | 'window' | 'notify' | 'general' | 'feedback';
export const NAV: { id: Section; icon: Parameters<typeof Icon>[0]['name']; key: keyof Dict }[] = [
  { id: 'agents', icon: 'plug', key: 'navAgents' },
  { id: 'safety', icon: 'shield', key: 'navSafety' },
  { id: 'window', icon: 'window', key: 'navWindow' },
  { id: 'notify', icon: 'bell', key: 'navNotify' },
  { id: 'general', icon: 'adjust', key: 'navGeneral' },
];
// 피드백 화면은 메뉴 목록에 두지 않고, 아래쪽 '피드백' 링크로 엽니다.
export const FEEDBACK: (typeof NAV)[number] = { id: 'feedback', icon: 'message', key: 'feedback' };
export const ALL_SECTIONS = [...NAV, FEEDBACK];
