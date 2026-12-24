/** 行列（列優先の 4×4）と、人の形の姿勢 */
import type { Him } from './game';
import type { Build } from './props';
import type { V3 } from './mesh';

export type Mat4 = Float32Array;
export const identity = (): Mat4 => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
export function mul(a: Mat4, b: Mat4, out: Mat4 = new Float32Array(16)): Mat4 {
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
    out[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
  }
  return out;
}
export const move = (x: number, y: number, z: number): Mat4 => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]);
export const scaling = (x: number, y = x, z = x): Mat4 => new Float32Array([x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, 0, 0, 0, 1]);
export const rotX = (a: number): Mat4 => {
  const [c, s] = [Math.cos(a), Math.sin(a)];
  return new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]);
};
export const rotY = (a: number): Mat4 => {
  const [c, s] = [Math.cos(a), Math.sin(a)];
  return new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]);
};
export const rotZ = (a: number): Mat4 => {
  const [c, s] = [Math.cos(a), Math.sin(a)];
  return new Float32Array([c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
};
export const chain = (...ms: Mat4[]): Mat4 => ms.reduce((a, b) => mul(a, b));
export function perspective(fov: number, aspect: number, near: number, far: number): Mat4 {
  const f = 1 / Math.tan(fov / 2);
  return new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, (2 * far * near) / (near - far), 0]);
}
/** カメラ。yaw 0 が北（-z）、増えると東へ */
export const camera = (eye: V3, yaw: number, pitch: number, roll = 0): Mat4 => chain(rotZ(-roll), rotX(-pitch), rotY(yaw), move(-eye[0], -eye[1], -eye[2]));
/** カメラの逆（目の前の座標 → 場所の座標） */
export const uncamera = (eye: V3, yaw: number, pitch: number, roll = 0): Mat4 => chain(move(...eye), rotY(-yaw), rotX(pitch), rotZ(roll));
export const apply = (m: Mat4, p: V3): V3 => [0, 1, 2].map((r) => m[r] * p[0] + m[4 + r] * p[1] + m[8 + r] * p[2] + m[12 + r]) as V3;

/** 視錐台の6面。箱が1つでも面の外側にあれば、見えない */
export function planes(vp: Mat4): number[][] {
  const row = (r: number) => [vp[r], vp[4 + r], vp[8 + r], vp[12 + r]];
  const w = row(3);
  return [0, 1, 2].flatMap((r) => [w.map((v, i) => v + row(r)[i]), w.map((v, i) => v - row(r)[i])]);
}
export const visible = (ps: number[][], min: V3, max: V3): boolean =>
  ps.every((p) => p[0] * (p[0] > 0 ? max[0] : min[0]) + p[1] * (p[1] > 0 ? max[1] : min[1]) + p[2] * (p[2] > 0 ? max[2] : min[2]) + p[3] > 0);

export interface Stance {
  x: number;
  y: number;
  z: number;
  yaw: number;
  stride: number;
  /** 歩いている度合い 0〜1・顔をかばう 0〜1・手を伸ばす 0〜1・座る 0〜1 */
  walk: number;
  shy: number;
  reach: number;
  sit: number;
  time: number;
}
/** 骨ごとの行列を、続けて並べて返す（props.ts の figureMesh の骨の番号） */
export function posture(b: Build, s: Stance, out: Float32Array): Float32Array {
  const mix = (a: number, c: number, t: number) => a + (c - a) * t;
  const phase = (s.stride / 1.15) * Math.PI;
  const breath = Math.sin(s.time * 0.9);
  const stand = b.leg + b.shin - 0.02;
  const hip = mix(stand - 0.09 * s.walk * Math.abs(Math.sin(phase)) - 0.05, b.leg * 0.22 + 0.06, s.sit);
  const root = chain(move(s.x, s.y + hip, s.z), rotY(-s.yaw));
  const lean = mix(0.2 + 0.05 * s.walk + 0.02 * breath, 0.42 + 0.015 * breath, s.sit) + 0.12 * s.reach - 0.2 * s.shy;
  const torso = chain(root, rotX(-lean), rotZ(0.03 * Math.sin(phase) * s.walk + 0.02 * Math.sin(s.time * 0.37)));
  const headM = chain(torso, move(0, b.torso * 1.06, 0), rotX(lean * 0.7 - 0.3 * s.shy - 0.22 * s.sit), rotZ(0.16 * Math.sin(s.time * 0.23) + 0.2 * s.shy));
  const put = (i: number, m: Mat4) => out.set(m, i * 16);
  put(0, torso);
  put(1, headM);
  [1, -1].forEach((side, i) => {
    const swing = Math.sin(phase + (side > 0 ? Math.PI : 0)) * s.walk;
    // 腕: 歩くと前後にゆれ、照らされると片方で顔をかばい、座ると膝をかかえる
    const cover = side < 0 ? s.shy : 0;
    let a = 0.12 + swing * 0.34 + lean * 0.8;
    let f = 0.22 + 0.15 * s.walk;
    a = mix(mix(mix(a, 1.35, s.reach), 1.7, cover), 1.02, s.sit);
    f = mix(mix(mix(f, 0.25, s.reach), 2.3, cover), 1.25, s.sit);
    const upper = chain(torso, move(side * 0.2 * b.thick, b.torso * 0.92, 0), rotZ(side * mix(0.09, 0.2, s.sit)), rotX(a));
    put(2 + i * 2, upper);
    put(3 + i * 2, chain(upper, move(0, -b.arm, 0), rotZ(-side * mix(0.02, 0.55, s.sit)), rotX(f)));
    const leg = Math.sin(phase + (side > 0 ? 0 : Math.PI));
    const lift = Math.max(0, Math.cos(phase + (side > 0 ? 0 : Math.PI)));
    const thigh = chain(root, move(side * 0.1 * b.thick, 0, 0), rotZ(side * mix(0.02, 0.12, s.sit)), rotX(mix(0.1 + leg * 0.42 * s.walk, 2.25, s.sit)));
    put(6 + i * 2, thigh);
    put(7 + i * 2, chain(thigh, move(0, -b.leg, 0), rotX(-mix(0.2 + lift * 0.62 * s.walk, 2.62, s.sit))));
  });
  return out;
}
export const stanceOf = (him: Him, y: number, time: number, walk: number, reach: number, sit: number): Stance => ({
  x: him.x, y, z: him.z, yaw: him.yaw, stride: him.stride, walk, shy: him.shy, reach, sit, time,
});
