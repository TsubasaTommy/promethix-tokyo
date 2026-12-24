/**
 * 立体を組み立てる小さな道具。頂点は 28 バイト:
 *   位置 f32×3 / 法線 i8×3 と素材の番号 u8 / 模様の座標 f32×2 / 色 u8×3 と骨の番号 u8
 * 模様の座標は m 単位の半分（2m で1周）。面の向きから自動で決める。
 */
import type { Figure } from './figures';

export type V3 = [number, number, number];

/** 素材。並びは materials.ts の層の番号 */
export const M = { block: 0, slab: 1, wood: 2, plaster: 3, smooth: 4, metal: 5, cloth: 6, rock: 7, tile: 8, sand: 9, lit: 10 } as const;
export type Material = (typeof M)[keyof typeof M];
export type Color = [number, number, number];

export const STRIDE = 28;

export const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const unit = (a: V3): V3 => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

export interface Baked {
  vertices: ArrayBuffer;
  indices: Uint32Array;
  /** まとまりごとの範囲と、囲む箱（見えないまとまりを描かないため） */
  parts: { start: number; count: number; min: V3; max: V3 }[];
}

/** 決まった順に出る乱数（同じ地図なら、いつも同じ形になる） */
export const seeded = (seed: number) => {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

export type Mesh = ReturnType<typeof createMesh>;

/** size を渡すと、その大きさ（m）の升目ごとにまとめて書き出す */
export function createMesh(size = 0) {
  const data: number[] = [];
  const faces: number[] = [];
  let mat: number = M.block;
  let color: Color = [1, 1, 1];
  let bone = 0;
  /** 木目を縦に通すか（縦長の角材）・上面だけ縦に通すか（奥へ長い角材） */
  let upright = false;
  let deep = false;
  /** いまの置き場所（位置・水平の回転・倍率） */
  let at = { x: 0, y: 0, z: 0, c: 1, s: 0, k: 1 };

  const vertex = (p: V3, n: V3, u: number, v: number): number => {
    const { x, y, z, c, s, k } = at;
    data.push(
      x + (p[0] * c - p[2] * s) * k, y + p[1] * k, z + (p[0] * s + p[2] * c) * k,
      n[0] * c - n[2] * s, n[1], n[0] * s + n[2] * c, mat, u, v, color[0], color[1], color[2], bone,
    );
    return data.length / 13 - 1;
  };
  /** 面の向きから、模様の座標を決める */
  const uvOf = (p: V3, n: V3): [number, number] => {
    const [ax, ay, az] = n.map(Math.abs);
    if (ay > ax && ay > az) return deep ? [p[2] / 2, p[0] / 2] : [p[0] / 2, p[2] / 2];
    const across = ax > az ? p[2] / 2 : p[0] / 2;
    return upright ? [p[1] / 2, across] : [across, p[1] / 2];
  };

  const mesh = {
    get count() { return data.length / 13; },
    paint(m: Material, c: Color = [1, 1, 1]) {
      mat = m;
      color = c;
      return mesh;
    },
    limb(n: number) {
      bone = n;
      return mesh;
    },
    /** 置き場所を変えて組み立てる。yaw は度（0 = 北 = -z） */
    place(x: number, y: number, z: number, yaw: number, k: number, draw: () => void) {
      const old = at;
      const a = (yaw * Math.PI) / 180;
      const c = Math.cos(a);
      const s = Math.sin(a);
      at = {
        x: old.x + (x * old.c - z * old.s) * old.k, y: old.y + y * old.k, z: old.z + (x * old.s + z * old.c) * old.k,
        c: old.c * c - old.s * s, s: old.s * c + old.c * s, k: old.k * k,
      };
      draw();
      at = old;
    },
    /** 四角形。a b c d は表から見て左まわり */
    quad(a: V3, b: V3, c: V3, d: V3, uv?: [number, number][], n: V3 = unit(cross(sub(b, a), sub(d, a)))) {
      const ps = [a, b, c, d];
      const i = ps.map((p, k) => vertex(p, n, ...(uv ? uv[k] : uvOf(p, n))));
      faces.push(i[0], i[1], i[2], i[0], i[2], i[3]);
    },
    tri(a: V3, b: V3, c: V3) {
      const n = unit(cross(sub(b, a), sub(c, a)));
      faces.push(...[a, b, c].map((p) => vertex(p, n, ...uvOf(p, n))));
    },
    /** 箱。中心と、幅・高さ・奥行き。模様は手前に寄せて、細い柱でも板目が通るようにする */
    box(x: number, y: number, z: number, w: number, h: number, d: number) {
      upright = mat === M.wood && h > Math.max(w, d);
      deep = mat === M.wood && d > w;
      const [x0, x1, y0, y1, z0, z1] = [x - w / 2, x + w / 2, y - h / 2, y + h / 2, z - d / 2, z + d / 2];
      mesh.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]);
      mesh.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]);
      mesh.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]);
      mesh.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]);
      mesh.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]);
      mesh.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]);
      upright = deep = false;
    },
    /** 輪切りの半径を積み重ねた、まるい形。profile は [高さ, 半径]。squash で前後につぶす */
    lathe(x: number, z: number, profile: [number, number][], sides = 12, squash = 1, wobble?: (angle: number, y: number) => number) {
      const rows = profile.map(([y, r], j) => {
        const [y0, r0] = profile[Math.max(0, j - 1)];
        const [y1, r1] = profile[Math.min(profile.length - 1, j + 1)];
        const slope = Math.atan2(-(r1 - r0), Math.abs(y1 - y0) + 1e-4);
        return Array.from({ length: sides + 1 }, (_, i) => {
          const a = (i / sides) * Math.PI * 2;
          const k = r * (wobble ? wobble(a, y) : 1);
          const n = unit([Math.sin(a) * Math.cos(slope), Math.sin(slope), (-Math.cos(a) * Math.cos(slope)) / squash]);
          return vertex([x + Math.sin(a) * k, y, z - Math.cos(a) * k * squash], n, (i / sides) * Math.max(1, Math.round(r * 3.2)) , y / 2);
        });
      });
      for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < sides; i++) {
        const [a, b, c, d] = [rows[j][i], rows[j][i + 1], rows[j + 1][i + 1], rows[j + 1][i]];
        faces.push(a, b, c, a, c, d);
      }
    },
    /** 点をつなぐ管。半径は点ごと */
    tube(points: V3[], radii: number[], sides = 7) {
      let side: V3 = [1, 0, 0];
      const rows = points.map((p, j) => {
        const dir = unit(sub(points[Math.min(points.length - 1, j + 1)], points[Math.max(0, j - 1)]));
        const ref: V3 = Math.abs(dir[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0];
        side = unit(cross(ref, dir));
        const up = cross(dir, side);
        const r = radii[Math.min(j, radii.length - 1)];
        return Array.from({ length: sides + 1 }, (_, i) => {
          const a = (i / sides) * Math.PI * 2;
          const n: V3 = [0, 1, 2].map((k) => side[k] * Math.cos(a) + up[k] * Math.sin(a)) as V3;
          return vertex([p[0] + n[0] * r, p[1] + n[1] * r, p[2] + n[2] * r], n, i / sides, j * 0.4);
        });
      });
      for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < sides; i++) {
        faces.push(rows[j][i], rows[j][i + 1], rows[j + 1][i + 1], rows[j][i], rows[j + 1][i + 1], rows[j + 1][i]);
      }
    },
    /** なめらかな面。f(u, v) は 0〜1 の格子の点を返す。flip で裏返す */
    sheet(nu: number, nv: number, f: (u: number, v: number) => V3, flip = false, uv?: (p: V3, u: number, v: number) => [number, number]) {
      const rows = Array.from({ length: nv + 1 }, (_, j) => Array.from({ length: nu + 1 }, (_, i) => {
        const [u, v, e] = [i / nu, j / nv, 0.01];
        const p = f(u, v);
        const n = unit(cross(sub(f(Math.min(1, u + e), v), f(Math.max(0, u - e), v)), sub(f(u, Math.min(1, v + e)), f(u, Math.max(0, v - e)))));
        const m: V3 = flip ? [-n[0], -n[1], -n[2]] : n;
        return vertex(p, m, ...(uv ? uv(p, u, v) : uvOf(p, m)));
      }));
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
        const [a, b, c, d] = [rows[j][i], rows[j][i + 1], rows[j + 1][i + 1], rows[j + 1][i]];
        faces.push(...(flip ? [a, c, b, a, d, c] : [a, b, c, a, c, d]));
      }
    },
    /** 彫った形を置く。くぼみの暗さは、色に掛けておく */
    model(f: Figure | undefined) {
      if (!f) return;
      const whole = color;
      const first = data.length / 13;
      for (let i = 0; i < f.shade.length; i++) {
        const p: V3 = [f.positions[i * 3], f.positions[i * 3 + 1], f.positions[i * 3 + 2]];
        const n: V3 = [f.normals[i * 3], f.normals[i * 3 + 1], f.normals[i * 3 + 2]];
        const k = 0.12 + 0.88 * f.shade[i];
        color = [whole[0] * k, whole[1] * k, whole[2] * k];
        vertex(p, n, ...uvOf(p, n));
      }
      for (const i of f.faces) faces.push(first + i);
      color = whole;
    },
    bake(): Baked {
      const n = data.length / 13;
      const vertices = new ArrayBuffer(n * STRIDE);
      const v = new DataView(vertices);
      for (let i = 0; i < n; i++) {
        const o = i * STRIDE;
        const d = i * 13;
        for (let k = 0; k < 3; k++) v.setFloat32(o + k * 4, data[d + k], true);
        const l = Math.hypot(data[d + 3], data[d + 4], data[d + 5]) || 1;
        for (let k = 0; k < 3; k++) v.setInt8(o + 12 + k, Math.round((data[d + 3 + k] / l) * 127));
        v.setUint8(o + 15, data[d + 6]);
        v.setFloat32(o + 16, data[d + 7], true);
        v.setFloat32(o + 20, data[d + 8], true);
        for (let k = 0; k < 3; k++) v.setUint8(o + 24 + k, Math.round(Math.min(1, Math.max(0, data[d + 9 + k])) * 255));
        v.setUint8(o + 27, data[d + 12]);
      }
      // 三角形を、中心のある升目ごとにまとめる
      const groups = new Map<string, number[]>();
      for (let f = 0; f < faces.length; f += 3) {
        const c = [0, 2].map((k) => (data[faces[f] * 13 + k] + data[faces[f + 1] * 13 + k] + data[faces[f + 2] * 13 + k]) / 3);
        const key = size ? `${Math.floor(c[0] / size)},${Math.floor(c[1] / size)}` : '';
        const g = groups.get(key);
        if (g) g.push(f);
        else groups.set(key, [f]);
      }
      const indices = new Uint32Array(faces.length);
      const parts: Baked['parts'] = [];
      let k = 0;
      for (const g of groups.values()) {
        const min: V3 = [1e9, 1e9, 1e9];
        const max: V3 = [-1e9, -1e9, -1e9];
        const start = k;
        for (const f of g) for (let i = 0; i < 3; i++) {
          const id = faces[f + i];
          indices[k++] = id;
          for (let a = 0; a < 3; a++) {
            min[a] = Math.min(min[a], data[id * 13 + a]);
            max[a] = Math.max(max[a], data[id * 13 + a]);
          }
        }
        parts.push({ start, count: k - start, min, max });
      }
      return { vertices, indices, parts };
    },
  };
  return mesh;
}
