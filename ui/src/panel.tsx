// 툴바 아이콘을 누르면 지금 보는 페이지 위에 띄우는 패널입니다(background.js가 이 파일을 그 탭에 넣습니다).
// 사이트의 스타일과 섞이지 않도록 닫힌 Shadow DOM 안에 그리고, 뒤의 페이지가 흐리게 비치는 유리 패널로 보입니다.
// 같은 탭에서 아이콘을 다시 누르면 닫힙니다. 바깥을 누르거나 Esc를 눌러도 닫힙니다.
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import baseCss from './base.css?inline';
import popupCss from './popup.css?inline';
import counterCss from './reactbits/Counter.css?inline';
import sectionsCss from './sections.css?inline';
import spotlightCss from './reactbits/SpotlightCard.css?inline';
import panelCss from './panel.css?inline';
import bitcountUrl from '@fontsource/bitcount-single/files/bitcount-single-latin-400-normal.woff2';
import { PopupView } from './PopupView';

declare global {
  interface Window { __nabitabPanel?: { close: () => void } }
}

function open() {
  // 숫자 글꼴은 작아서 패널 안에 넣어 둡니다. 본문은 사용자 PC의 글꼴(Pretendard가 없으면 맑은 고딕 등)을 씁니다.
  if (![...document.fonts].some((f) => f.family === 'Bitcount Single')) {
    const face = new FontFace('Bitcount Single', `url(${bitcountUrl})`);
    face.load().then((f) => document.fonts.add(f), () => {});
  }
  // 확장을 다시 불러오기 전에 열어 둔 패널이 남아 있으면 지웁니다(예전 스크립트는 더 이상 닫을 수 없습니다).
  for (const old of document.querySelectorAll('nabitab-panel')) old.remove();
  const host = document.createElement('nabitab-panel');
  host.setAttribute('style', 'all: initial !important; position: fixed !important; top: 12px !important; right: 12px !important; z-index: 2147483647 !important; width: 360px !important; display: block !important;');
  const shadow = host.attachShadow({ mode: 'closed' });
  const style = document.createElement('style');
  style.textContent = [baseCss, counterCss, spotlightCss, sectionsCss, popupCss, panelCss].join('\n');
  const mount = document.createElement('div');
  mount.className = 'nb-root';
  const grip = document.createElement('div');
  grip.className = 'nb-resize';
  grip.setAttribute('role', 'separator');
  grip.title = 'Drag to resize · double-click to reset';
  shadow.append(style, mount, grip);
  resizable(host, mount, grip);
  document.documentElement.append(host);
  const root = createRoot(mount);

  const onDown = (e: PointerEvent) => { if (!e.composedPath().includes(host)) close(); };
  const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
  let closing = false;
  function close() {
    if (closing) return;
    closing = true;
    removeEventListener('pointerdown', onDown, true);
    removeEventListener('keydown', onKey, true);
    delete window.__nabitabPanel;
    const done = () => { root.unmount(); host.remove(); };
    // 닫힐 때는 열릴 때의 반대로 오른쪽 위로 작아지며 사라집니다.
    const stage = mount.querySelector('.stage');
    if (!stage || matchMedia('(prefers-reduced-motion: reduce)').matches) return done();
    stage.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-8px) scale(.96)' }], { duration: 140, easing: 'ease-in', fill: 'forwards' }).finished.then(done, done);
  }
  addEventListener('pointerdown', onDown, true);
  addEventListener('keydown', onKey, true);
  window.__nabitabPanel = { close };
  root.render(<StrictMode><PopupView panel onClose={close} /></StrictMode>);
}

// 크기 조절: 패널은 오른쪽 위에 붙어 있으므로 왼쪽으로 끌면 넓어지고 아래로 끌면 최대 높이가 늘어납니다.
// 정한 크기는 chrome.storage.local(panelSize)에 남겨 다음에 열 때도 씁니다.
const MIN_W = 320, MAX_W = 720, MIN_H = 260;
function resizable(host: HTMLElement, mount: HTMLElement, grip: HTMLElement) {
  const apply = (w?: number, h?: number) => {
    const width = w ? Math.round(Math.min(Math.max(w, MIN_W), MAX_W, innerWidth - 24)) : 360;
    host.style.setProperty('width', width + 'px', 'important');
    mount.style.setProperty('--nb-w', width + 'px');
    if (h) mount.style.setProperty('--nb-maxh', Math.round(Math.max(h, MIN_H)) + 'px');
    else mount.style.removeProperty('--nb-maxh');
  };
  chrome.storage?.local.get('panelSize').then((r) => { const s = r.panelSize as { w?: number; h?: number } | undefined; if (s) apply(s.w, s.h); }, () => {});
  grip.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    const glass = mount.querySelector<HTMLElement>('.glass');
    const x0 = e.clientX, y0 = e.clientY, w0 = host.getBoundingClientRect().width, h0 = glass?.getBoundingClientRect().height || 400;
    let w = w0, h = h0;
    grip.setPointerCapture(e.pointerId);
    grip.classList.add('on');
    mount.classList.add('resizing');
    const move = (m: PointerEvent) => { w = w0 + (x0 - m.clientX); h = h0 + (m.clientY - y0); apply(w, h); };
    const up = () => {
      grip.removeEventListener('pointermove', move);
      grip.classList.remove('on');
      mount.classList.remove('resizing');
      chrome.storage?.local.set({ panelSize: { w: Math.round(w), h: Math.round(h) } }).catch(() => {});
    };
    grip.addEventListener('pointermove', move);
    grip.addEventListener('pointerup', up, { once: true });
    grip.addEventListener('pointercancel', up, { once: true });
  });
  grip.addEventListener('dblclick', () => { apply(); chrome.storage?.local.remove('panelSize').catch(() => {}); });
}

if (window.__nabitabPanel) window.__nabitabPanel.close();
else open();
