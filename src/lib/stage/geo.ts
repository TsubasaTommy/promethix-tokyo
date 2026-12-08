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
  const c = mul(norm([a[0] + b[0], a[1] + b[1], a[2] + b[2]]), EARTH_R * 1.55);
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
  return [streetX(t) + (k % 2 === 0 ? -0.6 : 0.6), -CITY_D + t * CITY_D * 2, 1.2 + 0.1 * k];
};
/** k 番目の塔の頂（形の座標）。5工程に対応する */
export const towerTop = (k: number): Vec3 => {
  const [x, z, h] = towerBase(k);
  return tilt(x, h, z);
};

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
  let c = normalize(a + b) * EARTH_R * 1.55;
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
  return vec3f(streetX(t) + select(0.6, -0.6, k % 2 == 0), -CITY_D + t * CITY_D * 2.0, 1.2 + 0.1 * f32(k));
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
  vec3 c = normalize(a + b) * EARTH_R * 1.55;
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
  return vec3(streetX(t) + (k % 2 == 0 ? -0.6 : 0.6), -CITY_D + t * CITY_D * 2.0, 1.2 + 0.1 * float(k));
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
