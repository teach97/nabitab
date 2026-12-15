import{n as e}from"./rolldown-runtime-Dl_DZoUm.js";import{a as t,bt as n,i as r,n as i,o as a,r as o,s,t as c,vt as l,yt as u}from"./sections-BRrO_9dr.js";var d=e(n(),1),f=u(),p=l(),m={wrapper:{display:`inline-block`,whiteSpace:`pre-wrap`},srOnly:{position:`absolute`,width:`1px`,height:`1px`,padding:0,margin:`-1px`,overflow:`hidden`,clip:`rect(0,0,0,0)`,whiteSpace:`nowrap`,border:0},word:{whiteSpace:`nowrap`},cell:{position:`relative`,display:`inline-block`},ghost:{visibility:`hidden`},glyph:{position:`absolute`,top:0,left:`50%`,transform:`translateX(-50%)`}},ee=.16,h=6,g=`color 0.7s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.6s cubic-bezier(0.22, 1, 0.36, 1)`,_=typeof window<`u`?d.useLayoutEffect:d.useEffect,v=e=>/\s/.test(e),y=()=>typeof window<`u`&&(window.matchMedia?.(`(prefers-reduced-motion: reduce)`).matches??!1),b=new Map,x=null,S=e=>{let t=window.getComputedStyle(e);return{font:`${t.fontStyle} ${t.fontWeight} ${t.fontSize} ${t.fontFamily}`,spacing:parseFloat(t.letterSpacing)||0}},C=(e,t)=>{let n=b.get(e);n||(n=new Map,b.set(e,n));let r=n.get(t);if(r===void 0){if(x||=document.createElement(`canvas`).getContext(`2d`),!x)return 0;x.font=e,r=x.measureText(t).width,n.set(t,r)}return r},w=(e,t)=>[{transform:`perspective(4em) translateZ(-0.42em) rotateX(${e}deg) translateZ(0.42em)`,opacity:t},{transform:`perspective(4em) translateZ(-0.42em) rotateX(0deg) translateZ(0.42em)`,opacity:1}];function T({text:e,speed:t=50,maxIterations:n=10,sequential:r=!1,revealDirection:i=`start`,useOriginalCharsOnly:a=!1,characters:o=`ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz!@#$%^&*()_+`,className:c=``,parentClassName:l=``,encryptedClassName:u=``,animateOn:f=`hover`,clickMode:x=`once`,effect:T=`scramble`,scrambleColor:E=``,loop:D=!1,loopDelay:te=2e3,hoverRadius:ne=0,...re}){let O=(0,d.useMemo)(()=>Array.from(String(e??``)),[e]),ie=(0,d.useMemo)(()=>{let e=O.filter(e=>!v(e)),t=a?Array.from(new Set(e)):Array.from(o);return t.length?t:e},[a,O,o]),k=f===`click`||f===`view`||f===`inViewHover`,A=f===`hover`||f===`inViewHover`,j=A&&ne>0,M=Math.max(16,t),[N,P]=(0,d.useState)(()=>{let e=O.map(e=>!k||v(e));return{shown:O.map((t,n)=>e[n]?t:ie[((t.codePointAt(0)??0)+n*7)%ie.length]),revealed:e,tint:e.map(e=>+!e),dim:e.map(e=>e?1:ee),squeeze:e.map(()=>1)}}),F=(0,d.useRef)(null),I=(0,d.useRef)([]),L=(0,d.useRef)([]),R=(0,d.useRef)(N.revealed),z=(0,d.useRef)([]),ae=(0,d.useRef)(!1),B=(0,d.useRef)(null),V=(0,d.useRef)(null),H=(0,d.useRef)(void 0),U=(0,d.useRef)(void 0),W=(0,d.useRef)(null),G=(0,d.useRef)(!0),K=(0,d.useRef)(!k),q=(0,d.useRef)(!1),J=(0,d.useRef)(N),Y=(0,d.useRef)(null),X=(0,d.useRef)(null),oe=()=>{let e=[];if(O.forEach((t,n)=>{v(t)||e.push(n)}),i===`end`)return e.reverse();if(i===`center`){let t=Math.floor(O.length/2);return e.sort((e,n)=>Math.abs(e-t)-Math.abs(n-t))}if(i===`random`)for(let t=e.length-1;t>0;t--){let n=Math.floor(Math.random()*(t+1));[e[t],e[n]]=[e[n],e[t]]}return e},se=(e,t)=>{let n=F.current;!X.current&&n&&(X.current=S(n));let r=X.current;if(!r)return 1;let i=C(r.font,O[e]??t)+r.spacing,a=C(r.font,t)+r.spacing;return a>i+.01?Math.round(Math.max(.05,i/a)*1e3)/1e3:1},Z=()=>{let e=R.current,t=z.current,i=V.current,a=i?.forward&&r?new Map(i.queue.map((e,t)=>[e,t])):null,o=i?.forward&&!r?Math.min(1,i.iteration/Math.max(1,n)):0,s={shown:[],revealed:[],tint:[],dim:[],squeeze:[]};O.forEach((n,r)=>{let i=v(n),c=i?0:t[r]||0,l=!i&&!e[r],u=l||c>0&&Math.random()<c*2,d=u?ie[Math.floor(Math.random()*ie.length)]:n;if(s.revealed.push(!u),s.shown.push(d),s.squeeze.push(u?se(r,d):1),!u)s.tint.push(0),s.dim.push(1);else if(l){let e=a?.get(r),t=e===void 0?o:Math.max(0,1-e/h);s.tint.push(1),s.dim.push(ee+.45999999999999996*t)}else{let e=Math.min(1,c*1.5);s.tint.push(e),s.dim.push(1-.84*e)}}),P(s)},ce=()=>{P(e=>({...e,squeeze:e.shown.map((t,n)=>e.revealed[n]?1:se(n,t))}))},le=()=>{clearInterval(H.current),H.current=void 0},ue=()=>{H.current||=setInterval(()=>Y.current?.tick(),M)},de=()=>{V.current=null,clearTimeout(U.current),U.current=void 0,W.current=null},fe=(e,t)=>{clearTimeout(U.current),U.current=setTimeout(()=>{U.current=void 0,G.current?e():W.current=e},t)},Q=(e,{from:t,cycle:n=!1,lead:i=0}={})=>{if(de(),K.current=e,t&&(R.current=t),y()){R.current=O.map(t=>e||v(t)),Z();return}let a=R.current,o=e?oe():oe().reverse(),s=r?o.filter(t=>a[t]!==e):[];V.current={forward:e,cycle:n,iteration:0,queue:[...Array(i).fill(null),...s]},Z(),ue()},pe=e=>{D&&(e.forward?fe(()=>Y.current?.startRun(!1,{cycle:!0}),Math.max(0,te)):e.cycle&&Q(!0,{cycle:!0,lead:r?Math.max(2,Math.round(320/M)):0}))},me=()=>{let e=z.current,t=B.current,r=t&&F.current?F.current.getBoundingClientRect():null,i=1/Math.max(1,n),a=!1;O.forEach((n,o)=>{if(v(n))return;let s=0,c=L.current[o];if(r&&c&&t){let e=Math.hypot(r.left+c.x-t.x,r.top+c.y-t.y)/Math.max(1,ne);e<1&&(s=1-e*e*(3-2*e))}let l=Math.max((e[o]||0)-i,s);e[o]=l>.001?l:0,e[o]>0&&(a=!0)}),ae.current=a},he=()=>{let e=V.current;if(e){e.iteration+=1;let t=R.current,i;if(r){let n=e.queue.shift();n!=null&&(t=t.slice(),t[n]=e.forward),i=e.queue.length===0}else if(e.forward)i=e.iteration>=n,i&&(t=O.map(()=>!0));else{let r=[];t.forEach((e,t)=>{e&&!v(O[t])&&r.push(t)});let a=Math.max(1,Math.ceil(O.filter(e=>!v(e)).length/Math.max(1,n)));t=t.slice();for(let e=0;e<a&&r.length;e++)t[r.splice(Math.floor(Math.random()*r.length),1)[0]]=!1;i=r.length===0||e.iteration>=n,i&&(t=O.map(e=>v(e)))}R.current=t,i&&(V.current=null,pe(e))}j?me():ae.current=!1,Z(),!V.current&&!ae.current&&le()},$=()=>{let e=F.current;if(!e)return;let t=e.getBoundingClientRect();L.current=O.map((e,n)=>{let r=I.current[n];if(v(e)||!r)return null;let i=r.getBoundingClientRect();return{x:i.left-t.left+i.width/2,y:i.top-t.top+i.height/2}})};_(()=>{Y.current={tick:he,paint:Z,startRun:Q,stopRun:de,ensureTicker:ue,refit:ce}}),_(()=>{let e=Y.current;if(!e)return;e.stopRun(),q.current=!1;let t=f===`click`||(f===`view`||f===`inViewHover`)&&!y();K.current=!t,R.current=O.map(e=>!t||v(e)),z.current=O.map(()=>0),B.current=null,e.paint()},[f,O]),(0,d.useEffect)(()=>()=>{clearInterval(H.current),clearTimeout(U.current)},[]),(0,d.useEffect)(()=>{let e=F.current;if(!e||typeof ResizeObserver>`u`)return;let t=new ResizeObserver(()=>{let t=S(e);b.delete(t.font),X.current=t,Y.current?.refit()});return t.observe(e),()=>t.disconnect()},[]),(0,d.useEffect)(()=>{H.current&&(clearInterval(H.current),H.current=void 0,Y.current?.ensureTicker())},[M]),(0,d.useEffect)(()=>{D||(clearTimeout(U.current),U.current=void 0,W.current=null)},[D]),(0,d.useEffect)(()=>{let e=f===`view`||f===`inViewHover`;if(!e&&!D)return;let t=F.current;if(!t||typeof IntersectionObserver>`u`)return;let n=new IntersectionObserver(t=>{let r=t.some(e=>e.isIntersecting);if(G.current=r,!r)return;e&&!q.current&&(q.current=!0,Y.current?.startRun(!0));let i=W.current;W.current=null,i?.(),D||n.disconnect()},{threshold:.1});return n.observe(t),()=>{n.disconnect(),G.current=!0}},[f,D,O]),_(()=>{let e=J.current;J.current=N,T!==`flip`||e.shown===N.shown||y()||N.revealed.forEach((t,n)=>{let r=I.current[n];r&&typeof r.animate==`function`&&!v(O[n]??` `)&&(t?e.revealed[n]===!1&&r.animate(w(90,0),{duration:Math.min(Math.max(M*7,360),760),easing:`cubic-bezier(0.34, 1.45, 0.64, 1)`}):r.animate(w(58+Math.random()*26,.3),{duration:Math.min(M*.92,240),easing:`cubic-bezier(0.3, 0.7, 0.4, 1)`}))})},[N,T,O,M]);let ge=e=>{y()||(B.current||$(),B.current={x:e.clientX,y:e.clientY},ue())},_e=e=>{j?ge(e):V.current||Q(!0,{from:O.map(e=>v(e))})},ve=e=>{j&&ge(e)},ye=()=>{j?B.current=null:(de(),K.current=!0,R.current=O.map(()=>!0),Z(),D&&f===`inViewHover`&&fe(()=>Y.current?.startRun(!1,{cycle:!0}),Math.max(0,te)))},be=()=>{x===`toggle`?Q(!K.current):K.current||Q(!0)},xe=(0,d.useMemo)(()=>{let e=[],t=null;return O.forEach((n,r)=>{v(n)?(e.push(n),t=null):(t||(t={key:r,letters:[]},e.push(t)),t.letters.push(r))}),e},[O]),Se=!!E,Ce=T===`fade`,we=T===`flip`,Te=Se||Ce,Ee=e=>{let t=N.squeeze[e]??1;return t<1?{...m.glyph,transform:`translateX(-50%) scaleX(${t})`}:m.glyph},De=(e,t)=>{let n=t&&!we?{}:{...m.cell};if(Te&&(n.transition=t?g:`color 0.12s linear, opacity ${M}ms linear`),Se&&!t){let t=Math.round((N.tint[e]??1)*100);n.color=t>=100?E:`color-mix(in srgb, ${E} ${t}%, currentColor)`}return Ce&&(n.opacity=t?1:N.dim[e]??ee),n},Oe=A?{onMouseEnter:_e,onMouseMove:ve,onMouseLeave:ye}:f===`click`?{onClick:be}:{};return(0,p.jsxs)(s.span,{className:l,ref:F,style:m.wrapper,...Oe,...re,children:[(0,p.jsx)(`span`,{style:m.srOnly,children:O.join(``)}),(0,p.jsx)(`span`,{"aria-hidden":`true`,children:xe.map(e=>typeof e==`string`?e:(0,p.jsx)(`span`,{style:m.word,children:e.letters.map(e=>{let t=O[e],n=N.revealed[e]??!0;return(0,p.jsx)(`span`,{ref:t=>{I.current[e]=t},className:n?c:u,style:De(e,n),children:n?t:(0,p.jsxs)(p.Fragment,{children:[(0,p.jsx)(`span`,{style:m.ghost,children:t}),(0,p.jsx)(`span`,{style:Ee(e),children:N.shown[e]??t})]})},e)})},e.key))})]})}var E=8,D=4,te=24,ne=1.2,re=.7,O=.015,ie=2.4,k=60,A=100,j=16,M=.78,N=[`#1e3fd8`,`#f6f8ff`,`#a5d8ff`,`#38bdf8`],P=` =+xX0S8#@`,F=`"Geist Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`,I={horizon:0,pinch:1,rise:2,eclipse:3},L={none:0,wave:1,burst:2},R=`#version 300 es
out vec2 vUv;
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  vUv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`,z=`
float hash12(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
`,ae=`#version 300 es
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
${z}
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
}`,B=`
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
${z}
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
`,V=`#version 300 es
precision highp float;
uniform float uDownscale;
in vec2 vUv;
out vec4 outColor;
${B}
void main() {
  outColor = glyphAt(gl_FragCoord.xy * uDownscale);
}`,H=`#version 300 es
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
}`,U=`#version 300 es
precision highp float;
uniform sampler2D uHalo;
uniform float uGlow;
uniform float uGradient;
uniform float uGrain;
uniform float uFrame;
in vec2 vUv;
out vec4 outColor;
${B}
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
}`,W=(e,t,n)=>Math.min(n,Math.max(t,e)),G=e=>e<=.04045?e/12.92:((e+.055)/1.055)**2.4,K=([e,t,n])=>{let r=G(e),i=G(t),a=G(n),o=Math.cbrt(.4122214708*r+.5363325363*i+.0514459929*a),s=Math.cbrt(.2119034982*r+.6806995451*i+.1073969566*a),c=Math.cbrt(.0883024619*r+.2817188376*i+.6299787005*a);return[.2104542553*o+.793617785*s-.0040720468*c,1.9779984951*o-2.428592205*s+.4505937099*c,.0259040371*o+.7827717662*s-.808675766*c]},q=(e,t,n)=>{let r=e.createShader(t);return r?(e.shaderSource(r,n),e.compileShader(r),r):null},J=(e,t)=>{let n=q(e,e.VERTEX_SHADER,R),r=q(e,e.FRAGMENT_SHADER,t),i=e.createProgram();return!n||!r||!i?null:(e.attachShader(i,n),e.attachShader(i,r),e.linkProgram(i),e.deleteShader(n),e.deleteShader(r),{program:i,uniforms:{}})},Y=(e,t)=>{if(!e.getProgramParameter(t.program,e.LINK_STATUS))return!1;let n=e.getProgramParameter(t.program,e.ACTIVE_UNIFORMS);for(let r=0;r<n;r++){let n=e.getActiveUniform(t.program,r);if(!n)continue;let i=n.name.replace(/\[0\]$/,``);t.uniforms[i]=e.getUniformLocation(t.program,i)}return!0},X=(e,t)=>({textures:Array.from({length:t},()=>{let t=e.createTexture();return e.bindTexture(e.TEXTURE_2D,t),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MIN_FILTER,e.LINEAR),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MAG_FILTER,e.LINEAR),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_S,e.CLAMP_TO_EDGE),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_T,e.CLAMP_TO_EDGE),t}),framebuffer:e.createFramebuffer(),width:0,height:0}),oe=(e,t,n,r)=>{(t.width!==n||t.height!==r)&&(t.width=n,t.height=r,e.bindFramebuffer(e.FRAMEBUFFER,t.framebuffer),t.textures.forEach((t,i)=>{e.bindTexture(e.TEXTURE_2D,t),e.texImage2D(e.TEXTURE_2D,0,e.RGBA8,n,r,0,e.RGBA,e.UNSIGNED_BYTE,null),e.framebufferTexture2D(e.FRAMEBUFFER,e.COLOR_ATTACHMENT0+i,e.TEXTURE_2D,t,0)}),e.bindFramebuffer(e.FRAMEBUFFER,null))},se=(e,t,n)=>{let r=[...new Set([...t].filter(e=>e!==`
`&&e!==`\r`))];r.length||r.push(` `);let i=`300 ${Math.round(A*M)}px ${n}`,a=Math.min(j,r.length),o=Math.ceil(r.length/a),s=document.createElement(`canvas`);s.width=k*a,s.height=A*o;let c=s.getContext(`2d`);c&&(c.font=i,c.textAlign=`center`,c.textBaseline=`middle`,c.fillStyle=`#fff`,r.forEach((e,t)=>{let n=t%a,r=Math.floor(t/a);c.fillText(e,n*k+k/2,r*A+A/2+3)}));let l=e.createTexture();return e.bindTexture(e.TEXTURE_2D,l),e.pixelStorei(e.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!1),e.texImage2D(e.TEXTURE_2D,0,e.RGBA8,e.RGBA,e.UNSIGNED_BYTE,s),e.generateMipmap(e.TEXTURE_2D),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MIN_FILTER,e.LINEAR_MIPMAP_LINEAR),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MAG_FILTER,e.LINEAR),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_S,e.CLAMP_TO_EDGE),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_T,e.CLAMP_TO_EDGE),{texture:l,count:r.length,grid:[a,o]}},Z=({colors:e=N,shape:t=`horizon`,characters:n=P,cellSize:r=18,density:i=.8,glyphOpacity:a=.85,glow:o=.2,depthOfField:s=0,flicker:c=.2,softness:l=.5,scale:u=1,flow:f=.5,speed:m=1,gradientOpacity:ee=.9,grain:h=.08,variation:g=0,mouseInteraction:_=!0,scrambleRadius:v=.1,clickEffect:y=`wave`,intro:b=!0,lightMode:x=!1,fontFamily:S=F,dpr:C,className:w=``,style:T,...j})=>{let M=(0,d.useRef)(null),R=(0,d.useRef)(null),z=(0,d.useRef)(null),B=(Array.isArray(e)&&e.length?e:N).slice(0,E),G={colors:B.length>1?B:[B[0],B[0]],shape:I[t]??0,characters:n||P,cellSize:W(r,6,64),density:W(i,0,1),glyphOpacity:W(a,0,1),glow:W(o,0,2),depthOfField:W(s,0,1),flicker:W(c,0,1),softness:W(l,0,1),scale:W(u,.4,2.5),flow:W(f,0,2),speed:Math.max(0,m),gradientOpacity:W(ee,0,1),grain:W(h,0,.4),variation:Math.max(0,g),mouseInteraction:_,scrambleRadius:W(v,.02,.4),clickEffect:L[y]??1,intro:b,lightMode:x,fontFamily:S||F,dpr:C},q=(0,d.useRef)(G);return q.current=G,(0,d.useEffect)(()=>{let e=M.current,t=R.current,n=t?.getContext(`webgl2`,{alpha:!0,premultipliedAlpha:!0,antialias:!1,depth:!1,stencil:!1});if(!e||!t||!n)return;let r=n.getExtension(`KHR_parallel_shader_compile`),i=J(n,ae),a=J(n,V),o=J(n,H),s=J(n,U);if(!i||!a||!o||!s)return;let c=[i,a,o,s];if(!r&&!c.every(e=>Y(n,e))){c.forEach(e=>n.deleteProgram(e.program));return}let l=n.createVertexArray(),u=X(n,2),d=X(n,1),f=X(n,1),p=document.createElement(`canvas`).getContext(`2d`,{willReadFrequently:!0}),m=new Map,ee=e=>{let t=String(e),n=m.get(t);if(n)return n;let r=[0,0,0];if(p){p.clearRect(0,0,1,1),p.fillStyle=`#000000`,p.fillStyle=t,p.fillRect(0,0,1,1);let[e,n,i]=p.getImageData(0,0,1,1).data;r=[e/255,n/255,i/255]}return m.set(t,r),r},h=window.matchMedia?.(`(prefers-reduced-motion: reduce)`).matches??!1,g={width:1,height:1,ratio:1},_=new Float32Array(24),v=new Float32Array(16),y=[],b=new Float32Array(96),x=[],S={x:0,y:0,inside:!1},C=null,w=``,T=``,E=0,j=0,N=q.current.intro&&!h?0:1,P=0,F=0,I=0,L=0,B=!0,G=!1,Z=!r,ce=()=>!r||c.every(e=>n.getProgramParameter(e.program,r.COMPLETION_STATUS_KHR)),le=()=>{n.isContextLost()||(!Z&&!ce()?requestAnimationFrame(le):c.forEach(e=>n.deleteProgram(e.program)))},ue=()=>{let e=q.current,t=`${e.fontFamily}|${e.characters}`;t===w&&C||(w=t,C&&n.deleteTexture(C.texture),C=se(n,e.characters,e.fontFamily),document.fonts?.load?.(`300 64px ${e.fontFamily}`,e.characters).then(()=>{G||w!==t||(C&&n.deleteTexture(C.texture),C=se(n,e.characters,e.fontFamily),Q())},()=>{}))},de=()=>{let e=q.current,t=e.colors.join(`,`);t!==T&&(T=t,e.colors.forEach((e,t)=>_.set(K(ee(e)),t*3)))},fe=(e,t,r)=>{if(!C)return;let i=q.current,a=e.uniforms,o=i.cellSize*g.ratio,s=k/A*o;n.activeTexture(n.TEXTURE0),n.bindTexture(n.TEXTURE_2D,u.textures[0]),n.uniform1i(a.uField,0),n.activeTexture(n.TEXTURE1),n.bindTexture(n.TEXTURE_2D,u.textures[1]),n.uniform1i(a.uAux,1),n.activeTexture(n.TEXTURE2),n.bindTexture(n.TEXTURE_2D,C.texture),n.uniform1i(a.uAtlas,2),n.uniform2f(a.uResolution,t,r),n.uniform2f(a.uCell,s,o),n.uniform2f(a.uOffset,(t-Math.ceil(t/s)*s)/2,(r-Math.ceil(r/o)*o)/2),n.uniform2f(a.uAtlasGrid,C.grid[0],C.grid[1]),n.uniform1f(a.uCount,C.count),n.uniform1f(a.uDensity,i.density),n.uniform1f(a.uOpacity,i.glyphOpacity),n.uniform1f(a.uFlicker,h?0:i.flicker),n.uniform1f(a.uDepth,i.depthOfField),n.uniform1f(a.uGlyphTime,j),n.uniform1f(a.uSeedValue,i.variation),n.uniform1f(a.uLight,+!!i.lightMode)},Q=()=>{if(!Z)return;let e=q.current,r=g.width/g.height;ue(),de(),n.bindVertexArray(l),n.disable(n.BLEND),n.bindFramebuffer(n.FRAMEBUFFER,u.framebuffer),n.drawBuffers([n.COLOR_ATTACHMENT0,n.COLOR_ATTACHMENT1]),n.viewport(0,0,u.width,u.height),n.useProgram(i.program);let c=i.uniforms;n.uniform1f(c.uAspect,r),n.uniform1f(c.uTime,E),n.uniform1i(c.uShape,e.shape),n.uniform3fv(c.uRamp,_),n.uniform1i(c.uCount,e.colors.length),n.uniform1f(c.uScale,e.scale),n.uniform1f(c.uSoftness,e.softness),n.uniform1f(c.uFlow,e.flow),n.uniform2f(c.uSeed,e.variation*3.17,e.variation*1.91),n.uniform4fv(c.uTrail,b),n.uniform1f(c.uRadius,e.scrambleRadius),n.uniform4fv(c.uClicks,v),n.uniform1i(c.uClickEffect,e.clickEffect),n.uniform1f(c.uIntro,N),n.uniform1f(c.uFrame,P),n.drawArrays(n.TRIANGLES,0,3);let p=e.glow>.001;p&&(n.bindFramebuffer(n.FRAMEBUFFER,d.framebuffer),n.drawBuffers([n.COLOR_ATTACHMENT0]),n.viewport(0,0,d.width,d.height),n.useProgram(a.program),fe(a,t.width,t.height),n.uniform1f(a.uniforms.uDownscale,t.width/d.width),n.drawArrays(n.TRIANGLES,0,3),n.useProgram(o.program),n.activeTexture(n.TEXTURE0),n.uniform1i(o.uniforms.uSource,0),n.bindFramebuffer(n.FRAMEBUFFER,f.framebuffer),n.bindTexture(n.TEXTURE_2D,d.textures[0]),n.uniform2f(o.uniforms.uStep,1/d.width,0),n.drawArrays(n.TRIANGLES,0,3),n.bindFramebuffer(n.FRAMEBUFFER,d.framebuffer),n.bindTexture(n.TEXTURE_2D,f.textures[0]),n.uniform2f(o.uniforms.uStep,0,1/d.height),n.drawArrays(n.TRIANGLES,0,3)),n.bindFramebuffer(n.FRAMEBUFFER,null),n.viewport(0,0,t.width,t.height),n.useProgram(s.program),fe(s,t.width,t.height);let m=s.uniforms;n.activeTexture(n.TEXTURE3),n.bindTexture(n.TEXTURE_2D,d.textures[0]),n.uniform1i(m.uHalo,3),n.uniform1f(m.uGlow,p?e.glow:0),n.uniform1f(m.uGradient,e.gradientOpacity),n.uniform1f(m.uGrain,e.grain),n.uniform1f(m.uFrame,P),n.drawArrays(n.TRIANGLES,0,3)},pe=()=>{let r=q.current;g.width=Math.max(1,e.clientWidth),g.height=Math.max(1,e.clientHeight),g.ratio=Math.min(r.dpr||window.devicePixelRatio||1,2),t.width=Math.max(1,Math.round(g.width*g.ratio)),t.height=Math.max(1,Math.round(g.height*g.ratio)),oe(n,u,Math.max(1,Math.round(t.width/2)),Math.max(1,Math.round(t.height/2)));let i=Math.max(1,Math.round(t.width/4)),a=Math.max(1,Math.round(t.height/4));oe(n,d,i,a),oe(n,f,i,a),Q(),$()},me=e=>{for(x.forEach(t=>{t.age+=e});x.length&&x[x.length-1].age>re;)x.pop();for(let e=0;e<te;e++){let t=x[e];if(!t){b[e*4+2]=0;continue}let n=1-t.age/re;b.set([t.x,t.y,n*n,0],e*4)}for(y.forEach(t=>{t.age+=e});y.length&&y[y.length-1].age>ne;)y.pop();for(let e=0;e<D;e++){let t=y[e];if(!t){v[e*4+3]=0;continue}let n=t.age/ne,r=Math.min(1,t.age/.08)*(1-n)*(1-n);v.set([t.x,t.y,t.age,r],e*4)}},he=e=>{if(I=0,G||!B||document.hidden)return;if(!Z){if(!n.isContextLost()&&!ce()){I=requestAnimationFrame(he);return}if(!c.every(e=>Y(n,e))){Se();return}Z=!0}let t=q.current,r=L?W((e-L)/1e3,.001,.05):1/60;L=e,h||(E+=r*t.speed*.5,j+=r*Math.max(t.speed,.15)),N<1&&(N=Math.min(1,N+r/ie)),F+=r,!h&&F>1/24&&(F=0,P=(P+1)%97),me(r),Q(),!h||N<1||y.length>0||x.length>0?I=requestAnimationFrame(he):L=0};function $(){!I&&!G&&B&&!document.hidden&&(I=requestAnimationFrame(he))}let ge=t=>{let n=e.getBoundingClientRect(),r=(t.clientX-n.left)/Math.max(1,n.width),i=1-(t.clientY-n.top)/Math.max(1,n.height),a=n.width/Math.max(1,n.height);S.inside=r>=0&&r<=1&&i>=0&&i<=1,S.x=(r-.5)*a,S.y=i-.5},_e=e=>{ge(e);let t=q.current;if(!S.inside||!t.mouseInteraction||h)return;let n=x[0],r=n?Math.hypot(S.x-n.x,S.y-n.y):1/0;if(!(r<O)){if(n&&n.age<.1){let e=Math.min(6,Math.floor(r/(O*2)));for(let t=1;t<=e;t++){let r=t/(e+1);x.unshift({x:n.x+(S.x-n.x)*r,y:n.y+(S.y-n.y)*r,age:0})}}x.unshift({x:S.x,y:S.y,age:0}),x.length=Math.min(x.length,te),$()}},ve=e=>{ge(e);let t=q.current;S.inside&&t.clickEffect&&!h&&(y.unshift({x:S.x,y:S.y,age:0}),y.length>D&&y.pop(),$())},ye=()=>{L=0,$()},be=new ResizeObserver(pe);be.observe(e);let xe=new IntersectionObserver(e=>{B=e.some(e=>e.isIntersecting),B&&(L=0,$())});xe.observe(e),window.addEventListener(`pointermove`,_e,{passive:!0}),window.addEventListener(`pointerdown`,ve,{passive:!0}),document.addEventListener(`visibilitychange`,ye),pe(),z.current=$;let Se=()=>{G||(G=!0,cancelAnimationFrame(I),z.current=null,be.disconnect(),xe.disconnect(),window.removeEventListener(`pointermove`,_e),window.removeEventListener(`pointerdown`,ve),document.removeEventListener(`visibilitychange`,ye),[u,d,f].forEach(e=>{e.textures.forEach(e=>n.deleteTexture(e)),n.deleteFramebuffer(e.framebuffer)}),C&&n.deleteTexture(C.texture),n.deleteVertexArray(l),t.isConnected?le():(c.forEach(e=>n.deleteProgram(e.program)),n.getExtension(`WEBGL_lose_context`)?.loseContext()))};return Se},[]),(0,d.useEffect)(()=>{z.current?.()}),(0,p.jsx)(`div`,{ref:M,className:`gradient-ascii-container${w?` ${w}`:``}`,style:T,...j,children:(0,p.jsx)(`canvas`,{ref:R,className:`gradient-ascii-canvas`,"aria-hidden":`true`})})},ce=()=>o.some(e=>`#${e.id}`===location.hash)?location.hash.slice(1):`agents`;function le(){let[e,n]=(0,d.useState)(null),[s,l]=(0,d.useState)(ce()),[u,f]=(0,d.useState)(``);if((0,d.useEffect)(()=>{let e=()=>a(`state`).then(n);e();let t=setInterval(e,3e3),r=()=>l(ce());return addEventListener(`hashchange`,r),()=>{clearInterval(t),removeEventListener(`hashchange`,r)}},[]),!e)return null;let m=t[e.lang];return document.documentElement.lang=e.lang,(0,p.jsxs)(p.Fragment,{children:[(0,p.jsx)(`div`,{className:`bg`,"aria-hidden":`true`,children:(0,p.jsx)(Z,{colors:[`#0e0f11`,`#1b2a44`,`#2a4f86`],shape:`horizon`,cellSize:16,glyphOpacity:.5,gradientOpacity:.55,speed:.4,clickEffect:`none`,mouseInteraction:!1,intro:!1})}),(0,p.jsxs)(`div`,{className:`layout`,children:[(0,p.jsxs)(`nav`,{className:`side`,children:[(0,p.jsxs)(`div`,{className:`brand`,children:[(0,p.jsx)(`span`,{className:`logo`,children:(0,p.jsx)(`img`,{src:`../icons/icon-32.png`,alt:``,width:20,height:20})}),(0,p.jsx)(T,{text:`Nabitab`,animateOn:`view`,speed:45,sequential:!0,className:`brand-name`,encryptedClassName:`brand-enc`})]}),o.map(e=>(0,p.jsxs)(`a`,{href:`#${e.id}`,className:`nav ${s===e.id?`on`:``}`,children:[(0,p.jsx)(r,{name:e.icon}),m[e.key]]},e.id)),(0,p.jsx)(`div`,{className:`side-line`}),(0,p.jsx)(`div`,{className:`nav pro`,children:m.pro}),(0,p.jsxs)(`div`,{className:`host ${e.connected?``:`off`}`,children:[(0,p.jsx)(`span`,{className:`dot`}),e.connected?`v${e.version}`:m.hostOff]})]}),(0,p.jsx)(`main`,{className:`content`,children:(0,p.jsx)(c,{id:s,t:m,state:e,save:async r=>{let a=await i(e,r);n(a),f(t[a.lang].saved),setTimeout(()=>f(``),1200)}})})]}),u&&(0,p.jsx)(`div`,{className:`toast`,children:u})]})}(0,f.createRoot)(document.getElementById(`root`)).render((0,p.jsx)(d.StrictMode,{children:(0,p.jsx)(le,{})}));