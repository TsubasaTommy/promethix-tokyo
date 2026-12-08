/**
 * 形 3「網の地球」と形 5「夜の街」の寸法の単一ソース。
 *
 * TS 側（見せ場 flares.ts・仕掛け gimmicks.ts）はこのファイルの関数をそのまま使い、
 * シェーダー側（webgl2.ts の GLSL・webgpu.ts の WGSL）は GEO_GLSL / GEO_WGSL を shape() の前に埋め込む。
 * 3つの言語で同じ式になるよう、数値はここから文字列に書き出している（手で写さない）。
 *
 * 座標は形のローカル座標（ワールド単位）。+z がカメラ側（scene.ts の CAMERA_Z = 10）。
 */

import type { Vec3 } from './events';
import { WORKS_ARC_COLORS } from '@/lib/ember-shapes';

/* ── 地球 ── */
export const EARTH_R = 1.6;
/** 東京が向く方向（正面よりやや上）。scripts/generate-earth.mjs の FRONT と同じ */
export const TOKYO_FRONT: Vec3 = norm([0, 0.25, 1]);
/** 表（public/stage/earth-mesh.bin）の並びと数。scripts/generate-earth.mjs と同じ:
 *  網の頂点 EARTH_V（0 番が東京）→ 網の辺 EARTH_E → 陸の点 EARTH_DOTS */
export const EARTH_V = 642;
export const EARTH_E = 1920;
export const EARTH_N = 8192;
export const EARTH_DOTS = EARTH_N - EARTH_V - EARTH_E;
/** 地軸の傾き（画面の奥行き方向の軸まわり） */
export const EARTH_TILT = 0.32;

/** 地球の自転の角度: 32 秒ごとに、東京を正面に 12.8 秒とどめてから、なめらかに1周する */
export const spinAngle = (time: number): number => {
  const f = time / 32 - Math.floor(time / 32);
  const m = Math.min(1, Math.max(0, (f - 0.4) / 0.6));
  return Math.PI * 2 * m * m * m * (m * (m * 6 - 15) + 10);
};

/** y 軸まわりの回転（GLSL / WGSL の rotY と同じ） */
export const rotY = (v: Vec3, a: number): Vec3 => {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [c * v[0] + s * v[2], v[1], -s * v[0] + c * v[2]];
};
const rotZ = (v: Vec3, a: number): Vec3 => {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [c * v[0] - s * v[1], s * v[0] + c * v[1], v[2]];
};
/** 地球の座標（表の座標）を、その時刻の向きにする（自転してから地軸を傾ける） */
export const earthRot = (v: Vec3, time: number): Vec3 => rotZ(rotY(v, spinAngle(time)), EARTH_TILT);

/** 東京の地表の位置（形の座標） */
export const tokyoPoint = (time: number): Vec3 => mul(earthRot(TOKYO_FRONT, time), EARTH_R * 1.01);

/* 東京から伸びる4本の弧。先は東京から見た斜め上下左右の 54〜68° 先の地表（実在の都市には合わせない）。Works の4分類に対応 */
const TOK_EAST = norm(cross([0, 1, 0], TOKYO_FRONT));
const TOK_NORTH = cross(TOKYO_FRONT, TOK_EAST);
const ROUTE_DIRS: [number, number, number][] = [
  [-1, 0.9, 62],
  [1, 1, 54],
  [1.1, -0.7, 68],
  [-1, -0.8, 58],
];
/** 弧の先（地球の座標の単位ベクトル） */
export const ROUTE_ENDS: Vec3[] = ROUTE_DIRS.map(([e, n, d]) => {
  const t = norm([TOK_EAST[0] * e + TOK_NORTH[0] * n, TOK_EAST[1] * e + TOK_NORTH[1] * n, TOK_EAST[2] * e + TOK_NORTH[2] * n]);
  const a = (d * Math.PI) / 180;
  return norm([
    TOKYO_FRONT[0] * Math.cos(a) + t[0] * Math.sin(a),
    TOKYO_FRONT[1] * Math.cos(a) + t[1] * Math.sin(a),
    TOKYO_FRONT[2] * Math.cos(a) + t[2] * Math.sin(a),
  ]);
});
/** 弧が地表から浮く高さ（半径に対する割合。弧の中ほどで最大） */
export const ROUTE_LIFT = 0.3;

/** k 番目の弧の上の点（地球の座標）。s = 0 が東京、1 が先。大円に沿って地表から浮く */
export const routeLocal = (k: number, s: number): Vec3 => {
  const e = ROUTE_ENDS[k];
  const om = Math.acos(Math.min(1, dot(TOKYO_FRONT, e)));
  const a = Math.sin((1 - s) * om) / Math.sin(om);
  const b = Math.sin(s * om) / Math.sin(om);
  const r = EARTH_R * (1.005 + ROUTE_LIFT * Math.sin(Math.PI * s));
  return [(TOKYO_FRONT[0] * a + e[0] * b) * r, (TOKYO_FRONT[1] * a + e[1] * b) * r, (TOKYO_FRONT[2] * a + e[2] * b) * r];
};
/** k 番目の弧の上の点（形の座標。その時刻の地球の向き） */
export const routePoint = (k: number, s: number, time: number): Vec3 => earthRot(routeLocal(k, s), time);

/* ── 街 ── */
/** 街の平面の傾き（奥 z = -3 が画面の上、手前 z = +3 が画面の下に来る） */
export const CITY_TILT = 0.62;
/** 街の範囲（ローカル座標）: x ∈ [-CITY_W, CITY_W]、z ∈ [-CITY_D, CITY_D] */
export const CITY_W = 2;
export const CITY_D = 3;

/** 街のローカル座標（x 横、h 高さ、z 奥行き）を形の座標へ */
export const tilt = (x: number, h: number, z: number): Vec3 => {
  const c = Math.cos(CITY_TILT);
  const s = Math.sin(CITY_TILT);
  return [x, h * c - z * s, h * s + z * c];
};

/** 大通りの x（ローカル座標）。t = 0 が奥、1 が手前 */
export const streetX = (t: number): number => 0.35 * Math.sin(t * Math.PI * 1.2);

/** 大通りの上の点（形の座標）。t = 0 が奥（画面の上）、1 が手前（画面の下） */
export const cityPoint = (t: number): Vec3 => tilt(streetX(t), 0, -CITY_D + t * CITY_D * 2);

/** k 番目（0〜4）の塔のローカル座標の根元と高さ */
const towerBase = (k: number): [number, number, number] => {
  const t = (k + 0.5) / 5;
  return [streetX(t) + (k % 2 === 0 ? -0.6 : 0.6), -CITY_D + t * CITY_D * 2, 1.7 + 0.12 * k];
};
/** k 番目の塔の頂（形の座標）。5工程に対応する */
export const towerTop = (k: number): Vec3 => {
  const [x, z, h] = towerBase(k);
  return tilt(x, h, z);
};

/* ── 色（spec 6.2。sRGB の 16 進。シェーダーにはリニアにして埋め込む） ── */
export const GEO_COLORS = {
  air: '#6f8cff',
  node: '#f4f7ff',
  line: '#b9c8ff',
  dot: '#cfdcff',
  glow: '#ffd58a',
  scan: '#bff6ff',
  tokyo: '#ffd58a',
  window: '#ffc778',
  office: '#dfe8ff',
  outline: '#2a2f6e',
  neon: '#ff3fb4',
  head: '#f4f1ff',
  tail: '#ff3b3b',
  tower: '#ffd58a',
  grid: '#ffd58a',
} as const;

/** scene.ts の linear() と同じ式（scene.ts を読み込むと循環するので、ここに持つ） */
function lin(hex: string): Vec3 {
  const n = parseInt(hex.slice(1), 16);
  const c = (x: number) => {
    const v = x / 255;
    return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  };
  return [c((n >> 16) & 255), c((n >> 8) & 255), c(n & 255)];
}

/* ── シェーダーに埋め込む式 ── */
const f = (n: number) => n.toFixed(5);
const v3 = (v: Vec3, ctor: string) => `${ctor}(${f(v[0])}, ${f(v[1])}, ${f(v[2])})`;

/** WGSL 版（webgpu.ts の shape() の前に埋め込む） */
export const GEO_WGSL = /* wgsl */ `
const EARTH_R = ${f(EARTH_R)};
const TOKYO_FRONT = ${v3(TOKYO_FRONT, 'vec3f')};
const TOK_EAST = ${v3(TOK_EAST, 'vec3f')};
const TOK_NORTH = ${v3(TOK_NORTH, 'vec3f')};
const EARTH_V = ${EARTH_V}.0;
const EARTH_E = ${EARTH_E}.0;
const EARTH_DOTS = ${EARTH_DOTS}.0;
const EARTH_TILT = ${f(EARTH_TILT)};
const ROUTE_LIFT = ${f(ROUTE_LIFT)};
const CITY_TILT = ${f(CITY_TILT)};
const CITY_W = ${f(CITY_W)};
const CITY_D = ${f(CITY_D)};
fn routeEnd(k: i32) -> vec3f {
  var t = array<vec3f, 4>(${ROUTE_ENDS.map((t) => v3(t, 'vec3f')).join(', ')});
  return t[clamp(k, 0, 3)];
}
fn spinAngle(time: f32) -> f32 {
  let m = clamp((fract(time / 32.0) - 0.4) / 0.6, 0.0, 1.0);
  return 2.0 * PI * m * m * m * (m * (m * 6.0 - 15.0) + 10.0);
}
fn rotY(v: vec3f, a: f32) -> vec3f {
  let c = cos(a);
  let s = sin(a);
  return vec3f(c * v.x + s * v.z, v.y, -s * v.x + c * v.z);
}
fn rotZ(v: vec3f, a: f32) -> vec3f {
  let c = cos(a);
  let s = sin(a);
  return vec3f(c * v.x - s * v.y, s * v.x + c * v.y, v.z);
}
fn earthRot(v: vec3f, time: f32) -> vec3f { return rotZ(rotY(v, spinAngle(time)), EARTH_TILT); }
fn tokyoPoint(time: f32) -> vec3f { return earthRot(TOKYO_FRONT, time) * EARTH_R * 1.01; }
fn routeLocal(k: i32, s: f32) -> vec3f {
  let e = routeEnd(k);
  let om = acos(min(1.0, dot(TOKYO_FRONT, e)));
  let d = TOKYO_FRONT * (sin((1.0 - s) * om) / sin(om)) + e * (sin(s * om) / sin(om));
  return d * EARTH_R * (1.005 + ROUTE_LIFT * sin(PI * s));
}
fn tilt(x: f32, h: f32, z: f32) -> vec3f {
  let c = cos(CITY_TILT);
  let s = sin(CITY_TILT);
  return vec3f(x, h * c - z * s, h * s + z * c);
}
fn streetX(t: f32) -> f32 { return 0.35 * sin(t * PI * 1.2); }
fn cityPoint(t: f32) -> vec3f { return tilt(streetX(t), 0.0, -CITY_D + t * CITY_D * 2.0); }
// k 番目の塔の根元（x, z）と高さ
fn towerBase(k: i32) -> vec3f {
  let t = (f32(k) + 0.5) / 5.0;
  return vec3f(streetX(t) + select(0.6, -0.6, k % 2 == 0), -CITY_D + t * CITY_D * 2.0, 1.7 + 0.12 * f32(k));
}
fn towerTop(k: i32) -> vec3f {
  let b = towerBase(k);
  return tilt(b.x, b.z, b.y);
}
`;

/** GLSL 版（webgl2.ts の shape() の前に埋め込む） */
export const GEO_GLSL = /* glsl */ `
const float EARTH_R = ${f(EARTH_R)};
const vec3 TOKYO_FRONT = ${v3(TOKYO_FRONT, 'vec3')};
const vec3 TOK_EAST = ${v3(TOK_EAST, 'vec3')};
const vec3 TOK_NORTH = ${v3(TOK_NORTH, 'vec3')};
const float EARTH_V = ${EARTH_V}.0;
const float EARTH_E = ${EARTH_E}.0;
const float EARTH_DOTS = ${EARTH_DOTS}.0;
const float EARTH_TILT = ${f(EARTH_TILT)};
const float ROUTE_LIFT = ${f(ROUTE_LIFT)};
const float CITY_TILT = ${f(CITY_TILT)};
const float CITY_W = ${f(CITY_W)};
const float CITY_D = ${f(CITY_D)};
vec3 routeEnd(int k){
  ${ROUTE_ENDS.map((t, i) => `if (k == ${i}) return ${v3(t, 'vec3')};`).join('\n  ')}
  return ${v3(ROUTE_ENDS[3], 'vec3')};
}
float spinAngle(float time){
  float m = clamp((fract(time / 32.0) - 0.4) / 0.6, 0.0, 1.0);
  return 2.0 * PI * m * m * m * (m * (m * 6.0 - 15.0) + 10.0);
}
vec3 rotY(vec3 v, float a){
  float c = cos(a);
  float s = sin(a);
  return vec3(c * v.x + s * v.z, v.y, -s * v.x + c * v.z);
}
vec3 rotZ(vec3 v, float a){
  float c = cos(a);
  float s = sin(a);
  return vec3(c * v.x - s * v.y, s * v.x + c * v.y, v.z);
}
vec3 earthRot(vec3 v, float time){ return rotZ(rotY(v, spinAngle(time)), EARTH_TILT); }
vec3 tokyoPoint(float time){ return earthRot(TOKYO_FRONT, time) * EARTH_R * 1.01; }
vec3 routeLocal(int k, float s){
  vec3 e = routeEnd(k);
  float om = acos(min(1.0, dot(TOKYO_FRONT, e)));
  vec3 d = TOKYO_FRONT * (sin((1.0 - s) * om) / sin(om)) + e * (sin(s * om) / sin(om));
  return d * EARTH_R * (1.005 + ROUTE_LIFT * sin(PI * s));
}
vec3 tilt(float x, float h, float z){
  float c = cos(CITY_TILT);
  float s = sin(CITY_TILT);
  return vec3(x, h * c - z * s, h * s + z * c);
}
float streetX(float t){ return 0.35 * sin(t * PI * 1.2); }
vec3 cityPoint(float t){ return tilt(streetX(t), 0.0, -CITY_D + t * CITY_D * 2.0); }
vec3 towerBase(int k){
  float t = (float(k) + 0.5) / 5.0;
  return vec3(streetX(t) + (k % 2 == 0 ? -0.6 : 0.6), -CITY_D + t * CITY_D * 2.0, 1.7 + 0.12 * float(k));
}
vec3 towerTop(int k){
  vec3 b = towerBase(k);
  return tilt(b.x, b.z, b.y);
}
`;

function mul(a: Vec3, k: number): Vec3 {
  return [a[0] * k, a[1] * k, a[2] * k];
}
function dot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}
function cross(a: Vec3, b: Vec3): Vec3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}
function norm(a: Vec3): Vec3 {
  return mul(a, 1 / (Math.hypot(a[0], a[1], a[2]) || 1));
}

/* ── 形 3・5 の式 ──
 * どちらの言語でも、埋め込む側が先に次を用意しておく:
 *   PI / sphereDir(u, v) / earthAt(idx) … 点の表の idx 番目 / earthReady() … 表を読み込んだら 1
 *   書き換えてよいグローバル gTint（形の中の色。rgb はリニア、a は混ぜる量。形 3・5 以外では 0 のまま）
 * 粒の振り分けは a.w（spec 5.1・5.2、plan の「共通の取り決め」）。 */
const COLOR_KEYS = Object.keys(GEO_COLORS) as (keyof typeof GEO_COLORS)[];
const constName = (k: string) => `C_${k.replace(/[A-Z]/g, (c) => `_${c}`).toUpperCase()}`;
const colorConsts = (decl: (name: string, v: Vec3) => string) =>
  [...COLOR_KEYS.map((k) => decl(constName(k), lin(GEO_COLORS[k]))), ...WORKS_ARC_COLORS.map((h, i) => decl(`C_ARC${i}`, lin(h)))].join('\n');

export const SHAPES_GLSL = /* glsl */ `
${colorConsts((n, v) => `const vec3 ${n} = ${v3(v, 'vec3')};`)}
float h11(float n){ return fract(sin(n * 12.9898) * 43758.5453); }
vec3 arcColor(int k){ return k == 0 ? C_ARC0 : (k == 1 ? C_ARC1 : (k == 2 ? C_ARC2 : C_ARC3)); }

// 3 網の地球: 大気の輪 / 網の頂点 / 東京の灯と波紋 / 網の辺 / 陸の点 / 東京から伸びる4本の弧
// 裏の半球は消さずに淡く残す（網の奥行きが見えるように）。走査線が上から下へ通り、触れた点と線を光らせる
float facing(vec3 p){ return mix(0.08, 1.0, smoothstep(-0.25, 0.35, p.z / EARTH_R)); }
float scanAt(vec3 p, float time){
  float d = (p.y / EARTH_R - (1.25 - fract(time * 0.085) * 2.5)) * 7.0;
  return exp(-d * d);
}
vec4 earthShape(vec4 a, vec3 b, float time){
  if (a.w < 0.05) {
    // 大気: 輪郭の外の薄い光の輪（画面の平面に置く）
    float th = a.x * 2.0 * PI;
    float r = EARTH_R * (1.04 + 0.07 * a.y * a.y);
    gTint = vec4(C_AIR, 0.9);
    return vec4(r * cos(th), r * sin(th), 0.0, 0.45 * (1.0 - a.y));
  }
  float r = fract(a.x * 7.13 + a.y * 3.71 + b.x * 1.37);
  if (a.w < 0.88 && earthReady() < 0.5) {
    // 表を読み込むまで（読み込めなかったときも）は、回る淡い点の球
    vec3 p = earthRot(sphereDir(a.x, a.y), time) * EARTH_R;
    gTint = vec4(C_LINE, 0.9);
    return vec4(p, 0.3 * facing(p));
  }
  if (a.w < 0.1) {
    // 網の頂点: 陸の上は明るく、海の上は淡く
    vec4 e = earthAt(floor(r * EARTH_V));
    vec3 p = earthRot(e.xyz, time) * EARTH_R * 1.002 + (a.xyz - 0.5) * 0.014;
    float sc = scanAt(p, time);
    gTint = vec4(mix(C_NODE, C_SCAN, sc), 0.95);
    return vec4(p, (mix(0.08, 1.0, min(e.w, 1.0)) + 0.8 * sc) * facing(p));
  }
  if (a.w < 0.13) {
    // 東京: 芯の灯と、地表に広がる波紋
    vec3 q;
    float al;
    if (b.y < 0.4) {
      q = TOKYO_FRONT * EARTH_R * 1.01 + (a.xyz - 0.5) * 0.035;
      al = 1.0;
    } else {
      float ph = fract(time * 0.5);
      float th = a.x * 2.0 * PI;
      q = TOKYO_FRONT * EARTH_R * 1.01 + (TOK_EAST * cos(th) + TOK_NORTH * sin(th)) * (0.04 + 0.24 * ph);
      al = 0.8 * (1.0 - ph);
    }
    vec3 p = earthRot(q, time);
    gTint = vec4(C_TOKYO, 1.0);
    return vec4(p, al * facing(p));
  }
  if (a.w < 0.53) {
    // 網の辺: 両端の頂点のあいだを大円に沿って結ぶ。陸どうしの辺ほど明るい
    vec4 e = earthAt(EARTH_V + floor(r * EARTH_E));
    vec3 d = normalize(mix(earthAt(e.x).xyz, earthAt(e.y).xyz, b.y));
    vec3 p = earthRot(d, time) * EARTH_R * 1.002;
    float sc = scanAt(p, time);
    gTint = vec4(mix(C_LINE, C_SCAN, sc), 0.95);
    return vec4(p, (0.035 + 0.25 * e.w + 0.6 * sc) * facing(p));
  }
  if (a.w < 0.88) {
    // 陸の点: 等間隔に並んだ点で大陸を描く。街明かりの強いところだけ金に灯る
    vec4 e = earthAt(EARTH_V + EARTH_E + floor(r * EARTH_DOTS));
    vec3 p = earthRot(e.xyz, time) * EARTH_R * 0.996;
    float sc = scanAt(p, time);
    gTint = vec4(mix(C_DOT, C_GLOW, e.w), 0.95);
    return vec4(p, (0.55 + 0.45 * e.w + 0.3 * sc) * facing(p));
  }
  // 東京から伸びる4本の弧: 光の粒が東京から先へ駆け、着いた先に波紋が広がる
  int k = int(floor(b.z * 4.0));
  float ph = fract(time * 0.3 + float(k) * 0.27);
  if (b.y < 0.85) {
    float s = b.x;
    vec3 p = earthRot(routeLocal(k, s), time) + (a.xyz - 0.5) * 0.01;
    float dd = ph - s;
    float tail = dd >= 0.0 ? exp(-dd * 9.0) : 0.0;
    gTint = vec4(mix(C_LINE, arcColor(k), min(1.0, 0.25 + tail * 1.5)), 0.95);
    return vec4(p, (0.16 + 0.95 * tail) * smoothstep(0.0, 0.03, s) * facing(p));
  }
  vec3 en = routeEnd(k);
  vec3 e1 = normalize(cross(en, vec3(0.0, 1.0, 0.0)));
  vec3 e2 = cross(en, e1);
  float th = a.x * 2.0 * PI;
  vec3 p = earthRot(en * EARTH_R * 1.005 + (e1 * cos(th) + e2 * sin(th)) * (0.03 + 0.25 * ph), time);
  gTint = vec4(arcColor(k), 0.95);
  return vec4(p, 0.9 * (1.0 - ph) * facing(p));
}

// 5 夜の街: 窓 / ビルの輪郭 / 大通りの車の光 / 5つの塔 / 通りの格子
vec4 cityShape(vec4 a, vec3 b, float time){
  if (a.w < 0.5) {
    // 0.5 刻みの区画に 0.34 角のビル。大通りの上には建てない
    float cx = floor(a.x * 8.0);
    float cz = floor(a.y * 12.0);
    float x0 = -CITY_W + cx * 0.5 + 0.08;
    float z0 = -CITY_D + cz * 0.5 + 0.08;
    float sx = streetX((z0 + 0.17 + CITY_D) / (2.0 * CITY_D));
    float keep = step(0.36, abs(x0 + 0.17 - sx));
    float hgt = 0.2 + 1.1 * pow(h11(cx * 13.1 + cz * 7.7), 1.6);
    if (a.w < 0.35) {
      // 窓: 4面のどれかに、横4列・高さ 0.08 刻みで並ぶ。ゆっくり点いたり消えたりする
      float face = floor(b.x * 4.0);
      float col = floor(b.y * 4.0);
      float u = (col + 0.5) / 4.0 * 0.34;
      float v = min((floor(a.z * hgt / 0.08) + 0.5) * 0.08, hgt);
      float x = x0 + (face < 1.5 ? u : (face < 2.5 ? 0.0 : 0.34));
      float z = z0 + (face < 0.5 ? 0.34 : (face < 1.5 ? 0.0 : u));
      float lit = step(0.35, fract(h11(cx * 3.7 + cz * 11.3 + col * 1.9 + floor(v * 12.5) * 5.3) + time * 0.008));
      gTint = vec4(b.z > 0.96 ? C_NEON : (b.z < 0.18 ? C_OFFICE : C_WINDOW), 0.95);
      return vec4(tilt(x, v, z), 0.8 * lit * keep);
    }
    // 輪郭: 縦の稜線と屋上の縁
    vec3 p;
    if (b.x < 0.6) {
      float corner = floor(b.y * 4.0);
      p = vec3(x0 + mod(corner, 2.0) * 0.34, a.z * hgt, z0 + floor(corner / 2.0) * 0.34);
    } else {
      float side = floor(b.y * 4.0);
      float f = fract(b.y * 4.0) * 0.34;
      p = vec3(x0 + (side < 0.5 ? f : (side < 1.5 ? 0.34 : (side < 2.5 ? 0.34 - f : 0.0))), hgt, z0 + (side < 0.5 ? 0.0 : (side < 1.5 ? f : (side < 2.5 ? 0.34 : 0.34 - f))));
    }
    gTint = vec4(C_OUTLINE, 0.95);
    return vec4(tilt(p.x, p.y, p.z), 0.6 * keep);
  }
  if (a.w < 0.75) {
    // 大通り: 手前へ来る車線は白（ヘッドライト）、奥へ向かう車線は赤（テールライト）
    float lane = b.z < 0.5 ? 1.0 : -1.0;
    // 車ごとのかたまり（1車線に 26 台）
    float t = fract((floor(b.x * 26.0) + b.y * 0.22) / 26.0 + time * 0.05 * lane);
    gTint = vec4(lane > 0.0 ? C_HEAD : C_TAIL, 1.0);
    vec3 p = tilt(streetX(t) + lane * 0.12 + (a.x - 0.5) * 0.05, 0.03, -CITY_D + t * 2.0 * CITY_D);
    return vec4(p, 0.6 * smoothstep(0.0, 0.05, t) * smoothstep(1.0, 0.95, t));
  }
  if (a.w < 0.85) {
    // 5つの塔: 胴の窓と、頂の灯
    int k = int(floor(b.x * 5.0));
    vec3 tb = towerBase(k);
    gTint = vec4(C_TOWER, 0.95);
    if (b.y < 0.6) {
      float h = (floor(a.z * tb.z / 0.07) + 0.5) * 0.07;
      return vec4(tilt(tb.x + (a.x - 0.5) * 0.22, h, tb.y + (a.y - 0.5) * 0.22), 0.55);
    }
    return vec4(towerTop(k) + sphereDir(a.x, a.y) * 0.09 * pow(a.z, 0.5), 1.0);
  }
  // 通りの格子（ビルのあいだの道）
  vec2 g = b.x < 0.5
    ? vec2(-CITY_W + floor(a.x * 9.0) * 0.5, -CITY_D + a.y * 2.0 * CITY_D)
    : vec2(-CITY_W + a.x * 2.0 * CITY_W, -CITY_D + floor(a.y * 13.0) * 0.5);
  gTint = vec4(C_GRID, 0.9);
  return vec4(tilt(g.x, 0.0, g.y), 0.25);
}
`;

export const SHAPES_WGSL = /* wgsl */ `
${colorConsts((n, v) => `const ${n} = ${v3(v, 'vec3f')};`)}
fn h11(n: f32) -> f32 { return fract(sin(n * 12.9898) * 43758.5453); }
fn arcColor(k: i32) -> vec3f { return select(select(select(C_ARC3, C_ARC2, k == 2), C_ARC1, k == 1), C_ARC0, k == 0); }

// 3 網の地球（webgl2.ts の GLSL と同じ式。geo.ts の SHAPES_GLSL を参照）
fn facing(p: vec3f) -> f32 { return mix(0.08, 1.0, smoothstep(-0.25, 0.35, p.z / EARTH_R)); }
fn scanAt(p: vec3f, time: f32) -> f32 {
  let d = (p.y / EARTH_R - (1.25 - fract(time * 0.085) * 2.5)) * 7.0;
  return exp(-d * d);
}
fn earthShape(a: vec4f, b: vec3f, time: f32) -> vec4f {
  if (a.w < 0.05) {
    let th = a.x * 2.0 * PI;
    let r = EARTH_R * (1.04 + 0.07 * a.y * a.y);
    gTint = vec4f(C_AIR, 0.9);
    return vec4f(r * cos(th), r * sin(th), 0.0, 0.45 * (1.0 - a.y));
  }
  let r = fract(a.x * 7.13 + a.y * 3.71 + b.x * 1.37);
  if (a.w < 0.88 && earthReady() < 0.5) {
    let p = earthRot(sphereDir(a.x, a.y), time) * EARTH_R;
    gTint = vec4f(C_LINE, 0.9);
    return vec4f(p, 0.3 * facing(p));
  }
  if (a.w < 0.1) {
    let e = earthAt(u32(floor(r * EARTH_V)));
    let p = earthRot(e.xyz, time) * EARTH_R * 1.002 + (a.xyz - 0.5) * 0.014;
    let sc = scanAt(p, time);
    gTint = vec4f(mix(C_NODE, C_SCAN, sc), 0.95);
    return vec4f(p, (mix(0.08, 1.0, min(e.w, 1.0)) + 0.8 * sc) * facing(p));
  }
  if (a.w < 0.13) {
    var q: vec3f;
    var al: f32;
    if (b.y < 0.4) {
      q = TOKYO_FRONT * EARTH_R * 1.01 + (a.xyz - 0.5) * 0.035;
      al = 1.0;
    } else {
      let ph = fract(time * 0.5);
      let th = a.x * 2.0 * PI;
      q = TOKYO_FRONT * EARTH_R * 1.01 + (TOK_EAST * cos(th) + TOK_NORTH * sin(th)) * (0.04 + 0.24 * ph);
      al = 0.8 * (1.0 - ph);
    }
    let p = earthRot(q, time);
    gTint = vec4f(C_TOKYO, 1.0);
    return vec4f(p, al * facing(p));
  }
  if (a.w < 0.53) {
    let e = earthAt(u32(EARTH_V + floor(r * EARTH_E)));
    let d = normalize(mix(earthAt(u32(e.x)).xyz, earthAt(u32(e.y)).xyz, b.y));
    let p = earthRot(d, time) * EARTH_R * 1.002;
    let sc = scanAt(p, time);
    gTint = vec4f(mix(C_LINE, C_SCAN, sc), 0.95);
    return vec4f(p, (0.035 + 0.25 * e.w + 0.6 * sc) * facing(p));
  }
  if (a.w < 0.88) {
    let e = earthAt(u32(EARTH_V + EARTH_E + floor(r * EARTH_DOTS)));
    let p = earthRot(e.xyz, time) * EARTH_R * 0.996;
    let sc = scanAt(p, time);
    gTint = vec4f(mix(C_DOT, C_GLOW, e.w), 0.95);
    return vec4f(p, (0.55 + 0.45 * e.w + 0.3 * sc) * facing(p));
  }
  let k = i32(floor(b.z * 4.0));
  let ph = fract(time * 0.3 + f32(k) * 0.27);
  if (b.y < 0.85) {
    let s = b.x;
    let p = earthRot(routeLocal(k, s), time) + (a.xyz - 0.5) * 0.01;
    let dd = ph - s;
    let tail = select(0.0, exp(-dd * 9.0), dd >= 0.0);
    gTint = vec4f(mix(C_LINE, arcColor(k), min(1.0, 0.25 + tail * 1.5)), 0.95);
    return vec4f(p, (0.16 + 0.95 * tail) * smoothstep(0.0, 0.03, s) * facing(p));
  }
  let en = routeEnd(k);
  let e1 = normalize(cross(en, vec3f(0.0, 1.0, 0.0)));
  let e2 = cross(en, e1);
  let th = a.x * 2.0 * PI;
  let p = earthRot(en * EARTH_R * 1.005 + (e1 * cos(th) + e2 * sin(th)) * (0.03 + 0.25 * ph), time);
  gTint = vec4f(arcColor(k), 0.95);
  return vec4f(p, 0.9 * (1.0 - ph) * facing(p));
}

// 5 夜の街（webgl2.ts の GLSL と同じ式）
fn cityShape(a: vec4f, b: vec3f, time: f32) -> vec4f {
  if (a.w < 0.5) {
    let cx = floor(a.x * 8.0);
    let cz = floor(a.y * 12.0);
    let x0 = -CITY_W + cx * 0.5 + 0.08;
    let z0 = -CITY_D + cz * 0.5 + 0.08;
    let sx = streetX((z0 + 0.17 + CITY_D) / (2.0 * CITY_D));
    let keep = step(0.36, abs(x0 + 0.17 - sx));
    let hgt = 0.2 + 1.1 * pow(h11(cx * 13.1 + cz * 7.7), 1.6);
    if (a.w < 0.35) {
      let face = floor(b.x * 4.0);
      let col = floor(b.y * 4.0);
      let u = (col + 0.5) / 4.0 * 0.34;
      let v = min((floor(a.z * hgt / 0.08) + 0.5) * 0.08, hgt);
      let x = x0 + select(select(0.34, 0.0, face < 2.5), u, face < 1.5);
      let z = z0 + select(select(u, 0.0, face < 1.5), 0.34, face < 0.5);
      let lit = step(0.35, fract(h11(cx * 3.7 + cz * 11.3 + col * 1.9 + floor(v * 12.5) * 5.3) + time * 0.008));
      gTint = vec4f(select(select(C_WINDOW, C_OFFICE, b.z < 0.18), C_NEON, b.z > 0.96), 0.95);
      return vec4f(tilt(x, v, z), 0.8 * lit * keep);
    }
    var p: vec3f;
    if (b.x < 0.6) {
      let corner = floor(b.y * 4.0);
      p = vec3f(x0 + (corner - 2.0 * floor(corner / 2.0)) * 0.34, a.z * hgt, z0 + floor(corner / 2.0) * 0.34);
    } else {
      let side = floor(b.y * 4.0);
      let f = fract(b.y * 4.0) * 0.34;
      p = vec3f(
        x0 + select(select(select(0.0, 0.34 - f, side < 2.5), 0.34, side < 1.5), f, side < 0.5),
        hgt,
        z0 + select(select(select(0.34 - f, 0.34, side < 2.5), f, side < 1.5), 0.0, side < 0.5),
      );
    }
    gTint = vec4f(C_OUTLINE, 0.95);
    return vec4f(tilt(p.x, p.y, p.z), 0.6 * keep);
  }
  if (a.w < 0.75) {
    let lane = select(-1.0, 1.0, b.z < 0.5);
    let t = fract((floor(b.x * 26.0) + b.y * 0.22) / 26.0 + time * 0.05 * lane);
    gTint = vec4f(select(C_TAIL, C_HEAD, lane > 0.0), 1.0);
    let p = tilt(streetX(t) + lane * 0.12 + (a.x - 0.5) * 0.05, 0.03, -CITY_D + t * 2.0 * CITY_D);
    return vec4f(p, 0.6 * smoothstep(0.0, 0.05, t) * smoothstep(1.0, 0.95, t));
  }
  if (a.w < 0.85) {
    let k = i32(floor(b.x * 5.0));
    let tb = towerBase(k);
    gTint = vec4f(C_TOWER, 0.95);
    if (b.y < 0.6) {
      let h = (floor(a.z * tb.z / 0.07) + 0.5) * 0.07;
      return vec4f(tilt(tb.x + (a.x - 0.5) * 0.22, h, tb.y + (a.y - 0.5) * 0.22), 0.55);
    }
    return vec4f(towerTop(k) + sphereDir(a.x, a.y) * 0.09 * pow(a.z, 0.5), 1.0);
  }
  let g = select(
    vec2f(-CITY_W + a.x * 2.0 * CITY_W, -CITY_D + floor(a.y * 13.0) * 0.5),
    vec2f(-CITY_W + floor(a.x * 9.0) * 0.5, -CITY_D + a.y * 2.0 * CITY_D),
    b.x < 0.5,
  );
  gTint = vec4f(C_GRID, 0.9);
  return vec4f(tilt(g.x, 0.0, g.y), 0.25);
}
`;
