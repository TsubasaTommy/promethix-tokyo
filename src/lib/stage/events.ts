/**
 * 流体に足す「動く熱源」の書式（webgpu.ts の uniform `U.ev` と WGSL の `struct Ev` に対応）。
 *
 * 1つ EV_STRIDE（20）float:
 *   0〜3   位置 xyz（ワールド）, 半径
 *   4〜7   速度 xyz, 熱          … その場所の流れをこの速度へ寄せ、温度をこの値まで上げる
 *   8〜11  外向きの速さ, 殻の半径, 浮力の増し, 強さ 0〜1
 *          … 外向きの速さが負なら内へ吸い込む。殻の半径が 0 より大きいと、中心ではなくその殻に注ぐ
 *   12〜15 色 rgb（リニア）, 割合  … この熱源で生まれた炎の粒・付近の炎の体・夜空の閃光を染める
 *   16〜19 渦の速さ, 粒を生む割合, 夜空の閃光, 線分の長さ
 *          … 線分の長さが 0 より大きいと、熱源は速度と逆向きへ伸びた線分になる
 * uniform には EV_TOTAL 個並び、0 番が見せ場（flares.ts）、1 番以降が仕掛け（gimmicks.ts）。
 */

export type Vec3 = [number, number, number];

export const EV_STRIDE = 20;
/** 仕掛け（gimmicks.ts）が使う熱源の数 */
export const USER_SLOTS = 5;
/** uniform に並ぶ熱源の総数（見せ場 1 + 仕掛け） */
export const EV_TOTAL = 1 + USER_SLOTS;
/** 強さ・夜空の閃光の位置（熱源の先頭からの float の番号） */
export const EV_ENV = 11;
export const EV_FLASH = 18;

export interface Source {
  pos: Vec3;
  vel?: Vec3;
  radius: number;
  heat: number;
  radial?: number;
  shell?: number;
  lift?: number;
  /** 強さ 0〜1 */
  env: number;
  color: Vec3;
  tint?: number;
  spin?: number;
  /** 生まれ直す炎の粒のうち、この熱源から生まれる割合 */
  spawn?: number;
  /** 夜空の閃光とブルームの強まり（0〜1） */
  flash?: number;
  /** 線の熱源の長さ（pos から速度と逆向きへ伸びる） */
  seg?: number;
}

/**
 * 熱源を止める。色（12〜15）は前回の値を残す。この熱源から生まれた炎の粒が消えるまで色を保てるように
 */
export function clearSource(out: Float32Array, o: number): void {
  out.fill(0, o, o + 12);
  out.fill(0, o + 16, o + EV_STRIDE);
}

/** out[o..o+EV_STRIDE) に熱源を書く（配列を作らず添字で直接書く） */
export function writeSource(out: Float32Array, o: number, s: Source): void {
  const v = s.vel;
  out[o] = s.pos[0];
  out[o + 1] = s.pos[1];
  out[o + 2] = s.pos[2];
  out[o + 3] = s.radius;
  out[o + 4] = v ? v[0] : 0;
  out[o + 5] = v ? v[1] : 0;
  out[o + 6] = v ? v[2] : 0;
  out[o + 7] = s.heat;
  out[o + 8] = s.radial ?? 0;
  out[o + 9] = s.shell ?? 0;
  out[o + 10] = s.lift ?? 0;
  out[o + 11] = s.env;
  out[o + 12] = s.color[0];
  out[o + 13] = s.color[1];
  out[o + 14] = s.color[2];
  out[o + 15] = s.tint ?? 0.8;
  out[o + 16] = s.spin ?? 0;
  out[o + 17] = s.spawn ?? 0.5;
  out[o + 18] = s.flash ?? 1;
  out[o + 19] = s.seg ?? 0;
}
