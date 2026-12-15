import{n as e}from"./rolldown-runtime-Dl_DZoUm.js";import{bt as t,o as n,s as r,vt as i,yt as a}from"./nav-BXnpIZgk.js";import{n as o,t as s}from"./MotionConfig-DkXbYJP-.js";var c=e(t(),1),l=a();(function(){let e=2400,t=2.4,n=1.6,r=[`#a6f3fa`,`#ea6fe0`,`#6fd6f7`,`#d351b6`,`#5aaef0`],i=`ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#$%&*+=<>?!`,a=`"Geist Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`,o={scene:{source:`#version 300 es
precision highp float;
uniform sampler2D uAtlas;
uniform vec2 uRes;
uniform vec2 uAtlasGrid;
uniform float uCount;
uniform float uCell;
uniform mat3 uBasis;
uniform float uFocal;
uniform float uDepth;
uniform float uTime;
uniform float uGlyphTime;
uniform float uDensity;
uniform float uFlicker;
uniform float uBrightness;
uniform float uSeed;
uniform vec3 uColors[8];
uniform float uColorCount;
uniform vec4 uHover;
uniform vec4 uClicks[4];
uniform float uIntro;
uniform sampler2D uMask;
uniform float uMaskDensity;
uniform float uMaskBoost;
out vec4 outColor;

float h21(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

float h31(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.x + p.y) * p.z);
}

vec3 pick(float h) {
  return uColors[int(min(floor(h * uColorCount), uColorCount - 1.0))];
}

float glyph(float id, vec2 local, float lod) {
  vec2 q = (floor(clamp(local, 0.0, 0.999) * 14.0) + 0.5) / 14.0;
  float index = min(floor(id * uCount), uCount - 1.0);
  float column = mod(index, uAtlasGrid.x);
  float row = floor(index / uAtlasGrid.x);
  vec2 uv = vec2((column + q.x) / uAtlasGrid.x, (row + 1.0 - q.y) / uAtlasGrid.y);
  return textureLod(uAtlas, uv, lod).a;
}

void main() {
  vec2 frag = gl_FragCoord.xy;
  vec2 p = (frag - 0.5 * uRes) / uRes.y;
  vec3 rd = normalize(vec3(p, -uFocal));
  vec3 U = uBasis[0];
  vec3 V = uBasis[1];
  vec3 N = uBasis[2];
  vec3 C = vec3(0.0, 0.0, -uFocal);
  float half_ = 0.5 * uDepth * uCell;
  float dn = dot(rd, N);
  float cn = dot(C, N);
  float tNear = 0.0;
  float tFar = 40.0 * uFocal;
  if (abs(dn) > 1e-5) {
    float ta = (cn - half_) / dn;
    float tb = (cn + half_) / dn;
    tNear = max(min(ta, tb), 0.0);
    tFar = max(ta, tb);
  } else if (abs(cn) > half_) {
    outColor = vec4(0.0, 0.0, 0.0, 1.0);
    return;
  }
  if (tFar <= tNear) {
    outColor = vec4(0.0, 0.0, 0.0, 1.0);
    return;
  }
  float stepLen = 0.5 * uCell;
  float count = min(ceil((tFar - tNear) / stepLen), ${56 .toFixed(1)});
  vec3 right = normalize(cross(rd, vec3(0.0, 1.0, 0.0)));
  vec3 up = cross(right, rd);
  float jitter = fract(52.9829189 * fract(dot(frag, vec2(0.06711056, 0.00583715))));
  float t = tNear + stepLen * jitter;
  vec3 P0 = rd * t - C;
  vec3 L = vec3(dot(P0, U), dot(P0, V), dot(P0, N)) / uCell;
  vec3 dL = vec3(dot(rd, U), dot(rd, V), dot(rd, N)) * 0.5;
  float depthScale = uFocal * uRes.y * uCell / max(-rd.z, 0.05);
  vec3 flow = vec3(0.9 * sin(uTime * 0.05), uTime * 0.22, 0.6 * sin(uTime * 0.037));
  vec3 accum = vec3(0.0);
  float mk = texture(uMask, frag / uRes).r;

  for (int i = 0; i < 56; i++) {
    if (float(i) >= count) break;
    float tt = t + float(i) * stepLen;
    float layer = floor(L.z);
    vec3 Lp = L + vec3(h21(vec2(layer, 5.3) + uSeed), h21(vec2(layer, 8.1) + uSeed), 0.0) - flow;
    vec3 cell = floor(Lp);
    float appear = clamp((uIntro - abs(cell.x) * 0.012 - abs(cell.y) * 0.016 - h31(cell + uSeed + 19.0) * 0.7) / 0.35, 0.0, 1.0);
    if (appear > 0.0) {
      float cycle = uTime * (0.06 + 0.07 * h31(cell + uSeed + 2.7)) + h31(cell + uSeed + 4.9);
      float slot = floor(cycle);
      float phase = cycle - slot;
      vec3 id = cell + slot * 31.0;
      bool present = h31(id + uSeed + 13.7) < mix(uDensity, uMaskDensity, mk);
      float power = present ? (1.0 + 1.6 * h31(id + uSeed + 9.0)) * smoothstep(0.0, 0.2, phase) * (1.0 - smoothstep(0.7, 1.0, phase)) : 0.0;
      power *= 1.0 + uMaskBoost * mk;
      vec3 color = pick(h31(id + uSeed + 3.0));
      float rate = 4.0;
      if (uHover.w > 0.001) {
        vec2 hv = (cell.xy + 0.5 - uHover.xy) / uHover.z;
        float w = exp(-dot(hv, hv)) * uHover.w;
        if (present) {
          power *= 1.0 + 1.2 * w;
          rate += 10.0 * w;
        } else if (w > 0.02 && h31(cell + uSeed + 63.0) < w * 0.25) {
          present = true;
          power = 1.4 * w;
          rate = 12.0;
        }
      }
      for (int c = 0; c < 4; c++) {
        vec4 click = uClicks[c];
        if (click.w <= 0.0) continue;
        float reach = length(cell.xy + 0.5 - click.xy) - click.z * 16.0;
        float fade = 1.0 - click.z / ${n.toFixed(1)};
        float ring = exp(-reach * reach / 5.0) * fade * fade;
        if (ring < 0.03) continue;
        if (present) {
          power *= 1.0 + 2.5 * ring;
          color = mix(color, vec3(1.0), 0.4 * ring);
          rate = max(rate, 16.0);
        } else if (h31(cell + uSeed + float(c) * 5.1 + 71.0) < ring * 0.5) {
          present = true;
          power = 2.0 * ring;
          color = mix(color, vec3(1.0), 0.3);
          rate = 16.0;
        }
      }
      if (present && power > 0.001) {
        vec3 bob = 0.1 * sin(uTime * (0.4 + 0.5 * vec3(h31(id + 1.1), h31(id + 2.2), h31(id + 3.3))) + 6.2831 * vec3(h31(id + 4.4), h31(id + 5.5), h31(id + 6.6)));
        vec3 offset = (Lp - cell - 0.5 - bob) / 0.8;
        vec3 world = U * offset.x + V * offset.y + N * offset.z;
        vec2 local = vec2(dot(world, right), dot(world, up)) + 0.5;
        if (local.x > 0.0 && local.x < 1.0 && local.y > 0.0 && local.y < 1.0) {
          float pixels = depthScale / tt * 0.8;
          float lod = clamp(log2(64.0 / max(pixels, 1.0)), 2.0, 6.0);
          float seedHash = h31(id + uSeed + 11.0);
          float charId = h31(id * 1.31 + floor(uGlyphTime * rate + seedHash * 9.0) * 17.17 + uSeed);
          float ink = glyph(charId, local, lod);
          float cover = smoothstep(0.25, 0.45, ink) * ink;
          if (cover > 0.0) {
            float beat = floor(uTime * 3.5 + seedHash * 3.0);
            if (h31(id * 0.73 + beat * 9.13 + uSeed) > 1.0 - uFlicker) {
              power *= 5.5;
              color = mix(color, vec3(1.0), 0.4);
            }
            color = mix(color, pick(fract(seedHash + 0.37 + uTime * 0.05 + Lp.y * 0.012)), 0.25);
            float fog = exp(-tt / uCell * 0.0086);
            accum += color * cover * power * appear * fog * smoothstep(1.5, 4.0, pixels);
          }
        }
      }
    }
    L += dL;
  }

  outColor = vec4(accum * 0.3 * uBrightness, 1.0);
}`,uniforms:[`uAtlas`,`uRes`,`uAtlasGrid`,`uCount`,`uCell`,`uBasis`,`uFocal`,`uDepth`,`uTime`,`uGlyphTime`,`uDensity`,`uFlicker`,`uBrightness`,`uSeed`,`uColors`,`uColorCount`,`uHover`,`uClicks`,`uIntro`,`uMask`,`uMaskDensity`,`uMaskBoost`]},down:{source:`#version 300 es
precision highp float;
uniform sampler2D uSource;
uniform vec2 uTexel;
out vec4 outColor;
void main() {
  vec2 uv = gl_FragCoord.xy * 2.0 * uTexel;
  vec3 c = texture(uSource, uv + vec2(-0.5, -0.5) * uTexel).rgb;
  c += texture(uSource, uv + vec2(0.5, -0.5) * uTexel).rgb;
  c += texture(uSource, uv + vec2(-0.5, 0.5) * uTexel).rgb;
  c += texture(uSource, uv + vec2(0.5, 0.5) * uTexel).rgb;
  outColor = vec4(min(c * 0.25, vec3(2.0)), 1.0);
}`,uniforms:[`uSource`,`uTexel`]},blur:{source:`#version 300 es
precision highp float;
uniform sampler2D uSource;
uniform vec2 uStep;
uniform vec2 uSize;
out vec4 outColor;
void main() {
  vec2 uv = gl_FragCoord.xy / uSize;
  vec3 c = texture(uSource, uv).rgb * 0.2270270;
  c += texture(uSource, uv + uStep * 1.3846154).rgb * 0.3162162;
  c += texture(uSource, uv - uStep * 1.3846154).rgb * 0.3162162;
  c += texture(uSource, uv + uStep * 3.2307692).rgb * 0.0702703;
  c += texture(uSource, uv - uStep * 3.2307692).rgb * 0.0702703;
  outColor = vec4(c, 1.0);
}`,uniforms:[`uSource`,`uStep`,`uSize`]},up:{source:`#version 300 es
precision highp float;
uniform sampler2D uSource;
uniform sampler2D uBase;
uniform vec2 uSize;
out vec4 outColor;
void main() {
  vec2 uv = gl_FragCoord.xy / uSize;
  outColor = vec4(texture(uBase, uv).rgb + texture(uSource, uv).rgb * 0.8, 1.0);
}`,uniforms:[`uSource`,`uBase`,`uSize`]},accum:{source:`#version 300 es
precision highp float;
uniform sampler2D uScene;
uniform sampler2D uBloom;
uniform sampler2D uPrev;
uniform vec2 uRes;
uniform float uGlow;
uniform float uBlend;
out vec4 outColor;
void main() {
  vec2 uv = gl_FragCoord.xy / uRes;
  vec3 bloom = texture(uBloom, uv).rgb;
  vec3 current = texture(uScene, uv).rgb + bloom * uGlow;
  vec3 previous = texture(uPrev, uv).rgb;
  outColor = vec4(mix(previous, current, uBlend), 1.0);
}`,uniforms:[`uScene`,`uBloom`,`uPrev`,`uRes`,`uGlow`,`uBlend`]},composite:{source:`#version 300 es
precision highp float;
uniform sampler2D uScene;
uniform vec2 uRes;
uniform float uFade;
uniform float uAberration;
uniform float uLightMode;
uniform float uOpacity;
out vec4 outColor;

float feather(float x, float w) {
  if (w <= 0.0) return 1.0;
  float t = clamp(min(x, 1.0 - x) / w, 0.0, 1.0);
  return t * t * t * (t * (t * 6.0 - 15.0) + 10.0);
}

float mask(vec2 uv) {
  return feather(uv.x, uFade * 0.34) * feather(uv.y, uFade * 0.44);
}

vec3 lightAt(vec2 uv) {
  return texture(uScene, uv).rgb;
}

void main() {
  vec2 uv = gl_FragCoord.xy / uRes;
  float m = mask(uv);
  vec2 dir = (uv - 0.5) * vec2(uRes.x / uRes.y, 1.0);
  float edge = 1.0 - m;
  vec2 shift = dir * uAberration * (0.004 + 0.05 * edge * edge) / vec2(uRes.x / uRes.y, 1.0);
  vec2 ur = uv + shift;
  vec2 ub = uv - shift;
  vec3 c = vec3(lightAt(ur).r * mask(ur), lightAt(uv).g * m, lightAt(ub).b * mask(ub));
  float peak = max(max(c.r, c.g), c.b);
  if (peak <= 0.0005) {
    outColor = vec4(0.0);
    return;
  }
  float mapped = peak < 0.75 ? peak : 0.75 + 0.25 * (1.0 - exp(-(peak - 0.75) / 0.25));
  vec3 col = c * (mapped / peak);
  col = mix(col, vec3(mapped), smoothstep(0.9, 2.6, peak) * 0.55);
  float alpha;
  if (uLightMode > 0.5) {
    vec3 hue = c / peak;
    float lum = dot(hue, vec3(0.2126, 0.7152, 0.0722));
    hue = clamp(mix(vec3(lum), hue, 1.7), 0.0, 1.0);
    lum = dot(hue, vec3(0.2126, 0.7152, 0.0722));
    vec3 ink = clamp(hue * (0.46 / max(lum, 0.2)), 0.0, 1.0);
    float lift = max(peak - 0.14, 0.0) / 0.86;
    alpha = (1.0 - exp(-3.2 * lift)) * 0.95;
    col = ink * alpha;
  } else {
    alpha = max(max(col.r, col.g), col.b);
  }
  outColor = vec4(col, alpha) * uOpacity;
}`,uniforms:[`uScene`,`uRes`,`uFade`,`uAberration`,`uLightMode`,`uOpacity`]}},s=Object.keys(o),c=(e,t,n)=>Math.min(n,Math.max(t,e)),l=(e,t)=>{let n=Number(e);return Number.isFinite(n)?n:t},u=(e,t,n)=>{let r=e.createShader(t);return r?(e.shaderSource(r,n),e.compileShader(r),r):null},d=(e,t)=>{let n=u(e,e.VERTEX_SHADER,`#version 300 es
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`),r=u(e,e.FRAGMENT_SHADER,t),i=n&&r?e.createProgram():null;return!n||!r||!i?(n&&e.deleteShader(n),r&&e.deleteShader(r),null):(e.attachShader(i,n),e.attachShader(i,r),e.linkProgram(i),{program:i,vertex:n,fragment:r})},f=(e,t,n)=>{let{program:r,vertex:i,fragment:a}=t,o=e.getProgramParameter(r,e.LINK_STATUS);if(!o&&!e.isContextLost()){let t=[i,a].filter(t=>!e.getShaderParameter(t,e.COMPILE_STATUS));t.length?t.forEach(t=>console.error(e.getShaderInfoLog(t))):console.error(e.getProgramInfoLog(r))}if(e.deleteShader(i),e.deleteShader(a),!o)return e.deleteProgram(r),null;let s={};for(let t of n)s[t]=e.getUniformLocation(r,t);return{program:r,uniforms:s}},p=(e,t,n)=>{let r=[...new Set([...t].filter(e=>e.trim()))];r.length||r.push(`#`);let i=Math.min(16,r.length),a=Math.ceil(r.length/i),o=document.createElement(`canvas`);o.width=64*i,o.height=64*a;let s=o.getContext(`2d`);s&&(s.font=`500 47px ${n}`,s.textAlign=`center`,s.textBaseline=`middle`,s.fillStyle=`#fff`,r.forEach((e,t)=>{let n=t%i,r=Math.floor(t/i);s.fillText(e,n*64+32,r*64+32+2)}));let c=e.createTexture();return e.bindTexture(e.TEXTURE_2D,c),e.pixelStorei(e.UNPACK_FLIP_Y_WEBGL,!1),e.pixelStorei(e.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!1),e.texImage2D(e.TEXTURE_2D,0,e.RGBA8,e.RGBA,e.UNSIGNED_BYTE,o),e.generateMipmap(e.TEXTURE_2D),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MIN_FILTER,e.LINEAR_MIPMAP_LINEAR),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MAG_FILTER,e.LINEAR),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_S,e.CLAMP_TO_EDGE),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_T,e.CLAMP_TO_EDGE),{texture:c,count:r.length,grid:[i,a]}},ee=(e,t,n)=>{let r=e*Math.PI/180,i=t*Math.PI/180,a=n*Math.PI/180,o=e=>[e[0]*Math.cos(a)-e[1]*Math.sin(a),e[0]*Math.sin(a)+e[1]*Math.cos(a),e[2]],s=e=>[e[0],e[1]*Math.cos(r)+e[2]*Math.sin(r),-e[1]*Math.sin(r)+e[2]*Math.cos(r)],c=e=>[e[0]*Math.cos(i)+e[2]*Math.sin(i),e[1],-e[0]*Math.sin(i)+e[2]*Math.cos(i)],l=e=>c(s(o(e)));return[l([1,0,0]),l([0,1,0]),l([0,0,1])]};window.neonGlyphs=function(u,m={}){let{colors:h=r,characters:te=i,fontFamily:g=a,cellSize:_=16,depth:v=12,tilt:y=25,turn:b=0,rotation:x=0,perspective:ne=60,sway:S=.5,speed:C=.15,density:w=.1,trails:T=.25,glow:re=.75,flicker:E=.5,scramble:ie=.5,brightness:D=1,fade:ae=.75,aberration:O=.5,variation:oe=0,opacity:k=1,intro:se=!0,mouseInteraction:A=!0,burstOnClick:j=!0,lightMode:ce=!1,paused:le=!1,dpr:M,className:ue=``}=m,N=document.createElement(`canvas`);N.className=`neon-glyphs-canvas`,N.setAttribute(`aria-hidden`,`true`),u.classList.add(`neon-glyphs-container`),u.appendChild(N);let P=new Image;P.src=m.mask||`/img/icon-512.png`;let F={current:null},I={current:{colors:(Array.isArray(h)&&h.length?h:r).slice(0,8).map(String),characters:String(te||i),fontFamily:g||a,cellSize:c(l(_,16),6,80),depth:c(Math.round(l(v,12)),1,32),tilt:c(l(y,25),-80,80),turn:c(l(b,0),-80,80),rotation:l(x,0),perspective:c(l(ne,60),10,120),sway:c(l(S,.5),0,2),speed:Math.max(0,l(C,.15)),density:c(l(w,.1),0,1),trails:c(l(T,.25),0,1),glow:c(l(re,.75),0,3),flicker:c(l(E,.5),0,1),scramble:c(l(ie,.5),0,4),brightness:Math.max(0,l(D,1)),fade:c(l(ae,.75),0,1),aberration:c(l(O,.5),0,2),variation:l(oe,0),opacity:c(l(k,1),0,1),intro:se,mouseInteraction:A,burstOnClick:j,lightMode:ce,paused:le,dpr:M}},L=N.getContext(`webgl2`,{alpha:!0,premultipliedAlpha:!0,antialias:!1,depth:!1,stencil:!1,powerPreference:`default`});if(!L)return;let R=L.getExtension(`KHR_parallel_shader_compile`),de=!!L.getExtension(`EXT_color_buffer_float`),z={},B={},V=!1;for(let e of s){let t=d(L,o[e].source);t?z[e]=t:V=!0}let H=()=>{for(let e of s){let t=z[e];if(!t)continue;delete z[e];let n=f(L,t,o[e].uniforms);n?B[e]=n:V=!0}return!V};R||H();let fe=L.createVertexArray(),U=document.createElement(`canvas`);U.width=1,U.height=1;let W=U.getContext(`2d`,{willReadFrequently:!0}),G=window.matchMedia?.(`(prefers-reduced-motion: reduce)`).matches??!1,pe=new Float32Array(24),K=new Float32Array(16),q={time:0,glyphTime:0,clock:0,intro:I.current.intro&&!G&&!I.current.paused?0:t,width:1,height:1,ratio:1,paletteKey:``,colorCount:1,atlas:null,atlasKey:``,targets:null,flip:0,fresh:!0,pointer:{x:0,y:0,inside:!1},hover:{x:0,y:0,vx:0,vy:0,presence:0,placed:!1},lean:{x:0,y:0,vx:0,vy:0},angles:{tilt:0,turn:0},clicks:[]},J=0,Y=0,me=!0,he=!1,ge=e=>{if(!W||!e)return[1,1,1];let t=/^[0-9a-f]{3,8}$/i.test(e)?`#${e}`:e;W.clearRect(0,0,1,1),W.fillStyle=`#000000`,W.fillStyle=t,W.fillRect(0,0,1,1);let[n,r,i]=W.getImageData(0,0,1,1).data;return[n/255,r/255,i/255]},_e=e=>{let t=e.colors.join(`|`);t!==q.paletteKey&&(q.paletteKey=t,pe.fill(0),e.colors.forEach((e,t)=>pe.set(ge(e),t*3)),q.colorCount=e.colors.length)},ve=e=>{let t=`${e.fontFamily}|${e.characters}`;t===q.atlasKey&&q.atlas||(q.atlasKey=t,q.atlas&&L.deleteTexture(q.atlas.texture),q.atlas=p(L,e.characters,e.fontFamily),document.fonts?.load?.(`500 64px ${e.fontFamily}`,e.characters).then(()=>{q.atlasKey!==t||L.isContextLost()||(q.atlas&&L.deleteTexture(q.atlas.texture),q.atlas=p(L,e.characters,e.fontFamily),F.current?.())},()=>{}))},X=(e,t)=>{let n=L.createTexture();L.bindTexture(L.TEXTURE_2D,n),L.texImage2D(L.TEXTURE_2D,0,de?L.RGBA16F:L.RGBA8,e,t,0,L.RGBA,de?L.HALF_FLOAT:L.UNSIGNED_BYTE,null),L.texParameteri(L.TEXTURE_2D,L.TEXTURE_MIN_FILTER,L.LINEAR),L.texParameteri(L.TEXTURE_2D,L.TEXTURE_MAG_FILTER,L.LINEAR),L.texParameteri(L.TEXTURE_2D,L.TEXTURE_WRAP_S,L.CLAMP_TO_EDGE),L.texParameteri(L.TEXTURE_2D,L.TEXTURE_WRAP_T,L.CLAMP_TO_EDGE);let r=L.createFramebuffer();return L.bindFramebuffer(L.FRAMEBUFFER,r),L.framebufferTexture2D(L.FRAMEBUFFER,L.COLOR_ATTACHMENT0,L.TEXTURE_2D,n,0),L.clearColor(0,0,0,1),L.clear(L.COLOR_BUFFER_BIT),L.bindFramebuffer(L.FRAMEBUFFER,null),{texture:n,framebuffer:r,width:e,height:t}},ye=e=>{L.deleteTexture(e.texture),L.deleteFramebuffer(e.framebuffer)},be=()=>{q.targets&&=(ye(q.targets.scene),q.targets.trail.forEach(ye),q.targets.levels.forEach(e=>{ye(e.a),ye(e.b)}),null)},xe=()=>{let e=N.width,t=N.height;if(q.targets&&q.targets.width===e&&q.targets.height===t)return;be();let n=Math.min(1,1.5/Math.max(q.ratio,1)),r=Math.max(1,Math.round(e*n)),i=Math.max(1,Math.round(t*n)),a=[],o=r,s=i;for(let e=0;e<6;e++)o=Math.max(1,Math.round(o/2)),s=Math.max(1,Math.round(s/2)),a.push({a:X(o,s),b:X(o,s)});q.targets={width:e,height:t,scene:X(r,i),trail:[X(e,t),X(e,t)],levels:a},q.flip=0,q.fresh=!0},Se=()=>{let e=I.current,t=q.clock;q.angles.tilt=e.tilt+e.sway*4*Math.sin(t*.17+1.1)+q.lean.y,q.angles.turn=e.turn+e.sway*9*Math.sin(t*.11)+q.lean.x},Ce=(e,t)=>{let n=I.current,r=1/Math.tan(n.perspective*Math.PI/180/2),[i,a,o]=ee(q.angles.tilt,q.angles.turn,n.rotation),s=[(e-q.width/2)/q.height,(q.height/2-t)/q.height,-r],c=s[0]*o[0]+s[1]*o[1]+s[2]*o[2];if(c>-1e-5)return null;let l=-r*o[2]/c,u=[s[0]*l,s[1]*l,s[2]*l+r],d=n.cellSize/q.height;return{x:(u[0]*i[0]+u[1]*i[1]+u[2]*i[2])/d,y:(u[0]*a[0]+u[1]*a[1]+u[2]*a[2])/d}},we=L.createTexture(),Te=``,Ee=()=>{let e=q.width+`x`+q.height;if(e===Te||!P.complete||!P.naturalWidth)return;Te=e;let t=Math.round(q.width),n=Math.round(q.height),r=document.createElement(`canvas`);r.width=t,r.height=n;let i=r.getContext(`2d`,{willReadFrequently:!0}),a=Math.min(t*.5,n*.8)*.62*(m.maskScale||1);i.drawImage(P,40,40,432,432,t/2-1.1*a,n/2-1.04*a,2*a,2*a);let o=i.getImageData(0,0,t,n);for(let e=0;e<o.data.length;e+=4){let t=(o.data[e]+o.data[e+1]+o.data[e+2])/765,n=Math.max(0,Math.min(1,(t-.14)/.2));o.data[e]=o.data[e+1]=o.data[e+2]=n*255,o.data[e+3]=255}L.activeTexture(L.TEXTURE1),L.bindTexture(L.TEXTURE_2D,we),L.pixelStorei(L.UNPACK_FLIP_Y_WEBGL,!0),L.texImage2D(L.TEXTURE_2D,0,L.RGBA8,L.RGBA,L.UNSIGNED_BYTE,o),L.pixelStorei(L.UNPACK_FLIP_Y_WEBGL,!1),L.texParameteri(L.TEXTURE_2D,L.TEXTURE_MIN_FILTER,L.LINEAR),L.texParameteri(L.TEXTURE_2D,L.TEXTURE_MAG_FILTER,L.LINEAR),L.texParameteri(L.TEXTURE_2D,L.TEXTURE_WRAP_S,L.CLAMP_TO_EDGE),L.texParameteri(L.TEXTURE_2D,L.TEXTURE_WRAP_T,L.CLAMP_TO_EDGE)},Z=(e,t,n,r)=>{L.bindFramebuffer(L.FRAMEBUFFER,t?t.framebuffer:null),L.viewport(0,0,n,r),L.useProgram(e.program),L.drawArrays(L.TRIANGLES,0,3)},Q=(e,t)=>{L.activeTexture(L.TEXTURE0+e),L.bindTexture(L.TEXTURE_2D,t)},De=e=>{let{scene:t,down:n,blur:r,up:i,accum:a,composite:o}=B;if(!t||!n||!r||!i||!a||!o||V||he)return;let s=I.current;if(_e(s),ve(s),xe(),!q.atlas||!q.targets)return;let c=q.targets,l=N.width,u=N.height;L.disable(L.BLEND),L.bindVertexArray(fe),Se();let d=t.uniforms;L.useProgram(t.program),Q(0,q.atlas.texture),L.uniform1i(d.uAtlas,0),L.uniform2f(d.uRes,c.scene.width,c.scene.height),L.uniform2f(d.uAtlasGrid,q.atlas.grid[0],q.atlas.grid[1]),L.uniform1f(d.uCount,q.atlas.count);let f=s.cellSize/q.height;L.uniform1f(d.uCell,f);let[p,h,te]=ee(q.angles.tilt,q.angles.turn,s.rotation);L.uniformMatrix3fv(d.uBasis,!1,[...p,...h,...te]),L.uniform1f(d.uFocal,1/Math.tan(s.perspective*Math.PI/180/2)),L.uniform1f(d.uDepth,s.depth),L.uniform1f(d.uTime,q.time),L.uniform1f(d.uGlyphTime,q.glyphTime),L.uniform1f(d.uDensity,s.density),L.uniform1f(d.uFlicker,s.flicker*.07),L.uniform1f(d.uBrightness,s.brightness),L.uniform1f(d.uSeed,s.variation%1e3*13.37),L.uniform3fv(d.uColors,pe),L.uniform1f(d.uColorCount,q.colorCount),L.uniform4f(d.uHover,q.hover.x,q.hover.y,5.5,q.hover.presence),K.fill(0),q.clicks.forEach((e,t)=>{K[t*4]=e.x,K[t*4+1]=e.y,K[t*4+2]=q.clock-e.start,K[t*4+3]=1}),L.uniform4fv(d.uClicks,K),L.uniform1f(d.uIntro,q.intro),Ee(),L.useProgram(t.program),Q(1,we),L.uniform1i(d.uMask,1),L.uniform1f(d.uMaskDensity,m.maskDensity??.6),L.uniform1f(d.uMaskBoost,m.maskBoost??.8),Z(t,c.scene,c.scene.width,c.scene.height);let g=c.scene;c.levels.forEach(e=>{L.useProgram(n.program),Q(0,g.texture),L.uniform1i(n.uniforms.uSource,0),L.uniform2f(n.uniforms.uTexel,1/g.width,1/g.height),Z(n,e.a,e.a.width,e.a.height),L.useProgram(r.program),L.uniform1i(r.uniforms.uSource,0),L.uniform2f(r.uniforms.uSize,e.a.width,e.a.height),Q(0,e.a.texture),L.uniform2f(r.uniforms.uStep,1/e.a.width,0),Z(r,e.b,e.a.width,e.a.height),Q(0,e.b.texture),L.uniform2f(r.uniforms.uStep,0,1/e.a.height),Z(r,e.a,e.a.width,e.a.height),g=e.a});for(let e=c.levels.length-2;e>=0;e--){let t=c.levels[e];L.useProgram(i.program),Q(0,c.levels[e+1].a.texture),Q(1,t.a.texture),L.uniform1i(i.uniforms.uSource,0),L.uniform1i(i.uniforms.uBase,1),L.uniform2f(i.uniforms.uSize,t.b.width,t.b.height),Z(i,t.b,t.b.width,t.b.height);let n=t.a;t.a=t.b,t.b=n}let _=c.trail[q.flip],v=c.trail[1-q.flip],y=a.uniforms;L.useProgram(a.program),Q(0,c.scene.texture),Q(1,c.levels[0].a.texture),Q(2,_.texture),L.uniform1i(y.uScene,0),L.uniform1i(y.uBloom,1),L.uniform1i(y.uPrev,2),L.uniform2f(y.uRes,l,u),L.uniform1f(y.uGlow,s.glow*(s.lightMode?.25:1.8));let b=s.trails*.15;L.uniform1f(y.uBlend,q.fresh||b<=.001?1:1-Math.exp(-Math.max(e,1/240)/b)),Z(a,v,l,u),q.flip=1-q.flip,q.fresh=!1;let x=o.uniforms;L.useProgram(o.program),Q(0,v.texture),L.uniform1i(x.uScene,0),L.uniform2f(x.uRes,l,u),L.uniform1f(x.uFade,s.fade),L.uniform1f(x.uAberration,s.aberration),L.uniform1f(x.uLightMode,+!!s.lightMode),L.uniform1f(x.uOpacity,s.opacity),Z(o,null,l,u),L.bindVertexArray(null)},Oe=()=>{let t=I.current,n=Math.max(1,u.clientWidth),r=Math.max(1,u.clientHeight),i=Math.min(t.dpr||window.devicePixelRatio||1,2),a=Math.max(n,r)*i,o=a>e?i*e/a:i,s=Math.max(1,Math.round(n*o)),c=Math.max(1,Math.round(r*o));(N.width!==s||N.height!==c)&&(N.width=s,N.height=c),q.width=n,q.height=r,q.ratio=c/r,q.fresh=!0,De(0)},ke=()=>s.filter(e=>z[e]),Ae=()=>s.some(e=>{let t=z[e];return!!(t&&R&&!L.getProgramParameter(t.program,R.COMPLETION_STATUS_KHR))}),je=()=>V?!1:ke().length?!R||Ae()?!1:H():!0,Me=e=>{if(J=0,!me||document.hidden||he)return;if(!je()){!V&&ke().length&&(J=requestAnimationFrame(Me));return}let r=I.current,i=Y?Math.min(.05,(e-Y)/1e3):0;Y=e;let a=!r.paused&&!G;a?(q.clock+=i,q.intro+=i,q.time+=i*r.speed,q.glyphTime+=i*r.scramble,q.clicks=q.clicks.filter(e=>q.clock-e.start<n)):q.intro<t&&(q.intro=t);let{pointer:o,hover:s,lean:c}=q,l=r.mouseInteraction&&o.inside&&!G,u=l?(o.x/q.width*2-1)*5:0,d=l?(o.y/q.height*2-1)*3:0;i>0&&(c.vx+=(40*(u-c.x)-12*c.vx)*i,c.vy+=(40*(d-c.y)-12*c.vy)*i,c.x+=c.vx*i,c.y+=c.vy*i),Se();let f=l?Ce(o.x,o.y):null;f&&(s.placed||=(s.x=f.x,s.y=f.y,s.vx=0,s.vy=0,!0),i>0&&(s.vx+=(90*(f.x-s.x)-18*s.vx)*i,s.vy+=(90*(f.y-s.y)-18*s.vy)*i,s.x+=s.vx*i,s.y+=s.vy*i));let p=+!!f;s.presence+=(p-s.presence)*(1-Math.exp(-i/(p>s.presence?.25:.6))),!f&&s.presence<.001&&(s.placed=!1),De(i);let ee=a&&(r.speed>0||r.scramble>0||r.sway>0||q.clicks.length>0),m=Math.abs(p-s.presence)>.002||q.intro<t||Math.hypot(c.vx,c.vy)>.01||Math.hypot(u-c.x,d-c.y)>.01;ee||m?J=requestAnimationFrame(Me):Y=0},$=()=>{!J&&me&&!document.hidden&&!he&&(J=requestAnimationFrame(Me))},Ne=e=>{let t=u.getBoundingClientRect(),n=e.clientX-t.left,r=e.clientY-t.top;return{x:n,y:r,inside:n>=0&&r>=0&&n<=t.width&&r<=t.height}};return new ResizeObserver(Oe).observe(u),new IntersectionObserver(e=>{me=e.some(e=>e.isIntersecting),me&&(Y=0,$())}).observe(u),window.addEventListener(`pointermove`,e=>{let t=Ne(e);q.pointer.x=t.x,q.pointer.y=t.y,q.pointer.inside=t.inside,$()},{passive:!0}),window.addEventListener(`pointerdown`,e=>{let t=I.current;if(!t.mouseInteraction||!t.burstOnClick||e.button!==0||G||t.paused||e.target instanceof Element&&e.target.closest(`a, button, input, textarea, select, label, [role="button"]`))return;let n=Ne(e);if(!n.inside)return;let r=Ce(n.x,n.y);if(r){for(q.clicks.push({x:r.x,y:r.y,start:q.clock});q.clicks.length>4;)q.clicks.shift();$()}}),document.documentElement.addEventListener(`pointerleave`,()=>{q.pointer.inside=!1,$()}),document.addEventListener(`visibilitychange`,()=>{Y=0,$()}),N.addEventListener(`webglcontextlost`,e=>{e.preventDefault(),he=!0,cancelAnimationFrame(J),J=0}),N.addEventListener(`webglcontextrestored`,()=>location.reload()),Oe(),$(),F.current=()=>{J||De(0),$()},P.onload=()=>F.current&&F.current(),{wake:()=>F.current&&F.current()}}})();var u=new URL(`icon-512-Bi0LEEUP.png`,import.meta.url).href,d={en:{tagline:`Your agent works in your signed-in Chrome`,placeholder:`Ask your agent`,placeholderMore:`Ask a follow-up`,sugSummary:`Summarize the key points of this page`,sugMail:`Find important emails in my inbox`,sugFill:`Fill in this site for me`,sharing:`Sharing this tab`,notSharing:`Not sharing this tab`,shareOn:`Share`,shareOff:`Stop sharing`,cantShare:`This tab can’t be shared`,attachTab:`Share the current tab`,history:`Chat history`,newChat:`New chat`,more:`More`,noHistory:`No chats yet`,deleteChat:`Delete`,agentWindow:`Show agent window`,settings:`Settings`,agent:`Agent`,model:`Model`,effort:`Effort`,mode:`Approval`,soon:`Soon`,efforts:{low:`Low`,medium:`Medium`,high:`High`,xhigh:`Very high`,max:`Max`},modes:{browser:`Browser only`,auto:`Auto approve`},modeDesc:{browser:`Only Nabitab browser tools. Everything else is refused.`,auto:`Claude Code decides what to allow, including tools outside the browser.`},send:`Send`,stop:`Stop`,thinking:`Thinking…`,stopped:`Stopped`,failed:`Something went wrong`,seconds:e=>`${e}s`,hostOff:`Nabitab helper isn’t connected. Paste this into PowerShell, then reopen this panel.`,copy:`Copy`,copied:`Copied`,tools:{navigate:`Open`,text:`Read`,snapshot:`Look at the page`,click:`Click`,type:`Type`,paste:`Paste`,press:`Press`,screenshot:`Screenshot`,scroll:`Scroll`,wait:`Wait`,extract:`Collect`,collect:`Collect`,crawl:`Crawl`,tabs:`Check tabs`,select:`Choose`,hover:`Hover`,upload:`Upload`,handoff:`Hand over`,inbox:`Check sent items`,batch:`Run steps`,eval:`Run script`}},ko:{tagline:`로그인된 내 크롬으로 에이전트가 일합니다`,placeholder:`에이전트에게 요청하기`,placeholderMore:`이어서 요청하기`,sugSummary:`이 페이지의 핵심 내용을 요약해 줘`,sugMail:`받은편지함에서 중요한 메일 찾아 줘`,sugFill:`이 사이트에서 대신 입력해 줘`,sharing:`이 탭 공유 중`,notSharing:`이 탭 공유 안 함`,shareOn:`공유`,shareOff:`공유 끄기`,cantShare:`이 탭은 공유할 수 없습니다`,attachTab:`현재 탭 공유`,history:`대화 기록`,newChat:`새 대화`,more:`더 보기`,noHistory:`아직 대화가 없습니다`,deleteChat:`삭제`,agentWindow:`에이전트 창 보기`,settings:`설정`,agent:`에이전트`,model:`모델`,effort:`추론 강도`,mode:`승인`,soon:`곧 지원`,efforts:{low:`낮음`,medium:`중간`,high:`높음`,xhigh:`매우 높음`,max:`최대`},modes:{browser:`브라우저만`,auto:`자동 승인`},modeDesc:{browser:`Nabitab 브라우저 도구만 씁니다. 그 밖의 도구는 모두 거절합니다.`,auto:`브라우저 밖의 도구까지 Claude Code가 판단해 허용합니다.`},send:`보내기`,stop:`정지`,thinking:`생각하는 중…`,stopped:`멈췄습니다`,failed:`문제가 생겼습니다`,seconds:e=>`${e}초`,hostOff:`Nabitab 도우미가 연결되어 있지 않습니다. 이 명령을 PowerShell에 붙여 넣은 뒤 패널을 다시 여세요.`,copy:`복사`,copied:`복사됨`,tools:{navigate:`열기`,text:`읽기`,snapshot:`화면 살펴보기`,click:`클릭`,type:`입력`,paste:`붙여넣기`,press:`키 누르기`,screenshot:`캡처`,scroll:`스크롤`,wait:`기다리기`,extract:`수집`,collect:`수집`,crawl:`둘러보기`,tabs:`탭 확인`,select:`선택`,hover:`마우스 올리기`,upload:`업로드`,handoff:`넘겨주기`,inbox:`전달 항목 확인`,batch:`여러 단계 실행`,eval:`스크립트 실행`}},ja:{tagline:`ログイン済みの Chrome でエージェントが作業します`,placeholder:`エージェントに依頼`,placeholderMore:`続けて依頼`,sugSummary:`このページの要点をまとめて`,sugMail:`受信トレイから重要なメールを探して`,sugFill:`このサイトで代わりに入力して`,sharing:`このタブを共有中`,notSharing:`このタブを共有していません`,shareOn:`共有`,shareOff:`共有をやめる`,cantShare:`このタブは共有できません`,attachTab:`現在のタブを共有`,history:`会話履歴`,newChat:`新しい会話`,more:`その他`,noHistory:`まだ会話がありません`,deleteChat:`削除`,agentWindow:`エージェントのウィンドウを表示`,settings:`設定`,agent:`エージェント`,model:`モデル`,effort:`推論の強さ`,mode:`承認`,soon:`近日対応`,efforts:{low:`低`,medium:`中`,high:`高`,xhigh:`とても高い`,max:`最大`},modes:{browser:`ブラウザのみ`,auto:`自動承認`},modeDesc:{browser:`Nabitab のブラウザツールだけを使います。それ以外はすべて拒否します。`,auto:`ブラウザ以外のツールも Claude Code が判断して許可します。`},send:`送信`,stop:`停止`,thinking:`考えています…`,stopped:`停止しました`,failed:`問題が発生しました`,seconds:e=>`${e}秒`,hostOff:`Nabitab ヘルパーが接続されていません。このコマンドを PowerShell に貼り付けてから、パネルを開き直してください。`,copy:`コピー`,copied:`コピーしました`,tools:{navigate:`開く`,text:`読む`,snapshot:`画面を確認`,click:`クリック`,type:`入力`,paste:`貼り付け`,press:`キー入力`,screenshot:`キャプチャ`,scroll:`スクロール`,wait:`待機`,extract:`収集`,collect:`収集`,crawl:`巡回`,tabs:`タブ確認`,select:`選択`,hover:`ホバー`,upload:`アップロード`,handoff:`引き渡し`,inbox:`送った項目を確認`,batch:`複数の手順を実行`,eval:`スクリプト実行`}},zh:{tagline:`代理在你已登录的 Chrome 中工作`,placeholder:`向代理提出请求`,placeholderMore:`继续提问`,sugSummary:`总结这个页面的要点`,sugMail:`在收件箱里找出重要邮件`,sugFill:`帮我在这个网站上填写`,sharing:`正在共享此标签页`,notSharing:`未共享此标签页`,shareOn:`共享`,shareOff:`停止共享`,cantShare:`此标签页无法共享`,attachTab:`共享当前标签页`,history:`对话记录`,newChat:`新对话`,more:`更多`,noHistory:`还没有对话`,deleteChat:`删除`,agentWindow:`显示代理窗口`,settings:`设置`,agent:`代理`,model:`模型`,effort:`推理强度`,mode:`批准`,soon:`即将支持`,efforts:{low:`低`,medium:`中`,high:`高`,xhigh:`很高`,max:`最高`},modes:{browser:`仅浏览器`,auto:`自动批准`},modeDesc:{browser:`只使用 Nabitab 浏览器工具，其他工具一律拒绝。`,auto:`由 Claude Code 判断是否允许浏览器以外的工具。`},send:`发送`,stop:`停止`,thinking:`思考中…`,stopped:`已停止`,failed:`出了点问题`,seconds:e=>`${e} 秒`,hostOff:`Nabitab 助手未连接。把这条命令粘贴到 PowerShell 中，然后重新打开此面板。`,copy:`复制`,copied:`已复制`,tools:{navigate:`打开`,text:`读取`,snapshot:`查看页面`,click:`点击`,type:`输入`,paste:`粘贴`,press:`按键`,screenshot:`截图`,scroll:`滚动`,wait:`等待`,extract:`收集`,collect:`收集`,crawl:`浏览`,tabs:`查看标签页`,select:`选择`,hover:`悬停`,upload:`上传`,handoff:`交给你`,inbox:`查看发送的项目`,batch:`执行多个步骤`,eval:`运行脚本`}}},f=i(),p=[{id:`opus`,name:`Opus 5.5`},{id:`sonnet`,name:`Sonnet 5.5`},{id:`haiku`,name:`Haiku 5.5`}],ee=[`low`,`medium`,`high`,`xhigh`,`max`],m=[{id:`claude`,name:`Claude Code`,ready:!0},{id:`codex`,name:`Codex`,ready:!1},{id:`gemini`,name:`Gemini CLI`,ready:!1}],h=30,te=2e4,g={type:`spring`,stiffness:520,damping:34},_={whileTap:{scale:.92},whileHover:{scale:1.04},transition:g},v={history:`M3 12a9 9 0 1 0 3-6.7L3 8 M3 3v5h5 M12 7v5l3 2`,plusChat:`M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z M12 9v6 M9 12h6`,more:`M12 5h.01 M12 12h.01 M12 19h.01`,plus:`M12 5v14 M5 12h14`,up:`M12 19V5 M5 12l7-7 7 7`,down:`M6 9l6 6 6-6`,check:`M5 12l5 5L20 7`,x:`M6 6l12 12 M18 6L6 18`,window:`M3 5h18v14H3z M3 9h18`,gear:`M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z`,lines:`M4 6h16 M4 12h10 M4 18h7`,mail:`M3 5h18v14H3z M3 7l9 6 9-6`,pen:`M12 20h9 M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z`,trash:`M3 6h18 M8 6V4h8v2 M6 6l1 14h10l1-14`};function y({n:e,s:t=16}){return(0,f.jsx)(`svg`,{className:`ci`,viewBox:`0 0 24 24`,style:{width:t,height:t},"aria-hidden":`true`,children:v[e].split(` M`).map((e,t)=>(0,f.jsx)(`path`,{d:t?`M${e}`:e},t))})}function b(e){let t=[],n=/\*\*([^*]+)\*\*|`([^`]+)`|\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g,r=0;for(let i;i=n.exec(e);)i.index>r&&t.push(e.slice(r,i.index)),i[1]?t.push((0,f.jsx)(`strong`,{children:i[1]},i.index)):i[2]?t.push((0,f.jsx)(`code`,{children:i[2]},i.index)):t.push((0,f.jsx)(`a`,{href:i[4],target:`_blank`,rel:`noreferrer`,children:i[3]},i.index)),r=n.lastIndex;return r<e.length&&t.push(e.slice(r)),t}function x({text:e}){let t=[],n=e.split(`
`);for(let e=0;e<n.length;){let r=n[e];if(r.startsWith("```")){let r=[];for(e++;e<n.length&&!n[e].startsWith("```");e++)r.push(n[e]);e++,t.push((0,f.jsx)(`pre`,{children:r.join(`
`)},e))}else if(/^\s*([-*]|\d+\.)\s/.test(r)){let i=/^\s*\d+\./.test(r),a=[];for(;e<n.length&&/^\s*([-*]|\d+\.)\s/.test(n[e]);e++)a.push(n[e].replace(/^\s*([-*]|\d+\.)\s/,``));let o=i?`ol`:`ul`;t.push((0,f.jsx)(o,{children:a.map((e,t)=>(0,f.jsx)(`li`,{children:b(e)},t))},e))}else if(r.trim()){let n=/^#{1,4}\s/.test(r);t.push(n?(0,f.jsx)(`p`,{className:`md-h`,children:b(r.replace(/^#+\s/,``))},e):(0,f.jsx)(`p`,{children:b(r)},e)),e++}else e++}return(0,f.jsx)(`div`,{className:`md`,children:t})}function ne(){let e=(0,c.useRef)(null);return(0,c.useEffect)(()=>{let t=e.current;t&&!t.dataset.on&&window.neonGlyphs&&(t.dataset.on=`1`,document.createElement(`canvas`).getContext(`webgl2`)?window.neonGlyphs(t,{mask:u,density:0,maskDensity:.75,maskBoost:.7,cellSize:7,maskScale:1.5,colors:[`#a6f3fa`,`#6fd6f7`,`#5aaef0`,`#3a86ff`,`#7fb2ff`,`#ea6fe0`]}):t.classList.add(`still`))},[]),(0,f.jsx)(`div`,{className:`fly`,ref:e,style:{"--mask":`url(${u})`}})}function S({open:e,onClose:t,className:n,children:i}){return(0,c.useEffect)(()=>{if(!e)return;let n=e=>{e.key===`Escape`&&t()};return addEventListener(`keydown`,n),()=>removeEventListener(`keydown`,n)},[e,t]),(0,f.jsx)(o,{children:e&&(0,f.jsxs)(f.Fragment,{children:[(0,f.jsx)(r.div,{className:`scrim`,onClick:t,initial:{opacity:0},animate:{opacity:1},exit:{opacity:0}}),(0,f.jsx)(r.div,{className:`menu ${n}`,initial:{opacity:0,y:8,scale:.97},animate:{opacity:1,y:0,scale:1},exit:{opacity:0,y:6,scale:.98},transition:g,children:i})]})})}function C(e,t){let n=t.replace(/^mcp__nabitab__/,``);return e.tools[n]||n}var w=e=>!e.startsWith(`mcp__`);function T({tools:e,t}){let n=e.filter(e=>!w(e.name));return n.length?(0,f.jsx)(r.div,{className:`steps`,layout:!0,initial:{opacity:0,y:6},animate:{opacity:1,y:0},transition:g,children:(0,f.jsx)(o,{initial:!1,children:n.map(e=>(0,f.jsxs)(r.div,{className:`step ${e.state}`,layout:!0,initial:{opacity:0,x:-6},animate:{opacity:1,x:0},transition:g,children:[(0,f.jsx)(`span`,{className:`mark`,children:(0,f.jsx)(o,{mode:`wait`,initial:!1,children:e.state===`run`?(0,f.jsx)(r.span,{className:`spin`,exit:{scale:0,opacity:0}},`r`):(0,f.jsx)(r.span,{initial:{scale:0},animate:{scale:1},transition:{type:`spring`,stiffness:700,damping:18},children:(0,f.jsx)(y,{n:e.state===`ok`?`check`:e.state===`halt`?`more`:`x`,s:12})},`d`)})}),(0,f.jsx)(`span`,{className:`step-name`,children:C(t,e.name)}),e.input&&(0,f.jsx)(`span`,{className:`step-in`,children:e.input})]},e.id))})}):null}function re({m:e,t,onWindow:n}){let i=[];for(let t of e.parts)if(t.k===`tool`){let e=i[i.length-1];Array.isArray(e)?e.push(t):i.push([t])}else t.text.trim()&&i.push(t.text);let a=e.parts.some(e=>e.k===`tool`&&!w(e.name));return(0,f.jsxs)(r.div,{className:`ai`,initial:{opacity:0,y:8},animate:{opacity:1,y:0},transition:g,children:[i.map((e,n)=>Array.isArray(e)?(0,f.jsx)(T,{tools:e,t},n):(0,f.jsx)(x,{text:e},n)),(0,f.jsx)(o,{children:e.status===`run`&&!i.length&&(0,f.jsxs)(r.div,{className:`thinking`,initial:{opacity:0},animate:{opacity:1},exit:{opacity:0},children:[(0,f.jsxs)(`span`,{className:`dots`,children:[(0,f.jsx)(`i`,{}),(0,f.jsx)(`i`,{}),(0,f.jsx)(`i`,{})]}),t.thinking]})}),e.status===`error`&&(0,f.jsxs)(`div`,{className:`ai-err`,children:[t.failed,e.error?`: ${e.error}`:``]}),e.status===`stopped`&&(0,f.jsx)(`div`,{className:`ai-note`,children:t.stopped}),e.status===`done`&&(a||e.ms)&&(0,f.jsxs)(r.div,{className:`ai-foot`,initial:{opacity:0},animate:{opacity:1},children:[e.ms?(0,f.jsx)(`span`,{children:t.seconds(Math.max(1,Math.round(e.ms/1e3)))}):null,a&&(0,f.jsxs)(`button`,{className:`link`,onClick:n,children:[t.agentWindow,` ↗`]})]})]})}function E(){let[e,t]=(0,c.useState)(`en`),[i,a]=(0,c.useState)(!0),s=d[e],[l,u]=(0,c.useState)([]),[v,b]=(0,c.useState)(null),[x,C]=(0,c.useState)([]),[w,T]=(0,c.useState)({model:`sonnet`,effort:`medium`,mode:`browser`}),[E,ie]=(0,c.useState)(``),[D,ae]=(0,c.useState)(!1),[O,oe]=(0,c.useState)(null),[k,se]=(0,c.useState)(!0),[A,j]=(0,c.useState)(``),[ce,le]=(0,c.useState)(!1),M=(0,c.useRef)(null),ue=(0,c.useRef)(null),N=(0,c.useRef)(null),P=(0,c.useRef)(null);P.current=v,(0,c.useEffect)(()=>{n(`state`).then(e=>{t(e.lang),a(e.connected)},()=>a(!1)),chrome.storage.local.get([`chatSessions`,`chatOpts`]).then(e=>{C(e.chatSessions||[]),e.chatOpts&&T(t=>({...t,...e.chatOpts}))})},[]),(0,c.useEffect)(()=>{document.documentElement.lang=e},[e]),(0,c.useEffect)(()=>{let e,t=async()=>{e??=(await chrome.windows.getCurrent()).id;let[t]=await chrome.tabs.query({active:!0,windowId:e});if(!t?.id)return oe(null);oe({id:t.id,title:t.title||t.url||``,url:t.url||``,icon:t.favIconUrl,ok:/^https?:/.test(t.url||``)})};t();let n=()=>t(),r=(e,n)=>{(n.title||n.url||n.favIconUrl||n.status===`complete`)&&t()};return chrome.tabs.onActivated.addListener(n),chrome.tabs.onUpdated.addListener(r),()=>{chrome.tabs.onActivated.removeListener(n),chrome.tabs.onUpdated.removeListener(r)}},[]),(0,c.useLayoutEffect)(()=>{let e=ue.current;e&&e.scrollTo({top:e.scrollHeight,behavior:`smooth`})},[l]),(0,c.useLayoutEffect)(()=>{let e=N.current;e&&(e.style.height=`auto`,e.style.height=`${Math.min(e.scrollHeight,160)}px`)},[E]);let F=e=>{let t={...w,...e};T(t),chrome.storage.local.set({chatOpts:t})},I=(e,t)=>{let n=t.find(e=>e.role===`user`),r=t.map(e=>e.role===`assistant`&&e.status===`run`?{...e,status:`stopped`}:e);C(t=>{let i=[{id:e,title:(n?.text||``).slice(0,60),at:Date.now(),msgs:r},...t.filter(t=>t.id!==e)].slice(0,h);return chrome.storage.local.set({chatSessions:i}),i})},L=e=>u(t=>{let n=t[t.length-1];return n?.role===`assistant`?[...t.slice(0,-1),e(n)]:t}),R=e=>{if(e.t===`init`&&typeof e.session==`string`)return b(e.session);L(t=>{let n=[...t.parts],r=n[n.length-1]?.k===`text`?n[n.length-1]:null;if(e.t===`block`)n.push({k:`text`,text:``});else if(e.t===`delta`)r?n[n.length-1]={k:`text`,text:r.text+String(e.text||``)}:n.push({k:`text`,text:String(e.text||``)});else if(e.t===`tool`)n.push({k:`tool`,id:String(e.id),name:String(e.name),input:String(e.input||``),state:`run`});else if(e.t===`toolDone`){let t=n.findIndex(t=>t.k===`tool`&&t.id===e.id);t>=0&&(n[t]={...n[t],state:e.error?`err`:`ok`})}else if(e.t===`result`)return!n.some(e=>e.k===`text`&&e.text.trim())&&typeof e.text==`string`&&n.push({k:`text`,text:e.text}),{...t,parts:n,ms:Number(e.ms)||void 0};return{...t,parts:n}})},de=()=>{if(M.current)return M.current;let e=chrome.runtime.connect({name:`nabitab-chat`});return e.onMessage.addListener(e=>{if(e.ev)return R(e.ev);e.done&&(ae(!1),u(t=>{let n=t[t.length-1];if(n?.role!==`assistant`)return t;let r=e.result?.stopped?`stopped`:e.ok&&!e.result?.error?`done`:`error`,i=e.ok?e.result?.error?String(e.result.text||``):void 0:String(e.error||``),a=[...t.slice(0,-1),{...n,status:r,error:i,parts:n.parts.map(e=>e.k===`tool`&&e.state===`run`?{...e,state:r===`stopped`?`halt`:`err`}:e)}],o=P.current;return o&&I(o,a),a}))}),e.onDisconnect.addListener(()=>{M.current=null,ae(!1)}),M.current=e,e},z=async()=>{if(!k||!O?.ok)return``;let[e]=await chrome.scripting.executeScript({target:{tabId:O.id},func:e=>(document.body?.innerText||``).slice(0,e),args:[te]}).catch(()=>[]);return e?.result?String(e.result):``},B=async(e=E)=>{let t=e.trim();if(!t||D)return;ie(``),j(``);let n=k&&O?.ok?{title:O.title,url:O.url}:void 0;u(e=>[...e,{role:`user`,text:t,tab:n},{role:`assistant`,parts:[],status:`run`}]),ae(!0);let r=await z(),i=n&&r?`${t}\n\n<shared_tab title=${JSON.stringify(n.title)} url=${JSON.stringify(n.url)}>\n${r}\n</shared_tab>`:t;de().postMessage({send:{prompt:i,session:P.current,model:w.model,effort:w.effort,mode:w.mode===`auto`?`auto`:`browser`}})},V=()=>M.current?.postMessage({stop:!0}),H=()=>{D&&V(),u([]),b(null),j(``),N.current?.focus()},fe=e=>{D||(u(e.msgs),b(e.id),j(``))},U=e=>{C(t=>{let n=t.filter(t=>t.id!==e);return chrome.storage.local.set({chatSessions:n}),n}),e===v&&H()},W=()=>n(`focus`,{name:`sidechat`}).catch(()=>{}),G=l.length===0,pe=x.find(e=>e.id===v)?.title||(l[0]?.role===`user`?l[0].text:``),K=p.find(e=>e.id===w.model)||p[1];return(0,f.jsxs)(`div`,{className:`side ${D?`busy`:``}`,children:[(0,f.jsx)(`div`,{className:`aura`,"aria-hidden":`true`}),(0,f.jsxs)(`header`,{className:`hd`,children:[(0,f.jsx)(o,{children:!G&&(0,f.jsxs)(r.div,{className:`hd-title`,initial:{opacity:0,x:-8},animate:{opacity:1,x:0},exit:{opacity:0,x:-8},transition:g,children:[(0,f.jsx)(`span`,{className:`word-sm`,children:`nabitab`}),(0,f.jsx)(`span`,{className:`hd-sub`,children:pe})]})}),(0,f.jsx)(`span`,{className:`grow`}),(0,f.jsx)(r.button,{className:`ib`,title:s.history,"aria-label":s.history,onClick:()=>j(A===`history`?``:`history`),..._,children:(0,f.jsx)(y,{n:`history`,s:17})}),(0,f.jsx)(r.button,{className:`ib`,title:s.newChat,"aria-label":s.newChat,onClick:H,..._,children:(0,f.jsx)(y,{n:`plusChat`,s:17})}),(0,f.jsx)(r.button,{className:`ib`,title:s.more,"aria-label":s.more,onClick:()=>j(A===`more`?``:`more`),..._,children:(0,f.jsx)(y,{n:`more`,s:17})})]}),(0,f.jsxs)(S,{open:A===`history`,onClose:()=>j(``),className:`top`,children:[(0,f.jsx)(`div`,{className:`sec`,children:s.history}),x.length===0&&(0,f.jsx)(`div`,{className:`none`,children:s.noHistory}),(0,f.jsx)(`div`,{className:`hist`,children:x.map((t,n)=>(0,f.jsxs)(r.div,{className:`mi hist-row ${t.id===v?`on`:``}`,initial:{opacity:0,y:4},animate:{opacity:1,y:0},transition:{...g,delay:n*.02},onClick:()=>fe(t),children:[(0,f.jsx)(`span`,{className:`hist-t`,children:t.title||`…`}),(0,f.jsx)(`span`,{className:`hist-d`,children:new Date(t.at).toLocaleDateString(e,{month:`short`,day:`numeric`})}),(0,f.jsx)(`button`,{className:`ib xs`,title:s.deleteChat,"aria-label":s.deleteChat,onClick:e=>{e.stopPropagation(),U(t.id)},children:(0,f.jsx)(y,{n:`trash`,s:13})})]},t.id))})]}),(0,f.jsxs)(S,{open:A===`more`,onClose:()=>j(``),className:`top right`,children:[(0,f.jsxs)(`button`,{className:`mi`,onClick:()=>{j(``),W()},children:[(0,f.jsx)(y,{n:`window`,s:14}),s.agentWindow]}),(0,f.jsxs)(`button`,{className:`mi`,onClick:()=>{j(``),chrome.runtime.openOptionsPage()},children:[(0,f.jsx)(y,{n:`gear`,s:14}),s.settings]})]}),(0,f.jsxs)(`div`,{className:`body`,ref:ue,children:[(0,f.jsxs)(r.div,{className:`hero`,"aria-hidden":!G,animate:G?{opacity:1,scale:1,filter:`blur(0px)`,display:`flex`}:{opacity:0,scale:.92,filter:`blur(6px)`,transitionEnd:{display:`none`}},transition:{duration:.45,ease:[.22,1,.36,1]},children:[(0,f.jsx)(ne,{}),(0,f.jsx)(r.div,{className:`word`,initial:{opacity:0,letterSpacing:`0.3em`},animate:{opacity:1,letterSpacing:`0.04em`},transition:{duration:.9,ease:[.22,1,.36,1]},children:`nabitab`}),(0,f.jsx)(r.div,{className:`tag`,initial:{opacity:0,y:6},animate:{opacity:1,y:0},transition:{delay:.35,duration:.5},children:s.tagline})]}),(0,f.jsx)(`div`,{className:`msgs`,children:l.map((e,t)=>e.role===`user`?(0,f.jsxs)(r.div,{className:`me`,initial:{opacity:0,y:10,scale:.97},animate:{opacity:1,y:0,scale:1},transition:g,children:[e.tab&&(0,f.jsx)(`div`,{className:`me-tab`,children:e.tab.title}),e.text]},t):(0,f.jsx)(re,{m:e,t:s,onWindow:W},t))})]}),(0,f.jsx)(o,{children:G&&i&&(0,f.jsx)(r.div,{className:`sug`,exit:{opacity:0,y:8,transition:{duration:.18}},children:[[`lines`,s.sugSummary],[`mail`,s.sugMail],[`pen`,s.sugFill]].map(([e,t],n)=>(0,f.jsxs)(r.button,{className:`chip`,onClick:()=>B(t),initial:{opacity:0,y:12},animate:{opacity:1,y:0},transition:{...g,delay:.25+n*.07},whileHover:{x:3},whileTap:{scale:.97},children:[(0,f.jsx)(y,{n:e,s:15}),t]},t))})}),(0,f.jsx)(o,{children:!i&&(0,f.jsxs)(r.div,{className:`off`,initial:{opacity:0,y:10},animate:{opacity:1,y:0},exit:{opacity:0},children:[(0,f.jsx)(`p`,{children:s.hostOff}),(0,f.jsxs)(`div`,{className:`off-cmd`,children:[(0,f.jsx)(`code`,{children:`irm https://nabitab.set-up.cloud/install.ps1 | iex`}),(0,f.jsx)(`button`,{className:`pill white`,onClick:()=>navigator.clipboard.writeText(`irm https://nabitab.set-up.cloud/install.ps1 | iex`).then(()=>{le(!0),setTimeout(()=>le(!1),1500)}),children:ce?s.copied:s.copy})]})]})}),(0,f.jsxs)(r.div,{className:`cp`,layout:!0,transition:g,children:[(0,f.jsx)(o,{initial:!1,children:O&&(0,f.jsx)(r.div,{className:`share`,initial:{height:0,opacity:0},animate:{height:`auto`,opacity:1},exit:{height:0,opacity:0},transition:g,children:(0,f.jsxs)(`div`,{className:`share-in`,children:[O.icon?(0,f.jsx)(`img`,{className:`fav`,src:O.icon,alt:``}):(0,f.jsx)(`span`,{className:`fav blank`}),(0,f.jsx)(`span`,{className:`share-t ${k&&O.ok?``:`off`}`,children:O.ok?k?s.sharing:s.notSharing:s.cantShare}),O.ok&&(0,f.jsx)(r.button,{className:`pill xs`,onClick:()=>se(!k),..._,children:k?s.shareOff:s.shareOn})]})})}),(0,f.jsxs)(`div`,{className:`row`,children:[(0,f.jsxs)(`div`,{className:`plus-wrap`,children:[(0,f.jsx)(r.button,{className:`ib round`,"aria-label":s.attachTab,title:s.attachTab,onClick:()=>j(A===`plus`?``:`plus`),animate:{rotate:A===`plus`?45:0},..._,children:(0,f.jsx)(y,{n:`plus`,s:17})}),(0,f.jsx)(S,{open:A===`plus`,onClose:()=>j(``),className:`bottom left`,children:(0,f.jsxs)(`button`,{className:`mi`,disabled:!O?.ok,onClick:()=>{se(!k),j(``)},children:[(0,f.jsx)(`span`,{className:`tick`,children:k&&O?.ok&&(0,f.jsx)(y,{n:`check`,s:13})}),s.attachTab]})})]}),(0,f.jsx)(`textarea`,{ref:N,rows:1,value:E,placeholder:G?s.placeholder:s.placeholderMore,onChange:e=>ie(e.target.value),onKeyDown:e=>{e.key===`Enter`&&!e.shiftKey&&!e.nativeEvent.isComposing&&(e.preventDefault(),B())}})]}),(0,f.jsxs)(`div`,{className:`row tools`,children:[(0,f.jsxs)(`div`,{className:`rel`,children:[(0,f.jsxs)(r.button,{className:`pill`,onClick:()=>j(A===`model`?``:`model`),..._,children:[`Claude Code · `,K.name,(0,f.jsx)(y,{n:`down`,s:12})]}),(0,f.jsxs)(S,{open:A===`model`,onClose:()=>j(``),className:`bottom left wide`,children:[(0,f.jsx)(`div`,{className:`sec`,children:s.agent}),m.map(e=>(0,f.jsxs)(`button`,{className:`mi ${e.ready?`on`:``}`,disabled:!e.ready,children:[(0,f.jsx)(`span`,{className:`tick`,children:e.ready&&(0,f.jsx)(y,{n:`check`,s:13})}),e.name,!e.ready&&(0,f.jsx)(`span`,{className:`soon`,children:s.soon})]},e.id)),(0,f.jsx)(`div`,{className:`sec`,children:s.model}),p.map(e=>(0,f.jsxs)(`button`,{className:`mi ${w.model===e.id?`on`:``}`,onClick:()=>F({model:e.id}),children:[(0,f.jsx)(`span`,{className:`tick`,children:w.model===e.id&&(0,f.jsx)(y,{n:`check`,s:13})}),e.name]},e.id)),(0,f.jsx)(`div`,{className:`sec`,children:s.effort}),(0,f.jsx)(`div`,{className:`seg`,children:ee.map(e=>(0,f.jsxs)(`button`,{className:w.effort===e?`on`:``,onClick:()=>F({effort:e}),children:[w.effort===e&&(0,f.jsx)(r.span,{layoutId:`seg-on`,className:`seg-on`,transition:g}),(0,f.jsx)(`span`,{className:`seg-t`,children:s.efforts[e]})]},e))})]})]}),(0,f.jsxs)(`div`,{className:`rel`,children:[(0,f.jsxs)(r.button,{className:`pill`,onClick:()=>j(A===`mode`?``:`mode`),..._,children:[s.modes[w.mode]||s.modes.browser,(0,f.jsx)(y,{n:`down`,s:12})]}),(0,f.jsxs)(S,{open:A===`mode`,onClose:()=>j(``),className:`bottom left wide`,children:[(0,f.jsx)(`div`,{className:`sec`,children:s.mode}),[`browser`,`auto`].map(e=>(0,f.jsxs)(`button`,{className:`mi col ${w.mode===e?`on`:``}`,onClick:()=>{F({mode:e}),j(``)},children:[(0,f.jsxs)(`span`,{className:`mi-top`,children:[(0,f.jsx)(`span`,{className:`tick`,children:w.mode===e&&(0,f.jsx)(y,{n:`check`,s:13})}),s.modes[e]]}),(0,f.jsx)(`span`,{className:`mi-desc`,children:s.modeDesc[e]})]},e))]})]}),(0,f.jsx)(`span`,{className:`grow`}),(0,f.jsx)(o,{mode:`popLayout`,initial:!1,children:D?(0,f.jsx)(r.button,{className:`go stop`,"aria-label":s.stop,title:s.stop,onClick:V,initial:{scale:.4,opacity:0,rotate:-90},animate:{scale:1,opacity:1,rotate:0},exit:{scale:.4,opacity:0},transition:g,whileTap:{scale:.9},children:(0,f.jsx)(`i`,{className:`sq`})},`stop`):(0,f.jsx)(r.button,{className:`go ${E.trim()?`ready`:``}`,"aria-label":s.send,title:s.send,onClick:()=>B(),initial:{scale:.4,opacity:0,rotate:90},animate:{scale:1,opacity:1,rotate:0},exit:{scale:.4,opacity:0},transition:g,whileTap:{scale:.9},children:(0,f.jsx)(y,{n:`up`,s:16})},`send`)})]})]})]})}(0,l.createRoot)(document.getElementById(`root`)).render((0,f.jsx)(c.StrictMode,{children:(0,f.jsx)(s,{reducedMotion:`user`,children:(0,f.jsx)(E,{})})}));