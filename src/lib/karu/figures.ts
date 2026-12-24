/** 群れとは別に、1体ずつ立たせる悪魔の絵（public/karu/fiend.webp。4×4、1マス512。design/yoru/art/fiend_pack.py） */
import { FX, type Kit, type RGB } from './vfx';

/** 絵の番号 */
export const FIEND = { imp: 0, hound: 1, bull: 2, goat: 3, mantis: 4, gargoyle: 5, mask: 6, owl: 7, wax: 8, moth: 9, magma: 10, ogre: 11, bones: 12, crown: 13, shadow: 14, giant: 15 } as const;
/** 抜け殻の言葉と絵が見えている秒数 */
export const STAY = 7;
const PALE: RGB = [0.95, 1, 1.15];
/** 背丈。主人公が大きくなっても、同じだけは大きくしない（育つほど、相手が小さく見える） */
const tall = (K: Kit) => K.H ** 0.55;
interface Pose { vy?: number; life?: number; delay?: number; col?: RGB; power?: number; y?: number }
/** 1体立たせる。絵はどれも左向き。x と z は、主人公の背丈を 1 とした場所。k は背丈の倍率 */
export const who = (K: Kit, c: number, x: number, z: number, k = 1, o: Pose = {}) => {
  const r = tall(K) * k, X = x * K.H, Z = z * K.H, life = o.life ?? STAY;
  K.fx(FX.figure, { x: X, y: (o.y ?? 0) * K.H + r * 0.95, z: Z, r, seed: c, life, delay: o.delay, dark: 1, vy: o.vy, col: o.col ?? PALE, power: o.power });
  if (!o.y) K.fx(FX.dust, { x: X, y: 0.05 * r, z: Z + 0.02, r: r * 0.9, asp: 0.16, life, delay: o.delay, col: [0, 0, 0], dark: 0.8 });
};
