// 설정 > 일반의 '업데이트 내용'에 보여 줄 최근 버전의 바뀐 점입니다. 릴리스할 때 맨 위에 새 버전을 넣고 오래된 것은 지웁니다.
import type { Lang } from './api';

export const UPDATES: { version: string; notes: Record<Lang, string[]> }[] = [
  {
    version: '0.22.0',
    notes: {
      en: ['Added a setting to mute or unmute agent tabs (Settings > Window).', 'Right-click a page to turn sound on or off for that tab only.', 'You can now see what changed in each version here.'],
      ko: ['에이전트 탭 음소거를 끄고 켜는 설정을 추가했습니다(설정 > 창).', '페이지에서 우클릭해 그 탭만 소리를 켜거나 끌 수 있습니다.', '버전마다 바뀐 내용을 여기에서 볼 수 있습니다.'],
      ja: ['エージェントタブのミュートを切り替える設定を追加しました(設定 > ウィンドウ)。', 'ページを右クリックして、そのタブだけ音をオン/オフできます。', 'バージョンごとの変更点をここで確認できます。'],
      zh: ['新增代理标签页静音开关（设置 > 窗口）。', '右键点击页面，可只打开或关闭该标签页的声音。', '现在可以在这里查看每个版本的更新内容。'],
    },
  },
  {
    version: '0.21.0',
    notes: {
      en: ['The skill file of each connected agent now updates itself.'],
      ko: ['연결된 에이전트의 스킬 파일이 자동으로 최신 내용으로 바뀝니다.'],
      ja: ['接続済みエージェントのスキルファイルが自動で更新されます。'],
      zh: ['已连接代理的技能文件现在会自动更新。'],
    },
  },
  {
    version: '0.20.9',
    notes: {
      en: ['Added ✕ to the status pill to disconnect Nabitab from a window without closing it.', 'Right-click > Send to Nabitab agent reconnects that window.'],
      ko: ['창을 닫지 않고 Nabitab 연결만 끊는 ✕ 버튼을 상태 표시에 추가했습니다.', '우클릭 > Nabitab 에이전트에게 전달하기로 그 창을 다시 연결합니다.'],
      ja: ['ウィンドウを閉じずに Nabitab の接続だけを切る ✕ ボタンをステータス表示に追加しました。', '右クリック > Nabitab エージェントに送る で、そのウィンドウを再接続できます。'],
      zh: ['状态栏新增 ✕ 按钮，可在不关闭窗口的情况下断开 Nabitab。', '右键 > 发送给 Nabitab 代理，可重新连接该窗口。'],
    },
  },
];
