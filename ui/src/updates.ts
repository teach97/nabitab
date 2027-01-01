// 설정 > 일반의 '업데이트 내용'에 보여 줄 최근 버전의 바뀐 점입니다. 릴리스할 때 맨 위에 새 버전을 넣고 오래된 것은 지웁니다.
import type { Lang } from './api';

export const UPDATES: { version: string; notes: Record<Lang, string[]> }[] = [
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
  {
    version: '0.23.0',
    notes: {
      en: ['Fixed agent commands stalling for many seconds while the computer is busy, for example during a game.', 'The toolbar panel now separates your turn, working, and finished work, and shows the result the agent leaves.', 'Start a side chat with the pages you sent to the agent.', 'A command that timed out no longer runs late, so nothing is done twice when the agent retries.', 'To get everything, run the Nabitab installer again to update the helper.'],
      ko: ['게임처럼 PC를 많이 쓰는 동안 에이전트 명령이 한참 멈추던 문제를 고쳤습니다.', '툴바 패널에서 내 차례, 작업 중, 끝난 일을 나눠 보여 주고, 에이전트가 남긴 결과도 보여 줍니다.', '에이전트에게 보낸 페이지로 바로 사이드 채팅을 시작할 수 있습니다.', '시간이 초과된 명령이 뒤늦게 실행되지 않아, 에이전트가 다시 시도해도 두 번 처리되지 않습니다.', '모두 적용하려면 Nabitab 설치 명령을 다시 실행해 도우미를 업데이트해 주세요.'],
      ja: ['ゲーム中など PC の負荷が高いときに、エージェントのコマンドが長く止まる問題を修正しました。', 'ツールバーのパネルで、自分の番、作業中、完了した作業を分けて表示し、エージェントが残した結果も表示します。', 'エージェントに送ったページから、そのままサイドチャットを始められます。', '時間切れになったコマンドが後から実行されなくなり、エージェントが再試行しても二重に処理されません。', 'すべて適用するには、Nabitab のインストールコマンドをもう一度実行してヘルパーを更新してください。'],
      zh: ['修复了电脑繁忙时（例如玩游戏时）代理命令长时间停滞的问题。', '工具栏面板现在会区分轮到你、进行中和已完成的工作，并显示代理留下的结果。', '可以用发送给代理的页面直接开始侧边聊天。', '已超时的命令不会再延迟执行，代理重试时也不会重复处理。', '要使用全部更新，请重新运行 Nabitab 安装命令来更新助手程序。'],
    },
  },
];
