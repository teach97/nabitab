// README 맨 위 배너 시안(banner.html)을 만듭니다. 시안은 A·B·C 세 가지이며, 주소 끝의 #a·#b·#c로 하나만 볼 수 있습니다.
// README에 쓰는 것은 시안 C입니다. 사용법: node assets/banner/make.mjs 로 banner.html을 만든 뒤, 크롬 headless로 banner.html#c를 1920x960으로 찍어 assets/banner.png에 저장합니다(HANDOFF.md 참고).
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const lobe = join(here, '../../ui/node_modules/@lobehub/icons-static-svg/icons');
const svg = (name) => readFileSync(join(lobe, `${name}.svg`), 'utf8').replace(/<title>[\s\S]*?<\/title>/g, '');
const icon = `data:image/png;base64,${readFileSync(join(here, '../icon/icon-512.png')).toString('base64')}`;
const agents = ['claudecode', 'codex', 'geminicli', 'antigravity', 'cursor', 'opencode'].map((n) => `<span class="logo">${svg(n)}</span>`).join('');
const tagline = 'Let your AI agents use the Chrome you\'re already signed in to.';

writeFileSync(join(here, 'banner.html'), `<!doctype html><html><head><meta charset="utf-8">
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable.min.css">
<link href="https://fonts.googleapis.com/css2?family=Bitcount+Single:wght@400&display=swap" rel="stylesheet">
<style>
*{margin:0;box-sizing:border-box}
body{width:1920px;font-family:'Pretendard Variable',sans-serif}
section{width:1920px;height:960px;position:relative;overflow:hidden}
.logo{display:inline-flex;width:44px;height:44px}.logo svg{width:100%;height:100%}

/* A: 어두운 바탕 + 아이콘을 글자로 다시 그린 거대한 ASCII 나비 */
.a{background:#04060b;color:#fff}
.a canvas{position:absolute;right:-40px;top:-10px}
.a .l{position:absolute;left:110px;top:0;bottom:0;display:flex;flex-direction:column;justify-content:center;gap:34px;width:860px}
.a .brand{display:flex;align-items:center;gap:22px;font-size:58px;font-weight:700;letter-spacing:-.03em}
.a .brand img{width:84px;height:84px;border-radius:20px}
.a h1{text-wrap:balance;font-size:76px;line-height:1.1;letter-spacing:-.035em;font-weight:700}
.a .agents{display:flex;gap:26px;align-items:center;color:#7d8799;font-size:24px}
.a .agents .logo{color:#c9d3e6}

/* B: 밝은 바탕 + 에이전트 창(파란 테두리 빛과 상태 표시) */
.b{background:#f3f4f7;color:#0d1220}
.b .l{position:absolute;left:110px;top:0;bottom:0;display:flex;flex-direction:column;justify-content:center;gap:30px;width:720px}
.b .brand{display:flex;align-items:center;gap:22px;font-size:58px;font-weight:700;letter-spacing:-.03em}
.b .brand img{width:84px;height:84px;border-radius:20px}
.b h1{text-wrap:balance;font-size:64px;line-height:1.12;letter-spacing:-.035em;font-weight:700}
.b .agents{display:flex;gap:24px;align-items:center;color:#6b7280;font-size:24px}
.b .agents .logo{color:#1f2937}
.win{position:absolute;left:900px;top:150px;width:1120px;height:700px;border-radius:22px;background:#fff;box-shadow:0 40px 90px rgba(20,30,60,.16),0 0 0 1px rgba(0,0,0,.06);overflow:hidden}
.win .bar{height:64px;background:#e9ebf0;display:flex;align-items:flex-end;padding:0 18px;gap:6px}
.win .tab{height:46px;padding:0 22px;border-radius:12px 12px 0 0;display:flex;align-items:center;gap:12px;font-size:20px;color:#4b5563}
.win .tab.on{background:#fff;color:#0d1220;font-weight:600}
.win .tab img{width:24px;height:24px;border-radius:6px}
.win .body{position:absolute;inset:64px 0 0;box-shadow:inset 0 0 0 3px #2f7cf6,inset 0 0 60px rgba(47,124,246,.45)}
.win .ln{position:absolute;left:70px;height:20px;border-radius:10px;background:#eceef3}
.pill{position:absolute;left:330px;bottom:70px;display:flex;align-items:center;gap:16px;padding:12px 14px 12px 22px;border-radius:999px;background:rgba(14,20,36,.88);color:#fff;font-size:22px;font-weight:600;box-shadow:0 0 0 2px rgba(47,124,246,.7),0 0 30px rgba(47,124,246,.6)}
.pill img{width:30px;height:30px;border-radius:7px}
.pill b{background:#ef4444;padding:8px 18px;border-radius:999px;font-size:19px;box-shadow:0 0 16px rgba(239,68,68,.6)}
.cur{position:absolute;left:640px;top:300px;width:44px;filter:drop-shadow(0 6px 10px rgba(47,124,246,.45))}

/* C: 짙은 남색 점 격자 + 픽셀 글꼴 워드마크 */
.c{background:#0a1433;color:#fff;background-image:radial-gradient(rgba(120,160,255,.22) 1.6px,transparent 1.8px);background-size:28px 28px}
.c:before{content:'';position:absolute;inset:0;background:radial-gradient(ellipse 900px 520px at 50% 46%,rgba(47,124,246,.35),transparent 70%)}
.c .m{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:26px;text-align:center}
.c img{width:150px;height:150px;border-radius:34px;box-shadow:0 0 0 1px rgba(255,255,255,.15),0 0 60px rgba(47,124,246,.55)}
.c .word{font:400 210px/1 'Bitcount Single',monospace;letter-spacing:.02em;text-shadow:0 0 40px rgba(90,160,255,.55)}
.c p{font-size:38px;color:#b9c6e6;font-weight:500;letter-spacing:-.01em}
.c .agents{display:flex;gap:34px;align-items:center;margin-top:30px;color:#7f8db3;font-size:22px}
.c .agents .logo{color:#dfe7ff;opacity:.85}
</style></head><body>

<section class="a" id="a">
  <canvas id="ascii" width="1080" height="980"></canvas>
  <div class="l">
    <div class="brand"><img src="${icon}" alt="">nabitab</div>
    <h1>${tagline}</h1>
    <div class="agents">Works with ${agents}</div>
  </div>
</section>

<section class="b" id="b">
  <div class="l">
    <div class="brand"><img src="${icon}" alt="">nabitab</div>
    <h1>${tagline}</h1>
    <div class="agents">Works with ${agents}</div>
  </div>
  <div class="win">
    <div class="bar"><div class="tab">Your tabs</div><div class="tab on"><img src="${icon}" alt="">Agent window</div></div>
    <div class="body">
      <div class="ln" style="top:70px;width:420px;height:34px;background:#dfe3ea"></div>
      <div class="ln" style="top:140px;width:760px"></div><div class="ln" style="top:180px;width:700px"></div><div class="ln" style="top:220px;width:540px"></div>
      <div class="ln" style="top:290px;width:300px;height:56px;border-radius:12px;background:#2f7cf6;opacity:.9"></div>
      <div class="ln" style="top:390px;width:760px"></div><div class="ln" style="top:430px;width:620px"></div>
      <svg class="cur" viewBox="0 0 24 24"><path d="M4 2l15 11-6.5 1.2L16 21l-3 1.4-3.4-6.8L4 20z" fill="#2f7cf6" stroke="#fff" stroke-width="1.4" stroke-linejoin="round"/></svg>
      <div class="pill"><img src="${icon}" alt="">Nabitab agent in use<b>Stop</b></div>
    </div>
  </div>
</section>

<section class="c" id="c">
  <div class="m">
    <img src="${icon}" alt="">
    <div class="word">nabitab</div>
    <p>Let your AI agents use the Chrome you're already signed in to.</p>
    <div class="agents">Works with ${agents}</div>
  </div>
</section>

<script>
// 주소에 #a·#b·#c가 있으면 그 시안만 보여 줍니다.
const only = location.hash.slice(1);
if (only) document.querySelectorAll('section').forEach((s) => { if (s.id !== only) s.remove(); });
// 시안 A: 아이콘 밝기를 글자로 바꿔 큰 나비를 그립니다.
const cv = document.getElementById('ascii');
if (cv) {
  const img = new Image();
  img.onload = () => {
    const cols = 96, rows = 64, src = document.createElement('canvas');
    src.width = cols; src.height = rows;
    const s = src.getContext('2d'); s.drawImage(img, 40, 40, 432, 432, 0, 0, cols, rows);
    const px = s.getImageData(0, 0, cols, rows).data, g = cv.getContext('2d');
    const ramp = ' .:-=+*#%@', cw = cv.width / cols, ch = cv.height / rows;
    g.font = 'bold 15px Consolas, monospace'; g.textBaseline = 'top';
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const i = (y * cols + x) * 4, v = (px[i] + px[i + 1] + px[i + 2]) / 765;
      if (v < 0.12) continue;
      const c = ramp[Math.min(ramp.length - 1, Math.floor(v * ramp.length))];
      g.shadowColor = 'rgba(80,160,255,' + v + ')'; g.shadowBlur = 10 * v;
      g.fillStyle = 'rgba(' + Math.round(150 + 105 * v) + ',' + Math.round(200 + 55 * v) + ',255,' + Math.min(1, v * 1.3) + ')';
      g.fillText(c, x * cw, y * ch);
    }
  };
  img.src = '${icon}';
}
</script>
</body></html>`);
console.log('banner.html');
