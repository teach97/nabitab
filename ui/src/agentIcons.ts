// 설정 > 에이전트 카드의 에이전트 로고입니다.
// 출처: Lobe Icons(@lobehub/icons-static-svg, MIT), VS Code는 Microsoft codicons(@vscode/codicons, CC BY 4.0).
import claudeCode from '@lobehub/icons-static-svg/icons/claudecode-color.svg?raw';
import claude from '@lobehub/icons-static-svg/icons/claude-color.svg?raw';
import codex from '@lobehub/icons-static-svg/icons/codex-color.svg?raw';
import cursor from '@lobehub/icons-static-svg/icons/cursor.svg?raw';
import geminiCli from '@lobehub/icons-static-svg/icons/geminicli-color.svg?raw';
import antigravity from '@lobehub/icons-static-svg/icons/antigravity-color.svg?raw';
import opencode from '@lobehub/icons-static-svg/icons/opencode.svg?raw';
import vscode from '@vscode/codicons/src/icons/vscode.svg?raw';

// SVG 안의 <title>은 마우스를 올리면 툴팁으로 떠서 뺍니다(카드에 이름이 이미 있습니다).
const clean = (svg: string) => svg.replace(/<title>[\s\S]*?<\/title>/g, '');

export const AGENT_ICONS: Record<string, string> = Object.fromEntries(
  Object.entries({ 'claude-code': claudeCode, 'claude-desktop': claude, codex, cursor, vscode, gemini: geminiCli, antigravity, opencode }).map(([k, v]) => [k, clean(v)]),
);
