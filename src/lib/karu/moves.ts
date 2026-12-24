/**
 * 主人公の歩き方と、ふだんの剣。姿（FORMS の番号）ごとに違う。技の構えは ./poses.ts の CASTING を使う。
 * 横から見る絵なので、振りは「上から前へ」「下から上へ」の縦の弧で組む（水平に振ると、刃が縮んで突いたように見える）。
 * 溜め（ゆっくり）→ 一瞬で振り抜く → 残る、の順。x は体の左、y は上、z は前（画面の右）。
 */
import { clamp01 } from '../env';
import { GUARD } from './poses';
import { mixPose, type Pose, type V3 } from './pose';

/** 0〜1 に収め、始まりと終わりをゆるやかにする */
export const smooth = (v: number) => { const u = clamp01(v); return u * u * (3 - 2 * u); };

type Key = [t: number, change: Partial<Pose>, how?: 'cut'];
export const track = (keys: Key[], base: Pose) => {
  let last = base; const l = keys.map(([t, c, how]) => ({ t, how, pose: (last = { ...last, ...c }) }));
  return (t: number): Pose => { for (let i = 1; i < l.length; i++) if (t <= l[i].t) { const u = (t - l[i - 1].t) / (l[i].t - l[i - 1].t); return mixPose(l[i - 1].pose, l[i].pose, l[i].how ? u : u * u * (3 - 2 * u)); } return l.at(-1)!.pose; };
};
const feet = (r: number, l: number, up = 0): Partial<Pose> => ({ fR: [-0.09, 0, r], fL: [0.09, up, l] });

/** 歩き方。hold は剣の持ち方、lean は前のめり、drop は腰の低さ、L は歩幅、lift は足の上げ方、sway は肩の振り */
interface Gait { hR: V3; blade: V3; hL?: V3; lean: number; drop: number; L: number; lift: number; sway: number; bob: number }
const GAITS: Gait[] = [
  { hR: [-0.16, -0.3, -0.08], blade: [-0.12, -0.42, -0.9], lean: 0.12, drop: 0.045, L: 0.25, lift: 0.1, sway: 0.22, bob: 0.022 }, // 剣を後ろへ流して、大股で歩く
  { hR: [-0.13, -0.03, 0.02], blade: [-0.06, 0.34, -0.94], lean: 0.14, drop: 0.05, L: 0.26, lift: 0.1, sway: 0.2, bob: 0.026 }, // 大剣を肩に担ぐ
  { hR: [-0.17, -0.3, -0.16], blade: [-0.1, -0.16, -0.98], lean: 0.26, drop: 0.085, L: 0.29, lift: 0.13, sway: 0.24, bob: 0.032 }, // 低く構えて、にじり寄る
  { hR: [-0.15, -0.31, -0.14], blade: [-0.06, -0.44, -0.9], lean: 0.24, drop: 0.075, L: 0.23, lift: 0.08, sway: 0.14, bob: 0.04 }, // 鉄塊を引きずる
  { hR: [-0.18, -0.29, 0.06], blade: [-0.14, -0.5, 0.6], hL: [0.17, -0.27, 0.16], lean: 0.44, drop: 0.125, L: 0.31, lift: 0.14, sway: 0.28, bob: 0.036 }, // 獣のように、低く這う
  { hR: [-0.12, -0.12, 0.08], blade: [-0.05, 0.62, -0.78], hL: [0.1, -0.24, 0.1], lean: 0.08, drop: 0.035, L: 0.2, lift: 0.05, sway: 0.1, bob: 0.008 }, // 鎌を負って、滑るように
  { hR: [-0.2, -0.3, 0.1], blade: [-0.2, -0.62, 0.72], lean: 0.05, drop: 0.035, L: 0.25, lift: 0.08, sway: 0.16, bob: 0.016 }, // 剣先を下げ、悠々と
  { hR: [-0.2, -0.28, -0.12], blade: [-0.16, -0.5, -0.82], hL: [0.17, -0.26, -0.14], lean: 0.2, drop: 0.06, L: 0.28, lift: 0.13, sway: 0.2, bob: 0.02 },
  { hR: [-0.24, -0.2, -0.04], blade: [-0.3, -0.56, -0.72], hL: [0.24, -0.2, -0.04], lean: 0.2, drop: -0.01, L: 0, lift: 0, sway: 0.03, bob: 0.012 }, // 浮いて進む
  { hR: [-0.22, -0.26, 0.04], blade: [-0.2, -0.8, 0.4], hL: [0.24, -0.16, -0.06], lean: 0.26, drop: -0.01, L: 0, lift: 0, sway: 0.03, bob: 0.014 },
  { hR: [-0.17, -0.33, 0.02], blade: [0, -1, 0], lean: 0.03, drop: 0.03, L: 0.22, lift: 0.06, sway: 0.12, bob: 0.01 }, // 何も持たず、静かに歩く
];
/** 足が床に着いている割合。大きいほど、両足で踏みしめる間が長く、重く見える */
const STANCE = 0.66;
/** 1歩。床に着いている間はまっすぐ後ろへ流れ（滑らない）、離れたら弧を描いて前へ出る */
const foot = (ph: number, x: number, g: Gait): V3 => { const u = ((ph / 6.2832) % 1 + 1) % 1; if (u < STANCE) return [x, 0, g.L * (1 - (u / STANCE) * 2)]; const s = (u - STANCE) / (1 - STANCE), e = s * s * (3 - 2 * s); return [x, Math.sin(Math.pow(s, 1.35) * Math.PI) * g.lift * 0.9 + (s < 0.35 ? s * 0.12 : (1 - s) * 0.064), g.L * (e * 2 - 1)]; }; // ゆっくり上げて、すとんと落とす
/** 進む幅 1 あたりの、足の運び。歩幅から決まるので、足が滑らない */
export const strideOf = (form: number) => { const l = GAITS[form].L; return l ? (3 * 0.25 * STANCE) / (0.56 * l) : 1.6; };
export function gait(phase: number, form: number, time: number): Pose {
  const g = GAITS[form], s = Math.sin(phase), c2 = Math.cos(phase * 2), fly = !g.L, w = Math.sin(time * 1.7);
  // 重み。足が着いた瞬間に腰が落ち、上体と剣が遅れてついてくる
  const beat = (((phase / Math.PI) % 1) + 1) % 1, drop = (u: number) => { const q = (((beat - u) % 1) + 1) % 1; return q < 0.16 ? (q / 0.16) ** 2 * (3 - q / 0.08) : (1 - (q - 0.16) / 0.84) ** 2; }, sink = fly ? 0 : drop(0), lag = fly ? 0 : drop(0.09);
  return {
    ...GUARD, hip: [fly ? 0 : s * 0.018, -g.drop + (fly ? w * g.bob : g.bob * 0.7 - sink * g.bob * 2.1), g.lean * 0.05], hipR: [g.lean * 0.62 + sink * 0.04, -s * g.sway * 0.55, fly ? 0 : s * 0.05], chestR: [g.lean * 0.38 + 0.07 * lag, s * g.sway, fly ? 0 : -s * 0.05], headR: [-g.lean * 0.62 - 0.05 * lag, -s * g.sway * 0.4, 0],
    fR: fly ? [-0.05, 0.13 + w * 0.01, -0.13] : foot(phase, -0.05, g), fL: fly ? [0.06, 0.07 - w * 0.012, -0.04] : foot(phase + Math.PI, 0.05, g),
    hR: [g.hR[0], g.hR[1] + (fly ? c2 * 0.6 : 0.5 - lag * 1.5) * g.bob, g.hR[2] - s * g.sway * 0.14], blade: [g.blade[0], g.blade[1] - lag * 0.07, g.blade[2]], hL: g.hL ? [g.hL[0], g.hL[1], g.hL[2] + s * g.sway * 0.2] : [0.16, -0.3 + Math.abs(s) * 0.03, s * g.L * 0.75 + 0.03], two: 0, turn: 0,
  };
}

/** 押されている間の構え。腰を落とし、剣を前に立てて、相手から目を離さない。back なら、かかとから下がる */
export function guard(phase: number, form: number, time: number, back: boolean): Pose {
  const g = gait(phase, form, time), b = Math.sin(time * 3.1) * 0.012, half = (p: V3): V3 => [p[0] * 1.3, p[1] * 0.6, p[2] * 0.62]; const r = half(g.fR), l = half(g.fL);
  return { ...g, hip: [0, -0.12 + b, back ? -0.07 : 0.02], hipR: [back ? -0.04 : 0.16, -0.42, 0], chestR: [back ? 0.16 : 0.12, -0.3, 0], headR: [-0.02, 0.5, 0], fR: [r[0], r[1], r[2] - 0.13], fL: [l[0], l[1], l[2] + 0.14], hR: [-0.05, -0.1 + b, 0.27], hL: [0.04, -0.16 + b, 0.22], blade: [0.04, 0.8, 0.58], two: 1 };
}
/** 受ける（剣を横にして弾く）か、かわす（上体を反らせて跳びのく） */
export const parry = (form: number, dodge: boolean) => { const g = guard(0.6, form, 0, false), end: Key = [1, { ...g }]; return dodge
  ? track([[0, {}], [0.3, { hip: [0, -0.02, -0.24], hipR: [-0.34, -0.2, 0], chestR: [-0.4, -0.2, 0], headR: [0.4, 0.3, 0], hR: [-0.2, -0.24, 0.04], blade: [-0.3, -0.6, 0.6], two: 0, hL: [0.3, 0, 0.2], ...feet(-0.05, 0.34, 0.2) }, 'cut'], [0.7, { hip: [0, -0.16, -0.12], hipR: [0.2, -0.2, 0], chestR: [0.1, -0.2, 0] }], end], g)
  : track([[0, {}], [0.16, { hip: [0, -0.16, -0.05], hipR: [-0.04, -0.2, 0], chestR: [-0.1, -0.1, 0], hR: [-0.06, 0.06, 0.32], hL: [0.14, 0.08, 0.3], blade: [0.5, 0.72, 0.3], two: 0.6 }, 'cut'], [0.34, { hip: [0, -0.1, 0.12], hipR: [0.22, 0.1, 0], hR: [-0.02, 0.2, 0.36], blade: [0.2, 0.5, 0.84] }, 'cut'], [0.6, {}], end], g); };

/** 静けさの間の歩き方。群れが畏れている間、剣を構えずに、ゆっくり通る。胸の前に剣を立てる / 剣先を引きずる / 両腕を開いて浮く / 何もしない */
const VERTICAL: Partial<Pose> = { hR: [-0.03, -0.17, 0.25], hL: [0.05, -0.23, 0.24], blade: [0, 1, 0.05], two: 1 }, DRAG: Partial<Pose> = { hR: [-0.19, -0.33, -0.1], hL: [0.17, -0.33, 0], blade: [-0.12, -0.5, -0.86] }, OPEN: Partial<Pose> = { hR: [-0.34, -0.1, 0.06], hL: [0.34, -0.08, 0.1], blade: [-0.42, -0.88, 0.1], chestR: [-0.16, 0, 0], headR: [-0.1, 0, 0] };
const SOLEMN = [VERTICAL, VERTICAL, DRAG, DRAG, DRAG, VERTICAL, DRAG, OPEN, OPEN, OPEN, {}];
export function solemn(phase: number, form: number, time: number): Pose {
  const g = gait(phase, form, time), k = 0.25, w = Math.sin(time * 0.9) * 0.01, hold = SOLEMN[form] ?? {}, lift = (p: V3): V3 => [p[0], p[1] + w, p[2]];
  const o: Pose = { ...g, hipR: [g.hipR[0] * k, g.hipR[1] * 0.4, 0], chestR: [g.chestR[0] * k, g.chestR[1] * 0.4, 0], headR: [0.12, 0, 0], ...hold }; return { ...o, hR: lift(o.hR), hL: lift(o.hL) };
}

/* ── ふだんの剣 ── */
export type Cut = 'down' | 'up' | 'around' | 'thrust' | 'slam' | 'back';
export interface Move { pose: (t: number) => Pose; len: number; hits: [at: number, cut: Cut][]; hop?: number; /** 宙返り。[始まり, 終わり] */ flip?: [number, number] }
const HIGH: Partial<Pose> = { hip: [0, -0.04, -0.09], hipR: [-0.12, -0.5, 0], chestR: [-0.22, -0.45, 0], headR: [0.18, 0.4, 0], hR: [-0.1, 0.2, -0.1], blade: [-0.12, 0.42, -0.9], two: 0.9, ...feet(-0.2, 0.1) };
const LOW: Partial<Pose> = { hip: [0, -0.19, 0.2], hipR: [0.42, 0.35, 0], chestR: [0.3, 0.35, 0], headR: [-0.35, -0.2, 0], hR: [0.02, -0.2, 0.31], blade: [0.08, -0.34, 0.94], ...feet(-0.32, 0.38) };
const make = (form: number): Record<'cleave' | 'rise' | 'slam' | 'lunge' | 'wheel' | 'leap' | 'pounce' | 'back' | 'one' | 'two' | 'palm', Move> => {
  const g = gait(0.6, form, 0), end: Key = [1, { ...g, turn: 0 }], k = (l: Key[]) => track([[0, {}], ...l, end], g), full: Key = [1, { ...g, turn: 6.2832 }];
  return {
    // 背中から振りかぶり、踏み込んで前へ断つ
    cleave: { len: 0.78, hits: [[0.44, 'down']], pose: k([[0.27, HIGH], [0.36, { hR: [-0.09, 0.25, -0.12], blade: [-0.08, 0.24, -0.97], fL: [0.09, 0.1, 0.18] }], [0.42, { hip: [0, -0.08, 0.08], hipR: [0.12, 0, 0], chestR: [0.05, 0, 0], hR: [-0.05, 0.2, 0.18], blade: [0, 0.95, 0.4], ...feet(-0.26, 0.32) }, 'cut'], [0.48, LOW, 'cut'], [0.56, { hR: [0.07, -0.34, 0.12], blade: [0.12, -0.8, -0.1] }, 'cut'], [0.76, { hip: [0, -0.2, 0.2], blade: [0.14, -0.7, -0.4] }]]) },
    // 後ろの低い所から、伸び上がって斬り上げる
    rise: { len: 0.72, hits: [[0.4, 'up']], pose: k([[0.25, { hip: [0, -0.2, -0.04], hipR: [0.4, 0.45, 0], chestR: [0.24, 0.45, 0], headR: [-0.4, -0.3, 0], hR: [-0.03, -0.34, -0.08], blade: [0.08, -0.34, -0.94], two: 0.7, ...feet(-0.28, 0.2) }], [0.36, { hip: [0, -0.13, 0.1], hipR: [0.2, 0, 0], chestR: [0.05, 0, 0], hR: [-0.04, -0.28, 0.2], blade: [0, -0.7, 0.7], ...feet(-0.3, 0.32) }, 'cut'], [0.42, { hip: [0, 0.035, 0.17], hipR: [-0.12, -0.3, 0], chestR: [-0.26, -0.35, 0], headR: [0.1, 0.2, 0], hR: [-0.09, 0.14, 0.27], blade: [-0.08, 0.72, 0.7] }, 'cut'], [0.52, { hR: [-0.11, 0.27, 0.06], blade: [-0.1, 0.95, -0.3] }], [0.74, { hip: [0, 0, 0.15] }]]) },
    // 両手で真上へ構え、石畳ごと叩き割る
    slam: { len: 1.0, hits: [[0.5, 'slam']], pose: k([[0.3, { ...HIGH, two: 1, hR: [-0.04, 0.3, -0.05], blade: [-0.02, 0.2, -0.98], hipR: [-0.2, -0.1, 0], chestR: [-0.34, -0.1, 0] }], [0.41, { hip: [0, 0.03, -0.05], fL: [0.09, 0.16, 0.2] }], [0.47, { hip: [0, -0.08, 0.1], hipR: [0.2, 0, 0], chestR: [0.1, 0, 0], hR: [-0.02, 0.24, 0.2], blade: [0, 0.9, 0.5], ...feet(-0.26, 0.34) }, 'cut'], [0.52, { ...LOW, hip: [0, -0.23, 0.18], hipR: [0.55, 0.05, 0], chestR: [0.45, 0.05, 0], hR: [0, -0.28, 0.3], blade: [0, -0.42, 0.9], two: 1 }, 'cut'], [0.78, { hip: [0, -0.24, 0.18] }]]) },
    // 体ごと飛び込んで突く
    lunge: { len: 0.7, hits: [[0.4, 'thrust']], pose: k([[0.28, { hip: [0, -0.15, -0.14], hipR: [0.2, -0.7, 0], chestR: [0.05, -0.45, 0], headR: [-0.15, 0.6, 0], hR: [-0.16, -0.08, -0.16], hL: [0.1, -0.06, 0.32], blade: [0.02, 0.04, 1], ...feet(-0.26, 0.08) }], [0.39, { hip: [0, -0.2, 0.3], hipR: [0.5, 0.45, 0], chestR: [0.18, 0.45, 0], headR: [-0.4, -0.5, 0], hR: [-0.03, -0.03, 0.4], hL: [0.2, -0.16, -0.26], ...feet(-0.34, 0.5) }, 'cut'], [0.66, { hip: [0, -0.21, 0.33] }]]) },
    // 踏み込みながら、二回まわって刈る
    wheel: { len: 0.95, hits: [[0.36, 'around'], [0.6, 'around']], pose: track([[0, {}], [0.2, { ...HIGH, hip: [0, -0.15, -0.04], hR: [-0.24, -0.12, -0.1], blade: [-0.6, 0.1, -0.8], two: 0.3 }], [0.42, { hip: [0, -0.16, 0.06], hipR: [0.22, 0.3, 0], chestR: [0.14, 0.3, 0], hR: [-0.12, -0.14, 0.3], blade: [-0.2, 0.02, 0.98], turn: 3.4, ...feet(0.1, -0.1) }, 'cut'], [0.66, { hip: [0, -0.17, 0.14], hR: [0.02, -0.18, 0.32], blade: [0.2, -0.1, 0.97], turn: 6.2832, ...feet(-0.28, 0.34) }, 'cut'], [0.82, { hR: [0.1, -0.26, 0.2], blade: [0.3, -0.7, 0.3] }], full], g) },
    // 跳んで、宙返りの勢いごと振り下ろす
    leap: { len: 1.05, hop: 1.5, flip: [0.18, 0.5], hits: [[0.36, 'around'], [0.56, 'slam']], pose: k([[0.14, { hip: [0, -0.22, -0.04], hipR: [0.5, 0, 0], hR: [-0.1, -0.3, -0.12], blade: [-0.05, -0.2, -0.98], ...feet(-0.12, 0.12) }], [0.3, { hip: [0, 0.02, 0], hipR: [0.3, 0, 0], chestR: [0.3, 0, 0], hR: [-0.06, -0.02, 0.3], blade: [0, 0.3, 0.95], two: 1, fR: [-0.08, 0.32, 0.06], fL: [0.08, 0.26, 0.16] }], [0.46, { hipR: [-0.1, 0, 0], chestR: [-0.2, 0, 0], hR: [-0.04, 0.28, 0], blade: [0, 0.4, -0.9], fR: [-0.08, 0.2, -0.16], fL: [0.08, 0.24, 0.14] }], [0.57, { ...LOW, hip: [0, -0.24, 0.16], hipR: [0.55, 0, 0], hR: [0, -0.28, 0.3], blade: [0, -0.44, 0.9], two: 1 }, 'cut'], [0.8, {}]]) },
    // 四つ足で溜め、飛びかかって左右の爪のように裂く
    pounce: { len: 0.82, hop: 0.45, hits: [[0.34, 'down'], [0.52, 'up']], pose: k([[0.18, { hip: [0, -0.26, -0.14], hipR: [0.85, 0, 0], chestR: [0.2, 0, 0], headR: [-0.9, 0, 0], hR: [-0.15, -0.14, -0.1], hL: [0.14, -0.3, 0.2], blade: [-0.2, 0.5, -0.8], ...feet(-0.3, 0.08) }], [0.36, { hip: [0, -0.12, 0.28], hipR: [0.7, 0.4, 0], chestR: [0.2, 0.4, 0], hR: [0.02, -0.18, 0.33], blade: [0.1, -0.5, 0.85], ...feet(-0.4, 0.3) }, 'cut'], [0.42, { hR: [0.06, -0.32, 0.06], blade: [0.1, -0.7, -0.6] }, 'cut'], [0.54, { hip: [0, -0.08, 0.32], hipR: [0.3, -0.3, 0], hR: [-0.08, 0.14, 0.28], blade: [-0.1, 0.8, 0.5], hL: [0.2, -0.05, -0.2], ...feet(-0.2, 0.42) }, 'cut'], [0.74, { hR: [-0.12, 0.2, 0.05], blade: [-0.12, 0.9, -0.4] }]]) },
    // 振り向きざまに、後ろをまとめて払う
    back: { len: 0.74, hits: [[0.4, 'back']], pose: track([[0, {}], [0.22, { hip: [0, -0.16, 0.02], hipR: [0.3, 0.5, 0], chestR: [0.2, 0.5, 0], hR: [0.02, -0.26, -0.06], blade: [0.3, -0.2, -0.9], turn: 1.2, two: 0.4, ...feet(-0.18, 0.18) }], [0.42, { hip: [0, -0.13, 0.12], hipR: [0.1, -0.3, 0], chestR: [0, -0.4, 0], hR: [-0.08, 0.02, 0.32], blade: [-0.1, 0.3, 0.95], turn: 3.1416, ...feet(-0.26, 0.32) }, 'cut'], [0.62, { hR: [-0.14, 0.16, 0.12], blade: [-0.2, 0.9, -0.2] }], [0.86, { turn: 5.9 }], full], g) },
    // 片手で、指揮をするように
    one: { len: 0.62, hits: [[0.36, 'up']], pose: k([[0.2, { hipR: [0.1, 0.4, 0], chestR: [0, 0.4, 0], hR: [0.02, -0.3, 0.02], blade: [0.1, -0.7, -0.7] }], [0.38, { hipR: [0, -0.3, 0], chestR: [-0.2, -0.4, 0], hR: [-0.16, 0.24, 0.24], blade: [-0.1, 0.7, 0.72], hL: [0.24, -0.16, -0.2] }, 'cut'], [0.7, { hR: [-0.2, 0.3, 0.1], blade: [-0.2, 0.95, 0] }]]) },
    two: { len: 0.62, hits: [[0.36, 'down']], pose: k([[0.2, { hipR: [0, -0.4, 0], chestR: [-0.2, -0.4, 0], hR: [-0.18, 0.28, 0], blade: [-0.1, 0.8, -0.6] }], [0.38, { hipR: [0.24, 0.3, 0], chestR: [0.2, 0.4, 0], hR: [0, -0.1, 0.34], blade: [0.05, -0.1, 1], hL: [0.26, -0.1, -0.16] }, 'cut'], [0.7, { hR: [0.05, -0.28, 0.24], blade: [0.1, -0.8, 0.5] }]]) },
    // 掌を、前へ置くだけ
    palm: { len: 0.7, hits: [[0.4, 'thrust']], pose: k([[0.26, { hip: [0, -0.06, -0.06], hipR: [0, -0.4, 0], chestR: [0, -0.3, 0], hR: [-0.14, -0.1, -0.02] }], [0.4, { hip: [0, -0.09, 0.1], hipR: [0.12, 0.3, 0], chestR: [0.08, 0.4, 0], hR: [-0.02, 0, 0.36], blade: [0, 0, 1], ...feet(-0.2, 0.24) }, 'cut'], [0.72, {}]]) },
  };
};
const ORDER: (keyof ReturnType<typeof make>)[][] = [
  ['cleave', 'rise', 'lunge', 'slam', 'wheel'], ['cleave', 'rise', 'wheel', 'slam', 'leap'], ['leap', 'rise', 'cleave', 'lunge', 'wheel'], ['slam', 'cleave', 'wheel', 'slam', 'leap'], ['pounce', 'wheel', 'pounce', 'leap', 'rise'],
  ['wheel', 'rise', 'cleave', 'wheel', 'leap'], ['cleave', 'lunge', 'rise', 'leap', 'wheel'], ['one', 'two', 'lunge', 'leap', 'wheel'], ['two', 'one', 'wheel', 'lunge', 'leap'], ['one', 'two', 'lunge', 'wheel', 'leap'], ['palm', 'one', 'palm', 'two', 'wheel'],
];
const made = new Map<number, ReturnType<typeof make>>(), of = (f: number) => { let m = made.get(f); if (!m) made.set(f, (m = make(f))); return m; };
/** 転生のときの体。力が抜けて浮き、丸まり、弾けるように開く。t は 0〜1、at は姿が変わる割合 */
export const ascend = (form: number, at: number) => { const g = gait(0.6, form, 0), curl: Partial<Pose> = { hip: [0, 0.16, 0], hipR: [0.5, 0, 0], chestR: [0.55, 0, 0], headR: [0.5, 0, 0], hR: [-0.06, -0.12, 0.2], hL: [0.06, -0.12, 0.2], blade: [-0.1, -0.95, 0.2], fR: [-0.07, 0.3, 0.02], fL: [0.07, 0.36, 0.14], two: 0 }, wide: Partial<Pose> = { hip: [0, 0.34, 0], hipR: [-0.2, 0, 0], chestR: [-0.45, 0, 0], headR: [-0.35, 0, 0], hR: [-0.3, 0.02, -0.1], hL: [0.3, 0.02, 0.24], blade: [-0.5, -0.5, -0.7], fR: [-0.07, 0.16, -0.16], fL: [0.07, 0.24, 0.04] };
  return track([[0, {}], [at * 0.35, { ...wide, hip: [0, 0.1, 0] }], [at * 0.8, curl], [at - 0.01, { ...curl, hip: [0, 0.22, 0] }], [at + 0.025, wide, 'cut'], [Math.min(0.92, at + 0.2), { ...wide, hip: [0, 0.3, 0] }], [1, g]], g); };
/** n 回目の振り。known は、いま使える型の数 */
export const swing = (form: number, n: number, known: number): Move => of(form)[ORDER[form][n % Math.min(known, 5)]];
export const behind = (form: number): Move => of(form).back;
