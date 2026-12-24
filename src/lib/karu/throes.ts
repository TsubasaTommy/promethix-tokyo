/**
 * 転生の溜め方。戦いが止まり、体の中のものが流体の粒になって外へ出ていく、その出ていき方の一覧。
 * 14種類を、前と同じものが続かないように回す。段ごとの色・カメラ・弾け方（BURSTS）と組み合わさるので、毎回ちがう場面になる。
 * flow は毎フレーム、流れ（fluid.wgsl）に力と色を足す。draw は決まった時刻に光を置く。どちらも q（溜めの進み。0〜1、弾けたあとは 1〜2）で進む。
 */
import { clamp01 } from '../env';
import type { Pose } from './pose';
import { gait, smooth, track } from './moves';
import { shot, type Cut } from './shots';
import { FX, type Kit, type RGB } from './vfx';
import { AWAKE, KNEEL, LOOSE } from './ways';

const C = Math.cos, S = Math.sin, PI = Math.PI;
/** 流れに置く、力の出どころ。場所と広さは主人公の背丈を 1 とし、速さは1秒に画面の高さの何倍か（上が正） */
export interface Jet { x?: number; y?: number; z?: number; r?: number; vx?: number; vy?: number; spin?: number; /** 光 / 煙 / 熱 */ glow?: number; smoke?: number; heat?: number; /** 湧き出す強さ。負なら吸い込む */ grow?: number; col?: RGB }
export interface Now { /** 溜めの進み */ q: number; /** 始まってからの秒 */ t: number; /** 場面の色と、その相方 */ col: RGB; sub: RGB; /** 場面の強さ */ k: number }
export interface Throe {
  /** 溜めの間の体。u は 0〜1 */ pose: [at: number, pose: Partial<Pose>, how?: 'cut'][];
  flow(put: (j: Jet) => void, n: Now): void;
  /** G は溜めの秒数、W は技の届く長さ */ draw(K: Kit, G: number, W: number, k: number): void;
  /** カメラ。溜めの中での割合 */ cuts: Cut[];
  /** 画面が震える強さ。溜めの始まりと終わり */ quake: [number, number]; /** 画面に粒があふれる量（0〜1） */ swell: number;
}

/* ── 体の形 ── */
const ARCH: Partial<Pose> = { hip: [0, 0.03, 0.05], hipR: [-0.16, 0, 0], chestR: [-0.48, 0, 0], headR: [-0.62, 0, 0], hR: [-0.36, -0.02, -0.12], hL: [0.36, -0.02, -0.02], blade: [-0.6, -0.6, -0.5], fR: [-0.1, 0, -0.1], fL: [0.1, 0, 0.08], two: 0 };
const CURL: Partial<Pose> = { hip: [0, -0.13, 0], hipR: [0.34, 0, 0], chestR: [0.52, 0, 0], headR: [0.55, 0, 0], hR: [0.08, -0.14, 0.2], hL: [-0.06, -0.1, 0.22], blade: [0.2, -0.9, 0.25], fR: [-0.1, 0, -0.08], fL: [0.1, 0, 0.1], two: 0 };
const HANG: Partial<Pose> = { hip: [0, 0.34, 0], hipR: [-0.1, 0, 0], chestR: [-0.3, 0, 0], headR: [-0.55, 0, 0], hR: [-0.24, -0.22, -0.08], hL: [0.24, -0.2, -0.04], blade: [-0.2, -0.95, -0.2], fR: [-0.05, 0.27, -0.14], fL: [0.06, 0.33, 0.02], two: 0 };
const RAISE: Partial<Pose> = { hip: [0, 0.02, 0], chestR: [-0.24, 0, 0], headR: [-0.5, 0, 0], hR: [0.02, 0.4, 0.06], hL: [0.05, 0.34, 0.06], blade: [0, 1, -0.06], fR: [-0.1, 0, -0.1], fL: [0.1, 0, 0.1], two: 1 };
const PLANT: Partial<Pose> = { hip: [0, -0.08, 0.02], hipR: [0.1, 0, 0], chestR: [0.2, 0, 0], headR: [0.4, 0, 0], hR: [-0.01, 0.02, 0.3], hL: [0.03, -0.03, 0.29], blade: [0, -1, 0.04], fR: [-0.12, 0, -0.12], fL: [0.12, 0, 0.12], two: 1 };
const HEART: Partial<Pose> = { hip: [0, -0.06, 0], hipR: [0.2, 0, 0.1], chestR: [0.34, 0.12, 0], headR: [0.5, 0, 0.1], hR: [-0.2, -0.24, 0.04], hL: [-0.05, -0.08, 0.17], blade: [-0.3, -0.85, -0.3], fR: [-0.1, 0, -0.16], fL: [0.08, 0, 0.08], two: 0 };
const REACH: Partial<Pose> = { hip: [0, 0.04, 0.03], chestR: [-0.26, 0, 0], headR: [-0.6, 0, 0], hR: [-0.2, -0.26, 0], hL: [0.16, 0.36, 0.2], blade: [-0.3, -0.8, -0.4], fR: [-0.08, 0, -0.14], fL: [0.08, 0, 0.1], two: 0 };

/** n 回、だんだん間を詰めて呼ぶ。tight が 1 なら等間隔、小さいほど終わりに詰まる */
const beats = (K: Kit, G: number, n: number, f: (i: number, u: number) => void, tight = 1, from = 0) => { for (let i = 0; i < n; i++) { const u = i / n; K.wait(G * (from + (1 - from) * (1 - (1 - u) ** (1 / tight))), () => f(i, u)); } };
/** 体のまわりを回る噴き出し口 */
const spokes = (put: (j: Jet) => void, n: number, turn: number, v: number, j: Jet) => { for (let i = 0; i < n; i++) { const a = turn + (i * PI * 2) / n; put({ ...j, x: C(a) * 0.42, y: 1 + S(a) * 0.55, vx: C(a) * v, vy: S(a) * v }); } };

/** 1 溢れる。何もかも止まった中で、体の中身だけが外へ噴き続ける */
const brim: Throe = {
  pose: [[0, CURL], [0.35, CURL], [0.6, ARCH], [1, ARCH]], quake: [0.12, 1.15], swell: 1,
  flow(put, { q, t, col, sub, k }) { const u = Math.min(1, q); put({ r: 0.8 + u * 0.7, glow: (0.4 + 2 * u) * k, smoke: 0.3, heat: 0.4 * u, grow: 4 + 26 * u, vy: 0.3 * u }); spokes(put, 6, t * 0.9, 0.7 + 3 * u * k, { r: 0.42 + u * 0.35, glow: 0.7 + 2.4 * u, smoke: 0.25, col: S(t * 3) > 0 ? col : sub }); },
  draw(K, G, W) { beats(K, G, 16, (i, u) => { K.spray(i % 3 ? 3 : 2, 40 + 210 * u, { y: K.H * 0.9, area: K.H * 0.35, out: W * (0.3 + u), up: 3 + 7 * u, life: 2.2 }); if (i % 3 === 0) K.fx(FX.rays, { y: K.H, z: 0.5, r: K.H * (1.4 + 2.2 * u), tilt: PI / 2, life: 0.5, power: 0.4 + u * 0.6, dark: 0 }); if (i > 8 && i % 2) K.warp(0, K.H, 0, 0.5 + u, 0.8 * u, 0.4); }); },
  cuts: [[0, shot(0.62, 0.22, 0.06, 0.1, -0.05, -0.56), true], [0.42, shot(0.95, 0.12, -0.03, 0.06, 0.05, -0.5), true], [0.8, shot(1.35, 0.16, 0, 0.02, -0.03, -0.42), false]],
};
/** 2 柱。剣を掲げると、足もとから空へ噴き上がり、雨になって戻る */
const geyser: Throe = {
  pose: [[0, PLANT], [0.24, PLANT], [0.4, RAISE], [1, RAISE]], quake: [0.2, 1], swell: 0.8,
  flow(put, { q, k, sub }) { const u = clamp01((q - 0.3) / 0.7); for (let i = 0; i < 5; i++) put({ x: S(q * 17 + i * 2) * 0.1, y: 0.2 + i * 0.95, r: 0.42 + u * 0.4, vy: 0.4 + 4 * u, glow: (0.2 + 1.9 * u) * k, smoke: 0.25, heat: 1.2 * u, spin: (i % 2 ? 1 : -1) * 0.05, col: i > 2 ? sub : undefined }); if (q > 1) for (const s of [-1, 1]) put({ x: s * 2.4, y: 4, r: 1.8, vx: s * 1.2, vy: -1.8, glow: 0.7, smoke: 0.3 }); },
  draw(K, G, W) { K.wait(G * 0.36, () => { K.fx(FX.crack, { r: W * 0.6, life: 3, under: true, dark: 1 }); K.shake(1); }); beats(K, G, 9, (i, u) => { K.fx(FX.pillar, { y: K.H * (2 + 3 * u), r: K.H * (0.3 + u * 0.9), asp: 4, life: 0.6, power: 0.5 + u * 0.8 }); K.spray(3, 60 + 160 * u, { y: 0.2, area: K.H * (0.3 + 0.6 * u), up: 9 + 16 * u, life: 2.4 }); K.fx(FX.ring, { y: 0.06, r: K.H * (1 + 3 * u), life: 0.5, under: true }); }, 1, 0.34); K.wait(G + 0.35, () => beats(K, 1.2, 8, () => K.spray(1, 170, { y: K.H * 7, area: W * 1.2, vy: -16, life: 1.6 }))); },
  cuts: [[0, shot(0.8, 0.1, -0.02, 0.24, 0, -0.5), true], [0.34, shot(1.15, 0.03, -0.16, 0.04, 0.03, -0.62), true], [0.86, shot(1.6, 0.05, -0.18, 0, 0, -0.6), false]],
};
/** 3 渦。あたりのすべてが体へ巻き込まれ、一点に閉じて、音が消える */
const maw: Throe = {
  pose: [[0, LOOSE], [0.3, HANG], [0.86, HANG], [1, CURL]], quake: [0.1, 0.7], swell: 0.7,
  flow(put, { q, t, k, col, sub }) { const u = Math.min(1, q); if (q < 1) { put({ r: 2.6 - u * 1.4, spin: 0.35 + 0.9 * u, grow: -6 - 22 * u, glow: 0.35 * k, smoke: 0.7 }); for (let i = 0; i < 6; i++) { const a = -t * (1.4 + 3 * u) + i * 1.047, d = 3.6 - 2.6 * u; put({ x: C(a) * d, y: 1.1 + S(a) * d * 0.62, r: 0.5, vx: S(a) * 1.6, vy: -C(a) * 1.6, glow: 0.8 + u, smoke: 0.4, col: i % 2 ? col : sub }); } } else spokes(put, 7, t, 3.6, { r: 0.7, glow: 2.2 * k, smoke: 0.2, grow: 10 }); },
  draw(K, G, W) { K.pull(0, 0, 200, -34, G); beats(K, G, 14, (i, u) => { K.spray(4, 90 + 170 * u, { y: K.H, area: W * (2.2 - 1.6 * u), life: 1.1 }); if (i % 2) K.fx(FX.ring, { y: K.H, r: W * (1.7 - 1.5 * u), life: 0.45, tilt: 0.35 * S(i * 2), power: 0.5 + u }); }); K.wait(G * 0.9, () => { K.dim(1, G * 0.12); K.warp(0, K.H, 0, 0.4, -1.6, 0.4); }); },
  cuts: [[0, shot(1.5, 0.95, 0.6, 0, 0.1, -0.12), true], [0.5, shot(0.9, 0.55, 0.34, 0, -0.12, -0.3), false], [0.88, shot(0.5, 0.24, 0.08, 0, 0, -0.62), true]],
};
/** 4 拍。心臓の音だけが聞こえ、一拍ごとに体から波が抜けていく。間は詰まり、最後に一拍ぶん空く */
const BEATS = [0.04, 0.3, 0.5, 0.65, 0.76, 0.84, 0.9];
const pulse: Throe = {
  pose: [[0, HEART], [0.82, HEART], [0.96, ARCH], [1, ARCH]], quake: [0, 0], swell: 0.75,
  flow(put, { q, t, k, sub }) { let e = 0; for (const b of BEATS) if (q >= b) e = Math.exp(-(q - b) * 22); if (q > 1) e = Math.exp(-(q - 1) * 4) * 1.6; put({ r: 0.6 + (1 - e) * 1.4, grow: 46 * e * k, glow: 3.2 * e + 0.15, smoke: 0.5 * e, heat: 0.6 * e }); spokes(put, 5, t * 0.4, 3.2 * e, { r: 0.55, glow: 2 * e, col: sub }); },
  draw(K, G, W) { BEATS.forEach((b, i) => K.wait(G * b, () => { const u = i / BEATS.length; K.shake(0.5 + u * 0.8); K.fx(FX.ring, { y: K.H * 1.05, r: W * (0.7 + u * 1.3), life: 0.6, tilt: PI / 2 - 0.2, power: 0.8 + u }); K.fx(FX.ring, { y: 0.06, r: W * (0.9 + u), life: 0.7, under: true }); K.light(0, 0, W * 1.4, 1.2 + 1.6 * u, 0.4); K.warp(0, K.H, 0, 0.5 + u * 0.5, 0.7 + u, 0.35); K.spray(2, 60 + 170 * u, { y: K.H, area: K.H * 0.3, out: W * (0.5 + u), up: 3, life: 1.6 }); })); },
  cuts: [[0, shot(0.46, 0.3, 0.05, 0.05, -0.06, -0.8), true], [0.3, shot(0.6, 0.2, 0.02, 0.08, 0.05, -0.62), true], [0.65, shot(0.85, 0.14, -0.02, 0.05, -0.05, -0.52), true], [0.9, shot(0.5, 0.24, 0.02, 0, 0, -0.72), true]],
};
/** 5 翼。背が割れて、流れが左右へ翼の形に広がる */
const wings: Throe = {
  pose: [[0, KNEEL], [0.28, CURL], [0.52, HANG], [1, HANG]], quake: [0.08, 0.6], swell: 0.9,
  flow(put, { q, t, k, col, sub }) { const u = clamp01((q - 0.26) / 0.74), flap = 0.75 + 0.25 * S(t * 4.2); for (const s of [-1, 1]) for (let i = 0; i < 5; i++) { const a = 0.95 - i * 0.36, d = 0.4 + i * 0.32 * u; put({ x: s * C(a) * d, y: 1.35 + S(a) * d, r: 0.42 + 0.2 * u, vx: s * C(a) * 3.4 * u * flap, vy: S(a) * 2.8 * u * flap + 0.4 * u, glow: (0.4 + 1.6 * u) * k, smoke: 0.35, spin: -s * 0.04, col: i % 2 ? sub : col }); } },
  draw(K, G, W) { K.wait(G * 0.28, () => { K.shake(0.9); K.fx(FX.cut, { x: 0, y: K.H * 2, z: 0.1, to: [0, K.H * 0.7, 0.1], r: K.H * 0.5, life: 0.7, dark: 0.6 }); }); beats(K, G, 9, (i, u) => { for (const s of [-1, 1]) K.spray(2, 30 + 100 * u, { x: s * K.H * (0.5 + u * 1.6), y: K.H * (1.5 + u * 0.8), area: K.H * (0.3 + u * 0.8), vx: s * 5 * u, up: 2 + 4 * u, life: 2.6 }); if (i % 3 === 1) K.fx(FX.rays, { y: K.H * 1.3, z: 0.6, r: W * (0.5 + u * 0.7), tilt: PI / 2, life: 0.8, power: 0.5 }); }, 1, 0.3); },
  cuts: [[0, shot(0.7, 0.4, 0.2, 0.08, 0.05, -0.46), true], [0.3, shot(1, 0.08, -0.06, 0, 0, -0.52), true], [0.7, shot(1.5, 0.14, -0.02, 0, 0, -0.44), false]],
};
/** 6 墨。体から黒いものが垂れて石畳を満たし、最後に、それが全部さかさまに昇る */
const ink: Throe = {
  pose: [[0, LOOSE], [0.7, { ...LOOSE, headR: [0.7, 0, 0], chestR: [0.3, 0, 0] }], [0.92, ARCH], [1, ARCH]], quake: [0.05, 0.5], swell: 0.45,
  flow(put, { q, t, k, sub }) { if (q < 0.86) { const u = q / 0.86; put({ y: 0.8, r: 0.6, vy: -1.6, smoke: 2.6, glow: 0.04 }); for (const s of [-1, 1]) for (let i = 0; i < 4; i++) put({ x: s * (0.6 + i * 1.3 * u), y: 0.1, r: 0.7, vx: s * (0.5 + 1.2 * u), vy: 0.05, smoke: 2.2, glow: 0.05, spin: s * 0.05 }); } else for (let i = 0; i < 9; i++) put({ x: (i - 4) * 0.95, y: 0.4 + 0.3 * S(i * 3 + t), r: 0.7, vy: 3.4, smoke: 0.4, glow: 2 * k, heat: 0.6, col: i % 2 ? sub : undefined }); },
  draw(K, G, W) { K.dim(0.7, G * 0.86); K.grey(0.9, G * 0.84); beats(K, G * 0.84, 10, (i, u) => { K.fx(FX.dust, { x: (i % 2 ? 1 : -1) * W * 0.4 * u, y: 0.2, r: K.H * (1 + 2 * u), asp: 0.35, life: 1.6, col: [0.01, 0.01, 0.014], dark: 1, grow: 0.7 }); K.fx(FX.ring, { x: K.rnd(-1, 1) * W * 0.5 * u, y: 0.05, z: K.rnd(-0.2, 1), r: K.H * K.rnd(0.4, 1.1), life: 0.9, under: true, power: 0.6 }); }); K.wait(G * 0.86, () => { K.shake(1.3); K.float(1); K.spray(3, 620, { y: 0.1, area: W * 1.3, up: 17, life: 2.4 }); }); },
  cuts: [[0, shot(0.7, 0.34, 0.14, 0.14, 0, -0.48), true], [0.36, shot(1, 0.05, -0.04, 0.06, 0.03, -0.5), true], [0.86, shot(1.4, 0.04, -0.13, 0, 0, -0.58), true]],
};
/** 7 裂け目。体のあちこちが順に割れ、割れた所から光が噴き出す */
const CRACKS = Array.from({ length: 9 }, (_, i) => [0.05 + 0.86 * (1 - (1 - i / 9) ** 1.7), 0.5 + i * 2.4] as const);
const fissure: Throe = {
  pose: [[0, HEART], [0.4, CURL], [0.84, CURL], [1, ARCH]], quake: [0.1, 0.8], swell: 0.85,
  flow(put, { q, k, col, sub }) { CRACKS.forEach(([b, a], i) => { if (q < b) return; const e = 0.45 + 1.3 * Math.exp(-(q - b) * 9); put({ x: C(a) * 0.3, y: 1.05 + S(a) * 0.5, r: 0.36 + 0.12 * e, vx: C(a) * 3 * e, vy: S(a) * 3 * e, glow: 1.7 * e * k, heat: 0.3 * e, col: i % 2 ? sub : col }); }); },
  draw(K, G, W) { CRACKS.forEach(([b, a], i) => K.wait(G * b, () => { const x = C(a), y = S(a), l = K.H * (1.6 + i * 0.25); K.shake(0.55 + i * 0.07); K.fx(FX.cut, { x: x * 0.2, y: K.H * 1.05, z: 0.1, to: [x * l, K.H * 1.05 + y * l, 0.1], r: K.H * 0.3, life: 0.7, dark: 0.5 }); K.fx(FX.spark, { x: x * K.H * 0.4, y: K.H * (1.05 + y * 0.4), r: K.H * 1.4, roll: a, life: 0.25 }); K.spray(1, 90 + i * 18, { x: x * K.H * 0.4, y: K.H * (1 + y * 0.4), vx: x * 13, vy: y * 13, area: 0.2, spread: 3, life: 1 }); if (i % 3 === 2) K.split(a, 0.018 + i * 0.002, 0.25); })); },
  cuts: [[0, shot(0.54, 0.26, 0.06, 0.12, 0.07, -0.66), true], [0.36, shot(0.66, 0.14, -0.02, 0, -0.08, -0.58), true], [0.7, shot(0.9, 0.4, 0.2, 0.05, 0.1, -0.4), true]],
};
/** 8 月。手を伸ばすと、月から光の流れが降りて体に注がれ、満ちてあふれる */
const moonfall: Throe = {
  pose: [[0, AWAKE], [0.2, REACH], [0.75, REACH], [1, ARCH]], quake: [0.04, 0.8], swell: 0.8,
  flow(put, { q, t, k, sub }) { const u = Math.min(1, q); for (let i = 0; i < 7; i++) { const v = i / 6, on = clamp01(u * 2.4 - (1 - v)); put({ x: 3.6 * v + S(t * 2 + i) * 0.14, y: 1.3 + 3.6 * v, r: 0.34 + 0.3 * u, vx: -1.7 * on, vy: -1.7 * on, glow: 1.4 * on * k, smoke: 0.15, col: [1.1, 1.35, 1.9] }); } const f = clamp01((q - 0.5) * 2); put({ r: 0.7 + f, grow: 20 * f, glow: 1.8 * f * k, col: sub }); },
  draw(K, G, W) { beats(K, G, 10, (i, u) => { K.fx(FX.beam, { x: K.H * 5, y: K.H * 7, z: 3, to: [0, K.H * 1.2, 0], r: K.H * (0.12 + 0.3 * u), life: 0.6, col: [1.1, 1.4, 2], power: 0.6 + u * 0.5 }); K.spray(3, 40 + 110 * u, { y: K.H * 1.2, area: K.H * (0.3 + u), out: W * 0.7 * u, up: 2, life: 2, col: [1, 1.25, 1.7] }); if (i % 3 === 0) K.fx(FX.sigil, { y: 0.05, r: K.H * (1.4 + 2.4 * u), life: 1.3, under: true, power: 0.6 + 0.6 * u }); }); },
  cuts: [[0, shot(1.5, 0.12, -0.06, 0.26, 0, -0.44), true], [0.3, shot(0.78, 0.04, -0.12, 0.2, 0.06, -0.6), true], [0.74, shot(1.1, 0.1, -0.03, 0, -0.04, -0.5), true]],
};
/** 9 逆さ。色が抜け、散ったはずの光が、遠くから体へ帰ってくる */
const rewind: Throe = {
  pose: [[0, KNEEL], [0.5, LOOSE], [0.9, HANG], [1, HANG]], quake: [0.05, 0.4], swell: 0.55,
  flow(put, { q, t, k, sub }) { if (q < 1) { put({ r: 3.4 - 2 * q, grow: -5 - 15 * q, spin: -0.2, smoke: 0.5, glow: 0.08 }); for (let i = 0; i < 6; i++) { const a = i * 1.047 + 0.4, p = 1 - ((q * 2.4 + i * 0.37) % 1), d = 0.4 + 5 * p; put({ x: C(a) * d, y: 1.1 + S(a) * d * 0.6, r: 0.4, vx: -C(a) * 2.4, vy: -S(a) * 1.6, glow: 1.5 * (1 - p) + 0.4, col: sub }); } } else spokes(put, 8, -t, 3.4, { r: 0.6, glow: 2.4 * k, grow: 12 }); },
  draw(K, G, W) { K.grey(1, G * 0.96); K.pull(0, 0, 160, -16, G); beats(K, G, 11, (i, u) => { K.spray(4, 160, { y: K.H, area: W * 2.4, life: 1.5, col: K.sub }); if (i % 2 === 0) K.fx(FX.twin, { asp: -1.5, x: (i % 4 ? 1 : -1) * K.H * (3 - 2.6 * u), y: K.H, z: 0.3, r: K.H, life: 0.9, vx: (i % 4 ? -1 : 1) * K.H * 1.6, dark: 0.9 }); }); },
  cuts: [[0, shot(1.3, 0.5, 0.3, 0.1, 0.03, -0.28), true], [0.44, shot(0.8, 0.12, 0, 0.1, -0.06, -0.52), true], [0.82, shot(0.56, 0.2, 0.02, 0, 0, -0.66), false]],
};
/** 10 螺旋。二すじの流れが、体のまわりを巻きながら空へ昇る */
const helix: Throe = {
  pose: [[0, PLANT], [0.3, AWAKE], [0.6, ARCH], [1, HANG]], quake: [0.06, 0.8], swell: 0.85,
  flow(put, { q, t, k, col, sub }) { const u = Math.min(1, q); for (let i = 0; i < 10; i++) { const s = i % 2 ? PI : 0, h = Math.floor(i / 2), a = t * (3 + 6 * u) + h * 0.9 + s, d = 0.6 + 0.35 * u + h * 0.08; put({ x: C(a) * d, y: 0.3 + h * 0.62, r: 0.3 + 0.16 * u, vx: -S(a) * 1.9, vy: 0.5 + 1.9 * u, glow: (0.7 + 1.5 * u) * k, smoke: 0.12, col: s ? sub : col }); } if (q > 1) put({ y: 3, r: 1.6, grow: 24, glow: 1.6 }); },
  draw(K, G, W) { beats(K, G, 14, (i, u) => { K.fx(FX.ring, { y: K.H * (0.15 + ((i * 0.31) % 2.4)), r: K.H * (1.2 + 1.2 * u), life: 0.5, tilt: 0.28 * (i % 2 ? 1 : -1), power: 0.6 + 0.6 * u }); K.spray(3, 40 + 90 * u, { x: C(i * 1.3) * K.H, y: 0.3, area: 0.4, up: 7 + 8 * u, life: 2 }); }, 1.3); K.wait(G * 0.6, () => K.fx(FX.sigil, { y: 0.05, r: W * 0.6, life: G * 0.5, under: true })); },
  cuts: [[0, shot(0.9, 0.7, 0.44, 0, 0.08, -0.26), true], [0.4, shot(1.1, 0.06, -0.08, 0, -0.05, -0.54), true], [0.8, shot(1.45, 0.05, -0.12, 0, 0.04, -0.56), false]],
};
/** 11 無音。真っ暗な中に灯だけが残る。しずくが二つ落ちて、そのあと、全部がいちどに来る */
const hush: Throe = {
  pose: [[0, LOOSE], [0.6, LOOSE], [0.88, CURL], [1, ARCH]], quake: [0, 0], swell: 1,
  flow(put, { q, t, k, col, sub }) { if (q < 1) { put({ r: 0.4, glow: 0.12 + 0.5 * clamp01((q - 0.84) * 6), smoke: 0.05 }); return; } const e = Math.exp(-(q - 1) * 2); put({ r: 1.8, grow: 60 * e * k, glow: 3 * e, heat: 1 }); spokes(put, 9, t * 1.4, 4.4 * e + 0.4, { r: 0.8, glow: 2.8 * e, col: S(t * 5) > 0 ? col : sub }); },
  draw(K, G) { K.dim(1, G); K.grey(1, G); for (const [b, r] of [[0.28, 1.6], [0.6, 3]]) K.wait(G * b, () => { K.fx(FX.ring, { y: 0.05, r: K.H * r, life: 1.3, under: true, power: 0.9 }); K.fx(FX.spark, { y: 0.1, r: K.H * 0.4, life: 0.2 }); K.shake(0.16); }); },
  cuts: [[0, shot(1.7, 0.3, 0.12, 0, 0, -0.3), true], [0.56, shot(0.9, 0.16, 0, 0, 0, -0.5), false], [0.86, shot(0.44, 0.26, 0.04, 0, 0, -0.84), true]],
};
/** 12 断つ。空に縦の傷が入り、傷の両側へ、向こう側のものが流れ出す */
const sever: Throe = {
  pose: [[0, RAISE], [0.36, RAISE], [0.42, PLANT, 'cut'], [0.85, PLANT], [1, ARCH]], quake: [0.1, 0.9], swell: 0.8,
  flow(put, { q, t, k, col, sub }) { if (q < 0.42) { put({ y: 2, r: 0.5, vy: 0.8, glow: q * 2 }); return; } const u = clamp01((q - 0.42) / 0.5); for (let i = 0; i < 6; i++) for (const s of [-1, 1]) put({ x: s * 0.2, y: 0.2 + i * 0.85, r: 0.45, vx: s * (1.4 + 2.6 * u) * (0.8 + 0.2 * S(t * 7 + i)), vy: 0.1, glow: (0.8 + 1.4 * u) * k, smoke: 0.2, grow: 3, col: s > 0 ? col : sub }); },
  draw(K, G, W) { K.wait(G * 0.41, () => { K.ink(1); K.stop(0.16); K.shake(1.5); K.split(PI / 2, 0.05, 0.8); K.fx(FX.cut, { x: 0, y: K.H * 8, z: 0.2, to: [0, 0, 0.2], r: K.H * 1.2, life: 1.8, dark: 0.7, power: 1.4 }); K.fx(FX.crack, { r: W * 0.8, life: 3, under: true, dark: 1 }); }); beats(K, G, 8, (i, u) => { for (const s of [-1, 1]) K.spray(1, 60 + 90 * u, { y: K.H * K.rnd(0.3, 3.4), vx: s * (6 + 12 * u), area: 0.4, spread: 2, life: 1.3 }); if (i % 2) K.fx(FX.rays, { y: K.H * 1.6, z: 0.5, r: K.H * (2 + 2 * u), tilt: PI / 2, life: 0.4, power: 0.6, dark: 0 }); }, 1, 0.46); },
  cuts: [[0, shot(0.7, 0.05, -0.1, 0.1, 0.04, -0.62), true], [0.4, shot(1.5, 0.12, -0.05, 0, 0, -0.46), true], [0.8, shot(0.84, 0.1, -0.03, 0, -0.06, -0.52), true]],
};
/** 13 鐘。剣を石に突くたび、地面が鳴って、流れの輪が地を這っていく */
const TOLLS = [0.12, 0.4, 0.64, 0.82, 0.94];
const toll: Throe = {
  pose: [...TOLLS.flatMap((b, i): Throe['pose'] => [[Math.max(0, b - 0.07), { ...PLANT, hR: [0, 0.2, 0.26], hL: [0.03, 0.15, 0.25] }], [b, { ...PLANT, hip: [0, -0.14 - i * 0.015, 0.02] }, 'cut']]), [1, PLANT]], quake: [0.04, 0.3], swell: 0.7,
  flow(put, { q, k, sub }) { let e = 0, d = 0; for (const b of TOLLS) if (q >= b) { e = Math.exp(-(q - b) * 8); d = (q - b) * 14; } if (q > 1) { e = 1.4 * Math.exp(-(q - 1) * 3); d = (q - 1) * 7; } for (const s of [-1, 1]) for (let i = 0; i < 4; i++) put({ x: s * (0.4 + d * (1 - i * 0.16)), y: 0.15 + i * 0.28, r: 0.55, vx: s * 3 * e, vy: 0.9 * e, glow: 2.2 * e * k, smoke: 0.7 * e, spin: s * 0.05, col: i % 2 ? sub : undefined }); put({ y: 1.2, r: 0.7, vy: 1.4 * e, glow: 1.4 * e }); },
  draw(K, G, W) { TOLLS.forEach((b, i) => K.wait(G * b, () => { const u = i / 4; K.shake(0.8 + u * 0.8); K.stop(0.05); K.fx(FX.crack, { r: W * (0.4 + 0.5 * u), life: 3, under: true, dark: 1, seed: i % 3 }); for (let j = 0; j < 3; j++) K.fx(FX.ring, { y: 0.06 + j * 0.3, r: W * (0.9 + 0.8 * u) * (1 - j * 0.14), life: 0.9, delay: j * 0.07, power: 1 - j * 0.2 }); K.fx(FX.sigil, { y: 0.05, r: K.H * (1.2 + 2 * u), life: 1, under: true, power: 0.8 + u * 0.5 }); K.spray(3, 120 + 90 * i, { y: 0.2, area: W * 0.5, up: 7 + 5 * u, life: 1.8 }); K.hit(0, 0, W * (0.8 + u), { lift: 8, push: 4 }); })); },
  cuts: [[0, shot(0.7, 0.07, -0.03, 0.12, 0, -0.42), true], [0.38, shot(1.3, 0.7, 0.42, 0, 0.05, -0.22), true], [0.8, shot(0.6, 0.12, 0.02, 0.04, -0.06, -0.5), true]],
};
/** 14 星巡り。体が宙に浮き、光のかたまりがまわりを巡って、ひとつずつ胸へ落ちる */
const orbit: Throe = {
  pose: [[0, AWAKE], [0.25, HANG], [1, { ...HANG, chestR: [-0.5, 0, 0] }]], quake: [0.02, 0.6], swell: 0.75,
  flow(put, { q, t, k, col, sub }) { const u = Math.min(1, q); for (let i = 0; i < 7; i++) { const left = clamp01((0.4 + i * 0.085 + 0.12 - q) / 0.12), a = t * (1.6 + i * 0.13) + i * 0.9, d = (1.1 + i * 0.24) * left, near = q < 1 ? 1 : 0; put({ x: C(a) * d, y: 1.4 + S(a) * d * 0.4, r: 0.26 + 0.1 * (i % 3), vx: -S(a) * 1.5 * left, vy: C(a) * 0.7 * left, glow: 2.2 * near * (0.4 + 0.6 * left) * k, col: i % 2 ? sub : col }); } put({ y: 1.4, r: 0.5 + u * 0.4, glow: 0.3 + 2 * clamp01((q - 0.45) * 1.8), grow: q > 1 ? 40 * Math.exp(-(q - 1) * 3) : 0 }); if (q > 1) spokes(put, 6, t * 2, 3, { r: 0.6, glow: 1.6 }); },
  draw(K, G) { K.float(G); beats(K, G, 9, (i, u) => { K.fx(FX.ring, { y: K.H * 1.4, r: K.H * (2.6 - u), life: 0.9, tilt: 0.22 + 0.3 * S(i), power: 0.5 + 0.4 * u }); K.spray(3, 50, { y: K.H * 1.4, area: K.H * 2.2, up: 0.6, life: 2.4 }); }); for (let i = 0; i < 7; i++) K.wait(G * (0.5 + i * 0.075), () => { K.fx(FX.spark, { y: K.H * 1.35, r: K.H * (0.9 + i * 0.16), life: 0.28, roll: i }); K.light(0, 0, K.H * 5, 1 + i * 0.25, 0.3); K.shake(0.25 + i * 0.09); }); },
  cuts: [[0, shot(1.1, 0.34, 0.12, 0, 0, -0.36), true], [0.4, shot(0.8, 0.08, -0.06, 0, 0.05, -0.5), true], [0.84, shot(0.56, 0.2, 0, 0, -0.04, -0.66), false]],
};

const THROES: Throe[] = [brim, geyser, maw, pulse, wings, ink, fissure, moonfall, rewind, helix, hush, sever, toll, orbit];
/** 姿がはじめて変わる転生の溜め方。段ごとに決まっている */
const FIRST = [brim, pulse, fissure, rewind, toll, wings, maw, moonfall, helix, hush];
/** この場面の溜め方。続けて同じものにならないように、直前のいくつかは避ける */
let past: Throe[] = [];
export const throeOf = (layer: number, night: number, first: boolean): Throe => {
  let i = (night * 5 + Math.floor(night / THROES.length)) % THROES.length; while (!first && past.includes(THROES[i])) i = (i + 3) % THROES.length;
  const t = first ? FIRST[layer] ?? brim : THROES[i]; past = [t, ...past].slice(0, 6); return t;
};
export const throeIndex = (t: Throe) => THROES.indexOf(t);
export const throeAt = (i: number): Throe => THROES[i % THROES.length];
/** 溜めの間の体の動き。終わりに近いほど、体が細かく震える */
export const throePose = (t: Throe, form: number): ((u: number) => Pose) => {
  const f = track(t.pose, gait(0.6, form, 0));
  return (u) => { const p = f(Math.min(1, u)), k = smooth((u - 0.2) / 0.8) * 0.03; return { ...p, chestR: [p.chestR[0] + S(u * 260) * k, p.chestR[1] + S(u * 311) * k, p.chestR[2]], headR: [p.headR[0] + S(u * 287) * k, p.headR[1], p.headR[2] + S(u * 233) * k] }; };
};

/** 弾け方。姿が変わる瞬間に、どう終わるか */
export const BURSTS: ((K: Kit, W: number, k: number) => void)[] = [
  (K, W, k) => { K.fx(FX.blast, { y: K.H, r: K.H * 2.2, life: 0.7, power: k }); for (let i = 0; i < 3; i++) K.fx(FX.ring, { y: 0.1 + i * K.H * 0.5, r: W * (2.6 - i * 0.5), life: 1.1, delay: i * 0.08, power: 1.3 }); K.spray(1, 420, { y: 1, out: W * 1.8, up: 10, life: 1.3 }); },
  (K, W, k) => { for (let i = 0; i < 7; i++) K.wait(i * 0.07, () => { const a = -0.4 + i * 0.62; K.fx(FX.pillar, { x: C(a) * W * 0.8, y: K.H * 3.6, z: 0.8 + Math.abs(S(a)) * W * 0.6, r: K.H * 0.7, asp: 3.6, life: 0.8, power: k }); K.shake(0.7); }); K.fx(FX.pillar, { y: K.H * 4, r: K.H * 1.5, asp: 3, life: 1.2, power: 1.3 }); K.spray(3, 380, { y: 0.3, area: W, up: 14, life: 2.2 }); },
  (K, W) => { for (let i = 0; i < 5; i++) K.wait(i * 0.09, () => K.fx(FX.ring, { y: K.H * 1.1, r: W * (1.2 + i * 0.4), life: 0.9, tilt: PI / 2 - i * 0.36, power: 1.2 })); K.fx(FX.rays, { y: K.H * 1.1, z: 0.6, r: W * 1.6, tilt: PI / 2, life: 1.1, power: 1 }); K.spray(2, 420, { y: K.H, area: K.H, out: W * 1.1, up: 6, life: 3 }); },
  (K, W) => { K.ink(1); K.split(-0.7, 0.045, 0.6); for (const [a, d] of [[0.62, 0], [-0.7, 0.1], [PI / 2, 0.2]]) K.wait(d, () => { K.shake(1); K.fx(FX.cut, { x: -C(a) * W * 1.6, y: K.H - S(a) * W * 1.2, z: 0.2, to: [C(a) * W * 1.6, K.H + S(a) * W * 1.2, 0.2], r: K.H, life: 1, dark: 0.7 }); }); K.spray(1, 380, { y: K.H, out: W * 1.5, up: 12, life: 1.2 }); },
  (K, W) => { K.float(1.6); K.fx(FX.sigil, { y: 0.05, r: W * 1.1, life: 2.2, under: true, power: 1.3 }); K.fx(FX.crack, { r: W, life: 2.6, under: true }); for (let i = 0; i < 6; i++) K.wait(i * 0.12, () => K.spray(3, 170, { y: 0.2, area: W * 1.5, up: 6 + i * 2, life: 2.6 })); K.fx(FX.ring, { y: 0.1, r: W * 3, life: 1.4, power: 1.2 }); },
];
