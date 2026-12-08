/**
 * 形 3「夜の地球」と形 5「夜の街」の寸法の単一ソース。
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
/** 点の表（public/stage/earth.bin）の並びと数。scripts/generate-earth.mjs と同じ */
export const EARTH_LAND = 2867;
export const EARTH_LIGHT = 4915;
export const EARTH_TOKYO = 410;
export const EARTH_N = EARTH_LAND + EARTH_LIGHT + EARTH_TOKYO;

/** 弧の先端の向き（東京から外の宇宙へ、斜め上下左右の4方向。実在の都市には置かない） */
const ARC_DIRS: Vec3[] = [
  [-1.1, 0.8, 0],
  [1.1, 0.9, 0],
  [1.2, -0.7, 0],
  [-1.0, -0.8, 0],
];
/** Works の4分類に対応する「渡す火の弧」の先端 */
export const ARC_TIPS: Vec3[] = ARC_DIRS.map((d) =>
  mul(norm([TOKYO_FRONT[0] * 1.6 + d[0], TOKYO_FRONT[1] * 1.6 + d[1], TOKYO_FRONT[2] * 1.6 + d[2]]), EARTH_R * 1.75),
);

/** 地球のヨーの揺れ（回し続けず、日本を正面に保ったまま ±17° ほど揺らす） */
export const swayAngle = (time: number): number => 0.3 * Math.sin(time * 0.12);

/** y 軸まわりの回転（GLSL / WGSL の rotY と同じ） */
export const rotY = (v: Vec3, a: number): Vec3 => {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [c * v[0] + s * v[2], v[1], -s * v[0] + c * v[2]];
};

/** k 番目の弧の上の点。s = 0 が東京（揺れを掛けた位置）、1 が先端（揺れなし） */
export const arcPoint = (k: number, s: number, sway: number): Vec3 => {
  const a = mul(rotY(TOKYO_FRONT, sway), EARTH_R);
  const b = ARC_TIPS[k];
  // 制御点: 中点から、画面の上で横へふくらませ、少しカメラ側へ出す（地球の前を直線で横切らないように）
  const c: Vec3 = [
    (a[0] + b[0]) * 0.5 - (b[1] - a[1]) * 0.35 + TOKYO_FRONT[0] * 0.6,
    (a[1] + b[1]) * 0.5 + (b[0] - a[0]) * 0.35 + TOKYO_FRONT[1] * 0.6,
    (a[2] + b[2]) * 0.5 + TOKYO_FRONT[2] * 0.6,
  ];
  const u = 1 - s;
  return [
    u * u * a[0] + 2 * u * s * c[0] + s * s * b[0],
    u * u * a[1] + 2 * u * s * c[1] + s * s * b[1],
    u * u * a[2] + 2 * u * s * c[2] + s * s * b[2],
  ];
};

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
  rim: '#7a3cff',
  rimDeep: '#1e2f6b',
  land: '#1e2f6b',
  light: '#ffb347',
  lightHi: '#ffd58a',
  tokyo: '#fff1cf',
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
const EARTH_LAND = ${EARTH_LAND}.0;
const EARTH_LIGHT = ${EARTH_LIGHT}.0;
const EARTH_TOKYO = ${EARTH_TOKYO}.0;
const CITY_TILT = ${f(CITY_TILT)};
const CITY_W = ${f(CITY_W)};
const CITY_D = ${f(CITY_D)};
fn arcTip(k: i32) -> vec3f {
  var t = array<vec3f, 4>(${ARC_TIPS.map((t) => v3(t, 'vec3f')).join(', ')});
  return t[clamp(k, 0, 3)];
}
fn swayAngle(time: f32) -> f32 { return 0.3 * sin(time * 0.12); }
fn rotY(v: vec3f, a: f32) -> vec3f {
  let c = cos(a);
  let s = sin(a);
  return vec3f(c * v.x + s * v.z, v.y, -s * v.x + c * v.z);
}
fn arcPoint(k: i32, s: f32, sway: f32) -> vec3f {
  let a = rotY(TOKYO_FRONT, sway) * EARTH_R;
  let b = arcTip(k);
  let c = (a + b) * 0.5 + vec3f(-(b.y - a.y), b.x - a.x, 0.0) * 0.35 + TOKYO_FRONT * 0.6;
  let u = 1.0 - s;
  return u * u * a + 2.0 * u * s * c + s * s * b;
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
const float EARTH_LAND = ${EARTH_LAND}.0;
const float EARTH_LIGHT = ${EARTH_LIGHT}.0;
const float EARTH_TOKYO = ${EARTH_TOKYO}.0;
const float CITY_TILT = ${f(CITY_TILT)};
const float CITY_W = ${f(CITY_W)};
const float CITY_D = ${f(CITY_D)};
vec3 arcTip(int k){
  ${ARC_TIPS.map((t, i) => `if (k == ${i}) return ${v3(t, 'vec3')};`).join('\n  ')}
  return ${v3(ARC_TIPS[3], 'vec3')};
}
float swayAngle(float time){ return 0.3 * sin(time * 0.12); }
vec3 rotY(vec3 v, float a){
  float c = cos(a);
  float s = sin(a);
  return vec3(c * v.x + s * v.z, v.y, -s * v.x + c * v.z);
}
vec3 arcPoint(int k, float s, float sway){
  vec3 a = rotY(TOKYO_FRONT, sway) * EARTH_R;
  vec3 b = arcTip(k);
  vec3 c = (a + b) * 0.5 + vec3(-(b.y - a.y), b.x - a.x, 0.0) * 0.35 + TOKYO_FRONT * 0.6;
  float u = 1.0 - s;
  return u * u * a + 2.0 * u * s * c + s * s * b;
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

// 3 夜の地球: 大気の縁 / 陸 / 街明かりと東京 / 東京から外へ伸びる4本の弧
vec4 earthShape(vec4 a, vec3 b, float time){
  float sway = swayAngle(time);
  if (a.w < 0.2) {
    // 大気の縁: カメラから見た輪郭に寄せた殻（粒の少ない WebGL2 版でも丸い輪郭が出るように）
    float th = a.x * 2.0 * PI;
    float z = (1.0 - pow(a.y, 0.35)) * 0.6;
    float rr = sqrt(1.0 - z * z);
    gTint = vec4(mix(C_RIM, C_RIM_DEEP, z / 0.6), 0.9);
    return vec4(vec3(rr * cos(th), rr * sin(th), z) * EARTH_R * (1.03 + 0.05 * b.x), 0.5 * (1.0 - z));
  }
  if (a.w < 0.9) {
    bool land = a.w < 0.5;
    float r = fract(a.x * 7.13 + a.y * 3.71 + b.x * 1.37);
    float idx = land ? floor(r * EARTH_LAND) : EARTH_LAND + floor(r * (EARTH_LIGHT + EARTH_TOKYO));
    vec3 d;
    float al;
    if (earthReady() < 0.5) {
      // 点の表を読み込むまで（読み込めなかったときも）は淡い球
      d = sphereDir(a.x, a.y);
      al = 0.35;
      gTint = vec4(C_LAND, 0.9);
    } else {
      vec4 e = earthAt(idx);
      d = e.xyz;
      float kind = floor(e.w);
      float br = fract(e.w);
      if (kind < 0.5) { al = 0.3 + 0.25 * br; gTint = vec4(C_LAND, 0.95); }
      else if (kind < 1.5) { al = 0.5 + 0.5 * br; gTint = vec4(mix(C_LIGHT, C_LIGHT_HI, br), 0.9); }
      else { al = 1.0; gTint = vec4(C_TOKYO, 1.0); }
    }
    d = rotY(d, sway);
    // 裏の半球は消す（透けた街明かりが加算で正面をにごらせるため）
    return vec4(d * EARTH_R * (land ? 1.0 : 1.006), al * smoothstep(-0.15, 0.25, d.z));
  }
  // 渡す火の弧: 東京から先端へ、火が流れ続ける
  int k = int(floor(b.z * 4.0));
  float s = fract(b.x + time * 0.08);
  gTint = vec4(arcColor(k), 0.95);
  return vec4(arcPoint(k, s, sway) + (a.xyz - 0.5) * 0.035, 0.65 * smoothstep(0.0, 0.06, s) * (1.0 - 0.4 * s));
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

// 3 夜の地球（webgl2.ts の GLSL と同じ式。geo.ts の SHAPES_GLSL を参照）
fn earthShape(a: vec4f, b: vec3f, time: f32) -> vec4f {
  let sway = swayAngle(time);
  if (a.w < 0.2) {
    let th = a.x * 2.0 * PI;
    let z = (1.0 - pow(a.y, 0.35)) * 0.6;
    let rr = sqrt(1.0 - z * z);
    gTint = vec4f(mix(C_RIM, C_RIM_DEEP, z / 0.6), 0.9);
    return vec4f(vec3f(rr * cos(th), rr * sin(th), z) * EARTH_R * (1.03 + 0.05 * b.x), 0.5 * (1.0 - z));
  }
  if (a.w < 0.9) {
    let land = a.w < 0.5;
    let r = fract(a.x * 7.13 + a.y * 3.71 + b.x * 1.37);
    let idx = select(EARTH_LAND + floor(r * (EARTH_LIGHT + EARTH_TOKYO)), floor(r * EARTH_LAND), land);
    var d: vec3f;
    var al: f32;
    if (earthReady() < 0.5) {
      d = sphereDir(a.x, a.y);
      al = 0.35;
      gTint = vec4f(C_LAND, 0.9);
    } else {
      let e = earthAt(u32(idx));
      d = e.xyz;
      let kind = floor(e.w);
      let br = fract(e.w);
      if (kind < 0.5) { al = 0.3 + 0.25 * br; gTint = vec4f(C_LAND, 0.95); }
      else if (kind < 1.5) { al = 0.5 + 0.5 * br; gTint = vec4f(mix(C_LIGHT, C_LIGHT_HI, br), 0.9); }
      else { al = 1.0; gTint = vec4f(C_TOKYO, 1.0); }
    }
    d = rotY(d, sway);
    return vec4f(d * EARTH_R * select(1.006, 1.0, land), al * smoothstep(-0.15, 0.25, d.z));
  }
  let k = i32(floor(b.z * 4.0));
  let s = fract(b.x + time * 0.08);
  gTint = vec4f(arcColor(k), 0.95);
  return vec4f(arcPoint(k, s, sway) + (a.xyz - 0.5) * 0.035, 0.65 * smoothstep(0.0, 0.06, s) * (1.0 - 0.4 * s));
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
