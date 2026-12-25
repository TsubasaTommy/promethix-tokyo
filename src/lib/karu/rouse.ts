/**
 * 死と目覚めの、体の動きと光。冒頭: 倒れる（FALLEN）→ 目を覚ます（WOKEN）。最初の夜の終わり: 倒れる → 起き上がって斬る（RISEN）→ 気が弾ける（burst）。
 * 時計・カメラ・相手の動きは scene.ts、暗くなった画面に出す絵と言葉は awake.ts が持つ。
 */
import { DECAL } from './decal';
import type { Pose } from './pose';
import type { Cut } from './shots';
import { shot as s } from './shots';
import { FX, type Kit, type RGB } from './vfx';
import { AWAKE, KNEEL, LOOSE } from './ways';

const C = Math.cos, S = Math.sin, TAU = Math.PI * 2;
/** 相手の光 / 呪いの光 / 炎の形をした闇 */
const FOE: RGB = [2.2, 0.16, 0.06], RAGE: RGB = [1.7, 0.06, 0.05], VOID: RGB = [0.07, 0.001, 0.004];
/** 従えた魂の光 */
const SOUL: RGB = [0.22, 0.66, 2.3];

/** 敗れる場面の秒。受ける → 折られる → 膝をつく → 斬り伏せられる → 倒れたまま、色が抜ける */
export const FALLEN = { hit: 0.75, broke: 2, raise: 3.3, blow: 4.75, down: 5.05, dark: 8.4 };
/** 起き上がる場面の秒。呪いが集まる → 立つ → 目が開く → 溜める → 斬る → 割れる → 静まる → 手を見る */
export const RISEN = { stand: 3, eye: 4.1, gather: 4.9, slash: 6.5, split: 7.62, drop: 9.4, still: 11, hand: 13.4, end: 18.6 };
/** 目を覚ます場面の秒。横たわったまま魂が集まる → 膝をつく → 立つ → 手を見る */
export const WOKEN = { kneel: 3, stand: 4.7, hand: 6.6, end: 10.6 };
/** 1体だけが来る場面の秒。歩いてくる → 顔を上げる → 目が光る → 弾ける → 群れがなだれ込む */
export const HUNT = { look: 3.4, glare: 5, burst: 6.7, flood: 9.4, end: 10.6 };

/** 倒れた体。力が抜けて、剣だけを握っている */
export const LIMP: Partial<Pose> = { ...LOOSE, headR: [0.6, 0, 0], chestR: [0.2, 0, 0], hR: [-0.1, -0.26, 0.12], hL: [0.14, -0.28, 0.1] };
/** 糸で吊られたように立つ */
export const HUNG: Partial<Pose> = { ...LOOSE, hip: [0, -0.03, 0], chestR: [0.36, 0, 0], headR: [0.85, 0, 0], hR: [-0.15, -0.32, 0.06], hL: [0.16, -0.32, 0.06] };
/** 自分の手を見る */
export const HAND: Partial<Pose> = { headR: [0.5, 0.1, 0], chestR: [0.06, 0, 0], hL: [0.06, 0.02, 0.36], hR: [-0.18, -0.3, 0.02], blade: [-0.2, -0.7, -0.6], two: 0 };
export { AWAKE, KNEEL };

const cuts = (all: number, l: [number, ReturnType<typeof s>, boolean][]): Cut[] => l.map(([t, v, snap]) => [t / all, v, snap]);
export const FALLEN_CUTS = cuts(FALLEN.dark, [
  [0, s(1.06, 0.12, -0.04, 0.34, 0.03, -0.48), true], [FALLEN.hit, s(0.86, 0.1, -0.05, 0.28, -0.08, -0.52), true], [FALLEN.broke, s(0.62, 0.12, -0.02, 0.16, 0.12, -0.6), true], [FALLEN.broke + 0.35, s(0.78, 0.08, -0.06, 0.2, 0.05, -0.56), false],
  [FALLEN.raise, s(1.5, 0.05, -0.12, 0.34, -0.03, -0.62), true], [FALLEN.blow, s(1.2, 0.3, 0.1, 0.24, 0.1, -0.36), true], [FALLEN.down + 0.7, s(0.62, 0.42, 0.24, 0.06, 0.1, -0.34), true], [FALLEN.down + 0.8, s(0.46, 0.5, 0.3, 0, 0.2, -0.3), false],
]);
export const RISEN_CUTS = cuts(RISEN.end, [
  [0, s(0.62, 0.1, 0, 0.1, -0.06, -0.56), true], [0.05, s(0.8, 0.1, -0.02, 0.16, 0.05, -0.54), false], [RISEN.stand - 0.5, s(1.06, 0.06, -0.08, 0.2, -0.04, -0.6), true], [RISEN.eye, s(0.42, 0.2, 0, 0.1, 0.05, -2.2), true],
  [RISEN.gather, s(0.86, 0.09, -0.04, 0.18, 0.1, -0.5), true], [RISEN.gather + 0.75, s(0.66, 0.12, 0, 0.12, -0.12, -0.72), false], [RISEN.slash, s(1.3, 0.14, 0, 0.38, -0.04, -0.46), true], [RISEN.split, s(1.16, 0.1, -0.04, 0.36, 0.08, -0.48), true],
  [RISEN.drop, s(1.5, 0.2, 0.03, 0.34, 0, -0.42), false], [RISEN.still, s(2.1, 0.3, 0.08, 0.08, 0, -0.3), true], [RISEN.hand - 0.3, s(0.62, 0.2, 0.03, 0.14, 0.03, -1.15), true], [RISEN.hand, s(0.52, 0.2, 0.03, 0.12, 0, -1.62), false],
]);
export const WOKEN_CUTS = cuts(WOKEN.end, [
  [0, s(0.5, 0.46, 0.27, 0.04, 0.06, -0.32), true], [0.1, s(0.7, 0.3, 0.12, 0.08, 0, -0.42), false], [WOKEN.kneel, s(0.62, 0.12, -0.02, 0.12, -0.05, -0.62), true], [WOKEN.kneel + 0.1, s(0.74, 0.1, -0.03, 0.14, 0, -0.58), false], [WOKEN.stand + 0.5, s(1.3, 0.14, 0, 0.12, 0, -0.44), false],
  [WOKEN.hand - 0.1, s(0.62, 0.2, 0.03, 0.14, 0.03, -1.15), true], [WOKEN.hand + 0.2, s(0.52, 0.2, 0.03, 0.12, 0, -1.62), false],
]);
export const HUNT_CUTS = cuts(HUNT.end, [
  [0, s(1.7, 0.1, -0.03, 0.42, 0, -0.5), true], [0.1, s(1.45, 0.1, -0.03, 0.4, 0, -0.5), false], [HUNT.look, s(0.76, 0.13, -0.02, 0.26, -0.04, -0.84), true], [HUNT.glare, s(0.42, 0.2, 0, 0.1, 0.06, -2.25), true], [HUNT.glare + 0.1, s(0.3, 0.2, 0, 0.06, 0.1, -3.3), false],
  [HUNT.burst, s(1.3, 0.05, -0.1, 0.1, -0.05, -0.62), true], [HUNT.burst + 0.5, s(1.6, 0.1, -0.04, 0.14, 0, -0.5), false], [HUNT.flood, s(1.05, 0.2, 0.05, 0.3, 0, -0.42), false],
]);

/** 相手の一撃。x は相手の場所、big は最後の一撃 */
export const blow = (K: Kit, x: number, size: number, big: boolean) => {
  const X = K.as({ col: FOE }), H = K.H; K.ink(1); K.stop(big ? 0.34 : 0.16); K.shake(big ? 2.4 : 1.5); K.warp(0, H, 0, 1.3, big ? 2.4 : 1.5, 0.7); K.split(big ? -0.9 : 0.4, big ? 0.07 : 0.03, 0.6);
  X.fx(FX.slash, { x: x * 0.35, y: H, z: 0.3, r: size * (big ? 1.1 : 0.75), yaw: Math.PI + 0.3, tilt: big ? 1.1 : 0.5, life: 0.5, dark: 0.9, power: 1.4 }); X.fx(FX.spark, { x: H * 0.4, y: H, r: H * (big ? 4 : 2.6), life: 0.35 }); X.fx(FX.ring, { y: 0.08, r: H * (big ? 9 : 5), life: 0.8, power: 1.3 });
  K.fx(FX.crack, { r: H * (big ? 4.4 : 2.4), life: big ? 7 : 3, under: true, seed: big ? 1 : 2, dark: 1, power: big ? 0.5 : 0.8 }); K.spray(1, big ? 260 : 120, { y: H, vx: -8, up: 7, out: 5, life: 1, col: [2, 1.4, 0.7] });
  if (big) { X.fx(FX.cut, { x: size, y: size * 1.3, z: 0.2, to: [-H * 2, 0, 0], r: H * 1.3, life: 0.9, power: 1.6, dark: 0.7 }); X.light(0, 0, H * 8, 3, 0.8); for (let i = 0; i < 12; i++) { const a = K.rnd(0, TAU); K.fx(FX.dust, { x: C(a) * H, y: 0.3, z: S(a) * H * 0.6, r: H * 0.9, asp: 0.6, life: 2.4, vx: C(a) * H, col: [0.05, 0.05, 0.06], dark: 1, grow: 0.6 }); } }
};
/** 剣が折れて、かけらが飛ぶ */
export const shatter = (K: Kit) => { const H = K.H; for (let i = 0; i < 12; i++) K.fx(FX.art, { x: H * 0.5, y: H * 1.1, z: 0.1, r: H * K.rnd(0.06, 0.16), seed: DECAL.rock, roll: K.rnd(0, 6), vx: K.rnd(-7, 3), vy: K.rnd(3, 9), life: 1.2, dark: 1, col: [1.1, 1.1, 1.2] }); K.spray(1, 200, { x: H * 0.5, y: H * 1.1, out: 7, up: 7, life: 0.9, col: [2.2, 1.9, 1.4] }); };

/** 呪いの粒が集まり、体を包んで吊り上げる。sec は包んでいる秒 */
export const shroud = (K: Kit, sec: number, rise: number) => {
  const H = K.H, V = K.as({ col: VOID, sub: [0.05, 0.001, 0.004] }), n = Math.round(sec / 0.07); K.dim(0.8, sec);
  for (let i = 0; i < n; i++) K.wait(i * 0.07, () => {
    const u = i / n, lift = H * (0.25 + 0.85 * Math.min(1, (i * 0.07) / rise)), swirl = i * 0.62;
    for (let j = 0; j < 3; j++) { // 外から渦を巻いて集まる闇
      const a = swirl + (j / 3) * TAU, d = H * (4.2 - 2.6 * u); K.fx(FX.dust, { x: C(a) * d, y: lift + S(a * 1.3) * H * 0.7, z: S(a) * d * 0.5, r: H * K.rnd(0.35, 0.7), asp: 0.9, life: 0.7, vx: -C(a + 0.6) * d * 1.5, vy: H * 0.4, vz: -S(a) * d * 0.7, col: [0.008, 0.001, 0.003], dark: 1.9, grow: -0.4 });
      K.fx(FX.dust, { x: C(a + 1) * d * 1.3, y: H * K.rnd(0.1, 2.2), z: -0.2, r: H * K.rnd(0.03, 0.1), asp: 1, life: 0.8, vx: -C(a + 1) * d * 1.7, vy: H * K.rnd(-0.3, 0.8), col: [0, 0, 0], dark: 2 });
    }
    const b = K.rnd(0, TAU), r = H * (0.35 + 0.4 * u); if (i % 2) V.fx(FX.flame, { x: C(b) * H * 0.5, y: lift * 0.5 + r * 1.2, z: S(b) * 0.4, r, asp: 2.4, life: 0.5, seed: K.rnd(0, 9), under: S(b) > 0, dark: 1, power: 0.45 });
    K.spray(4, Math.round(40 + 120 * u), { y: lift, area: H * (4 - 1.8 * u), life: 0.9, col: i % 4 ? [1.5, 0.06, 0.05] : [0.2, 0.62, 2.3] }); K.shake(0.05 + 0.5 * u * u);
    if (i % 6 === 0) K.fx(FX.ring, { y: lift, r: H * (6 - 4 * u), life: 0.5, tilt: S(i) * 0.6, power: 0.4 + 0.7 * u, dark: 0.8, col: RAGE });
    if (i % 3 === 0) K.fx(FX.art, { x: C(b) * H * K.rnd(0.8, 2.6), y: 0.1, z: S(b) * H, r: H * K.rnd(0.05, 0.16), seed: DECAL.rock, roll: K.rnd(0, 6), vy: H * K.rnd(1.2, 3), life: 1.1, dark: 1, col: [0.25, 0.22, 0.24] });
  });
};
/** 青い魂が、地を這って体へ染み込む */
export const seep = (K: Kit, sec: number) => {
  const H = K.H, n = Math.round(sec / 0.1); for (let i = 0; i < n; i++) K.wait(i * 0.1, () => {
    const u = i / n, a = K.rnd(0, TAU), d = H * K.rnd(1.6, 3.6); K.spray(4, Math.round(16 + 40 * Math.sin(Math.PI * u)), { y: H * 0.3, area: H * (3.4 - 1.8 * u), life: 1.3, col: SOUL }); K.fx(FX.dust, { x: C(a) * d, y: H * K.rnd(0.05, 0.5), z: S(a) * d * 0.4, r: H * K.rnd(0.12, 0.3), asp: 0.6, life: 1.2, vx: (-C(a) * d) / 1.2, vz: (-S(a) * d * 0.4) / 1.2, col: [0.04, 0.12, 0.42], dark: 0.4, grow: -0.5 }); if (i % 9 === 0) K.light(0, 0, H * 2.4, 0.5, 0.9, SOUL);
  });
};
/** 目が開いた瞬間 */
export const open = (K: Kit) => { K.ink(0.7); K.stop(0.1); K.shake(0.8); K.warp(0, K.H * 1.9, 0, 0.7, 1.2, 0.5); K.light(0, 0, K.H * 3, 1.4, 0.7, RAGE); };
/** 一閃。駆け抜けて、何も起きない。遅れて、相手が2つになる */
export const sever = (K: Kit, x: number, size: number, wait: number) => {
  const H = K.H, y = size * 0.47, X = K.as({ col: RAGE }), far = x + size * 1.4; K.still(wait); K.grey(1, wait); K.dim(0.85, wait); K.rush(1.2); K.stop(0.1);
  K.fx(FX.cut, { x: -H * 3, y: y - (x + H * 3) * 0.35, z: -0.2, to: [far, y + (far - x) * 0.35, 0], r: H * 1.1, life: 1.25, dark: 1.2, power: 1.6, col: [0.02, 0, 0] }); K.fx(FX.cut, { x: -H * 3, y: y - (x + H * 3) * 0.35, z: -0.3, to: [far, y + (far - x) * 0.35, -0.1], r: H * 0.2, life: 1.3, power: 2, col: [3.4, 0.5, 0.4], dark: 0 });
  K.wait(wait, () => {
    K.ink(1); K.stop(0.4); K.split(0.33, 0.08, 0.9); K.shake(2.3); K.rush(1); X.light(x, 1, size * 3, 3.2, 0.9); K.warp(x, y, 0, 1.6, 2.2, 0.9);
    for (let i = 0; i < 5; i++) X.fx(FX.ring, { x, y, z: 0.5, r: size * (0.8 + i * 0.5), life: 0.9, delay: i * 0.07, tilt: 1.57 - i * 0.2, roll: 0.33, power: 1.4, dark: 0.6 });
    for (let i = 0; i < 7; i++) K.wait(i * 0.1, () => X.spray(1, 150, { x: x + size * K.rnd(-0.4, 0.4), y: y + size * K.rnd(-0.12, 0.12), z: 0.4, area: size * 0.12, vx: 4, out: 7, up: 9, life: 1.3, col: [1.8, 0.2, 0.12] }));
  });
};
/** 斬った相手の魂が、残らず体へ流れ込む。帯になって、ゆっくりと */
export const drink = (K: Kit, x: number, size: number, sec: number, gem = SOUL) => {
  const H = K.H, n = Math.round(sec / 0.09); for (let i = 0; i < n; i++) K.wait(i * 0.09, () => {
    const u = i / n, sy = size * K.rnd(0.15, 0.8), T = 1.1; for (let j = 0; j < 2; j++) K.fx(FX.dust, { x: x + size * K.rnd(-0.3, 0.2), y: sy, z: 0.2, r: H * K.rnd(0.12, 0.3), asp: 0.7, life: T, vx: -x / T, vy: (H * 1.1 - sy) / T, col: gem.map((v) => v * 0.5) as RGB, dark: 0.5, grow: -0.6 });
    K.spray(4, Math.round(90 * (1 - u * 0.5)), { x: 0, y: H * 1.1, area: H * (2.6 - u), life: 1.2, col: gem }); K.spray(3, 26, { x, y: sy, area: size * 0.35, up: 2, vx: -6, life: 1.4, col: gem }); if (i % 8 === 0) K.light(0, 0, H * 3, 0.7, 0.8, gem);
  });
};
/** 邪悪な気が爆発する。黒い柱が立ち、地面が割れ、赤い輪が通りの端まで走る。wide は輪の届く長さ */
export const burst = (K: Kit, wide: number) => {
  const H = K.H, X = K.as({ col: RAGE, sub: [0.9, 0.05, 0.12] }), V = K.as({ col: VOID, sub: [0.05, 0.001, 0.004] }); K.ink(1); K.stop(0.4); K.shake(2.6); K.rush(1.3); K.split(0.8, 0.05, 0.7); K.warp(0, H, 0, 1.8, 2.8, 1.1); K.dim(0.55, 2.4); X.light(0, 0, H * 9, 1.8, 1.6);
  for (let i = 0; i < 4; i++) K.fx(FX.crack, { r: H * (3 + i * 2.2), life: 6, under: true, seed: i, dark: 1, delay: i * 0.05 }); for (let i = 0; i < 8; i++) X.fx(FX.ring, { y: 0.08 + i * H * 0.22, r: wide * (0.6 + i * 0.32), life: 1.1, delay: i * 0.08, power: 1.4, tilt: i * 0.07, dark: 0.8 });
  X.fx(FX.pillar, { y: H * 4, r: H * 1.5, asp: 3.2, life: 1.2, power: 1.5, dark: 1 }); X.fx(FX.rays, { y: H, z: 0.6, r: H * 9, tilt: 1.57, life: 1.4, power: 1.1 }); X.spray(1, 420, { y: H * 0.8, out: H * 10, up: 16, spread: 3, life: 1.9 });
  for (let i = 0; i < 60; i++) { const a = K.rnd(0, TAU), v = H * K.rnd(2, 9); K.fx(FX.dust, { x: C(a) * 0.3, y: H * K.rnd(0.3, 1.6), z: -0.2, r: H * K.rnd(0.05, 0.18), asp: 1, life: K.rnd(1, 2.4), vx: C(a) * v, vy: H * K.rnd(0.3, 5), vz: S(a) * v * 0.3, col: [0, 0, 0], dark: 2 }); }
  for (let i = 0; i < 20; i++) { const a = (i / 20) * TAU; K.fx(FX.dust, { x: C(a) * H * 0.6, y: H * 0.6, z: S(a) * H * 0.4, r: H, asp: 0.9, life: 2, vx: C(a) * H * 5, vy: H * K.rnd(0.4, 1.8), vz: S(a) * H * 2, col: [0.008, 0.001, 0.004], dark: 1.9, grow: 1 }); }
  for (let i = 0; i < 30; i++) K.wait(0.05 + i * 0.09, () => { const u = 1 - i / 30, a = K.rnd(0, TAU); for (let j = 0; j < 2; j++) { const b = a + j * 3, r = H * (0.8 + 1.1 * u), q = K.rnd(1.7, 2.6); V.fx(FX.flame, { x: C(b) * H * (0.4 + 0.4 * u), y: r * q * 0.92, z: 0.3, r, asp: q, life: 0.7, seed: K.rnd(0, 9), under: true, dark: 1, power: 0.9 }); } X.spray(1, Math.round(10 + 60 * u), { y: 0.1, area: H * 0.7, up: 8 + 16 * u, out: 2, life: 1 }); K.shake(0.5 * u); });
};
