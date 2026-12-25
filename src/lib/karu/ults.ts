/**
 * 必殺技の見せ方。姿ごとに1つ（data.ts の ULTS と同じ並び）。
 * どれも、溜め（体の気が噴き上がり、帯が走る）→ 技 → 薙いだ数を魂に換える、の順で進む。時計とカメラは scene.ts の ult() が持つ。
 * はじめの姿はまだ弱いので、規模ではなく、止めと間で見せる。姿が進むほどカメラを引き、群れを粒のように小さく見せて、まとめて薙ぐ。
 * D はカメラのふだんの距離、K.H は主人公の大きさ、K.R は剣の届く長さ。
 */
import { DECAL } from './decal';
import { CASTING, SWING } from './poses';
import type { Pose } from './pose';
import { shot as s, type Shot } from './shots';
import { FACE, FX, type Kit, type RGB } from './vfx';

export interface Ultra {
  /** 溜めの秒 / 技の秒 */ lead: number; len: number;
  /** 溜めの構え [体の型, その型のどこで止めるか] */ hold: [(t: number) => Pose, number]; /** 放つ動き [型, 秒, 跳ぶ高さ] */ act: [(t: number) => Pose, number, number];
  /** カメラ。[技が始まってからの秒（負なら溜めの間）, 構え, 切り替えるか] */ shots: [number, Shot, boolean][];
  play(K: Kit, D: number): void;
}
/** 薙いだ数を数え終えるまでの、技のあとの秒 */
export const AFTER = 0.7;
const C = Math.cos, S = Math.sin, UP = Math.PI / 2, TAU = Math.PI * 2;
const at = (d: number, a = FACE): [number, number] => [C(a) * d, S(a) * d];
const DUST: RGB = [0.05, 0.05, 0.06];
/** 群れを残らず薙ぐ。波は手前から奥へ広がる */
const wipe = (K: Kit, D: number, sec: number, o: { lift?: number; push?: number; power?: number } = {}) => { for (let i = 1; i <= 8; i++) K.wait((i / 8) * sec, () => K.hit(0, 0, (D * 4.5 * i) / 8, { lift: 12, push: 12, ...o })); };
/** 地面を割る、大きな一撃 */
const quake = (K: Kit, x: number, z: number, r: number) => {
  K.ink(1); K.stop(0.2); K.shake(2.2); K.rush(1); K.warp(x, 1, z, 1.6, 2.2, 0.9); K.light(x, z, r * 3, 3.4, 1.1);
  for (let i = 0; i < 3; i++) K.fx(FX.crack, { x: x + K.rnd(-0.2, 0.2) * r, z: z + K.rnd(-0.2, 0.2) * r, r: r * (1.1 + i * 0.35), life: 3.4, under: true, seed: i, dark: 1 });
  for (let i = 0; i < 5; i++) K.fx(FX.ring, { x, y: 0.1 + i * K.H * 0.3, z, r: r * (1.2 + i * 0.5), life: 1.1, delay: i * 0.07, power: 1.4, tilt: i * 0.05, dark: 0.5 });
  for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU; K.fx(FX.dust, { x: x + C(a) * r * 0.6, y: r * 0.12, z: z + S(a) * r * 0.5, r: r * 0.4, asp: 0.6, life: 1.8, vx: C(a) * r * 0.7, vz: S(a) * r * 0.5, col: DUST, dark: 1, grow: 0.6 }); }
  for (let i = 0; i < 4; i++) K.spray(1, 420, { x, y: 0.4, z, area: r * 0.5, out: r * (0.8 + i * 0.5), up: 16, spread: 3, life: 1.6 });
};
/** 溜め。気が噴き上がり、足もとの石が浮き、風が輪になって押し出される。k は強さ（0〜1）、sec は放つまでの秒 */
export const charge = (K: Kit, k: number, sec: number) => {
  const H = K.H, n = Math.round(sec / 0.09); K.still(sec); K.dim(0.55 + 0.3 * k, sec);
  K.fx(FX.crack, { r: H * (1.6 + 2 * k), life: sec + 1.4, under: true, seed: 1 }); K.fx(FX.sigil, { y: 0.05, r: H * (1.5 + 1.4 * k), life: sec + 0.4, under: true, power: 0.9 });
  for (let i = 0; i < n; i++) K.wait(i * 0.09, () => {
    const u = i / n, a = K.rnd(0, TAU);
    K.fx(FX.flame, { x: C(a) * H * 0.35, y: H * (1.1 + 0.35 * u), z: S(a) * 0.4, r: H * (0.8 + 0.7 * u + 0.4 * k), asp: 1.7, life: 0.42, seed: K.rnd(0, 9), under: S(a) > 0, dark: 0.7, power: 0.55 + 0.4 * u });
    K.fx(FX.dust, { x: C(a) * H * 0.5, y: H * 0.5, z: 0.4 + S(a) * 0.3, r: H * (0.7 + 0.5 * u), asp: 1.2, life: 0.8, vy: H * 2.4, col: [0.01, 0.004, 0.008], dark: 1.8, grow: 0.9 }); for (let j = 0; j < 2; j++) K.fx(FX.dust, { x: K.rnd(-0.9, 0.9) * H, y: H * K.rnd(0.2, 1.4), z: -0.2, r: H * K.rnd(0.04, 0.11), asp: 1, life: 1, vx: K.rnd(-1, 1) * H, vy: H * K.rnd(2, 6), col: [0, 0, 0], dark: 2 });
    K.spray(1, Math.round(34 + 90 * u * (1 + k)), { y: 0.15, area: H * 0.5, up: 9 + 13 * u, out: 1.5, spread: 1, life: 0.8 }); K.spray(4, Math.round(30 + 60 * u), { y: H, area: K.R * 1.2, life: 0.9 }); K.shake(0.12 + 0.5 * u * u);
    if (i % 3 === 0) K.fx(FX.ring, { y: 0.08, r: H * (2 + 4 * u + 3 * k), life: 0.45, power: 0.5 + 0.5 * u, dark: 0.4 });
    if (i % 2 === 0) K.fx(FX.art, { x: C(a) * H * K.rnd(0.7, 2.2), y: 0.1, z: S(a) * H, r: H * K.rnd(0.08, 0.2), seed: DECAL.rock, roll: K.rnd(0, 6), vy: H * K.rnd(3.4, 5), life: 0.9, dark: 1, col: [0.3, 0.28, 0.3] });
  });
  // 弾ける。最後のひと息で、柱が立つ
  K.wait(Math.max(0, sec - 0.34), () => { K.fx(FX.pillar, { y: H * 3.6, r: H * (0.7 + 0.5 * k), asp: 3.4, life: 0.5, power: 1.4 }); K.fx(FX.ring, { y: H * 0.6, r: H * (5 + 6 * k), life: 0.5, power: 1.3 }); K.spray(1, 260, { y: H * 0.6, out: H * 6, up: 14, life: 0.9 }); K.shake(1.1); K.warp(0, H, 0, 1, 1.4, 0.5); });
};

/** 姿の低い溜めのカメラ。体の下から見上げて、放つ直前にぐっと寄る */
const near = (roll: number, wide = 1): Ultra['shots'] => [[-9, s(0.86 * wide, 0.1, -0.03, 0.18, roll, -0.5), true], [-1.05, s(0.66 * wide, 0.12, 0, 0.12, -roll * 1.4, -0.58), true]];

export const ULTRA: Ultra[] = [
  /* 1 呪剣一閃 — 駆け抜けて、何も起きない。刃を納めると、いっせいに割れる */
  { lead: 1.45, len: 2.3, hold: [CASTING.shukuchi, 0.2], act: [CASTING.shukuchi, 1.9, 0], shots: [...near(0.09), [0, s(0.98, 0.16, 0.02, 0.36, -0.05, -0.44), true], [1.06, s(0.78, 0.13, 0, 0.32, 0.07, -0.5), true]],
    play(K) {
      const L = K.R * 3.4, [x, z] = at(L), y = K.H * 0.92; K.still(1.3); K.grey(1, 1.06); K.dim(0.72, 1.06); K.rush(1);
      K.wait(0.08, () => { K.fx(FX.cut, { x: -K.R * 0.9, y, z: -0.2, to: [x, y, z * 0.6], r: K.H * 0.55, life: 1.1, dark: 1, power: 1.5 }); K.fx(FX.cut, { x: -K.R * 0.9, y: y * 0.98, z: -0.25, to: [x, y * 1.02, z * 0.6], r: K.H * 0.14, life: 1.2, power: 1.6, col: [2.6, 2.6, 2.8], dark: 0 }); for (let i = 1; i < 6; i++) K.fx(FX.twin, { asp: 1.5, x: K.R * 0.24 * i, y: K.H, z: 0.1 * i, r: K.H, life: 0.7, delay: i * 0.02, dark: 0.9, power: 0.5 - i * 0.06, col: [0.4, 0.42, 0.5] }); });
      K.wait(1.06, () => {
        K.ink(1); K.stop(0.24); K.split(0.12, 0.05, 0.7); K.shake(1.3); K.hit(0, 0, L, { lift: 0, push: 0.5, power: 99 }); K.light(K.R, K.R * 0.4, K.R * 3, 2.6, 0.7);
        for (let i = 0; i < 7; i++) { const [a, b] = at(K.rnd(0.4, 1.6) * K.R, FACE + K.rnd(-0.6, 0.5)); K.fx(FX.spark, { x: a, y: K.H * K.rnd(0.6, 1.2), z: b, r: K.H * K.rnd(1, 1.9), life: 0.3, delay: i * 0.03, roll: K.rnd(0, 1) }); K.spray(1, 70, { x: a, y: K.H, z: b, vx: 5, out: 4, up: 8, life: 0.9 }); }
      });
    } },
  /* 2 緋天大車輪 — 炎の輪が、回るたびに通りいっぱいへ広がる */
  { lead: 1.9, len: 2.7, hold: [CASTING.kuruma, 0.16], act: [CASTING.kuruma, 2.3, 0], shots: [...near(-0.08), [0, s(1.25, 0.24, 0.08, 0.2, 0.05, -0.36), true], [0.5, s(2.3, 0.62, 0.34, 0.12, -0.04, -0.2), false]],
    play(K, D) {
      const n = 13; K.rush(1); K.shake(1);
      for (let i = 0; i < n; i++) K.wait(i * 0.13, () => {
        const u = i / (n - 1), r = K.R * 1.1 + (D * 2.1 - K.R) * u * u, y = K.H * (0.7 + 0.3 * S(i)); for (let j = 0; j < 2; j++) K.fx(FX.slash, { y, r: r * (1 - j * 0.16), yaw: i * 2.2 + j * Math.PI, tilt: 0.13 + 0.05 * S(i * 1.7), life: 0.5, power: 1.4, dark: 0.8 });
        for (let j = 0; j < 7; j++) { const a = i * 2.2 + (j / 7) * TAU, x = C(a) * r * 0.86, z = S(a) * r * 0.7; K.fx(FX.blast, { x, y: K.H * (0.9 + u), z, r: K.H * (0.9 + 1.7 * u), life: 0.6, seed: K.rnd(0, 9), dark: 0.8 }); if (j % 2) K.fx(FX.fire, { x, z, r: K.H * (1 + 2 * u), life: 1.8, under: true, seed: j }); }
        K.spray(1, 180, { y: K.H * 0.6, area: r * 0.8, out: 9, up: 9, life: 0.9 }); K.hit(0, 0, r, { lift: 9 + 4 * u, push: 11 }); K.light(0, 0, r * 1.2, 2.2, 0.2); K.shake(0.5 + u * 0.7);
      });
      K.wait(1.75, () => { K.ink(0.8); K.stop(0.14); K.fx(FX.ring, { y: K.H, r: D * 3, life: 0.9, power: 1.6 }); wipe(K, D, 0.35); K.shake(1.8); K.warp(0, K.H, 0, 1.6, 2, 0.8); });
    } },
  /* 3 竜王吐息 — 背に竜の首がもたげ、炎を端から端へ薙ぐ */
  { lead: 2, len: 3, hold: [SWING.rise, 0.3], act: [CASTING.shigure, 2.7, 0], shots: [...near(0.07), [0, s(1.7, 0.16, -0.04, 0.24, -0.03, -0.42), true], [0.7, s(2.6, 0.42, 0.18, 0.26, 0.03, -0.3), false]],
    play(K, D) {
      const r = D * 0.42, X = -D * 0.12, Y = r * 1.05, Z = D * 0.34; K.dim(0.62, 2.2); K.fx(FX.art, { x: X - r * 0.4, y: Y, z: Z, r, seed: DECAL.dragon, roll: -0.05, life: 2.9, vx: r * 0.16, dark: 1, power: 1.25 }); K.fx(FX.rays, { x: X + r * 0.4, y: Y, z: Z + 0.5, r: r * 1.2, tilt: UP, life: 1.1, power: 0.8, dark: 0 });
      for (let i = 0; i < 8; i++) K.wait(i * 0.07, () => { K.spray(4, 120, { x: X + r * 0.7, y: Y * 0.8, z: Z, area: r, life: 0.7 }); K.shake(0.3); });
      const n = 26; K.wait(0.72, () => { K.ink(0.9); K.stop(0.12); K.rush(1); cryFire(K, X + r * 0.7, Y * 0.8, Z, r); });
      for (let i = 0; i < n; i++) K.wait(0.78 + i * 0.055, () => {
        const u = i / (n - 1), a = 1.35 - 1.5 * u, d = D * (1.7 + 0.8 * S(u * Math.PI)), x = X + C(a) * d, z = S(a) * d; K.fx(FX.beam, { x: X + r * 0.75, y: Y * 0.8, z: Z - 0.3, to: [x, 0.3, z], r: K.H * 1.5, life: 0.26, power: 1.5, dark: 0.3 });
        for (let j = 1; j < 4; j++) { const q = (j + K.rnd(-0.4, 0.4)) / 3.4, b = [x * q, z * q]; K.fx(FX.blast, { x: b[0], y: K.H, z: b[1], r: K.H * K.rnd(1.6, 3), life: 0.9, seed: K.rnd(0, 9), dark: 1 }); K.fx(FX.fire, { x: b[0], z: b[1], r: K.H * 3, life: 2, under: true, seed: j + i }); }
        K.line(D * 4, a, D * 0.22, { lift: 13, push: 11 }); K.light(x * 0.6, z * 0.6, D, 2.6, 0.25); K.spray(1, 90, { x: x * 0.6, y: 1, z: z * 0.6, area: D * 0.4, up: 15, out: 6, life: 1 }); K.shake(0.8);
      });
      K.wait(2.25, () => wipe(K, D, 0.2));
    } },
  /* 4 天落鉄槌 — 影が広がる。見上げると、町ほどの鉄が落ちてくる */
  { lead: 2, len: 3, hold: [SWING.slam, 0.3], act: [SWING.slam, 2, 0], shots: [...near(-0.06), [0, s(1.2, 0.05, -0.12, 0.3, 0.04, -0.62), true], [0.62, s(2.5, 0.34, 0.1, 0.3, 0, -0.34), true]],
    play(K, D) {
      const [x, z] = at(D * 0.95), r = D * 0.72; K.dim(0.85, 1.2); K.still(1.15); for (let i = 0; i < 5; i++) K.fx(FX.pit, { x, y: 0.04 + i * 0.01, z, r: r * (0.4 + i * 0.2), life: 1.3 - i * 0.1, delay: i * 0.12, under: true, power: 0.7 }); K.fx(FX.sigil, { x, y: 0.05, z, r: r * 1.2, life: 1.3, under: true });
      K.wait(0.3, () => { K.fx(FX.art, { x, y: D * 3.4, z, r, seed: DECAL.blade, vy: -D * 3.4, life: 2.6, dark: 1, power: 1.1, col: [1, 0.62, 0.42] }); K.fx(FX.beam, { x, y: D * 4, z, to: [x, 0, z], r: r * 0.35, life: 0.8, power: 0.7 }); }); K.rush(0.8);
      K.wait(1.12, () => { quake(K, x, z, r * 1.5); wipe(K, D, 0.5, { lift: 17, push: 9 }); for (let i = 0; i < 18; i++) { const a = K.rnd(0, TAU), d = K.rnd(0.4, 1.4) * r; K.fx(FX.art, { x: x + C(a) * d, y: 0.5, z: z + S(a) * d, r: K.H * K.rnd(0.5, 1.5), seed: DECAL.rock, roll: K.rnd(0, 6), vx: C(a) * 14, vy: K.rnd(12, 24), life: 2, dark: 1, col: [0.34, 0.22, 0.17] }); } });
      K.wait(1.5, () => K.shake(1.2)); K.wait(1.8, () => K.shake(0.7));
    } },
  /* 5 百狼夜行 — 影が地を埋めて走り、赤い爪あとだけが残る */
  { lead: 1.9, len: 3, hold: [SWING.slam, 0.55], act: [CASTING.shigure, 2.6, 0], shots: [...near(0.1), [0, s(1.05, 0.08, -0.02, 0.3, -0.06, -0.5), true], [0.55, s(2.5, 0.5, 0.24, 0.24, 0.04, -0.26), true]],
    play(K, D) {
      K.dim(0.72, 2.3); K.fx(FX.art, { x: K.H * 0.6, y: K.H * 2.8, z: 0.6, r: K.H * 2.4, seed: DECAL.wolf, life: 1, dark: 0.9, power: 1.2 }); for (let i = 0; i < 3; i++) K.fx(FX.ring, { y: K.H, r: D * (0.8 + i * 0.5), life: 0.6, delay: i * 0.1 }); K.shake(1);
      const n = 60; for (let i = 0; i < n; i++) K.wait(0.35 + (i / n) * 1.3, () => { const q = K.H * K.rnd(1.2, 2.6), v = D * K.rnd(1.9, 2.8), z = K.rnd(-0.12, 1.5) * D; K.fx(FX.shade, { x: -D * 1.1, y: q * 0.92, z, r: q, life: 1.6, vx: v, seed: K.rnd(), dark: 1, power: 1.4 }); if (i % 6 === 0) K.fx(FX.dust, { x: -D * 0.8, y: 0.4, z, r: K.H * 2, asp: 0.4, life: 1.1, vx: v * 0.8, col: DUST, dark: 1 }); });
      for (let i = 0; i < 16; i++) K.wait(0.7 + i * 0.09, () => { const x = -D * 0.9 + (i / 15) * D * 3.8, z = K.rnd(0.1, 1.2) * D; K.line(D * 0.5, 0, D * 2.4, { x, z: 0.2, lift: 9, push: 13 }); K.fx(FX.claw, { x, y: K.H * 1.6, z, r: D * K.rnd(0.18, 0.32), tilt: UP, roll: K.rnd(-0.9, 0.9), life: 0.6, dark: 0.8, power: 1.3 }); K.shake(0.55); K.spray(1, 100, { x, y: 1, z, area: D * 0.3, vx: 14, up: 7, out: 4, life: 0.8 }); });
      K.wait(2.2, () => { K.ink(0.9); K.stop(0.14); K.split(-0.6, 0.03, 0.5); wipe(K, D, 0.25); for (let i = -2; i < 3; i++) K.fx(FX.claw, { x: D * 0.8 + i * D * 0.2, y: D * 0.4, z: D * 0.6, r: D * 0.7, tilt: UP, roll: -0.7, life: 0.7, delay: Math.abs(i) * 0.03, power: 1.4 }); K.shake(1.7); });
    } },
  /* 6 冥府大鎌 — 音のない、たった一度。遅れて、すべての首が落ち、魂が昇る */
  { lead: 2, len: 3.3, hold: [CASTING.hasami, 0.25], act: [CASTING.senjin, 1.4, 0], shots: [...near(-0.05), [0, s(2.4, 0.3, 0.08, 0.2, 0, -0.36), true], [1.35, s(2.8, 0.7, 0.36, 0.16, 0.05, -0.2), true]],
    play(K, D) {
      K.still(1.5); K.grey(1, 1.34); K.dim(0.8, 1.3); const r = D * 0.95; K.fx(FX.art, { x: D * 0.32, y: D * 0.62, z: D * 0.5, r, seed: DECAL.scythe, roll: 0.5, life: 1.3, dark: 1, power: 1.2, vx: D * 0.25 });
      K.wait(0.5, () => { for (let i = 0; i < 3; i++) K.fx(FX.slash, { y: K.H * (0.9 + i * 0.08), r: D * (1.5 + i * 0.6), yaw: FACE - 0.2, tilt: 0.06, life: 1, delay: i * 0.06, power: 1.5, dark: 1 }); K.fx(FX.cut, { x: -D * 1.4, y: K.H, z: D * 0.2, to: [D * 2.6, K.H * 1.2, D * 0.7], r: K.H * 0.7, life: 1, power: 1.5, dark: 1 }); K.rush(0.6); });
      K.wait(1.35, () => { K.ink(1); K.stop(0.22); K.split(0.03, 0.05, 0.7); K.shake(1.4); K.hit(0, 0, D * 5, { lift: 0, push: 0.4, power: 99 }); K.fx(FX.ring, { y: 0.1, r: D * 2.6, life: 1.2, power: 1.2 }); });
      for (let i = 0; i < 9; i++) K.wait(1.7 + i * 0.12, () => { const [x, z] = at(K.rnd(0.2, 1.6) * D, FACE + K.rnd(-0.7, 0.8)); K.spray(3, 260, { x, y: 0.6, z, area: D * 0.7, up: 9, spread: 1, life: 2.4 }); K.light(x, z, D, 1.4, 0.5); });
    } },
  /* 7 黒翼魔葬 — 背に翼が開き、黒い炎の壁が、通りを端まで歩いていく */
  { lead: 2, len: 3.1, hold: [SWING.rise, 0.42], act: [CASTING.shigure, 2.6, 0.6], shots: [...near(0.06, 1.2), [0, s(1.7, 0.1, -0.06, 0.06, 0, -0.46), true], [0.8, s(2.6, 0.5, 0.22, 0.22, -0.04, -0.28), false]],
    play(K, D) {
      K.dim(0.95, 2.4); for (const q of [-1, 1]) for (let i = 0; i < 3; i++) K.fx(FX.art, { x: q * D * (0.3 + i * 0.05), y: D * 0.36, z: 1 + i, r: D * (0.42 - i * 0.05), seed: DECAL.wing, roll: q > 0 ? 0 : 1.4, life: 2.4 - i * 0.2, delay: i * 0.08, dark: 1, power: 1.2 - i * 0.25 });
      for (let i = 0; i < 22; i++) K.wait(i * 0.03, () => { const a = K.rnd(0, Math.PI); K.fx(FX.flame, { x: C(a) * D * 0.5, y: D * 0.15 + S(a) * D * 0.35, z: 1.4, r: K.H * 1.6, asp: 1.5, life: 1.1, seed: i, under: true, dark: 1 }); }); K.fx(FX.pit, { x: D * 0.9, y: 0.04, z: D * 0.5, r: D * 1.1, life: 2.8, delay: 0.5, under: true, power: 1.2 });
      const n = 15; for (let i = 0; i < n; i++) K.wait(0.75 + i * 0.09, () => { const x = K.H * 2 + (i / (n - 1)) * D * 2.4; for (let j = 0; j < 7; j++) { const z = (j / 6) * D * 1.4 - K.H, q = K.H * K.rnd(1.8, 3); K.fx(FX.flame, { x: x + K.rnd(-1, 1), y: q * 1.1, z, r: q, asp: 1.7, life: 0.95, seed: K.rnd(0, 9), dark: 1, power: 1.2 }); } K.line(D * 0.3, 0, D * 2.6, { x, z: 0.3, lift: 14, push: 6 }); K.shake(0.7); K.light(x, D * 0.4, D * 0.8, 1.7, 0.3); });
      K.wait(2.2, () => { K.ink(0.9); K.stop(0.12); quake(K, D * 1.1, D * 0.5, D * 0.9); wipe(K, D, 0.2); });
    } },
  /* 8 千剣王陣 — 空に並んだ剣が、指ひとつで落ちる */
  { lead: 2, len: 3.3, hold: [SWING.rise, 0.5], act: [CASTING.hasami, 2.6, 0], shots: [...near(0, 1.2), [0, s(1.8, 0.06, -0.16, 0.16, 0, -0.62), true], [1.35, s(2.7, 0.55, 0.26, 0.18, 0.03, -0.26), true]],
    play(K, D) {
      const n = 66; K.dim(0.6, 1.4); K.still(1.6); for (let i = 0; i < 5; i++) K.fx(FX.sigil, { x: D * (0.1 + (i % 3) * 0.7), y: D * (1.05 + (i % 2) * 0.12), z: D * (0.3 + 0.3 * i), r: D * (i % 2 ? 0.45 : 0.75), tilt: 0.14, life: 1.9, delay: i * 0.07, power: 1.4 });
      for (let i = 0; i < n; i++) { const x = K.rnd(-0.7, 2.3) * D, z = K.rnd(0.02, 1.6) * D, y = D * K.rnd(0.75, 1.15), q = K.H * K.rnd(1.3, 2.2), hang = 0.15 + (i / n) * 0.7, down = 1.42 + Math.hypot(x, z) / D * 0.17 + K.rnd(0, 0.08); K.wait(hang, () => K.fx(FX.art, { x, y, z, r: q, seed: DECAL.sword, life: down - hang, dark: 0.8, power: 1.2 })); K.wait(down, () => { K.fx(FX.beam, { x, y, z, to: [x, 0, z], r: K.H * 0.3, life: 0.3, power: 1.4 }); K.fx(FX.art, { x, y: q * 0.72, z, r: q, seed: DECAL.sword, life: 1.5, dark: 1 }); K.fx(FX.ring, { x, y: 0.06, z, r: q * 1.6, life: 0.45 }); K.hit(x, z, D * 0.26, { lift: 13, push: 6 }); K.shake(0.6); K.spray(1, 40, { x, y: 0.4, z, up: 14, out: 6, life: 0.8 }); }); }
      K.wait(1.4, () => { K.rush(1); K.ink(0.7); K.stop(0.08); }); K.wait(1.95, () => { wipe(K, D, 0.3); K.stop(0.12); K.shake(1.6); K.warp(D * 0.5, 1, D * 0.4, 1.6, 1.8, 0.8); });
    } },
  /* 9 失楽園 — 空に裂け目が走り、割れた所から光の柱が降りて通りを歩く */
  { lead: 2.1, len: 3.4, hold: [CASTING.shigure, 0.4], act: [CASTING.shigure, 2.8, 1.4], shots: [...near(-0.05, 1.25), [0, s(2, 0.08, -0.14, 0.12, 0, -0.6), true], [0.95, s(2.9, 0.6, 0.28, 0.16, -0.03, -0.24), true]],
    play(K, D) {
      K.dim(0.6, 0.9); const X = D * 0.7, Y = D * 1.25, Z = D * 1.4; for (let i = 0; i < 3; i++) K.fx(FX.crack, { x: X, y: Y, z: Z, r: D * (0.7 + i * 0.35), tilt: UP, life: 3, delay: i * 0.2, power: 1.8, seed: i, dark: 0.4 }); K.shake(0.9); K.wait(0.5, () => K.shake(1.2)); K.fx(FX.rays, { x: X, y: Y, z: Z + 1, r: D * 1.5, tilt: UP, life: 3, delay: 0.4, power: 1.3, dark: 0 });
      K.wait(0.95, () => { K.ink(1); K.stop(0.16); K.split(0.35, 0.035, 0.6); });
      const n = 30; for (let i = 0; i < n; i++) K.wait(1 + (i / n) * 1.25, () => { const x = K.rnd(-0.5, 2.2) * D, z = K.rnd(0.05, 1.4) * D, r = K.H * K.rnd(0.8, 1.8); K.fx(FX.pillar, { x, y: D * 0.7, z, r, asp: (D * 0.75) / r, life: 0.8, power: 1.5, dark: 0.2 }); K.fx(FX.ring, { x, y: 0.06, z, r: r * 4, life: 0.6 }); K.fx(FX.crack, { x, z, r: r * 2.6, life: 1.8, under: true, seed: i % 3 }); K.hit(x, z, D * 0.38, { lift: 14, push: 5 }); K.light(x, z, D * 0.6, 2.6, 0.4); K.shake(0.6); if (i % 3 === 0) K.spray(2, 160, { x, y: D * 0.4, z, area: D * 0.4, out: 6, up: 4, life: 2.8, col: [1.1, 1.05, 0.95] }); });
      K.wait(2.35, () => { K.ink(0.8); K.stop(0.12); wipe(K, D, 0.4); K.fx(FX.rays, { x: D * 0.5, y: 0.1, z: D * 0.4, r: D * 2, life: 1.2, power: 1.4 }); K.shake(1.8); });
    } },
  /* 10 星葬 — 星がひとつ降りてきて、群れの上で燃え尽きる */
  { lead: 2.1, len: 3.7, hold: [CASTING.shigure, 0.45], act: [CASTING.shigure, 3, 1], shots: [...near(0.05, 1.2), [0, s(2.6, 0.2, -0.06, 0.24, 0, -0.44), true], [1.7, s(3.1, 0.5, 0.2, 0.2, 0.04, -0.28), false]],
    play(K, D) {
      const [x, z] = at(D * 1.05), T = 1.9; K.dim(0.8, T); K.still(T); const star = (u: number) => D * (1.9 - 1.5 * u * u);
      for (let i = 0; i < 26; i++) K.wait((i / 26) * T, () => { const u = i / 26, y = star(u), r = D * (0.09 + 0.26 * u); K.fx(FX.blast, { x, y, z, r, life: 0.42, seed: 3 + i * 0.13, power: 1.3, dark: 0.2 }); K.fx(FX.spark, { x, y, z, r: r * 2.6, life: 0.2, roll: i * 0.4 }); K.spray(4, 120, { x, y, z, area: D * 1.2, life: 1.1 }); K.light(x, z, D * (0.6 + 2 * u), 1.4 + 1.6 * u, 0.2); K.shake(0.1 + u * 0.7); if (i % 5 === 0) K.fx(FX.ring, { x, y, z, r: r * 4, tilt: 0.3, life: 0.6 }); }); K.wait(0.6, () => K.pull(x, z, D * 4, -9, T - 0.7));
      K.wait(T, () => { K.ink(1); K.stop(0.26); quake(K, x, z, D * 1.2); K.fx(FX.blast, { x, y: D * 0.34, z, r: D * 0.95, life: 1.5, power: 1.7, seed: 4 }); K.fx(FX.rays, { x, y: D * 0.4, z: z + 1, r: D * 2, tilt: UP, life: 1.5, power: 1.5, dark: 0 }); K.fx(FX.beam, { x, y: -1, z, to: [x, D * 4, z], r: D * 0.18, life: 1.1, power: 1.6 }); wipe(K, D, 0.6, { lift: 18, push: 19 }); });
      K.wait(T + 0.35, () => { for (let i = 0; i < 3; i++) K.fx(FX.ring, { x, y: D * (0.1 + i * 0.25), z, r: D * (2 + i * 0.6), tilt: (i - 1) * 0.25, life: 1.1, power: 1.4 }); K.shake(1.4); });
    } },
  /* 11 終わりの夜 — 夜そのものが裂けて、めくれる。音も色も消え、立っている者はいない */
  { lead: 2.1, len: 3.9, hold: [CASTING.shukuchi, 0.22], act: [CASTING.senjin, 2.2, 0], shots: [...near(0, 1.2), [0, s(3, 0.24, 0.02, 0.18, 0, -0.38), true], [2.1, s(3.4, 0.9, 0.5, 0.12, 0, -0.14), true]],
    play(K, D) {
      const T = 2.05; K.still(T + 0.2); K.grey(1, T); K.dim(0.9, T); const cuts = 34; for (let i = 0; i < cuts; i++) K.wait(0.2 + (i / cuts) ** 0.7 * 1.3, () => { const a = K.rnd(-1.4, 1.4), x = K.rnd(-0.4, 2) * D, z = K.rnd(0.1, 1.3) * D, y = K.rnd(0.1, 0.9) * D, l = D * K.rnd(0.8, 1.7); K.fx(FX.cut, { x: x - C(a) * l, y: y - S(a) * l, z, to: [x + C(a) * l, y + S(a) * l, z], r: K.H * K.rnd(0.3, 0.9), life: 2 - (i / cuts) * 0.9, power: 1.3, dark: 0.9 }); K.shake(0.18); });
      K.wait(1.1, () => { K.fx(FX.pit, { x: D * 0.8, y: D * 0.9, z: D * 1.2, r: D * 1.1, tilt: UP, life: 1.5, power: 1.6 }); K.warp(D * 0.8, D * 0.7, D, 0.3, -1, 1); K.fx(FX.crack, { x: D * 0.8, y: D * 0.9, z: D * 1.15, r: D * 1.8, tilt: UP, life: 1.6, power: 1.8, seed: 2 }); });
      K.wait(T, () => { K.ink(1); K.stop(0.3); K.split(0.5, 0.07, 0.8); K.wait(0.16, () => K.split(-0.7, 0.05, 0.7)); K.hit(0, 0, D * 6, { lift: 0, push: 0.3, power: 99 }); K.shake(2.2); K.fx(FX.ring, { y: K.H, r: D * 4, life: 1.4, power: 1.6 }); });
      for (let i = 0; i < 8; i++) K.wait(T + 0.5 + i * 0.13, () => K.spray(3, 300, { x: K.rnd(0, 1.6) * D, y: 0.5, z: K.rnd(0.1, 1) * D, area: D, up: 7, life: 3, col: [1.2, 1.2, 1.4] }));
    } },
];
/** 竜の口から、火があふれ出す瞬間 */
function cryFire(K: Kit, x: number, y: number, z: number, r: number) { K.fx(FX.blast, { x, y, z: z - 0.4, r: r * 0.5, life: 0.5, power: 1.5, seed: 2 }); K.fx(FX.ring, { x, y, z, r: r * 1.6, yaw: UP, tilt: UP, life: 0.5, power: 1.3 }); K.warp(x, y, z, 1, 1.6, 0.6); K.shake(1.6); }
