/// <reference types="@webgpu/types" />
/**
 * Tech の技術タグに触れると、その技術のマスコット / ロゴの形が光の粒で組み上がる（WebGPU 版だけ。マウスのときだけ。
 * 横長の画面だけ。縦長では核が本文の後ろに来るので出さない）。
 *
 *   タグ（FrameState.mascotFrom）から火の色の粒が弧を描いて飛び、火の核の中心（FrameState.glowAt）で形に組み上がる。
 *   組み上がった形はゆっくり揺れて灯りの粒が瞬き、2.4 秒たつかタグから離れると火の粉になって立ちのぼり消える。
 *   「各種フレームワーク対応可能」（'any'）は、フレームワークの形を小さく 0.9 秒おきに次々と出す。
 *
 * 形は Canvas 2D で描き起こしたシルエット（公式の画像は使わない）を粒に分解したもの（sprites.ts）。
 * 動きは状態を持たない頂点シェーダーが、スロットの値（出発点・到着点・経過時間）から算出する。
 * タグの表示名 → 形の名前の対応は src/lib/mascot-keys.ts。
 *
 * 調整用: URL に ?mascot=go のように名前を付けると、その形が組み上がったまま残る（?mascot=any で次々と出す）。
 */

import type { MascotKey } from '../mascot-keys';
import type { FrameState } from './scene';
import { ellipse, line, poly, rasterize, rects, type SpriteDef } from './sprites';

/* ── 形（どれも 120 × 120 の箱に描き、原点は中心） ── */
type C = OffscreenCanvasRenderingContext2D;
const box = (step: number, layers: SpriteDef['layers']): SpriteDef => ({ w: 120, h: 120, ox: 60, oy: 60, step, layers });
const rrect = (c: C, x: number, y: number, w: number, h: number, r: number) => {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  c.fill();
};
const text = (c: C, s: string, x: number, y: number, size: number, align: CanvasTextAlign = 'center') => {
  c.font = `800 ${size}px system-ui, -apple-system, 'Segoe UI', sans-serif`;
  c.textAlign = align;
  c.textBaseline = 'alphabetic';
  c.fillText(s, x, y);
};
/** 塗った範囲から形をくり抜く */
const cut = (c: C, f: () => void) => {
  c.save();
  c.globalCompositeOperation = 'destination-out';
  f();
  c.restore();
};
/** 立方体を折ったような印（Laravel）。dx だけ右へずらす */
const LARAVEL = (c: C, dx = 0) => {
  c.lineJoin = 'round';
  line(c, 5, () => {
    const m = (x: number, y: number) => c.moveTo(x + dx, y);
    const l = (x: number, y: number) => c.lineTo(x + dx, y);
    // 縦長の柱（上面のひし形と3本の縦の辺）
    m(16, 26); l(32, 17); l(48, 26); l(32, 35); l(16, 26);
    l(16, 84); l(56, 106); l(96, 84); l(96, 64);
    m(32, 35); l(32, 76); l(56, 90);
    m(48, 26); l(48, 68);
    // 右の箱（上面のひし形）
    m(48, 68); l(72, 55); l(96, 64); l(72, 77); l(48, 68);
    m(72, 77); l(72, 97);
    m(32, 76); l(48, 68);
  });
};

const MASCOT_SPRITES: Record<Exclude<MascotKey, 'any'>, SpriteDef> = {
  // Go の Gopher（Renee French の原案。CC BY 4.0。クレジットは index.astro の Tech の章）
  go: box(1.2, [
    { color: '#7cc6d6', draw: (c) => { ellipse(c, 33, 22, 8, 8); ellipse(c, 87, 22, 8, 8); rrect(c, 28, 16, 64, 96, 32); } },
    { color: '#e6cfa8', draw: (c) => { ellipse(c, 25, 64, 6, 10); ellipse(c, 95, 64, 6, 10); ellipse(c, 44, 112, 11, 5); ellipse(c, 76, 112, 11, 5); } },
    { color: '#f4f6fa', draw: (c) => { ellipse(c, 46, 40, 12, 12); ellipse(c, 74, 40, 12, 12); } },
    { color: '#141a2a', draw: (c) => { ellipse(c, 49, 42, 5, 5); ellipse(c, 77, 42, 5, 5); } },
    { color: '#e6cfa8', draw: (c) => ellipse(c, 60, 59, 10, 7) },
    { color: '#3a2a2a', draw: (c) => ellipse(c, 60, 54.5, 4.5, 3) },
    { color: '#f4f6fa', cls: 1, draw: (c) => { c.fillRect(57, 62, 6, 7); ellipse(c, 50.5, 40, 1.6, 1.6); ellipse(c, 78.5, 40, 1.6, 1.6); } },
  ]),
  // PHP の象（左向き）
  php: box(1.2, [
    {
      color: '#8f96c8',
      draw: (c) => {
        ellipse(c, 68, 64, 36, 25);
        ellipse(c, 36, 52, 20, 19);
        rects(c, [[42, 76, 11, 26], [60, 80, 11, 22], [80, 80, 11, 22], [94, 74, 10, 28]]);
        line(c, 9, () => { c.moveTo(22, 58); c.quadraticCurveTo(12, 76, 22, 92); });
        line(c, 2.5, () => { c.moveTo(102, 58); c.lineTo(112, 70); });
      },
    },
    { color: '#6d74ad', draw: (c) => ellipse(c, 50, 50, 13, 17) },
    { color: '#141a2a', draw: (c) => ellipse(c, 29, 46, 2.4, 2.4) },
    { color: '#5d6398', draw: (c) => text(c, 'php', 80, 72, 15) },
  ]),
  // Python の2匹のヘビの印
  python: box(1.2, [
    { color: '#4b80b8', draw: (c) => { rrect(c, 38, 10, 46, 40, 12); rrect(c, 10, 40, 48, 30, 12); } },
    {
      color: '#f0cc52',
      draw: (c) => {
        c.translate(120, 120);
        c.rotate(Math.PI);
        rrect(c, 38, 10, 46, 40, 12);
        rrect(c, 10, 40, 48, 30, 12);
      },
    },
    { color: '#141a2a', draw: (c) => { ellipse(c, 50, 22, 4, 4); ellipse(c, 70, 98, 4, 4); } },
  ]),
  // TypeScript の「TS」の角丸の四角
  typescript: box(1.2, [
    { color: '#3b78c2', draw: (c) => { rrect(c, 14, 14, 92, 92, 10); cut(c, () => text(c, 'TS', 98, 98, 46, 'right')); } },
    { color: '#eef3fb', cls: 1, draw: (c) => text(c, 'TS', 98, 98, 46, 'right') },
  ]),
  // Rust のかに（Ferris）
  rust: box(1.2, [
    {
      color: '#e8692e',
      draw: (c) => {
        // 甲羅（上はとげ、下は平たい）
        c.beginPath();
        c.moveTo(18, 82);
        for (let k = 0; k <= 8; k++) {
          const a = Math.PI + (k / 8) * Math.PI;
          const r = k % 2 ? 46 : 38;
          c.lineTo(60 + Math.cos(a) * r, 80 + Math.sin(a) * r * 0.72);
        }
        c.lineTo(102, 82);
        c.quadraticCurveTo(60, 98, 18, 82);
        c.closePath();
        c.fill();
        // はさみと腕
        line(c, 6, () => { c.moveTo(26, 70); c.lineTo(16, 52); c.moveTo(94, 70); c.lineTo(104, 52); });
        ellipse(c, 14, 42, 10, 12);
        ellipse(c, 106, 42, 10, 12);
        // 脚
        line(c, 5, () => {
          c.moveTo(34, 88); c.lineTo(22, 104);
          c.moveTo(46, 92); c.lineTo(40, 108);
          c.moveTo(86, 88); c.lineTo(98, 104);
          c.moveTo(74, 92); c.lineTo(80, 108);
        });
      },
    },
    { color: '#141a2a', draw: (c) => { poly(c, [14, 30, 18, 40, 10, 40]); poly(c, [106, 30, 110, 40, 102, 40]); } },
    { color: '#f4f6fa', draw: (c) => { ellipse(c, 48, 66, 6, 7); ellipse(c, 72, 66, 6, 7); } },
    { color: '#141a2a', draw: (c) => { ellipse(c, 49, 67, 3, 3.6); ellipse(c, 73, 67, 3, 3.6); line(c, 2.2, () => { c.moveTo(54, 80); c.quadraticCurveTo(60, 85, 66, 80); }); } },
  ]),
  // C# / .NET の紫のロボット
  csharp: box(1.2, [
    { color: '#7d5fd6', draw: (c) => { line(c, 3, () => { c.moveTo(60, 10); c.lineTo(60, 22); }); rrect(c, 30, 20, 60, 40, 12); } },
    { color: '#6a4cc4', draw: (c) => { rrect(c, 36, 64, 48, 38, 8); line(c, 7, () => { c.moveTo(38, 72); c.lineTo(22, 90); c.moveTo(82, 72); c.lineTo(98, 90); }); rects(c, [[40, 102, 14, 10], [66, 102, 14, 10]]); } },
    { color: '#a7f2ff', cls: 1, draw: (c) => { ellipse(c, 46, 40, 6, 6); ellipse(c, 74, 40, 6, 6); ellipse(c, 60, 9, 4, 4); } },
    { color: '#efe9ff', cls: 1, draw: (c) => text(c, 'C#', 60, 91, 20) },
  ]),
  // Laravel
  laravel: box(1.1, [{ color: '#f0533f', draw: (c) => LARAVEL(c) }]),
  // Laravel Octane（印＋スピード線）
  octane: box(1.1, [
    { color: '#f0533f', draw: (c) => LARAVEL(c, 10) },
    { color: '#ffb26b', cls: 1, draw: (c) => line(c, 3, () => { [34, 52, 70, 88].forEach((y, k) => { c.moveTo(2 + k * 2, y); c.lineTo(16 + k * 2, y); }); }) },
  ]),
  // Echo（E と音の波）
  echo: box(1.1, [
    { color: '#3fc1d9', draw: (c) => rects(c, [[20, 24, 11, 72], [20, 24, 40, 11], [20, 54, 32, 11], [20, 85, 40, 11]]) },
    ...[18, 30, 42].map((r, k) => ({
      color: ['#7fdcec', '#5cc6dc', '#3fa6c0'][k],
      cls: 1,
      draw: (c: C) => {
        c.lineCap = 'round';
        c.lineWidth = 4.5;
        c.beginPath();
        c.arc(62, 60, r, -0.75, 0.75);
        c.stroke();
      },
    })),
  ]),
  // FastAPI（円に稲妻）
  fastapi: box(1.2, [
    { color: '#13a596', draw: (c) => { ellipse(c, 60, 60, 50, 50); cut(c, () => poly(c, [68, 14, 34, 66, 56, 66, 48, 106, 86, 50, 62, 50, 74, 14])); } },
    { color: '#eafff9', cls: 1, draw: (c) => poly(c, [68, 14, 34, 66, 56, 66, 48, 106, 86, 50, 62, 50, 74, 14]) },
  ]),
  // Svelte（S の帯）
  svelte: box(1.1, [
    {
      color: '#ff5a2a',
      draw: (c) => line(c, 15, () => {
        c.moveTo(84, 26);
        c.bezierCurveTo(62, 6, 22, 18, 32, 46);
        c.bezierCurveTo(40, 66, 88, 56, 88, 82);
        c.bezierCurveTo(88, 108, 50, 112, 34, 94);
      }),
    },
    { color: '#ffd0bf', cls: 1, draw: (c) => line(c, 3, () => { c.moveTo(80, 24); c.bezierCurveTo(62, 12, 30, 20, 36, 42); }) },
  ]),
  // React（原子。軌道は粒の種類 3 で回る）
  react: box(1.1, [
    ...[0, 1, 2].map((k) => ({
      color: '#6fd3f0',
      cls: 3,
      draw: (c: C) => {
        c.lineWidth = 3.5;
        c.beginPath();
        c.ellipse(60, 60, 52, 19, (k * Math.PI) / 3, 0, Math.PI * 2);
        c.stroke();
      },
    })),
    { color: '#bdf2ff', cls: 1, draw: (c) => ellipse(c, 60, 60, 9, 9) },
  ]),
  // Vue（2色の V）
  vue: box(1.2, [
    { color: '#4fc08d', draw: (c) => { poly(c, [6, 16, 32, 16, 60, 64, 88, 16, 114, 16, 60, 108]); cut(c, () => poly(c, [32, 16, 48, 16, 60, 37, 72, 16, 88, 16, 60, 64])); } },
    { color: '#5d7d9c', draw: (c) => poly(c, [33, 16, 48, 16, 60, 37, 72, 16, 87, 16, 60, 62]) },
  ]),
  // Astro（尖塔と炎）
  astro: box(1.1, [
    {
      color: '#e8e4f8',
      draw: (c) => {
        c.beginPath();
        c.moveTo(26, 88);
        c.lineTo(48, 20);
        c.quadraticCurveTo(60, 12, 72, 20);
        c.lineTo(94, 88);
        c.quadraticCurveTo(76, 78, 60, 78);
        c.quadraticCurveTo(44, 78, 26, 88);
        c.closePath();
        c.fill();
        cut(c, () => poly(c, [40, 74, 55, 33, 65, 33, 80, 74, 60, 66]));
      },
    },
    {
      color: '#ff7a4a',
      cls: 1,
      draw: (c) => {
        c.beginPath();
        c.moveTo(46, 90);
        c.quadraticCurveTo(60, 82, 74, 90);
        c.quadraticCurveTo(68, 104, 60, 114);
        c.quadraticCurveTo(52, 104, 46, 90);
        c.closePath();
        c.fill();
      },
    },
    { color: '#c46cf0', cls: 1, draw: (c) => ellipse(c, 60, 94, 6, 5) },
  ]),
};
/** 'any' で順に出すフレームワーク */
const ANY_SEQUENCE: Exclude<MascotKey, 'any'>[] = ['laravel', 'react', 'vue', 'svelte', 'astro', 'fastapi', 'echo'];

/* ── 時間（秒） ── */
const FLY = 0.75; // 1粒が飛ぶ時間
const SPREAD = 0.35; // 飛び立つ時刻のばらつき
const HOLD = 2.4; // 組み上がってから崩れ始めるまで
const HOLD_ANY = 0.9; // 'any' の1つぶん
const FADE = 1.4; // 崩れ始めてから消えるまで
const SLOTS = 4;

const MASCOT_WGSL = (common: string) => /* wgsl */ `
${common}
struct Slot {
  a: vec4f, // 出発点 x, y（画面の割合。左下が 0,0）, 到着点 x, y
  b: vec4f, // 倍率, 不透明度, 組み上がりの経過秒, 崩れの経過秒（まだなら -1）
  c: vec4f, // 乱数, 粒の大きさ（px）, CSS の幅, 高さ
  d: vec4f, // 時刻, 到着点のずれ x, y（CSS px）, -
}
@group(0) @binding(1) var<uniform> S: Slot;
@group(0) @binding(2) var<storage, read> pts: array<vec4f>;
@group(0) @binding(3) var<storage, read> cols: array<vec4f>;
struct VOut { @builtin(position) pos: vec4f, @location(0) uv: vec2f, @location(1) col: vec4f }
fn h1(n: u32) -> f32 {
  var x = n * 747796405u + 2891336453u;
  x = ((x >> ((x >> 28u) + 4u)) ^ x) * 277803737u;
  x = (x >> 22u) ^ x;
  return f32(x) / 4294967295.0;
}
@vertex
fn vs(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> VOut {
  var o: VOut;
  o.pos = vec4f(2.0, 2.0, 2.0, 1.0);
  let p = pts[ii];
  let base = cols[ii];
  let css = S.c.zw;
  let time = S.d.x;
  let tIn = S.b.z;
  let tOut = S.b.w;
  let seed = u32(S.c.x * 100000.0);
  let n = ii * 9u + seed;
  // 形の中の位置（CSS px。上向き）
  var lp = p.xy;
  if (p.z > 2.5) {
    // 回る軌道（React）
    let r = time * 0.9;
    lp = vec2f(lp.x * cos(r) - lp.y * sin(r), lp.x * sin(r) + lp.y * cos(r));
  }
  let goal = S.a.zw * css + S.d.yz + lp * S.b.x + vec2f(0.0, sin(time * 1.6 + S.c.x * 6.0) * 3.0);
  // タグから弧を描いて飛ぶ（二次ベジェ）
  let start = S.a.xy * css + (vec2f(h1(n), h1(n + 1u)) - 0.5) * vec2f(36.0, 12.0);
  let mid = (start + goal) * 0.5;
  let dir = goal - start;
  let perp = normalize(vec2f(-dir.y, dir.x) + vec2f(1e-4, 0.0));
  let ctrl = mid + perp * (h1(n + 2u) - 0.5) * length(dir) * 0.5 + vec2f(0.0, 40.0 + h1(n + 3u) * 80.0);
  let k = clamp((tIn - h1(n + 4u) * ${SPREAD}) / ${FLY}, 0.0, 1.0);
  if (k <= 0.0) { return o; }
  let e = 1.0 - pow(1.0 - k, 3.0);
  var q = mix(mix(start, ctrl, e), mix(ctrl, goal, e), e);
  // 色: 飛んでいる間は火の色、着くと形の色。灯りは瞬く
  let ember = vec3f(1.0, 0.33, 0.06) * 1.4;
  var col = mix(ember, base.rgb * 1.35, smoothstep(0.55, 1.0, k));
  if (p.z > 0.5 && p.z < 1.5) { col *= 1.0 + 0.5 * smoothstep(0.9, 1.0, k) * (0.6 + 0.4 * sin(time * 3.0 + f32(ii) * 1.7)); }
  var a = smoothstep(0.0, 0.1, k);
  var size = S.c.y * mix(1.6, 1.0, k);
  // 崩れ: 火の粉になって立ちのぼり消える
  if (tOut >= 0.0) {
    let u = max(0.0, tOut - h1(n + 5u) * 0.35);
    q += vec2f((h1(n + 6u) - 0.5) * 50.0 * u + sin(time * 3.0 + f32(ii)) * 5.0 * u, 70.0 * u + 60.0 * u * u);
    col = mix(col, ember * 0.5, smoothstep(0.0, 0.35, u));
    a *= (1.0 - smoothstep(0.2, 0.9, u)) * mix(1.0, 0.6, smoothstep(0.0, 0.3, u));
    size *= 1.0 - 0.5 * smoothstep(0.0, 1.0, u);
  }
  a *= S.b.y * base.a;
  if (a < 0.003) { return o; }
  let corner = vec2f(f32(vi & 1u) * 2.0 - 1.0, f32((vi >> 1u) & 1u) * 2.0 - 1.0);
  o.pos = vec4f((q / css) * 2.0 - 1.0 + corner * size * (F.res.x / css.x) / F.res.xy, 0.0, 1.0);
  o.uv = corner;
  o.col = vec4f(col, a);
  return o;
}
@fragment
fn fs(in: VOut) -> @location(0) vec4f {
  let m = smoothstep(1.0, 0.35, length(in.uv)) * in.col.a;
  return vec4f(in.col.rgb * m, m);
}
`;

export interface MascotsOptions {
  device: GPUDevice;
  common: string;
  frameBuf: GPUBuffer;
  hdr: GPUTextureFormat;
}

interface SlotState {
  key: Exclude<MascotKey, 'any'>;
  from: [number, number];
  /** 到着点のずれ（CSS px。'any' の小さな形を核のまわりに散らす） */
  off: [number, number];
  scale: number;
  hold: number;
  tIn: number;
  tOut: number;
  seed: number;
}

export function createMascots(o: MascotsOptions) {
  const { device, common, frameBuf, hdr } = o;

  const buf = (data: Float32Array<ArrayBuffer>) => {
    const b = device.createBuffer({ size: Math.max(16, data.byteLength), usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(b, 0, data);
    return b;
  };
  const mod = device.createShaderModule({ code: MASCOT_WGSL(common) });
  const blend = { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' } as const;
  const pipe = device.createRenderPipeline({
    layout: 'auto',
    vertex: { module: mod, entryPoint: 'vs' },
    fragment: { module: mod, entryPoint: 'fs', targets: [{ format: hdr, blend: { color: blend, alpha: blend } }] },
    primitive: { topology: 'triangle-strip' },
  });
  const slotBufs = Array.from({ length: SLOTS }, () =>
    device.createBuffer({ size: 64, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST }),
  );
  /** 形を粒にして 1 本のバッファに並べる。触れられるまで作らない（タッチ端末などでは使われないので） */
  let gpu: { ranges: Record<Exclude<MascotKey, 'any'>, { first: number; count: number; step: number }>; bufs: GPUBuffer[]; groups: GPUBindGroup[] } | null = null;
  const ensure = () => {
    if (gpu) return gpu;
    const ranges = {} as Record<Exclude<MascotKey, 'any'>, { first: number; count: number; step: number }>;
    const allPts: number[] = [];
    const allCols: number[] = [];
    for (const [name, def] of Object.entries(MASCOT_SPRITES) as [Exclude<MascotKey, 'any'>, SpriteDef][]) {
      const { pts, cols } = rasterize(def);
      ranges[name] = { first: allPts.length / 4, count: pts.length / 4, step: def.step };
      for (const v of pts) allPts.push(v);
      for (const v of cols) allCols.push(v);
    }
    const ptsBuf = buf(new Float32Array(allPts));
    const colsBuf = buf(new Float32Array(allCols));
    const groups = slotBufs.map((b) =>
      device.createBindGroup({
        layout: pipe.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: { buffer: frameBuf } },
          { binding: 1, resource: { buffer: b } },
          { binding: 2, resource: { buffer: ptsBuf } },
          { binding: 3, resource: { buffer: colsBuf } },
        ],
      }),
    );
    gpu = { ranges, bufs: [ptsBuf, colsBuf], groups };
    return gpu;
  };

  const slots: (SlotState | null)[] = new Array(SLOTS).fill(null);
  /** 空きが無ければいちばん古いものを奪う */
  const spawn = (key: Exclude<MascotKey, 'any'>, from: [number, number], scale: number, hold: number, off: [number, number]) => {
    let k = slots.indexOf(null);
    if (k < 0) {
      k = 0;
      for (let i = 1; i < SLOTS; i++) if ((slots[i]?.tIn ?? 0) > (slots[k]?.tIn ?? 0)) k = i;
    }
    slots[k] = { key, from: [from[0], from[1]], off, scale, hold, tIn: 0, tOut: -1, seed: Math.random() };
  };
  const dissolveAll = () => slots.forEach((s) => { if (s && s.tOut < 0) s.tOut = 0; });

  // 調整用: URL に ?mascot=go のように名前を付けると、その形を出したままにする
  const forced = new URLSearchParams(location.search).get('mascot') ?? '';
  let lastKey = '';
  let anyClock = 0;
  let anyIndex = 0;
  const data = new Float32Array(16);

  return {
    update(f: FrameState, cssW: number, cssH: number) {
      if (f.snap) {
        slots.fill(null);
        lastKey = '';
        return;
      }
      const dt = Math.min(f.dt, 0.1);
      // 形の高さ（CSS px）。画面の高さに合わせ、小さすぎ・大きすぎないように
      const size = Math.min(220, Math.max(120, cssH * 0.28)) / 120;
      // 縦長の画面（scene.ts の LAYOUT_TALL）では核が本文の後ろに来るので出さない
      const key = cssW / cssH < 0.95 ? '' : f.mascot || forced;
      const hold = key === forced && !f.mascot ? 1e9 : HOLD;
      if (key !== lastKey) {
        dissolveAll();
        lastKey = key;
        anyClock = 0;
        if (key && key !== 'any' && Object.hasOwn(MASCOT_SPRITES, key)) spawn(key as Exclude<MascotKey, 'any'>, f.mascotFrom, size, hold, [0, 0]);
      }
      if (key === 'any') {
        anyClock -= dt;
        if (anyClock <= 0) {
          anyClock = HOLD_ANY;
          const name = ANY_SEQUENCE[anyIndex++ % ANY_SEQUENCE.length];
          const r = 120 * size * 0.55;
          const a = Math.random() * Math.PI * 2;
          spawn(name, f.mascotFrom, size * 0.6, HOLD_ANY, [Math.cos(a) * r, Math.sin(a) * r * 0.7]);
        }
      }
      // 到着点: 火の核の中心（画面の外や端に寄りすぎないように）
      const toX = Math.min(0.88, Math.max(0.12, f.mascotTo[0]));
      const toY = Math.min(0.85, Math.max(0.15, f.mascotTo[1]));
      if (slots.every((s) => !s)) return;
      const { ranges } = ensure();
      for (let k = 0; k < SLOTS; k++) {
        const s = slots[k];
        if (!s) continue;
        s.tIn += dt;
        if (s.tOut < 0 && s.tIn > FLY + SPREAD + s.hold) s.tOut = 0;
        if (s.tOut >= 0) {
          s.tOut += dt;
          if (s.tOut > FADE) {
            slots[k] = null;
            continue;
          }
        }
        const r = ranges[s.key];
        data.set([s.from[0], s.from[1], toX, toY, s.scale, 1, s.tIn, s.tOut, s.seed, r.step * 1.25 * s.scale, cssW, cssH, f.time, s.off[0], s.off[1], 0]);
        device.queue.writeBuffer(slotBufs[k], 0, data);
      }
    },
    draw(rp: GPURenderPassEncoder) {
      if (!gpu) return;
      const { ranges, groups } = gpu;
      let set = false;
      for (let k = 0; k < SLOTS; k++) {
        const s = slots[k];
        if (!s) continue;
        if (!set) {
          rp.setPipeline(pipe);
          set = true;
        }
        const r = ranges[s.key];
        rp.setBindGroup(0, groups[k]);
        rp.draw(4, r.count, 0, r.first);
      }
    },
    destroy() {
      slots.fill(null);
      [...(gpu?.bufs ?? []), ...slotBufs].forEach((b) => b.destroy());
    },
  };
}
