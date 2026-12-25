/**
 * 夜のあいだにひとりでに増えるもの（data.ts の GAINS）が、画面でどう見えるか。番号は GAINS の並びと同じ。
 * 癖は戦いの合間に出て、血脈は斬り口を変え、識閾はまわりの見え方を変える。強さには関わらない。
 */
import { mixPose, type Pose } from './pose';
import { rnd } from './art';
import { FACE, FX, type Kit, type RGB } from './vfx';
import { FIEND, who } from './figures';
import { smooth } from './moves';
import { steps } from './ways';

/** 番号。ほかのファイルから名指しするものだけ */
export const TONGUE = 3, OBSESS = 4, NARROW = 9, HUM = 10, MUTE = 11, SLEEPLESS = 13, IRON = 14, GROAN = 20, AVERT = 23, BLANK = 24, HORN = 26, THANKS = 27, THREAD = 28, SPARE = 29, WEEP = 31, ROSTER = 35, OFFERING = 36;
/** 構えに入って、しばらく保ち、戻る。a・b は、入る・戻るのにかける割合 */
const hold = (u: number, a = 0.2, b = 0.22) => smooth(u / a) * smooth((1 - u) / b);

/** len 秒。walk は歩く速さ（ふだんの 2.3 が目安）。pose は、いまの歩き方に重ねる構え。crowd は群れの様子（1 = 道をあける） */
export interface Habit { len: number; walk: number; crowd?: number; pose?: (u: number) => Partial<Pose>; turn?: (u: number) => number; draw?: (K: Kit, W: number) => void }
const SHOULDER: Partial<Pose> = { hR: [-0.13, -0.03, 0.05], blade: [-0.06, 0.42, -0.9], hipR: [0, 0, 0], chestR: [-0.06, 0.12, 0], headR: [-0.04, 0, 0], two: 0 }, LOWER: Partial<Pose> = { hR: [-0.18, -0.33, 0.02], blade: [-0.1, -0.72, 0.68], two: 0 };
const PALE: RGB = [0.9, 1, 1.2], SHADE = (K: Kit, x: number, z: number, life: number, vx = 0, r = 1) => K.fx(FX.twin, { asp: 1.5, x: x * K.H, y: K.H * r, z: z * K.H, r: K.H * r, life, vx, dark: 1, power: 0.7 });
const second = (K: Kit, n: number, gap: number, x: number, z: number) => { for (let i = 0; i < n; i++) steps(K, i * gap, x, z, i, 2.4); };
export const HABITS: Record<number, Habit> = {
  0: { len: 3.2, walk: 1.6, pose: () => ({ headR: [0.35, -0.5, 0] }), draw: (K) => second(K, 9, 0.38, 0.1, 0.95) },
  1: { len: 2.4, walk: 0.5, pose: (u) => ({ hR: [-0.06 + Math.sin(u * 18) * 0.12, -0.24, 0.22], hL: [0.02 + Math.sin(u * 18) * 0.12, -0.12, 0.2], blade: [Math.sin(u * 18) * 0.35, -0.9, 0.3], chestR: [0.24, Math.sin(u * 18) * 0.25, 0], two: 1 }), draw: (K) => { for (let i = 0; i < 5; i++) K.wait(0.4 + i * 0.36, () => K.fx(FX.dust, { x: K.H * 0.7, y: K.H * 0.15, z: -0.1, r: K.H * 0.6, asp: 0.4, life: 0.8, vx: K.H * 1.6, col: [0.07, 0.07, 0.08], dark: 0.8, grow: 0.9 })); } },
  2: { len: 3.4, walk: 1.7, pose: () => SHOULDER },
  3: { len: 1.8, walk: 0.3, pose: (u) => ({ ...LOWER, hL: [0.1, -0.02 + Math.sin(u * 40) * 0.03, 0.3], headR: [-0.1, 0, 0] }), draw: (K, W) => K.wait(0.7, () => { K.still(1.1); K.fx(FX.ring, { y: K.H, r: W * 1.8, life: 1.3, power: 0.45 }); }) },
  5: { len: 1.5, walk: 0, pose: () => ({ ...LOWER, chestR: [0.46, 0, 0], hipR: [0.2, 0, 0], headR: [0.4, 0, 0], hL: [-0.02, -0.12, 0.2] }) },
  6: { len: 1.5, walk: 0.4, pose: () => ({ hR: [-0.34, -0.02, 0.1], hL: [0.34, 0, 0.02], blade: [-0.75, 0.5, 0.2], chestR: [-0.16, 0, 0], two: 0 }), turn: (u) => 6.2832 * smooth((u - 0.12) / 0.5), draw: (K) => K.wait(0.35, () => { K.fx(FX.ring, { y: K.H * 0.7, r: K.H * 2.2, life: 0.6, tilt: 0.3, power: 0.6 }); K.spray(1, 40, { y: K.H * 0.6, out: K.H * 4, up: 3, life: 0.8 }); }) },
  8: { len: 3, walk: 0, crowd: 1, pose: () => ({ ...LOWER, headR: [0.05, 0.3, 0] }), turn: (u) => 2.75 * smooth(u / 0.24) * smooth((1 - u) / 0.2) },
  9: { len: 6, walk: 1.1, pose: () => ({ ...LOWER, headR: [0.1, 0, 0] }), draw: (K) => K.dim(0.72, 5) },
  10: { len: 5, walk: 1.9, pose: (u) => ({ ...SHOULDER, headR: [-0.06, 0, Math.sin(u * 26) * 0.12] }) },
  11: { len: 2, walk: 1, pose: () => ({ ...LOWER, hL: [0.02, 0.17, 0.15], headR: [0.2, 0, 0] }) },
  12: { len: 2.2, walk: 0.5, pose: (u) => ({ ...LOWER, hL: [0.12, -0.02 + Math.sin(u * 30) * 0.02, 0.28], headR: [0.3, 0, 0] }) },
  13: { len: 3.4, walk: 0.4, pose: () => ({ ...LOWER, hL: [0.03, 0.2, 0.14], headR: [0.42, 0, 0], chestR: [0.14, 0, 0] }) },
  15: { len: 4.2, walk: 1.2, pose: () => ({ hL: [0.12, -0.3, 0.16], headR: [0.28, -0.1, 0], chestR: [0.14, 0.1, 0], two: 0 }) },
  // 足もとから、耳のある影が先に伸びて、向きを変える
  16: { len: 2.6, walk: 0.2, pose: (u) => ({ ...LOWER, headR: u > 0.45 ? [-0.1, 0.35, 0.14] : [0, 0, 0] }), draw: (K) => { for (const [x, d] of [[0.9, 0], [1.35, 0.7]]) K.fx(FX.shade, { x: K.H * x, y: K.H * 0.9, z: 0.6 * K.H, r: K.H * 1.15, life: 1.7, delay: d, dark: 1, power: 0.3, col: [0.16, 0.18, 0.26] }); } },
  17: { len: 2.4, walk: 0, pose: () => ({ ...LOWER, hL: [0.02, -0.02, 0.24], headR: [0.4, 0, 0] }), draw: (K) => K.wait(0.6, () => { K.still(1.5); K.grey(0.8, 1.5); }) },
  18: { len: 5, walk: 1.5, draw: (K) => { for (let i = 0; i < 12; i++) steps(K, i * 0.38, -1.25, 0, i, 1.8); K.wait(0.8, () => SHADE(K, -1.7, 0.1, 3.6)); } },
  19: { len: 2, walk: 0.3, pose: () => ({ ...LOWER, headR: [-0.3, 0, 0] }), draw: (K, W) => K.fx(FX.ring, { x: W * 0.5, y: K.H * 3, z: W * 0.6, r: W, life: 1.8, power: 0.4 }) },
  20: { len: 2.6, walk: 0.4, crowd: 1, pose: () => ({ ...LOWER, headR: [0.05, 0.3, 0.2] }) },
  21: { len: 2, walk: 0.8, pose: () => ({ ...LOWER, hL: [0.02, 0.02, 0.24], headR: [0.34, 0, 0] }) },
  22: { len: 3, walk: 0.5, pose: () => ({ ...LOWER, headR: [-0.24, 0.2, 0] }), draw: (K, W) => K.fx(FX.figure, { x: W * 3.4, y: K.H * 3.5, z: W * 4.4, r: K.H * 3.7, seed: FIEND.giant, life: 5, dark: 1, col: [0.2, 0.25, 0.36], power: 0.5 }) },
  23: { len: 3, walk: 0.3, pose: () => ({ ...LOWER, headR: [0.5, 0, 0], chestR: [0.18, 0, 0] }) },
  24: { len: 2.4, walk: 0.6, crowd: 1, pose: () => ({ ...LOWER, headR: [0, 0.25, 0] }) },
  25: { len: 2.4, walk: 0.6, pose: () => ({ ...LOWER, hL: [0.02, -0.06, 0.26], headR: [0.4, 0, 0] }), draw: (K) => { for (let i = 0; i < 5; i++) K.wait(0.5 + i * 0.3, () => K.fx(FX.dust, { x: K.H * rnd(i) * 0.5, y: 0.04, z: -0.1, r: K.H * 0.25, asp: 0.2, life: 2, col: [0, 0, 0], dark: 1, under: true })); } },
  26: { len: 3.6, walk: 0, crowd: 1, pose: (u) => (u < 0.36 ? { ...LOWER, hip: [0, -0.2, 0.02], hipR: [0.5, 0, 0], chestR: [0.3, 0, 0], hL: [0.1, -0.36, 0.34] } : { ...LOWER, hL: [0.08, -0.02, 0.36], chestR: [0.12, 0, 0], headR: [0.12, 0, 0] }), draw: (K) => who(K, FIEND.imp, 1.35, 0, 0.85, { life: 3.8 }) },
  28: { len: 2.6, walk: 0.5, pose: () => ({ ...LOWER, headR: [0.2, 0.5, 0] }) },
  29: { len: 7, walk: 1.2, crowd: 3, pose: () => ({ ...LOWER, headR: [0.16, 0, 0] }) },
  30: { len: 2.6, walk: 0.8, pose: () => ({ ...LOWER, headR: [0.36, 0, 0], hL: [0.14, -0.28, 0.02] }), draw: (K) => K.light(-K.H, 0, K.H * 3, 1.2, 2.4, [1.6, 1.1, 0.6]) },
  31: { len: 4.4, walk: 0, crowd: 2, pose: () => ({ ...LOWER, hip: [0, -0.22, 0], hipR: [0.2, 0, 0], chestR: [0.2, 0, 0], headR: [0.44, 0, 0], hL: [0.14, -0.3, 0.2], fR: [-0.05, 0.02, -0.26], fL: [0.05, 0, 0.16] }) },
  32: { len: 3.6, walk: 0.6, pose: () => LOWER, draw: (K) => { for (const [x, d] of [[0.75, 0], [1.75, 0.5]]) K.fx(FX.twin, { asp: 1.5, x: K.H * x, y: K.H * 1.7, z: K.H * 1.5, r: K.H * 1.7, life: 3.2, dark: 1, power: 0.35, delay: d }); } },
  33: { len: 5, walk: 1.2, draw: (K) => { second(K, 12, 0.4, 0, 0.8); K.wait(0.3, () => SHADE(K, 0, 0.8, 4.2, 0, 0.96)); } },
  34: { len: 2.6, walk: 0.4, pose: () => ({ hR: [-0.02, -0.1, 0.26], hL: [0.05, -0.16, 0.25], blade: [0, 1, 0.08], headR: [0.12, 0, 0], two: 1 }), draw: (K) => K.wait(0.5, () => K.fx(FX.cut, { x: K.H * 0.3, y: K.H * 2.6, to: [K.H * 0.3, K.H * 0.8, 0], r: K.H * 0.14, life: 1, power: 0.7 })) },
  35: { len: 3, walk: 0.5, pose: () => ({ ...LOWER, headR: [-0.3, 0, 0] }) },
  36: { len: 2, walk: 0.8, pose: () => ({ ...LOWER, headR: [0, -0.7, 0] }) },
  37: { len: 2.6, walk: 0, crowd: 2, pose: () => ({ ...LOWER, hL: [-0.02, 0.0, 0.17], headR: [0.34, 0, 0] }) },
};
export const habitPose = (h: Habit, u: number, base: Pose): Pose => { const p = h.pose ? mixPose(base, { ...base, ...h.pose(u) }, hold(u)) : base; return { ...p, turn: h.turn ? h.turn(u) : 0 }; };

/** 一振りごとに付くもの。鐘の舌・執念・鉄と天の血脈 */
export const adornSwing = (K: Kit, own: number, n: number, r: number, bell: () => void) => {
  const x = Math.cos(FACE) * r * 0.6, z = Math.sin(FACE) * r * 0.6;
  if (own > TONGUE && n % 26 === 25) { bell(); K.still(0.5); K.fx(FX.ring, { y: K.H, r: r * 1.6, life: 1, power: 0.45 }); }
  if (own > OBSESS && n % 7 === 6) for (let i = 0; i < 3; i++) K.wait(0.1 + i * 0.09, () => { const a = 0.5 + i * 0.07, l = r * (0.4 + i * 0.14); K.fx(FX.cut, { x: x - Math.cos(a) * l, y: K.H + Math.sin(a) * l * 0.5, z, to: [x + Math.cos(a) * l, K.H - Math.sin(a) * l * 0.5, z], r: K.H * (0.12 + i * 0.07), life: 0.6 }); K.hit(x, z, r * (0.3 + i * 0.1), { lift: 4, push: 3 }); });
  if (own > IRON && n % 3 === 1) { const a = K.rnd(-0.5, 0.5), l = r * 0.95; K.fx(FX.cut, { x: x - Math.cos(a) * l, y: K.H * 0.8 - Math.sin(a) * l * 0.35, z, to: [x + Math.cos(a) * l, K.H * 0.8 + Math.sin(a) * l * 0.35, z], r: K.H * 0.16, life: 1.7, col: [2.2, 0.18, 0.08], dark: 0.7 }); }
  if (own > THANKS && n % 5 === 2) K.wait(0.3, () => { const X = x * K.rnd(0.7, 1.7), Z = z * K.rnd(0.6, 1.8); who(K, [FIEND.imp, FIEND.goat, FIEND.gargoyle][n % 3], X / K.H, Z / K.H, 0.85, { life: 1.9, vy: K.H * 0.9, col: PALE, power: 1.4, y: 0.01 }); K.spray(3, 34, { x: X, y: K.H * 0.4, z: Z, area: K.H * 0.5, up: 3, life: 1.8, col: [1.4, 1.35, 1.1] }); });
};

/** 主人公の絵に渡す値 */
export interface Quirk { /** いま出ている癖と、その進み（0〜1）。無ければ -1 */ i: number; u: number }
export const NONE: Quirk = { i: -1, u: 0 };
/** 癖が出ている間の、灯の様子。k は明るさ、dx・dy は、灯の場所からのずれ */
export const lampMood = (q: Quirk, time: number): { k: number; dx: number; dy: number } => {
  const h = hold(q.u), n = q.i; if (n === NARROW) return { k: 1 - 0.8 * h, dx: 0, dy: 0 }; if (n === SLEEPLESS) return { k: 1 + h * (0.5 + 0.6 * Math.sin(time * 19) * Math.sin(time * 7)), dx: 0, dy: 0 }; if (n === AVERT) return { k: 1 - 0.45 * h, dx: -26 * h, dy: 9 * h }; if (n === SPARE) return { k: 1 + h * 0.5 * Math.sin(time * 13) * Math.sin(time * 5.3), dx: 7 * h * Math.sin(time * 9), dy: 0 }; if (n === WEEP) return { k: 1 - 0.4 * h, dx: 0, dy: 16 * h }; return { k: 1, dx: 0, dy: 0 };
};
