// 설정 > 일반의 '업데이트 내용'에 보여 줄 최근 버전의 바뀐 점입니다. 릴리스할 때 맨 위에 새 버전을 넣고 오래된 것은 지웁니다.
import type { Lang } from './api';

export const UPDATES: { version: string; notes: Record<Lang, string[]> }[] = [
  {
    version: '0.23.0',
    notes: {
      en: ['Fixed agent commands stalling for many seconds while the computer is busy, for example during a game.', 'The toolbar panel now separates your turn, working, and finished work, and shows the result the agent leaves.', 'Start a side chat with the pages you sent to the agent.', 'A command that timed out no longer runs late, so nothing is done twice when the agent retries.', 'To get everything, run the Nabitab installer again to update the helper.'],
      ko: ['게임처럼 PC를 많이 쓰는 동안 에이전트 명령이 한참 멈추던 문제를 고쳤습니다.', '툴바 패널에서 내 차례, 작업 중, 끝난 일을 나눠 보여 주고, 에이전트가 남긴 결과도 보여 줍니다.', '에이전트에게 보낸 페이지로 바로 사이드 채팅을 시작할 수 있습니다.', '시간이 초과된 명령이 뒤늦게 실행되지 않아, 에이전트가 다시 시도해도 두 번 처리되지 않습니다.', '모두 적용하려면 Nabitab 설치 명령을 다시 실행해 도우미를 업데이트해 주세요.'],
      ja: ['ゲーム中など PC の負荷が高いときに、エージェントのコマンドが長く止まる問題を修正しました。', 'ツールバーのパネルで、自分の番、作業中、完了した作業を分けて表示し、エージェントが残した結果も表示します。', 'エージェントに送ったページから、そのままサイドチャットを始められます。', '時間切れになったコマンドが後から実行されなくなり、エージェントが再試行しても二重に処理されません。', 'すべて適用するには、Nabitab のインストールコマンドをもう一度実行してヘルパーを更新してください。'],
      zh: ['修复了电脑繁忙时（例如玩游戏时）代理命令长时间停滞的问题。', '工具栏面板现在会区分轮到你、进行中和已完成的工作，并显示代理留下的结果。', '可以用发送给代理的页面直接开始侧边聊天。', '已超时的命令不会再延迟执行，代理重试时也不会重复处理。', '要使用全部更新，请重新运行 Nabitab 安装命令来更新助手程序。'],
    },
  },
  {
    version: '0.22.4',
    notes: {
      en: ['On Windows, Claude Code inside WSL now appears under Agents while WSL is running, and connects in one click. If you do not see it, run the Nabitab installer again to update the helper.'],
      ko: ['Windows에서 WSL이 켜져 있으면 그 안의 Claude Code도 에이전트 목록에 나오고, 버튼 한 번으로 연결됩니다. 보이지 않으면 Nabitab 설치 명령을 다시 실행해 도우미를 업데이트해 주세요.'],
      ja: ['Windows で WSL が起動していれば、その中の Claude Code もエージェント一覧に表示され、ワンクリックで接続できます。表示されない場合は、Nabitab のインストールコマンドをもう一度実行してヘルパーを更新してください。'],
      zh: ['在 Windows 上，WSL 运行时，其中的 Claude Code 也会显示在代理列表中，一键即可连接。如果没有显示，请重新运行 Nabitab 安装命令来更新助手程序。'],
    },
  },
  {
    version: '0.22.3',
    notes: {
      en: ['Gave the extension a descriptive name, so it is easier to find in the Chrome Web Store. Nothing else has changed.'],
      ko: ['크롬 웹스토어에서 찾기 쉽도록 확장 이름에 설명을 붙였습니다. 기능은 그대로입니다.'],
      ja: ['Chrome ウェブストアで見つけやすいように、拡張機能の名前に説明を加えました。機能に変更はありません。'],
      zh: ['为扩展名称加上了说明，便于在 Chrome 应用商店中找到。功能没有变化。'],
    },
  },
];
