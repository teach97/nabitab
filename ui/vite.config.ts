// 확장 팝업과 설정 페이지를 extension/ui로 빌드합니다. 크롬이 압축해제 확장으로 그 폴더를 읽습니다.
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';

export default defineConfig({
  plugins: [react()],
  base: './',
  build: {
    outDir: resolve(__dirname, '../extension/ui'),
    emptyOutDir: true,
    rollupOptions: { input: { popup: resolve(__dirname, 'popup.html'), options: resolve(__dirname, 'options.html'), sidepanel: resolve(__dirname, 'sidepanel.html') } },
  },
});
