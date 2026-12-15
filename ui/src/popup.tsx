// 툴바 팝업입니다. 페이지 위에 패널을 띄울 수 없는 탭(chrome:// 페이지, 에이전트 창 등)에서만 열립니다.
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './theme.css';
import './popup.css';
import { PopupView } from './PopupView';

createRoot(document.getElementById('root')!).render(<StrictMode><PopupView onClose={() => window.close()} /></StrictMode>);
