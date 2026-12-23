/// <reference types="@webgpu/types" />
/**
 * 火の核のまわりの「世界」を、それぞれ独立した粒で描く（WebGPU 版だけ）。
 *
 *   - 空の粒   … 星屑・明るい星・天の川の星雲。カールノイズの流れにゆっくり乗って漂い、スクロールで視差がつき、
 *                ポインタが通るとよける。日の出とともに星は薄れ、星雲は朝焼けの雲の色に染まる
 *   - 海の粒   … フッター（地平線より下）を海にする。奥から手前へ寄せる波（向きの違う3つのうねり）の水面に粒を並べ、
 *                ポインタの航跡は高さの場（波動方程式）で広げる。夜は火の核の光、朝は太陽の光の道がきらめく
 *   - 太陽の粒 … 日の出の太陽の円盤・光条・光環。地平線（海）から昇る
 *   - フィナーレ … 最後の形（Contact）で、流れ星と、これまでのシーンの色の花火が夜空にときどき上がる。星も強く瞬く
 *
 * どれも HDR のシーンに加算で描く（ブルームがかかる）。
 * 地平線の高さは scene.ts の FrameState.horizon（画面に出ているフッターの割合。出ていなければ 0）。
 */

import { CAMERA_Z, FOV, LAST_SHAPE, linear, SUN, type FrameState } from './scene';

/* 世界の uniform（WGSL の struct World と一致させる。単位は float） */
const W = {
  view: 0, //   CSS の幅, 高さ, scrollY, 時刻（秒）
  ptr: 4, //    ポインタの x, y（CSS ピクセル）, 画面上にあるか, 速さ（px/秒）
  sea: 8, //    地平線の高さ, 日の出, 太陽の x, y（画面の割合）
  step: 12, //  dt, 動きを減らすか, 火の核の x, y（画面の割合）
  counts: 16, // 空の粒の数, 海の格子の横, 縦, フィナーレ 0〜1
  drop: 20, //   海に落ちたものの波紋: u, v（海の座標）, 強さ, 海の見える度合い
  moon: 24, //   月の明るさ, 帆船の x（画面の割合）, 帆船の灯の強さ, 月の道の手前への減り方（縦長では本文が乗るので早く消す）
  length: 28,
};

const WORLD_WGSL = /* wgsl */ `
struct World {
  view: vec4f,
  ptr: vec4f,
  sea: vec4f,
  step: vec4f,
  counts: vec4f,
  drop: vec4f,
  moon: vec4f,
}
@group(0) @binding(1) var<uniform> W: World;

fn hash1(n: u32) -> f32 {
  var x = n * 747796405u + 2891336453u;
  x = ((x >> ((x >> 28u) + 4u)) ^ x) * 277803737u;
  x = (x >> 22u) ^ x;
  return f32(x) / 4294967295.0;
}
// 画面の割合（左下が 0,0）→ クリップ座標
fn uvClip(uv: vec2f) -> vec4f { return vec4f(uv * 2.0 - 1.0, 0.0, 1.0); }
// CSS ピクセルの大きさを、四角形の角のずれ（クリップ座標）に
fn pxOffset(corner: vec2f, px: f32) -> vec2f { return corner * px * (F.res.x / W.view.x) / F.res.xy; }
// 地平線より上だけ見せる（地平線が出ていなければ常に 1）
fn aboveSea(y: f32) -> f32 {
  let h = W.sea.x;
  return select(1.0, smoothstep(h - 0.003, h + 0.003, y), h > 0.001);
}
`;

/* ── 空の粒 ── */
const SKY_COMMON = /* wgsl */ `
struct Sky {
  pos: vec4f, // xy = 画面の割合, z = 奥行き 0〜1, w = 種類（0 星屑 / 1 星雲 / 2 明るい星）
  vel: vec4f, // xy = 速度（割合/秒）, z = 位相, w = 大きさの乱数
}
// 天の川の帯の中心（画面の割合の y）
fn band(x: f32) -> f32 { return 0.8 - 0.42 * x + 0.05 * sin(x * 6.0); }
// スクロールの視差をつけた、描く位置
fn skyDraw(s: Sky) -> vec2f {
  let shift = W.view.z / W.view.y * 0.035 * (0.3 + s.pos.z);
  return vec2f(s.pos.x, fract(s.pos.y + shift));
}
`;

const SKY_SIM = (common: string) => /* wgsl */ `
${common}
${WORLD_WGSL}
${SKY_COMMON}
@group(0) @binding(2) var<storage, read_write> sky: array<Sky>;
@compute @workgroup_size(256)
fn main(@builtin(global_invocation_id) id: vec3u) {
  let i = id.x;
  if (i >= u32(W.counts.x) || W.step.y > 0.5) { return; }
  var s = sky[i];
  let dt = min(W.step.x, 0.05);
  let aspect = W.view.x / W.view.y;
  var p = s.pos.xy;
  var v = s.vel.xy;
  // カールノイズの流れ（奥ほど遅い）
  var g: vec3f;
  _ = snoiseGrad(vec3f(p.x * aspect * 1.8, p.y * 1.8, W.view.w * 0.035 + s.pos.z * 3.0), &g);
  var want = vec2f(g.y, -g.x) * (0.0035 + s.pos.z * 0.006);
  // 星雲は天の川の帯へゆるく寄る
  if (s.pos.w > 0.5 && s.pos.w < 1.5) { want.y += (band(p.x) - p.y) * 0.03; }
  // スクロールの風で少し流れる
  want.y -= F.world.z * 0.004 * (0.3 + s.pos.z);
  v = mix(v, want, 1.0 - exp(-dt * 0.9));
  // ポインタの航跡: 近くの粒をよける
  let d = (skyDraw(s) - vec2f(W.ptr.x / W.view.x, 1.0 - W.ptr.y / W.view.y)) * vec2f(aspect, 1.0);
  let push = W.ptr.z * clamp(W.ptr.w / 1500.0, 0.0, 1.0) * exp(-dot(d, d) * 220.0);
  v += normalize(d + vec2f(1e-5)) * push * 0.6 * dt;
  p = fract(p + v * dt);
  sky[i].pos = vec4f(p, s.pos.zw);
  sky[i].vel = vec4f(v, s.vel.zw);
}
`;

const SKY_DRAW = (common: string) => /* wgsl */ `
${common}
${WORLD_WGSL}
${SKY_COMMON}
@group(0) @binding(2) var<storage, read> sky: array<Sky>;
struct VOut { @builtin(position) pos: vec4f, @location(0) uv: vec2f, @location(1) col: vec4f }
@vertex
fn vs(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> VOut {
  var o: VOut;
  let s = sky[ii];
  let q = skyDraw(s);
  let rise = W.sea.y;
  let t = W.view.w;
  let kind = s.pos.w;
  let tw = 0.55 + 0.45 * sin(t * (0.7 + s.vel.z * 2.2) + s.vel.z * 40.0);
  var col: vec3f;
  var size: f32;
  var a: f32;
  if (kind < 0.5) {
    col = vec3f(0.78, 0.84, 1.0);
    size = 0.7 + s.vel.w * 1.0;
    a = 0.22 * tw * (1.0 - rise * 0.85) * (1.0 + W.counts.w * 0.8 * (1.0 - rise));
  } else if (kind < 1.5) {
    // 星雲: 菫と藍、ところどころ紅。日の出では下から照らされた朝焼けの雲になる
    // フィナーレ以外は、月夜の薄い雲のような青に留める
    let calm = mix(vec3f(0.1, 0.2, 0.34), vec3f(0.2, 0.28, 0.4), fract(s.vel.z * 7.3)) * 0.7;
    let night = mix(calm, mix(vec3f(0.24, 0.16, 0.7), vec3f(0.62, 0.2, 0.5), fract(s.vel.z * 7.3)), W.counts.w);
    let dawn = mix(vec3f(1.0, 0.5, 0.32), vec3f(0.62, 0.32, 0.62), smoothstep(0.2, 0.9, q.y));
    col = mix(night, dawn, rise);
    size = 3.0 + s.vel.w * 5.0;
    a = (0.045 + 0.03 * s.pos.z) * (1.0 + rise * 0.6);
  } else {
    col = vec3f(1.0, 0.94, 0.84);
    size = 1.8 + s.vel.w * 1.6;
    a = 0.85 * tw * tw * (1.0 - rise * 0.9) * (1.0 + W.counts.w * 1.2 * (1.0 - rise));
  }
  a *= aboveSea(q.y) * F.look.w;
  if (a < 0.002) {
    o.pos = vec4f(2.0, 2.0, 2.0, 1.0);
    return o;
  }
  let corner = vec2f(f32(vi & 1u) * 2.0 - 1.0, f32((vi >> 1u) & 1u) * 2.0 - 1.0);
  var clip = uvClip(q);
  // 速くスクロールすると、星は進む向きに伸びて流れる
  let streak = 1.0 + min(abs(F.world.z), 5.0) * select(3.2, 0.6, kind > 0.5 && kind < 1.5) * (0.4 + s.pos.z);
  clip = vec4f(clip.xy + pxOffset(corner * vec2f(1.0, streak), size), 0.0, 1.0);
  o.pos = clip;
  o.uv = corner;
  o.col = vec4f(col, a);
  return o;
}
@fragment
fn fs(in: VOut) -> @location(0) vec4f {
  var m = smoothstep(1.0, 0.0, length(in.uv));
  m *= m;
  return vec4f(in.col.rgb * in.col.a * m, 0.0);
}
`;

/* ── 太陽の粒（状態を持たない。乱数と時刻から位置を出す） ── */
const SUN_DRAW = (common: string) => /* wgsl */ `
${common}
${WORLD_WGSL}
struct VOut { @builtin(position) pos: vec4f, @location(0) uv: vec2f, @location(1) col: vec4f }
@vertex
fn vs(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> VOut {
  var o: VOut;
  let rise = W.sea.y;
  let aspect = W.view.x / W.view.y;
  let wide = smoothstep(0.85, 1.1, aspect);
  let t = W.view.w;
  let c = W.sea.zw;
  let R = 0.058;
  let k = hash1(ii * 3u + 1u);
  let h1 = hash1(ii * 7u + 11u);
  let h2 = hash1(ii * 13u + 29u);
  let h3 = hash1(ii * 17u + 53u);
  var r: f32;
  var th: f32;
  var col: vec3f;
  var size: f32;
  var a: f32;
  if (k < 0.42) {
    // 円盤: 表面が沸き立つ
    r = sqrt(h1) * R * (0.97 + 0.03 * sin(t * 2.6 + h3 * 40.0));
    th = h2 * 6.2832 + t * 0.04;
    col = mix(vec3f(1.0, 0.72, 0.4), vec3f(1.0, 0.95, 0.82), 1.0 - h1);
    size = 1.4 + h3 * 1.8;
    a = 0.14 * wide;
  } else if (k < 0.8) {
    // 光条: 決まった向きに外へ流れ出て消える
    let ray = floor(h1 * 32.0);
    th = ray / 32.0 * 6.2832 + t * 0.015 + (h3 - 0.5) * 0.03;
    let travel = fract(h2 + t * (0.035 + 0.05 * fract(ray * 0.618)));
    r = R * (1.05 + travel * mix(2.2, 4.2, fract(ray * 0.37)));
    col = vec3f(1.0, 0.66, 0.32);
    size = 1.0 + h3 * 1.4;
    a = 0.3 * (1.0 - travel) * (1.0 - travel) * mix(0.5, 1.0, wide);
  } else {
    // 光環: 円盤のまわりを巡る
    let ring = h1;
    r = R * (1.08 + ring * 0.55);
    th = h2 * 6.2832 + t * (0.12 + 0.25 * h3) * select(-1.0, 1.0, h3 > 0.5);
    col = vec3f(1.0, 0.55, 0.26);
    size = 1.2 + h3 * 2.0;
    a = 0.24 * (1.0 - ring) * mix(0.5, 1.0, wide);
  }
  let q = c + vec2f(cos(th), sin(th)) * r / vec2f(aspect, 1.0);
  a *= rise * aboveSea(q.y);
  if (a < 0.002) {
    o.pos = vec4f(2.0, 2.0, 2.0, 1.0);
    return o;
  }
  let corner = vec2f(f32(vi & 1u) * 2.0 - 1.0, f32((vi >> 1u) & 1u) * 2.0 - 1.0);
  o.pos = vec4f(uvClip(q).xy + pxOffset(corner, size), 0.0, 1.0);
  o.uv = corner;
  o.col = vec4f(col, a);
  return o;
}
@fragment
fn fs(in: VOut) -> @location(0) vec4f {
  var m = smoothstep(1.0, 0.0, length(in.uv));
  m *= m;
  return vec4f(in.col.rgb * in.col.a * m, 0.0);
}
`;

/* ── フィナーレ: 流れ星と花火（状態を持たない。乱数と時刻から位置を出す） ── */
const METEORS = 6;
const TRAIL = 240;
const BURSTS = 5;
const BLOOM_N = 800;
/** 花火の色: これまでのシーンの縁の色（webgpu.ts の MOODS の tint と同じ並び） */
const PALETTE = ['#ff8a3d', '#ffd23f', '#ff1f3d', '#7a3cff', '#1fd6ff', '#ff3fb4', '#b6ff5c', '#e6ebff'].map(linear);
const FINALE_DRAW = (common: string) => /* wgsl */ `
${common}
${WORLD_WGSL}
struct VOut { @builtin(position) pos: vec4f, @location(0) uv: vec2f, @location(1) col: vec4f }
fn palette(k: u32) -> vec3f {
  var p = array<vec3f, 8>(${PALETTE.map((c) => `vec3f(${c.map((v) => v.toFixed(4)).join(', ')})`).join(', ')});
  return p[k % 8u];
}
@vertex
fn vs(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> VOut {
  var o: VOut;
  o.pos = vec4f(2.0, 2.0, 2.0, 1.0);
  let fin = W.counts.w;
  let t = W.view.w;
  let aspect = W.view.x / W.view.y;
  let wide = aspect > 1.0;
  var q: vec2f;
  var col: vec3f;
  var a: f32;
  var size: f32;
  let meteorN = ${METEORS * TRAIL}u;
  if (ii < meteorN) {
    // 流れ星: 右上の空から左下へ。頭は白金、尾は散りながら消える
    let m = ii / ${TRAIL}u;
    let j = f32(ii % ${TRAIL}u) / ${TRAIL}.0;
    let period = 3.2 + hash1(m * 31u + 7u) * 3.5;
    let ph = t / period + hash1(m * 17u + 3u);
    let cyc = u32(floor(ph));
    let tau = fract(ph) * period;
    if (tau > 0.95) { return o; }
    let seed = m * 977u + cyc * 131u;
    let x0 = select(0.05 + hash1(seed) * 0.9, 0.62 + hash1(seed) * 0.45, wide);
    // 縦長の画面は本文が全幅なので、上端の帯の中だけを短く流れる
    let y0 = select(0.88, 0.72, wide) + hash1(seed + 1u) * select(0.1, 0.26, wide);
    let ang = 3.9 + hash1(seed + 2u) * 0.35;
    let dir = vec2f(cos(ang) / aspect, sin(ang));
    let head = vec2f(x0, y0) + dir * tau * select(0.18, 0.6, wide);
    let side = vec2f(-dir.y, dir.x) * (hash1(ii * 7u) - 0.5) * 0.012 * j;
    q = head - dir * j * 0.2 + side;
    let k = 1.0 - j;
    col = mix(vec3f(1.0, 0.62, 0.32), vec3f(1.0, 0.95, 0.85), k * k);
    a = k * k * smoothstep(0.0, 0.1, tau) * smoothstep(0.95, 0.6, tau) * 1.4;
    size = 1.2 + k * 2.2;
  } else {
    // 花火: これまでのシーンの色の輪が開き、少し垂れて瞬きながら消える
    let id = ii - meteorN;
    let bi = id / ${BLOOM_N}u;
    let period = 4.0 + hash1(bi * 53u + 11u) * 3.0;
    let ph = t / period + hash1(bi * 29u + 5u);
    let cyc = u32(floor(ph));
    let tau = fract(ph) * period;
    if (tau > 2.4) { return o; }
    let seed = bi * 613u + cyc * 97u;
    let c = select(vec2f(0.1 + hash1(seed) * 0.8, 0.7 + hash1(seed + 1u) * 0.24), vec2f(0.64 + hash1(seed) * 0.3, 0.5 + hash1(seed + 1u) * 0.42), wide);
    let th = hash1(id * 3u + 1u) * 6.2832;
    let shell = select(1.0, 0.55, hash1(id * 5u + 2u) < 0.3);
    let r = (1.0 - exp(-tau * 3.2)) * 0.11 * shell * (0.9 + hash1(id * 11u) * 0.2);
    q = c + vec2f(cos(th) / aspect, sin(th)) * r - vec2f(0.0, 0.025 * tau * tau);
    col = mix(palette(seed + 3u), vec3f(1.0, 0.95, 0.85), exp(-tau * 4.0));
    let twinkle = select(1.0, step(0.5, fract(t * 9.0 + hash1(id) * 7.0)), tau > 1.4);
    a = pow(1.0 - tau / 2.4, 1.5) * twinkle * 1.6;
    size = 1.9;
  }
  // 日の出の空は前のまま見せるので、流れ星と花火は夜明けとともに止める
  a *= fin * (1.0 - W.sea.y) * aboveSea(q.y) * F.look.w;
  if (a < 0.003) { return o; }
  let corner = vec2f(f32(vi & 1u) * 2.0 - 1.0, f32((vi >> 1u) & 1u) * 2.0 - 1.0);
  o.pos = vec4f(uvClip(q).xy + pxOffset(corner, size), 0.0, 1.0);
  o.uv = corner;
  o.col = vec4f(col * 1.4, a);
  return o;
}
@fragment
fn fs(in: VOut) -> @location(0) vec4f {
  var m = smoothstep(1.0, 0.0, length(in.uv));
  m *= m;
  return vec4f(in.col.rgb * in.col.a * m, 0.0);
}
`;

/* ── 海 ── */
const SEA_COMMON = /* wgsl */ `
// 海の座標 (u, v): u は横 0〜1、v は地平線 0 から手前 1。手前ほど行の間隔が広い（遠近）
fn seaToUv(u: f32, v: f32) -> vec2f { return vec2f(u, W.sea.x * (1.0 - pow(v, 1.7))); }
fn uvToSea(uv: vec2f) -> vec2f { return vec2f(uv.x, pow(clamp(1.0 - uv.y / max(W.sea.x, 1e-4), 0.0, 1.0), 1.0 / 1.7)); }
fn seaIdx(x: i32, y: i32) -> u32 {
  let nx = i32(W.counts.y);
  let ny = i32(W.counts.z);
  return u32(clamp(x, 0, nx - 1) + nx * clamp(y, 0, ny - 1));
}
`;

const SEA_SIM = (common: string) => /* wgsl */ `
${common}
${WORLD_WGSL}
${SEA_COMMON}
@group(0) @binding(2) var<storage, read> src: array<vec2f>;
@group(0) @binding(3) var<storage, read_write> dst: array<vec2f>;
// 水面を押す形: ガウス分布の離散ラプラシアン（下の lap と同じく端のセルを複製する）。
// 中心は約 -1、まわりは少し正で、押す位置が端でも格子全体の合計がちょうど 0 になる。
// 合計が 0 でないと海全体の高さがずれていき、触り続けると粒が下へ寄って上がまばらになる
const PRESS_W = 6.0;
fn bump(x: i32, y: i32, c: vec2f) -> f32 {
  let d = vec2f(f32(clamp(x, 0, i32(W.counts.y) - 1)), f32(clamp(y, 0, i32(W.counts.z) - 1))) - c;
  return exp(-dot(d, d) / PRESS_W);
}
// c はセル単位の中心
fn press(x: i32, y: i32, c: vec2f) -> f32 {
  let l = bump(x - 1, y, c) + bump(x + 1, y, c) + bump(x, y - 1, c) + bump(x, y + 1, c) - 4.0 * bump(x, y, c);
  return l / (4.0 * (1.0 - exp(-1.0 / PRESS_W)));
}
@compute @workgroup_size(16, 8)
fn main(@builtin(global_invocation_id) id: vec3u) {
  let nx = i32(W.counts.y);
  let ny = i32(W.counts.z);
  let x = i32(id.x);
  let y = i32(id.y);
  _ = F.res; // 自動レイアウトで binding 0 を残す
  if (x >= nx || y >= ny) { return; }
  let c = src[seaIdx(x, y)];
  let lap = src[seaIdx(x - 1, y)].x + src[seaIdx(x + 1, y)].x + src[seaIdx(x, y - 1)].x + src[seaIdx(x, y + 1)].x - 4.0 * c.x;
  var vel = (c.y + lap * 0.22) * 0.988;
  let size = vec2f(f32(nx), f32(ny));
  // 海に落ちたもの（魚・イルカ・クジラ。seaside.ts）の波紋
  if (W.drop.z != 0.0) {
    vel += W.drop.z * 0.7 * press(x, y, W.drop.xy * size - 0.5);
  }
  // ポインタの航跡（海の上にあるときだけ）
  let pu = vec2f(W.ptr.x / W.view.x, 1.0 - W.ptr.y / W.view.y);
  if (W.sea.x > 0.001 && pu.y < W.sea.x && W.ptr.z > 0.5) {
    let ps = uvToSea(pu);
    vel += clamp(W.ptr.w / 2500.0, 0.0, 1.0) * 0.25 * press(x, y, ps * size - 0.5);
  }
  dst[seaIdx(x, y)] = vec2f((c.x + vel) * 0.999, vel);
}
`;

const SEA_DRAW = (common: string) => /* wgsl */ `
${common}
${WORLD_WGSL}
${SEA_COMMON}
@group(0) @binding(2) var<storage, read> field: array<vec2f>;
@group(0) @binding(3) var<uniform> perCell: vec4f; // 1 セルあたりの粒の数, -, -, -
struct VOut { @builtin(position) pos: vec4f, @location(0) uv: vec2f, @location(1) col: vec4f }
fn heightAt(u: f32, v: f32) -> f32 {
  let nx = W.counts.y;
  let ny = W.counts.z;
  let gx = u * nx - 0.5;
  let gy = v * ny - 0.5;
  let ix = i32(floor(gx));
  let iy = i32(floor(gy));
  let fx = gx - floor(gx);
  let fy = gy - floor(gy);
  let a = mix(field[seaIdx(ix, iy)].x, field[seaIdx(ix + 1, iy)].x, fx);
  let b = mix(field[seaIdx(ix, iy + 1)].x, field[seaIdx(ix + 1, iy + 1)].x, fx);
  return mix(a, b, fy);
}
// 1つのうねり。水面の座標（横 x・奥行き z）で向き dir へ進む。dir.y > 0 なので、峰は時間とともに手前（z が小さい方）へ寄せる。
// 戻り値: 高さ（峰が尖った形）, 峰の明るさ, 傾き
fn swell(x: f32, z: f32, t: f32, dir: vec2f, k: f32, w: f32, amp: f32) -> vec3f {
  let p = (x * dir.x + z * dir.y) * k + t * w;
  let s = 0.5 + 0.5 * sin(p);
  return vec3f(pow(s, 2.5), pow(s, 7.0), cos(p)) * amp;
}
// 奥から手前へ寄せる波（向きの少しずつ違う3つを重ねる）。v（0 = 地平線, 1 = 手前）から水面の奥行きを出す
fn waves(u: f32, v: f32, t: f32) -> vec4f {
  let aspect = W.view.x / W.view.y;
  let z = 1.0 / (0.05 + v * 1.4);
  let x = (u - 0.5) * aspect * z * 0.9;
  let a = swell(x, z, t, vec2f(0.0, 1.0), 18.0, 7.0, 1.0);
  let b = swell(x, z, t, vec2f(0.35, 0.94), 27.0, 9.0, 0.45);
  let c = swell(x, z, t, vec2f(-0.45, 0.89), 41.0, 12.0, 0.25);
  let sum = a + b + c;
  return vec4f(sum.x / 1.7, sum.y / 1.7, sum.z, z);
}
@vertex
fn vs(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> VOut {
  var o: VOut;
  let h = W.sea.x;
  let per = u32(perCell.x);
  let nx = u32(W.counts.y);
  let cellId = ii / per;
  let cx = f32(cellId % nx);
  let cy = f32(cellId / nx);
  // 横は散らし、縦は行に揃える（行の並びが水面の遠近になる）
  let u = (cx + hash1(ii * 2u + 7u)) / W.counts.y;
  let v = (cy + 0.5 + (hash1(ii * 5u + 3u) - 0.5) * 0.3) / W.counts.z;
  let t = W.view.w;
  let aspect = W.view.x / W.view.y;
  let rise = W.sea.y;
  let rip = heightAt(u, v);
  let wv = waves(u, v, t);
  var q = seaToUv(u, v);
  // 波の高さで上下に揺らす（遠近: 手前ほど大きく）
  q.y += ((wv.x - 0.4) * 0.012 / wv.w + rip * 0.05) * h;
  // 遠く（地平の近く）は峰が細かすぎてちらつくので、きらめきだけにする
  let crest = wv.y * smoothstep(7.0, 2.5, wv.w);
  let slope = (heightAt(u + 0.004, v) - rip) * 14.0 + wv.z;
  let sparkle = pow(clamp(0.5 + 0.5 * sin(slope * 4.0 + hash1(ii) * 6.2832 + t * (1.5 + hash1(ii * 9u) * 2.0)), 0.0, 1.0), 8.0);
  // 夜の海は空を映した藍、朝は茜。地平に近いほど空を映して明るい
  let near = 1.0 - v;
  var col = mix(mix(vec3f(0.03, 0.1, 0.18), vec3f(0.12, 0.26, 0.4), near * near), mix(vec3f(0.06, 0.09, 0.28), vec3f(0.2, 0.22, 0.58), near * near), W.counts.w);
  col = mix(col, mix(vec3f(0.32, 0.12, 0.2), vec3f(1.0, 0.5, 0.26), near * near), rise);
  // 手前（フッターの文字が乗るあたり）は控えめにして、文字を読みやすくする
  var a = (0.05 + 0.1 * near * near) * (0.4 + wv.x * 0.5) + crest * (0.1 + 0.08 * near) + sparkle * 0.1 * near;
  // 寄せてくる波の峰は、空の光を映して明るい筋になる
  col += mix(vec3f(0.35, 0.36, 0.7), vec3f(1.0, 0.62, 0.42), rise) * crest * 1.4;
  a += crest * 0.12;
  // 光の道: 夜は火の核の光、朝は太陽。手前ほど広がって淡くなる
  let xs = (u - W.sea.z) * aspect / (0.014 + v * 0.12);
  let sunCol = exp(-xs * xs) * rise;
  let xc = (u - W.step.z) * aspect / (0.02 + v * 0.14);
  let coreCol = exp(-xc * xc) * (1.0 - rise) * 0.6;
  // 月の道は手前まで長く伸び、帆船の灯は短く落ちる
  let mc = (u - W.step.z) * aspect / (0.03 + v * 0.2);
  let moonCol = exp(-mc * mc) * W.moon.x * (1.0 - rise);
  let lc = (u - W.moon.y) * aspect / (0.008 + v * 0.05);
  let lampCol = exp(-lc * lc) * exp(-v * 5.0) * W.moon.z * (1.0 - rise);
  let path = (sunCol + coreCol * (1.0 - W.moon.x)) * exp(-v * 2.0) + moonCol * 0.8 * exp(-v * W.moon.w) + lampCol;
  col += (vec3f(1.0, 0.72, 0.38) * sunCol + F.skyGlow.rgb * 2.4 * coreCol) * (0.3 + sparkle * 3.0 + crest) * exp(-v * 2.0);
  let moonLow = 1.0 - smoothstep(0.02, 0.36, W.step.w - h);
  col += (mix(vec3f(0.62, 0.72, 0.82), vec3f(0.95, 0.45, 0.2), moonLow) * moonCol * exp(-v * (W.moon.w - 0.9)) + vec3f(1.0, 0.5, 0.16) * lampCol * 1.6) * (0.25 + sparkle * 2.4 + crest);
  a += path * (0.25 + sparkle * 0.8 + crest * 0.3);
  // ポインタの航跡はうっすら金に光る
  let ring = clamp(abs(rip) * 5.0, 0.0, 0.8);
  col = mix(col, vec3f(1.0, 0.7, 0.4), ring * 0.35);
  a += ring * 0.35;
  a *= smoothstep(0.0, 0.03, v) * F.look.w * W.drop.w;
  if (h < 0.002 || a < 0.002) {
    o.pos = vec4f(2.0, 2.0, 2.0, 1.0);
    return o;
  }
  let size = 0.8 + v * 2.2 + path * sparkle * 2.0;
  // 粒は横に伸ばし、水面のきらめきの筋にする
  let stretch = vec2f(2.2 + crest * 2.0, 1.0);
  let corner = vec2f(f32(vi & 1u) * 2.0 - 1.0, f32((vi >> 1u) & 1u) * 2.0 - 1.0);
  o.pos = vec4f(uvClip(q).xy + pxOffset(corner * stretch, size), 0.0, 1.0);
  o.uv = corner;
  o.col = vec4f(col, a);
  return o;
}
@fragment
fn fs(in: VOut) -> @location(0) vec4f {
  var m = smoothstep(1.0, 0.0, length(in.uv));
  m *= m;
  return vec4f(in.col.rgb * in.col.a * m, 0.0);
}
`;

const ADD: GPUBlendState = {
  color: { srcFactor: 'one', dstFactor: 'one', operation: 'add' },
  alpha: { srcFactor: 'one', dstFactor: 'one', operation: 'add' },
};

export interface WorldOptions {
  device: GPUDevice;
  common: string;
  frameBuf: GPUBuffer;
  hdr: GPUTextureFormat;
  small: boolean;
}

export function createWorld(o: WorldOptions) {
  const { device, common, frameBuf, hdr, small } = o;
  const SKY_N = small ? 26000 : 70000;
  const SEA_X = small ? 128 : 224;
  const SEA_Y = small ? 48 : 64;
  const SEA_PER = small ? 2 : 3;
  const SEA_N = SEA_X * SEA_Y * SEA_PER;
  const SUN_N = small ? 9000 : 22000;

  const mod = (code: string) => device.createShaderModule({ code });
  const compute = (code: string) => device.createComputePipeline({ layout: 'auto', compute: { module: mod(code), entryPoint: 'main' } });
  const quads = (code: string) => {
    const m = mod(code);
    return device.createRenderPipeline({
      layout: 'auto',
      vertex: { module: m, entryPoint: 'vs' },
      fragment: { module: m, entryPoint: 'fs', targets: [{ format: hdr, blend: ADD }] },
      primitive: { topology: 'triangle-strip' },
    });
  };
  const skySim = compute(SKY_SIM(common));
  const skyDraw = quads(SKY_DRAW(common));
  const sunDraw = quads(SUN_DRAW(common));
  const seaSim = compute(SEA_SIM(common));
  const seaDraw = quads(SEA_DRAW(common));
  const finaleDraw = quads(FINALE_DRAW(common));

  const uniform = new Float32Array(W.length);
  const worldBuf = device.createBuffer({ size: W.length * 4, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const storage = (bytes: number, data?: Float32Array) => {
    const b = device.createBuffer({ size: Math.max(16, bytes), usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
    if (data) device.queue.writeBuffer(b, 0, data);
    return b;
  };
  const small4 = (data: number[]) => {
    const b = device.createBuffer({ size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(b, 0, new Float32Array(data));
    return b;
  };

  // 空の粒: 星屑 6 割弱・星雲 4 割・明るい星 3%。星雲は天の川の帯のまわりに置く
  const skyData = new Float32Array(SKY_N * 8);
  for (let i = 0; i < SKY_N; i++) {
    const r = Math.random();
    const kind = r < 0.03 ? 2 : r < 0.43 ? 1 : 0;
    const x = Math.random();
    const gauss = (Math.random() + Math.random() + Math.random() - 1.5) * 0.12;
    const y = kind === 1 ? 0.8 - 0.42 * x + 0.05 * Math.sin(x * 6) + gauss : Math.random();
    skyData.set([x, ((y % 1) + 1) % 1, Math.random(), kind, 0, 0, Math.random(), Math.random()], i * 8);
  }
  const skyBuf = storage(skyData.byteLength, skyData);
  const seaA = storage(SEA_X * SEA_Y * 8);
  const seaB = storage(SEA_X * SEA_Y * 8);
  const seaPerBuf = small4([SEA_PER, 0, 0, 0]);

  const group = (pipe: GPUComputePipeline | GPURenderPipeline, entries: GPUBuffer[]) =>
    device.createBindGroup({
      layout: pipe.getBindGroupLayout(0),
      entries: entries.map((buffer, binding) => ({ binding, resource: { buffer } })),
    });
  const skySimG = group(skySim, [frameBuf, worldBuf, skyBuf]);
  const skyDrawG = group(skyDraw, [frameBuf, worldBuf, skyBuf]);
  const sunDrawG = group(sunDraw, [frameBuf, worldBuf]);
  const finaleDrawG = group(finaleDraw, [frameBuf, worldBuf]);
  const seaSimAB = group(seaSim, [frameBuf, worldBuf, seaA, seaB]);
  const seaSimBA = group(seaSim, [frameBuf, worldBuf, seaB, seaA]);
  const seaDrawA = group(seaDraw, [frameBuf, worldBuf, seaA, seaPerBuf]);

  const halfH = Math.tan(FOV / 2) * CAMERA_Z;
  let lastPx: [number, number] | null = null;
  let ptrSpeed = 0;
  let fin = 0;
  const drops: [number, number, number][] = [];

  return {
    /** 毎フレームの値を書く */
    update(f: FrameState, cssW: number, cssH: number) {
      const aspect = cssW / cssH;
      const px = ((f.pointer[0] / (halfH * aspect)) * 0.5 + 0.5) * cssW;
      const py = (0.5 - (f.pointer[1] / halfH) * 0.5) * cssH;
      if (lastPx && f.dt > 0) {
        const sp = Math.hypot(px - lastPx[0], py - lastPx[1]) / f.dt;
        ptrSpeed += (Math.min(sp, 6000) - ptrSpeed) * (1 - Math.exp(-f.dt * 10));
      }
      lastPx = [px, py];
      uniform.set([cssW, cssH, scrollY, f.time], W.view);
      uniform.set([px, py, f.pointerOn > 0.3 ? 1 : 0, ptrSpeed], W.ptr);
      uniform.set([f.horizon, f.sunrise, SUN.x, f.horizon - SUN.below + f.sunrise * SUN.climb], W.sea);
      uniform.set([f.dt, f.snap ? 1 : 0, f.glowAt[0], f.glowAt[1]], W.step);
      // フィナーレ: 最後の形に近づくほど強く
      fin = Math.max(0, Math.min(1, (f.state - (LAST_SHAPE - 0.6)) / 0.6));
      uniform.set([SKY_N, SEA_X, SEA_Y, fin], W.counts);
      uniform.set([f.moon, f.boat[0], f.boat[1] > 0 ? 1 : 0, aspect < 0.95 ? 3.6 : 0.9], W.moon);
      // 波紋は 1 フレームに 1 つ（溜まっていれば次のフレームへ）
      const d = drops.shift();
      if (d && f.horizon > 0.002) {
        uniform.set([d[0], Math.pow(Math.max(0, Math.min(1, 1 - d[1] / f.horizon)), 1 / 1.7), d[2], f.sea], W.drop);
      } else uniform.set([0, 0, 0, f.sea], W.drop);
      device.queue.writeBuffer(worldBuf, 0, uniform);
    },
    /** 海に波紋を立てる（x, y は画面の割合。左下が 0,0）。次のフレームの海に反映する */
    splash(x: number, y: number, strength: number) {
      if (drops.length < 8) drops.push([x, y, strength]);
    },
    /** 粒のシミュレーション（compute）。動きを減らす設定では進めない */
    compute(cp: GPUComputePassEncoder, f: FrameState) {
      if (f.snap) return;
      cp.setPipeline(skySim);
      cp.setBindGroup(0, skySimG);
      cp.dispatchWorkgroups(Math.ceil(SKY_N / 256));
      if (f.horizon > 0.002) {
        // 航跡の波は 2 段に分けて進める（A → B → A）。描くのはいつも A
        cp.setPipeline(seaSim);
        cp.setBindGroup(0, seaSimAB);
        cp.dispatchWorkgroups(Math.ceil(SEA_X / 16), Math.ceil(SEA_Y / 8));
        cp.setBindGroup(0, seaSimBA);
        cp.dispatchWorkgroups(Math.ceil(SEA_X / 16), Math.ceil(SEA_Y / 8));
      }
    },
    /** 空（炎より奥）: 空の粒と太陽 */
    drawBack(rp: GPURenderPassEncoder, f: FrameState) {
      rp.setPipeline(skyDraw);
      rp.setBindGroup(0, skyDrawG);
      rp.draw(4, SKY_N);
      if (f.sunrise > 0.01) {
        rp.setPipeline(sunDraw);
        rp.setBindGroup(0, sunDrawG);
        rp.draw(4, SUN_N);
      }
      // 動きを減らす設定では、流れ星や花火は止まった絵になるので出さない
      if (fin > 0.01 && !f.snap) {
        rp.setPipeline(finaleDraw);
        rp.setBindGroup(0, finaleDrawG);
        rp.draw(4, METEORS * TRAIL + BURSTS * BLOOM_N);
      }
    },
    /** 海（炎より手前） */
    drawFront(rp: GPURenderPassEncoder, f: FrameState) {
      if (f.horizon <= 0.002 || f.sea < 0.004) return;
      rp.setPipeline(seaDraw);
      rp.setBindGroup(0, seaDrawA);
      rp.draw(4, SEA_N);
    },
    destroy() {
      [worldBuf, skyBuf, seaA, seaB, seaPerBuf].forEach((b) => b.destroy());
    },
  };
}

export type StageWorld = ReturnType<typeof createWorld>;
