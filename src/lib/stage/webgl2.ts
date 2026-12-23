/**
 * 火の核の WebGL2 版（WebGPU が使えないブラウザ向け）。依存ライブラリなし。
 *
 * 粒は状態を持たず、形は頂点シェーダーが乱数シードと形の番号から毎フレーム算出する（約2万粒）。
 * 空・星・火の核をリニアの半精度バッファに描き、ブルーム（縮小しながらぼかして足し戻す）を
 * 掛けてから sRGB に戻して画面に出す。ブルームの手順と係数は webgpu.ts と揃えてある。
 * 共通の状態（スクロール・配置・入力・品質）は scene.ts が持つ。
 */

import { createJourneyGl } from './journey-gl';
import { CAMERA_Z, FIRE, FOV, LAST_SHAPE, SUN, type FrameState, type StageRenderer } from './scene';
import { EARTH_N, GEO_GLSL, SHAPES_GLSL } from './geo';

const NOISE = /* glsl */ `
// Ashima Arts / Stefan Gustavson の 3D simplex noise（MIT）
vec3 mod289(vec3 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 mod289(vec4 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 permute(vec4 x){return mod289(((x*34.0)+10.0)*x);}
vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-0.85373472095314*r;}
float snoise(vec3 v){
  const vec2 C=vec2(1.0/6.0,1.0/3.0);
  const vec4 D=vec4(0.0,0.5,1.0,2.0);
  vec3 i=floor(v+dot(v,C.yyy));
  vec3 x0=v-i+dot(i,C.xxx);
  vec3 g=step(x0.yzx,x0.xyz);
  vec3 l=1.0-g;
  vec3 i1=min(g.xyz,l.zxy);
  vec3 i2=max(g.xyz,l.zxy);
  vec3 x1=x0-i1+C.xxx;
  vec3 x2=x0-i2+C.yyy;
  vec3 x3=x0-D.yyy;
  i=mod289(i);
  vec4 p=permute(permute(permute(i.z+vec4(0.0,i1.z,i2.z,1.0))+i.y+vec4(0.0,i1.y,i2.y,1.0))+i.x+vec4(0.0,i1.x,i2.x,1.0));
  float n_=0.142857142857;
  vec3 ns=n_*D.wyz-D.xzx;
  vec4 j=p-49.0*floor(p*ns.z*ns.z);
  vec4 x_=floor(j*ns.z);
  vec4 y_=floor(j-7.0*x_);
  vec4 x=x_*ns.x+ns.yyyy;
  vec4 y=y_*ns.x+ns.yyyy;
  vec4 h=1.0-abs(x)-abs(y);
  vec4 b0=vec4(x.xy,y.xy);
  vec4 b1=vec4(x.zw,y.zw);
  vec4 s0=floor(b0)*2.0+1.0;
  vec4 s1=floor(b1)*2.0+1.0;
  vec4 sh=-step(h,vec4(0.0));
  vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy;
  vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
  vec3 p0=vec3(a0.xy,h.x);
  vec3 p1=vec3(a0.zw,h.y);
  vec3 p2=vec3(a1.xy,h.z);
  vec3 p3=vec3(a1.zw,h.w);
  vec4 norm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));
  p0*=norm.x;p1*=norm.y;p2*=norm.z;p3*=norm.w;
  vec4 m=max(0.5-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.0);
  m=m*m;
  return 105.0*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
}
`;

const EMBER_VERT = /* glsl */ `
uniform float uTime;
uniform float uState;
uniform float uIgnite;
uniform float uBurst;
uniform float uPixel;
uniform float uSize;
uniform float uSnap;
uniform float uOpacity;
uniform vec3 uPointer;
uniform float uPointerOn;
uniform float uRise;
uniform float uHorizon;
uniform float uAspect;
in vec3 position;
in vec4 aSeed;
uniform mat4 uModel;
uniform mat4 uViewProj;
// 形 3 網の地球の表（128 × 64。geo.ts の EARTH_N 個）。読み込むまでは uEarthReady = 0
uniform highp sampler2D uEarth;
uniform float uEarthReady;
out float vHeat;
out float vAlpha;
out vec4 vTint;

#define PI 3.14159265359
${NOISE}

vec3 sphereDir(float u, float v){
  float th = u * 2.0 * PI;
  float z = v * 2.0 - 1.0;
  float r = sqrt(max(0.0, 1.0 - z * z));
  return vec3(r * cos(th), z, r * sin(th));
}
mat2 rot(float a){ float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }

// 形の中の色（形 3・5 が書く。rgb はリニア、a は混ぜる量）
vec4 gTint;
vec4 earthAt(float idx){ int i = int(idx); return texelFetch(uEarth, ivec2(i % 128, i / 128), 0); }
float earthReady(){ return uEarthReady; }
${GEO_GLSL}
${SHAPES_GLSL}

// a: 1つ目の乱数（aSeed） / b: 2つ目の乱数（position に入れてある）。いずれも 0〜1
// 戻り値の w は不透明度（コロナや火の粉が外へ抜けるにつれて消える）
vec4 baseShape(int i, vec4 a, vec3 b){
  if (i == 0) {
    // 燃える球体。中心ほど密な塊 + 18% はコロナとして外へ噴き出し続ける
    vec3 d = sphereDir(a.x, a.y);
    if (a.w > 0.82) {
      float life = fract(b.x + uTime * (0.05 + b.y * 0.07));
      return vec4(d * (1.5 + life * 1.6), (1.0 - life) * 0.9);
    }
    return vec4(d * 1.5 * pow(a.z, 0.55), 1.0);
  }
  if (i == 1) {
    // 傾いた輪と小さな芯
    vec3 p;
    if (a.w < 0.16) {
      p = sphereDir(a.x, a.y) * 0.42 * pow(a.z, 0.33);
    } else {
      float th = a.x * 2.0 * PI + uTime * 0.05;
      float rr = 2.05 + (b.x - 0.5) * 0.28 * (0.6 + a.z);
      p = vec3(cos(th) * rr, (b.y - 0.5) * 0.12, sin(th) * rr);
    }
    p.yz = rot(1.15) * p.yz;
    p.xy = rot(-0.28) * p.xy;
    return vec4(p, 1.0);
  }
  if (i == 2) {
    // 3つの火を三角形に置く
    float k = floor(a.w * 3.0);
    float ang = k * 2.0944 + 1.5708;
    vec3 c = vec3(cos(ang) * 1.45, sin(ang) * 1.35 - 0.15, 0.0);
    return vec4(c + sphereDir(a.x, a.y) * 0.68 * pow(a.z, 0.42), 1.0);
  }
  if (i == 3) return earthShape(a, b, uTime);
  if (i == 4) {
    // 傾きの違う4本の軌道
    float k = floor(a.w * 4.0);
    float th = a.x * 2.0 * PI + uTime * (0.06 + k * 0.025) * (mod(k, 2.0) * 2.0 - 1.0);
    float rr = 1.0 + k * 0.42 + (b.x - 0.5) * 0.05;
    vec3 p = vec3(cos(th) * rr, (b.y - 0.5) * 0.04, sin(th) * rr);
    p.yz = rot(0.5 + k * 0.33) * p.yz;
    p.xz = rot(k * 0.85) * p.xz;
    return vec4(p, 1.0);
  }
  if (i == 5) return cityShape(a, b, uTime);
  if (i == 6) {
    // 画面全体に漂う火の粉。ゆっくり昇り、上で消えて下から戻る
    float y = fract(a.y + uTime * (0.006 + a.z * 0.01));
    // 4割だけを灯し、残りは消しておく（全粒だと画面がざらつく）
    return vec4((a.x - 0.5) * 13.0, (y - 0.5) * 8.0, (b.x - 0.5) * 4.0, sin(y * PI) * step(0.6, b.y));
  }
  // 7: 立ちのぼる炎。粒は根元から先端へ流れ続ける
  float life = fract(a.x + uTime * (0.16 + a.w * 0.22));
  float h = pow(life, 0.85);
  float rad = (1.0 - h) * 0.9 * pow(a.y, 0.55) + 0.03;
  float th = a.z * 2.0 * PI;
  vec3 p = vec3(cos(th) * rad, h * 3.5 - 1.7, sin(th) * rad);
  p.x += sin(h * 5.0 - uTime * 2.2 + b.x * 2.0) * 0.16 * h;
  return vec4(p, (1.0 - life) * 1.15);
}

// 7 フィナーレ（webgpu.ts の finale() と同じ式）
vec4 finale(vec4 a, vec3 b){
  float hh = ${(Math.tan(FOV / 2) * CAMERA_Z).toFixed(4)};
  float hw = hh * uAspect;
  float g = floor(a.w * 14.0);
  if (g >= 6.0) {
    float tw = pow(0.5 + 0.5 * sin(uTime * (0.8 + b.x * 3.0) + b.y * 40.0), 10.0);
    return vec4((a.x - 0.5) * 2.1 * hw, (a.y - 0.5) * 2.1 * hh, (a.z - 0.5) * 2.0, (0.12 + tw * 1.3) * (1.0 - uRise) * (uAspect > 1.0 ? 1.0 : 0.4));
  }
  vec3 wideA[7] = vec3[7](vec3(0.80, 0.60, 0.26), vec3(0.47, 0.80, 0.20), vec3(0.87, 0.15, 0.16), vec3(0.60, 0.25, 0.16), vec3(0.42, 0.33, 0.17), vec3(0.78, -0.12, 0.13), vec3(0.55, -0.30, 0.20));
  vec3 tallA[7] = vec3[7](vec3(0.55, 0.86, 0.12), vec3(-0.55, 0.88, 0.09), vec3(0.00, 0.92, 0.07), vec3(-0.82, 0.68, 0.07), vec3(0.82, 0.66, 0.07), vec3(-0.25, 0.72, 0.05), vec3(0.25, 0.70, 0.09));
  int gi = int(g);
  vec3 anchor = uAspect > 1.0 ? wideA[gi] : tallA[gi];
  vec4 local = baseShape(gi, vec4(a.xyz, fract(a.w * 14.0)), b);
  // フィナーレの小さな形は淡い銀青のまま（地球と街の色は付けない）
  gTint = vec4(0.0);
  // 地球（日本を正面に保つ）と街（大通りの向きを保つ）は回さない
  vec2 xz = (gi == 3 || gi == 5) ? local.xz : rot(uTime * 0.25 + g * 0.9) * local.xz;
  float per = 8.0 + fract(sin(g * 12.9898) * 43758.5453) * 7.0;
  float ph = fract(uTime / per + fract(g * 0.618));
  float vis = smoothstep(0.0, 0.2, ph) * (1.0 - smoothstep(0.35, 0.55, ph));
  vec3 p = vec3(anchor.x * hw, anchor.y * hh, 0.0) + vec3(xz.x, local.y, xz.y) * anchor.z;
  return vec4(p, local.w * 0.15 * vis * (1.0 - uRise * 0.4));
}
vec4 shape(int i, vec4 a, vec3 b){
  return i == 7 ? finale(a, b) : baseShape(i, a, b);
}

void main(){
  vec4 a = aSeed;
  vec3 b = position;

  float s = clamp(uState, 0.0, ${LAST_SHAPE}.0);
  int i0 = int(floor(s));
  int i1 = min(i0 + 1, ${LAST_SHAPE});
  // 粒ごとに出発を少しずらして、群れが流れるように形を移す
  float f = fract(s);
  float st = clamp((f - a.w * 0.3) / 0.7, 0.0, 1.0);
  float t = st * st * (3.0 - 2.0 * st);
  if (uSnap > 0.5) t = step(0.5, f);

  // 形を移していないとき（t が 0 か 1）は片方だけ算出する
  gTint = vec4(0.0);
  vec4 A = t < 1.0 ? shape(i0, a, b) : vec4(0.0);
  vec4 tintA = gTint;
  gTint = vec4(0.0);
  vec4 B = t > 0.0 ? shape(i1, a, b) : A;
  vec4 tintB = t > 0.0 ? gTint : tintA;
  if (t >= 1.0) { A = B; tintA = tintB; }
  vTint = mix(tintA, tintB, t);
  vec3 p = mix(A.xyz, B.xyz, t);
  float alpha = mix(A.w, B.w, t);

  // 点火: 最初は画面下の一点に集まっていて、そこから燃え広がる
  float ig = clamp(uIgnite * 1.5 - a.w * 0.5, 0.0, 1.0);
  ig = ig * ig * (3.0 - 2.0 * ig);

  // 見えない粒（消えかけのコロナ・休んでいる火の粉・点火前）はラスタライズさせない。
  // 加算合成なので、透明でも描けばそのぶん塗りの負荷がかかる
  vAlpha = alpha * ig;
  if (vAlpha * uOpacity < 0.004) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    gl_PointSize = 0.0;
    vHeat = 0.0;
    return;
  }

  // 移動中は外へふくらむ弧を描く
  float transit = sin(t * PI) * (1.0 - uSnap);
  p += normalize(p + 1e-3) * transit * (0.35 + b.z * 0.9);

  // ゆらぎ（炎らしい上向きの流れ）
  float amp = 0.07 + transit * 0.3;
  vec3 q = p * 0.6 + vec3(0.0, -uTime * 0.28, uTime * 0.11);
  p += vec3(snoise(q), snoise(q + 17.3), snoise(q + 41.7)) * amp;

  p = mix(vec3(0.0, -2.6, 0.0) + (b - 0.5) * 0.04, p, ig);

  // クリックの火の粉
  p += normalize(p + 1e-3) * uBurst * (0.4 + b.x * 2.2);

  vec4 world = uModel * vec4(p, 1.0);

  // ポインタの近くの粒は逃げる（z=0 平面上の距離で判定）
  vec2 dl = world.xy - uPointer.xy;
  float dist = length(dl);
  world.xy += normalize(dl + 1e-4) * uPointerOn * 0.85 * exp(-dist * dist * 1.8);

  gl_Position = uViewProj * world;

  // 粒の大きさは形の算出に使っていない乱数の組み合わせで決める
  // （a.z などをそのまま使うと、角度や半径と大きさが連動して片側だけ明るくなる）
  float sizeRand = fract(a.z * 13.37 + b.y * 7.77 + a.w * 3.11);
  float size = uSize * (0.35 + pow(sizeRand, 4.0) * 1.9);
  gl_PointSize = size * uPixel * (10.0 / gl_Position.w);
  // フッター（海）が見えている間は、地平線より下の粒を海に沈める
  float sy = gl_Position.y / gl_Position.w * 0.5 + 0.5;
  gl_PointSize *= mix(1.0, smoothstep(uHorizon - 0.012, uHorizon + 0.004, sy), step(0.001, uHorizon));

  // フィナーレの粒は中心から遠いので、熱さ（色）は粒ごとの乱数にする
  float fin = i0 == 7 ? 1.0 : (i1 == 7 ? t : 0.0);
  vHeat = mix(clamp(1.0 - length(p) / 1.9 + (b.y - 0.5) * 0.5, 0.0, 1.0), 0.25 + 0.75 * b.y, fin);
}
`;

const EMBER_FRAG = /* glsl */ `out vec4 fragColor;

uniform vec3 uCold;
uniform vec3 uWarm;
uniform vec3 uHot;
uniform float uOpacity;
in float vHeat;
in float vAlpha;
in vec4 vTint;
void main(){
  float d = length(gl_PointCoord - 0.5);
  float m = smoothstep(0.5, 0.0, d);
  m *= m;
  vec3 col = mix(uCold, uWarm, smoothstep(0.0, 0.55, vHeat));
  col = mix(col, uHot, smoothstep(0.6, 1.0, vHeat));
  // 形 3・5 の粒は形の中の色（陸の瑠璃・街明かりの琥珀・車の白と赤など）
  col = mix(col, vTint.rgb * 1.3, vTint.a);
  fragColor = vec4(col, m * vAlpha * uOpacity);
}
`;

const SKY_VERT = /* glsl */ `
in vec3 position;
out vec2 vUv;
void main(){
  vUv = position.xy * 0.5 + 0.5;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const SKY_FRAG = /* glsl */ `
uniform vec3 uTop;
uniform vec3 uBottom;
uniform vec3 uGlow;
uniform vec2 uGlowAt;
uniform float uAspect;
uniform float uTime;
uniform float uScroll;
uniform float uRise;
uniform float uHorizon;
uniform float uMoon;
in vec2 vUv;
out vec4 fragColor;
${NOISE}
// 日の出（webgpu.ts の SUNRISE_WGSL と同じ式）
vec3 sunrise(vec3 c, vec2 uv, float aspect, float rise, float h){
  if (rise <= 0.001 && h <= 0.001) return c;
  // 地平より下（フッター）は海。夜空より暗い藍にして、小さな文字を読みやすくする
  float above = h > 0.001 ? smoothstep(h - 0.004, h + 0.004, uv.y) : 1.0;
  vec3 base = mix(c * 0.35 + vec3(0.004, 0.007, 0.022), c, above);
  if (rise <= 0.001) return base;
  // 空全体が夜明けの色へ移る: 地平の金茜 → 中ほどの葡萄色 → 天頂の明け方の藍（文字が読める暗さに留める）
  float t = clamp((uv.y - h) / max(1.0 - h, 0.01), 0.0, 1.0);
  vec3 dawn = mix(vec3(0.5, 0.15, 0.065), vec3(0.16, 0.05, 0.13), smoothstep(0.0, 0.32, t));
  dawn = mix(dawn, vec3(0.035, 0.05, 0.17), smoothstep(0.35, 1.0, t));
  // 地平より下は朝の暗い海
  dawn = mix(vec3(0.03, 0.022, 0.05), dawn, above);
  // 元の空（雲など）を少しだけ残す
  vec3 col = mix(base, dawn + (c - vec3(0.02, 0.025, 0.07)) * 0.25, rise * 0.92);
  // 太陽: 本文の列と火の核のあいだで、地平線（フッターの罫線）の向こうから昇る
  vec2 sun = vec2(${SUN.x.toFixed(3)}, h - ${SUN.below.toFixed(3)} + rise * ${SUN.climb.toFixed(3)});
  vec2 d = (uv - sun) * vec2(aspect, 1.0);
  float r = length(d);
  // 縦長の画面では本文が全幅に広がるので、光だけにして円盤は出さない
  float wide = smoothstep(0.85, 1.1, aspect);
  float k = rise * above;
  // 地平に沿って横に広がる朝の光の帯
  float band = exp(-(uv.y - h) * (uv.y - h) * 324.0) * exp(-abs(d.x) * 1.6);
  col += vec3(1.0, 0.55, 0.22) * band * 0.55 * k;
  col += vec3(1.0, 0.6, 0.28) * exp(-r * r * 22.0) * 0.45 * k * mix(0.5, 1.0, wide);
  col += vec3(1.0, 0.86, 0.6) * (1.0 - smoothstep(0.055, 0.062, r)) * 1.1 * k * wide;
  return col;
}
void main(){
  vec3 col = mix(uBottom, uTop, smoothstep(0.0, 1.0, vUv.y));
  // 地平（画面下端）からにじむ火の色
  col += uGlow * pow(1.0 - vUv.y, 3.0) * 0.55;
  // 火の核の背後に灯る淡い光
  vec2 g = (vUv - uGlowAt) * vec2(uAspect, 1.0);
  col += uGlow * 0.32 * exp(-dot(g, g) * 3.2);
  // ゆっくり流れる薄い雲
  vec3 q = vec3(vUv * vec2(uAspect, 1.0) * 1.6, uTime * 0.02) + vec3(0.0, uScroll * 1.2, 0.0);
  float n = snoise(q) * 0.6;
  col += mix(vec3(0.05, 0.05, 0.11), vec3(0.006, 0.016, 0.026), smoothstep(0.0, 0.3, uMoon)) * smoothstep(0.0, 0.8, n);
  col = sunrise(col, vUv, uAspect, uRise, uHorizon);
  fragColor = vec4(col, 1.0);
}
`;

const STAR_VERT = /* glsl */ `
uniform float uTime;
uniform float uScroll;
uniform float uPixel;
uniform float uRise;
in vec3 position;
in float aPhase;
uniform mat4 uViewProj;
out float vTw;
void main(){
  vec3 p = position;
  p.y = mod(p.y + uScroll * (0.6 + aPhase * 1.4) + 6.0, 12.0) - 6.0;
  gl_Position = uViewProj * vec4(p, 1.0);
  vTw = (0.45 + 0.55 * sin(uTime * (0.6 + aPhase * 1.8) + aPhase * 40.0)) * (1.0 - uRise * 0.75);
  gl_PointSize = (0.8 + aPhase * 1.6) * uPixel;
}
`;

const STAR_FRAG = /* glsl */ `out vec4 fragColor;

in float vTw;
void main(){
  float d = length(gl_PointCoord - 0.5);
  float m = smoothstep(0.5, 0.0, d);
  fragColor = vec4(vec3(0.85, 0.88, 1.0), m * vTw * 0.75);
}
`;

/* ── ブルーム（webgpu.ts の WGSL と同じ手順） ── */
const FULLSCREEN_VERT = /* glsl */ `
in vec2 aPos;
out vec2 vUv;
void main(){
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

const BOX = /* glsl */ `
uniform sampler2D uSrc;
uniform vec2 uTexel;
in vec2 vUv;
out vec4 fragColor;
vec3 box(vec2 uv){
  vec4 o = uTexel.xyxy * vec4(-1.0, -1.0, 1.0, 1.0);
  return 0.25 * (texture(uSrc, uv + o.xy).rgb + texture(uSrc, uv + o.zy).rgb
               + texture(uSrc, uv + o.xw).rgb + texture(uSrc, uv + o.zw).rgb);
}
`;

// 縮小の1段目。明るい部分だけを取り出す（しきい値の手前はなめらかに立ち上げる）
const PREFILTER_FRAG = /* glsl */ `
${BOX}
uniform float uThreshold;
void main(){
  vec3 c = box(vUv);
  float br = max(c.r, max(c.g, c.b));
  float knee = uThreshold * 0.5;
  float soft = clamp(br - uThreshold + knee, 0.0, 2.0 * knee);
  soft = soft * soft / (4.0 * knee + 1e-4);
  c *= max(soft, br - uThreshold) / max(br, 1e-4);
  fragColor = vec4(c, 1.0);
}
`;

const DOWN_FRAG = /* glsl */ `
${BOX}
void main(){ fragColor = vec4(box(vUv), 1.0); }
`;

// 1段小さいバッファを 3x3 のテントで拡大し、加算合成で足し戻す
const UP_FRAG = /* glsl */ `
uniform sampler2D uSrc;
uniform vec2 uTexel;
uniform float uRadius;
in vec2 vUv;
out vec4 fragColor;
void main(){
  vec4 d = uTexel.xyxy * vec4(1.0, 1.0, -1.0, 0.0) * uRadius;
  vec3 s = texture(uSrc, vUv - d.xy).rgb
         + texture(uSrc, vUv - d.wy).rgb * 2.0
         + texture(uSrc, vUv - d.zy).rgb
         + texture(uSrc, vUv + d.zw).rgb * 2.0
         + texture(uSrc, vUv).rgb * 4.0
         + texture(uSrc, vUv + d.xw).rgb * 2.0
         + texture(uSrc, vUv + d.zy).rgb
         + texture(uSrc, vUv + d.wy).rgb * 2.0
         + texture(uSrc, vUv + d.xy).rgb;
  fragColor = vec4(s / 16.0, 1.0);
}
`;

const COMPOSITE_FRAG = /* glsl */ `
uniform sampler2D uScene;
uniform sampler2D uBloom;
uniform float uStrength;
uniform float uAspect;
uniform vec2 uBody;
uniform vec2 uGap;
in vec2 vUv;
out vec4 fragColor;
// 本文の列の背面を少し暗くし、強い光を押さえる（webgpu.ts の readable() と同じ式）
vec3 readable(vec3 c, vec2 uv, float aspect, vec2 body, vec2 gap){
  float x = uv.x;
  float open = smoothstep(gap.x - 0.02, gap.x + 0.16, uv.y) * (1.0 - smoothstep(gap.y - 0.16, gap.y + 0.02, uv.y));
  float m = mix(0.75, 1.0 - smoothstep(0.42, 0.66, x), smoothstep(0.85, 1.1, aspect)) * (1.0 - open);
  vec3 soft = c / (1.0 + c * 0.9);
  vec3 base = mix(c, soft * 0.82, m);
  float lum = dot(base, vec3(0.2126, 0.7152, 0.0722));
  float cut = lum / (0.07 + lum);
  vec3 capped = mix(base * (0.07 / (0.07 + lum)), vec3(0.62, 1.0, 1.62) * 0.07 * cut, 0.85 * cut * cut);
  return mix(base, capped, body.y * (1.0 - open) * (1.0 - smoothstep(body.x, body.x + 0.1, x)));
}
vec3 toSrgb(vec3 c){
  c = clamp(c, 0.0, 1.0);
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}
void main(){
  vec3 c = texture(uScene, vUv).rgb + texture(uBloom, vUv).rgb * uStrength;
  fragColor = vec4(toSrgb(readable(c, vUv, uAspect, uBody, uGap)), 1.0);
}
`;

/** ブルームの係数（webgpu.ts と共通の値） */
export const BLOOM = { levels: 5, threshold: 0.2, radius: 1.0, strength: 0.42, strengthSmall: 0.32 };

type Program = { prog: WebGLProgram; u: Record<string, WebGLUniformLocation | null> };
type Target = { tex: WebGLTexture; fbo: WebGLFramebuffer; w: number; h: number };

export function createWebGL2(canvas: HTMLCanvasElement, small: boolean): StageRenderer | null {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, powerPreference: 'high-performance' });
  if (!gl) return null;
  // 半精度バッファへ描けない環境では 8bit で代用する（ブルームの階調が少し粗くなるだけ）
  const half = !!gl.getExtension('EXT_color_buffer_float') || !!gl.getExtension('EXT_color_buffer_half_float');

  const COUNT = small ? 11000 : 22000;
  const STARS = small ? 500 : 1100;

  const compile = (vs: string, fs: string, names: string[]): Program => {
    const make = (type: number, src: string) => {
      const sh = gl.createShader(type)!;
      gl.shaderSource(sh, `#version 300 es\nprecision highp float;\n${src}`);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh) || 'shader');
      return sh;
    };
    const prog = gl.createProgram()!;
    gl.attachShader(prog, make(gl.VERTEX_SHADER, vs));
    gl.attachShader(prog, make(gl.FRAGMENT_SHADER, fs));
    gl.bindAttribLocation(prog, 0, 'aPos');
    gl.bindAttribLocation(prog, 0, 'position');
    gl.bindAttribLocation(prog, 1, 'aSeed');
    gl.bindAttribLocation(prog, 1, 'aPhase');
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) || 'link');
    const u: Program['u'] = {};
    names.forEach((n) => (u[n] = gl.getUniformLocation(prog, n)));
    return { prog, u };
  };

  let ember: Program, sky: Program, star: Program, prefilter: Program, down: Program, up: Program, composite: Program;
  let journey: ReturnType<typeof createJourneyGl>;
  try {
    ember = compile(EMBER_VERT, EMBER_FRAG, [
      'uTime', 'uState', 'uIgnite', 'uBurst', 'uPixel', 'uSize', 'uSnap', 'uOpacity', 'uPointer', 'uPointerOn', 'uRise', 'uHorizon', 'uAspect',
      'uModel', 'uViewProj', 'uCold', 'uWarm', 'uHot', 'uEarth', 'uEarthReady',
    ]);
    sky = compile(SKY_VERT, SKY_FRAG, ['uTop', 'uBottom', 'uGlow', 'uGlowAt', 'uAspect', 'uTime', 'uScroll', 'uRise', 'uHorizon', 'uMoon']);
    star = compile(STAR_VERT, STAR_FRAG, ['uTime', 'uScroll', 'uPixel', 'uViewProj', 'uRise']);
    prefilter = compile(FULLSCREEN_VERT, PREFILTER_FRAG, ['uSrc', 'uTexel', 'uThreshold']);
    down = compile(FULLSCREEN_VERT, DOWN_FRAG, ['uSrc', 'uTexel']);
    up = compile(FULLSCREEN_VERT, UP_FRAG, ['uSrc', 'uTexel', 'uRadius']);
    composite = compile(FULLSCREEN_VERT, COMPOSITE_FRAG, ['uScene', 'uBloom', 'uStrength', 'uAspect', 'uBody', 'uGap']);
    journey = createJourneyGl(gl, small, half);
  } catch (e) {
    console.warn('[stage] WebGL2 のシェーダーを作れません', e);
    return null;
  }

  /* 頂点 */
  const vao = (setup: () => void) => {
    const v = gl.createVertexArray()!;
    gl.bindVertexArray(v);
    setup();
    gl.bindVertexArray(null);
    return v;
  };
  const buffer = (data: Float32Array, loc: number, size: number) => {
    const b = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
    return b;
  };
  const buffers: WebGLBuffer[] = [];
  const triVao = vao(() => buffers.push(buffer(new Float32Array([-1, -1, 3, -1, -1, 3]), 0, 2)));
  const skyVao = vao(() => buffers.push(buffer(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 0, 3)));

  const starPos = new Float32Array(STARS * 3);
  const starPhase = new Float32Array(STARS);
  for (let i = 0; i < STARS; i++) {
    starPos[i * 3] = (Math.random() - 0.5) * 22;
    starPos[i * 3 + 1] = (Math.random() - 0.5) * 12;
    starPos[i * 3 + 2] = -4 - Math.random() * 6;
    starPhase[i] = Math.random();
  }
  const starVao = vao(() => {
    buffers.push(buffer(starPos, 0, 3));
    buffers.push(buffer(starPhase, 1, 1));
  });

  const seedA = new Float32Array(COUNT * 4);
  const seedB = new Float32Array(COUNT * 3);
  for (let i = 0; i < seedA.length; i++) seedA[i] = Math.random();
  for (let i = 0; i < seedB.length; i++) seedB[i] = Math.random();
  const emberVao = vao(() => {
    buffers.push(buffer(seedB, 0, 3));
    buffers.push(buffer(seedA, 1, 4));
  });

  /* 描画先 */
  const targets: Target[] = [];
  const makeTarget = (w: number, h: number): Target => {
    const tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, half ? gl.RGBA16F : gl.RGBA8, w, h, 0, gl.RGBA, half ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const fbo = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    return { tex, fbo, w, h };
  };
  let scene: Target | null = null;
  let mips: Target[] = [];
  const freeTargets = () => {
    targets.forEach((t) => {
      gl.deleteTexture(t.tex);
      gl.deleteFramebuffer(t.fbo);
    });
    targets.length = 0;
  };

  /* 形 3 網の地球の表。読み込むまでは 1 × 1 の空のテクスチャを結んでおく（シェーダーは uEarthReady で読まない） */
  const earthTex = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, earthTex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 1, 1, 0, gl.RGBA, gl.FLOAT, new Float32Array(4));
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  let earthReady = 0;

  let width = 1;
  let height = 1;
  let ratio = 1;
  let drawCount = COUNT;
  const fire = { cold: FIRE.cold, warm: FIRE.warm, hot: FIRE.hot };

  const bindTarget = (t: Target | null) => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.fbo : null);
    gl.viewport(0, 0, t ? t.w : canvas.width, t ? t.h : canvas.height);
  };
  const fullscreen = (p: Program, src: Target, extra?: () => void) => {
    gl.useProgram(p.prog);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, src.tex);
    gl.uniform1i(p.u.uSrc, 0);
    gl.uniform2f(p.u.uTexel, 1 / src.w, 1 / src.h);
    extra?.();
    gl.bindVertexArray(triVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  return {
    kind: 'webgl2',
    resize(w, h, r) {
      width = w;
      height = h;
      ratio = r;
      canvas.width = Math.max(1, Math.round(w * r));
      canvas.height = Math.max(1, Math.round(h * r));
      freeTargets();
      journey.resize(canvas.width, canvas.height);
      scene = makeTarget(canvas.width, canvas.height);
      targets.push(scene);
      mips = [];
      let mw = canvas.width;
      let mh = canvas.height;
      for (let i = 0; i < BLOOM.levels; i++) {
        mw = Math.max(1, mw >> 1);
        mh = Math.max(1, mh >> 1);
        const t = makeTarget(mw, mh);
        mips.push(t);
        targets.push(t);
      }
    },
    loadJourney: (changed) => void journey.load(changed),
    setCount(fraction) {
      drawCount = Math.round(COUNT * fraction);
    },
    setEarth(data) {
      if (data.length !== EARTH_N * 4) return;
      gl.bindTexture(gl.TEXTURE_2D, earthTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 128, EARTH_N / 128, 0, gl.RGBA, gl.FLOAT, data);
      earthReady = 1;
    },
    render(f: FrameState) {
      if (!scene) return;
      const pixel = ratio * (height / 900);

      /* 1. 空・星・旅の景色・火の核 */
      journey.drawClouds(f.journey, triVao);
      bindTarget(scene);
      gl.disable(gl.BLEND);
      gl.useProgram(sky.prog);
      gl.uniform3fv(sky.u.uTop, f.skyTop);
      gl.uniform3fv(sky.u.uBottom, f.skyBottom);
      gl.uniform3fv(sky.u.uGlow, f.skyGlow);
      gl.uniform2fv(sky.u.uGlowAt, f.glowAt);
      gl.uniform1f(sky.u.uAspect, width / height);
      gl.uniform1f(sky.u.uMoon, f.calm);
      gl.uniform1f(sky.u.uTime, f.time);
      gl.uniform1f(sky.u.uScroll, f.scroll);
      gl.uniform1f(sky.u.uRise, f.sunrise);
      gl.uniform1f(sky.u.uHorizon, f.horizon);
      gl.bindVertexArray(skyVao);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      gl.useProgram(star.prog);
      gl.uniform1f(star.u.uTime, f.time);
      gl.uniform1f(star.u.uScroll, f.scroll * 3);
      gl.uniform1f(star.u.uPixel, ratio);
      gl.uniform1f(star.u.uRise, f.sunrise);
      gl.uniformMatrix4fv(star.u.uViewProj, false, f.viewProj);
      gl.bindVertexArray(starVao);
      gl.drawArrays(gl.POINTS, 0, STARS);
      journey.draw(f.journey, triVao);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);

      const u = ember.u;
      gl.useProgram(ember.prog);
      gl.uniform1f(u.uTime, f.time);
      gl.uniform1f(u.uState, f.state);
      gl.uniform1f(u.uIgnite, f.ignite);
      gl.uniform1f(u.uBurst, f.burst);
      gl.uniform1f(u.uPixel, pixel);
      gl.uniform1f(u.uSize, small ? 3.4 : 2.9);
      gl.uniform1f(u.uSnap, f.snap ? 1 : 0);
      gl.uniform1f(u.uOpacity, f.opacity);
      gl.uniform1f(u.uRise, f.sunrise);
      gl.uniform1f(u.uHorizon, f.horizon);
      gl.uniform1f(u.uAspect, width / height);
      gl.uniform3f(u.uPointer, f.pointer[0], f.pointer[1], 0);
      gl.uniform1f(u.uPointerOn, f.pointerOn);
      gl.uniformMatrix4fv(u.uModel, false, f.model);
      gl.uniformMatrix4fv(u.uViewProj, false, f.viewProj);
      gl.uniform3fv(u.uCold, fire.cold);
      gl.uniform3fv(u.uWarm, fire.warm);
      gl.uniform3fv(u.uHot, fire.hot);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, earthTex);
      gl.uniform1i(u.uEarth, 0);
      gl.uniform1f(u.uEarthReady, earthReady);
      gl.bindVertexArray(emberVao);
      gl.drawArrays(gl.POINTS, 0, drawCount);

      /* 2. ブルーム: 縮小しながらぼかし、拡大しながら足し戻す */
      gl.disable(gl.BLEND);
      bindTarget(mips[0]);
      fullscreen(prefilter, scene, () => gl.uniform1f(prefilter.u.uThreshold, BLOOM.threshold));
      for (let i = 1; i < mips.length; i++) {
        bindTarget(mips[i]);
        fullscreen(down, mips[i - 1]);
      }
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      for (let i = mips.length - 2; i >= 0; i--) {
        bindTarget(mips[i]);
        fullscreen(up, mips[i + 1], () => gl.uniform1f(up.u.uRadius, BLOOM.radius));
      }
      gl.disable(gl.BLEND);

      /* 3. 合成して sRGB で画面へ */
      bindTarget(null);
      gl.useProgram(composite.prog);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, scene.tex);
      gl.uniform1i(composite.u.uScene, 0);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, mips[0].tex);
      gl.uniform1i(composite.u.uBloom, 1);
      gl.uniform1f(composite.u.uStrength, small ? BLOOM.strengthSmall : BLOOM.strength);
      gl.uniform1f(composite.u.uAspect, width / height);
      gl.uniform2f(composite.u.uBody, f.bodyMask[0], f.bodyMask[1]);
      gl.uniform2f(composite.u.uGap, f.gap[0], f.gap[1]);
      gl.bindVertexArray(triVao);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    destroy() {
      freeTargets();
      journey.destroy();
      gl.deleteTexture(earthTex);
      buffers.forEach((b) => gl.deleteBuffer(b));
      [ember, sky, star, prefilter, down, up, composite].forEach((p) => gl.deleteProgram(p.prog));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}
