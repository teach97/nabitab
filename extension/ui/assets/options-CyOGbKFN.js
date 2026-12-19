import{n as e}from"./rolldown-runtime-Dl_DZoUm.js";import{St as t,a as n,c as r,i,l as a,s as o,u as s,wt as c,xt as l}from"./nav-CCTsApKC.js";import{i as u,n as d,r as f,t as p}from"./sections-CJhpe1kI.js";var m=e(c(),1),h=t(),g=l(),_={wrapper:{display:`inline-block`,whiteSpace:`pre-wrap`},srOnly:{position:`absolute`,width:`1px`,height:`1px`,padding:0,margin:`-1px`,overflow:`hidden`,clip:`rect(0,0,0,0)`,whiteSpace:`nowrap`,border:0},word:{whiteSpace:`nowrap`},cell:{position:`relative`,display:`inline-block`},ghost:{visibility:`hidden`},glyph:{position:`absolute`,top:0,left:`50%`,transform:`translateX(-50%)`}},v=.16,ee=6,y=`color 0.7s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.6s cubic-bezier(0.22, 1, 0.36, 1)`,b=typeof window<`u`?m.useLayoutEffect:m.useEffect,x=e=>/\s/.test(e),S=()=>typeof window<`u`&&(window.matchMedia?.(`(prefers-reduced-motion: reduce)`).matches??!1),C=new Map,w=null,T=e=>{let t=window.getComputedStyle(e);return{font:`${t.fontStyle} ${t.fontWeight} ${t.fontSize} ${t.fontFamily}`,spacing:parseFloat(t.letterSpacing)||0}},E=(e,t)=>{let n=C.get(e);n||(n=new Map,C.set(e,n));let r=n.get(t);if(r===void 0){if(w||=document.createElement(`canvas`).getContext(`2d`),!w)return 0;w.font=e,r=w.measureText(t).width,n.set(t,r)}return r},te=(e,t)=>[{transform:`perspective(4em) translateZ(-0.42em) rotateX(${e}deg) translateZ(0.42em)`,opacity:t},{transform:`perspective(4em) translateZ(-0.42em) rotateX(0deg) translateZ(0.42em)`,opacity:1}];function D({text:e,speed:t=50,maxIterations:n=10,sequential:r=!1,revealDirection:i=`start`,useOriginalCharsOnly:a=!1,characters:o=`ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz!@#$%^&*()_+`,className:c=``,parentClassName:l=``,encryptedClassName:u=``,animateOn:d=`hover`,clickMode:f=`once`,effect:p=`scramble`,scrambleColor:h=``,loop:w=!1,loopDelay:D=2e3,hoverRadius:ne=0,...re}){let O=(0,m.useMemo)(()=>Array.from(String(e??``)),[e]),k=(0,m.useMemo)(()=>{let e=O.filter(e=>!x(e)),t=a?Array.from(new Set(e)):Array.from(o);return t.length?t:e},[a,O,o]),ie=d===`click`||d===`view`||d===`inViewHover`,ae=d===`hover`||d===`inViewHover`,oe=ae&&ne>0,A=Math.max(16,t),[j,M]=(0,m.useState)(()=>{let e=O.map(e=>!ie||x(e));return{shown:O.map((t,n)=>e[n]?t:k[((t.codePointAt(0)??0)+n*7)%k.length]),revealed:e,tint:e.map(e=>+!e),dim:e.map(e=>e?1:v),squeeze:e.map(()=>1)}}),N=(0,m.useRef)(null),P=(0,m.useRef)([]),F=(0,m.useRef)([]),I=(0,m.useRef)(j.revealed),L=(0,m.useRef)([]),R=(0,m.useRef)(!1),z=(0,m.useRef)(null),B=(0,m.useRef)(null),V=(0,m.useRef)(void 0),H=(0,m.useRef)(void 0),U=(0,m.useRef)(null),se=(0,m.useRef)(!0),W=(0,m.useRef)(!ie),G=(0,m.useRef)(!1),K=(0,m.useRef)(j),q=(0,m.useRef)(null),J=(0,m.useRef)(null),Y=()=>{let e=[];if(O.forEach((t,n)=>{x(t)||e.push(n)}),i===`end`)return e.reverse();if(i===`center`){let t=Math.floor(O.length/2);return e.sort((e,n)=>Math.abs(e-t)-Math.abs(n-t))}if(i===`random`)for(let t=e.length-1;t>0;t--){let n=Math.floor(Math.random()*(t+1));[e[t],e[n]]=[e[n],e[t]]}return e},ce=(e,t)=>{let n=N.current;!J.current&&n&&(J.current=T(n));let r=J.current;if(!r)return 1;let i=E(r.font,O[e]??t)+r.spacing,a=E(r.font,t)+r.spacing;return a>i+.01?Math.round(Math.max(.05,i/a)*1e3)/1e3:1},X=()=>{let e=I.current,t=L.current,i=B.current,a=i?.forward&&r?new Map(i.queue.map((e,t)=>[e,t])):null,o=i?.forward&&!r?Math.min(1,i.iteration/Math.max(1,n)):0,s={shown:[],revealed:[],tint:[],dim:[],squeeze:[]};O.forEach((n,r)=>{let i=x(n),c=i?0:t[r]||0,l=!i&&!e[r],u=l||c>0&&Math.random()<c*2,d=u?k[Math.floor(Math.random()*k.length)]:n;if(s.revealed.push(!u),s.shown.push(d),s.squeeze.push(u?ce(r,d):1),!u)s.tint.push(0),s.dim.push(1);else if(l){let e=a?.get(r),t=e===void 0?o:Math.max(0,1-e/ee);s.tint.push(1),s.dim.push(v+.45999999999999996*t)}else{let e=Math.min(1,c*1.5);s.tint.push(e),s.dim.push(1-.84*e)}}),M(s)},le=()=>{M(e=>({...e,squeeze:e.shown.map((t,n)=>e.revealed[n]?1:ce(n,t))}))},ue=()=>{clearInterval(V.current),V.current=void 0},de=()=>{V.current||=setInterval(()=>q.current?.tick(),A)},Z=()=>{B.current=null,clearTimeout(H.current),H.current=void 0,U.current=null},fe=(e,t)=>{clearTimeout(H.current),H.current=setTimeout(()=>{H.current=void 0,se.current?e():U.current=e},t)},Q=(e,{from:t,cycle:n=!1,lead:i=0}={})=>{if(Z(),W.current=e,t&&(I.current=t),S()){I.current=O.map(t=>e||x(t)),X();return}let a=I.current,o=e?Y():Y().reverse(),s=r?o.filter(t=>a[t]!==e):[];B.current={forward:e,cycle:n,iteration:0,queue:[...Array(i).fill(null),...s]},X(),de()},pe=e=>{w&&(e.forward?fe(()=>q.current?.startRun(!1,{cycle:!0}),Math.max(0,D)):e.cycle&&Q(!0,{cycle:!0,lead:r?Math.max(2,Math.round(320/A)):0}))},me=()=>{let e=L.current,t=z.current,r=t&&N.current?N.current.getBoundingClientRect():null,i=1/Math.max(1,n),a=!1;O.forEach((n,o)=>{if(x(n))return;let s=0,c=F.current[o];if(r&&c&&t){let e=Math.hypot(r.left+c.x-t.x,r.top+c.y-t.y)/Math.max(1,ne);e<1&&(s=1-e*e*(3-2*e))}let l=Math.max((e[o]||0)-i,s);e[o]=l>.001?l:0,e[o]>0&&(a=!0)}),R.current=a},he=()=>{let e=B.current;if(e){e.iteration+=1;let t=I.current,i;if(r){let n=e.queue.shift();n!=null&&(t=t.slice(),t[n]=e.forward),i=e.queue.length===0}else if(e.forward)i=e.iteration>=n,i&&(t=O.map(()=>!0));else{let r=[];t.forEach((e,t)=>{e&&!x(O[t])&&r.push(t)});let a=Math.max(1,Math.ceil(O.filter(e=>!x(e)).length/Math.max(1,n)));t=t.slice();for(let e=0;e<a&&r.length;e++)t[r.splice(Math.floor(Math.random()*r.length),1)[0]]=!1;i=r.length===0||e.iteration>=n,i&&(t=O.map(e=>x(e)))}I.current=t,i&&(B.current=null,pe(e))}oe?me():R.current=!1,X(),!B.current&&!R.current&&ue()},$=()=>{let e=N.current;if(!e)return;let t=e.getBoundingClientRect();F.current=O.map((e,n)=>{let r=P.current[n];if(x(e)||!r)return null;let i=r.getBoundingClientRect();return{x:i.left-t.left+i.width/2,y:i.top-t.top+i.height/2}})};b(()=>{q.current={tick:he,paint:X,startRun:Q,stopRun:Z,ensureTicker:de,refit:le}}),b(()=>{let e=q.current;if(!e)return;e.stopRun(),G.current=!1;let t=d===`click`||(d===`view`||d===`inViewHover`)&&!S();W.current=!t,I.current=O.map(e=>!t||x(e)),L.current=O.map(()=>0),z.current=null,e.paint()},[d,O]),(0,m.useEffect)(()=>()=>{clearInterval(V.current),clearTimeout(H.current)},[]),(0,m.useEffect)(()=>{let e=N.current;if(!e||typeof ResizeObserver>`u`)return;let t=new ResizeObserver(()=>{let t=T(e);C.delete(t.font),J.current=t,q.current?.refit()});return t.observe(e),()=>t.disconnect()},[]),(0,m.useEffect)(()=>{V.current&&(clearInterval(V.current),V.current=void 0,q.current?.ensureTicker())},[A]),(0,m.useEffect)(()=>{w||(clearTimeout(H.current),H.current=void 0,U.current=null)},[w]),(0,m.useEffect)(()=>{let e=d===`view`||d===`inViewHover`;if(!e&&!w)return;let t=N.current;if(!t||typeof IntersectionObserver>`u`)return;let n=new IntersectionObserver(t=>{let r=t.some(e=>e.isIntersecting);if(se.current=r,!r)return;e&&!G.current&&(G.current=!0,q.current?.startRun(!0));let i=U.current;U.current=null,i?.(),w||n.disconnect()},{threshold:.1});return n.observe(t),()=>{n.disconnect(),se.current=!0}},[d,w,O]),b(()=>{let e=K.current;K.current=j,p!==`flip`||e.shown===j.shown||S()||j.revealed.forEach((t,n)=>{let r=P.current[n];r&&typeof r.animate==`function`&&!x(O[n]??` `)&&(t?e.revealed[n]===!1&&r.animate(te(90,0),{duration:Math.min(Math.max(A*7,360),760),easing:`cubic-bezier(0.34, 1.45, 0.64, 1)`}):r.animate(te(58+Math.random()*26,.3),{duration:Math.min(A*.92,240),easing:`cubic-bezier(0.3, 0.7, 0.4, 1)`}))})},[j,p,O,A]);let ge=e=>{S()||(z.current||$(),z.current={x:e.clientX,y:e.clientY},de())},_e=e=>{oe?ge(e):B.current||Q(!0,{from:O.map(e=>x(e))})},ve=e=>{oe&&ge(e)},ye=()=>{oe?z.current=null:(Z(),W.current=!0,I.current=O.map(()=>!0),X(),w&&d===`inViewHover`&&fe(()=>q.current?.startRun(!1,{cycle:!0}),Math.max(0,D)))},be=()=>{f===`toggle`?Q(!W.current):W.current||Q(!0)},xe=(0,m.useMemo)(()=>{let e=[],t=null;return O.forEach((n,r)=>{x(n)?(e.push(n),t=null):(t||(t={key:r,letters:[]},e.push(t)),t.letters.push(r))}),e},[O]),Se=!!h,Ce=p===`fade`,we=p===`flip`,Te=Se||Ce,Ee=e=>{let t=j.squeeze[e]??1;return t<1?{..._.glyph,transform:`translateX(-50%) scaleX(${t})`}:_.glyph},De=(e,t)=>{let n=t&&!we?{}:{..._.cell};if(Te&&(n.transition=t?y:`color 0.12s linear, opacity ${A}ms linear`),Se&&!t){let t=Math.round((j.tint[e]??1)*100);n.color=t>=100?h:`color-mix(in srgb, ${h} ${t}%, currentColor)`}return Ce&&(n.opacity=t?1:j.dim[e]??v),n},Oe=ae?{onMouseEnter:_e,onMouseMove:ve,onMouseLeave:ye}:d===`click`?{onClick:be}:{};return(0,g.jsxs)(s.span,{className:l,ref:N,style:_.wrapper,...Oe,...re,children:[(0,g.jsx)(`span`,{style:_.srOnly,children:O.join(``)}),(0,g.jsx)(`span`,{"aria-hidden":`true`,children:xe.map(e=>typeof e==`string`?e:(0,g.jsx)(`span`,{style:_.word,children:e.letters.map(e=>{let t=O[e],n=j.revealed[e]??!0;return(0,g.jsx)(`span`,{ref:t=>{P.current[e]=t},className:n?c:u,style:De(e,n),children:n?t:(0,g.jsxs)(g.Fragment,{children:[(0,g.jsx)(`span`,{style:_.ghost,children:t}),(0,g.jsx)(`span`,{style:Ee(e),children:j.shown[e]??t})]})},e)})},e.key))})]})}var ne=8,re=4,O=24,k=1.2,ie=.7,ae=.015,oe=2.4,A=60,j=100,M=16,N=.78,P=[`#1e3fd8`,`#f6f8ff`,`#a5d8ff`,`#38bdf8`],F=` =+xX0S8#@`,I=`"Geist Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`,L={horizon:0,pinch:1,rise:2,eclipse:3},R={none:0,wave:1,burst:2},z=`#version 300 es
out vec2 vUv;
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  vUv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`,B=`
float hash12(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
`,V=`#version 300 es
precision highp float;
precision highp int;
uniform float uAspect;
uniform float uTime;
uniform int uShape;
uniform vec3 uRamp[8];
uniform int uCount;
uniform float uScale;
uniform float uSoftness;
uniform float uFlow;
uniform vec2 uSeed;
uniform vec4 uTrail[24];
uniform float uRadius;
uniform vec4 uClicks[4];
uniform int uClickEffect;
uniform float uIntro;
uniform float uFrame;
in vec2 vUv;
layout(location = 0) out vec4 outColor;
layout(location = 1) out vec4 outAux;
${B}
vec2 hash22(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.103, 0.0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.xx + q.yz) * q.zy) * 2.0 - 1.0;
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float a = dot(hash22(i), f);
  float b = dot(hash22(i + vec2(1.0, 0.0)), f - vec2(1.0, 0.0));
  float c = dot(hash22(i + vec2(0.0, 1.0)), f - vec2(0.0, 1.0));
  float d = dot(hash22(i + vec2(1.0, 1.0)), f - vec2(1.0, 1.0));
  return 0.5 + 0.5 * mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

vec3 labToRgb(vec3 lab) {
  float l = lab.x + 0.3963377774 * lab.y + 0.2158037573 * lab.z;
  float m = lab.x - 0.1055613458 * lab.y - 0.0638541728 * lab.z;
  float s = lab.x - 0.0894841775 * lab.y - 1.2914855480 * lab.z;
  l = l * l * l;
  m = m * m * m;
  s = s * s * s;
  return vec3(
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s
  );
}

vec3 encode(vec3 c) {
  c = clamp(c, 0.0, 1.0);
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}

vec3 horizon(vec2 p, float time, out float order) {
  float span = 0.5 * max(uAspect, 1.0);
  float x = p.x / span;
  float arch = -0.17 - 0.2 * x * x + 0.02 * sin(time * 0.6);
  float soft = mix(0.05, 0.22, uSoftness);
  float edge = p.y - arch;
  float rim = 0.38 * smoothstep(-soft, 0.42, edge);
  vec2 sun = vec2(0.08 * sin(time * 0.31) * span, 0.58);
  float spread = length((p - sun) / vec2(0.95 * span, 0.75));
  float sky = mix(0.55, 1.0, smoothstep(0.2, 0.95, spread));
  order = clamp(edge * 1.3, 0.0, 1.0);
  return vec3(rim, sky, smoothstep(0.18, 0.62, edge));
}

vec3 pinch(vec2 p, float time, out float order) {
  float span = 0.5 * max(uAspect, 0.75);
  float x = p.x / span;
  float sway = 0.02 * sin(x * 1.7 + time * 0.55);
  float breathe = 1.0 + 0.06 * sin(time * 0.8);
  float width = (0.13 + 0.22 * x * x) * breathe * mix(0.85, 1.2, uSoftness);
  float y = abs(p.y - sway) / width;
  float t = exp(-pow(y, 2.2)) * (0.42 + 0.58 * exp(-x * x * 1.8));
  order = clamp(abs(p.y - sway) * 2.4 + abs(x) * 0.3, 0.0, 1.0);
  return vec3(t, t, 0.0);
}

vec3 rise(vec2 p, float time, out float order) {
  float wide = max(uAspect, 0.9);
  vec2 center = vec2(0.05 * sin(time * 0.45) * wide, -0.7);
  vec2 radius = vec2(0.82 * wide, 0.64 * (1.0 + 0.04 * sin(time * 0.8)));
  float d = length((p - center) / radius);
  float soft = mix(0.6, 1.15, uSoftness);
  float t = clamp(pow(clamp(1.0 - d, 0.0, 1.0), soft) * 1.35, 0.0, 1.0);
  order = clamp((d - 0.2) * 1.3, 0.0, 1.0);
  return vec3(t, t, 0.0);
}

vec3 eclipse(vec2 p, float time, out float order) {
  float fit = min(1.0, uAspect * 1.25);
  float r = 0.23 * fit * (1.0 + 0.015 * sin(time * 0.9));
  float angle = atan(p.y, p.x);
  float rays = noise(vec2(cos(angle), sin(angle)) * 2.2 + time * 0.08) * 0.8 + 0.6;
  float d = length(p) - r;
  float reach = mix(0.07, 0.15, uSoftness) * rays * fit;
  float t = smoothstep(-0.006, 0.006 + 0.02 * uSoftness, d) * exp(-max(d, 0.0) / reach);
  order = clamp(d * 2.0, 0.0, 1.0);
  return vec3(t, t, 0.0);
}

vec4 tone(float t) {
  float x = smoothstep(0.3, 1.0, t) * float(uCount - 1);
  int index = int(floor(x));
  return vec4(mix(uRamp[index], uRamp[min(index + 1, uCount - 1)], fract(x)), smoothstep(0.0, 0.38, t));
}

void main() {
  vec2 p = (vUv - 0.5) * vec2(uAspect, 1.0);
  float time = uTime;
  vec2 q = p / uScale;
  vec2 warp = vec2(
    noise(q * 1.6 + uSeed + vec2(0.0, time * 0.3)),
    noise(q * 1.6 + uSeed.yx + vec2(4.3, -time * 0.24))
  ) - 0.5;
  q += warp * uFlow * (uShape == 3 ? 0.04 : 0.18);
  float order = 0.0;
  vec3 shape;
  if (uShape == 0) shape = horizon(q, time, order);
  else if (uShape == 1) shape = pinch(q, time, order);
  else if (uShape == 2) shape = rise(q, time, order);
  else shape = eclipse(q, time, order);

  float reveal = clamp((uIntro * 1.45 - order) / 0.45, 0.0, 1.0);
  reveal = reveal * reveal * (3.0 - 2.0 * reveal);

  float scramble = 0.0;
  for (int i = 0; i < 24; i++) {
    vec4 point = uTrail[i];
    if (point.z <= 0.0) continue;
    vec2 d = p - point.xy;
    scramble = max(scramble, point.z * exp(-dot(d, d) / (uRadius * uRadius)));
  }
  for (int i = 0; i < 4; i++) {
    vec4 c = uClicks[i];
    if (c.w <= 0.0) continue;
    float d = length(p - c.xy);
    if (uClickEffect == 1) {
      scramble = max(scramble, exp(-pow((d - c.z * 0.75) / 0.06, 2.0)) * c.w);
    } else if (uClickEffect == 2) {
      float size = 0.08 + 0.22 * (1.0 - exp(-c.z * 5.0));
      scramble = max(scramble, (1.0 - smoothstep(size * 0.6, size, d)) * c.w);
    }
  }
  vec2 t = clamp(shape.xy * mix(0.7, 1.0, reveal), 0.0, 1.0);
  vec4 mixed = mix(tone(t.x), tone(t.y), shape.z);
  vec3 color = encode(labToRgb(mixed.rgb));
  float alpha = mixed.a * reveal;
  float dither = (hash12(gl_FragCoord.xy + uFrame * 13.7) - 0.5) / 255.0;
  outColor = clamp(vec4(color * alpha + dither, alpha + dither), 0.0, 1.0);
  outAux = vec4(reveal, scramble, 0.0, 1.0);
}`,H=`
uniform sampler2D uField;
uniform sampler2D uAux;
uniform sampler2D uAtlas;
uniform vec2 uResolution;
uniform vec2 uCell;
uniform vec2 uOffset;
uniform vec2 uAtlasGrid;
uniform float uCount;
uniform float uDensity;
uniform float uOpacity;
uniform float uFlicker;
uniform float uDepth;
uniform float uGlyphTime;
uniform float uSeedValue;
uniform float uLight;
${B}
float sampleGlyph(float index, vec2 local, vec2 coord, float soft) {
  float column = mod(index, uAtlasGrid.x);
  float row = floor(index / uAtlasGrid.x);
  vec2 atlasUv = vec2((column + local.x) / uAtlasGrid.x, (row + 1.0 - local.y) / uAtlasGrid.y);
  vec2 continuous = coord / uAtlasGrid;
  float scale = exp2(soft);
  return textureGrad(uAtlas, atlasUv, dFdx(continuous) * scale, dFdy(continuous) * scale).a;
}

vec4 glyphAt(vec2 px) {
  vec2 coord = (px - uOffset) / uCell;
  vec2 cell = floor(coord);
  vec2 local = coord - cell;
  vec2 uv = clamp(((cell + 0.5) * uCell + uOffset) / uResolution, vec2(0.0), vec2(1.0));
  vec4 field = texture(uField, uv);
  vec4 aux = texture(uAux, uv);
  vec3 visible = uLight > 0.5 ? field.rgb + (1.0 - field.a) : field.rgb;
  float luma = dot(visible, vec3(0.2126, 0.7152, 0.0722));
  float value = uLight > 0.5 ? clamp((1.0 - luma) * 1.5, 0.0, 1.0) : luma;
  float pick = hash12(cell + uSeedValue * 7.31);
  float level = hash12(cell * 1.73 + 4.1 + uSeedValue);
  float tick = floor(uGlyphTime * 9.0 + level * 9.0);
  float wobble = (hash12(cell * 2.31 + tick * 17.7) - 0.5) * uFlicker * 0.4 + (level - 0.5) * 0.1;
  float tone = clamp(pow(value, 0.75) + wobble, 0.0, 1.0);
  float index = floor(tone * (uCount - 1.0) + 0.5);
  float decode = max(aux.g, 1.0 - aux.r);
  if (decode > 0.02) {
    float frame = floor(uGlyphTime * 20.0);
    if (hash12(cell * 3.7 + frame * 5.3) < decode * 1.25) index = 1.0 + floor(hash12(cell + frame * 1.37) * (uCount - 1.0));
  }
  float present = step(pick, uDensity * mix(1.0, 0.3 + tone * 1.1, 0.55));
  float cutoff = smoothstep(0.03, 0.1, value);
  float focus = step(hash12(cell * 0.71 + 9.2 + uSeedValue), uDepth);
  float coverage = sampleGlyph(index, local, coord, focus * 1.2);
  float alpha = uOpacity * present * cutoff * coverage * mix(1.0, 0.35 + 0.65 * level, 0.55) * (1.0 - focus * 0.5);
  if (uLight < 0.5) {
    vec3 light = field.rgb * 0.55 + vec3(0.03) * field.a;
    return vec4(light * alpha, 0.6 * field.a * alpha);
  }
  vec3 ink = visible * 0.8;
  return vec4(ink * alpha, alpha);
}
`,U=`#version 300 es
precision highp float;
uniform float uDownscale;
in vec2 vUv;
out vec4 outColor;
${H}
void main() {
  outColor = glyphAt(gl_FragCoord.xy * uDownscale);
}`,se=`#version 300 es
precision highp float;
uniform sampler2D uSource;
uniform vec2 uStep;
in vec2 vUv;
out vec4 outColor;
void main() {
  vec4 sum = texture(uSource, vUv) * 0.2270270270;
  sum += texture(uSource, vUv + uStep * 1.3846153846) * 0.3162162162;
  sum += texture(uSource, vUv - uStep * 1.3846153846) * 0.3162162162;
  sum += texture(uSource, vUv + uStep * 3.2307692308) * 0.0702702703;
  sum += texture(uSource, vUv - uStep * 3.2307692308) * 0.0702702703;
  outColor = sum;
}`,W=`#version 300 es
precision highp float;
uniform sampler2D uHalo;
uniform float uGlow;
uniform float uGradient;
uniform float uGrain;
uniform float uFrame;
in vec2 vUv;
out vec4 outColor;
${H}
void main() {
  vec4 base = texture(uField, vUv) * uGradient;
  vec4 glyph = glyphAt(gl_FragCoord.xy);
  vec4 halo = texture(uHalo, vUv) * uGlow;
  vec4 color;
  if (uLight < 0.5) {
    color = base + glyph + halo;
  } else {
    color = glyph + base * (1.0 - glyph.a);
    color += halo * 0.6 * (1.0 - color.a);
  }
  float grain = (hash12(gl_FragCoord.xy + uFrame * vec2(17.0, 59.0)) + hash12(gl_FragCoord.xy * 1.31 + uFrame * 7.0) - 1.0) * uGrain;
  float body = clamp(color.a, 0.0, 1.0);
  color.rgb += grain * (0.25 + body) * 0.5;
  color.a = clamp(color.a, 0.0, 1.0);
  color.rgb = clamp(color.rgb, 0.0, color.a);
  outColor = color;
}`,G=(e,t,n)=>Math.min(n,Math.max(t,e)),K=e=>e<=.04045?e/12.92:((e+.055)/1.055)**2.4,q=([e,t,n])=>{let r=K(e),i=K(t),a=K(n),o=Math.cbrt(.4122214708*r+.5363325363*i+.0514459929*a),s=Math.cbrt(.2119034982*r+.6806995451*i+.1073969566*a),c=Math.cbrt(.0883024619*r+.2817188376*i+.6299787005*a);return[.2104542553*o+.793617785*s-.0040720468*c,1.9779984951*o-2.428592205*s+.4505937099*c,.0259040371*o+.7827717662*s-.808675766*c]},J=(e,t,n)=>{let r=e.createShader(t);return r?(e.shaderSource(r,n),e.compileShader(r),r):null},Y=(e,t)=>{let n=J(e,e.VERTEX_SHADER,z),r=J(e,e.FRAGMENT_SHADER,t),i=e.createProgram();return!n||!r||!i?null:(e.attachShader(i,n),e.attachShader(i,r),e.linkProgram(i),e.deleteShader(n),e.deleteShader(r),{program:i,uniforms:{}})},ce=(e,t)=>{if(!e.getProgramParameter(t.program,e.LINK_STATUS))return!1;let n=e.getProgramParameter(t.program,e.ACTIVE_UNIFORMS);for(let r=0;r<n;r++){let n=e.getActiveUniform(t.program,r);if(!n)continue;let i=n.name.replace(/\[0\]$/,``);t.uniforms[i]=e.getUniformLocation(t.program,i)}return!0},X=(e,t)=>({textures:Array.from({length:t},()=>{let t=e.createTexture();return e.bindTexture(e.TEXTURE_2D,t),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MIN_FILTER,e.LINEAR),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MAG_FILTER,e.LINEAR),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_S,e.CLAMP_TO_EDGE),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_T,e.CLAMP_TO_EDGE),t}),framebuffer:e.createFramebuffer(),width:0,height:0}),le=(e,t,n,r)=>{(t.width!==n||t.height!==r)&&(t.width=n,t.height=r,e.bindFramebuffer(e.FRAMEBUFFER,t.framebuffer),t.textures.forEach((t,i)=>{e.bindTexture(e.TEXTURE_2D,t),e.texImage2D(e.TEXTURE_2D,0,e.RGBA8,n,r,0,e.RGBA,e.UNSIGNED_BYTE,null),e.framebufferTexture2D(e.FRAMEBUFFER,e.COLOR_ATTACHMENT0+i,e.TEXTURE_2D,t,0)}),e.bindFramebuffer(e.FRAMEBUFFER,null))},ue=(e,t,n)=>{let r=[...new Set([...t].filter(e=>e!==`
`&&e!==`\r`))];r.length||r.push(` `);let i=`300 ${Math.round(j*N)}px ${n}`,a=Math.min(M,r.length),o=Math.ceil(r.length/a),s=document.createElement(`canvas`);s.width=A*a,s.height=j*o;let c=s.getContext(`2d`);c&&(c.font=i,c.textAlign=`center`,c.textBaseline=`middle`,c.fillStyle=`#fff`,r.forEach((e,t)=>{let n=t%a,r=Math.floor(t/a);c.fillText(e,n*A+A/2,r*j+j/2+3)}));let l=e.createTexture();return e.bindTexture(e.TEXTURE_2D,l),e.pixelStorei(e.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!1),e.texImage2D(e.TEXTURE_2D,0,e.RGBA8,e.RGBA,e.UNSIGNED_BYTE,s),e.generateMipmap(e.TEXTURE_2D),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MIN_FILTER,e.LINEAR_MIPMAP_LINEAR),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MAG_FILTER,e.LINEAR),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_S,e.CLAMP_TO_EDGE),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_T,e.CLAMP_TO_EDGE),{texture:l,count:r.length,grid:[a,o]}},de=({colors:e=P,shape:t=`horizon`,characters:n=F,cellSize:r=18,density:i=.8,glyphOpacity:a=.85,glow:o=.2,depthOfField:s=0,flicker:c=.2,softness:l=.5,scale:u=1,flow:d=.5,speed:f=1,gradientOpacity:p=.9,grain:h=.08,variation:_=0,mouseInteraction:v=!0,scrambleRadius:ee=.1,clickEffect:y=`wave`,intro:b=!0,lightMode:x=!1,fontFamily:S=I,dpr:C,className:w=``,style:T,...E})=>{let te=(0,m.useRef)(null),D=(0,m.useRef)(null),M=(0,m.useRef)(null),N=(Array.isArray(e)&&e.length?e:P).slice(0,ne),z={colors:N.length>1?N:[N[0],N[0]],shape:L[t]??0,characters:n||F,cellSize:G(r,6,64),density:G(i,0,1),glyphOpacity:G(a,0,1),glow:G(o,0,2),depthOfField:G(s,0,1),flicker:G(c,0,1),softness:G(l,0,1),scale:G(u,.4,2.5),flow:G(d,0,2),speed:Math.max(0,f),gradientOpacity:G(p,0,1),grain:G(h,0,.4),variation:Math.max(0,_),mouseInteraction:v,scrambleRadius:G(ee,.02,.4),clickEffect:R[y]??1,intro:b,lightMode:x,fontFamily:S||I,dpr:C},B=(0,m.useRef)(z);return B.current=z,(0,m.useEffect)(()=>{let e=te.current,t=D.current,n=t?.getContext(`webgl2`,{alpha:!0,premultipliedAlpha:!0,antialias:!1,depth:!1,stencil:!1});if(!e||!t||!n)return;let r=n.getExtension(`KHR_parallel_shader_compile`),i=Y(n,V),a=Y(n,U),o=Y(n,se),s=Y(n,W);if(!i||!a||!o||!s)return;let c=[i,a,o,s];if(!r&&!c.every(e=>ce(n,e))){c.forEach(e=>n.deleteProgram(e.program));return}let l=n.createVertexArray(),u=X(n,2),d=X(n,1),f=X(n,1),p=document.createElement(`canvas`).getContext(`2d`,{willReadFrequently:!0}),m=new Map,h=e=>{let t=String(e),n=m.get(t);if(n)return n;let r=[0,0,0];if(p){p.clearRect(0,0,1,1),p.fillStyle=`#000000`,p.fillStyle=t,p.fillRect(0,0,1,1);let[e,n,i]=p.getImageData(0,0,1,1).data;r=[e/255,n/255,i/255]}return m.set(t,r),r},g=window.matchMedia?.(`(prefers-reduced-motion: reduce)`).matches??!1,_={width:1,height:1,ratio:1},v=new Float32Array(24),ee=new Float32Array(16),y=[],b=new Float32Array(96),x=[],S={x:0,y:0,inside:!1},C=null,w=``,T=``,E=0,ne=0,N=B.current.intro&&!g?0:1,P=0,F=0,I=0,L=0,R=!0,z=!1,H=!r,K=()=>!r||c.every(e=>n.getProgramParameter(e.program,r.COMPLETION_STATUS_KHR)),J=()=>{n.isContextLost()||(!H&&!K()?requestAnimationFrame(J):c.forEach(e=>n.deleteProgram(e.program)))},de=()=>{let e=B.current,t=`${e.fontFamily}|${e.characters}`;t===w&&C||(w=t,C&&n.deleteTexture(C.texture),C=ue(n,e.characters,e.fontFamily),document.fonts?.load?.(`300 64px ${e.fontFamily}`,e.characters).then(()=>{z||w!==t||(C&&n.deleteTexture(C.texture),C=ue(n,e.characters,e.fontFamily),Q())},()=>{}))},Z=()=>{let e=B.current,t=e.colors.join(`,`);t!==T&&(T=t,e.colors.forEach((e,t)=>v.set(q(h(e)),t*3)))},fe=(e,t,r)=>{if(!C)return;let i=B.current,a=e.uniforms,o=i.cellSize*_.ratio,s=A/j*o;n.activeTexture(n.TEXTURE0),n.bindTexture(n.TEXTURE_2D,u.textures[0]),n.uniform1i(a.uField,0),n.activeTexture(n.TEXTURE1),n.bindTexture(n.TEXTURE_2D,u.textures[1]),n.uniform1i(a.uAux,1),n.activeTexture(n.TEXTURE2),n.bindTexture(n.TEXTURE_2D,C.texture),n.uniform1i(a.uAtlas,2),n.uniform2f(a.uResolution,t,r),n.uniform2f(a.uCell,s,o),n.uniform2f(a.uOffset,(t-Math.ceil(t/s)*s)/2,(r-Math.ceil(r/o)*o)/2),n.uniform2f(a.uAtlasGrid,C.grid[0],C.grid[1]),n.uniform1f(a.uCount,C.count),n.uniform1f(a.uDensity,i.density),n.uniform1f(a.uOpacity,i.glyphOpacity),n.uniform1f(a.uFlicker,g?0:i.flicker),n.uniform1f(a.uDepth,i.depthOfField),n.uniform1f(a.uGlyphTime,ne),n.uniform1f(a.uSeedValue,i.variation),n.uniform1f(a.uLight,+!!i.lightMode)},Q=()=>{if(!H)return;let e=B.current,r=_.width/_.height;de(),Z(),n.bindVertexArray(l),n.disable(n.BLEND),n.bindFramebuffer(n.FRAMEBUFFER,u.framebuffer),n.drawBuffers([n.COLOR_ATTACHMENT0,n.COLOR_ATTACHMENT1]),n.viewport(0,0,u.width,u.height),n.useProgram(i.program);let c=i.uniforms;n.uniform1f(c.uAspect,r),n.uniform1f(c.uTime,E),n.uniform1i(c.uShape,e.shape),n.uniform3fv(c.uRamp,v),n.uniform1i(c.uCount,e.colors.length),n.uniform1f(c.uScale,e.scale),n.uniform1f(c.uSoftness,e.softness),n.uniform1f(c.uFlow,e.flow),n.uniform2f(c.uSeed,e.variation*3.17,e.variation*1.91),n.uniform4fv(c.uTrail,b),n.uniform1f(c.uRadius,e.scrambleRadius),n.uniform4fv(c.uClicks,ee),n.uniform1i(c.uClickEffect,e.clickEffect),n.uniform1f(c.uIntro,N),n.uniform1f(c.uFrame,P),n.drawArrays(n.TRIANGLES,0,3);let p=e.glow>.001;p&&(n.bindFramebuffer(n.FRAMEBUFFER,d.framebuffer),n.drawBuffers([n.COLOR_ATTACHMENT0]),n.viewport(0,0,d.width,d.height),n.useProgram(a.program),fe(a,t.width,t.height),n.uniform1f(a.uniforms.uDownscale,t.width/d.width),n.drawArrays(n.TRIANGLES,0,3),n.useProgram(o.program),n.activeTexture(n.TEXTURE0),n.uniform1i(o.uniforms.uSource,0),n.bindFramebuffer(n.FRAMEBUFFER,f.framebuffer),n.bindTexture(n.TEXTURE_2D,d.textures[0]),n.uniform2f(o.uniforms.uStep,1/d.width,0),n.drawArrays(n.TRIANGLES,0,3),n.bindFramebuffer(n.FRAMEBUFFER,d.framebuffer),n.bindTexture(n.TEXTURE_2D,f.textures[0]),n.uniform2f(o.uniforms.uStep,0,1/d.height),n.drawArrays(n.TRIANGLES,0,3)),n.bindFramebuffer(n.FRAMEBUFFER,null),n.viewport(0,0,t.width,t.height),n.useProgram(s.program),fe(s,t.width,t.height);let m=s.uniforms;n.activeTexture(n.TEXTURE3),n.bindTexture(n.TEXTURE_2D,d.textures[0]),n.uniform1i(m.uHalo,3),n.uniform1f(m.uGlow,p?e.glow:0),n.uniform1f(m.uGradient,e.gradientOpacity),n.uniform1f(m.uGrain,e.grain),n.uniform1f(m.uFrame,P),n.drawArrays(n.TRIANGLES,0,3)},pe=()=>{let r=B.current;_.width=Math.max(1,e.clientWidth),_.height=Math.max(1,e.clientHeight),_.ratio=Math.min(r.dpr||window.devicePixelRatio||1,2),t.width=Math.max(1,Math.round(_.width*_.ratio)),t.height=Math.max(1,Math.round(_.height*_.ratio)),le(n,u,Math.max(1,Math.round(t.width/2)),Math.max(1,Math.round(t.height/2)));let i=Math.max(1,Math.round(t.width/4)),a=Math.max(1,Math.round(t.height/4));le(n,d,i,a),le(n,f,i,a),Q(),$()},me=e=>{for(x.forEach(t=>{t.age+=e});x.length&&x[x.length-1].age>ie;)x.pop();for(let e=0;e<O;e++){let t=x[e];if(!t){b[e*4+2]=0;continue}let n=1-t.age/ie;b.set([t.x,t.y,n*n,0],e*4)}for(y.forEach(t=>{t.age+=e});y.length&&y[y.length-1].age>k;)y.pop();for(let e=0;e<re;e++){let t=y[e];if(!t){ee[e*4+3]=0;continue}let n=t.age/k,r=Math.min(1,t.age/.08)*(1-n)*(1-n);ee.set([t.x,t.y,t.age,r],e*4)}},he=e=>{if(I=0,z||!R||document.hidden)return;if(!H){if(!n.isContextLost()&&!K()){I=requestAnimationFrame(he);return}if(!c.every(e=>ce(n,e))){Se();return}H=!0}let t=B.current,r=L?G((e-L)/1e3,.001,.05):1/60;L=e,g||(E+=r*t.speed*.5,ne+=r*Math.max(t.speed,.15)),N<1&&(N=Math.min(1,N+r/oe)),F+=r,!g&&F>1/24&&(F=0,P=(P+1)%97),me(r),Q(),!g||N<1||y.length>0||x.length>0?I=requestAnimationFrame(he):L=0};function $(){!I&&!z&&R&&!document.hidden&&(I=requestAnimationFrame(he))}let ge=t=>{let n=e.getBoundingClientRect(),r=(t.clientX-n.left)/Math.max(1,n.width),i=1-(t.clientY-n.top)/Math.max(1,n.height),a=n.width/Math.max(1,n.height);S.inside=r>=0&&r<=1&&i>=0&&i<=1,S.x=(r-.5)*a,S.y=i-.5},_e=e=>{ge(e);let t=B.current;if(!S.inside||!t.mouseInteraction||g)return;let n=x[0],r=n?Math.hypot(S.x-n.x,S.y-n.y):1/0;if(!(r<ae)){if(n&&n.age<.1){let e=Math.min(6,Math.floor(r/(ae*2)));for(let t=1;t<=e;t++){let r=t/(e+1);x.unshift({x:n.x+(S.x-n.x)*r,y:n.y+(S.y-n.y)*r,age:0})}}x.unshift({x:S.x,y:S.y,age:0}),x.length=Math.min(x.length,O),$()}},ve=e=>{ge(e);let t=B.current;S.inside&&t.clickEffect&&!g&&(y.unshift({x:S.x,y:S.y,age:0}),y.length>re&&y.pop(),$())},ye=()=>{L=0,$()},be=new ResizeObserver(pe);be.observe(e);let xe=new IntersectionObserver(e=>{R=e.some(e=>e.isIntersecting),R&&(L=0,$())});xe.observe(e),window.addEventListener(`pointermove`,_e,{passive:!0}),window.addEventListener(`pointerdown`,ve,{passive:!0}),document.addEventListener(`visibilitychange`,ye),pe(),M.current=$;let Se=()=>{z||(z=!0,cancelAnimationFrame(I),M.current=null,be.disconnect(),xe.disconnect(),window.removeEventListener(`pointermove`,_e),window.removeEventListener(`pointerdown`,ve),document.removeEventListener(`visibilitychange`,ye),[u,d,f].forEach(e=>{e.textures.forEach(e=>n.deleteTexture(e)),n.deleteFramebuffer(e.framebuffer)}),C&&n.deleteTexture(C.texture),n.deleteVertexArray(l),t.isConnected?J():(c.forEach(e=>n.deleteProgram(e.program)),n.getExtension(`WEBGL_lose_context`)?.loseContext()))};return Se},[]),(0,m.useEffect)(()=>{M.current?.()}),(0,g.jsx)(`div`,{ref:te,className:`gradient-ascii-container${w?` ${w}`:``}`,style:T,...E,children:(0,g.jsx)(`canvas`,{ref:D,className:`gradient-ascii-canvas`,"aria-hidden":`true`})})},Z=()=>i.some(e=>`#${e.id}`===location.hash)?location.hash.slice(1):`agents`;function fe(){let[e,t]=(0,m.useState)(null),[s,c]=(0,m.useState)(Z()),[l,h]=(0,m.useState)(``);if((0,m.useEffect)(()=>{let e=()=>a(`state`).then(t);e();let n=setInterval(e,3e3),r=()=>c(Z());return addEventListener(`hashchange`,r),()=>{clearInterval(n),removeEventListener(`hashchange`,r)}},[]),!e)return null;let _=u[e.lang];return document.documentElement.lang=e.lang,(0,g.jsxs)(g.Fragment,{children:[(0,g.jsx)(`div`,{className:`bg`,"aria-hidden":`true`,children:(0,g.jsx)(de,{colors:[`#0e0f11`,`#1b2a44`,`#2a4f86`],shape:`horizon`,cellSize:16,glyphOpacity:.5,gradientOpacity:.55,speed:.4,clickEffect:`none`,mouseInteraction:!1,intro:!1})}),(0,g.jsxs)(`div`,{className:`layout`,children:[(0,g.jsxs)(`nav`,{className:`side`,children:[(0,g.jsxs)(`div`,{className:`brand`,children:[(0,g.jsx)(`span`,{className:`logo`,children:(0,g.jsx)(`img`,{src:`../icons/icon-32.png`,alt:``,width:20,height:20})}),(0,g.jsx)(D,{text:`Nabitab`,animateOn:`view`,speed:45,sequential:!0,className:`brand-name`,encryptedClassName:`brand-enc`})]}),i.map(e=>(0,g.jsxs)(`a`,{href:`#${e.id}`,className:`nav ${s===e.id?`on`:``}`,children:[(0,g.jsx)(f,{name:e.icon}),_[e.key]]},e.id)),(0,g.jsx)(`div`,{className:`side-line`}),(0,g.jsxs)(`div`,{className:`host ${e.connected?``:`off`}`,children:[(0,g.jsx)(`span`,{className:`dot`}),e.connected?`v${e.version}`:_.hostOff]}),(0,g.jsxs)(`span`,{className:`ext-links`,children:[(0,g.jsxs)(`a`,{href:n,target:`_blank`,rel:`noopener noreferrer`,title:_.repo,children:[(0,g.jsx)(f,{name:`github`,size:13}),_.repo]}),(0,g.jsxs)(`a`,{href:o,target:`_blank`,rel:`noopener noreferrer`,title:_.support,children:[(0,g.jsx)(f,{name:`heart`,size:13}),_.support]}),(0,g.jsxs)(`a`,{href:r(e.connected?e.version:void 0,e?.lang||`en`),target:`_blank`,rel:`noopener noreferrer`,title:_.feedback,children:[(0,g.jsx)(f,{name:`message`,size:13}),_.feedback]})]})]}),(0,g.jsx)(`main`,{className:`content`,children:(0,g.jsx)(p,{id:s,t:_,state:e,save:async n=>{let r=await d(e,n);t(r),h(u[r.lang].saved),setTimeout(()=>h(``),1200)}})})]}),l&&(0,g.jsx)(`div`,{className:`toast`,children:l})]})}(0,h.createRoot)(document.getElementById(`root`)).render((0,g.jsx)(m.StrictMode,{children:(0,g.jsx)(fe,{})}));