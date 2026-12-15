// 페이지 위 패널(panel.js)을 한 파일짜리 스크립트로 빌드합니다. 탭에 넣는 스크립트는 모듈을 쓸 수 없고,
// 사이트가 확장 파일을 읽을 수 없으므로(web_accessible_resources를 두지 않음) 글꼴·아이콘을 파일 안에 넣습니다.
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';

// 컴포넌트가 불러오는 CSS 파일은 패널에서 쓰지 않으므로(Shadow DOM에 문자열로 넣음) 내보내지 않습니다.
const dropCss: Plugin = {
  name: 'drop-css',
  enforce: 'post',
  generateBundle(_, bundle) { for (const k of Object.keys(bundle)) if (k.endsWith('.css')) delete bundle[k]; },
};

export default defineConfig({
  plugins: [react(), dropCss],
  define: { 'process.env.NODE_ENV': '"production"' },
  build: {
    outDir: resolve(import.meta.dirname, '../extension/ui'),
    emptyOutDir: false,
    assetsInlineLimit: 200_000,
    lib: { entry: resolve(import.meta.dirname, 'src/panel.tsx'), formats: ['iife'], name: 'NabitabPanel', fileName: () => 'panel.js' },
  },
});
