/**
 * 旅の景色（トップページの途中の章）。月夜の海（Hero）から月へ昇り、月をかすめて飛び、昇る地球へ向かい、
 * 街の灯のともる夜の側から大気圏へ突入し、雲海を抜けて、その先の海（dawn.ts）へ降りる。
 *
 *   - 行程は「旅の位置」v（0 = Hero, 1 = About, 2 = Services, 3 = Works, 4 = Tech, 5 = Process, 6 = FAQ・会社概要, 7 = Contact）。
 *     章の data-journey の番号とスクロール位置から scene.ts が求め、下の TRACKS を補間して画面上の配置にする
 *   - 月と地球は、画面上の円（中心・半径）に球の法線を立てて描く。半径を画面の高さより大きくすると、そのまま地平線になる
 *   - 雲海は半分の解像度でレイマーチし、合成のときに拡大する
 *   - シェーダーは WGSL で1つだけ書く（書き方の決まりは shader.ts の冒頭）
 */

import { clamp01 } from '@/lib/env';
import { J, put, type Frame } from './frame';

/* ── 行程 ── */
export type Track = [at: number, value: number][];
interface Tracks {
  /** 月の中心（画面の割合）・半径（画面の高さの割合）・見える度合い */
  moonX: Track;
  moonY: Track;
  moonR: Track;
  earthX: Track;
  earthY: Track;
  earthR: Track;
}
const WIDE: Tracks = {
  moonX: [[0, 0.5], [1, 0.76], [1.3, 0.8], [1.65, 0.6], [2, 0.42], [2.3, 0.4], [3, 0.4], [3.01, 0.8], [5.3, 0.8]],
  moonY: [[0, 0.72], [1, 0.52], [1.3, 0.46], [1.65, -0.2], [2, -1.16], [2.3, -1.3], [3, -2.6], [3.01, 0.8], [4.35, 0.76], [4.9, 1.2]],
  moonR: [[0, 0.0595], [1, 0.43], [1.3, 0.5], [1.65, 0.92], [2, 1.34], [2.3, 1.38], [3, 1.6], [3.01, 0.042], [5.3, 0.046]],
  earthX: [[1.5, 0.72], [2, 0.77], [2.3, 0.75], [3, 0.84], [3.3, 0.78], [3.7, 0.56], [4, 0.5]],
  earthY: [[1.5, 0.12], [2, 0.6], [2.3, 0.66], [3, 0.47], [3.3, 0.4], [3.7, -1.5], [4, -2.55]],
  earthR: [[1.5, 0.1], [2, 0.11], [2.3, 0.14], [3, 0.56], [3.3, 0.68], [3.7, 2.0], [4, 3.1]],
};
const TALL: Tracks = {
  moonX: [[0, 0.27], [1, 0.92], [1.3, 0.9], [1.65, 0.6], [2, 0.5], [3, 0.5], [3.01, 0.76], [5.3, 0.72]],
  moonY: [[0, 0.74], [1, 0.66], [1.3, 0.6], [1.65, 0.05], [2, -0.66], [2.3, -0.72], [3, -1.6], [3.01, 0.84], [4.35, 0.84], [4.9, 1.2]],
  moonR: [[0, 0.0595], [1, 0.24], [1.3, 0.27], [1.65, 0.46], [2, 0.8], [3, 0.9], [3.01, 0.034], [5.3, 0.036]],
  earthX: [[1.5, 0.7], [2, 0.7], [2.3, 0.68], [3, 0.72], [3.3, 0.66], [3.7, 0.5], [4, 0.5]],
  earthY: [[1.5, 0.1], [2, 0.66], [2.3, 0.7], [3, 0.52], [3.3, 0.48], [3.7, -1.2], [4, -2.55]],
  earthR: [[1.5, 0.06], [2, 0.07], [2.3, 0.09], [3, 0.29], [3.3, 0.34], [3.7, 1.7], [4, 3.1]],
};
/** 画面の形によらない値 */
const COMMON_TRACKS = {
  // 月: 表側の経度のずれ・光の向き（0 = 満月、π/2 = 右から差す）・光の高さ・ポインタで光を動かせる度合い・見える度合い
  moonLon: [[0, 0], [1, 0.25], [1.3, 0.35], [2, 0.8], [2.3, 0.9], [3, 1], [3.01, 0]],
  moonSun: [[0, 0], [1, 1.55], [1.3, 1.62], [1.65, 1.25], [2, 1.05], [3, 1.05], [3.01, 0]],
  moonSunUp: [[0, 0], [1, 0.25], [1.65, 0.55], [2, 0.75], [3, 0.75], [3.01, 0]],
  moonLamp: [[0.45, 0], [0.9, 1], [2.1, 1], [2.7, 0]],
  moonAlpha: [[0, 1], [2.8, 1], [3, 0], [3.82, 0], [4.05, 1], [5.3, 1], [5.55, 0]],
  // 地球: 正面の経度・緯度（度）、光の向き
  earthLon: [[1.5, 60], [2, 84], [3, 128], [3.3, 134], [4, 138]],
  earthLat: [[1.5, 5], [2, 12], [3, 31], [3.3, 14], [3.6, -16], [4, -20]],
  earthSun: [[1.5, 1.15], [2.3, 1.3], [3, 2.25], [3.3, 2.4], [4, 2.7]],
  earthAlpha: [[1.45, 0], [1.6, 1], [3.8, 1], [4, 0]],
  // 雲海: 目の高さ（雲の層は 0〜1）・地平線の高さ・見える度合い
  cloudAlt: [[3.6, 5], [4, 2.4], [4.3, 2.1], [5, 1.6], [5.3, 1.4], [5.45, 0.85], [5.58, 0.3], [5.68, -0.15], [5.85, -0.7], [6.4, -1.4]],
  cloudH: [[3.6, 0.52], [4, 0.62], [5, 0.56], [5.3, 0.5], [5.56, 0.46]],
  cloudAmount: [[3.7, 0], [4, 1], [5.64, 1], [5.78, 0.62], [5.95, 0.16], [6.15, 0]],
  // 突入の炎・夜空の暗さ（宇宙）・月のにじみと海の光の道・雲の下の水平線・海の見える度合い
  entry: [[3.32, 0], [3.58, 1], [3.75, 0.8], [3.98, 0]],
  space: [[0.1, 0], [0.9, 0.86], [3.4, 0.86], [4, 0.2], [5.4, 0.2], [6, 0]],
  moonlight: [[0, 1], [1, 0.42], [1.5, 0], [3.8, 0], [4.1, 0.9], [5.3, 0.8], [5.55, 0], [5.6, 0], [5.78, 1], [6.5, 0.8], [6.75, 0]],
  leaveSea: [[0, 1], [0.75, 0]],
  arriveH: [[5.56, 0.46], [5.7, 0.44], [6, 0.34], [6.4, 0.26], [6.64, 0.4], [6.84, 0.42], [7, 0.16]],
  sea: [[0, 1], [0.7, 1], [0.75, 0], [5.58, 0], [5.72, 1]],
  boatScale: [[0, 1], [0.8, 0.8], [1, 0], [5.6, 0.16], [5.8, 0.24], [6, 0.32], [6.5, 0.46], [6.74, 1.05], [7, 0.7]],
} satisfies Record<string, Track>;

const smooth = (t: number) => t * t * (3 - 2 * t);
/** 折れ線をなめらかに補間する */
export function at(track: Track, v: number): number {
  if (v <= track[0][0]) return track[0][1];
  for (let i = 1; i < track.length; i++) {
    const [b, y1] = track[i];
    if (v < b) {
      const [a, y0] = track[i - 1];
      return y0 + (y1 - y0) * smooth(clamp01((v - a) / (b - a)));
    }
  }
  return track[track.length - 1][1];
}

export interface JourneyPose {
  /** 描くものがあるか */
  active: boolean;
  /** 雲を描くか */
  clouds: boolean;
  /** 夜空を暗くする度合い（宇宙） */
  space: number;
  /** 月の中心と、にじみ・光の道の明るさ */
  moon: [number, number, number];
  /** Hero の海の残り 0〜1 と、雲を抜けたあとの水平線の高さ */
  leaveSea: number;
  arriveH: number;
  sea: number;
  boatScale: number;
}

export function createPose(): JourneyPose {
  return {
    active: false,
    clouds: false,
    space: 0,
    moon: [0.5, 0.72, 0],
    leaveSea: 1,
    arriveH: 0,
    sea: 1,
    boatScale: 1,
  };
}

/**
 * 旅の位置 v の配置を求める。px, py は -1〜1 のポインタ（奥のものほど小さく動かす）。
 * height は描画の高さ（px）、ready は読み込んだ画像（月 1・地球 2 の足し算）
 */
export function poseAt(
  v: number,
  o: JourneyPose,
  frame: Frame,
  env: { aspect: number; time: number; wind: number; px: number; py: number; horizon: number; height: number; ready: number },
): void {
  const T = env.aspect >= 0.95 ? WIDE : TALL;
  const C = COMMON_TRACKS;
  const mr = at(T.moonR, v);
  const er = at(T.earthR, v);
  // Hero の月は動かさない（海の光の道とそろえる）
  const free = clamp01(v * 2);
  o.moon[0] = at(T.moonX, v) - env.px * 0.014 * free * Math.min(1, mr * 2);
  o.moon[1] = at(T.moonY, v) - env.py * 0.02 * free * Math.min(1, mr * 2);
  o.moon[2] = at(C.moonlight, v);
  const moonAlpha = at(C.moonAlpha, v);
  const earthAlpha = at(C.earthAlpha, v);
  const entry = at(C.entry, v);
  put(frame, J.moon, o.moon[0], o.moon[1], mr, moonAlpha);
  // 月の上空では、ポインタが太陽になる。右へ動かすと光が正面へ回り、クレーターの影が動く。触れなくても影はゆっくり這う
  const lamp = at(C.moonLamp, v);
  put(frame, J.moonRot, at(C.moonLon, v), 0, at(C.moonSun, v) - (env.px * 0.5 + Math.sin(env.time * 0.13) * 0.09) * lamp, at(C.moonSunUp, v) + env.py * 0.3 * lamp);
  put(frame, J.earth, at(T.earthX, v) - env.px * 0.008, at(T.earthY, v) - env.py * 0.012, er, earthAlpha);
  const rad = Math.PI / 180;
  put(frame, J.earthRot, at(C.earthLon, v) * rad + env.time * 0.004, at(C.earthLat, v) * rad, at(C.earthSun, v), 0.35);
  const amount = at(C.cloudAmount, v);
  // 雲の下では、雲の遠近の地平線を海の水平線にそろえる
  const h = v > 5.56 ? env.horizon : at(C.cloudH, v);
  put(frame, J.cloud, at(C.cloudAlt, v), h + env.py * 0.01, amount, v * 9 + env.time * 0.22);
  put(frame, J.fx, entry, env.wind, env.time, env.aspect);
  put(frame, J.misc, env.horizon, o.moon[2], env.ready, env.height);
  o.clouds = amount > 0.004;
  o.space = at(C.space, v);
  o.leaveSea = at(C.leaveSea, v);
  o.arriveH = v > 5.56 ? at(C.arriveH, v) : 0;
  o.sea = at(C.sea, v);
  o.boatScale = at(C.boatScale, v);
  o.active = o.clouds || moonAlpha > 0.004 || earthAlpha > 0.004 || entry > 0.004;
}

/* ── 旅の位置をスクロールから求める ── */
export interface JourneyKey {
  y: number;
  v: number;
}
/** 章の上端・下端（文書上の位置）から、スクロール位置 → v の折れ線を作る */
export function journeyKeys(sections: { top: number; bottom: number; v: number }[], vh: number): JourneyKey[] {
  const keys: JourneyKey[] = [];
  sections.forEach((s, i) => {
    // 最初の章は、ページの先頭（focus = 画面の中央）では動き出さない
    const start = i ? s.top + vh * 0.2 : vh * 0.52;
    const end = Math.max(start + 1, s.bottom - vh * 0.35);
    keys.push({ y: start, v: s.v });
    // 章を読んでいる間も、少しずつ進み続ける
    const next = sections[i + 1]?.v ?? s.v;
    if (next > s.v && i) keys.push({ y: end, v: s.v + (next - s.v) * 0.3 });
    else if (i) keys.push({ y: end, v: s.v });
  });
  return keys;
}
export function journeyAt(y: number, keys: JourneyKey[]): number {
  if (!keys.length) return 0;
  if (y <= keys[0].y) return keys[0].v;
  for (let i = 1; i < keys.length; i++) {
    if (y < keys[i].y) {
      const a = keys[i - 1];
      return a.v + ((keys[i].v - a.v) * (y - a.y)) / (keys[i].y - a.y);
    }
  }
  return keys[keys.length - 1].v;
}

/* ── 素材 ── */
export async function loadGlobe(name: 'moon' | 'earth'): Promise<ImageBitmap | null> {
  try {
    const res = await fetch(`/stage/${name}.webp`);
    return res.ok ? await createImageBitmap(await res.blob()) : null;
  } catch {
    return null;
  }
}

/** 雲のノイズの一辺（つなぎ目のない 3D。読み込み直後に GPU で一度だけ作る） */
export const NOISE_SIZE = 48;
/** r = なだらかな濃淡, g = もこもこした塊, b = 細かい塊。p は 0〜1 */
export const NOISE_CORE = /* wgsl */ `
fn rnd(x: i32, y: i32, z: i32, s: i32) -> f32 {
  var h: u32 = (u32(x) * 374761393u) ^ (u32(y) * 668265263u) ^ (u32(z) * 2147483647u) ^ (u32(s) * 1274126177u);
  h = (h ^ (h >> 13u)) * 1274126177u;
  return f32(h ^ (h >> 16u)) / 4294967295.0;
}
fn valueNoise(p: vec3f, f: i32, s: i32) -> f32 {
  let q: vec3f = p * f32(f);
  let c: vec3i = vec3i(floor(q));
  let r: vec3f = q - floor(q);
  let u: vec3f = r * r * (3.0 - 2.0 * r);
  var sum: f32 = 0.0;
  for (var k: i32 = 0; k < 8; k++) {
    let o: vec3i = vec3i(k % 2, (k / 2) % 2, k / 4);
    let w: vec3f = mix(1.0 - u, u, vec3f(o));
    sum += rnd((c.x + o.x) % f, (c.y + o.y) % f, (c.z + o.z) % f, s) * w.x * w.y * w.z;
  }
  return sum;
}
fn worley(p: vec3f, f: i32, s: i32) -> f32 {
  let q: vec3f = p * f32(f);
  let c: vec3i = vec3i(floor(q));
  var best: f32 = 9.0;
  for (var k: i32 = 0; k < 27; k++) {
    let o: vec3i = c + vec3i(k % 3 - 1, (k / 3) % 3 - 1, k / 9 - 1);
    let id: i32 = (o.x + f) % f + f * ((o.y + f) % f + f * ((o.z + f) % f));
    let d: vec3f = vec3f(o) + vec3f(rnd(id, 0, 7, s), rnd(id, 1, 7, s), rnd(id, 2, 7, s)) - q;
    best = min(best, dot(d, d));
  }
  return 1.0 - min(1.0, sqrt(best));
}
fn noiseTexel(p: vec3f) -> vec4f {
  let w8: f32 = worley(p, 8, 2);
  let w16: f32 = worley(p, 16, 3);
  let soft: f32 = valueNoise(p, 4, 5) * 0.55 + valueNoise(p, 8, 6) * 0.3 + valueNoise(p, 16, 7) * 0.15;
  return vec4f(soft, worley(p, 4, 1) * 0.6 + w8 * 0.28 + w16 * 0.12, w8 * 0.55 + w16 * 0.45, 1.0);
}
`;

/* ── シェーダー ── */
/** 前提: noise3(p) = ノイズの rgb、moonTex(uv, lod) / earthTex(uv, lod) = 画像の明るさ、moonPx() / earthPx() = 画像の幅、cloudTex(uv) = 雲の描画結果 */
const CLOUD_CORE = /* wgsl */ `
// 雲の大まかな形 0〜1。届きようのない高さでは、ノイズを読まずに 0 を返す（雲の費用のほとんどはノイズの読み出し）
fn cloudShape(p: vec3f) -> f32 {
  if (p.y <= 0.0) { return 0.0; }
  let cap: f32 = 0.1 + 0.55 * smoothstep(0.34, 0.66, noise3(vec3f(p.x * 0.036, 0.3, p.z * 0.036)).x);
  if (p.y > cap + 0.45) { return 0.0; }
  let top: f32 = clamp(cap + 0.75 * (noise3(vec3f(p.x * 0.17, p.y * 0.1 + 0.2, p.z * 0.17)).y - 0.35), 0.12, 1.0);
  return smoothstep(0.0, 0.1, p.y) * (1.0 - smoothstep(top * 0.6, top, p.y));
}
fn cloudDensity(p: vec3f) -> f32 {
  let shape: f32 = cloudShape(p);
  if (shape < 0.127) { return 0.0; }
  let fine: f32 = noise3(p * 0.55 + vec3f(0.0, J_fx.z * 0.004, 0.0)).z;
  return clamp(shape * 0.95 - 0.12 - (1.0 - fine) * 0.62 * (1.0 - shape * 0.45), 0.0, 1.0);
}
// 影の濃さを測るとき用。細かい凹凸は平均で済ませる
fn cloudSoft(p: vec3f) -> f32 {
  let shape: f32 = cloudShape(p);
  return clamp(shape * 1.09 - 0.43, 0.0, 1.0);
}
fn clouds(uv: vec2f, dither: f32) -> vec4f {
  let alt: f32 = J_cloud.x;
  let ray: vec3f = normalize(vec3f((uv.x - 0.5) * J_fx.w * 1.1, (uv.y - J_cloud.y) * 1.1, 1.0));
  let down: f32 = min(ray.y, -0.0004) + max(ray.y, 0.0);
  let ta: f32 = (1.05 - alt) / down;
  let tb: f32 = (0.0 - alt) / down;
  let near: f32 = max(min(ta, tb), 0.0);
  let far: f32 = min(max(ta, tb), 46.0);
  let haze: vec3f = vec3f(0.03, 0.055, 0.098);
  // 雲の果て: 地平線の手前まで霞で埋める
  let floorA: f32 = smoothstep(0.0, 0.03, -ray.y) * smoothstep(1.0, 1.25, alt);
  if (far <= near) { return vec4f(haze * floorA, floorA) * J_cloud.z; }
  let moonDir: vec3f = normalize(vec3f(0.42, 0.5, 0.75));
  let toward: f32 = max(dot(ray, moonDir), 0.0);
  let silver: f32 = 0.55 + 1.5 * pow(toward, 6.0);
  // 雲の下に出ると、月の光はほとんど届かない
  let under: f32 = mix(0.16, 1.0, smoothstep(-0.3, 0.3, alt));
  var col: vec3f = vec3f(0.0, 0.0, 0.0);
  var trans: f32 = 1.0;
  var t0: f32 = near;
  var clear0: f32 = 1.0;
  for (var i: i32 = 0; i < STEPS; i++) {
    let k: f32 = (f32(i) + dither) / f32(STEPS);
    let t: f32 = near + (far - near) * k * (0.35 + 0.65 * k);
    let dt: f32 = max(t - t0, 0.01);
    var p: vec3f = vec3f(ray.x * t, alt + ray.y * t, ray.z * t + J_cloud.w);
    let d: f32 = cloudDensity(p);
    if (d > 0.004) {
      // 雲に入った所では、手前へ戻って表面の位置を探す（刻みの粗さが、織り目のような模様になるのを防ぐ）
      if (clear0 > 0.5 && i > 0) {
        var lo: f32 = t0;
        var hi: f32 = t;
        for (var j: i32 = 0; j < 4; j++) {
          let m: f32 = (lo + hi) * 0.5;
          if (cloudDensity(vec3f(ray.x * m, alt + ray.y * m, ray.z * m + J_cloud.w)) > 0.004) { hi = m; } else { lo = m; }
        }
        p = vec3f(ray.x * hi, alt + ray.y * hi, ray.z * hi + J_cloud.w);
      }
      let shade: f32 = cloudSoft(p + moonDir * 0.2) * 1.2 + cloudSoft(p + moonDir * 0.55) * 1.6;
      let lit: f32 = exp(-shade * 2.6) * (0.12 + 0.88 * smoothstep(0.05, 0.85, p.y)) * under;
      let fog: f32 = 1.0 - exp(-t * 0.055);
      let c: vec3f = mix(mix(vec3f(0.012, 0.024, 0.05), vec3f(0.5, 0.58, 0.68) * silver, lit), haze * (0.8 + silver * 0.5), fog);
      let a: f32 = 1.0 - exp(-d * dt * 9.0);
      col += c * a * trans;
      trans *= 1.0 - a;
      if (trans < 0.03) { break; }
      clear0 = 0.0;
    } else {
      clear0 = 1.0;
    }
    t0 = t;
  }
  col += haze * floorA * trans;
  trans *= 1.0 - floorA;
  return vec4f(col, 1.0 - trans) * J_cloud.z;
}
`;

export const GLOBE_CORE = /* wgsl */ `
fn sunDir(az: f32, up: f32) -> vec3f { return normalize(vec3f(sin(az) * cos(up), sin(up) * sin(min(az, 1.57)), cos(az) * cos(up))); }
// 画面の向き → 球の表面の向き（x = 東, y = 北, z = 経度 0）
fn toBody(n: vec3f, lon: f32, lat: f32) -> vec3f {
  let a: vec3f = vec3f(n.x, n.y * cos(lat) + n.z * sin(lat), n.z * cos(lat) - n.y * sin(lat));
  return vec3f(a.x * cos(lon) + a.z * sin(lon), a.y, a.z * cos(lon) - a.x * sin(lon));
}
fn moonShade(d: vec2f, r2: f32) -> vec3f {
  let n: vec3f = vec3f(d, sqrt(max(1.0 - r2, 0.0)));
  let b: vec3f = toBody(n, J_moonRot.x, J_moonRot.y);
  let lon: f32 = atan2(b.x, b.z);
  let lat: f32 = asin(clamp(b.y, -1.0, 1.0));
  let u: f32 = clamp(lon / 4.5379 + 0.5, 0.002, 0.998);
  let v: f32 = clamp(0.5 - lat / PI, 0.004, 0.996);
  let lod: f32 = max(log2(moonPx() / 4.5379 / max(J_moon.z * J_misc.w, 1.0)), 0.0);
  var albedo: f32 = 0.78;
  var bump: vec2f = vec2f(0.0, 0.0);
  if (fract(J_misc.z * 0.5) > 0.25) {
    let mv: f32 = v / 1.5;
    albedo = moonTex(vec2f(u, mv), lod);
    // 傾き（下の 1/3）に、明るさの差から起こした細かい凹凸を足す（クレーターの縁は明るい）
    let low: f32 = max(lod - 1.0, 0.0);
    let vs: f32 = (2.0 + v) / 3.0;
    bump = vec2f(moonTex(vec2f(u * 0.5, vs), low), moonTex(vec2f((u + 1.0) * 0.5, vs), low)) * 4.0 - 2.0;
    let e: vec2f = vec2f(1.0, 0.963) * exp2(lod) / moonPx();
    let gx: f32 = moonTex(vec2f(u + e.x, mv), lod) - moonTex(vec2f(u - e.x, mv), lod);
    let gy: f32 = moonTex(vec2f(u, mv + e.y), lod) - moonTex(vec2f(u, mv - e.y), lod);
    bump += vec2f(-gx / max(cos(lat), 0.2), gy) * 5.5 * exp2(-lod);
    // 近づくほど、砂地のざらつきを足す（画像より細かいところ）
    let close: f32 = smoothstep(0.3, 1.0, J_moon.z);
    if (close > 0.0) {
      let q: vec3f = b * 8.0;
      let g0: vec3f = noise3(q);
      let gu: vec3f = noise3(q + vec3f(b.z, 0.0, -b.x) * 0.022);
      let gv: vec3f = noise3(q + vec3f(0.0, 0.022, 0.0));
      bump -= vec2f(gu.y - g0.y + (gu.z - g0.z) * 0.6, gv.y - g0.y + (gv.z - g0.z) * 0.6) * 0.6 * close;
    }
  }
  let east: vec3f = normalize(vec3f(b.z, 0.0, -b.x) + vec3f(0.00001, 0.0, 0.0));
  let north: vec3f = cross(b, east);
  let s: vec3f = toBody(sunDir(J_moonRot.z, J_moonRot.w), J_moonRot.x, J_moonRot.y);
  let full: f32 = 1.0 - smoothstep(0.0, 0.7, J_moonRot.z);
  let nn: vec3f = normalize(b + (east * bump.x + north * bump.y) * mix(1.15, 0.0, full));
  // 満月は縁まで平らに明るい。欠けているときは斜めの光がクレーターを浮かせる
  let geo: f32 = smoothstep(-0.04, 0.12, dot(b, s));
  let lit: f32 = mix(pow(max(dot(nn, s), 0.0), 0.8) * geo, 1.0 - r2 * 0.12, full);
  let tone: f32 = pow(albedo, 2.1);
  // 影の側も、地球の照り返しで海の模様がうっすら見える
  return vec3f(1.0, 0.955, 0.86) * tone * lit * mix(0.62, 1.15, full)
    + vec3f(0.013, 0.02, 0.034) * tone * (1.0 - r2 * 0.45);
}
fn earthShade(d: vec2f, r2: f32) -> vec3f {
  let n: vec3f = vec3f(d, sqrt(max(1.0 - r2, 0.0)));
  let b: vec3f = toBody(n, J_earthRot.x, J_earthRot.y);
  let u: f32 = fract(atan2(b.x, b.z) / (2.0 * PI) + 0.5);
  let v: f32 = clamp(0.5 - asin(clamp(b.y, -1.0, 1.0)) / PI, 0.004, 0.996);
  let lod: f32 = max(log2(earthPx() / TAU / max(J_earth.z * J_misc.w, 1.0)), 0.0);
  var town: f32 = 0.0;
  var land: f32 = 0.0;
  if (J_misc.z > 1.5) {
    town = earthTex(vec2f(u, v / 2.0), lod);
    land = earthTex(vec2f(u, (v + 1.0) / 2.0), lod);
  }
  let s: vec3f = sunDir(J_earthRot.z, J_earthRot.w);
  let ndl: f32 = dot(n, s);
  let day: f32 = smoothstep(-0.1, 0.3, ndl);
  let w: vec3f = noise3(b * 0.55 + vec3f(J_fx.z * 0.0012, 0.0, 0.3));
  let w2: vec3f = noise3(b * 1.7 + w * 0.25);
  let cloud: f32 = smoothstep(0.5, 0.82, w.x * 0.62 + w2.x * 0.3 + w2.z * 0.22);
  var night: vec3f = vec3f(0.0015, 0.006, 0.017) + vec3f(0.007, 0.013, 0.021) * smoothstep(0.02, 0.6, land);
  night += (vec3f(1.0, 0.52, 0.19) * town * 1.5 + vec3f(1.0, 0.82, 0.55) * pow(town, 4.0) * 2.2) * (1.0 - cloud * 0.75);
  night += vec3f(0.012, 0.019, 0.03) * cloud;
  var sunlit: vec3f = mix(vec3f(0.012, 0.055, 0.15), mix(vec3f(0.05, 0.095, 0.075), vec3f(0.32, 0.24, 0.14), smoothstep(0.35, 0.9, land)), smoothstep(0.03, 0.12, land));
  sunlit = mix(sunlit, vec3f(0.72, 0.75, 0.8), cloud * 0.9) * (0.25 + 1.0 * max(ndl, 0.0));
  // 昼と夜の境は夕焼けの色
  let dusk: f32 = exp(-(ndl - 0.03) * (ndl - 0.03) * 130.0);
  var col: vec3f = mix(night, sunlit, day) + vec3f(0.3, 0.1, 0.03) * dusk * 0.22 * (0.4 + cloud);
  // 縁の大気
  let rim: f32 = pow(1.0 - n.z, 2.6);
  col += vec3f(0.12, 0.34, 0.85) * rim * (0.1 + 0.9 * smoothstep(-0.35, 0.4, ndl));
  return col;
}
fn globes(uv: vec2f) -> vec4f {
  let px: f32 = 1.0 / J_misc.w;
  let asp: vec2f = vec2f(J_fx.w, 1.0);
  var col: vec3f = vec3f(0.0, 0.0, 0.0);
  var a: f32 = 0.0;
  // 地球と、縁の外へにじむ大気
  if (J_earth.w > 0.003) {
    let d: vec2f = (uv - J_earth.xy) * asp / J_earth.z;
    let r2: f32 = dot(d, d);
    let r: f32 = sqrt(r2);
    let disc: f32 = 1.0 - smoothstep(1.0 - px * 1.4 / J_earth.z, 1.0, r);
    let thick: f32 = mix(0.07, 0.013, smoothstep(0.1, 2.4, J_earth.z));
    let nd: vec3f = vec3f(d / max(r, 0.0001), 0.0);
    let sunSide: f32 = smoothstep(-0.55, 0.8, dot(nd, sunDir(J_earthRot.z, J_earthRot.w)));
    let air: f32 = exp(-max(r - 1.0, 0.0) / thick) * (1.0 - disc);
    if (disc > 0.0) { col = earthShade(d, r2) * disc; }
    col += (vec3f(0.1, 0.34, 0.9) * (0.1 + 0.9 * sunSide) + vec3f(1.0, 0.62, 0.36) * pow(sunSide, 5.0) * 0.7) * air * 0.85;
    col *= J_earth.w;
    a = disc * J_earth.w;
  }
  // 月と、そのまわりのにじみ
  if (J_moon.w > 0.003) {
    let d: vec2f = (uv - J_moon.xy) * asp / J_moon.z;
    let r2: f32 = dot(d, d);
    let r: f32 = sqrt(r2);
    let disc: f32 = (1.0 - smoothstep(1.0 - px * 1.4 / J_moon.z, 1.0, r)) * J_moon.w;
    let away: f32 = max(r - 1.0, 0.0) * J_moon.z + 0.0595;
    // 水平線のそばの月は、厚い空気を通って赤い
    let low: f32 = (1.0 - smoothstep(0.02, 0.36, J_moon.y - J_misc.x)) * step(0.001, J_misc.x);
    let warm: vec3f = mix(vec3f(1.0, 1.0, 1.0), vec3f(1.12, 0.56, 0.26), low);
    if (disc > 0.0) {
      col = mix(col, moonShade(d, r2) * warm, disc);
      a = mix(a, 1.0, disc);
    }
    col += mix(vec3f(0.3, 0.42, 0.56), vec3f(0.5, 0.26, 0.13), low) * (exp(-away * away * 70.0) * 0.3 + exp(-away * 5.0) * 0.13) * J_misc.y * mix(1.0, 0.35, disc);
  }
  // 水平線より下は海に隠れる
  var above: f32 = 1.0;
  if (J_misc.x > 0.001) { above = smoothstep(J_misc.x - 0.002, J_misc.x + 0.002, uv.y); }
  col *= above;
  a *= above;
  if (J_cloud.z > 0.003) {
    // 小さく描いた絵を、隣の画素とならして拡大する
    let w: vec2f = vec2f(1.5 / S_view.x, 1.5 / S_view.y);
    var c: vec4f = 0.25 * (cloudTex(uv + w) + cloudTex(uv - w) + cloudTex(uv + vec2f(w.x, -w.y)) + cloudTex(uv - vec2f(w.x, -w.y)));
    // 雲の中を抜ける間は、雲のかたまりが奥から近づいて後ろへ抜け、切れ間から先の夜がのぞく
    let within: f32 = smoothstep(1.02, 0.7, J_cloud.x) * smoothstep(-0.62, -0.1, J_cloud.x);
    if (within > 0.003) {
      let q: vec2f = (uv - vec2f(0.56, J_cloud.y - 0.12)) * asp;
      let run: f32 = J_cloud.w * 0.3;
      // 奥行きの違う雲を重ね、近づくほど大きくして、手前で消す
      var shred: f32 = 0.0;
      for (var i: i32 = 0; i < 4; i++) {
        let k: f32 = fract(run + f32(i) * 0.25);
        let turn: f32 = floor(run + f32(i) * 0.25) * 0.37 + f32(i) * 0.21;
        let big: vec2f = q * exp2((1.0 - k) * 2.6);
        let n0: vec3f = noise3(vec3f(big * vec2f(0.2, 0.3) + turn, turn));
        let n1: vec3f = noise3(vec3f(big * vec2f(0.56, 0.8) + turn * 2.0, turn + 0.4) + n0 * 0.12);
        shred += (n0.x * 0.7 + n1.y * 0.34 + n1.z * 0.16) * sin(k * PI) * 0.414;
      }
      let hole: f32 = smoothstep(0.62, 0.44, shred) * within;
      let ridge: f32 = smoothstep(0.48, 0.72, shred);
      c = vec4f(c.xyz / (1.0 + c.xyz * 1.1 * within) * mix(1.0, 0.42 + 0.95 * ridge, within), c.w) * (1.0 - hole * 0.8);
    }
    col = col * (1.0 - c.w) + c.xyz;
    a = a + c.w * (1.0 - a);
  }
  // 大気圏への突入: 進む先から後ろへ流れる炎の筋。まん中は空けておく
  if (J_fx.x > 0.003) {
    let q: vec2f = (uv - vec2f(0.5, 0.4)) * asp;
    let rad: f32 = length(q);
    let dir: vec2f = q / max(rad, 0.001);
    let speed: f32 = J_fx.z * 0.55 + J_cloud.w * 0.35;
    let s1: vec3f = noise3(vec3f(dir * 0.9, log(rad + 0.06) * 0.22 - speed));
    let s2: vec3f = noise3(vec3f(dir * 2.6, log(rad + 0.06) * 0.35 - speed * 1.7));
    let edge: f32 = smoothstep(0.16, 0.95, rad);
    let heat: f32 = pow(clamp(s1.x * 0.9 + s2.x * 0.75 - 0.42 + edge * 0.22, 0.0, 1.2), 2.6) * edge;
    let e: f32 = heat * J_fx.x * (1.0 + min(abs(J_fx.y), 4.0) * 0.18);
    col += vec3f(1.0, 0.26, 0.05) * e * 1.7 + vec3f(1.0, 0.72, 0.36) * e * e * 1.1;
    col += vec3f(0.5, 0.12, 0.03) * J_fx.x * edge * 0.22;
  }
  return vec4f(col, a);
}
`;

/** 雲海。画面の小さい端末では刻みを減らす */
export const cloudCore = (small: boolean) => `const STEPS: i32 = ${small ? 30 : 54};\n${CLOUD_CORE}`;
