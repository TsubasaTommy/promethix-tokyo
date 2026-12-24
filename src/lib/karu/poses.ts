/**
 * 動きの見本帳。時刻（0〜1）ごとの姿勢を並べ、あいだを補う。
 * 溜め → 一瞬で振り抜く → 残る、の順に組む。振り抜く区間だけ snap を付け、加速してから止める。
 * x は体の左、y は上、z は前。手は両肩の真ん中から（背の高さが1）。
 */
import { mixPose, type Pose, type V3 } from './pose';
/** 姿の見本の鍵（karu/data.ts の動きと技の名前を渡す） */
type MotionId = string;
type SkillId = string;

const GUARD: Pose = {
  hip: [0, -0.035, 0], hipR: [0.06, 0.35, 0], chestR: [0.1, 0.12, 0], headR: [0.05, 0, 0],
  hR: [-0.14, -0.27, 0.16], hL: [0.16, -0.26, 0.12], blade: [-0.12, 0.35, 0.95],
  fR: [-0.1, 0, -0.12], fL: [0.1, 0, 0.12], two: 0, turn: 0,
};
/** 肩に担いで歩く */
const CARRY: Pose = { ...GUARD, hipR: [0.05, 0, 0], chestR: [0.06, 0, 0], hR: [-0.17, -0.22, 0.12], hL: [0.17, -0.33, 0.02], blade: [-0.2, -0.72, -0.66], fR: [-0.06, 0, 0], fL: [0.06, 0, 0] };

type Key = [t: number, change: Partial<Pose>, snap?: 1];
const track = (keys: Key[], base = GUARD) => {
  let last: Pose = base;
  const l = keys.map(([t, c, snap]) => ({ t, pose: (last = { ...last, ...c }), snap: snap ?? 0 }));
  return (t: number): Pose => {
    if (t <= l[0].t) return l[0].pose;
    for (let i = 1; i < l.length; i++) {
      if (t > l[i].t) continue;
      const u = (t - l[i - 1].t) / (l[i].t - l[i - 1].t);
      return mixPose(l[i - 1].pose, l[i].pose, l[i].snap ? u * u * (2 - u) : u * u * (3 - 2 * u));
    }
    return l[l.length - 1].pose;
  };
};
const step = (r: number, l: number): Partial<Pose> => ({ fR: [-0.115, 0, r] as V3, fL: [0.115, 0, l] as V3 });

export const SWING: Record<MotionId, (t: number) => Pose> = {
  sweep: track([
    [0, {}],
    [0.32, { hip: [0, -0.07, -0.05], hipR: [0.05, -0.7, 0], chestR: [0.05, -0.65, 0], hR: [-0.27, -0.12, -0.1], blade: [-0.75, 0.25, -0.75], two: 0.4, ...step(-0.18, 0.14) }],
    [0.45, { hip: [0, -0.1, 0.12], hipR: [0.15, 0.6, 0], chestR: [0.12, 0.7, 0.05], hR: [0.12, -0.17, 0.3], blade: [0.75, -0.08, 0.66], ...step(-0.16, 0.3) }, 1],
    [0.7, { hipR: [0.15, 0.75, 0], chestR: [0.12, 0.85, 0.05], hR: [0.2, -0.17, 0.2], blade: [0.98, -0.05, -0.2] }],
    [1, { ...GUARD }],
  ]),
  rise: track([
    [0, {}],
    [0.3, { hip: [0, -0.16, -0.02], hipR: [0.3, 0.6, 0], chestR: [0.3, 0.6, 0], hR: [0.1, -0.36, 0.05], blade: [0.7, -0.55, -0.45], two: 0.8, ...step(-0.2, 0.16) }],
    [0.42, { hip: [0, -0.01, 0.1], hipR: [-0.12, -0.35, 0], chestR: [-0.2, -0.4, 0], hR: [-0.18, 0.18, 0.2], blade: [-0.45, 0.85, 0.4], ...step(-0.06, 0.22) }, 1],
    [0.68, { hR: [-0.22, 0.22, 0.08], blade: [-0.6, 0.72, -0.4], chestR: [-0.24, -0.55, 0] }],
    [1, { ...GUARD }],
  ]),
  spin: track([
    [0, {}],
    [0.24, { hip: [0, -0.13, 0], hipR: [0.12, -0.9, 0], chestR: [0.1, -0.6, 0], hR: [-0.26, -0.18, 0], blade: [-0.8, 0, -0.6], two: 0, ...step(-0.2, 0.16) }],
    [0.42, { hipR: [0.12, 0, 0], turn: 2.6, chestR: [0.12, 0.3, 0], hR: [-0.27, -0.16, 0.16], blade: [-0.5, 0.05, 0.86], ...step(0.05, -0.05) }, 1],
    [0.66, { hip: [0, -0.15, 0.08], hipR: [0.15, 0.5, 0], turn: 6.283, chestR: [0.15, 0.7, 0], hR: [0.1, -0.2, 0.3], blade: [0.7, 0, 0.7], ...step(-0.2, 0.28) }, 1],
    [0.82, { hipR: [0.15, 0.7, 0], blade: [0.95, 0, -0.2], hR: [0.18, -0.2, 0.2] }],
    [1, { ...GUARD, turn: 6.283 }],
  ]),
  thrust: track([
    [0, {}],
    [0.28, { hip: [0, -0.12, -0.12], hipR: [0.08, -0.8, 0], chestR: [0.02, -0.5, 0], hR: [-0.2, -0.12, -0.16], hL: [0.12, -0.1, 0.3], blade: [0.05, 0.02, 1], two: 0, ...step(-0.24, 0.12) }],
    [0.4, { hip: [0, -0.15, 0.26], hipR: [0.28, 0.55, 0], chestR: [0.2, 0.5, 0], hR: [-0.03, -0.06, 0.4], hL: [0.24, -0.18, -0.2], blade: [0.02, 0, 1], ...step(-0.26, 0.48) }, 1],
    [0.66, { hip: [0, -0.15, 0.28] }],
    [1, { ...GUARD }],
  ]),
  slam: track([
    [0, {}],
    [0.34, { hip: [0, 0.02, -0.06], hipR: [-0.18, -0.1, 0], chestR: [-0.35, -0.1, 0], hR: [-0.06, 0.3, -0.02], blade: [-0.05, 0.35, -0.95], two: 1, ...step(-0.16, 0.1) }],
    [0.44, { hip: [0, 0.03, -0.04], fL: [0.1, 0.12, 0.2] }],
    [0.57, { hip: [0, -0.2, 0.16], hipR: [0.45, 0.1, 0], chestR: [0.5, 0.1, 0], hR: [-0.02, -0.26, 0.3], blade: [0, -0.5, 0.88], ...step(-0.22, 0.34) }, 1],
    [0.8, { hip: [0, -0.21, 0.16] }],
    [1, { ...GUARD }],
  ]),
};

export const CASTING: Record<SkillId, (t: number) => Pose> = {
  kabuto: track([
    [0, {}],
    [0.16, { hip: [0, -0.2, -0.05], hipR: [0.3, 0, 0], chestR: [0.25, 0, 0], hR: [-0.1, -0.3, 0.1], blade: [0, -0.3, -0.9], two: 0.6 }],
    [0.32, { hip: [0, 0.05, 0], hipR: [-0.35, 0, 0], chestR: [-0.45, 0, 0], hR: [-0.04, 0.32, -0.04], blade: [0, 0.1, -1], two: 1, fR: [-0.08, 0.16, -0.2], fL: [0.08, 0.2, 0.08] }],
    [0.42, { blade: [0, 0, -1] }],
    [0.52, { hip: [0, -0.25, 0.08], hipR: [0.55, 0, 0], chestR: [0.55, 0, 0], hR: [0, -0.28, 0.28], blade: [0, -0.55, 0.84], ...step(-0.2, 0.26) }, 1],
    [0.8, {}],
    [1, { ...GUARD }],
  ]),
  kuruma: track([
    [0, {}],
    [0.12, { hip: [0, -0.14, 0], hipR: [0.1, -1, 0], hR: [-0.27, -0.15, 0.05], blade: [-0.9, 0, -0.3], two: 0 }],
    [0.92, { hip: [0, -0.12, 0], hipR: [0.14, 0, 0], turn: 25.13, hR: [-0.28, -0.14, 0.1], blade: [-0.95, 0.02, 0.3], hL: [0.26, -0.15, 0], fR: [-0.13, 0, 0], fL: [0.13, 0, 0] }],
    [1, { ...GUARD, turn: 25.13 }],
  ]),
  sekka: track([
    [0, {}],
    [0.25, { hip: [0, -0.2, -0.1], hipR: [0.4, -0.5, 0], chestR: [0.2, -0.4, 0], hR: [-0.2, -0.2, -0.16], blade: [0.05, 0, 1], ...step(-0.3, 0.16) }],
    [0.36, { hip: [0, -0.2, 0.2], hipR: [0.6, 0.4, 0], chestR: [0.2, 0.4, 0], hR: [-0.03, -0.05, 0.4], hL: [0.26, -0.1, -0.24], ...step(-0.36, 0.44) }, 1],
    [0.8, {}],
    [1, { ...GUARD }],
  ]),
  jakou: track([
    [0, {}],
    [0.12, { hipR: [0.05, 0.9, 0], chestR: [0, 0.5, 0], hL: [0.3, 0, -0.12], hR: [-0.2, -0.3, 0.05] }],
    [0.22, { hip: [0, -0.1, 0.1], hipR: [0.2, -0.5, 0], chestR: [0.15, -0.5, 0], hL: [0.02, 0, 0.42], ...step(-0.22, 0.26) }, 1],
    [0.4, { hip: [0, -0.12, -0.04], hipR: [-0.1, 0.6, 0], chestR: [-0.1, 0.4, 0], hL: [0.24, -0.26, -0.1], hR: [-0.27, -0.05, -0.1], blade: [-0.8, 0.3, -0.6] }],
    [0.55, { hipR: [0.1, -0.7, 0], chestR: [0, -0.6, 0], blade: [-0.8, 0.2, -0.8] }],
    [0.66, { hip: [0, -0.12, 0.14], hipR: [0.2, 0.7, 0], chestR: [0.15, 0.8, 0], hR: [0.16, -0.17, 0.28], blade: [0.85, 0, 0.5], hL: [0.28, -0.2, -0.05], ...step(-0.2, 0.32) }, 1],
    [0.82, { blade: [0.98, 0, -0.3], hR: [0.22, -0.17, 0.16] }],
    [1, { ...GUARD }],
  ]),
  shigure: track([
    [0, {}],
    [0.35, { hip: [0, -0.1, -0.08], hipR: [-0.1, 0.9, 0], chestR: [-0.2, 0.5, 0], hL: [0.2, -0.1, -0.28] }],
    [0.55, { hip: [0, -0.03, 0.06], hipR: [0.05, -0.5, 0], chestR: [-0.12, -0.5, 0], hL: [0.05, 0.36, 0.22] }, 1],
    [0.8, {}],
    [1, { ...GUARD }],
  ]),
  hasami: track([
    [0, {}],
    [0.3, { hip: [0, -0.24, 0.02], hipR: [0.5, 0.4, 0], chestR: [0.4, 0.3, 0], hL: [0.08, -0.32, 0.18] }],
    [0.55, { hipR: [0.5, -0.3, 0], hL: [0.02, -0.26, 0.4], hip: [0, -0.24, 0.1], ...step(-0.22, 0.24) }, 1],
    [1, { ...GUARD }],
  ]),
  bakurin: track([
    [0, {}],
    [0.2, { hip: [0, 0.01, -0.07], hipR: [-0.2, -0.2, 0], chestR: [-0.35, -0.2, 0], hR: [-0.08, 0.3, -0.02], blade: [-0.1, 0.3, -0.95], two: 1, ...step(-0.18, 0.1) }],
    [0.36, { hip: [0, -0.23, 0.14], hipR: [0.5, 0.15, 0], chestR: [0.5, 0.1, 0], hR: [-0.02, -0.27, 0.3], blade: [0, -0.5, 0.88], ...step(-0.22, 0.34) }, 1],
    [0.78, {}],
    [1, { ...GUARD }],
  ]),
  senjin: (t) => {
    // 鞘に納めるように構え、消えるような速さで何度も振る
    if (t < 0.14 || t > 0.9) return SENJIN(t);
    const k = (t - 0.14) * 26, a = Math.floor(k), f = k - a;
    const p = (i: number): Partial<Pose> => {
      const s = i % 2 ? 1 : -1, h = Math.sin(i * 2.4);
      return { hR: [s * 0.2, -0.1 + h * 0.2, 0.26], blade: [s * 0.95, h * 0.6, 0.35], hipR: [0.15, s * 0.45, 0], chestR: [0.12, s * 0.5, 0] };
    };
    return mixPose({ ...SENJIN(0.14), ...p(a) }, { ...SENJIN(0.14), ...p(a + 1) }, f * f * (3 - 2 * f));
  },
  shukuchi: track([
    [0, {}],
    [0.3, { hip: [0, -0.23, -0.06], hipR: [0.5, -0.7, 0], chestR: [0.2, -0.4, 0], hR: [-0.1, -0.36, -0.1], blade: [0.3, 0, -0.95], two: 0.6, ...step(-0.32, 0.2) }],
    [0.42, { hip: [0, -0.2, 0.1], hipR: [0.35, 0.5, 0], chestR: [0.2, 0.5, 0], hR: [-0.3, -0.12, 0.2], blade: [-0.7, 0.1, 0.7], ...step(-0.36, 0.4) }, 1],
    [0.72, { hipR: [0.05, 0.1, 0], hip: [0, -0.06, 0], chestR: [0, 0.1, 0], hR: [-0.18, -0.24, 0.1], blade: [-0.5, -0.8, 0.2], ...step(-0.1, 0.1) }],
    [1, { ...GUARD }],
  ]),
  zangetsu: track([
    [0, {}],
    [0.32, { hip: [0, -0.12, -0.08], hipR: [-0.05, -1, 0], chestR: [-0.1, -0.7, 0], hR: [-0.26, 0.1, -0.16], blade: [-0.5, 0.6, -0.8], two: 0.8, ...step(-0.24, 0.12) }],
    [0.44, { hip: [0, -0.16, 0.16], hipR: [0.3, 0.8, 0], chestR: [0.25, 0.8, 0], hR: [0.18, -0.26, 0.24], blade: [0.8, -0.4, 0.3], ...step(-0.2, 0.36) }, 1],
    [0.75, { blade: [0.9, -0.3, -0.3] }],
    [1, { ...GUARD }],
  ]),
};
const SENJIN = track([
  [0, {}],
  [0.14, { hip: [0, -0.13, 0.05], hipR: [0.2, -0.6, 0], chestR: [0.15, -0.4, 0], hR: [-0.1, -0.24, 0.1], blade: [-0.4, 0, -0.9], ...step(-0.22, 0.24) }],
  [0.9, { hip: [0, -0.13, 0.08] }],
  [1, { ...GUARD }],
]);

/** 立つ・歩く・走る。phase は歩幅ぶんの進み、run は 0（歩き）〜1（走り） */
export function stand(time: number, form: number): Pose {
  const b = Math.sin(time * 1.7);
  const p = { ...GUARD, hip: [0, GUARD.hip[1] - 0.006 + b * 0.004, 0] as V3, chestR: [0.1 + b * 0.02, 0.12, 0] as V3 };
  if (form === 0) return { ...p, hR: [-0.13, -0.28, 0.17], blade: [-0.1, 0.55, 0.8], two: 0.9 }; // 放浪騎士は、両手で構える
  if (form === 2) return { ...p, hipR: [0.02, 0.5, 0], hR: [-0.2, -0.33, 0.04], blade: [-0.35, -0.75, 0.45], hL: [0.17, -0.34, 0.02] }; // 竜騎士は、だらりと下げる
  return p;
}
export function walk(phase: number, run: number, form: number, base = CARRY): Pose {
  const s = Math.sin(phase), c = Math.cos(phase), L = 0.17 + run * 0.16;
  const foot = (a: number, x: number): V3 => [x, Math.max(0, Math.cos(a)) * (0.05 + run * 0.09), Math.sin(a) * L];
  const lean = 0.06 + run * 0.28;
  const p: Pose = {
    ...base,
    hip: [0, -0.02 - run * 0.05 + Math.abs(c) * 0.018, 0], hipR: [lean, s * 0.16, 0], chestR: [0.04 + run * 0.08, -s * 0.3, 0],
    fR: foot(phase, -0.055), fL: foot(phase + Math.PI, 0.055),
    hL: [0.18, -0.31 + Math.abs(s) * run * 0.08, s * (0.1 + run * 0.12) + 0.03],
  };
  if (form === 0) return { ...p, hR: [-0.19, -0.33, -s * 0.09 + 0.02], blade: [-0.15, -0.45, -0.7] };
  if (form === 2) return { ...p, hR: [-0.22, -0.3, -0.12], blade: [-0.3, -0.35, -0.9] };
  return { ...p, hR: [-0.17, -0.12, 0.14], blade: [-0.15, 0.35, -0.95] };
}

/** 住人。k は種類（FOES の並び）、reach は灯へ手を伸ばす強さ */
export function townsman(k: number, phase: number, time: number, reach: number, seed: number): Pose {
  const s = Math.sin(phase), l = [0.1, 0.2, 0.05, 0.11][k] ?? 0.1;
  const hunch = [0.3, 0.6, 0.12, 0.14][k] ?? 0.2;
  const wob = Math.sin(time * 1.9 + seed * 9);
  const foot = (a: number, x: number): V3 => [x, Math.max(0, Math.cos(a)) * 0.05, Math.sin(a) * l];
  const up = reach * (0.5 + 0.5 * Math.sin(time * 6 + seed * 20));
  const w = k === 3 ? 0.1 : 0.06;
  return {
    hip: [Math.cos(phase) * 0.012, -0.03 - (k === 1 ? 0.09 : 0) + Math.abs(Math.cos(phase)) * 0.012, 0], hipR: [hunch * 0.5, s * 0.12, wob * 0.05], chestR: [hunch * 0.5, -s * 0.2, wob * 0.08], headR: [0.1, wob * 0.25, wob * 0.22 + (seed - 0.5) * 0.5],
    hR: [-0.15, -0.3 + reach * 0.22 + up * 0.08, 0.1 + reach * 0.24 - s * 0.08], hL: [0.15, -0.29 + reach * 0.26 - up * 0.06, 0.12 + reach * 0.24 + s * 0.08],
    blade: [0, 1, 0], fR: foot(phase, -w), fL: foot(phase + Math.PI, w), two: 0, turn: 0,
  };
}
/** 飛ばされて手足が流れる */
export function tumble(t: number, seed: number): Pose {
  const a = Math.sin(t * 13 + seed * 7), b = Math.cos(t * 11 + seed * 5);
  return {
    hip: [0, 0, 0], hipR: [0, 0, 0], chestR: [-0.35 + a * 0.2, b * 0.4, 0], headR: [-0.4 + b * 0.3, a * 0.4, 0],
    hR: [-0.24 + a * 0.04, -0.12 + b * 0.12, 0.12 + a * 0.12], hL: [0.24 + b * 0.04, -0.16 + a * 0.12, 0.12 + b * 0.12], blade: [0, 1, 0],
    fR: [-0.12, 0.1 + b * 0.1, 0.12 + a * 0.16], fL: [0.12, 0.08 - b * 0.1, -0.06 - a * 0.16], two: 0, turn: 0,
  };
}
export { GUARD };
