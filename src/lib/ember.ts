/**
 * ページ全体の背面に固定する three.js のステージ「火の核」。
 *
 * 構成（すべて1枚の <canvas> に描く）:
 *   1. 背景の空 … 全画面の三角形1枚。スクロール位置で「夜 → 暁」へ色が移る
 *   2. 星       … 小さな点。スクロールで少し視差がつく
 *   3. 火の核   … 約2万粒の点群。形はすべて頂点シェーダー内で乱数シードから算出し、
 *                 スクロールに応じて 8 つの形（src/lib/ember-shapes.ts の SHAPES）を順に補間する
 *   4. ブルーム … UnrealBloomPass で火を発光させる
 *
 * スクロールと形の対応は、section の data-ember 属性（形の番号）で決まる。
 * 同じ番号を続けて付ければ、その間は形を保つ（FAQ / 会社概要で使っている）。
 *
 * - ポインタ: 近くの粒が逃げる / クリック: 火の粉が散る
 * - prefers-reduced-motion: 時間を止め、形の切り替えも補間せず即座に行う（ループも回さない）
 * - 描画解像度は CSS ピクセル等倍が上限。フレーム時間を測って QUALITY の段階を自動で上げ下げする
 * - WebGL が使えない環境では null を返し、何も描かない（CSS の背景色だけになる）
 * - 描画に成功すると <html> に has-ember クラスを付ける
 */

import {
  AdditiveBlending,
  MathUtils,
  BufferAttribute,
  BufferGeometry,
  Color,
  Mesh,
  PerspectiveCamera,
  Points,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { SHAPES } from '@/lib/ember-shapes';
import { reducedMotion } from '@/lib/env';

export interface EmberHandle {
  destroy(): void;
}

const LAST_SHAPE = Object.keys(SHAPES).length - 1;

/** 形ごとの配置。[x, y, scale, opacity]。横長画面用と縦長画面用を持つ */
const LAYOUT_WIDE: [number, number, number, number][] = [
  [2.7, 0.4, 0.92, 1.0],
  [2.7, 0.0, 0.9, 0.8],
  [2.3, -0.1, 0.78, 0.75],
  [2.95, 0.0, 0.8, 0.62],
  [3.05, 0.0, 0.82, 0.58],
  [3.4, 0.0, 1.0, 0.8],
  [0.0, 0.0, 1.0, 0.45],
  [2.7, -0.35, 1.0, 1.0],
];
const LAYOUT_TALL: [number, number, number, number][] = [
  // Hero は見出しより上の空いた場所に置く（index.astro のモバイル Hero で上部を空けてある）
  [0.0, 1.85, 0.62, 0.9],
  [0.0, 0.4, 0.62, 0.38],
  [0.0, 0.3, 0.5, 0.36],
  [0.0, 0.0, 0.62, 0.34],
  [0.0, 0.2, 0.62, 0.36],
  [1.25, 0.0, 0.8, 0.3],
  [0.0, 0.0, 0.8, 0.32],
  // Contact は見出しを避けて画面下に置く
  [0.0, -2.0, 0.62, 0.6],
];

/** スクロール位置（0〜1）に対応する空の色。[位置, 上端, 下端, 地平の火] */
const SKY = (
  [
    [0.0, '#04071c', '#0b1033', '#3a1d2a'],
    [0.45, '#060a26', '#121848', '#1e1838'],
    [0.8, '#0c0c2e', '#1d1544', '#33183a'],
    [1.0, '#120d34', '#2c143c', '#6a2a26'],
  ] as const
).map(([at, top, bottom, glow]) => ({ at, top: new Color(top), bottom: new Color(bottom), glow: new Color(glow) }));

/**
 * 描画品質の段階。フレーム時間を測って自動で上げ下げする（下の adaptQuality）。
 * scale … CSS ピクセルに対する描画解像度。火も空もやわらかい光なので、等倍以下でも見た目はほぼ変わらない
 * count … 描く粒の割合（乱数シードはランダムなので先頭から n 個を描けば偏らない）
 */
const QUALITY = [
  { scale: 1.0, count: 1.0 },
  { scale: 0.8, count: 1.0 },
  { scale: 0.66, count: 0.75 },
  { scale: 0.5, count: 0.5 },
];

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
attribute vec4 aSeed;
varying float vHeat;
varying float vAlpha;

#define PI 3.14159265359
${NOISE}

vec3 sphereDir(float u, float v){
  float th = u * 2.0 * PI;
  float z = v * 2.0 - 1.0;
  float r = sqrt(max(0.0, 1.0 - z * z));
  return vec3(r * cos(th), z, r * sin(th));
}
mat2 rot(float a){ float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }

// a: 1つ目の乱数（aSeed） / b: 2つ目の乱数（position に入れてある）。いずれも 0〜1
// 戻り値の w は不透明度（コロナや火の粉が外へ抜けるにつれて消える）
vec4 shape(int i, vec4 a, vec3 b){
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
  if (i == 3) {
    // 4つの星団。7% は隣の星団へ伸びる糸になる
    float k = floor(a.w * 4.0);
    float k2 = mod(k + 1.0, 4.0);
    vec3 c  = vec3(cos(k  * 1.9 + 0.5) * 1.75, sin(k  * 2.4 + 0.3) * 1.5, sin(k  * 1.3) * 0.7);
    vec3 c2 = vec3(cos(k2 * 1.9 + 0.5) * 1.75, sin(k2 * 2.4 + 0.3) * 1.5, sin(k2 * 1.3) * 0.7);
    if (b.z < 0.07) {
      return vec4(mix(c, c2, b.x) + (vec3(a.x, a.y, a.z) - 0.5) * 0.04, 0.55);
    }
    return vec4(c + sphereDir(a.x, a.y) * pow(a.z, 1.8) * 0.85, 1.0);
  }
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
  if (i == 5) {
    // 上から下へ降りる道と、そこに並ぶ5つの灯
    if (a.w < 0.5) {
      float k = floor(a.y * 5.0);
      float tk = (k + 0.5) / 5.0;
      vec3 c = vec3(sin(tk * PI * 1.4) * 0.55, (0.5 - tk) * 5.2, 0.0);
      return vec4(c + sphereDir(a.z, b.x) * 0.3 * pow(b.y, 0.5), 1.0);
    }
    float t = a.x;
    vec3 p = vec3(sin(t * PI * 1.4) * 0.55, (0.5 - t) * 5.2, 0.0) + (b - 0.5) * 0.07;
    return vec4(p, 0.6);
  }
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
  vec4 A = t < 1.0 ? shape(i0, a, b) : vec4(0.0);
  vec4 B = t > 0.0 ? shape(i1, a, b) : A;
  if (t >= 1.0) A = B;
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

  vec4 world = modelMatrix * vec4(p, 1.0);

  // ポインタの近くの粒は逃げる（z=0 平面上の距離で判定）
  vec2 dl = world.xy - uPointer.xy;
  float dist = length(dl);
  world.xy += normalize(dl + 1e-4) * uPointerOn * 0.85 * exp(-dist * dist * 1.8);

  vec4 mv = viewMatrix * world;
  gl_Position = projectionMatrix * mv;

  // 粒の大きさは形の算出に使っていない乱数の組み合わせで決める
  // （a.z などをそのまま使うと、角度や半径と大きさが連動して片側だけ明るくなる）
  float sizeRand = fract(a.z * 13.37 + b.y * 7.77 + a.w * 3.11);
  float size = uSize * (0.35 + pow(sizeRand, 4.0) * 1.9);
  gl_PointSize = size * uPixel * (10.0 / -mv.z);

  vHeat = clamp(1.0 - length(p) / 1.9 + (b.y - 0.5) * 0.5, 0.0, 1.0);
}
`;

const EMBER_FRAG = /* glsl */ `
uniform vec3 uCold;
uniform vec3 uWarm;
uniform vec3 uHot;
uniform float uOpacity;
varying float vHeat;
varying float vAlpha;
void main(){
  float d = length(gl_PointCoord - 0.5);
  float m = smoothstep(0.5, 0.0, d);
  m *= m;
  vec3 col = mix(uCold, uWarm, smoothstep(0.0, 0.55, vHeat));
  col = mix(col, uHot, smoothstep(0.6, 1.0, vHeat));
  gl_FragColor = vec4(col, m * vAlpha * uOpacity);
}
`;

const SKY_VERT = /* glsl */ `
varying vec2 vUv;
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
varying vec2 vUv;
${NOISE}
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
  col += vec3(0.05, 0.05, 0.11) * smoothstep(0.0, 0.8, n);
  gl_FragColor = vec4(col, 1.0);
}
`;

const STAR_VERT = /* glsl */ `
uniform float uTime;
uniform float uScroll;
uniform float uPixel;
attribute float aPhase;
varying float vTw;
void main(){
  vec3 p = position;
  p.y = mod(p.y + uScroll * (0.6 + aPhase * 1.4) + 6.0, 12.0) - 6.0;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  vTw = 0.45 + 0.55 * sin(uTime * (0.6 + aPhase * 1.8) + aPhase * 40.0);
  gl_PointSize = (0.8 + aPhase * 1.6) * uPixel;
}
`;

const STAR_FRAG = /* glsl */ `
varying float vTw;
void main(){
  float d = length(gl_PointCoord - 0.5);
  float m = smoothstep(0.5, 0.0, d);
  gl_FragColor = vec4(vec3(0.85, 0.88, 1.0), m * vTw * 0.75);
}
`;

const { lerp, clamp, damp, smoothstep } = MathUtils;

function skyAt(p: number, out: { top: Color; bottom: Color; glow: Color }): void {
  let i = 0;
  while (i < SKY.length - 2 && p > SKY[i + 1].at) i++;
  const s0 = SKY[i];
  const s1 = SKY[i + 1];
  const t = clamp((p - s0.at) / (s1.at - s0.at), 0, 1);
  out.top.lerpColors(s0.top, s1.top, t);
  out.bottom.lerpColors(s0.bottom, s1.bottom, t);
  out.glow.lerpColors(s0.glow, s1.glow, t);
}

/** 文書上の位置（キャッシュ済み）から、いまの形の番号（小数で補間中を表す）を求める */
function stateAt(focus: number, anchors: { top: number; shape: number }[]): number {
  if (!anchors.length) return 0;
  if (focus <= anchors[0].top) return anchors[0].shape;
  for (let k = 0; k < anchors.length - 1; k++) {
    if (focus < anchors[k + 1].top) {
      const p = (focus - anchors[k].top) / Math.max(1, anchors[k + 1].top - anchors[k].top);
      // 区間の前半は形を保ち、後半で次の形へ移る
      return lerp(anchors[k].shape, anchors[k + 1].shape, clamp((p - 0.5) / 0.5, 0, 1));
    }
  }
  return anchors[anchors.length - 1].shape;
}

export function initEmber(canvas: HTMLCanvasElement): EmberHandle | null {
  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' });
  } catch {
    return null;
  }

  const still = reducedMotion();
  const small = matchMedia('(max-width: 760px)').matches;
  const COUNT = small ? 11000 : 22000;

  const scene = new Scene();
  const camera = new PerspectiveCamera(35, 1, 0.1, 100);
  camera.position.set(0, 0, 10);

  /* 空 */
  const skyGeo = new BufferGeometry();
  skyGeo.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const sky = { top: new Color(), bottom: new Color(), glow: new Color() };
  skyAt(0, sky);
  const skyMat = new ShaderMaterial({
    vertexShader: SKY_VERT,
    fragmentShader: SKY_FRAG,
    depthTest: false,
    depthWrite: false,
    uniforms: {
      uTop: { value: sky.top },
      uBottom: { value: sky.bottom },
      uGlow: { value: sky.glow },
      uGlowAt: { value: new Vector2(0.7, 0.55) },
      uAspect: { value: 1 },
      uTime: { value: 0 },
      uScroll: { value: 0 },
    },
  });
  const skyMesh = new Mesh(skyGeo, skyMat);
  skyMesh.frustumCulled = false;
  skyMesh.renderOrder = -10;
  scene.add(skyMesh);

  /* 星 */
  const STARS = small ? 500 : 1100;
  const starPos = new Float32Array(STARS * 3);
  const starPhase = new Float32Array(STARS);
  for (let i = 0; i < STARS; i++) {
    starPos[i * 3] = (Math.random() - 0.5) * 22;
    starPos[i * 3 + 1] = (Math.random() - 0.5) * 12;
    starPos[i * 3 + 2] = -4 - Math.random() * 6;
    starPhase[i] = Math.random();
  }
  const starGeo = new BufferGeometry();
  starGeo.setAttribute('position', new BufferAttribute(starPos, 3));
  starGeo.setAttribute('aPhase', new BufferAttribute(starPhase, 1));
  const starMat = new ShaderMaterial({
    vertexShader: STAR_VERT,
    fragmentShader: STAR_FRAG,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uScroll: { value: 0 }, uPixel: { value: 1 } },
  });
  const stars = new Points(starGeo, starMat);
  stars.frustumCulled = false;
  scene.add(stars);

  /* 火の核 */
  const seedA = new Float32Array(COUNT * 4);
  const seedB = new Float32Array(COUNT * 3);
  for (let i = 0; i < seedA.length; i++) seedA[i] = Math.random();
  for (let i = 0; i < seedB.length; i++) seedB[i] = Math.random();
  const emberGeo = new BufferGeometry();
  emberGeo.setAttribute('position', new BufferAttribute(seedB, 3));
  emberGeo.setAttribute('aSeed', new BufferAttribute(seedA, 4));
  const pointer = new Vector3(99, 99, 0);
  const emberMat = new ShaderMaterial({
    vertexShader: EMBER_VERT,
    fragmentShader: EMBER_FRAG,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uState: { value: 0 },
      uIgnite: { value: still ? 1 : 0 },
      uBurst: { value: 0 },
      uPixel: { value: 1 },
      uSize: { value: small ? 3.4 : 2.9 },
      uSnap: { value: still ? 1 : 0 },
      uPointer: { value: pointer },
      uPointerOn: { value: 0 },
      uCold: { value: new Color('#c2410c') },
      uWarm: { value: new Color('#ff8a3d') },
      uHot: { value: new Color('#ffe2a8') },
      uOpacity: { value: 1 },
    },
  });
  const ember = new Points(emberGeo, emberMat);
  ember.frustumCulled = false;
  scene.add(ember);

  /* ポストプロセス。しきい値は空（地平の火）が光らない高さにしてある */
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new Vector2(1, 1), small ? 0.8 : 1.1, 0.55, 0.2);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  /* サイズと品質 */
  let width = 0;
  let height = 0;
  let layout = LAYOUT_WIDE;
  let level = 0;
  const applyQuality = () => {
    const q = QUALITY[level];
    // 高精細ディスプレイでも CSS ピクセル等倍を上限にする（ぼけた光なので解像度を上げても見た目は変わらず、
    // 塗る画素数だけが DPR² 倍に増える）
    const ratio = Math.min(devicePixelRatio || 1, 1) * q.scale;
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
    composer.setPixelRatio(ratio);
    composer.setSize(width, height);
    // ブルームはさらに半分の解像度で計算する（ぼかすので差は見えない）
    bloom.setSize(Math.round(width * ratio * 0.5), Math.round(height * ratio * 0.5));
    emberGeo.setDrawRange(0, Math.round(COUNT * q.count));
    emberMat.uniforms.uPixel.value = ratio * (height / 900);
    starMat.uniforms.uPixel.value = ratio;
  };

  /* スクロールと形。各 section の位置はリサイズとレイアウト変化のときだけ測り直す */
  const anchorEls = Array.from(document.querySelectorAll<HTMLElement>('[data-ember]'));
  let anchors: { top: number; shape: number }[] = [];
  let scrollMax = 1;
  const measure = () => {
    anchors = anchorEls
      .map((el) => ({ top: el.getBoundingClientRect().top + scrollY, shape: Number(el.dataset.ember) }))
      .filter((a) => Number.isFinite(a.shape));
    scrollMax = Math.max(1, document.documentElement.scrollHeight - innerHeight);
    requestFrame();
  };
  const resize = () => {
    width = innerWidth;
    height = innerHeight;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    skyMat.uniforms.uAspect.value = camera.aspect;
    layout = camera.aspect < 0.95 ? LAYOUT_TALL : LAYOUT_WIDE;
    applyQuality();
    measure();
  };
  // FAQ の開閉やフォントの読み込みで本文の高さが変わったときも測り直す
  const ro = new ResizeObserver(() => measure());

  let lastInput = performance.now();
  const onScroll = () => {
    lastInput = performance.now();
    requestFrame();
  };

  /* ポインタ */
  const ndc = new Vector2();
  const tmp = new Vector3();
  let pointerTarget = 0;
  let pointerOn = 0;
  const onMove = (e: PointerEvent) => {
    ndc.set((e.clientX / width) * 2 - 1, -(e.clientY / height) * 2 + 1);
    tmp.set(ndc.x, ndc.y, 0.5).unproject(camera).sub(camera.position).normalize();
    const d = -camera.position.z / tmp.z;
    pointer.copy(camera.position).addScaledVector(tmp, d);
    pointerTarget = e.pointerType === 'touch' ? 0.6 : 1;
    lastInput = performance.now();
    requestFrame();
  };
  const onLeave = () => (pointerTarget = 0);
  let burst = 0;
  const onDown = (e: PointerEvent) => {
    const t = e.target instanceof Element ? e.target : null;
    if (t && t.closest('a,button,summary,input,textarea,select,label')) return;
    burst = 1;
    lastInput = performance.now();
    requestFrame();
  };

  /* ループ
     - 操作中・形の移行中・点火中は 60fps 上限、何も起きていないときは 30fps に落とす
     - 120Hz の画面でも 60fps を超えて描かない
     - 動きを減らす設定ではループを回さず、変化があったときに1枚だけ描く */
  let raf = 0;
  let last = performance.now();
  let lastDraw = 0;
  let time = 0;
  let ignite = still ? 1 : 0;
  const startedAt = performance.now();
  let state = 0;
  let scrollPSmooth = 0;
  let frameEma = 16.7;
  let slowSince = 0;
  let fastSince = 0;

  // 測ったフレーム時間で品質の段階を上げ下げする（上げるときは慎重に、ばたつかないように）
  const adaptQuality = (now: number, interval: number) => {
    frameEma = lerp(frameEma, interval, 0.08);
    if (frameEma > 21 && level < QUALITY.length - 1) {
      fastSince = 0;
      slowSince ||= now;
      if (now - slowSince > 1200) {
        level++;
        slowSince = 0;
        frameEma = 16.7;
        applyQuality();
      }
    } else if (frameEma < 14 && level > 0) {
      slowSince = 0;
      fastSince ||= now;
      if (now - fastSince > 6000) {
        level--;
        fastSince = 0;
        applyQuality();
      }
    } else {
      slowSince = 0;
      fastSince = 0;
    }
  };

  const draw = (now: number, dt: number) => {
    const targetState = stateAt(scrollY + innerHeight * 0.55, anchors);
    const scrollP = clamp(scrollY / scrollMax, 0, 1);

    if (still) {
      state = Math.round(targetState);
      scrollPSmooth = scrollP;
    } else {
      time += dt;
      // 点火は実時間で進める（フレームが落ちる端末でも 2.6 秒で燃え広がりきるように）
      ignite = Math.min(1, (now - startedAt) / 2600);
      state = damp(state, targetState, 3.2, dt);
      scrollPSmooth = damp(scrollPSmooth, scrollP, 4, dt);
      if (now - lastInput > 2400) pointerTarget = 0;
      pointerOn = damp(pointerOn, pointerTarget, 5, dt);
      burst *= Math.exp(-dt * 2.6);
    }

    // 形の配置を補間
    const k0 = Math.floor(Math.min(state, LAST_SHAPE));
    const k1 = Math.min(k0 + 1, LAST_SHAPE);
    const tt = smoothstep(state - k0, 0, 1);
    const L0 = layout[k0];
    const L1 = layout[k1];
    ember.position.set(lerp(L0[0], L1[0], tt), lerp(L0[1], L1[1], tt), 0);
    ember.scale.setScalar(lerp(L0[2], L1[2], tt));
    ember.rotation.y = still ? 0 : time * 0.07 + scrollPSmooth * 2.2;
    ember.rotation.x = Math.sin(time * 0.11) * 0.08;

    const u = emberMat.uniforms;
    u.uTime.value = time;
    u.uState.value = state;
    u.uIgnite.value = ignite;
    u.uBurst.value = burst;
    u.uPointerOn.value = pointerOn;
    u.uOpacity.value = lerp(L0[3], L1[3], tt);

    skyAt(scrollPSmooth, sky);
    skyMat.uniforms.uTime.value = time;
    skyMat.uniforms.uScroll.value = scrollPSmooth;
    tmp.copy(ember.position).project(camera);
    skyMat.uniforms.uGlowAt.value.set(tmp.x * 0.5 + 0.5, tmp.y * 0.5 + 0.5);

    starMat.uniforms.uTime.value = time;
    starMat.uniforms.uScroll.value = scrollPSmooth * 3;

    composer.render();
    return Math.abs(targetState - state) > 0.002 || Math.abs(scrollP - scrollPSmooth) > 0.0005;
  };

  let settling = true;
  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    const busy = settling || ignite < 1 || burst > 0.01 || pointerOn > 0.01 || now - lastInput < 2000;
    const minInterval = busy ? 15 : 32;
    if (now - lastDraw < minInterval) return;
    const interval = now - lastDraw;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    lastDraw = now;
    settling = draw(now, dt);
    // 品質の判定は 60fps を狙っているときだけ（30fps に落としている間の間隔は数えない）
    if (busy && interval < 100) adaptQuality(now, interval);
  };

  // 動きを減らす設定用: 次のフレームで1回だけ描く
  let pending = false;
  function requestFrame() {
    if (!still || pending) return;
    pending = true;
    requestAnimationFrame((now) => {
      pending = false;
      draw(now, 0);
    });
  }

  try {
    resize();
    // 途中から読み込んだとき（リロード・アンカー付き URL）は、いまの位置の形から始める
    state = stateAt(scrollY + innerHeight * 0.55, anchors);
    draw(performance.now(), 0);
  } catch {
    renderer.dispose();
    return null;
  }
  document.documentElement.classList.add('has-ember');

  addEventListener('resize', resize, { passive: true });
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('pointermove', onMove, { passive: true });
  addEventListener('pointerdown', onDown, { passive: true });
  document.addEventListener('pointerleave', onLeave);
  ro.observe(document.body);

  const start = () => {
    last = performance.now();
    raf = requestAnimationFrame(frame);
  };
  const onVisibility = () => {
    cancelAnimationFrame(raf);
    if (!document.hidden && !still) start();
  };
  document.addEventListener('visibilitychange', onVisibility);
  if (!still) start();

  return {
    destroy() {
      cancelAnimationFrame(raf);
      ro.disconnect();
      removeEventListener('resize', resize);
      removeEventListener('scroll', onScroll);
      removeEventListener('pointermove', onMove);
      removeEventListener('pointerdown', onDown);
      document.removeEventListener('pointerleave', onLeave);
      document.removeEventListener('visibilitychange', onVisibility);
      emberGeo.dispose();
      emberMat.dispose();
      starGeo.dispose();
      starMat.dispose();
      skyGeo.dispose();
      skyMat.dispose();
      composer.dispose();
      renderer.dispose();
      document.documentElement.classList.remove('has-ember');
    },
  };
}
