/**
 * 夜のあいだにひとりでに増えるもの（data.ts の GAINS）が、画面でどう見えるか。番号は GAINS の並びと同じ。
 * 品は体に下がり、癖は戦いの合間に出て、血脈は斬り口を変え、識閾はまわりの見え方を変える。強さには関わらない。
 * 絵は public/karu/relic.webp（4×4、1マス256。design/yoru/art/relic.py）。
 */
import { mixPose, type Pose } from './pose';
import { rnd, tinted, type P } from './art';
import { FACE, FX, type Kit, type RGB } from './vfx';
import { FIEND, who } from './figures';
import { smooth } from './moves';
import { steps } from './ways';
import type { Body } from './kin';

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

/* ── 体に下がる品 ── */
const SHOE = 0, BROOM = 1, CLAPPER = 2, GLOVE = 3, WATCH = 4, CARD = 5, STRIP = 6, LANTERN = 7, SWORD = 8, NAME = 9, SLEEVE = 11;
const TINT = ['#9a7a5c', '#b8a078', '#8f98a8', '#8a6f5c', '#e6dcc4', '#efe6d2', '#e4d6b4', '#d8b98c', '#aab4c6', '#a88c62', '#6a6a78', '#6f6a66'];
/** 吊るす品。[絵, 増える番号, 骨（0 腰 1 首）, x（後ろが負）, y, 大きさ, 揺れやすさ] */
const HUNG: [number, number, 0 | 1, number, number, number, number][] = [[SHOE, 0, 0, -21, 8, 20, 1], [CLAPPER, 3, 0, -9, 6, 24, 0.8], [GLOVE, 12, 0, -30, 3, 19, 1.2], [LANTERN, 30, 0, -36, 8, 25, 0.9], [STRIP, 25, 0, 3, 4, 30, 1.5], [SLEEVE, 7, 1, -22, 14, 27, 1.1], [WATCH, 17, 1, 7, 25, 15, 1.3], [NAME, 37, 1, 13, 15, 11, 0.5], [CARD, 21, 1, -5, 3, 10, 0.2]];
/** 主人公の絵に渡す値 */
export interface Quirk { /** 持っている数 */ own: number; night: number; /** いま出ている癖と、その進み（0〜1）。無ければ -1 */ i: number; u: number }
export const NONE: Quirk = { own: 0, night: 0, i: -1, u: 0 };
export function createHabits(Q: number) {
  let cells: HTMLCanvasElement[] = [], asked = false, q: Quirk = NONE, time = 0, dt = 0, a = 0, v = 0, px = NaN; const drops: { x: number; y: number; vy: number; t: number; c: string }[] = [], notes: { x: number; y: number; t: number; k: number }[] = []; let dropIn = 0, noteIn = 0;
  const fetchArt = () => { asked = true; tinted('relic', TINT).then((l) => { cells = l; }).catch((e) => { console.warn('[karu]', e); setTimeout(() => (asked = false), 20000); }); };
  const dot = (g: CanvasRenderingContext2D, x: number, y: number, r: number, c: string, k: number) => { const s = g.createRadialGradient(x, y, 0, x, y, r); s.addColorStop(0, `rgba(${c},${k})`); s.addColorStop(1, `rgba(${c},0)`); g.fillStyle = s; g.fillRect(x - r, y - r, r * 2, r * 2); };
  const shine = (g: CanvasRenderingContext2D, x: number, y: number, r: number) => { g.globalCompositeOperation = 'lighter'; dot(g, x, y, r, '255,214,140', 0.6 * Math.sin(Math.PI * q.u)); g.globalCompositeOperation = 'source-over'; };
  /** 背に負う長いもの。真ん中で置く */
  const slung = (g: CanvasRenderingContext2D, b: Body, i: number, at: number, x: number, y: number, s: number, rot: number) => { if (q.own <= at || !cells[i]) return; g.save(); g.translate(b.neck[0], b.neck[1]); g.rotate(b.lean * 0.8); g.scale(b.face, 1); g.translate(x * Q, y * Q); g.rotate(rot + a * 0.06 * b.face); g.drawImage(cells[i], (-s / 2) * Q, (-s / 2) * Q, s * Q, s * Q); g.restore(); if (q.i === at) shine(g, b.neck[0] + x * Q * b.face, b.neck[1] + y * Q, 34 * Q); };
  return {
    begin(t: number, d: number, next: Quirk) { time = t; dt = Math.min(d, 1 / 30); q = next; if (!asked && q.own) fetchArt(); },
    /** 灯の様子。k は明るさ、dx・dy は、灯の場所からのずれ */
    lamp(): { k: number; dx: number; dy: number } {
      const h = hold(q.u), n = q.i; if (n === NARROW) return { k: 1 - 0.8 * h, dx: 0, dy: 0 }; if (n === SLEEPLESS) return { k: 1 + h * (0.5 + 0.6 * Math.sin(time * 19) * Math.sin(time * 7)), dx: 0, dy: 0 }; if (n === AVERT) return { k: 1 - 0.45 * h, dx: -26 * h, dy: 9 * h }; if (n === SPARE) return { k: 1 + h * 0.5 * Math.sin(time * 13) * Math.sin(time * 5.3), dx: 7 * h * Math.sin(time * 9), dy: 0 }; if (n === WEEP) return { k: 1 - 0.4 * h, dx: 0, dy: 16 * h }; return { k: 1, dx: 0, dy: 0 };
    },
    behind(g: CanvasRenderingContext2D, b: Body) {
      const x = b.hip[0]; if (dt > 0 && Number.isFinite(px)) { v += ((-(x - px) / dt / Q / 900 - 0.16 * b.face * Math.min(1, b.speed / (300 * Q)) - a) * 70 - v * 5) * dt; a = Math.max(-1.2, Math.min(1.2, a + v * dt)); } px = x;
      slung(g, b, SWORD, 34, -13, 30, 104, 0.62); slung(g, b, BROOM, 1, -18, 26, 78, -0.55);
    },
    front(g: CanvasRenderingContext2D, b: Body, hand: P) {
      const f = b.face, h = hold(q.u);
      if (cells.length) for (const [i, at, bone, x, y, s, k] of HUNG) {
        if (q.own <= at) continue; const o = bone ? b.neck : b.hip, c = Math.cos(b.lean * (bone ? 1 : 0.3)), n = Math.sin(b.lean * (bone ? 1 : 0.3)), X = o[0] + (x * f * c - y * n) * Q, Y = o[1] + (y * c + x * f * n) * Q, r = Math.max(-1.1, Math.min(1.1, a * k + Math.sin(time * (1.7 + i * 0.13) + i) * 0.05));
        g.save(); g.translate(X, Y); g.rotate(r); if (i !== CARD) { g.strokeStyle = 'rgba(70,54,40,.95)'; g.lineWidth = 0.9 * Q; g.beginPath(); g.moveTo(0, -3 * Q); g.lineTo(0, 1.5 * Q); g.stroke(); } g.scale(f, 1); g.drawImage(cells[i], (-s / 2) * Q, 0, s * Q, s * Q);
        if (i === SLEEVE) { const m = Math.min(26, q.night % 27); g.strokeStyle = '#c23b34'; g.lineWidth = 0.8 * Q; g.beginPath(); for (let j = 0; j < m; j++) { const w = -s * 0.2 + ((j % 9) / 8) * s * 0.4, e = s * (0.34 + Math.floor(j / 9) * 0.16); g.moveTo(w * Q, e * Q); g.lineTo((w + s * 0.03) * Q, (e + 1.4) * Q); } g.stroke(); } // 毎晩、一針ずつ
        if (i === LANTERN) { g.globalCompositeOperation = 'lighter'; dot(g, 0, s * 0.6 * Q, s * 0.75 * Q, '255,190,110', 0.5 + 0.08 * Math.sin(time * 11)); g.globalCompositeOperation = 'source-over'; }
        g.restore(); if (q.i === at) shine(g, X, Y + s * 0.5 * Q, s * 1.1 * Q);
        if ((i === GLOVE || i === STRIP) && (dropIn -= dt) <= 0) { dropIn = 0.5 + rnd(time) * 0.7; const low = i === GLOVE && q.own > 25 && rnd(time * 3) > 0.5 ? null : i; if (low !== null) drops.push({ x: X - Math.sin(r) * s * Q, y: Y + Math.cos(r) * s * 0.96 * Q, vy: 0, t: 0, c: i === GLOVE ? '170,200,225' : '8,8,14' }); }
      }
      /* 灯から背へつながる糸 */
      if (q.own > THREAD) { const k = 0.22 + 0.08 * Math.sin(time * 2) + (q.i === THREAD ? 0.7 * h : 0), z = [b.neck[0] - 16 * Q * f, b.neck[1] + 16 * Q]; g.globalCompositeOperation = 'lighter'; g.strokeStyle = `rgba(255,214,150,${k})`; g.lineWidth = (q.i === THREAD ? 1.5 : 0.9) * Q; g.beginPath(); g.moveTo(...b.lamp); g.bezierCurveTo(b.lamp[0] - 30 * Q * f, b.lamp[1] + 14 * Q, z[0] - 34 * Q * f, z[1] + 30 * Q + Math.sin(time * 2.4) * 5 * Q, z[0], z[1]); g.stroke(); g.globalCompositeOperation = 'source-over'; }
      /* 折れた角。差し出して、手渡す */
      if (q.i === HORN && q.u > 0.26) { const p = smooth((q.u - 0.62) / 0.16), x = hand[0] + p * 95 * Q * f, y = hand[1] - 8 * Q - Math.sin(p * Math.PI) * 14 * Q - p * 24 * Q, s = 40 * Q; g.save(); g.globalAlpha = 1 - smooth((q.u - 0.8) / 0.14); g.translate(x, y); g.scale(f, 1); g.beginPath(); g.moveTo(-s * 0.46, s * 0.12); g.quadraticCurveTo(s * 0.2, s * 0.02, s * 0.36, -s * 0.72); g.quadraticCurveTo(s * 0.4, s * 0.2, -s * 0.36, s * 0.38); g.lineTo(-s * 0.34, s * 0.3); g.lineTo(-s * 0.43, s * 0.24); g.closePath(); const h = g.createLinearGradient(-s * 0.4, s * 0.3, s * 0.4, -s * 0.7); h.addColorStop(0, '#57493c'); h.addColorStop(0.55, '#2c2624'); h.addColorStop(1, '#c9b99c'); g.fillStyle = h; g.fill(); g.strokeStyle = 'rgba(226,204,168,.5)'; g.lineWidth = 1.1 * Q; g.stroke(); g.save(); g.clip(); g.strokeStyle = 'rgba(12,9,8,.7)'; g.lineWidth = 1.6 * Q; for (let i = 0; i < 6; i++) { const v = i / 6, cx = -s * 0.36 + v * s * 0.66, cy = s * 0.24 - v * v * s * 0.34; g.beginPath(); g.ellipse(cx, cy, s * 0.05, s * 0.19, 0.15 - v * 0.9, -1.6, 1.6); g.stroke(); } g.restore(); g.restore(); }
      /* 鼻歌 */
      if (q.i === HUM && (noteIn -= dt) <= 0 && q.u < 0.88) { noteIn = 0.42; notes.push({ x: b.head[0] + 20 * Q * f, y: b.head[1], t: 0, k: notes.length + Math.floor(time * 3) }); }
      for (let i = notes.length - 1; i >= 0; i--) { const p = notes[i]; p.t += dt / 1.9; if (p.t >= 1) { notes.splice(i, 1); continue; } p.x -= (b.speed * 0.1 - 16 * Q) * dt * f; p.y -= 34 * Q * dt; const x = p.x + Math.sin(p.t * 7 + p.k) * 6 * Q, e = Math.sin(p.t * Math.PI), s = 4 * Q; g.fillStyle = g.strokeStyle = `rgba(255,222,160,${e})`; g.lineWidth = 1.5 * Q; g.beginPath(); g.ellipse(x, p.y, s, s * 0.72, -0.4, 0, 7); g.fill(); g.beginPath(); g.moveTo(x + s * 0.9, p.y - 1); g.lineTo(x + s * 0.9, p.y - 15 * Q); if (p.k % 2) g.quadraticCurveTo(x + 9 * Q, p.y - 12 * Q, x + 7 * Q, p.y - 6 * Q); g.stroke(); }
      if (q.i === WEEP && (dropIn -= dt) <= 0) { dropIn = 0.34; drops.push({ x: b.head[0] + 14 * Q * f, y: b.head[1] + 10 * Q, vy: 0, t: 0, c: '205,226,255' }); }
      for (let i = drops.length - 1; i >= 0; i--) { const p = drops[i]; p.t += dt; p.vy += 420 * Q * dt; p.y += p.vy * dt; p.x -= b.speed * 0.25 * dt * f; if (p.y > b.floor || p.t > 1.5) { drops.splice(i, 1); continue; } g.fillStyle = `rgba(${p.c},.95)`; g.beginPath(); g.ellipse(p.x, p.y, 1.2 * Q, 2.4 * Q, 0, 0, 7); g.fill(); }
    },
  };
}
