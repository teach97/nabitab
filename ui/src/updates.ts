// 설정 > 일반의 '업데이트 내용'에 보여 줄 최근 버전의 바뀐 점입니다. 릴리스할 때 맨 위에 새 버전을 넣고 오래된 것은 지웁니다.
import type { Lang } from './api';

export const UPDATES: { version: string; notes: Record<Lang, string[]> }[] = [
  {
    version: '0.22.1',
    notes: {
      en: ['Fixed the status pill turning into a white box after a graphics driver reset or on pages with heavy 3D graphics.'],
      ko: ['그래픽 드라이버가 재설정되거나 3D 그래픽을 많이 쓰는 페이지에서 상태 표시가 흰 상자로 깨지던 문제를 고쳤습니다.'],
      ja: ['グラフィックドライバーのリセット後や 3D グラフィックスを多用するページで、ステータス表示が白い箱になる問題を修正しました。'],
      zh: ['修复了显卡驱动重置后，或在大量使用 3D 图形的页面上，状态栏变成白色方块的问题。'],
    },
  },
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
];
