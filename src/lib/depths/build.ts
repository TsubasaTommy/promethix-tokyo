/**
 * 地図から建物を組み立てる（壁・尖った天井・柱・家・船・らせんの坂・浜）。家具と人の形は props.ts。
 * 当たりの判定は game.ts が升目だけで行うので、ここの形は見た目だけに効く。
 */
import { CELL, OPAQUE, cellAt, floorAt, pitDepth, pitPath, placeOf, toCell, toWorld, type Level } from './levels';
import { M, createMesh, seeded, type Color, type Mesh, type V3 } from './mesh';
import { drawFixture, drawProp } from './props';

const H = CELL / 2;
const SIDES: [number, number][] = [[0, -1], [1, 0], [0, 1], [-1, 0]];
/** 戸口の高さと、家の軒の高さ */
const DOOR = 2.25;
const EAVES = 4.6;

/** 升目ごとの色むら */
const shade = (x: number, z: number, by = 0.12): number => 1 - by * (0.5 + 0.5 * Math.sin(x * 12.9898 + z * 78.233));

/** 高い天井の形。壁から離れるほど、尖ったアーチの曲線で高くなる */
export function vault(level: Level) {
  const rows = level.map.length;
  const cols = level.map[0].length;
  const spring = level.ceiling * (level.ceiling > 10 ? 0.56 : 0.62);
  const rise = level.ceiling - spring;
  const wall = (x: number, z: number) => {
    const c = cellAt(level, x, z);
    return OPAQUE.has(c) && !(level.id === 'hall' && c === '=');
  };
  const height = (wx: number, wz: number): number => {
    let d = rise;
    const cx = toCell(wx);
    const cz = toCell(wz);
    const n = Math.ceil(rise / CELL) + 1;
    for (let z = Math.max(0, cz - n); z <= Math.min(rows - 1, cz + n); z++) for (let x = Math.max(0, cx - n); x <= Math.min(cols - 1, cx + n); x++) {
      if (!wall(x, z)) continue;
      const ox = Math.max(0, Math.abs(wx - toWorld(x)) - H);
      const oz = Math.max(0, Math.abs(wz - toWorld(z)) - H);
      d = Math.min(d, Math.hypot(ox, oz));
    }
    return spring + Math.sqrt(Math.max(0, 2 * rise * d - d * d));
  };
  return { spring, height };
}

function interior(m: Mesh, level: Level): void {
  const { spring, height } = vault(level);
  const stone: Color = level.id === 'gate' ? [0.78, 0.8, 0.84] : level.id === 'church' ? [0.86, 0.84, 0.82] : [0.74, 0.77, 0.8];
  const trim = stone.map((c) => c * 1.12) as Color;
  const isWall = (x: number, z: number) => OPAQUE.has(cellAt(level, x, z)) && cellAt(level, x, z) !== '=';
  const low = (c: string) => c === '_' || c === 'd';

  const cover = (wx: number, wz: number) => {
    const n = spring > 5 ? 3 : 5;
    m.paint(M.smooth, stone.map((s) => s * 0.74) as Color).sheet(n, n, (u, v) => {
      const px = wx - H + u * CELL;
      const pz = wz - H + v * CELL;
      return [px, height(px, pz), pz];
    });
  };
  level.map.forEach((row, z) => [...row].forEach((c, x) => {
    const wx = toWorld(x);
    const wz = toWorld(z);
    const k = shade(x, z);
    // 船は建物の中にあるので、その上にも天井がいる
    if (c === '=' || low(c)) return cover(wx, wz);
    if (OPAQUE.has(c)) return;
    // 床（水のたまった所は、水面のぶん下げる）
    const y = c === ',' ? -0.07 : 0;
    m.paint(M.slab, [0.82 * k, 0.84 * k, 0.88 * k]).quad([wx - H, y, wz + H], [wx + H, y, wz + H], [wx + H, y, wz - H], [wx - H, y, wz - H]);
    // 天井
    cover(wx, wz);
    // 壁と、幅木・胴蛇腹
    SIDES.forEach(([dx, dz]) => {
      if (!isWall(x + dx, z + dz)) return;
      const cx = wx + dx * H;
      const cz = wz + dz * H;
      const [tx, tz] = [-dz * H, dx * H];
      const kk = shade(x + dx * 3, z + dz * 5, 0.16);
      m.paint(M.block, stone.map((s) => s * kk) as Color).quad([cx - tx, y, cz - tz], [cx + tx, y, cz + tz], [cx + tx, spring, cz + tz], [cx - tx, spring, cz - tz]);
      m.paint(M.smooth, trim);
      const slab = (yy: number, h: number, out: number) => m.box(cx - dx * out * 0.5, yy, cz - dz * out * 0.5, dx ? out : CELL, h, dz ? out : CELL);
      slab(0.16, 0.36, 0.13);
      slab(0.38, 0.08, 0.08);
      slab(spring - 0.1, 0.2, 0.2);
      if (spring > 6) slab(3.95, 0.14, 0.12);
    });
    // 壁の継ぎ目に立つ、細い付け柱
    SIDES.forEach(([dx, dz]) => {
      const [tx, tz] = [-dz, dx];
      if (!isWall(x + dx, z + dz) || !isWall(x + dx + tx, z + dz + tz) || isWall(x + tx, z + tz) || low(cellAt(level, x + tx, z + tz)) || cellAt(level, x + tx, z + tz) === '=') return;
      const px = wx + dx * H + tx * H;
      const pz = wz + dz * H + tz * H;
      const r = spring > 6 ? 0.2 : 0.13;
      m.paint(M.smooth, trim).lathe(px, pz, [[0, r * 1.7], [0.42, r * 1.7], [0.5, r], [spring - 0.55, r], [spring - 0.42, r * 1.25], [spring - 0.12, r * 2], [spring, r * 2.1]], 8);
    });
    // 廊下の横断アーチ
    for (const [dx, dz] of [[1, 0], [0, 1]]) {
      if (!isWall(x + dx, z + dz) || !isWall(x - dx, z - dz) || spring > 6) continue;
      const pts: V3[] = Array.from({ length: 13 }, (_, i) => {
        const t = -H + (i / 12) * CELL;
        const px = wx + dx * t * 0.97;
        const pz = wz + dz * t * 0.97;
        return [px, Math.max(spring, height(px, pz)) - 0.06, pz];
      });
      m.paint(M.smooth, trim).tube(pts, [0.12], 6);
    }
    if (c === 'o') column(m, wx, wz, Math.min(height(wx, wz), level.ceiling), spring, trim);
  }));

  // 聖堂の奥の口。上は壁でふさぎ、薔薇窓の石の枠を付ける
  if (level.id === 'church') {
    m.paint(M.block, stone).quad([18, 3.8, 10], [20, 3.8, 10], [20, level.ceiling, 10], [18, level.ceiling, 10]);
    for (const [r, w] of [[1.72, 0.14], [1.92, 0.09]]) m.paint(M.smooth, trim).tube(Array.from({ length: 41 }, (_, i) => [19 + Math.sin((i / 40) * Math.PI * 2) * r, 6.05 + Math.cos((i / 40) * Math.PI * 2) * r, 10.26] as V3), [w], 7);
  }

  // 柱どうしを渡るアーチ
  level.map.forEach((row, z) => [...row].forEach((c, x) => {
    if (c !== 'o') return;
    for (const [dx, dz] of [[1, 0], [0, 1]]) for (let n = 1; n <= 8; n++) {
      const other = cellAt(level, x + dx * n, z + dz * n);
      if (OPAQUE.has(other)) break;
      if (other !== 'o') continue;
      arch(m, [toWorld(x), spring, toWorld(z)], [toWorld(x + dx * n), spring, toWorld(z + dz * n)], Math.min(n * CELL * 0.62, level.ceiling - spring - 0.3), spring > 6 ? 0.22 : 0.15, trim);
      break;
    }
  }));
}

/** 束ねた柱。まわりに細い柱が4本付く */
function column(m: Mesh, x: number, z: number, top: number, spring: number, color: Color): void {
  const big = spring > 6;
  const r = big ? 0.36 : 0.26;
  m.paint(M.smooth, color);
  m.box(x, 0.12, z, r * 3, 0.24, r * 3);
  m.lathe(x, z, [[0.24, r * 1.45], [0.34, r * 1.5], [0.42, r * 1.25], [0.55, r * 1.15], [0.62, r], [spring - 0.7, r], [spring - 0.6, r * 1.15], [spring - 0.45, r * 1.1], [spring - 0.12, r * 1.75], [spring, r * 1.85], [spring + 0.02, r * 0.9], [top, r * 0.8]], 14);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    m.lathe(x + Math.sin(a) * r, z + Math.cos(a) * r, [[0.3, r * 0.42], [spring - 0.6, r * 0.42], [spring - 0.3, r * 0.6]], 8);
  }
}

/** 2点を渡る、尖ったアーチの骨 */
function arch(m: Mesh, a: V3, b: V3, rise: number, r: number, color: Color): void {
  const pts: V3[] = Array.from({ length: 25 }, (_, i) => {
    const t = i / 24;
    const s = 1 - Math.abs(t * 2 - 1);
    // 円弧2つを、頂点で突き合わせる
    const y = Math.sqrt(Math.max(0, 1 - (1 - s) * (1 - s) * 0.92 - 0.08 * (1 - s))) * rise;
    return [a[0] + (b[0] - a[0]) * t, a[1] - 0.1 + y, a[2] + (b[2] - a[2]) * t];
  });
  m.paint(M.smooth, color).tube(pts, [r], 7);
}

/* ── 船 ── */
const SHIP = { x: 17, stern: 30, bow: 5.2, deck: 4.7 };
const beam = (z: number): number => {
  const pts: [number, number][] = [[5.2, 0.05], [6, 0.7], [8, 2.2], [10, 3.55], [12, 4.5], [14, 5], [30, 4.95]];
  for (let i = 1; i < pts.length; i++) if (z <= pts[i][0]) {
    const [a, b] = [pts[i - 1], pts[i]];
    return a[1] + ((z - a[0]) / (b[0] - a[0])) * (b[1] - a[1]);
  }
  return 4.95;
};
/** 舷の線。船首と船尾で高くなる */
const sheer = (z: number): number => 5.2 + 2.6 * Math.pow(Math.max(0, (14 - z) / 9), 2) + 1.1 * Math.pow(Math.max(0, (z - 22) / 8), 2);
const hull = (side: number, z: number, y: number): V3 => {
  const t = Math.min(1, Math.max(0, y / sheer(z)));
  return [SHIP.x + side * beam(z) * (1.012 + 0.03 * Math.sin(t * Math.PI)) * (z < 14 ? 0.72 + 0.28 * t : 1), y, z - (z < 9 ? (t - 0.4) * (9 - z) * 0.42 : 0)];
};
function ship(m: Mesh): void {
  const rand = seeded(404);
  const wood: Color = [0.5, 0.42, 0.36];
  // 外板。破れた所（戸口）だけ空ける
  for (const side of [1, -1]) for (let z = SHIP.bow; z < SHIP.stern - 0.01; z += 0.8) {
    const z1 = Math.min(SHIP.stern, z + 0.8);
    for (let j = 0; j < 10; j++) {
      const at = (zz: number, jj: number) => hull(side, zz, (jj / 10) * sheer(zz));
      const mid = (j + 0.5) * 0.1 * sheer(z + 0.4);
      if (side > 0 && z > 23.3 && z < 26 && mid < 2.6) continue;
      const [a, b, c, d] = [at(z, j), at(z1, j), at(z1, j + 1), at(z, j + 1)];
      const k = 0.8 + rand() * 0.25;
      m.paint(M.wood, wood.map((w) => w * k) as Color);
      const uv: [number, number][] = [[z / 2, a[1] / 2], [z1 / 2, b[1] / 2], [z1 / 2, c[1] / 2], [z / 2, d[1] / 2]];
      if (side > 0) m.quad(b, a, d, c, [uv[1], uv[0], uv[3], uv[2]]);
      else m.quad(a, b, c, d, uv);
    }
  }
  m.paint(M.slab, [0.5, 0.52, 0.55]).quad([12, -0.005, 30], [22, -0.005, 30], [22, -0.005, 6], [12, -0.005, 6]);
  // 破れ目のささくれと、戸口の枠
  for (let i = 0; i < 16; i++) {
    const z = 23.6 + rand() * 2.8;
    const y = 2.1 + rand() * 0.7;
    m.paint(M.wood, [0.42, 0.34, 0.29]).tube([[22.02, y, z], [22.05 + rand() * 0.3, y - 0.3 - rand() * 0.7, z + (rand() - 0.5) * 0.5]], [0.05, 0.015], 4);
  }
  // 腰の帯板・船べり
  for (const side of [1, -1]) for (const [y, r] of [[0.86, 0.1], [1, 0.13]]) {
    m.paint(M.wood, [0.36, 0.29, 0.25]).tube(Array.from({ length: 26 }, (_, i) => {
      const z = SHIP.bow + 0.05 + (i / 25) * (SHIP.stern - SHIP.bow - 0.05);
      const p = hull(side, z, sheer(z) * y);
      return [p[0] + side * 0.04, p[1], p[2]] as V3;
    }), [r], 6);
  }
  // 船首の柱
  m.paint(M.wood, [0.36, 0.29, 0.25]).tube(Array.from({ length: 9 }, (_, i) => {
    const y = (i / 8) * (sheer(SHIP.bow) + 0.5);
    const p = hull(0, SHIP.bow, y);
    return [SHIP.x, y, p[2] - 0.02] as V3;
  }), [0.2], 7);
  // 船尾の板・甲板
  const s = SHIP.stern;
  m.paint(M.wood, [0.44, 0.37, 0.32]);
  m.quad([SHIP.x - 4.95, 0, s], [SHIP.x + 4.95, 0, s], [SHIP.x + 4.95, sheer(s), s], [SHIP.x - 4.95, sheer(s), s]);
  m.quad([SHIP.x + 4.95, 0, s - 0.1], [SHIP.x - 4.95, 0, s - 0.1], [SHIP.x - 4.95, sheer(s), s - 0.1], [SHIP.x + 4.95, sheer(s), s - 0.1]);
  for (const x of [-4.95, 4.95]) m.box(SHIP.x + x, sheer(s) / 2, s + 0.02, 0.34, sheer(s), 0.3);
  m.box(SHIP.x, 3.75, s + 0.08, 9.8, 0.18, 0.24);
  m.box(SHIP.x, 2.3, s + 0.08, 9.8, 0.18, 0.24);
  for (const x of [-3, -1.5, 1.5, 3]) {
    m.paint(M.wood, [0.3, 0.25, 0.22]).box(SHIP.x + x, 5, s + 0.05, 1.0, 1.15, 0.16);
    m.paint(M.metal, [0.05, 0.06, 0.08]).box(SHIP.x + x, 5, s + 0.1, 0.8, 0.95, 0.12);
    m.paint(M.wood, [0.3, 0.25, 0.22]).box(SHIP.x + x, 5, s + 0.16, 0.05, 0.95, 0.05);
  }
  m.paint(M.wood, [0.42, 0.36, 0.32]).quad([SHIP.x - 4.9, SHIP.deck, s], [SHIP.x + 4.9, SHIP.deck, s], [SHIP.x + 3.6, SHIP.deck, 9], [SHIP.x - 3.6, SHIP.deck, 9]);
  // 支えの丸太（傾いて座礁している）
  for (const [x, z, lean] of [[11, 14, 1], [11.2, 20, 1], [23, 15, -1], [22.9, 20.5, -1]]) m.paint(M.wood, [0.4, 0.33, 0.28]).tube([[x - lean * 1.1, 0, z], [x + lean * 0.95, 4.2, z + 0.4]], [0.15, 0.13], 7);
}

/** 天井の低い部屋（家と船の中） */
function rooms(m: Mesh, level: Level): void {
  const inShip = level.id === 'hall';
  const lowH = level.low;
  level.map.forEach((row, z) => [...row].forEach((c, x) => {
    if (c !== '_' && c !== 'd') return;
    const wx = toWorld(x);
    const wz = toWorld(z);
    const k = shade(x, z);
    const top = c === 'd' ? DOOR : lowH;
    m.paint(M.wood, [0.52 * k, 0.45 * k, 0.4 * k]).quad([wx - H, 0.005, wz + H], [wx + H, 0.005, wz + H], [wx + H, 0.005, wz - H], [wx - H, 0.005, wz - H]);
    m.paint(M.wood, [0.36, 0.31, 0.28]).quad([wx - H, top, wz - H], [wx + H, top, wz - H], [wx + H, top, wz + H], [wx - H, top, wz + H]);
    if (c === '_') for (const o of [-0.5, 0.5]) m.paint(M.wood, [0.42, 0.35, 0.3]).box(wx, top - 0.09, wz + o, CELL, 0.18, 0.16);
    SIDES.forEach(([dx, dz]) => {
      const other = cellAt(level, x + dx, z + dz);
      const cx = wx + dx * H;
      const cz = wz + dz * H;
      const [tx, tz] = [-dz * H, dx * H];
      const face = (y0: number, y1: number) => m.quad([cx - tx, y0, cz - tz], [cx + tx, y0, cz + tz], [cx + tx, y1, cz + tz], [cx - tx, y1, cz - tz]);
      if (OPAQUE.has(other)) {
        m.paint(inShip || c === 'd' ? M.wood : M.plaster, inShip ? [0.5 * k, 0.43 * k, 0.38 * k] : c === 'd' ? [0.4, 0.33, 0.28] : [0.72 * k, 0.68 * k, 0.6 * k]);
        face(0, top);
        if (c === '_') {
          m.paint(M.wood, [0.36, 0.3, 0.26]).box(cx - dx * 0.04, 0.11, cz - dz * 0.04, dx ? 0.08 : CELL, 0.22, dz ? 0.08 : CELL);
          for (const e of [-1, 1]) m.box(cx - dx * 0.05 + tx * e * 0.94, top / 2, cz - dz * 0.05 + tz * e * 0.94, 0.12, top, 0.12);
        }
      } else if (c === '_' && other === 'd') {
        m.paint(inShip ? M.wood : M.plaster, inShip ? [0.5, 0.43, 0.38] : [0.7, 0.66, 0.58]);
        face(DOOR, lowH);
        m.paint(M.wood, [0.34, 0.28, 0.24]).box(cx - dx * 0.05, DOOR + 0.04, cz - dz * 0.05, dx ? 0.14 : CELL, 0.2, dz ? 0.14 : CELL);
      }
    });
  }));
}

/* ── 町 ── */
function streets(m: Mesh, level: Level): void {
  const rand = seeded(17);
  const W = level.map[0].length;
  const D = level.map.length;
  const street = (c: string) => c === '.' || c === 'i' || c === '~';
  level.map.forEach((row, z) => [...row].forEach((c, x) => {
    const wx = toWorld(x);
    const wz = toWorld(z);
    const k = shade(x, z, 0.2);
    if (c === '.') {
      m.paint(M.slab, [0.66 * k, 0.68 * k, 0.72 * k]).quad([wx - H, 0, wz + H], [wx + H, 0, wz + H], [wx + H, 0, wz - H], [wx - H, 0, wz - H]);
      SIDES.forEach(([dx, dz]) => {
        const o = cellAt(level, x + dx, z + dz);
        if (o !== '~' && !(o === 'i' && dz)) return;
        // 水路の石垣と縁石
        const cx = wx + dx * H;
        const cz = wz + dz * H;
        if (o === '~') m.paint(M.smooth, [0.7, 0.72, 0.75]).box(cx - dx * 0.15, 0.1, cz - dz * 0.15, dx ? 0.3 : CELL, 0.22, dz ? 0.3 : CELL);
        const [tx, tz] = [dz * H, -dx * H];
        m.paint(M.block, [0.5, 0.54, 0.55]).quad([cx - tx, -1.6, cz - tz], [cx + tx, -1.6, cz + tz], [cx + tx, 0, cz + tz], [cx - tx, 0, cz - tz]);
      });
    }
    if (c === 'i') {
      m.paint(M.wood, [0.5 * k, 0.44 * k, 0.4 * k]).quad([wx - H, 0.02, wz + H], [wx + H, 0.02, wz + H], [wx + H, 0.02, wz - H], [wx - H, 0.02, wz - H]);
      m.box(wx, -0.12, wz, CELL, 0.2, CELL);
      for (const [dx] of [[-1], [1]]) if (cellAt(level, x + dx, z) === '~') {
        m.box(wx + dx * 0.94, 0.95, wz, 0.1, 0.1, CELL);
        m.box(wx + dx * 0.94, 0.5, wz, 0.06, 0.06, CELL);
        for (const o of [-0.95, 0, 0.95]) m.box(wx + dx * 0.94, 0.48, wz + o, 0.12, 1.0, 0.12);
      }
    }
    if (c === '~') m.paint(M.rock, [0.25, 0.28, 0.3]).quad([wx - H, -1.6, wz + H], [wx + H, -1.6, wz + H], [wx + H, -1.6, wz - H], [wx - H, -1.6, wz - H]);
    if (!street(c)) return;
    // まわりを囲む、流れ着いた建物の壁
    SIDES.forEach(([dx, dz]) => {
      if (cellAt(level, x + dx, z + dz) !== '#') return;
      const cx = wx + dx * H;
      const cz = wz + dz * H;
      const [tx, tz] = [-dz * H, dx * H];
      const h = 6 + Math.floor(rand() * 5) * 1.3;
      const kk = shade(x, z, 0.35);
      const y0 = c === '~' ? -1.6 : 0;
      m.paint(M.block, [0.58 * kk, 0.62 * kk, 0.68 * kk]).quad([cx - tx, y0, cz - tz], [cx + tx, y0, cz + tz], [cx + tx, h, cz + tz], [cx - tx, h, cz - tz]);
      m.box(cx + dx * 0.95, h / 2, cz + dz * 0.95, dx ? 1.9 : CELL, h, dz ? 1.9 : CELL);
      m.paint(M.smooth, [0.6, 0.63, 0.68]).box(cx - dx * 0.1, 3.4, cz - dz * 0.1, dx ? 0.2 : CELL, 0.2, dz ? 0.2 : CELL);
      if (c !== '~') m.box(cx - dx * 0.06, 0.2, cz - dz * 0.06, dx ? 0.12 : CELL, 0.4, dz ? 0.12 : CELL);
      const isGate = level.things.some((t) => t.kind === 'gate' && t.at[0] === x && t.at[1] === z && dz < 0);
      if (!isGate && rand() < 0.6) windowOn(m, cx, cz, -dx, -dz, 4.6, rand);
      if (rand() < 0.4) {
        // 屋根の上の細い塔
        const r = 0.5 + rand() * 0.6;
        const t = h + 2 + rand() * 7;
        m.paint(M.block, [0.5, 0.54, 0.6]).lathe(cx + dx, cz + dz, [[h - 0.2, r], [t, r * 0.92], [t + 0.15, r * 1.25], [t + 0.35, r * 1.2], [t + 3 + r * 3, 0.02]], 8);
        // 遠くの塔には、灯のともった窓がある。だれが灯しているのかは分からない
        const own = seeded(x * 131 + z * 17 + 7);
        if (own() < 0.45) {
          const y = h + (t - h) * (0.45 + 0.35 * own());
          m.paint(M.lit, [1, 0.5, 0.18]).box(cx + dx * (1 - r * 0.94), y, cz + dz * (1 - r * 0.94), dx ? 0.06 : 0.2, 0.42, dz ? 0.06 : 0.2);
        }
      }
    });
  }));
  // 家。B のかたまりごとに外壁と屋根を付ける
  const seen = new Set<string>();
  for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) {
    if (cellAt(level, x, z) !== 'B' || seen.has(`${x},${z}`)) continue;
    let x1 = x;
    let z1 = z;
    while (cellAt(level, x1 + 1, z) === 'B') x1++;
    while ('Bd'.includes(cellAt(level, x, z1 + 1)) || 'Bd'.includes(cellAt(level, x1, z1 + 1))) z1++;
    for (let a = x; a <= x1; a++) for (let b = z; b <= z1; b++) seen.add(`${a},${b}`);
    house(m, level, toWorld(x) - H, toWorld(z) - H, toWorld(x1) + H, toWorld(z1) + H, rand);
  }
}

function windowOn(m: Mesh, x: number, z: number, nx: number, nz: number, y: number, rand: () => number): void {
  const [w, h] = [0.8, 1.25];
  const put = (off: number, yy: number, ww: number, hh: number, out: number, depth: number) =>
    m.box(x + nz * off + nx * out, yy, z - nx * off + nz * out, nx ? depth : ww, hh, nz ? depth : ww);
  m.paint(M.metal, [0.05, 0.06, 0.08]);
  put(0, y, w, h, 0.02, 0.05);
  m.paint(M.wood, [0.32, 0.27, 0.24]);
  put(0, y, 0.05, h, 0.05, 0.05);
  put(0, y, w, 0.05, 0.05, 0.05);
  put(-w / 2, y, 0.1, h + 0.2, 0.05, 0.1);
  put(w / 2, y, 0.1, h + 0.2, 0.05, 0.1);
  put(0, y + h / 2 + 0.05, w + 0.3, 0.12, 0.08, 0.18);
  put(0, y - h / 2 - 0.05, w + 0.3, 0.12, 0.08, 0.18);
  if (rand() < 0.4) m.box(x + nz * w * 0.75 + nx * 0.12, y, z - nx * w * 0.75 + nz * 0.12, nx ? 0.06 : w * 0.5, h, nz ? 0.06 : w * 0.5);
}

function house(m: Mesh, level: Level, x0: number, z0: number, x1: number, z1: number, rand: () => number): void {
  const plaster: Color = [0.56 + rand() * 0.16, 0.54 + rand() * 0.1, 0.5 + rand() * 0.08];
  const beamColor: Color = [0.32, 0.26, 0.22];
  const cols = Math.round((x1 - x0) / CELL);
  const rows = Math.round((z1 - z0) / CELL);
  const edge = (i: number, n: number, along: 'x' | 'z', at: number, out: number) => {
    // 1升ぶんの外壁。戸口なら、上だけ
    const c = along === 'x' ? cellAt(level, toCell(x0 + (i + 0.5) * CELL), toCell(at - out * H)) : cellAt(level, toCell(at - out * H), toCell(z0 + (i + 0.5) * CELL));
    const door = c === 'd';
    const a = (along === 'x' ? x0 : z0) + i * CELL;
    const b = a + CELL;
    const y0 = door ? DOOR : 0;
    const p = (t: number, y: number): V3 => (along === 'x' ? [t, y, at] : [at, y, t]);
    const flip = along === 'x' ? out < 0 : out > 0;
    m.paint(M.plaster, plaster);
    if (flip) m.quad(p(b, y0), p(a, y0), p(a, EAVES), p(b, EAVES));
    else m.quad(p(a, y0), p(b, y0), p(b, EAVES), p(a, EAVES));
    m.paint(M.wood, beamColor);
    const bar = (t: number, y: number, w: number, h: number) => (along === 'x' ? m.box(t, y, at + out * 0.05, w, h, 0.12) : m.box(at + out * 0.05, y, t, 0.12, h, w));
    bar(a, EAVES / 2, 0.2, EAVES);
    if (i === n - 1) bar(b, EAVES / 2, 0.2, EAVES);
    bar((a + b) / 2, 2.6, CELL, 0.2);
    bar((a + b) / 2, EAVES - 0.1, CELL, 0.2);
    if (door) {
      bar((a + b) / 2, DOOR + 0.05, CELL, 0.2);
      bar(a + 0.14, DOOR / 2, 0.16, DOOR);
      bar(b - 0.14, DOOR / 2, 0.16, DOOR);
    } else {
      m.paint(M.block, [0.5, 0.53, 0.56]);
      bar((a + b) / 2, 0.28, CELL, 0.56);
      if (rand() < 0.7) windowOn(m, along === 'x' ? (a + b) / 2 : at, along === 'x' ? at : (a + b) / 2, along === 'x' ? 0 : out, along === 'x' ? out : 0, rand() < 0.5 ? 1.55 : 3.6, rand);
    }
  };
  for (let i = 0; i < cols; i++) { edge(i, cols, 'x', z0, -1); edge(i, cols, 'x', z1, 1); }
  for (let i = 0; i < rows; i++) { edge(i, rows, 'z', x0, -1); edge(i, rows, 'z', x1, 1); }
  // 切妻屋根。長い方に棟を通す
  const longX = x1 - x0 >= z1 - z0;
  const over = 0.55;
  const half = (longX ? z1 - z0 : x1 - x0) / 2;
  const ridge = EAVES + half * 0.95;
  const eave = EAVES - over * 0.95;
  const P = (along: number, across: number, y: number): V3 => (longX ? [along, y, (z0 + z1) / 2 + across] : [(x0 + x1) / 2 + across, y, along]);
  const [s, e] = longX ? [x0 - over, x1 + over] : [z0 - over, z1 + over];
  const uv = (len: number): [number, number][] => [[0, 0], [len / 2, 0], [len / 2, (half + over) / 1.45], [0, (half + over) / 1.45]];
  m.paint(M.tile, [0.42, 0.46, 0.52]);
  const slope = (sign: number) => {
    const a = P(s, sign * (half + over), eave);
    const b = P(e, sign * (half + over), eave);
    const c = P(e, 0, ridge);
    const d = P(s, 0, ridge);
    if ((sign > 0) === longX) m.quad(a, b, c, d, uv(e - s));
    else m.quad(b, a, d, c, uv(e - s));
  };
  slope(1);
  slope(-1);
  m.paint(M.wood, beamColor);
  for (const at of [s, e]) for (const sign of [1, -1]) m.tube([P(at, sign * (half + over), eave), P(at, 0, ridge)], [0.09], 4);
  m.paint(M.plaster, plaster);
  for (const [at, out] of [[longX ? x0 : z0, -1], [longX ? x1 : z1, 1]]) {
    const [a, b, c] = [P(at, -half, EAVES), P(at, half, EAVES), P(at, 0, ridge)];
    if ((out > 0) === longX) m.tri(b, a, c);
    else m.tri(a, b, c);
  }
  // 煙突
  const cx = P(s + (e - s) * (0.25 + rand() * 0.5), half * 0.4, 0);
  m.paint(M.block, [0.5, 0.5, 0.52]).box(cx[0], ridge - 0.2, cx[2], 0.7, 2.4, 0.7);
  m.box(cx[0], ridge + 1.05, cx[2], 0.9, 0.16, 0.9);
}

/* ── らせんの坂 ── */
function pit(m: Mesh, level: Level): void {
  const path = pitPath(level.pit!);
  const drop = level.pit!.drop;
  const bottom = pitDepth(level);
  const index = new Map(path.map(([x, z], i) => [`${x},${z}`, i]));
  const top = level.ceiling;
  const stone: Color = [0.7, 0.72, 0.76];
  const [cx, cz] = level.pit!.center;
  path.forEach(([x, z], i) => {
    const wx = toWorld(x);
    const wz = toWorld(z);
    const y = -i * drop;
    const next = path[i + 1];
    const before = path[i - 1];
    const flat = !next || !before || next[0] - x !== x - before[0];
    const k = shade(x, z);
    m.paint(M.slab, [0.78 * k, 0.8 * k, 0.84 * k]);
    if (flat) m.box(wx, y - 0.6, wz, CELL, 1.2, CELL);
    else {
      const [dx, dz] = [next[0] - x, next[1] - z];
      // 1升を3段に分ける
      for (let s = 0; s < 3; s++) {
        const t = (s - 1) * (CELL / 3);
        m.box(wx + dx * t, y - (s - 1) * (drop / 3) - 0.6, wz + dz * t, dx ? CELL / 3 : CELL, 1.2, dz ? CELL / 3 : CELL);
      }
    }
    // 外の壁と付け柱
    SIDES.forEach(([dx, dz]) => {
      const o = cellAt(level, x + dx, z + dz);
      if (o !== '#') return;
      const ax = wx + dx * H;
      const az = wz + dz * H;
      const [tx, tz] = [-dz * H, dx * H];
      m.paint(M.block, stone.map((c) => c * shade(x + dx, z + dz, 0.2)) as Color).quad([ax - tx, y - 1, az - tz], [ax + tx, y - 1, az + tz], [ax + tx, top, az + tz], [ax - tx, top, az - tz]);
      if (i % 3 === 0 && !flat) {
        // 内側にも柱を立て、アーチを渡して回廊にする
        m.paint(M.smooth, [0.76, 0.78, 0.82]).lathe(ax - dx * CELL, az - dz * CELL, [[y - 0.6, 0.17], [y + 0.12, 0.17], [y + 0.2, 0.11], [y + 4.4, 0.1], [y + 4.75, 0.2], [y + 4.95, 0.22]], 8);
        m.lathe(ax, az, [[y - 1, 0.24], [y + 0.5, 0.24], [y + 0.6, 0.15], [y + 4.4, 0.15], [y + 4.9, 0.3], [y + 5, 0.32]], 8);
        const a: V3 = [ax, y + 4.9, az];
        const b: V3 = [ax - dx * CELL, y + 4.9, az - dz * CELL];
        arch(m, a, b, 1.3, 0.11, [0.76, 0.78, 0.82]);
      }
      m.paint(M.smooth, [0.72, 0.74, 0.78]).box(ax - dx * 0.05, y + 0.1, az - dz * 0.05, dx ? 0.1 : CELL, 0.5, dz ? 0.1 : CELL);
    });
  });
  // 手すりと、その下の壁
  level.map.forEach((row, z) => [...row].forEach((c, x) => {
    const wx = toWorld(x);
    const wz = toWorld(z);
    const r = Math.max(Math.abs(x - cx), Math.abs(z - cz));
    if (r <= 6 && c === '.') m.paint(M.slab, [0.74, 0.76, 0.8]).quad([wx - H, bottom, wz + H], [wx + H, bottom, wz + H], [wx + H, bottom, wz - H], [wx - H, bottom, wz - H]);
    if (r !== 6) return;
    const near = SIDES.map(([dx, dz]) => index.get(`${x + dx},${z + dz}`)).filter((i): i is number => i !== undefined);
    const corner = !near.length ? [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([dx, dz]) => index.get(`${x + dx},${z + dz}`)).filter((i): i is number => i !== undefined) : near;
    if (c === '.') {
      // 坂の終わりから中へ入る口
      m.paint(M.smooth, [0.72, 0.74, 0.78]).box(wx, bottom + 3.4, wz, CELL, 1, CELL);
      return;
    }
    // 坂より少し低い所までを、壁でうめる
    const h = corner.length ? -Math.max(...corner) * drop - drop * 0.5 - 0.02 : top;
    m.paint(M.block, stone).box(wx, (h + bottom) / 2, wz, CELL, h - bottom, CELL);
  }));
  // 手すり。坂に沿って傾ける
  path.forEach(([x, z], i) => {
    const side = SIDES.find(([dx, dz]) => cellAt(level, x + dx, z + dz) === 'w');
    if (!side) return;
    const next = path[i + 1] ?? [x + (x - path[i - 1][0]), z + (z - path[i - 1][1])];
    const [dx, dz] = [next[0] - x, next[1] - z];
    const at = (t: number, y: number): V3 => [toWorld(x) + side[0] * H * 0.94 + dx * t * H, -(i + t * 0.5) * drop + y, toWorld(z) + side[1] * H * 0.94 + dz * t * H];
    m.paint(M.smooth, [0.74, 0.76, 0.8]);
    m.tube([at(-1, 0.94), at(1, 0.94)], [0.1], 6);
    m.tube([at(-1, 0.08), at(1, 0.08)], [0.12], 4);
    for (const t of [-0.75, -0.25, 0.25, 0.75]) {
      const [bx, by, bz] = at(t, 0);
      m.lathe(bx, bz, [[by + 0.1, 0.055], [by + 0.2, 0.035], [by + 0.45, 0.075], [by + 0.7, 0.032], [by + 0.9, 0.055]], 7);
    }
  });
  // 上をふさぐ、割れた丸天井の骨
  const [ox, oz] = [toWorld(cx), toWorld(cz)];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const pts: V3[] = Array.from({ length: 10 }, (_, j) => {
      const t = j / 9;
      const r = 15 * Math.cos(t * 1.25);
      return [ox + Math.sin(a) * r, top - 3 + Math.sin(t * 1.4) * 7, oz + Math.cos(a) * r];
    });
    m.paint(M.smooth, [0.6, 0.62, 0.66]).tube(pts, [0.35, 0.25], 6);
  }
}

/* ── 浜 ── */
export const sandAt = (x: number, z: number): number => {
  const [cx, cz] = [toWorld(6.8), toWorld(7.2)];
  const d = Math.hypot((x - cx) / 12.5, (z - cz) / 11);
  return 0.42 - 1.15 * Math.pow(d, 2.4) + 0.05 * Math.sin(x * 0.9 + z * 0.4) + 0.03 * Math.sin(x * 2.3 - z * 1.7);
};
function beach(m: Mesh): void {
  m.paint(M.sand, [0.86, 0.78, 0.68]).sheet(56, 56, (u, v) => {
    const x = -8 + u * 46;
    const z = -8 + v * 46;
    return [x, sandAt(x, z), z];
  }, true);
}

/** 場所ひとつぶんの、動かない立体 */
export function buildLevel(level: Level, flags: Set<string>): Mesh {
  const m = createMesh(8);
  if (level.id === 'town') streets(m, level);
  else if (level.id === 'deep') pit(m, level);
  else if (level.id === 'shore') beach(m);
  else interior(m, level);
  if (level.id === 'hall') ship(m);
  if (level.id === 'hall' || level.id === 'town') rooms(m, level);
  for (const p of level.props) {
    if (p.when && !flags.has(p.when)) continue;
    const x = toWorld(p.at[0]);
    const z = toWorld(p.at[1]);
    const y = level.id === 'shore' ? sandAt(x, z) : p.kind === 'boat' ? -0.62 : floorAt(level, x, z);
    m.place(x, y, z, p.yaw ?? 0, 1, () => drawProp(m, p, level));
  }
  for (const t of level.things) {
    const p = placeOf(t);
    const yaw = t.side ? { n: 180, e: 270, s: 0, w: 90 }[t.side] : 0;
    m.place(p.x, floorAt(level, p.x + p.nx * 0.5, p.z + p.nz * 0.5), p.z, yaw, 1, () => drawFixture(m, t, level));
  }
  return m;
}
