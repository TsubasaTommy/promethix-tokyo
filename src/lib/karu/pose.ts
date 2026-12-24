/** 姿勢の形と、混ぜ方。three.js を使わない側（src/lib/karu/）からも読む */
export type V3 = [number, number, number];
export interface Pose {
  /** 腰の位置のずれと、向き（前へ倒す・左へひねる・左へ傾ける） */
  hip: V3; hipR: V3;
  chestR: V3; headR: V3;
  /** 手の位置。両肩の真ん中から */
  hR: V3; hL: V3;
  /** 刃の向き */
  blade: V3;
  /** 足の位置（床の上）と、上げる高さ */
  fR: V3; fL: V3;
  /** 1 なら左手も柄を握る */
  two: number;
  /** 体ごと回る角度（回転斬り用） */
  turn: number;
}
export const mixPose = (a: Pose, b: Pose, k: number): Pose => {
  const m = (x: V3, y: V3): V3 => [x[0] + (y[0] - x[0]) * k, x[1] + (y[1] - x[1]) * k, x[2] + (y[2] - x[2]) * k];
  return {
    hip: m(a.hip, b.hip), hipR: m(a.hipR, b.hipR), chestR: m(a.chestR, b.chestR), headR: m(a.headR, b.headR), hR: m(a.hR, b.hR), hL: m(a.hL, b.hL),
    blade: m(a.blade, b.blade), fR: m(a.fR, b.fR), fL: m(a.fL, b.fL), two: a.two + (b.two - a.two) * k, turn: a.turn + (b.turn - a.turn) * k,
  };
};
