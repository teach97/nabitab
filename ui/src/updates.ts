// 설정 > 일반의 '업데이트 내용'에 보여 줄 최근 버전의 바뀐 점입니다. 릴리스할 때 맨 위에 새 버전을 넣고 오래된 것은 지웁니다.
import type { Lang } from './api';

export const UPDATES: { version: string; notes: Record<Lang, string[]> }[] = [
  {
    version: '0.23.4',
    notes: {
      en: ['When an agent works only on your own tabs, the toolbar panel now lists that work, and you can stop it there.', 'Recording network responses and console logs is now refused on blocked sites. If a recorded tab moves to a blocked site, recording stops.'],
      ko: ['에이전트가 내 탭만 다룰 때도 툴바 패널에 그 작업이 나오고, 거기서 멈출 수 있습니다.', '차단한 사이트에서는 네트워크 응답과 콘솔 로그도 기록하지 못합니다. 기록하던 탭이 차단한 사이트로 넘어가면 기록을 멈춥니다.'],
      ja: ['エージェントが自分のタブだけを扱うときも、ツールバーのパネルにその作業が表示され、そこで停止できます。', 'ブロックしたサイトでは、ネットワーク応答とコンソールログも記録できません。記録中のタブがブロックしたサイトに移動すると、記録を停止します。'],
      zh: ['代理只操作你的标签页时，工具栏面板也会列出该工作，并可在那里停止。', '在已阻止的网站上，也无法记录网络响应和控制台日志。正在记录的标签页转到已阻止的网站时，会停止记录。'],
    },
  },
  {
    version: '0.23.3',
    notes: {
      en: ['Fixed the first command on one of your tabs skipping the blocked-sites check and the Nabitab settings check when no agent window was open.', 'The agent no longer opens an empty window when it only works on one of your tabs. It still opens one when it needs your approval.'],
      ko: ['에이전트 창이 없을 때 내 탭에 보낸 첫 명령이 차단한 사이트와 Nabitab 설정 접근 확인을 건너뛰던 문제를 고쳤습니다.', '에이전트가 내 탭만 다룰 때는 빈 창을 열지 않습니다. 승인이 필요하면 전처럼 창을 엽니다.'],
      ja: ['エージェントのウィンドウがないとき、自分のタブへの最初のコマンドがブロックしたサイトと Nabitab 設定へのアクセスの確認を飛ばしていた問題を修正しました。', 'エージェントが自分のタブだけを扱うときは、空のウィンドウを開きません。承認が必要なときは、これまでどおりウィンドウを開きます。'],
      zh: ['修复了没有代理窗口时，对你的标签页执行的第一条命令会跳过已阻止网站和 Nabitab 设置访问检查的问题。', '代理只操作你的标签页时，不再打开空白窗口。需要你批准时，仍会打开窗口。'],
    },
  },
  {
    version: '0.23.2',
    notes: {
      en: ['When you add the extension and the helper is missing, the setup steps now open in a new tab.', 'The settings page also shows the install command until the helper is connected.', 'Fixed the connection staying lost while Chrome is running. To get this fix, run the Nabitab install command again and restart Chrome.'],
      ko: ['확장을 추가했을 때 도우미가 없으면 설치 안내가 새 탭으로 열립니다.', '설정 화면에서도 도우미가 연결될 때까지 설치 명령을 보여 줍니다.', '크롬이 켜져 있는데 연결이 끊긴 채 돌아오지 않던 문제를 고쳤습니다. 이 수정을 받으려면 Nabitab 설치 명령을 다시 실행하고 크롬을 다시 시작해 주세요.'],
      ja: ['拡張機能を追加したときにヘルパーがない場合、インストール手順が新しいタブで開きます。', '設定画面でも、ヘルパーが接続されるまでインストールコマンドを表示します。', 'Chrome の起動中に接続が切れたまま戻らない問題を修正しました。この修正を受け取るには、Nabitab のインストールコマンドをもう一度実行し、Chrome を再起動してください。'],
      zh: ['添加扩展程序时，如果缺少助手程序，安装步骤会在新标签页中打开。', '在助手程序连接之前，设置页面也会显示安装命令。', '修复了 Chrome 运行时连接断开后无法恢复的问题。要获得此修复，请重新运行 Nabitab 安装命令并重启 Chrome。'],
    },
  },
];
