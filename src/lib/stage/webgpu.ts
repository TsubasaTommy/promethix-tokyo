/// <reference types="@webgpu/types" />
/**
 * 火の核の WebGPU 版。依存ライブラリなし。
 *
 * 3D 格子の流体（fluid.ts）と約24万粒を組み合わせた炎:
 *   - 形の粒（6割） … 形の番号から求めた目標点へばねで引かれ、流体の流れに少し揺らされる。
 *                     熱い粒は自分のいるセルに熱を積み、流体の熱源になる
 *   - 炎の粒（4割） … 形の表面から生まれ、流体の速度に乗って流れ、その場所の温度で光って消える
 *   - 温度の場そのものもレイマーチで描き、炎の連続した体を出す
 * 形の定義（shape()）は WebGL2 版の GLSL と同じ数式。
 *
 * 1フレームの流れ: 粒のシミュレーション → 流体（compute）→ 空・星・炎の体・粒をリニアの半精度バッファへ →
 * ブルーム（webgl2.ts と同じ手順と係数）→ sRGB に戻して画面へ。
 * 共通の状態（スクロール・配置・入力・品質）は scene.ts が持つ。
 */

import { CAMERA_Z, FIRE, FOV, LAST_SHAPE, linear, SUN, type FrameState, type StageRenderer } from './scene';
import { EARTH_N, GEO_WGSL, SHAPES_WGSL } from './geo';
import { WORKS_ARC_COLORS } from '@/lib/ember-shapes';
import { createFlares } from './flares';
import { EV_ENV, EV_FLASH, EV_STRIDE, EV_TOTAL } from './events';
import { createFluid, gridFor, GRID_WGSL, trilinear } from './fluid';
import { BLOOM } from './webgl2';
import { createJourneyGpu } from './journey-gpu';
import { createWorld } from './world';
import { createSeaside } from './seaside';
import { createMascots } from './mascots';

/** 炎の粒の割合（シードの b.w がこれ未満の粒が炎になる） */
const FLAME = 0.4;

/**
 * シーン（形の番号）ごとの火の性格。スクロールに合わせて隣どうしを補間し、流体と色に渡す。
 * 並びは ember-shapes.ts の番号順。縁の色（tint）はシーンどうしで色相が被らないように選んである
 * （橙・金・深紅・菫・青緑・紅紫・黄緑・銀）。ときどき起こる見せ場は flares.ts。
 */
interface Mood {
  /** 浮力（負なら炎が下へ流れ落ちる） */
  buoyancy: number;
  /** 冷却の速さ（小さいほど炎が長く残る） */
  cool: number;
  /** 渦の閉じ込め（大きいほど細かい渦を巻く） */
  vorticity: number;
  /** 熱源のちらつき 0〜1 */
  flicker: number;
  /** 軸のまわりを巡る流れ */
  swirl: number;
  /** 中心から外へ漂う流れ */
  radial: number;
  /** 横風 */
  wind: number;
  /** 速度の減衰（毎秒） */
  drag: number;
  /** 冷えた縁の色（sRGB の 16 進）とその割合 */
  tint: string;
  tintAmount: number;
  /** 渦巻きの軸（形の座標。モデル行列で回る） */
  axis: [number, number, number];
  /** 粒の瞬き 0〜1 */
  twinkle: number;
  /** 炎の粒の寿命の倍率 */
  life: number;
  /** 炎の体（レイマーチ）の明るさの倍率 */
  volume: number;
  /** 粒の明るさの倍率（省略時 1） */
  glow?: number;
}
const MOODS: Mood[] = [
  // 0 燃える球体: 太陽。中心から全方向へもやのように噴き出すコロナ
  { buoyancy: 0.2, cool: 0.3, vorticity: 9, flicker: 0.8, swirl: 0.15, radial: 2.8, wind: 0, drag: 0.45, tint: '#c2410c', tintAmount: 0, axis: [0, 1, 0], twinkle: 0, life: 2.4, volume: 1.4 },
  // 1 輪と芯: 輪の軸のまわりを渦巻く金の炎（金）
  { buoyancy: 1.0, cool: 0.32, vorticity: 3, flicker: 0.4, swirl: 1.7, radial: 0, wind: 0, drag: 0.55, tint: '#ffd23f', tintAmount: 0.5, axis: [-0.113, 0.392, -0.913], twinkle: 0.25, life: 1.5, volume: 0.85 },
  // 2 3つの火: ねじれ合いながら昇る3本の炎（深紅）
  { buoyancy: 3.6, cool: 0.5, vorticity: 7, flicker: 0.75, swirl: 0.7, radial: 0, wind: 0, drag: 0.4, tint: '#ff1f3d', tintAmount: 0.55, axis: [0, 1, 0], twinkle: 0, life: 1, volume: 1 },
  // 3 網の地球: 炎ではなく光の網。浮力はほぼなく、炎の粒は短く淡い青にして網の線を濁らせない（瞬きも控える）
  { buoyancy: 0.05, cool: 0.8, vorticity: 2, flicker: 0.2, swirl: 0, radial: 0.1, wind: 0, drag: 0.8, tint: '#6f8cff', tintAmount: 0.6, axis: [0, 1, 0], twinkle: 0.1, life: 0.6, volume: 0.1 },
  // 4 4本の軌道: 中心を周回する炎（青緑）
  { buoyancy: 0.4, cool: 0.3, vorticity: 2.5, flicker: 0.3, swirl: 2.6, radial: 0, wind: 0, drag: 0.5, tint: '#1fd6ff', tintAmount: 0.85, axis: [0, 1, 0.35], twinkle: 0.3, life: 1.8, volume: 0.6 },
  // 5 夜の街: 炎ではなく灯。窓と車の光は粒の色で見せ、炎はほとんど立てない（差し色は紅紫のネオン）
  { buoyancy: 0.3, cool: 0.75, vorticity: 2, flicker: 0.2, swirl: 0, radial: 0, wind: 0, drag: 0.7, tint: '#ff3fb4', tintAmount: 0.4, axis: [0, 1, 0], twinkle: 0.5, life: 1.0, volume: 0.12 },
  // 6 漂う火の粉: 風に流れて瞬く蛍火（黄緑）
  { buoyancy: 0.5, cool: 0.12, vorticity: 2, flicker: 0.8, swirl: 0.2, radial: 0, wind: 0.45, drag: 0.9, tint: '#b6ff5c', tintAmount: 0.5, axis: [0, 1, 0], twinkle: 1, life: 2.6, volume: 0.5, glow: 2.6 },
  // 7 フィナーレ: 核は消え、小さな形と瞬く星が夜空に散らばる（銀）。炎は静かに冷ます
  { buoyancy: 0.3, cool: 0.9, vorticity: 2, flicker: 0.2, swirl: 0, radial: 0, wind: 0, drag: 0.8, tint: '#e6ebff', tintAmount: 0.4, axis: [0, 1, 0], twinkle: 1, life: 1, volume: 0.3, glow: 1.4 },
];
/** フィナーレの星の色（淡い金・薔薇・水色・藤・若葉・杏） */
const FINALE_JEWELS = ['#ffe3a3', '#ffb3c7', '#a8e8ff', '#c9b8ff', '#bff5c8', '#ffc59a']
  .map((h) => `vec3f(${linear(h).map((v) => v.toFixed(4)).join(', ')})`)
  .join(', ');
/** 形ごとの、流体へ積む熱の倍率。地球と街は灯として見せるので下げる */
const HEAT_MUL = [1, 1, 1, 0.25, 1, 0.25, 1, 1].map((v) => v.toFixed(2)).join(', ');
const MOOD_VEC = MOODS.map((m) => {
  const t = linear(m.tint);
  return [
    m.buoyancy, m.cool, m.vorticity, m.flicker,
    m.swirl, m.radial, m.wind, m.drag,
    t[0], t[1], t[2], m.tintAmount,
    ...m.axis, m.twinkle,
    m.life, m.volume, m.glow ?? 1, 0,
  ];
});

/** 動く熱源の数（見せ場 1 + 仕掛け。書式は events.ts） */
const EVENTS = EV_TOTAL;

/* uniform の並び（WGSL の struct Frame と一致させる。単位は float） */
const U = {
  viewProj: 0,
  model: 16,
  pointer: 32, //   x, y, on, impulse
  res: 36, //       w, h, pixel, aspect
  skyTop: 40, //    rgb, time
  skyBottom: 44, // rgb, scroll
  skyGlow: 48, //   rgb, opacity
  params: 52, //    state, ignite, dt, snap
  misc: 56, //      glowAt.x, glowAt.y, count, size
  look: 60, //      alphaScale, sizeScale, volume, -
  cold: 64,
  warm: 68,
  hot: 72,
  grid0: 76, //     min.xyz, cell
  grid1: 80, //     nx, ny, nz, 熱源の係数
  grid2: 84, //     ポインタの速度 x, y, tan(fov/2), カメラの z
  mood0: 88, //     浮力, 冷却, 渦の閉じ込め, ちらつき
  mood1: 92, //     渦巻き, 外への流れ, 風, 減衰
  mood2: 96, //     冷えた縁の色 rgb, その割合
  mood3: 100, //    渦巻きの軸 xyz（形の座標）, 瞬き
  mood4: 104, //    炎の粒の寿命の倍率, 炎の体の明るさ, 粒の明るさ, -
  // 動く熱源 ×EVENTS（1つ EV_STRIDE float。書式は events.ts）。0 番は見せ場（flares.ts）、1 番以降は仕掛け（gimmicks.ts）
  ev: 108,
  world: 108 + EVENTS * EV_STRIDE, //    燃えている熱源の数（番号の最大 + 1）, -, 縦の風, 眠り
  extra: 112 + EVENTS * EV_STRIDE, //    日の出, 星座線, 地平線の高さ, -
  length: 116 + EVENTS * EV_STRIDE,
};

const COMMON = /* wgsl */ `
// 動く熱源（flares.ts / gimmicks.ts の書式）
const EV_COUNT = ${EVENTS}u;
struct Ev {
  pos: vec4f,    // xyz = 位置, w = 半径
  vel: vec4f,    // xyz = 噴き出す速度, w = 熱
  shape: vec4f,  // x = 外向きの速さ, y = 衝撃波の半径, z = 浮力の増し, w = 強さ
  color: vec4f,  // rgb = 色, w = 割合
  spin: vec4f,   // x = 渦の速さ, y = 粒を生む割合, z = 夜空の閃光, w = 線の長さ
}
// 熱源の線分（pos から速度と逆向きへ spin.w の長さ）。線の長さが 0 なら点
fn evAxis(e: Ev) -> vec3f { return -normalize(e.vel.xyz + vec3f(1e-5, 0.0, 0.0)) * e.spin.w; }
// 点 p から熱源（点または線分）への差
fn evDelta(e: Ev, p: vec3f) -> vec3f {
  let d = p - e.pos.xyz;
  if (e.spin.w <= 0.0) { return d; }
  let ax = evAxis(e);
  return d - ax * clamp(dot(d, ax) / dot(ax, ax), 0.0, 1.0);
}
struct Frame {
  viewProj: mat4x4f,
  model: mat4x4f,
  pointer: vec4f,
  res: vec4f,
  skyTop: vec4f,
  skyBottom: vec4f,
  skyGlow: vec4f,
  params: vec4f,
  misc: vec4f,
  look: vec4f,
  cold: vec4f,
  warm: vec4f,
  hot: vec4f,
  grid0: vec4f,
  grid1: vec4f,
  grid2: vec4f,
  mood0: vec4f,
  mood1: vec4f,
  mood2: vec4f,
  mood3: vec4f,
  mood4: vec4f,
  ev: array<Ev, ${EVENTS}>,
  world: vec4f,
  extra: vec4f,
}
struct Part {
  pos: vec4f,   // xyz = ワールド座標, w = 寿命（炎の粒のみ。1 → 0）
  vel: vec4f,   // xyz = 速度, w = 生まれたときの不透明度（炎の粒）
  look: vec4f,  // x = 熱さ 0〜1, y = 不透明度, z = 炎なら 1
}
@group(0) @binding(0) var<uniform> F: Frame;

const PI = 3.14159265359;

// Ashima Arts / Stefan Gustavson の 3D simplex noise（勾配つき、MIT）
fn mod289v3(x: vec3f) -> vec3f { return x - floor(x * (1.0 / 289.0)) * 289.0; }
fn mod289v4(x: vec4f) -> vec4f { return x - floor(x * (1.0 / 289.0)) * 289.0; }
fn permute(x: vec4f) -> vec4f { return mod289v4(((x * 34.0) + 10.0) * x); }
fn taylorInvSqrt(r: vec4f) -> vec4f { return 1.79284291400159 - 0.85373472095314 * r; }
fn snoiseGrad(v: vec3f, grad: ptr<function, vec3f>) -> f32 {
  let C = vec2f(1.0 / 6.0, 1.0 / 3.0);
  let D = vec4f(0.0, 0.5, 1.0, 2.0);
  var i = floor(v + dot(v, C.yyy));
  let x0 = v - i + dot(i, C.xxx);
  let g = step(x0.yzx, x0.xyz);
  let l = 1.0 - g;
  let i1 = min(g.xyz, l.zxy);
  let i2 = max(g.xyz, l.zxy);
  let x1 = x0 - i1 + C.xxx;
  let x2 = x0 - i2 + C.yyy;
  let x3 = x0 - D.yyy;
  i = mod289v3(i);
  let p = permute(permute(permute(i.z + vec4f(0.0, i1.z, i2.z, 1.0)) + i.y + vec4f(0.0, i1.y, i2.y, 1.0)) + i.x + vec4f(0.0, i1.x, i2.x, 1.0));
  let n_ = 0.142857142857;
  let ns = n_ * D.wyz - D.xzx;
  let j = p - 49.0 * floor(p * ns.z * ns.z);
  let x_ = floor(j * ns.z);
  let y_ = floor(j - 7.0 * x_);
  let x = x_ * ns.x + ns.yyyy;
  let y = y_ * ns.x + ns.yyyy;
  let h = 1.0 - abs(x) - abs(y);
  let b0 = vec4f(x.xy, y.xy);
  let b1 = vec4f(x.zw, y.zw);
  let s0 = floor(b0) * 2.0 + 1.0;
  let s1 = floor(b1) * 2.0 + 1.0;
  let sh = -step(h, vec4f(0.0));
  let a0 = b0.xzyw + s0.xzyw * sh.xxyy;
  let a1 = b1.xzyw + s1.xzyw * sh.zzww;
  var p0 = vec3f(a0.xy, h.x);
  var p1 = vec3f(a0.zw, h.y);
  var p2 = vec3f(a1.xy, h.z);
  var p3 = vec3f(a1.zw, h.w);
  let norm = taylorInvSqrt(vec4f(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
  p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
  let m = max(0.5 - vec4f(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), vec4f(0.0));
  let m2 = m * m;
  let m4 = m2 * m2;
  let pdotx = vec4f(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3));
  let temp = m2 * m * pdotx;
  var gr = -8.0 * (temp.x * x0 + temp.y * x1 + temp.z * x2 + temp.w * x3);
  gr += m4.x * p0 + m4.y * p1 + m4.z * p2 + m4.w * p3;
  *grad = gr * 105.0;
  return 105.0 * dot(m4, pdotx);
}
fn snoise(v: vec3f) -> f32 { var g: vec3f; return snoiseGrad(v, &g); }

fn heatColor(h: f32) -> vec3f {
  var c = mix(F.cold.rgb, F.warm.rgb, smoothstep(0.0, 0.55, h));
  return mix(c, F.hot.rgb, smoothstep(0.6, 1.0, h));
}
`;

const SIM = /* wgsl */ `
${COMMON}
@group(0) @binding(1) var<storage, read> seeds: array<vec4f>;
@group(0) @binding(2) var<storage, read_write> parts: array<Part>;
@group(0) @binding(3) var<storage, read> fluid: array<vec4f>;
@group(0) @binding(4) var<storage, read_write> heatAcc: array<atomic<i32>>;
// 形 3 網の地球の表（geo.ts の EARTH_N 個）。読み込むまでは F.extra.w = 0
@group(0) @binding(5) var<storage, read> earth: array<vec4f>;
${GRID_WGSL}
${trilinear('sampleFluid', 'fluid')}

fn sphereDir(u: f32, v: f32) -> vec3f {
  let th = u * 2.0 * PI;
  let z = v * 2.0 - 1.0;
  let r = sqrt(max(0.0, 1.0 - z * z));
  return vec3f(r * cos(th), z, r * sin(th));
}
// GLSL の mat2(c, -s, s, c) * p と同じ回転（WebGL2 版と形を一致させる）
fn rot(p: vec2f, a: f32) -> vec2f {
  let c = cos(a);
  let s = sin(a);
  return vec2f(c * p.x + s * p.y, -s * p.x + c * p.y);
}

// 形の中の色（形 3・5 が書く。rgb はリニア、a は混ぜる量）
var<private> gTint: vec4f;
fn earthAt(idx: u32) -> vec4f { return earth[min(idx, ${EARTH_N - 1}u)]; }
fn earthReady() -> f32 { return F.extra.w; }
${GEO_WGSL}
${SHAPES_WGSL}

// 形の定義。webgl2.ts の GLSL shape() と同じ数式。w は不透明度
fn baseShape(i: i32, a: vec4f, b: vec3f, time: f32) -> vec4f {
  if (i == 0) {
    let d = sphereDir(a.x, a.y);
    if (a.w > 0.82) {
      let life = fract(b.x + time * (0.05 + b.y * 0.07));
      return vec4f(d * (1.5 + life * 1.6), (1.0 - life) * 0.9);
    }
    return vec4f(d * 1.5 * pow(a.z, 0.55), 1.0);
  }
  if (i == 1) {
    var p: vec3f;
    if (a.w < 0.16) {
      p = sphereDir(a.x, a.y) * 0.42 * pow(a.z, 0.33);
    } else {
      let th = a.x * 2.0 * PI + time * 0.05;
      let rr = 2.05 + (b.x - 0.5) * 0.28 * (0.6 + a.z);
      p = vec3f(cos(th) * rr, (b.y - 0.5) * 0.12, sin(th) * rr);
    }
    let yz = rot(p.yz, 1.15);
    p = vec3f(p.x, yz);
    let xy = rot(p.xy, -0.28);
    p = vec3f(xy, p.z);
    return vec4f(p, 1.0);
  }
  if (i == 2) {
    let k = floor(a.w * 3.0);
    let ang = k * 2.0944 + 1.5708;
    let c = vec3f(cos(ang) * 1.45, sin(ang) * 1.35 - 0.15, 0.0);
    return vec4f(c + sphereDir(a.x, a.y) * 0.68 * pow(a.z, 0.42), 1.0);
  }
  if (i == 3) { return earthShape(a, b, time); }
  if (i == 4) {
    let k = floor(a.w * 4.0);
    let th = a.x * 2.0 * PI + time * (0.06 + k * 0.025) * ((k % 2.0) * 2.0 - 1.0);
    let rr = 1.0 + k * 0.42 + (b.x - 0.5) * 0.05;
    var p = vec3f(cos(th) * rr, (b.y - 0.5) * 0.04, sin(th) * rr);
    let yz = rot(p.yz, 0.5 + k * 0.33);
    p = vec3f(p.x, yz);
    let xz = rot(p.xz, k * 0.85);
    p = vec3f(xz.x, p.y, xz.y);
    return vec4f(p, 1.0);
  }
  if (i == 5) { return cityShape(a, b, time); }
  if (i == 6) {
    let y = fract(a.y + time * (0.006 + a.z * 0.01));
    return vec4f((a.x - 0.5) * 13.0, (y - 0.5) * 8.0, (b.x - 0.5) * 4.0, sin(y * PI) * step(0.6, b.y));
  }
  let life = fract(a.x + time * (0.16 + a.w * 0.22));
  let h = pow(life, 0.85);
  let rad = (1.0 - h) * 0.9 * pow(a.y, 0.55) + 0.03;
  let th = a.z * 2.0 * PI;
  var p = vec3f(cos(th) * rad, h * 3.5 - 1.7, sin(th) * rad);
  p.x += sin(h * 5.0 - time * 2.2 + b.x * 2.0) * 0.16 * h;
  return vec4f(p, (1.0 - life) * 1.15);
}

// 7 フィナーレ（Contact）: 火の核は消え、これまでの形が小さくなって夜空に散らばる（順に灯る）。残りは瞬く星。
// 座標はワールド座標そのまま（scene.ts の配置は中心・倍率 1、回転なし）。形の並びは横長と縦長で別（縦長は本文が全幅なので、画面上端の空いた帯に小さく並べ、星も淡くする）
fn finale(a: vec4f, b: vec3f, time: f32) -> vec4f {
  let hh = ${(Math.tan(FOV / 2) * CAMERA_Z).toFixed(4)};
  let hw = hh * F.res.w;
  let g = floor(a.w * 14.0);
  if (g >= 6.0) {
    let tw = pow(0.5 + 0.5 * sin(time * (0.8 + b.x * 3.0) + b.y * 40.0), 10.0);
    // 日の出の空は前のまま見せるので、星は夜明けとともに消す
    return vec4f((a.x - 0.5) * 2.1 * hw, (a.y - 0.5) * 2.1 * hh, (a.z - 0.5) * 2.0, (0.12 + tw * 1.3) * (1.0 - F.extra.x) * select(0.4, 1.0, F.res.w > 1.0));
  }
  var wideA = array<vec3f, 7>(vec3f(0.80, 0.60, 0.26), vec3f(0.47, 0.80, 0.20), vec3f(0.87, 0.15, 0.16), vec3f(0.60, 0.25, 0.16), vec3f(0.42, 0.33, 0.17), vec3f(0.78, -0.12, 0.13), vec3f(0.55, -0.30, 0.20));
  var tallA = array<vec3f, 7>(vec3f(0.55, 0.86, 0.12), vec3f(-0.55, 0.88, 0.09), vec3f(0.00, 0.92, 0.07), vec3f(-0.82, 0.68, 0.07), vec3f(0.82, 0.66, 0.07), vec3f(-0.25, 0.72, 0.05), vec3f(0.25, 0.70, 0.09));
  let gi = i32(g);
  let anchor = select(tallA[gi], wideA[gi], F.res.w > 1.0);
  // 0 太陽・1 輪・2 三つの火・3 地球・4 軌道・5 街（6 番目以降は星）
  let local = baseShape(gi, vec4f(a.xyz, fract(a.w * 14.0)), b, time);
  // フィナーレの小さな形は淡い銀青のまま（地球と街の色は付けない）
  gTint = vec4f(0.0);
  // 地球（日本を正面に保つ）と街（大通りの向きを保つ）は回さない
  let xz = select(rot(local.xz, time * 0.25 + g * 0.9), local.xz, gi == 3 || gi == 5);
  // 形ごとに周期と位相の違う出入り（ランダムな順で、いつも2〜3個だけがうっすら浮かぶ）。よく見たら見えるくらいの淡さ
  let per = 8.0 + fract(sin(g * 12.9898) * 43758.5453) * 7.0;
  let ph = fract(time / per + fract(g * 0.618));
  let vis = smoothstep(0.0, 0.2, ph) * smoothstep(0.55, 0.35, ph);
  let p = vec3f(anchor.x * hw, anchor.y * hh, 0.0) + vec3f(xz.x, local.y, xz.y) * anchor.z;
  return vec4f(p, local.w * 0.15 * vis * (1.0 - F.extra.x * 0.4));
}
fn shape(i: i32, a: vec4f, b: vec3f, time: f32) -> vec4f {
  if (i == 7) { return finale(a, b, time); }
  return baseShape(i, a, b, time);
}

fn hash(n: u32) -> f32 {
  var x = n * 747796405u + 2891336453u;
  x = ((x >> ((x >> 28u) + 4u)) ^ x) * 277803737u;
  x = (x >> 22u) ^ x;
  return f32(x) / 4294967295.0;
}

@compute @workgroup_size(256)
fn main(@builtin(global_invocation_id) id: vec3u) {
  let i = id.x;
  if (i >= u32(F.misc.z)) { return; }
  let a = seeds[i * 2u];
  let b4 = seeds[i * 2u + 1u];
  let b = b4.xyz;
  let time = F.skyTop.w;
  let dt = F.params.z;
  let snap = F.params.w;
  let isFlame = b4.w < ${FLAME};

  // 形の番号から目標点を求める（WebGL2 版の頂点シェーダーと同じ補間）
  let s = clamp(F.params.x, 0.0, ${LAST_SHAPE}.0);
  let i0 = i32(floor(s));
  let i1 = min(i0 + 1, ${LAST_SHAPE});
  let f = s - floor(s);
  let st = clamp((f - a.w * 0.3) / 0.7, 0.0, 1.0);
  var t = st * st * (3.0 - 2.0 * st);
  if (snap > 0.5) { t = step(0.5, f); }
  var A = vec4f(0.0);
  gTint = vec4f(0.0);
  if (t < 1.0) { A = shape(i0, a, b, time); }
  var tintA = gTint;
  var B = A;
  gTint = vec4f(0.0);
  var tintB = tintA;
  if (t > 0.0) { B = shape(i1, a, b, time); tintB = gTint; }
  if (t >= 1.0) { A = B; tintA = tintB; }
  let tint = clamp(mix(tintA, tintB, t), vec4f(0.0), vec4f(1.0));
  // 形の粒の寿命と生まれたときの不透明度（炎の粒だけが使う）の欄に、形の中の色を詰めて PARTICLE へ渡す
  let tintW = floor(tint.b * 255.0) + tint.a * 0.999;
  let tintV = floor(tint.r * 255.0) * 256.0 + floor(tint.g * 255.0);
  // 地球と街は灯として見せるので、流体へ積む熱を下げる（燃えて見えないように）
  var heatMul = array<f32, ${LAST_SHAPE + 1}>(${HEAT_MUL});
  let giveMul = mix(heatMul[i0], heatMul[i1], t);
  var p = mix(A.xyz, B.xyz, t);
  let alpha = mix(A.w, B.w, t);
  let transit = sin(t * PI) * (1.0 - snap);
  p += normalize(p + 1e-3) * transit * (0.35 + b.z * 0.9);

  // 点火: 画面下の一点から燃え広がる
  var ig = clamp(F.params.y * 1.5 - a.w * 0.5, 0.0, 1.0);
  ig = ig * ig * (3.0 - 2.0 * ig);
  p = mix(vec3f(0.0, -2.6, 0.0) + (b - 0.5) * 0.04, p, ig);

  let goal = (F.model * vec4f(p, 1.0)).xyz;
  let center = F.model[3].xyz;
  // フィナーレの粒は中心から遠いので、熱さ（色）は粒ごとの乱数にし、流体には熱を積まない
  let fin = select(select(0.0, t, i1 == 7), 1.0, i0 == 7);
  let heat = mix(clamp(1.0 - length(p) / 1.9 + (b.y - 0.5) * 0.5, 0.0, 1.0), 0.25 + 0.75 * b.y, fin);

  var P = parts[i];
  if (snap > 0.5) {
    // 動きを減らす設定: 形の粒だけを目標点に置く（炎は出さない）
    P.pos = vec4f(goal, select(tintW, 0.0, isFlame));
    P.vel = vec4f(0.0, 0.0, 0.0, select(tintV, 0.0, isFlame));
    P.look = vec4f(heat, select(alpha * ig, 0.0, isFlame), select(0.0, 1.0, isFlame), 0.0);
    parts[i] = P;
    return;
  }

  var pos = P.pos.xyz;
  var vel = P.vel.xyz;
  let fl = sampleFluid(pos);

  // 格子より細かい揺らぎ（勾配つきノイズ2つの外積で、発散のない流れを作る）
  let q = pos * 0.9 + vec3f(0.0, -time * 0.6, time * 0.13);
  var g1: vec3f;
  var g2: vec3f;
  _ = snoiseGrad(q, &g1);
  _ = snoiseGrad(q * 1.7 + vec3f(31.4, 17.3, 7.1), &g2);
  let curl = cross(g1, g2) * 0.12;

  // ポインタの近くは押しのける
  let dl = pos.xy - F.pointer.xy;
  let push = normalize(dl + 1e-4) * F.pointer.z * 10.0 * exp(-dot(dl, dl) * 1.8);

  if (!isFlame) {
    // 形を保ちつつ、流れに少し引きずられる
    let acc = (goal - pos) * 22.0 - vel * 7.5 + (fl.xyz - vel) * 1.5 + curl * 0.6 + vec3f(push, 0.0);
    vel += acc * dt;
    P.look = vec4f(heat, alpha * ig, 0.0, 0.0);
    // 熱い粒はいるセルに熱を積む（流体の熱源）
    let give = heat * alpha * ig * (1.0 - fin) * giveMul;
    P.pos.w = tintW;
    P.vel.w = tintV;
    if (give > 0.02 && gInside(pos)) {
      atomicAdd(&heatAcc[gIdx(vec3i(floor(gCoord(pos) + 0.5)))], i32(give * 256.0));
    }
  } else {
    var life = P.pos.w - dt * (0.4 + (b4.w / ${FLAME}) * 0.8) / F.mood4.x;
    var born = P.vel.w;
    if (life <= 0.0 || ig < 0.6 || !gInside(pos)) {
      // 形の表面で生まれ直す
      let r = vec3f(hash(i * 3u + u32(time * 977.0)), hash(i * 7u + 13u + u32(time * 613.0)), hash(i * 11u + 5u + u32(time * 331.0)));
      pos = goal + (r - 0.5) * 0.06;
      vel = sampleFluid(pos).xyz;
      life = select(0.0, 1.0, ig >= 0.6);
      born = alpha * ig;
      // 動く熱源の最中は、一部の炎の粒をその熱源から生まれさせる。
      // born を 10 + 熱源の番号にして印にする（その熱源の色で光る）
      for (var k = 0u; k < min(u32(F.world.x), EV_COUNT); k++) {
        let e = F.ev[k];
        if (e.shape.w <= 0.0) { continue; }
        if (hash(i * 17u + k * 7919u + u32(time * 211.0)) < e.shape.w * e.spin.y) {
          let dir = normalize(r - 0.5 + 1e-4);
          // 線の熱源なら線分の上のどこかから
          let along = evAxis(e) * hash(i * 13u + k * 17u + u32(time * 151.0));
          var at = e.pos.xyz + along + dir * e.pos.w * sqrt(hash(i * 5u + k * 31u + u32(time * 97.0)));
          if (e.shape.y > 0.0) { at = e.pos.xyz + dir * e.shape.y; }
          pos = at;
          vel = e.vel.xyz * 0.6 + dir * e.shape.x * 0.5 + cross(vec3f(0.0, 0.0, 1.0), dir) * e.spin.x * 0.5;
          born = 10.0 + f32(k);
          break;
        }
      }
    }
    // 流体の速度に乗る（格子より細かい揺らぎを足して）
    vel = mix(vel, fl.xyz + curl * 0.5 + vec3f(push, 0.0) * 0.3, 1.0 - exp(-dt * 9.0));
    // その場所の温度で光る。生まれてすぐ明るくなり、冷えながら消える
    let T = fl.w;
    let fade = smoothstep(0.0, 0.25, life) * smoothstep(1.0, 0.92, life);
    let fromEv = born >= 9.5;
    let bornAlpha = select(born, 1.0, fromEv);
    // look.w = 熱源の番号 + 1（熱源から生まれた粒だけ）
    P.look = vec4f(clamp(T, 0.0, 1.0) * mix(0.55, 1.0, life), bornAlpha * fade * smoothstep(0.02, 0.3, T), 1.0, select(0.0, born - 9.0, fromEv));
    P.pos.w = life;
    P.vel.w = born;
  }

  // クリックの火の粉（そのフレームだけ外向きの衝撃）
  vel += normalize(pos - center + 1e-3) * F.pointer.w * (0.4 + b.x * 2.2) * 6.0;
  pos += vel * dt;
  P.pos = vec4f(pos, P.pos.w);
  P.vel = vec4f(vel, P.vel.w);
  parts[i] = P;
}
`;

const PARTICLE = /* wgsl */ `
${COMMON}
@group(0) @binding(1) var<storage, read> seeds: array<vec4f>;
@group(0) @binding(2) var<storage, read> parts: array<Part>;

struct VOut {
  @builtin(position) pos: vec4f,
  @location(0) uv: vec2f,
  @location(1) col: vec4f,
}

@vertex
fn vs(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> VOut {
  var o: VOut;
  let P = parts[ii];
  var alpha = P.look.y * F.skyGlow.w * F.look.x * F.mood4.z;
  if (alpha < 0.0015) {
    o.pos = vec4f(2.0, 2.0, 2.0, 1.0);
    return o;
  }
  let a = seeds[ii * 2u];
  let b4 = seeds[ii * 2u + 1u];
  let corner = vec2f(f32(vi & 1u) * 2.0 - 1.0, f32((vi >> 1u) & 1u) * 2.0 - 1.0);
  var clip = F.viewProj * vec4f(P.pos.xyz, 1.0);
  // フッター（海）が見えている間は、地平線より下の粒を海に沈める
  let sy = clip.y / clip.w * 0.5 + 0.5;
  alpha *= mix(1.0, smoothstep(F.extra.z - 0.012, F.extra.z + 0.004, sy), step(0.001, F.extra.z));
  let sizeRand = fract(a.z * 13.37 + b4.y * 7.77 + a.w * 3.11);
  let isFlame = P.look.z;
  // 炎の粒は冷えるほど少し広がる（煙のように）
  let grow = mix(1.0, 1.0 + (1.0 - P.pos.w) * 0.9, isFlame);
  // 瞬くシーン（蛍火・星雲）では粒を少し大きく、にじむ光にする
  // 瞬くシーン・見せ場で生まれた粒は少し大きく
  // フィナーレの星（finale() の 7 以上の組）は小粒にする
  let finAmt = clamp(F.params.x - ${LAST_SHAPE - 1}.0, 0.0, 1.0);
  let fg = i32(floor(a.w * 14.0));
  let finStar = select(0.0, finAmt, fg >= 6 && P.look.z < 0.5);
  let size = mix(1.0, 0.55, finStar) * F.misc.w * F.look.y * (0.35 + pow(sizeRand, 4.0) * 1.9) * grow * (1.0 + F.mood3.w * 0.8 + min(P.look.w, 1.0) * 0.7) * F.res.z * (10.0 / clip.w);
  clip = vec4f(clip.xy + corner * size / F.res.xy * clip.w, clip.zw);
  o.pos = clip;
  o.uv = corner;
  var col = heatColor(P.look.x);
  // 炎の粒は冷え際に暗い赤へ沈む
  col = mix(col, vec3f(0.32, 0.03, 0.006), isFlame * smoothstep(0.35, 0.0, P.look.x));
  // シーンによっては冷えた縁が別の色に染まる（菫・蒼・金緑など）
  col = mix(col, F.mood2.rgb * 1.3, F.mood2.w * smoothstep(0.75, 0.15, P.look.x));
  // 形 3・5 の粒は形の中の色（陸の瑠璃・街明かりの琥珀・車の白と赤など。SIM が pos.w / vel.w に詰めたもの）
  if (isFlame < 0.5) {
    let tint = vec4f(floor(P.vel.w / 256.0) / 255.0, (P.vel.w - floor(P.vel.w / 256.0) * 256.0) / 255.0, floor(P.pos.w) / 255.0, fract(P.pos.w) / 0.999);
    col = mix(col, tint.rgb * 1.3, tint.a);
  }
  // フィナーレ: 小さな形は目立たない淡い銀青に、星は粒ごとに色の違う小粒にしてきらめかせる（finale() と同じ組み分け）
  if (finAmt > 0.0 && isFlame < 0.5) {
    if (fg < 6) {
      col = mix(col, vec3f(0.42, 0.45, 0.62), finAmt * 0.85);
    } else {
      var jewels = array<vec3f, 6>(${FINALE_JEWELS});
      col = mix(col, jewels[u32(fract(a.x * 91.7 + a.y * 37.3) * 6.0) % 6u] * 1.8, finAmt);
    }
  }
  // 熱源から生まれた粒は、その熱源の色で光る
  if (P.look.w > 0.5) {
    let e = F.ev[min(u32(P.look.w - 0.5), ${EVENTS - 1}u)];
    col = mix(col, e.color.rgb * 1.5, e.color.w);
  }
  // 瞬き（蛍火・星雲）
  let tw = 0.5 + 0.5 * sin(F.skyTop.w * (2.0 + sizeRand * 5.0) + a.x * 40.0);
  alpha *= mix(1.0, tw * tw * 1.6, F.mood3.w);
  o.col = vec4f(col, alpha);
  return o;
}

@fragment
fn fs(in: VOut) -> @location(0) vec4f {
  let d = length(in.uv) * 0.5;
  var m = smoothstep(0.5, 0.0, d);
  m *= m;
  return vec4f(in.col.rgb * in.col.a * m, 0.0);
}
`;

/* 日の出（ページの最後まで読むと、空全体が夜明けの色に移り、フッターの罫線を地平線にして太陽が昇る）。webgl2.ts の GLSL と同じ式 */
const SUNRISE_WGSL = /* wgsl */ `
fn sunrise(c: vec3f, uv: vec2f, aspect: f32, rise: f32, h: f32) -> vec3f {
  if (rise <= 0.001 && h <= 0.001) { return c; }
  // 地平より下（フッター）は海。夜空より暗い藍にして、小さな文字を読みやすくする（水面の粒は world.ts）
  let above = select(1.0, smoothstep(h - 0.004, h + 0.004, uv.y), h > 0.001);
  let base = mix(c * 0.35 + vec3f(0.004, 0.007, 0.022), c, above);
  if (rise <= 0.001) { return base; }
  // 空全体が夜明けの色へ移る: 地平の金茜 → 中ほどの葡萄色 → 天頂の明け方の藍（文字が読める暗さに留める）
  let t = clamp((uv.y - h) / max(1.0 - h, 0.01), 0.0, 1.0);
  var dawn = mix(vec3f(0.5, 0.15, 0.065), vec3f(0.16, 0.05, 0.13), smoothstep(0.0, 0.32, t));
  dawn = mix(dawn, vec3f(0.035, 0.05, 0.17), smoothstep(0.35, 1.0, t));
  // 地平より下は朝の暗い海
  dawn = mix(vec3f(0.03, 0.022, 0.05), dawn, above);
  // 元の空（雲など）を少しだけ残す
  var col = mix(base, dawn + (c - vec3f(0.02, 0.025, 0.07)) * 0.25, rise * 0.92);
  // 太陽: 本文の列と火の核のあいだで、地平線（フッターの罫線）の向こうから昇る
  let sun = vec2f(${SUN.x.toFixed(3)}, h - ${SUN.below.toFixed(3)} + rise * ${SUN.climb.toFixed(3)});
  let d = (uv - sun) * vec2f(aspect, 1.0);
  let r = length(d);
  // 縦長の画面では本文が全幅に広がるので、光だけにして円盤は出さない
  let wide = smoothstep(0.85, 1.1, aspect);
  let k = rise * above;
  // 地平に沿って横に広がる朝の光の帯
  let band = exp(-(uv.y - h) * (uv.y - h) * 324.0) * exp(-abs(d.x) * 1.6);
  col += vec3f(1.0, 0.55, 0.22) * band * 0.4 * k;
  // 光と円盤は控えめにして、太陽の粒（world.ts）の光条と光環を見せる
  col += vec3f(1.0, 0.6, 0.28) * exp(-r * r * 22.0) * 0.25 * k * mix(0.5, 1.0, wide);
  col += vec3f(1.0, 0.86, 0.6) * (1.0 - smoothstep(0.055, 0.062, r)) * 0.3 * k * wide;
  return col;
}
`;

const SKY = /* wgsl */ `
${COMMON}
struct VOut { @builtin(position) pos: vec4f, @location(0) uv: vec2f }
@vertex
fn vs(@builtin(vertex_index) vi: u32) -> VOut {
  let p = vec2f(f32((vi << 1u) & 2u) * 2.0 - 1.0, f32(vi & 2u) * 2.0 - 1.0);
  var o: VOut;
  o.pos = vec4f(p, 0.0, 1.0);
  o.uv = p * 0.5 + 0.5;
  return o;
}
${SUNRISE_WGSL}
@fragment
fn fs(in: VOut) -> @location(0) vec4f {
  let uv = in.uv;
  let aspect = F.res.w;
  var col = mix(F.skyBottom.rgb, F.skyTop.rgb, smoothstep(0.0, 1.0, uv.y));
  col += F.skyGlow.rgb * pow(1.0 - uv.y, 3.0) * 0.55;
  let g = (uv - F.misc.xy) * vec2f(aspect, 1.0);
  col += F.skyGlow.rgb * 0.32 * exp(-dot(g, g) * 3.2);
  let q = vec3f(uv * vec2f(aspect, 1.0) * 1.6, F.skyTop.w * 0.02) + vec3f(0.0, F.skyBottom.w * 1.2, 0.0);
  let n = snoise(q) * 0.6;
  // 月夜の雲は青く、ごく薄く
  col += mix(vec3f(0.05, 0.05, 0.11), vec3f(0.006, 0.016, 0.026), smoothstep(0.0, 0.3, F.cold.w)) * smoothstep(0.0, 0.8, n);
  // 熱源の閃光: その色の光が夜空に差す
  for (var k = 0u; k < min(u32(F.world.x), EV_COUNT); k++) {
    let e = F.ev[k];
    if (e.shape.w <= 0.0) { continue; }
    let ec = F.viewProj * vec4f(e.pos.xyz, 1.0);
    let eu = (ec.xy / ec.w) * 0.5 + 0.5;
    let ed = (uv - eu) * vec2f(aspect, 1.0);
    col += e.color.rgb * e.shape.w * e.color.w * e.spin.z * (0.07 * exp(-dot(ed, ed) * 1.6) + 0.025);
  }
  col = sunrise(col, uv, aspect, F.extra.x, F.extra.z);
  return vec4f(col, 1.0);
}
`;

const STARS_WGSL = /* wgsl */ `
${COMMON}
@group(0) @binding(1) var<storage, read> stars: array<vec4f>;
struct VOut { @builtin(position) pos: vec4f, @location(0) uv: vec2f, @location(1) a: f32 }
@vertex
fn vs(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> VOut {
  let s = stars[ii];
  var p = s.xyz;
  let ph = s.w;
  let y = p.y + F.skyBottom.w * 3.0 * (0.6 + ph * 1.4) + 6.0;
  p.y = y - 12.0 * floor(y / 12.0) - 6.0;
  let corner = vec2f(f32(vi & 1u) * 2.0 - 1.0, f32((vi >> 1u) & 1u) * 2.0 - 1.0);
  var clip = F.viewProj * vec4f(p, 1.0);
  let size = (0.8 + ph * 1.6) * F.res.z;
  clip = vec4f(clip.xy + corner * size / F.res.xy * clip.w, clip.zw);
  var o: VOut;
  o.pos = clip;
  o.uv = corner;
  // 日の出とともに星は薄れる
  o.a = (0.45 + 0.55 * sin(F.skyTop.w * (0.6 + ph * 1.8) + ph * 40.0)) * 0.75 * (1.0 - F.extra.x * 0.75);
  return o;
}
@fragment
fn fs(in: VOut) -> @location(0) vec4f {
  let m = smoothstep(0.5, 0.0, length(in.uv) * 0.5);
  return vec4f(vec3f(0.85, 0.88, 1.0) * m * in.a, 0.0);
}
`;

/* Works の灯: 形が落ち着いてから、地球の4本の弧の先に1つずつ星が灯って瞬く（加算。地球と一緒に回り、裏に回ると消える）。
   線は引かない（弧と網そのものが線なので） */
const LINES_WGSL = /* wgsl */ `
${COMMON}
${GEO_WGSL}
struct VOut { @builtin(position) pos: vec4f, @location(0) uv: vec2f, @location(1) a: f32, @location(2) kind: f32, @location(3) col: vec3f }
// 弧の先（geo.ts の routePoint(k, 1, time)。flares.ts の clusterCenter と同じ）と、その色（Works の分類の色）
fn node(k: u32) -> vec3f { return earthRot(routeLocal(i32(k), 1.0), F.skyTop.w); }
fn nodeColor(k: u32) -> vec3f {
  var c = array<vec3f, 4>(${WORKS_ARC_COLORS.map((h) => `vec3f(${linear(h).map((v) => v.toFixed(4)).join(', ')})`).join(', ')});
  return c[min(k, 3u)];
}
fn ndc(p: vec3f) -> vec2f {
  let c = F.viewProj * F.model * vec4f(p, 1.0);
  return c.xy / c.w;
}
@vertex
fn vs(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> VOut {
  var o: VOut;
  let corner = vec2f(f32(vi & 1u) * 2.0 - 1.0, f32((vi >> 1u) & 1u) * 2.0 - 1.0);
  let prog = F.extra.y * 4.0;
  let px = 2.0 / F.res.y;
  let asp = vec2f(1.0 / F.res.w, 1.0);
  let fade = F.skyGlow.w * (1.0 - F.world.w * 0.5);
  if (ii < 4u) {
    // 線は引かない（画面の外へ捨てる）
    o.pos = vec4f(2.0, 2.0, 0.0, 1.0);
    o.uv = corner;
    o.a = 0.0;
    o.kind = 0.0;
    o.col = vec3f(0.0);
  } else {
    // 星: 順に灯って瞬く。裏の半球では消す
    let k = ii - 4u;
    let glow = smoothstep(f32(k), f32(k) + 0.3, prog);
    let size = px * 10.0 * (1.0 + 0.25 * sin(F.skyTop.w * 2.0 + f32(k) * 1.7));
    o.pos = vec4f(ndc(node(k)) + corner * size * asp, 0.0, 1.0);
    o.uv = corner;
    o.a = fade * glow * smoothstep(-0.1, 0.3, node(k).z / EARTH_R);
    o.kind = 1.0;
    o.col = nodeColor(k);
  }
  return o;
}
@fragment
fn fs(in: VOut) -> @location(0) vec4f {
  let col = in.col;
  if (in.kind < 0.5) {
    let m = 1.0 - smoothstep(0.0, 1.0, abs(in.uv.y));
    return vec4f(col * m * in.a * 0.35, 0.0);
  }
  let d = in.uv;
  let core = exp(-dot(d, d) * 18.0);
  let spikes = exp(-abs(d.x) * 22.0) * exp(-abs(d.y) * 2.5) + exp(-abs(d.y) * 22.0) * exp(-abs(d.x) * 2.5);
  return vec4f(mix(col, vec3f(1.0), core) * (core * 1.6 + spikes * 0.5) * in.a, 0.0);
}
`;

/* 炎の体: 温度の 3D テクスチャをレイマーチして、黒体のように光らせる（加算） */
const VOLUME_WGSL = /* wgsl */ `
${COMMON}
@group(0) @binding(1) var temp: texture_3d<f32>;
@group(0) @binding(2) var smp: sampler;
struct VOut { @builtin(position) pos: vec4f, @location(0) ndc: vec2f }
@vertex
fn vs(@builtin(vertex_index) vi: u32) -> VOut {
  let p = vec2f(f32((vi << 1u) & 2u) * 2.0 - 1.0, f32(vi & 2u) * 2.0 - 1.0);
  var o: VOut;
  o.pos = vec4f(p, 0.0, 1.0);
  o.ndc = p;
  return o;
}
fn emission(T: f32) -> vec3f {
  // 冷えた縁は暗い赤、熱い芯は白金（明るさは温度の2乗くらいで増える）
  var col = mix(vec3f(0.32, 0.03, 0.006), heatColor(clamp(T, 0.0, 1.0)), smoothstep(0.05, 0.6, T));
  col = mix(col, F.mood2.rgb, F.mood2.w * smoothstep(0.7, 0.1, T));
  return col * T * T;
}
@fragment
fn fs(in: VOut) -> @location(0) vec4f {
  let tanH = F.grid2.z;
  let ro = vec3f(0.0, 0.0, F.grid2.w);
  let rd = normalize(vec3f(in.ndc.x * tanH * F.res.w, in.ndc.y * tanH, -1.0));
  let bmin = F.grid0.xyz;
  let bmax = bmin + F.grid1.xyz * F.grid0.w;
  let t0 = (bmin - ro) / rd;
  let t1 = (bmax - ro) / rd;
  let tn = max(max(min(t0.x, t1.x), min(t0.y, t1.y)), min(t0.z, t1.z));
  let tf = min(min(max(t0.x, t1.x), max(t0.y, t1.y)), max(t0.z, t1.z));
  if (tf <= max(tn, 0.0)) { return vec4f(0.0); }
  let steps = 40;
  let len = (tf - max(tn, 0.0)) / f32(steps);
  // 画素ごとに出発点をずらして、段の縞を目立たなくする
  let jitter = fract(sin(dot(in.pos.xy, vec2f(12.9898, 78.233))) * 43758.5453);
  var t = max(tn, 0.0) + len * jitter;
  var acc = vec3f(0.0);
  for (var k = 0; k < steps; k++) {
    let p = ro + rd * t;
    let T = textureSampleLevel(temp, smp, (p - bmin) / (bmax - bmin), 0.0).r;
    var e = emission(T);
    // 熱源の付近は、その色に染めて明るくする
    for (var j = 0u; j < min(u32(F.world.x), EV_COUNT); j++) {
      let v = F.ev[j];
      if (v.shape.w <= 0.0) { continue; }
      let de = evDelta(v, p);
      let reach = v.pos.w * v.pos.w * 9.0 + v.shape.y * v.shape.y * 1.5 + 1.0;
      let tw = v.shape.w * v.color.w * exp(-dot(de, de) / reach);
      e = mix(e, v.color.rgb * (e.r + e.g + e.b) * 0.6, tw) * (1.0 + tw * 0.8);
    }
    acc += e * len;
    t += len;
  }
  return vec4f(acc * F.look.z * F.mood4.y * F.skyGlow.w, 0.0);
}
`;

/* ブルーム（webgl2.ts の GLSL と同じ手順） */
const POST_VS = /* wgsl */ `
struct VOut { @builtin(position) pos: vec4f, @location(0) uv: vec2f }
@vertex
fn vs(@builtin(vertex_index) vi: u32) -> VOut {
  let p = vec2f(f32((vi << 1u) & 2u) * 2.0 - 1.0, f32(vi & 2u) * 2.0 - 1.0);
  var o: VOut;
  o.pos = vec4f(p, 0.0, 1.0);
  o.uv = vec2f(p.x * 0.5 + 0.5, 0.5 - p.y * 0.5);
  return o;
}
`;

const BLOOM_WGSL = /* wgsl */ `
${POST_VS}
struct Post { texel: vec2f, threshold: f32, radius: f32 }
@group(0) @binding(0) var src: texture_2d<f32>;
@group(0) @binding(1) var smp: sampler;
@group(0) @binding(2) var<uniform> P: Post;
fn box(uv: vec2f) -> vec3f {
  let o = P.texel.xyxy * vec4f(-1.0, -1.0, 1.0, 1.0);
  return 0.25 * (textureSample(src, smp, uv + o.xy).rgb + textureSample(src, smp, uv + o.zy).rgb
               + textureSample(src, smp, uv + o.xw).rgb + textureSample(src, smp, uv + o.zw).rgb);
}
@fragment
fn prefilter(in: VOut) -> @location(0) vec4f {
  var c = box(in.uv);
  let br = max(c.r, max(c.g, c.b));
  let knee = P.threshold * 0.5;
  var soft = clamp(br - P.threshold + knee, 0.0, 2.0 * knee);
  soft = soft * soft / (4.0 * knee + 1e-4);
  c *= max(soft, br - P.threshold) / max(br, 1e-4);
  return vec4f(c, 1.0);
}
@fragment
fn down(in: VOut) -> @location(0) vec4f { return vec4f(box(in.uv), 1.0); }
@fragment
fn up(in: VOut) -> @location(0) vec4f {
  let d = P.texel.xyxy * vec4f(1.0, 1.0, -1.0, 0.0) * P.radius;
  let uv = in.uv;
  var s = textureSample(src, smp, uv - d.xy).rgb
        + textureSample(src, smp, uv - d.wy).rgb * 2.0
        + textureSample(src, smp, uv - d.zy).rgb
        + textureSample(src, smp, uv + d.zw).rgb * 2.0
        + textureSample(src, smp, uv).rgb * 4.0
        + textureSample(src, smp, uv + d.xw).rgb * 2.0
        + textureSample(src, smp, uv + d.zy).rgb
        + textureSample(src, smp, uv + d.wy).rgb * 2.0
        + textureSample(src, smp, uv + d.xy).rgb;
  return vec4f(s / 16.0, 1.0);
}
`;

/* 本文の列（横長の画面では左寄り、縦長では全幅）の背面を少し暗くし、強い光を押さえる。
   見せ場や炎が文字に重なっても読めるようにする（WebGL2 版の合成も同じ式）。
   body = 本文の列の右端（画面の割合）と効き。章では実際の右端まで、光の色味を残したまま明るさに上限（輝度 0.07。--smoke の文字が 4.5:1 を保つ値）をかける */
const READABLE_WGSL = /* wgsl */ `
fn readable(c: vec3f, uv: vec2f, aspect: f32, body: vec2f, gap: vec2f) -> vec3f {
  let x = uv.x;
  // 文字のない区間（[data-interlude]）が画面に出ているあいだは、その帯だけ抑えずに景色をそのまま見せる
  let open = smoothstep(gap.x - 0.02, gap.x + 0.16, uv.y) * (1.0 - smoothstep(gap.y - 0.16, gap.y + 0.02, uv.y));
  let m = mix(0.75, 1.0 - smoothstep(0.42, 0.66, x), smoothstep(0.85, 1.1, aspect)) * (1.0 - open);
  let soft = c / (1.0 + c * 0.9);
  let base = mix(c, soft * 0.82, m);
  let lum = dot(base, vec3f(0.2126, 0.7152, 0.0722));
  // 強く抑えたところ（文字の裏の月や雲）は、茶色く濁らないよう青い影の色へ寄せる
  let cut = lum / (0.07 + lum);
  let capped = mix(base * (0.07 / (0.07 + lum)), vec3f(0.62, 1.0, 1.62) * 0.07 * cut, 0.85 * cut * cut);
  return mix(base, capped, body.y * (1.0 - open) * (1.0 - smoothstep(body.x, body.x + 0.1, x)));
}
`;

const COMPOSITE_WGSL = /* wgsl */ `
${POST_VS}
@group(0) @binding(0) var scene: texture_2d<f32>;
@group(0) @binding(1) var bloom: texture_2d<f32>;
@group(0) @binding(2) var smp: sampler;
struct Comp { strength: vec4f, gap: vec4f }
@group(0) @binding(3) var<uniform> C: Comp;
fn toSrgb(x: vec3f) -> vec3f {
  let c = clamp(x, vec3f(0.0), vec3f(1.0));
  return select(1.055 * pow(c, vec3f(1.0 / 2.4)) - 0.055, c * 12.92, c < vec3f(0.0031308));
}
${READABLE_WGSL}
@fragment
fn fs(in: VOut) -> @location(0) vec4f {
  var c = textureSample(scene, smp, in.uv).rgb + textureSample(bloom, smp, in.uv).rgb * C.strength.x;
  return vec4f(toSrgb(readable(c, vec2f(in.uv.x, 1.0 - in.uv.y), C.strength.y, C.strength.zw, C.gap.xy)), 1.0);
}
`;

const HDR: GPUTextureFormat = 'rgba16float';
const ADD: GPUBlendState = {
  color: { srcFactor: 'one', dstFactor: 'one', operation: 'add' },
  alpha: { srcFactor: 'one', dstFactor: 'one', operation: 'add' },
};

export async function createWebGPU(canvas: HTMLCanvasElement, small: boolean): Promise<StageRenderer | null> {
  const adapter = await navigator.gpu?.requestAdapter({ powerPreference: 'high-performance' });
  if (!adapter) return null;
  const device = await adapter.requestDevice();

  // シェーダーとパイプラインを先にすべて作り、失敗したら canvas に触れる前に諦める
  // （一度 webgpu のコンテキストを取った canvas からは webgl2 を取れないため）
  device.pushErrorScope('validation');
  const COUNT = small ? 90000 : 240000;
  const STARS = small ? 500 : 1100;
  // 粒を増やしたぶん、1粒を小さく・淡くして全体の明るさを WebGL2 版（2万粒）に揃える
  const density = 22000 / COUNT;
  const alphaScale = Math.pow(density, 0.5);
  const sizeScale = Math.pow(density, 0.18);
  // 熱源の強さを粒の数とセルの大きさで正規化する（スマホ幅でも同じくらい燃えるように）
  const sourceScale = 0.08 * (240000 / COUNT) * Math.pow(0.14 / gridFor(small).cell, 3);
  const VOLUME = 0.09;
  const tanHalf = Math.tan(FOV / 2);

  const module = (code: string) => device.createShaderModule({ code });
  const simMod = module(SIM);
  const partMod = module(PARTICLE);
  const skyMod = module(SKY);
  const starMod = module(STARS_WGSL);
  const volMod = module(VOLUME_WGSL);
  const linesMod = module(LINES_WGSL);
  const bloomMod = module(BLOOM_WGSL);
  const compMod = module(COMPOSITE_WGSL);
  const format = navigator.gpu.getPreferredCanvasFormat();

  const simPipe = device.createComputePipeline({ layout: 'auto', compute: { module: simMod, entryPoint: 'main' } });
  const instanced = (mod: GPUShaderModule): GPURenderPipeline =>
    device.createRenderPipeline({
      layout: 'auto',
      vertex: { module: mod, entryPoint: 'vs' },
      fragment: { module: mod, entryPoint: 'fs', targets: [{ format: HDR, blend: ADD }] },
      primitive: { topology: 'triangle-strip' },
    });
  const partPipe = instanced(partMod);
  const volPipe = device.createRenderPipeline({
    layout: 'auto',
    vertex: { module: volMod, entryPoint: 'vs' },
    fragment: { module: volMod, entryPoint: 'fs', targets: [{ format: HDR, blend: ADD }] },
  });
  const starPipe = instanced(starMod);
  const linesPipe = instanced(linesMod);
  const skyPipe = device.createRenderPipeline({
    layout: 'auto',
    vertex: { module: skyMod, entryPoint: 'vs' },
    fragment: { module: skyMod, entryPoint: 'fs', targets: [{ format: HDR }] },
  });
  const post = (entry: string, blend?: GPUBlendState) =>
    device.createRenderPipeline({
      layout: 'auto',
      vertex: { module: bloomMod, entryPoint: 'vs' },
      fragment: { module: bloomMod, entryPoint: entry, targets: [{ format: HDR, blend }] },
    });
  const prefilterPipe = post('prefilter');
  const downPipe = post('down');
  const upPipe = post('up', ADD);
  const frameBuf = device.createBuffer({ size: U.length * 4, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const grid = gridFor(small);
  const fluid = createFluid(device, COMMON, frameBuf, grid);
  const compPipe = device.createRenderPipeline({
    layout: 'auto',
    vertex: { module: compMod, entryPoint: 'vs' },
    fragment: { module: compMod, entryPoint: 'fs', targets: [{ format }] },
  });
  // 空・海・太陽の粒（world.ts）
  const world = createWorld({ device, common: COMMON, frameBuf, hdr: HDR, small });
  // 海辺でときどき起こる出来事（seaside.ts）
  const seaside = createSeaside({ device, common: COMMON, frameBuf, hdr: HDR, world });
  // Tech の技術タグに触れると組み上がるマスコット（mascots.ts）
  const mascots = createMascots({ device, common: COMMON, frameBuf, hdr: HDR });
  // 月・地球・雲海（journey.ts。トップページの旅）
  const journey = createJourneyGpu({ device, hdr: HDR, small });
  const err = await device.popErrorScope();
  if (err) {
    console.warn('[stage] WebGPU のパイプライン作成に失敗', err.message);
    seaside.destroy();
    mascots.destroy();
    journey.destroy();
    world.destroy();
    device.destroy();
    return null;
  }

  const ctx = canvas.getContext('webgpu');
  if (!ctx) {
    seaside.destroy();
    mascots.destroy();
    journey.destroy();
    world.destroy();
    device.destroy();
    return null;
  }
  ctx.configure({ device, format, alphaMode: 'opaque' });

  /* バッファ */
  const frame = new Float32Array(U.length);

  const seeds = new Float32Array(COUNT * 8);
  for (let i = 0; i < seeds.length; i++) seeds[i] = Math.random();
  const seedBuf = device.createBuffer({ size: seeds.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
  device.queue.writeBuffer(seedBuf, 0, seeds);

  // 初期状態: 全粒を点火の起点に置き、炎の寿命はばらばらにしておく
  const parts = new Float32Array(COUNT * 12);
  for (let i = 0; i < COUNT; i++) {
    parts[i * 12 + 1] = -2.6;
    parts[i * 12 + 3] = Math.random();
  }
  const partBuf = device.createBuffer({ size: parts.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
  device.queue.writeBuffer(partBuf, 0, parts);

  const starData = new Float32Array(STARS * 4);
  for (let i = 0; i < STARS; i++) {
    starData[i * 4] = (Math.random() - 0.5) * 22;
    starData[i * 4 + 1] = (Math.random() - 0.5) * 12;
    starData[i * 4 + 2] = -4 - Math.random() * 6;
    starData[i * 4 + 3] = Math.random();
  }
  const starBuf = device.createBuffer({ size: starData.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
  device.queue.writeBuffer(starBuf, 0, starData);

  const group = (pipe: GPUComputePipeline | GPURenderPipeline, entries: GPUBindingResource[]) =>
    device.createBindGroup({
      layout: pipe.getBindGroupLayout(0),
      entries: entries.map((resource, binding) => ({ binding, resource })),
    });
  // 形 3 網の地球の表。読み込むまではゼロのまま（F.extra.w = 0 でシェーダーは読まない）
  const earthBuf = device.createBuffer({ size: EARTH_N * 16, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
  let earthReady = 0;
  const simGroup = group(simPipe, [
    { buffer: frameBuf },
    { buffer: seedBuf },
    { buffer: partBuf },
    { buffer: fluid.field },
    { buffer: fluid.heat },
    { buffer: earthBuf },
  ]);
  const partGroup = group(partPipe, [{ buffer: frameBuf }, { buffer: seedBuf }, { buffer: partBuf }]);
  const starGroup = group(starPipe, [{ buffer: frameBuf }, { buffer: starBuf }]);
  const skyGroup = group(skyPipe, [{ buffer: frameBuf }]);
  const linesGroup = group(linesPipe, [{ buffer: frameBuf }]);

  /* 描画先（リサイズのたびに作り直す） */
  const sampler = device.createSampler({ magFilter: 'linear', minFilter: 'linear' });
  const volGroup = group(volPipe, [{ buffer: frameBuf }, fluid.temperature.createView(), sampler]);
  const strengthBuf = device.createBuffer({ size: 32, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const baseStrength = small ? BLOOM.strengthSmall : BLOOM.strength;
  const bloomStrength = new Float32Array([baseStrength, 0, 0, 0, 2, 2, 0, 0]);
  device.queue.writeBuffer(strengthBuf, 0, bloomStrength);

  type Pass = { view: GPUTextureView; group: GPUBindGroup; pipe: GPURenderPipeline; load: GPULoadOp };
  let scene: GPUTexture | null = null;
  let mips: GPUTexture[] = [];
  let postBufs: GPUBuffer[] = [];
  let passes: Pass[] = [];
  let compGroup: GPUBindGroup | null = null;
  let width = 1;
  let height = 1;
  let ratio = 1;
  let drawCount = COUNT;
  const flares = createFlares();
  // ポインタの速度（流体をかき混ぜる向き）
  let lastPointer: [number, number] | null = null;
  const pointerVel: [number, number] = [0, 0];

  const freeTargets = () => {
    scene?.destroy();
    mips.forEach((t) => t.destroy());
    postBufs.forEach((b) => b.destroy());
    mips = [];
    postBufs = [];
    passes = [];
  };

  const hdr = (w: number, h: number) =>
    device.createTexture({
      size: [w, h],
      format: HDR,
      usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING,
    });

  const postPass = (pipe: GPURenderPipeline, src: GPUTexture, dst: GPUTexture, load: GPULoadOp, radius = 0): Pass => {
    const buf = device.createBuffer({ size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(buf, 0, new Float32Array([1 / src.width, 1 / src.height, BLOOM.threshold, radius]));
    postBufs.push(buf);
    return { view: dst.createView(), group: group(pipe, [src.createView(), sampler, { buffer: buf }]), pipe, load };
  };

  const clearBlack: GPUColor = { r: 0, g: 0, b: 0, a: 1 };

  return {
    kind: 'webgpu',
    resize(w, h, r) {
      width = w;
      height = h;
      ratio = r;
      canvas.width = Math.max(1, Math.round(w * r));
      canvas.height = Math.max(1, Math.round(h * r));
      freeTargets();
      journey.resize(canvas.width, canvas.height);
      scene = hdr(canvas.width, canvas.height);
      let mw = canvas.width;
      let mh = canvas.height;
      for (let i = 0; i < BLOOM.levels; i++) {
        mw = Math.max(1, mw >> 1);
        mh = Math.max(1, mh >> 1);
        mips.push(hdr(mw, mh));
      }
      passes.push(postPass(prefilterPipe, scene, mips[0], 'clear'));
      for (let i = 1; i < mips.length; i++) passes.push(postPass(downPipe, mips[i - 1], mips[i], 'clear'));
      for (let i = mips.length - 2; i >= 0; i--) passes.push(postPass(upPipe, mips[i + 1], mips[i], 'load', BLOOM.radius));
      compGroup = group(compPipe, [scene.createView(), mips[0].createView(), sampler, { buffer: strengthBuf }]);
    },
    setEarth(data) {
      if (data.length !== EARTH_N * 4) return;
      device.queue.writeBuffer(earthBuf, 0, data);
      earthReady = 1;
    },
    loadJourney: (changed) => void journey.load(changed),
    setCount(fraction) {
      drawCount = Math.max(256, Math.round(COUNT * fraction));
    },
    render(f: FrameState) {
      if (!scene || !compGroup) return;
      frame.set(f.viewProj, U.viewProj);
      frame.set(f.model, U.model);
      frame.set([f.pointer[0], f.pointer[1], f.pointerOn, f.impulse], U.pointer);
      frame.set([canvas.width, canvas.height, ratio * (height / 900), width / height], U.res);
      frame.set([...f.skyTop, f.time], U.skyTop);
      frame.set([...f.skyBottom, f.scroll], U.skyBottom);
      frame.set([...f.skyGlow, f.opacity], U.skyGlow);
      frame.set([f.state, f.ignite, f.dt, f.snap ? 1 : 0], U.params);
      frame.set([f.glowAt[0], f.glowAt[1], drawCount, small ? 3.4 : 2.9], U.misc);
      // 眠っている（熾火の）ときは、粒を淡く・炎の体を暗く・熱源を弱くする
      frame.set([alphaScale * (1 - f.sleep * 0.4), sizeScale, VOLUME * (1 - f.sleep * 0.5), 1], U.look);
      frame.set([...FIRE.cold, f.calm], U.cold);
      frame.set([...FIRE.warm, 0], U.warm);
      frame.set([...FIRE.hot, 0], U.hot);
      if (f.dt > 0) {
        const [px, py] = f.pointer;
        if (lastPointer && Math.hypot(px - lastPointer[0], py - lastPointer[1]) < 3) {
          const k = 1 - Math.exp(-f.dt * 20);
          for (let c = 0; c < 2; c++) {
            const v = Math.max(-12, Math.min(12, (f.pointer[c] - lastPointer[c]) / f.dt));
            pointerVel[c] += (v - pointerVel[c]) * k;
          }
        }
        lastPointer = [px, py];
      }
      frame.set([...grid.min, grid.cell], U.grid0);
      frame.set([...grid.dims, sourceScale * (1 - f.sleep * 0.75)], U.grid1);
      frame.set([pointerVel[0], pointerVel[1], tanHalf, CAMERA_Z], U.grid2);
      // いまの形の番号に合わせて、隣り合う2つのシーンの性格を補間する
      const st = Math.min(Math.max(f.state, 0), LAST_SHAPE);
      const m0 = MOOD_VEC[Math.floor(st)];
      const m1 = MOOD_VEC[Math.min(Math.floor(st) + 1, LAST_SHAPE)];
      const mt = st - Math.floor(st);
      for (let k = 0; k < 20; k++) frame[U.mood0 + k] = m0[k] + (m1[k] - m0[k]) * mt;
      // 日の出はページの締めくくりなので、その間は見せ場を起こさない
      // フィナーレ（形 7）には核がないので見せ場も起こさない
      flares.update(f.dt, f.time, f.state, f.model, !f.snap && f.ignite >= 1 && f.sunrise < 0.05 && f.state < LAST_SHAPE - 0.5 && f.opacity > 0.05, frame, U.ev);
      frame.set(f.events, U.ev + EV_STRIDE);
      // 熱源ごとのループ（シェーダー）は、燃えている最後の熱源までで打ち切る
      let evN = 0;
      for (let k = 0; k < EVENTS; k++) if (frame[U.ev + k * EV_STRIDE + EV_ENV] > 0) evN = k + 1;
      frame.set([evN, f.moon, f.wind, f.sleep], U.world);
      frame.set([f.sunrise, f.constellation, f.horizon, earthReady], U.extra);
      // 熱源が燃えている間はブルームを強める（強さ × 閃光の、いちばん大きいもの）
      let flash = 0;
      for (let k = 0; k < evN; k++) {
        const o = U.ev + k * EV_STRIDE;
        flash = Math.max(flash, frame[o + EV_ENV] * frame[o + EV_FLASH]);
      }
      bloomStrength[0] = baseStrength * (1 + flash * 0.7);
      bloomStrength[1] = width / height;
      bloomStrength[2] = f.bodyMask[0];
      bloomStrength[3] = f.bodyMask[1];
      bloomStrength[4] = f.gap[0];
      bloomStrength[5] = f.gap[1];
      device.queue.writeBuffer(strengthBuf, 0, bloomStrength);
      device.queue.writeBuffer(frameBuf, 0, frame);
      seaside.update(f, width, height);
      mascots.update(f, width, height);
      world.update(f, width, height);

      const enc = device.createCommandEncoder();

      const cp = enc.beginComputePass();
      // 核も仕掛けの熱源も出ていない間（夜の海の章）は、流体と形の粒をまるごと休ませる
      const quiet = f.opacity < 0.004 && evN === 0;
      if (!quiet) {
        cp.setPipeline(simPipe);
        cp.setBindGroup(0, simGroup);
        cp.dispatchWorkgroups(Math.ceil(drawCount / 256));
      }
      // 動きを減らす設定では流体を進めない（炎は出さない）
      if (!f.snap && !quiet) fluid.encode(cp);
      world.compute(cp, f);
      cp.end();

      journey.update(f.journey);
      journey.encodeClouds(enc, f.journey);
      const rp = enc.beginRenderPass({
        colorAttachments: [{ view: scene.createView(), loadOp: 'clear', storeOp: 'store', clearValue: clearBlack }],
      });
      rp.setPipeline(skyPipe);
      rp.setBindGroup(0, skyGroup);
      rp.draw(3);
      rp.setPipeline(starPipe);
      rp.setBindGroup(0, starGroup);
      rp.draw(4, STARS);
      world.drawBack(rp, f);
      journey.draw(rp, f.journey);
      if (!f.snap && !quiet) {
        rp.setPipeline(volPipe);
        rp.setBindGroup(0, volGroup);
        rp.draw(3);
      }
      if (!quiet) {
        rp.setPipeline(partPipe);
        rp.setBindGroup(0, partGroup);
        rp.draw(4, drawCount);
      }
      if (f.constellation > 0.001) {
        rp.setPipeline(linesPipe);
        rp.setBindGroup(0, linesGroup);
        rp.draw(4, 8);
      }
      world.drawFront(rp, f);
      seaside.draw(rp);
      mascots.draw(rp);
      rp.end();

      for (const p of passes) {
        const pp = enc.beginRenderPass({
          colorAttachments: [{ view: p.view, loadOp: p.load, storeOp: 'store', clearValue: clearBlack }],
        });
        pp.setPipeline(p.pipe);
        pp.setBindGroup(0, p.group);
        pp.draw(3);
        pp.end();
      }

      const out = enc.beginRenderPass({
        colorAttachments: [{ view: ctx.getCurrentTexture().createView(), loadOp: 'clear', storeOp: 'store', clearValue: clearBlack }],
      });
      out.setPipeline(compPipe);
      out.setBindGroup(0, compGroup);
      out.draw(3);
      out.end();

      device.queue.submit([enc.finish()]);
    },
    destroy() {
      freeTargets();
      fluid.destroy();
      seaside.destroy();
      mascots.destroy();
      journey.destroy();
      world.destroy();
      device.destroy();
    },
  };
}
