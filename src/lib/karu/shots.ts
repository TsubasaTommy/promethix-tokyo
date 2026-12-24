/** カメラの構え。姿ごとに違う主役の角度があり、合間にほかの構えへゆっくり移る。大きな相手・転生・題では、専用の構えになる */
export interface Shot { /** 距離の倍率 */ d: number; /** 目の高さ（距離に対して） */ eye: number; /** 見下ろす角度 */ tilt: number; /** 主人公をどれだけ左に置くか */ side: number; /** 傾き */ roll: number; /** 足もとの、画面での高さ（-1〜1） */ foot: number }
export const shot = (d: number, eye: number, tilt: number, side: number, roll = 0, foot = -0.35): Shot => ({ d, eye, tilt, side, roll, foot }), s = shot;
/** 姿ごとの主役の角度 */
const MAIN = [s(1, 0.33, 0.13, 0.3), s(0.86, 0.17, 0.03, 0.31, -0.02, -0.4), s(1, 0.56, 0.33, 0.28, 0.045), s(0.82, 0.1, -0.02, 0.33, 0.015, -0.42), s(0.88, 0.27, 0.1, 0.34, -0.07), s(1.12, 0.74, 0.44, 0.2), s(0.98, 0.13, 0, 0.19, 0.055, -0.42), s(1.18, 0.32, 0.13, 0.02, 0, -0.3), s(1.08, 0.07, -0.05, 0.13, -0.02, -0.44), s(1.18, 0.95, 0.58, 0.06, 0.035), s(1.22, 0.19, 0.03, 0, 0, -0.4)];
/** 合間の構え: 低く寄る / 高く引く / 近い / 傾ける / 広い */
const REST = [s(0.78, 0.12, 0, 0.33, 0, -0.42), s(1.18, 0.62, 0.36, 0.24), s(0.66, 0.26, 0.1, 0.34, 0.01, -0.45), s(0.92, 0.3, 0.12, 0.28, 0.075), s(1.32, 0.36, 0.13, 0.2, 0, -0.28)];
export const BOSS_SHOT = s(1.12, 0.17, 0, 0.34, 0, -0.44), TITLE_SHOT = s(0.62, 0.19, 0.04, 0.27, 0, -0.52);
/** n 番目の構え。3回に2回は主役の角度に戻る。夜ごとに始まりがずれる */
export const shotOf = (form: number, night: number, n: number): Shot => { if (n % 3 !== 2) return MAIN[form]; const r = REST[(form + night + Math.floor(n / 3)) % REST.length]; return form < 6 ? r : { ...r, d: Math.max(0.85, r.d), side: r.side * 0.5 }; }; // 翼のある姿は、少し中央へ置いて引く
/** 群れが畏れている間。0 凍りつく（顔の高さまで寄る）/ 1 道があく（道の先まで見せる）/ 2 ひざまずく（地面すれすれから見上げる）/ 3 両方（高く引いて、列を見せる）/ 4 抜け殻の前で足をゆるめる（同じ目の高さで、並べて見せる） */
const AWE = [s(0.6, 0.2, 0.05, 0.3, -0.03, -0.55), s(0.9, 0.16, 0, 0.36, 0, -0.42), s(0.74, 0.06, -0.06, 0.26, 0.02, -0.52), s(1.2, 0.46, 0.24, 0.3, 0, -0.3), s(0.72, 0.15, 0.02, 0.33, 0, -0.44)];
export const aweShot = (form: number, kind: number): Shot => { const a = AWE[kind]; return form < 6 ? a : { ...a, d: Math.max(0.95, a.d * 1.15), side: a.side * 0.6 }; };
/** 転生の場面。[始まる割合, 構え, 切り替えるか（false ならゆっくり寄る）] */
export type Cut = [at: number, shot: Shot, snap: boolean];
const A: Cut[][] = [
  [[0, s(0.92, 0.12, -0.02, 0.24, 0.03, -0.46), true], [0.26, s(0.74, 0.2, 0.05, 0.14, -0.08, -0.56), false], [0.44, s(1.5, 1.05, 0.66, 0.06, 0.12, -0.1), true]],
  [[0, s(1.6, 0.14, 0, 0, 0, -0.42), true], [0.24, s(0.76, 0.3, 0.1, 0.16, -0.08, -0.55), true], [0.5, s(0.68, 0.16, 0, 0.05, 0.06, -0.58), false]],
  [[0, s(0.6, 0.8, 0.5, 0.1, -0.14, -0.4), true], [0.3, s(0.76, 0.08, -0.05, 0.16, 0.08, -0.56), true], [0.48, s(1.3, 0.1, -0.03, 0, 0, -0.46), false]],
];
export const cutsOf = (layer: number, night: number, first: boolean): Cut[] => { const l = A[(first ? layer : night) % A.length]; return first ? [...l, [0.6, s(0.98, 0.07, -0.05, 0.06, 0, -0.56), true], [0.72, s(1.16, 0.1, -0.03, 0.08, 0, -0.5), false]] : [l[night % l.length].slice() as Cut, [0.55, [s(0.78, 0.1, -0.03, 0.18, -0.05, -0.5), s(0.6, 0.3, 0.12, 0.1, 0.1, -0.6), s(1.25, 0.8, 0.5, 0.08, -0.06, -0.3), s(0.9, 0.05, -0.06, 0.24, 0.07, -0.5)][night % 4], true]].map((c, i) => (i ? c : [0, c[1], true])) as Cut[]; };
/** 姿がはじめて変わる転生の前置き（秒）。膝をつく → いままでの姿を最初から順にたどって立ち上がる → 並んだ答えを見渡す。n は、たどる姿の数 */
export interface Lead { /** たどり始める */ from: number; /** 1つの姿にかける */ step: number; /** 見渡す */ hold: number; /** 前置きの全部 */ all: number }
export const leadOf = (n: number): Lead => { const from = 3.8, step = n === 1 ? 1.6 : Math.max(0.5, 1.25 - n * 0.085), hold = 0.7; return { from, step, hold, all: from + n * step + hold }; };
/** ふつうの転生の前置き（秒）。何もかも止まり、手を止めて月を見上げる */
export const PAUSE = 1;
/** 前置きの構えを頭に付けて、もとの割合を後ろへずらす */
export const withLead = (cuts: Cut[], lead: number, body: number, night: number, first: boolean, from = 0, /** 翼があって、幅を取る姿か */ wide = false): Cut[] => {
  const all = lead + body, late = cuts.map((c): Cut => [(lead + c[0] * body) / all, c[1], c[2]]);
  if (!first) return [[0, [s(0.8, 0.08, -0.06, 0.26, 0.02, -0.5), s(1.4, 0.2, 0, 0.1, 0, -0.36), s(0.62, 0.3, 0.1, 0.24, -0.05, -0.6), s(1, 0.05, -0.08, 0.32, 0, -0.46)][night % 4], true], ...late];
  const k = wide ? 1.28 : 1; return [[0, s(1.5, 0.2, 0.02, 0.24, 0, -0.36), true], [(from * 0.5) / all, s(1.1 * k, 0.16, 0, 0.32, 0, -0.42), false], [from / all, s(0.74 * k, 0.14, 0, 0.36, 0, -0.52), true], [(from + 0.4) / all, s(1.02 * k, 0.12, -0.02, 0.36, 0, -0.44), false], ...late];
};
