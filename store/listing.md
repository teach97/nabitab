# Chrome Web Store submission

What to enter in the Chrome Web Store Developer Dashboard for Nabitab. Copy the English text; the Korean text is for the Korean listing.

## Package

- Build the upload file: `node store/pack-extension.mjs` → `store/dist/nabitab-extension-<version>.zip`.
- The script removes `key` from `manifest.json`, because the store does not accept it. The store gives the item a new extension ID.
- After the first upload, copy the item ID from the dashboard and add it to `EXTENSION_IDS` in `src/main.rs`. Then rebuild the host and publish a new npm version, so the native host accepts the store extension.

## Store listing

| Field | Value |
|---|---|
| Name | From `_locales/*/messages.json` (`name`), shown per language, 75 characters at most. The search terms appear once each; do not list keywords (rejected twice as keyword spam) |
| Summary | From `_locales/*/messages.json` (`description`), shown per language |
| Category | Developer Tools |
| Language | English (default), Korean, Japanese, Chinese (Simplified) |
| Icon | `extension/icons/icon-128.png` |
| Screenshots (1280×800) | `store/images/screenshot-*.png` |
| Small promo tile (440×280) | `store/images/promo-small.png` |
| Homepage | GitHub repository URL (after it is public) |
| Support | GitHub Issues URL (after the repository is public) |

### Description (English)

Nabitab is a browser automation tool for AI agents, often called a browser-use tool. It lets an agent that supports MCP use your own Chrome, with the accounts you are already signed in to.

The agent works in its own Chrome window. You always see what it is doing and can stop it at any time.

What you get
- Your real profile: the agent uses your existing logins, so there is nothing to sign in again and no separate browser to keep in sync.
- A dedicated agent window: the agent works in its own window and never steals your focus. If you allow it in settings, it can also read and act on one of your tabs without bringing it to the front.
- Live status: an "agent in use" pill with a Stop button sits on every agent tab. Stop hands the window to you; the agent cannot take it back without your approval if you choose manual approval.
- Safety settings: block sites the agent may never open, have the agent ask you before payments and deletions, choose whether it may open the Nabitab settings, and keep a local log of what the agent did.
- Side chat: talk to an agent installed on your computer from Chrome's side panel, share the tab you are looking at, and attach images.
- Send pages to your agent: right-click any page, selection, link or image and choose "Send to Nabitab agent".
- One-click agent setup: connect installed agents from the toolbar panel, or copy a setup prompt for any other agent.

How it works
Nabitab has two parts: this extension and a small native host (`nabitab.exe`) that your agent talks to over MCP. Install the host with the one-line installer on the Nabitab website. The extension and the host talk only to each other on your computer. Nabitab has no servers and sends nothing to its developer.

Requirements: Windows 10 or 11, or macOS (beta).

### Description (Korean)

Nabitab(나비탭)은 AI 에이전트용 브라우저 자동화 도구입니다. 흔히 브라우저 유즈(browser use)라고 부르는 도구로, MCP를 지원하는 AI 에이전트가 이미 로그인된 내 크롬을 그대로 쓰게 해 줍니다.

에이전트는 자기 전용 크롬 창에서 일합니다. 에이전트가 무엇을 하는지 항상 보이고, 언제든 멈출 수 있습니다.

주요 기능
- 내 프로필 그대로: 이미 로그인된 계정을 쓰므로 다시 로그인하거나 별도 브라우저와 동기화할 필요가 없습니다.
- 에이전트 전용 창: 에이전트는 자기 창에서 일하고 내 포커스를 뺏지 않습니다. 설정에서 허용하면 내 탭도 앞으로 가져오지 않고 읽고 조작할 수 있습니다.
- 실시간 상태 표시: 에이전트 탭마다 "에이전트 사용 중" 표시와 정지 버튼이 있습니다. 정지하면 창이 사용자에게 넘어오고, 수동 승인으로 설정하면 에이전트는 승인 없이 되찾을 수 없습니다.
- 안전 설정: 에이전트가 열 수 없는 사이트를 차단하고, 결제나 삭제 전에 묻게 하고, Nabitab 설정 화면을 열 수 있는지 정하고, 에이전트의 동작 기록을 내 PC에 남깁니다.
- 사이드 채팅: 크롬 사이드 패널에서 내 PC의 에이전트와 대화하고, 보고 있는 탭을 공유하고, 이미지를 첨부합니다.
- 에이전트에게 페이지 보내기: 페이지·선택한 글·링크·이미지에서 우클릭 > "Nabitab 에이전트에게 전달하기".
- 에이전트 원클릭 연결: 툴바 패널에서 설치된 에이전트를 연결하거나, 다른 에이전트용 연결 프롬프트를 복사합니다.

작동 방식
Nabitab은 이 확장과, 에이전트가 MCP로 연결하는 작은 네이티브 호스트(`nabitab.exe`)로 이루어집니다. 호스트는 Nabitab 사이트의 한 줄 설치 명령으로 설치합니다. 확장과 호스트는 내 PC 안에서만 서로 통신합니다. Nabitab에는 서버가 없고, 개발자에게 아무것도 보내지 않습니다.

요구 사항: Windows 10 또는 11, 또는 macOS(베타).

## Privacy practices tab

### Single purpose

Nabitab lets an AI agent running on the user's own computer operate web pages in a dedicated Chrome window, using the user's signed-in profile, while the user can watch, stop, and restrict it.

### Permission justifications

| Permission | Justification |
|---|---|
| `debugger` | The agent's clicks, typing, scrolling and screenshots are sent as trusted input through the Chrome DevTools Protocol, to tabs in the agent's own window, or to one of the user's own tabs when the user allows it in Settings > Safety. It is attached only while a command runs and detached when idle. |
| `nativeMessaging` | Connects to the local Nabitab native host (`nabitab.exe`), which receives commands from the user's AI agent over MCP. No other app is contacted. |
| `tabs` | Opens, lists, switches and closes tabs in the agent's dedicated window, keeps agent windows separate from the user's own windows, and lists the user's own tabs for the agent only when the user allows it in Settings > Safety. |
| `scripting` | Shows the status pill and Stop button on agent tabs, the toolbar panel on the current page when the user clicks the icon, and reads the page or selection the user sends to the agent from the context menu or shares in the side chat. |
| `storage` | Saves settings, blocked sites, the action log and items sent to the agent, locally on the user's computer. |
| `contextMenus` | Adds "Send to Nabitab agent" to the page, selection, link and image context menus. |
| `sidePanel` | Shows the Nabitab side chat in Chrome's side panel, where the user talks to an AI agent installed on their own computer. The panel opens only when the user chooses Chat in the toolbar panel or presses the extension's keyboard shortcut. |
| `offscreen` | Keeps one empty hidden document open. Chrome runs an extension with no open document at the lowest process priority, so agent commands could stall for many seconds while the computer is busy. The document has no scripts and handles no data. |
| `notifications` | Notifies the user when the agent needs approval or hits a sign-in, CAPTCHA or verification page that the user must handle. |
| `downloads` | Lets the agent list and wait for files it downloaded for the user. |
| `alarms` | Closes idle agent windows after the time the user sets. |
| `system.display` | Places the agent window on a display (or minimized) so it does not cover the user's work. |
| Host permission `<all_urls>` | The agent must work on whatever site the user asks for. The user can block sites in Settings > Safety. |

### Remote code

No. All extension code is in the package. Commands come from the user's own AI agent through the local native host, not from a remote server.

### Data usage

Nabitab handles **website content** (page text, structure and screenshots of pages the agent opens, the user's own tabs when the user allows it, and pages or images the user sends to the agent). This data goes only to the local native host and from there to the AI agent the user connected. Nabitab sends data to its developer only when the user submits the in-app feedback form: the email address and message the user typed, version and OS details, and, if the user ticks the box, the user's recent agent actions (time, command, site domain, result, error). This is used only to reply to that feedback.

Certify:
- I do not sell or transfer user data to third parties, apart from the approved use cases.
- I do not use or transfer user data for purposes that are unrelated to my item's single purpose.
- I do not use or transfer user data to determine creditworthiness or for lending purposes.

Privacy policy URL: `store/privacy-policy.md` on GitHub (after the repository is public).

## Review risks

- `debugger` + `<all_urls>` usually triggers an in-depth review that can take longer than usual.
- The agent can run JavaScript in agent tabs (`eval`, `cdp`). The justification above explains that commands come from the user's local agent, not a remote server. If a reviewer treats this as remote code, the answer is the same: nothing is downloaded and executed from a server.
