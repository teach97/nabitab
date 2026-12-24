// 설정 > 일반의 '업데이트 내용'에 보여 줄 최근 버전의 바뀐 점입니다. 릴리스할 때 맨 위에 새 버전을 넣고 오래된 것은 지웁니다.
import type { Lang } from './api';

export const UPDATES: { version: string; notes: Record<Lang, string[]> }[] = [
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
  {
    version: '0.22.2',
    notes: {
      en: ['With "Disconnect right after each command" on, the status pill and edge glow now hide 30 seconds after the last command.', 'Fixed the status pill staying on "in use" after the agent had stopped working.'],
      ko: ['"명령이 끝나면 바로 연결 끊기"를 켜면 마지막 명령 30초 뒤에 상태 표시와 테두리 빛도 숨깁니다.', '에이전트가 쉬고 있는데도 상태 표시가 "사용 중"으로 남아 있던 문제를 고쳤습니다.'],
      ja: ['「コマンド終了後すぐに切断」をオンにすると、最後のコマンドから 30 秒後にステータス表示と縁の光も隠れます。', 'エージェントが待機中でもステータス表示が「使用中」のままになる問題を修正しました。'],
      zh: ['开启“每条命令结束后立即断开”后，状态栏和边缘光效也会在最后一条命令 30 秒后隐藏。', '修复了代理已空闲但状态栏仍显示“使用中”的问题。'],
    },
  },
];
