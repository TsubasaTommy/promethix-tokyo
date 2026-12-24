/**
 * 家具・石像・壁に付くもの・手に持つ灯・人の形。どれも北（-z）を正面にして、原点の床の上に組み立てる。
 */
import type { Level, Prop, Thing } from './levels';
import { figure, type FigureId } from './figures';
import { M, createMesh, seeded, type Baked, type Color, type Mesh, type V3 } from './mesh';

const WOOD: Color = [0.46, 0.38, 0.33];
const DARK: Color = [0.32, 0.27, 0.24];
const IRON: Color = [0.24, 0.24, 0.26];
const BRASS: Color = [0.72, 0.55, 0.3];
const STONE: Color = [0.8, 0.8, 0.82];


/* ── 石像 ── */
function base(m: Mesh, r = 0.46, h = 0.34): void {
  m.paint(M.smooth, [0.66, 0.66, 0.69]);
  m.box(0, h * 0.2, 0, r * 2.1, h * 0.4, r * 2.1);
  m.box(0, h * 0.68, 0, r * 1.8, h * 0.56, r * 1.8);
  m.box(0, h * 0.96, 0, r * 2, h * 0.1, r * 2);
}

/* ── 家具 ── */
function tableTop(m: Mesh, w: number, d: number, h: number, color: Color = WOOD): void {
  m.paint(M.wood, color).box(0, h - 0.03, 0, w, 0.06, d);
  m.box(0, h - 0.11, 0, w - 0.16, 0.1, d - 0.16);
  for (const x of [-1, 1]) for (const z of [-1, 1]) m.box(x * (w / 2 - 0.09), (h - 0.06) / 2, z * (d / 2 - 0.09), 0.08, h - 0.06, 0.08);
}
function rowboat(m: Mesh): void {
  const half = (t: number) => 0.62 * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(t), 2.6)), 0.7) + 0.02;
  for (const [inset, flip, color] of [[0, false, [0.42, 0.36, 0.33]], [0.05, true, [0.5, 0.43, 0.38]]] as [number, boolean, Color][]) {
    m.paint(M.wood, color).sheet(14, 18, (u, v) => {
      const t = v * 2 - 1;
      const a = (u - 0.5) * Math.PI;
      const b = Math.max(0.01, half(t) - inset);
      return [Math.sin(a) * b, 0.62 + 0.24 * t * t - Math.cos(a) * (0.56 - inset) * (1 - 0.35 * t * t), t * 1.75];
    }, flip);
  }
  m.paint(M.wood, DARK);
  for (const s of [1, -1]) m.tube(Array.from({ length: 13 }, (_, i) => {
    const t = (i / 12) * 2 - 1;
    return [s * half(t), 0.63 + 0.24 * t * t, t * 1.75] as V3;
  }), [0.035], 5);
  for (const z of [-0.8, 0.1, 0.95]) m.box(0, 0.5, z, half(z / 1.75) * 1.9, 0.05, 0.24);
  m.tube([[0.35, 0.72, -1.2], [0.3, 0.6, 1.3]], [0.025], 5);
}

export function drawProp(m: Mesh, p: Prop, level: Level): void {
  const seed = Math.round(p.at[0] * 31 + p.at[1] * 77);
  const rand = seeded(seed);
  switch (p.kind) {
    case 'mourner':
      base(m);
      m.place(0, 0.34, 0, 0, 1.03 + rand() * 0.14, () => (m.paint(M.smooth, [0.78, 0.79, 0.82]) as Mesh).model(figure(rand() < 0.5 ? 'mourner' : 'mourner2')));
      // 足もとの皿と椀
      if (rand() < 0.7) m.paint(M.smooth, [0.85, 0.83, 0.78]).lathe(0.34, -0.62, [[0, 0.05], [0.02, 0.09], [0.05, 0.12], [0.045, 0.1], [0.02, 0.02]], 10);
      break;
    case 'shino':
    case 'ban':
    case 'kuga':
      base(m, 0.5);
      m.place(0, 0.34, 0, 0, 1.1, () => (m.paint(M.smooth, STONE) as Mesh).model(figure(p.kind as FigureId)));
      // 船長の名札だけ、火であぶられたように黒い
      if (p.kind === 'kuga') m.paint(M.metal, [0.08, 0.08, 0.08]).box(0, 0.24, -0.43, 0.42, 0.1, 0.02);
      break;
    case 'plinth':
      if (level.id === 'gate') {
        m.paint(M.smooth, [0.72, 0.73, 0.76]).lathe(0, 0, [[0, 0.44], [0.12, 0.44], [0.18, 0.34], [0.24, 0.26], [0.68, 0.23], [0.76, 0.32], [0.82, 0.4], [0.9, 0.4], [0.9, 0.001]], 10);
      } else {
        base(m, 0.5);
        m.paint(M.metal, BRASS).box(0, 0.24, -0.46, 0.42, 0.12, 0.02);
        // 立っていた跡のかわりに、本が1冊のせてある台
        m.paint(M.smooth, [0.7, 0.7, 0.73]).lathe(0, 0, [[0.34, 0.2], [0.42, 0.15], [0.82, 0.13], [0.94, 0.26], [0.96, 0.26], [0.96, 0.001]], 10);
      }
      break;
    case 'table':
      tableTop(m, 1.15, 0.8, 0.78);
      m.paint(M.smooth, [0.8, 0.76, 0.7]).lathe(0.36, 0.12, [[0.78, 0.05], [0.8, 0.07], [0.86, 0.08], [0.85, 0.07], [0.8, 0.02]], 9);
      m.lathe(-0.4, 0.2, [[0.78, 0.045], [0.9, 0.05], [0.96, 0.03], [1.04, 0.022], [1.04, 0.001]], 9);
      break;
    case 'desk':
      tableTop(m, 1.3, 0.7, 0.8, [0.42, 0.33, 0.28]);
      m.box(0.42, 0.5, 0, 0.36, 0.52, 0.6);
      for (const y of [0.34, 0.52, 0.7]) m.paint(M.metal, BRASS).box(0.42, y, -0.32, 0.08, 0.02, 0.03);
      m.paint(M.wood, DARK).box(-0.42, 0.85, 0.18, 0.2, 0.1, 0.26);
      break;
    case 'chair':
      m.paint(M.wood, WOOD).box(0, 0.42, 0, 0.4, 0.045, 0.4);
      for (const x of [-1, 1]) {
        m.box(x * 0.17, 0.2, -0.17, 0.045, 0.4, 0.045);
        m.box(x * 0.17, 0.46, 0.17, 0.045, 0.92, 0.045);
      }
      m.box(0, 0.84, 0.17, 0.38, 0.12, 0.03);
      m.box(0, 0.64, 0.17, 0.38, 0.06, 0.03);
      break;
    case 'crate':
      m.paint(M.wood, [0.5, 0.42, 0.36]).box(0, 0.42, 0, 0.84, 0.84, 0.84);
      m.paint(M.wood, DARK);
      for (const y of [0.06, 0.78]) for (const [x, z, w, d] of [[0, 0.43, 0.9, 0.05], [0, -0.43, 0.9, 0.05], [0.43, 0, 0.05, 0.9], [-0.43, 0, 0.05, 0.9]]) m.box(x, y, z, w, 0.1, d);
      for (const x of [-0.42, 0.42]) for (const z of [-0.42, 0.42]) m.box(x, 0.42, z, 0.09, 0.86, 0.09);
      break;
    case 'barrel':
      m.paint(M.wood, WOOD).lathe(0, 0, [[0, 0.27], [0.2, 0.33], [0.46, 0.36], [0.72, 0.33], [0.92, 0.27], [0.92, 0.24], [0.88, 0.24], [0.88, 0.001]], 14);
      m.paint(M.metal, IRON);
      for (const [y, r] of [[0.12, 0.312], [0.3, 0.352], [0.62, 0.352], [0.8, 0.312]]) m.lathe(0, 0, [[y - 0.025, r], [y - 0.02, r + 0.008], [y + 0.02, r + 0.008], [y + 0.025, r]], 14);
      break;
    case 'bunk':
      for (const y of [0.4, 1.45]) {
        m.paint(M.wood, WOOD).box(0.1, y, 0, 0.8, 0.1, 1.85);
        m.box(-0.28, y + 0.1, 0, 0.05, 0.16, 1.85);
        m.paint(M.cloth, [0.5, 0.48, 0.44]).sheet(6, 10, (u, v) => [-0.24 + u * 0.7, y + 0.12 + 0.05 * Math.sin(u * 7 + v * 5) * Math.sin(v * 9) + 0.04 * Math.sin(v * 15), -0.88 + v * 1.76], true);
        m.paint(M.cloth, [0.62, 0.6, 0.55]).lathe(0.1, -0.68, [[y + 0.08, 0.2], [y + 0.16, 0.24], [y + 0.2, 0.18], [y + 0.21, 0.01]], 10, 0.55);
      }
      m.paint(M.wood, DARK);
      for (const x of [-0.28, 0.48]) for (const z of [-0.9, 0.9]) m.box(x, 1.1, z, 0.08, 2.2, 0.08);
      break;
    case 'shelf':
      m.paint(M.wood, DARK);
      for (const y of [0.1, 0.65, 1.2, 1.75]) m.box(0, y, -0.18, 1.5, 0.05, 0.34);
      for (const x of [-0.75, 0.75]) m.box(x, 0.95, -0.18, 0.05, 1.9, 0.34);
      for (const y of [0.13, 0.68, 1.23]) for (let x = -0.68; x < 0.66;) {
        const w = 0.03 + rand() * 0.05;
        const h = 0.24 + rand() * 0.14;
        m.paint(M.cloth, [0.34 + rand() * 0.25, 0.28 + rand() * 0.12, 0.24 + rand() * 0.1]).box(x + w / 2, y + h / 2, -0.2, w * 0.92, h, 0.22);
        x += w + (rand() < 0.12 ? 0.18 : 0.004);
      }
      break;
    case 'pew':
      m.paint(M.wood, [0.38, 0.31, 0.27]).box(0, 0.45, 0, 1.7, 0.05, 0.4);
      m.box(0, 0.78, 0.2, 1.7, 0.5, 0.05);
      for (const x of [-0.85, 0.85]) {
        m.box(x, 0.5, 0.02, 0.07, 1.0, 0.5);
        m.lathe(x, 0.2, [[1.0, 0.05], [1.05, 0.08], [1.13, 0.06], [1.18, 0.01]], 8);
      }
      break;
    case 'clock':
      // 火事でなくなった駅の時計。待合室の壁に掛かっている
      m.place(0, 2.2, -0.62, 0, 1, () => {
        m.paint(M.wood, DARK).box(0, -0.22, 0.05, 0.42, 0.9, 0.14);
        const ring: V3[] = Array.from({ length: 21 }, (_, i) => [Math.sin((i / 20) * Math.PI * 2) * 0.2, Math.cos((i / 20) * Math.PI * 2) * 0.2, -0.03]);
        m.paint(M.metal, BRASS).tube(ring, [0.022], 6);
        m.paint(M.smooth, [0.9, 0.86, 0.76]);
        for (let i = 0; i < 20; i++) m.tri([0, 0, -0.035], ring[i], ring[i + 1]);
        m.paint(M.metal, [0.05, 0.05, 0.05]).box(0.03, 0.05, -0.05, 0.015, 0.13, 0.01);
        m.box(-0.07, -0.02, -0.05, 0.13, 0.012, 0.01);
        m.paint(M.metal, BRASS).tube([[0, -0.3, -0.04], [0.03, -0.5, -0.04]], [0.006], 5);
        m.box(0.03, -0.53, -0.04, 0.08, 0.08, 0.02);
      });
      break;
    case 'boat':
      rowboat(m);
      break;
    case 'mast':
      m.paint(M.wood, [0.44, 0.36, 0.31]).tube([[0, 4.6, 0], [0.1, 9, 0.1], [0.25, 14.2, 0.2]], [0.24, 0.2, 0.13], 10);
      m.tube([[-3.4, 9.2, 0.2], [0.1, 9.6, 0], [3.5, 10.1, -0.2]], [0.06, 0.12, 0.06], 7);
      m.tube([[-2.2, 12.1, 0.2], [0.2, 12.4, 0.1], [2.5, 12.8, 0]], [0.05, 0.09, 0.05], 7);
      // 裂けた帆
      for (const [x0, x1, y1, y0] of [[-3.1, -0.4, 9.2, 5.8], [0.6, 3.2, 9.8, 6.6]]) m.paint(M.cloth, [0.5, 0.47, 0.42]).sheet(12, 10, (u, v) => {
        const tear = 1 - 0.35 * Math.abs(Math.sin(u * 11)) - 0.2 * Math.abs(Math.sin(u * 27 + 1));
        return [x0 + u * (x1 - x0), y1 + 0.1 - (y1 - y0) * v * tear, 0.15 + 0.35 * Math.sin(v * 2.6) * Math.sin(u * 3.1)];
      });
      m.paint(M.cloth, [0.3, 0.27, 0.23]);
      for (const [x, z] of [[-4.8, -2], [-4.8, 1.5], [4.8, -2], [4.8, 1.5], [0, -13], [0, 8]]) m.tube([[x, 5.4 + Math.abs(z) * 0.06, z], [x * 0.5 + 0.1, 9, z * 0.5], [0.22, 13.2, 0.18]], [0.025], 4);
      break;
    case 'well':
      m.paint(M.block, [0.62, 0.65, 0.7]).lathe(0, 0, [[0, 1.05], [0.72, 1.0], [0.74, 1.12], [0.88, 1.12], [0.9, 0.78], [0.4, 0.75], [0.3, 0.001]], 16);
      m.paint(M.wood, DARK);
      for (const x of [-0.95, 0.95]) m.box(x, 1.5, 0, 0.14, 1.5, 0.14);
      m.tube([[-0.95, 2.1, 0], [0.95, 2.1, 0]], [0.08], 8);
      m.tube([[0.1, 2.1, 0], [0.12, 1.0, 0.05]], [0.018], 5);
      break;
    case 'rubble':
      for (let i = 0; i < 13; i++) {
        const a = rand() * 6.3;
        const d = rand() * 0.8;
        const r = 0.09 + rand() * 0.2;
        m.place(Math.sin(a) * d, 0, Math.cos(a) * d, rand() * 360, 1, () => m.paint(M.rock, [0.72, 0.74, 0.78]).lathe(0, 0, [[-0.02, r * 0.8], [r * 0.5, r], [r * 1.1, r * 0.6], [r * 1.2, 0.01]], 5, 0.8));
      }
      break;
    case 'altar':
      m.paint(M.smooth, STONE).lathe(0, 0, [[0, 0.4], [0.14, 0.4], [0.2, 0.28], [0.85, 0.22], [0.95, 0.34], [1.02, 0.36], [1.02, 0.001]], 10);
      // 手前へ傾いた輪（字は render.ts が重ねる）
      m.place(0, 1.24, 0.1, 0, 1, () => {
        const ring = (r: number, out: number): V3[] => Array.from({ length: 17 }, (_, i) => {
          const a = (i / 16) * Math.PI * 2;
          return [Math.sin(a) * r, Math.cos(a) * r * 0.86 + out * 0.5, -Math.cos(a) * r * 0.5 + out * 0.86];
        });
        const edge = ring(0.3, 0);
        m.paint(M.smooth, [0.6, 0.6, 0.63]);
        for (let i = 0; i < 16; i++) m.tri([0, 0, 0], edge[i], edge[i + 1]);
        m.paint(M.metal, BRASS).tube(edge, [0.035], 7);
      });
      break;
    case 'marks':
      // 背くらべの柱と、天井の梁
      m.paint(M.wood, [0.55, 0.45, 0.37]).box(0, 1.45, 0.92, 0.24, 2.9, 0.16);
      m.paint(M.metal, [0.06, 0.05, 0.05]);
      for (const [y, w] of [[1.28, 0.13], [1.34, 0.11], [1.42, 0.13], [1.55, 0.1], [1.7, 0.12], [1.86, 0.1], [2.02, 0.12], [2.2, 0.11], [2.42, 0.13], [2.68, 0.12]]) m.box(-0.12 + w / 2, y, 0.838, w, 0.008, 0.006);
      break;
    case 'lens':
      // 灯台の火床と、割れたガラスの輪
      m.paint(M.smooth, STONE).lathe(0, 0, [[0, 0.95], [0.14, 0.95], [0.2, 0.7], [0.32, 0.5], [0.8, 0.36], [0.95, 0.5], [1.02, 0.52], [1.02, 0.001]], 16);
      m.paint(M.metal, BRASS).lathe(0, 0, [[1.02, 0.14], [1.05, 0.22], [1.14, 0.24], [1.13, 0.18], [1.08, 0.02]], 14);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + 0.3;
        m.paint(M.metal, BRASS).tube([[Math.sin(a) * 0.5, 1.02, Math.cos(a) * 0.5], [Math.sin(a) * 0.72, 1.7, Math.cos(a) * 0.72], [Math.sin(a) * 0.62, 2.5, Math.cos(a) * 0.62], [0, 3, 0]], [0.028], 5);
      }
      m.paint(M.metal, [0.5, 0.62, 0.6]);
      for (const [y, r, from, to] of [[1.35, 0.62, 0.2, 5.6], [1.62, 0.7, 1.2, 6.6], [1.9, 0.71, 0.4, 4.6], [2.2, 0.67, 2, 7.6]]) m.tube(Array.from({ length: 18 }, (_, i) => {
        const a = from + ((to - from) * i) / 17;
        return [Math.sin(a) * r, y, Math.cos(a) * r] as V3;
      }), [0.055], 4);
      break;
    case 'stove':
      m.paint(M.metal, IRON).box(0, 0.42, 0, 0.6, 0.6, 0.5);
      m.box(0, 0.74, 0, 0.68, 0.05, 0.58);
      for (const x of [-0.24, 0.24]) for (const z of [-0.18, 0.18]) m.box(x, 0.06, z, 0.05, 0.13, 0.05);
      m.paint(M.metal, [0.12, 0.12, 0.13]).box(0, 0.44, -0.26, 0.3, 0.26, 0.03);
      m.paint(M.metal, IRON).tube([[0.15, 0.76, 0.12], [0.15, 2.3, 0.12], [0.15, 2.9, 0.12]], [0.07], 8);
      m.lathe(-0.12, -0.05, [[0.77, 0.14], [0.9, 0.16], [0.94, 0.13], [0.95, 0.02]], 10);
      break;
    case 'blackboard':
      m.paint(M.smooth, [0.09, 0.14, 0.12]).box(0, 1.55, 0.95, 2.6, 1.05, 0.04);
      m.paint(M.wood, WOOD).box(0, 1.0, 0.92, 2.7, 0.06, 0.12);
      m.box(0, 2.1, 0.94, 2.7, 0.06, 0.08);
      break;
    case 'bench':
      m.paint(M.wood, WOOD);
      for (const z of [-0.14, 0.02, 0.18]) m.box(0, 0.44, z, 1.6, 0.04, 0.13);
      m.box(0, 0.74, 0.28, 1.6, 0.13, 0.035);
      m.box(0, 0.92, 0.3, 1.6, 0.1, 0.035);
      m.paint(M.metal, IRON);
      for (const x of [-0.7, 0.7]) {
        m.box(x, 0.22, -0.15, 0.05, 0.44, 0.05);
        m.tube([[x, 0, 0.26], [x, 0.45, 0.22], [x, 1.0, 0.32]], [0.025], 5);
      }
      break;
    case 'chandelier': {
      const y = level.id === 'church' ? 6.6 : 3.7;
      const r = level.id === 'church' ? 1.5 : 0.75;
      const ring: V3[] = Array.from({ length: 25 }, (_, i) => [Math.sin((i / 24) * Math.PI * 2) * r, y, Math.cos((i / 24) * Math.PI * 2) * r]);
      m.paint(M.metal, IRON).tube(ring, [0.04], 6);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        m.paint(M.metal, IRON).tube([[Math.sin(a) * r, y, Math.cos(a) * r], [0, y + r * 1.3, 0]], [0.014], 4);
        m.paint(M.smooth, [0.85, 0.8, 0.7]).lathe(Math.sin(a) * r, Math.cos(a) * r, [[y, 0.03], [y + 0.1 + rand() * 0.12, 0.026], [y + 0.22, 0.004]], 6);
      }
      m.paint(M.metal, IRON).tube([[0, y + r * 1.3, 0], [0, level.ceiling + 0.3, 0]], [0.018], 4);
      break;
    }
    case 'netting':
      m.paint(M.cloth, [0.36, 0.33, 0.28]);
      for (let i = 0; i < 9; i++) {
        const x = -1 + i * 0.25;
        m.tube(Array.from({ length: 7 }, (_, j) => [x + Math.sin(j * 1.7 + i) * 0.12, 0.05 + 0.32 * Math.exp(-(((i - 4) / 3) ** 2)) * Math.sin((j / 6) * Math.PI), -0.8 + j * 0.27] as V3), [0.014], 4);
        m.tube(Array.from({ length: 7 }, (_, j) => [-1 + j * 0.33, 0.05 + 0.32 * Math.exp(-(((j - 3) / 2) ** 2)) * Math.sin((i / 8) * Math.PI), -0.8 + i * 0.2 + Math.sin(j + i * 2) * 0.06] as V3), [0.014], 4);
      }
      m.paint(M.smooth, [0.4, 0.5, 0.48]).lathe(0.3, 0.2, [[0.28, 0.02], [0.32, 0.1], [0.4, 0.13], [0.48, 0.1], [0.52, 0.02]], 10);
      break;
    case 'post':
      m.paint(M.metal, IRON).lathe(0, 0, [[0, 0.2], [0.1, 0.2], [0.16, 0.13], [0.5, 0.1], [0.56, 0.06], [2.6, 0.045], [2.66, 0.09], [2.72, 0.05]], 9);
      for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) m.tube([[x * 0.09, 2.72, z * 0.09], [x * 0.17, 3.16, z * 0.17]], [0.014], 4);
      m.lathe(0, 0, [[2.7, 0.13], [2.73, 0.15], [2.75, 0.02]], 8);
      m.lathe(0, 0, [[3.16, 0.27], [3.2, 0.26], [3.4, 0.09], [3.5, 0.05], [3.58, 0.07], [3.62, 0.01]], 8);
      m.tube([[-0.3, 2.45, 0], [0.3, 2.45, 0]], [0.018], 5);
      break;
  }
}

/** 尖ったアーチの戸。幅 w・高さ h。half を付けると、その側の片戸だけ */
function door(m: Mesh, w: number, h: number, color: Color): void {
  const spring = h - w * 0.62;
  const top = (x: number) => spring + Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(x) / (w / 2), 1.7))) * (h - spring);
  const n = Math.round(w / 0.2);
  for (let i = 0; i < n; i++) {
    const x0 = -w / 2 + (i / n) * w;
    const x1 = -w / 2 + ((i + 1) / n) * w - 0.012;
    const [t0, t1] = [top(x0), top(x1)];
    const k = 0.85 + ((i * 37) % 11) / 50;
    m.paint(M.wood, color.map((c) => c * k) as Color);
    m.quad([x1, 0, -0.06], [x0, 0, -0.06], [x0, t0, -0.06], [x1, t1, -0.06], [[0, x1 / 2], [0, x0 / 2], [t0 / 2, x0 / 2], [t1 / 2, x1 / 2]]);
  }
  m.paint(M.metal, IRON);
  for (const y of [h * 0.2, h * 0.52]) {
    m.box(0, y, -0.075, w * 0.94, 0.07, 0.025);
    for (let x = -w * 0.4; x <= w * 0.41; x += w * 0.16) m.lathe(x, -0.09, [[y - 0.02, 0.005], [y - 0.01, 0.022], [y + 0.01, 0.022], [y + 0.02, 0.005]], 6);
  }
  m.tube(Array.from({ length: 13 }, (_, i) => [w * 0.3 + Math.sin((i / 12) * Math.PI * 2) * 0.09, h * 0.4 + Math.cos((i / 12) * Math.PI * 2) * 0.09, -0.11] as V3), [0.014], 5);
  frame(m, w, h);
}
function frame(m: Mesh, w: number, h: number): void {
  const spring = h - w * 0.62;
  const top = (x: number) => spring + Math.sqrt(Math.max(0, 1 - Math.pow(Math.min(1, Math.abs(x) / (w / 2)), 1.7))) * (h - spring);
  for (const [out, r, z] of [[0.1, 0.12, -0.08], [0.28, 0.09, -0.13]]) {
    const k = (w / 2 + out) / (w / 2);
    m.paint(M.smooth, [0.84, 0.84, 0.86]).tube([[-w / 2 - out, 0, z], [-w / 2 - out, spring, z], ...Array.from({ length: 17 }, (_, i) => {
      const x = -w / 2 + (i / 16) * w;
      return [x * k, top(x) + out * 1.1, z] as V3;
    }), [w / 2 + out, spring, z], [w / 2 + out, 0, z]], [r], 7);
  }
}

export function drawFixture(m: Mesh, t: Thing, level: Level): void {
  switch (t.kind) {
    case 'candle':
      m.paint(M.metal, IRON).lathe(0, 0, [[0, 0.17], [0.03, 0.17], [0.07, 0.05], [0.4, 0.022], [0.5, 0.04], [0.6, 0.022], [1.02, 0.022], [1.06, 0.1], [1.08, 0.11], [1.09, 0.02]], 10);
      for (const s of [1, -1]) {
        m.tube([[0, 0.82, 0], [s * 0.16, 0.82, 0], [s * 0.24, 0.94, 0]], [0.014], 5);
        m.lathe(s * 0.24, 0, [[0.94, 0.03], [0.96, 0.07], [0.975, 0.02]], 8);
        m.paint(M.smooth, [0.92, 0.86, 0.72]).lathe(s * 0.24, 0, [[0.97, 0.026], [1.08, 0.024], [1.09, 0.002]], 8);
        m.paint(M.metal, IRON);
      }
      m.paint(M.smooth, [0.92, 0.86, 0.72]).lathe(0, 0, [[1.08, 0.034], [1.22, 0.03], [1.235, 0.002]], 8);
      break;
    case 'door':
      if (t.id === 'cabin' || t.id === 'crypt') {
        if (t.id === 'crypt') frame(m, 1.75, 3.9);
      } else door(m, 1.42, 2.65, [0.4, 0.32, 0.27]);
      break;
    case 'gate':
      door(m, 1.9, 3.5, [0.36, 0.3, 0.27]);
      m.paint(M.metal, IRON).box(0, 1.35, -0.1, 0.3, 0.36, 0.05);
      m.paint(M.metal, [0.02, 0.02, 0.02]).box(0, 1.33, -0.13, 0.03, 0.1, 0.01);
      break;
    case 'exit':
      break;
    case 'note':
      m.paint(M.plaster, [1, 0.95, 0.82]);
      if (t.side) m.place(0, t.y!, -0.02, 0, 1, () => {
        m.sheet(4, 4, (u, v) => [0.13 - u * 0.26, -0.19 + v * 0.38, -0.012 - 0.025 * Math.pow(1 - v, 3) - 0.01 * Math.sin(u * 3)]);
        m.paint(M.metal, IRON).box(0, 0.17, -0.03, 0.02, 0.02, 0.02);
      });
      else m.place(0, t.y! + 0.012, 0, 18, 1, () => {
        m.paint(M.cloth, [0.3, 0.2, 0.16]).box(0, -0.002, 0, 0.36, 0.02, 0.27);
        m.paint(M.plaster, [1, 0.95, 0.82]).sheet(8, 2, (u, v) => [-0.17 + u * 0.34, 0.014 + 0.022 * Math.abs(Math.sin(u * Math.PI * 2)) , -0.125 + v * 0.25], true);
      });
      break;
    case 'bell':
      m.paint(M.metal, IRON).tube([[0, 2.1, 0], [0, 2.1, -0.3], [0, 2.02, -0.34]], [0.022], 6);
      m.paint(M.metal, BRASS).place(0, 0, -0.34, 0, 1, () => m.lathe(0, 0, [[1.66, 0.17], [1.68, 0.175], [1.74, 0.14], [1.86, 0.11], [1.95, 0.09], [2.0, 0.03], [2.03, 0.02]], 14));
      m.paint(M.cloth, [0.7, 0.62, 0.5]).tube([[0, 1.72, -0.34], [0.01, 1.4, -0.34], [0, 1.36, -0.34]], [0.012, 0.012, 0.03], 5);
      break;
    case 'rope':
      m.paint(M.cloth, [0.95, 0.84, 0.64]).tube([[0, 0.95, -0.36], [0.02, 1.5, -0.37], [-0.01, 4, -0.36], [0, level.ceiling, -0.36]], [0.024], 6);
      m.lathe(0, -0.36, [[0.78, 0.05], [0.86, 0.06], [0.96, 0.045], [1.02, 0.02]], 8);
      m.paint(M.cloth, [0.85, 0.24, 0.18]).lathe(0, -0.36, [[1.25, 0.03], [1.3, 0.036], [1.62, 0.036], [1.66, 0.028]], 8);
      break;
    default:
  }
}

/* ── 動くもの ── */
export type DynamicId = 'lantern' | 'key' | 'cabin' | 'crypt' | 'slab';
/** 灯（床に置いてあるときと、手に持つとき） */
function lamp(m: Mesh): void {
  m.paint(M.metal, BRASS);
  m.lathe(0, 0, [[0, 0.075], [0.02, 0.08], [0.05, 0.078], [0.062, 0.055], [0.07, 0.03]], 12);
  m.lathe(0, 0, [[0.232, 0.05], [0.24, 0.072], [0.25, 0.07], [0.285, 0.035], [0.3, 0.032], [0.31, 0.04], [0.318, 0.01]], 12);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4 + 0.37;
    m.tube([[Math.sin(a) * 0.066, 0.055, Math.cos(a) * 0.066], [Math.sin(a) * 0.07, 0.15, Math.cos(a) * 0.07], [Math.sin(a) * 0.062, 0.24, Math.cos(a) * 0.062]], [0.0045], 4);
  }
  m.tube(Array.from({ length: 13 }, (_, i) => {
    const a = (i / 12) * Math.PI;
    return [Math.cos(a) * 0.066, 0.27 + Math.sin(a) * 0.13, 0] as V3;
  }), [0.0045], 5);
}
export function dynamicMesh(id: DynamicId): Baked {
  const m = createMesh();
  if (id === 'lantern') lamp(m);
  else if (id === 'key') {
    m.paint(M.metal, BRASS);
    m.tube(Array.from({ length: 13 }, (_, i) => [Math.sin((i / 12) * Math.PI * 2) * 0.035, 0.008, Math.cos((i / 12) * Math.PI * 2) * 0.035 + 0.1] as V3), [0.008], 5);
    m.tube([[0, 0.008, 0.065], [0, 0.008, -0.1]], [0.008], 6);
    m.box(0.02, 0.008, -0.085, 0.035, 0.01, 0.02);
    m.box(0.016, 0.008, -0.05, 0.028, 0.01, 0.016);
  } else if (id === 'cabin') {
    // 船長室の戸（蝶番は左）
    for (let i = 0; i < 9; i++) m.paint(M.wood, [0.42 + (i % 3) * 0.03, 0.34 + (i % 3) * 0.02, 0.29]).box(0.11 + i * 0.215, 1.12, 0, 0.21, 2.24, 0.06);
    m.paint(M.wood, DARK);
    for (const y of [0.3, 1.15, 2]) for (const z of [-0.04, 0.04]) m.box(0.97, y, z, 1.9, 0.14, 0.03);
    m.paint(M.metal, BRASS).box(0.97, 1.62, 0.045, 0.34, 0.12, 0.012);
  } else if (id === 'crypt') {
    m.paint(M.metal, IRON);
    for (let i = 0; i < 7; i++) m.tube([[-0.84 + i * 0.28, 0, 0], [-0.84 + i * 0.28, 3.9, 0]], [0.028], 6);
    for (const y of [0.5, 1.3, 2.1, 2.9, 3.6]) m.box(0, y, 0, 1.9, 0.07, 0.05);
  } else {
    m.paint(M.smooth, [0.62, 0.63, 0.66]).box(0, 1.5, -0.05, 1.9, 3, 0.16);
    m.paint(M.smooth, [0.74, 0.75, 0.78]);
    for (const x of [-0.5, 0, 0.5]) m.tube(Array.from({ length: 17 }, (_, i) => [x + Math.sin((i / 16) * Math.PI * 2) * 0.2, 1.75 + Math.cos((i / 16) * Math.PI * 2) * 0.2, -0.14] as V3), [0.02], 5);
    frame(m, 1.75, 3.3);
  }
  return m.bake();
}

/** 浜の子ども。首から上は、少しだけ振り向けるように分けておく（原点は両耳のあいだ） */
export function boyMesh(head: boolean): Baked {
  const m = createMesh();
  const navy: Color = [0.2, 0.26, 0.38];
  const put = (id: FigureId, material: 4 | 6, color: Color) => (m.paint(material, color) as Mesh).model(figure(id));
  if (head) {
    put('boyFace', M.smooth, [0.74, 0.61, 0.54]);
    put('boyEyes', M.smooth, [0.07, 0.05, 0.05]);
    put('boyHair', M.cloth, [0.13, 0.1, 0.09]);
    put('boyCap', M.cloth, [0.86, 0.87, 0.88]);
    put('boyBand', M.cloth, navy);
  } else {
    put('boyBody', M.cloth, navy);
    put('boyCollar', M.cloth, [0.75, 0.78, 0.82]);
    put('boyHands', M.smooth, [0.74, 0.61, 0.54]);
  }
  return m.bake();
}

/** 左手と灯（目の位置を原点にした、目の前の形） */
export function heldMesh(): Baked {
  const m = createMesh();
  m.place(0, -0.4, 0, 14, 1, () => lamp(m));
  (m.paint(M.smooth, [0.78, 0.6, 0.5]) as Mesh).model(figure('hand'));
  (m.paint(M.cloth, [0.37, 0.37, 0.4]) as Mesh).model(figure('sleeve'));
  return m.bake();
}

/* ── 人の形 ── */
/** 骨: 0 胴 / 1 頭 / 2,3 左腕 / 4,5 右腕 / 6,7 左脚 / 8,9 右脚。長さは m */
export interface Build {
  leg: number;
  shin: number;
  torso: number;
  arm: number;
  fore: number;
  head: number;
  thick: number;
  /** 上着の丈と、袖・ズボンの丈（手足の長さに対する割合） */
  coat: number;
  sleeve: number;
  hem: number;
}
/** 背だけが伸びた影。服は十二歳のときのまま、小さい */
export const TALL: Build = { leg: 0.98, shin: 1.0, torso: 0.98, arm: 0.86, fore: 0.98, head: 0.15, thick: 0.75, coat: 0.62, sleeve: 0.5, hem: 0.52 };

export function figureMesh(b: Build): Baked {
  const m = createMesh();
  const t = b.thick;
  const flesh: Color = [0.36, 0.35, 0.35];
  const navy: Color = [0.13, 0.15, 0.2];
  const L = b.torso;
  // 胴（やせて、あばらが浮く）と、丈の足りない上着
  m.limb(0).paint(M.smooth, flesh).lathe(0, 0, [[-0.06, 0.02], [0, 0.13 * t], [L * 0.18, 0.13 * t], [L * 0.38, 0.12 * t], [L * 0.66, 0.18 * t], [L * 0.86, 0.19 * t], [L * 0.96, 0.12 * t], [L * 1.02, 0.055 * t]], 14, 0.66, (_, y) => 1 + (y < L * 0.7 ? 0.05 * Math.sin((y / L) * 60) : 0));
  const from = L * (1 - b.coat);
  m.paint(M.cloth, navy).lathe(0, 0, [[from, 0.205 * t], [from + 0.02, 0.215 * t], [L * 0.7, 0.225 * t], [L * 0.88, 0.225 * t], [L * 0.97, 0.15 * t], [L * 1.0, 0.075 * t]], 16, 0.7, (a) => 1 + 0.04 * Math.sin(a * 5) + 0.02 * Math.sin(a * 11));
  // 水兵の襟
  m.paint(M.cloth, [0.24, 0.25, 0.28]).sheet(6, 4, (u, v) => {
    const a = (u - 0.5) * 2.4;
    const r = (0.09 + v * 0.17) * t;
    return [Math.sin(a) * r * 1.25, L * (1.0 - v * 0.2), Math.cos(a) * r * 0.85 + 0.02];
  });
  m.paint(M.cloth, [0.12, 0.13, 0.17]).lathe(0, 0, [[-0.12 * t, 0.12 * t], [0, 0.165 * t], [L * 0.1, 0.15 * t]], 12, 0.75);
  // 肩から垂れた、ぼろの外套（背が伸びてから、だれかが掛けたもの）
  m.paint(M.cloth, [0.17, 0.17, 0.18]).lathe(0, 0, [[L * 1.0, 0.07], [L * 0.94, 0.17], [L * 0.8, 0.215], [L * 0.45, 0.2], [0, 0.215], [-0.4, 0.235], [-0.62, 0.25]], 22, 0.8, (a, y) => {
    const f = Math.max(0, 0.8 - y) * 0.5;
    return 1 + 0.16 * f * Math.sin(a * 7 + 1) + 0.09 * f * Math.sin(a * 13) - (y < -0.3 ? 0.1 * Math.abs(Math.sin(a * 5.5)) : 0);
  });
  // 頭と、小さな帽子
  const h = b.head;
  m.limb(1).paint(M.smooth, [0.12, 0.12, 0.125]).lathe(0, 0, [[-h * 0.7, h * 0.34], [-h * 0.1, h * 0.38], [h * 0.15, h * 0.62], [h * 0.75, h * 0.72], [h * 1.3, h * 0.7], [h * 1.72, h * 0.42], [h * 1.85, 0.005]], 14, 1.14);
  m.paint(M.cloth, [0.1, 0.09, 0.09]).lathe(0, h * 0.1, [[h * 0.7, h * 0.72], [h * 1.1, h * 0.8], [h * 1.5, h * 0.76], [h * 1.8, h * 0.4], [h * 1.88, 0.004]], 14, 1.02);
  const cap = 0.72;
  m.paint(M.cloth, [0.32, 0.32, 0.34]).lathe(0, 0, [[h * 1.3, h * 0.78 * cap], [h * 1.56, h * 0.82 * cap], [h * 1.68, h * 0.97 * cap], [h * 1.84, h * 0.93 * cap], [h * 1.94, h * 0.6 * cap], [h * 1.97, 0.004]], 16, 1.06);
  m.paint(M.cloth, navy).lathe(0, 0, [[h * 1.3, h * 0.81 * cap], [h * 1.54, h * 0.85 * cap]], 16, 1.06);
  for (const x of [-0.012, 0.012]) m.tube([[x, h * 1.5, h * 0.78 * cap], [x * 3, h * 0.9, h * 1.05], [x * 5, h * 0.35, h * 1.0]], [0.006], 4);
  // 腕と脚。関節を原点にして、下へ伸ばす
  for (const [upper, lower] of [[2, 3], [4, 5]]) {
    const r = 0.062 * t;
    m.limb(upper).paint(M.cloth, navy).lathe(0, 0, [[-r * 1.4, r * 1.1], [0, r * 1.42], [r * 1.1, r * 0.9], [r * 1.5, 0.004]], 10);
    m.paint(M.smooth, flesh).tube([[0, 0.02, 0], [0, -b.arm * 0.4, 0], [0, -b.arm, 0]], [r * 0.95, r * 0.8, r * 0.72], 9);
    const s = Math.min(1, b.sleeve / 0.5);
    m.paint(M.cloth, navy).tube([[0, 0.05, 0], [0, -b.arm * 0.3 * s, 0], [0, -b.arm * s * 0.98, 0]], [r * 1.3, r * 1.42, r * 1.35], 10);
    m.limb(lower).paint(M.smooth, flesh).tube([[0, 0.01, 0], [0, -b.fore * 0.45, 0], [0, -b.fore, 0]], [r * 0.74, r * 0.66, r * 0.48], 9);
    // 手と、長い指
    const k = 1.5;
    m.paint(M.smooth, flesh).lathe(0, 0, [[-b.fore - 0.1 * k, 0.026 * k], [-b.fore - 0.06 * k, 0.036 * k], [-b.fore, 0.024 * k]], 8, 0.55);
    for (let i = 0; i < 4; i++) {
      const x = (i - 1.5) * 0.017 * k;
      const len = (0.13) * k * (1 - Math.abs(i - 1.4) * 0.09);
      m.tube([[x, -b.fore - 0.085 * k, 0], [x * 1.15, -b.fore - 0.085 * k - len * 0.55, -0.012 * k], [x * 1.1, -b.fore - 0.085 * k - len, 0.004]], [0.0085 * k, 0.0075 * k, 0.004 * k], 6);
    }
    m.tube([[0.03 * k, -b.fore - 0.03 * k, 0], [0.05 * k, -b.fore - 0.1 * k, -0.02 * k]], [0.01 * k, 0.006 * k], 6);
  }
  for (const [upper, lower] of [[6, 7], [8, 9]]) {
    const r = 0.085 * t;
    m.limb(upper).paint(M.smooth, flesh).tube([[0, 0.02, 0], [0, -b.leg * 0.5, 0], [0, -b.leg, 0]], [r * 1.05, r * 0.85, r * 0.7], 9);
    const s = Math.min(1, b.hem / 0.5);
    m.paint(M.cloth, [0.12, 0.13, 0.17]).tube([[0, 0.06, 0], [0, -b.leg * 0.4 * s, 0], [0, -b.leg * s * 0.98, 0]], [r * 1.35, r * 1.3, r * 1.22], 10);
    m.limb(lower).paint(M.smooth, flesh).tube([[0, 0.01, 0], [0, -b.shin * 0.35, 0.01], [0, -b.shin + 0.05, 0]], [r * 0.72, r * 0.78, r * 0.45], 9);
    m.paint(M.smooth, flesh).tube([[0, -b.shin + 0.04, 0.03], [0, -b.shin + 0.035, -0.05], [0, -b.shin + 0.02, -0.17 * (1.3)]], [0.036, 0.04, 0.02], 8);
  }
  return m.bake();
}
