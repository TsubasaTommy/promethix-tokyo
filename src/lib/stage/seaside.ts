/// <reference types="@webgpu/types" />
/**
 * 海辺でときどき起こる出来事（WebGPU 版だけ。フッターの海が見えている間）。
 *
 *   豪華客船が水平線を横切る / 魚がチャプンと跳ねる / イルカが続けて跳ねる / クジラが潮を吹いて尾びれを見せる /
 *   ヨットが水平線を進む / 天灯が海から昇る / カモメの群れが横切る（夜明け）/ 熱気球が漂う（夜明け）/
 *   右下の岩に麦わら帽子の女の子が座って夜明けの太陽を眺める（夜明け・横長の画面で右の余白があるときだけ）
 *
 * 船や女の子などの絵は Canvas 2D に描いた図形を粒に分解したもの（SPRITES。層ごとに色と種類を持つ）。
 * 水しぶき・潮・天灯・カモメは乱数と時刻から位置を出す。どれも半透明の上塗りで描くので、暗い色も出せる。
 * 魚やイルカが海に落ちると、world.ts の海に波紋を立てる。
 *
 * 調整用: URL に ?sea を付けると 1.5〜3 秒おきに起き、?sea=fish のように名前を付けるとそればかり起きる。
 * 起きた出来事の名前は <html data-sea-event> に出る。動きを減らす設定では起きない。
 */

import { linear, type FrameState } from './scene';
import type { StageWorld } from './world';

/* ── 絵（Canvas 2D の図形 → 粒） ── */
/** 粒の種類: 0 ふつう / 1 灯り（明るく瞬く）/ 2 風になびく */
type Layer = { color: string; cls?: number; draw: (c: OffscreenCanvasRenderingContext2D) => void };
/** w, h は絵の大きさ（CSS px）、ox, oy は原点（Canvas の座標。y は下向き）、step は粒の間隔 */
type SpriteDef = { w: number; h: number; ox: number; oy: number; step: number; layers: Layer[] };

const poly = (c: OffscreenCanvasRenderingContext2D, pts: number[], dx = 0, dy = 0) => {
  c.beginPath();
  c.moveTo(pts[0] + dx, pts[1] + dy);
  for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i] + dx, pts[i + 1] + dy);
  c.closePath();
  c.fill();
};
const rects = (c: OffscreenCanvasRenderingContext2D, list: number[][]) => list.forEach(([x, y, w, h]) => c.fillRect(x, y, w, h));
const line = (c: OffscreenCanvasRenderingContext2D, width: number, f: () => void) => {
  c.lineWidth = width;
  c.lineCap = 'round';
  c.beginPath();
  f();
  c.stroke();
};
const ellipse = (c: OffscreenCanvasRenderingContext2D, x: number, y: number, rx: number, ry: number) => {
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  c.fill();
};

const ROCK = [2, 152, 6, 124, 20, 104, 40, 95, 70, 93, 98, 99, 116, 116, 122, 152];
const ENVELOPE = (c: OffscreenCanvasRenderingContext2D) => {
  c.beginPath();
  c.moveTo(20, 2);
  c.bezierCurveTo(41, 2, 41, 30, 26, 40);
  c.lineTo(14, 40);
  c.bezierCurveTo(-1, 30, -1, 2, 20, 2);
  c.closePath();
};

const SPRITES: Record<string, SpriteDef> = {
  // 豪華客船（左へ進む。船首が左）
  ship: {
    w: 224, h: 62, ox: 112, oy: 58, step: 1,
    layers: [
      { color: '#20253a', draw: (c) => poly(c, [2, 42, 214, 42, 206, 58, 18, 58]) },
      { color: '#d8d2c8', draw: (c) => rects(c, [[28, 30, 166, 12], [42, 20, 138, 10], [62, 12, 94, 8], [70, 6, 28, 6]]) },
      { color: '#c8402c', draw: (c) => rects(c, [[6, 44, 204, 2], [130, 0, 16, 12]]) },
      { color: '#20253a', draw: (c) => rects(c, [[130, 0, 16, 3]]) },
      {
        color: '#ffd58a',
        cls: 1,
        draw: (c) => {
          for (let x = 32; x < 188; x += 5) c.fillRect(x, 34, 2, 2);
          for (let x = 46; x < 174; x += 5) c.fillRect(x, 24, 2, 2);
          for (let x = 66; x < 152; x += 6) c.fillRect(x, 15, 2, 2);
          for (let x = 22; x < 202; x += 7) c.fillRect(x, 49, 1.5, 1.5);
        },
      },
    ],
  },
  // 岩に座って左（太陽）を眺める、麦わら帽子の女の子（後ろ姿）
  girl: {
    w: 124, h: 152, ox: 62, oy: 152, step: 0.8,
    layers: [
      { color: '#c07a4e', draw: (c) => poly(c, ROCK, 0, -2.5) },
      { color: '#2b2532', draw: (c) => poly(c, ROCK) },
      { color: '#f0c8a6', draw: (c) => line(c, 3.2, () => { c.moveTo(47, 95); c.lineTo(39, 117); c.moveTo(51, 96); c.lineTo(45, 119); }) },
      { color: '#c0392b', draw: (c) => { ellipse(c, 39, 118, 2.4, 2.2); ellipse(c, 45, 120, 2.4, 2.2); } },
      {
        color: '#f6f1e7',
        draw: (c) => {
          c.beginPath();
          c.moveTo(50, 66);
          c.lineTo(61, 66);
          c.lineTo(68, 97);
          c.quadraticCurveTo(54, 101, 40, 96);
          c.closePath();
          c.fill();
        },
      },
      { color: '#f0c8a6', draw: (c) => line(c, 2.6, () => { c.moveTo(58, 69); c.lineTo(54, 82); c.lineTo(47, 90); }) },
      { color: '#4a2e22', draw: (c) => ellipse(c, 56, 58, 7.5, 7.5) },
      { color: '#4a2e22', cls: 2, draw: (c) => line(c, 3, () => { c.moveTo(59, 62); c.quadraticCurveTo(63, 70, 61, 79); }) },
      { color: '#dcb253', draw: (c) => ellipse(c, 56, 50, 8.5, 6.5) },
      { color: '#ecc969', draw: (c) => ellipse(c, 55, 54, 16, 3.8) },
      { color: '#d64545', draw: (c) => c.fillRect(47.5, 51, 17, 2.6) },
      { color: '#d64545', cls: 2, draw: (c) => line(c, 2.2, () => { c.moveTo(64, 52); c.quadraticCurveTo(70, 55, 76, 54); c.moveTo(64, 53); c.quadraticCurveTo(69, 59, 73, 62); }) },
    ],
  },
  // 魚（頭が左）
  fish: {
    w: 26, h: 12, ox: 13, oy: 6, step: 0.6,
    layers: [
      { color: '#c9d4e2', draw: (c) => { ellipse(c, 11, 6, 9, 3.6); poly(c, [18, 6, 26, 1, 26, 11]); } },
      { color: '#1b2030', draw: (c) => ellipse(c, 5.5, 5, 0.9, 0.9) },
    ],
  },
  // イルカ（頭が左）
  dolphin: {
    w: 64, h: 26, ox: 32, oy: 13, step: 0.8,
    layers: [
      {
        color: '#58708f',
        draw: (c) => {
          c.beginPath();
          c.moveTo(4, 14);
          c.quadraticCurveTo(10, 8, 24, 8);
          c.quadraticCurveTo(44, 7, 54, 12);
          c.lineTo(62, 7);
          c.lineTo(60, 14);
          c.lineTo(63, 20);
          c.lineTo(53, 16);
          c.quadraticCurveTo(36, 22, 16, 18);
          c.quadraticCurveTo(8, 17, 4, 14);
          c.closePath();
          c.fill();
          poly(c, [29, 8.5, 36, 1, 40, 8.5]);
        },
      },
      { color: '#9fb3c9', draw: (c) => ellipse(c, 24, 16, 12, 2.2) },
    ],
  },
  // クジラの尾びれ（下端が水面）
  whale: {
    w: 64, h: 40, ox: 32, oy: 40, step: 0.8,
    layers: [
      {
        color: '#2c3650',
        draw: (c) => {
          c.beginPath();
          c.moveTo(30, 40);
          c.lineTo(29, 22);
          c.quadraticCurveTo(16, 16, 2, 5);
          c.quadraticCurveTo(17, 7, 31, 14);
          c.lineTo(32, 11);
          c.lineTo(33, 14);
          c.quadraticCurveTo(47, 7, 62, 5);
          c.quadraticCurveTo(48, 16, 35, 22);
          c.lineTo(34, 40);
          c.closePath();
          c.fill();
        },
      },
    ],
  },
  // 熱気球（縞の球皮・かご・バーナーの火）
  balloon: {
    w: 40, h: 58, ox: 20, oy: 29, step: 0.7,
    layers: [
      ...['#e8663d', '#f6e7c9', '#d64545', '#f6e7c9', '#e8663d'].map((color, k) => ({
        color,
        draw: (c: OffscreenCanvasRenderingContext2D) => {
          c.save();
          ENVELOPE(c);
          c.clip();
          c.fillRect(k * 8, 0, 8, 42);
          c.restore();
        },
      })),
      { color: '#6b5040', draw: (c) => line(c, 0.8, () => { c.moveTo(15, 40); c.lineTo(17, 50); c.moveTo(25, 40); c.lineTo(23, 50); }) },
      { color: '#8a5a3a', draw: (c) => c.fillRect(16, 50, 8, 6) },
      { color: '#ffb347', cls: 1, draw: (c) => ellipse(c, 20, 44, 1.8, 1.8) },
    ],
  },
  // ヨット
  sailboat: {
    w: 40, h: 46, ox: 20, oy: 44, step: 0.7,
    layers: [
      { color: '#2a2433', draw: (c) => { poly(c, [4, 38, 36, 38, 31, 44, 9, 44]); c.fillRect(20, 3, 1.2, 35); } },
      { color: '#f1e7d0', draw: (c) => poly(c, [21.5, 4, 21.5, 36, 34, 36]) },
      { color: '#e6d9bd', draw: (c) => poly(c, [19, 8, 19, 36, 8, 36]) },
    ],
  },
};

/** 絵を粒にする。戻り値は [x, y（上向き）, 種類, 0] と [r, g, b, a]（リニア）の並び */
function rasterize(def: SpriteDef): { pts: number[]; cols: number[] } {
  const pad = 4;
  const canvas = new OffscreenCanvas(Math.ceil(def.w + pad * 2), Math.ceil(def.h + pad * 2));
  const c = canvas.getContext('2d', { willReadFrequently: true });
  const pts: number[] = [];
  const cols: number[] = [];
  if (!c) return { pts, cols };
  for (const layer of def.layers) {
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, canvas.width, canvas.height);
    c.translate(pad, pad);
    c.fillStyle = '#fff';
    c.strokeStyle = '#fff';
    layer.draw(c);
    const img = c.getImageData(0, 0, canvas.width, canvas.height).data;
    const [r, g, b] = linear(layer.color);
    for (let y = 0; y < canvas.height; y += def.step) {
      for (let x = 0; x < canvas.width; x += def.step) {
        const jx = x + (Math.random() - 0.5) * def.step * 0.4;
        const jy = y + (Math.random() - 0.5) * def.step * 0.4;
        const ix = Math.min(canvas.width - 1, Math.max(0, Math.round(jx)));
        const iy = Math.min(canvas.height - 1, Math.max(0, Math.round(jy)));
        if (img[(iy * canvas.width + ix) * 4 + 3] < 110) continue;
        pts.push(jx - pad - def.ox, def.oy - (jy - pad), layer.cls ?? 0, 0);
        cols.push(r, g, b, 1);
      }
    }
  }
  return { pts, cols };
}

/* ── 描画 ── */
const KIND = { sprite: 0, gulls: 1, splash: 2, lanterns: 3, spout: 4 };
/** 乱数と時刻から描く出来事の粒の数 */
const PROC_COUNT: Record<number, number> = { 1: 5 * 40, 2: 48, 3: 16 * 2, 4: 70 };
const SLOTS = 10;

const SEASIDE_WGSL = (common: string) => /* wgsl */ `
${common}
// 1つの出来事（この描画呼び出しの分）
struct Slot {
  a: vec4f, // 位置 x, y（画面の割合。左下が 0,0）, 倍率, 不透明度
  b: vec4f, // 回転, 左右反転（1 / -1）, 種類, 経過秒
  c: vec4f, // 水面の高さ（これより下は隠す。-1 なら隠さない）, 粒の大きさ（px）, 乱数, -
  d: vec4f, // CSS の幅, 高さ, 時刻, 日の出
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
  let kind = u32(S.b.z);
  let t = S.b.w;
  let time = S.d.z;
  let rise = S.d.w;
  // 朝の光の当たり具合（夜は暗く沈む）
  let lit = mix(0.22, 0.7, rise);
  let seed = u32(S.c.z * 1000.0);
  var lp = vec2f(0.0);
  var col = vec3f(1.0);
  var a = 1.0;
  var size = S.c.y;
  if (kind == 0u) {
    let p = pts[ii];
    let c = cols[ii];
    lp = p.xy;
    if (p.z > 1.5) {
      // 風になびく（リボン・おさげ）
      lp += vec2f(sin(time * 5.0 + lp.y * 0.35), cos(time * 4.3 + lp.x * 0.4)) * 0.9;
    }
    if (p.z > 0.5 && p.z < 1.5) {
      // 灯り: 夜も明るく、ひとつずつ瞬く
      col = c.rgb * 1.8 * (0.7 + 0.3 * sin(time * 2.0 + f32(ii) * 1.7));
    } else {
      col = c.rgb * lit;
    }
    a = c.a;
  } else if (kind == 1u) {
    // カモメの群れ: 5羽が V の字に並び、羽ばたく
    let bird = ii / 40u;
    let s = f32(ii % 40u) / 39.0 * 2.0 - 1.0;
    let fb = f32(bird);
    let flap = sin(time * 7.0 + fb * 1.3);
    let off = vec2f(fb * 20.0 + h1(bird + seed) * 8.0, -abs(fb - 2.0) * 9.0 + h1(bird * 7u + seed) * 5.0);
    lp = off + vec2f(s * 8.0, abs(s) * flap * 4.0 - abs(s) * abs(s) * 1.5);
    col = vec3f(0.045, 0.03, 0.055);
    a = 0.9 * smoothstep(0.1, 0.4, rise);
    size = 1.7;
  } else if (kind == 2u) {
    // 水しぶき（チャプン）
    let ang = (h1(ii * 3u + seed) - 0.5) * 1.3;
    let sp = 40.0 + h1(ii * 7u + seed) * 55.0;
    let v = vec2f(sin(ang), cos(ang)) * sp;
    lp = v * t + vec2f(0.0, -0.5 * 300.0 * t * t);
    col = vec3f(0.8, 0.86, 1.0) * mix(0.45, 1.1, rise);
    a = clamp(1.0 - t / 0.85, 0.0, 1.0);
    size = 1.5;
  } else if (kind == 3u) {
    // 天灯: 海から灯りがゆっくり昇り、揺れて瞬きながら消える
    let li = ii / 2u;
    let glow = (ii % 2u) == 1u;
    let tl = t - f32(li) * 0.55;
    if (tl < 0.0) { return o; }
    let hx = h1(li * 13u + seed);
    lp = vec2f((hx - 0.5) * 170.0 + sin(tl * 0.8 + hx * 6.0) * 7.0 + tl * 3.0, tl * (12.0 + h1(li * 5u + seed) * 10.0));
    let flick = 0.8 + 0.2 * sin(time * 9.0 + hx * 30.0);
    col = vec3f(1.0, 0.52, 0.18) * select(2.4, 1.2, glow) * flick;
    a = smoothstep(0.0, 1.0, tl) * (1.0 - smoothstep(10.0, 14.0, tl)) * select(0.95, 0.22, glow);
    size = select(3.2, 11.0, glow);
  } else {
    // クジラの潮吹き
    let e = h1(ii * 5u + seed) * 0.7;
    let tt = t - e;
    if (tt < 0.0 || tt > 1.0) { return o; }
    let ang = (h1(ii * 3u + seed) - 0.5) * 0.5;
    let sp = 70.0 + h1(ii * 11u + seed) * 45.0;
    lp = vec2f(sin(ang), cos(ang)) * sp * tt + vec2f(0.0, -0.5 * 170.0 * tt * tt);
    col = vec3f(0.85, 0.9, 1.0) * mix(0.45, 1.1, rise);
    a = (1.0 - tt) * 0.8;
    size = 1.6;
  }
  // 左右反転 → 回転 → 倍率
  lp.x *= S.b.y;
  let cr = cos(S.b.x);
  let sr = sin(S.b.x);
  lp = vec2f(lp.x * cr - lp.y * sr, lp.x * sr + lp.y * cr) * S.a.z;
  let q = S.a.xy + lp / S.d.xy;
  // 水面より下（潜っている部分）は見せない
  if (q.y < S.c.x) { return o; }
  a *= S.a.w * F.skyGlow.w;
  if (a < 0.003) { return o; }
  let corner = vec2f(f32(vi & 1u) * 2.0 - 1.0, f32((vi >> 1u) & 1u) * 2.0 - 1.0);
  o.pos = vec4f(q * 2.0 - 1.0 + corner * size * S.a.z * (F.res.x / S.d.x) / F.res.xy, 0.0, 1.0);
  o.uv = corner;
  o.col = vec4f(col, a);
  return o;
}
@fragment
fn fs(in: VOut) -> @location(0) vec4f {
  let m = smoothstep(1.0, 0.4, length(in.uv)) * in.col.a;
  return vec4f(in.col.rgb * m, m);
}
`;

/* ── 出来事 ── */
interface Env {
  w: number;
  h: number;
  horizon: number;
  rise: number;
  wide: boolean;
  /** 右の余白（CSS px。フッターの本文の列の右端から画面の右端まで） */
  gutter: number;
}
interface SlotState {
  sprite: string | null;
  kind: number;
  x: number;
  y: number;
  scale: number;
  alpha: number;
  rot: number;
  flip: number;
  t: number;
  water: number;
  size: number;
  seed: number;
}
interface Happening {
  name: string;
  t: number;
  slots: number[];
  /** 進める。false を返したら終わり */
  step(dt: number, env: Env, s: SlotState[]): boolean;
}

export interface SeasideOptions {
  device: GPUDevice;
  common: string;
  frameBuf: GPUBuffer;
  hdr: GPUTextureFormat;
  world: StageWorld;
}

export function createSeaside(o: SeasideOptions) {
  const { device, common, frameBuf, hdr, world } = o;

  // 絵を粒にして 1 本のバッファに並べる
  const ranges: Record<string, { first: number; count: number; step: number }> = {};
  const allPts: number[] = [];
  const allCols: number[] = [];
  for (const [name, def] of Object.entries(SPRITES)) {
    const { pts, cols } = rasterize(def);
    ranges[name] = { first: allPts.length / 4, count: pts.length / 4, step: def.step };
    allPts.push(...pts);
    allCols.push(...cols);
  }
  const buf = (data: Float32Array) => {
    const b = device.createBuffer({ size: Math.max(16, data.byteLength), usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(b, 0, data);
    return b;
  };
  const ptsBuf = buf(new Float32Array(allPts));
  const colsBuf = buf(new Float32Array(allCols));

  const mod = device.createShaderModule({ code: SEASIDE_WGSL(common) });
  const pipe = device.createRenderPipeline({
    layout: 'auto',
    vertex: { module: mod, entryPoint: 'vs' },
    fragment: {
      module: mod,
      entryPoint: 'fs',
      targets: [
        {
          format: hdr,
          blend: {
            color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' },
            alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' },
          },
        },
      ],
    },
    primitive: { topology: 'triangle-strip' },
  });
  const slotBufs = Array.from({ length: SLOTS }, () =>
    device.createBuffer({ size: 64, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST }),
  );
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
  const blank = (): SlotState => ({ sprite: null, kind: -1, x: 0, y: 0, scale: 1, alpha: 0, rot: 0, flip: 1, t: 0, water: -1, size: 1.4, seed: 0 });
  const slots: SlotState[] = Array.from({ length: SLOTS }, blank);
  const used = new Array<boolean>(SLOTS).fill(false);
  const take = (): number => {
    const k = used.indexOf(false);
    if (k >= 0) {
      used[k] = true;
      slots[k] = { ...blank(), seed: Math.random() };
    }
    return k;
  };
  const free = (k: number) => {
    if (k >= 0) {
      used[k] = false;
      slots[k] = blank();
    }
  };
  const data = new Float32Array(16);

  /* 出来事の作り方 */
  const rand = (a: number, b: number) => a + Math.random() * (b - a);
  const seaY = (env: Env, v: number) => env.horizon * (1 - Math.pow(v, 1.7));
  /** 水しぶき（チャプン）と海の波紋 */
  const splashAt = (x: number, y: number, scale: number, strength: number): Happening | null => {
    world.splash(x, y, strength);
    const k = take();
    if (k < 0) return null;
    Object.assign(slots[k], { kind: KIND.splash, x, y, scale, alpha: 1, water: y });
    return {
      name: 'splash',
      t: 0,
      slots: [k],
      step(dt) {
        this.t += dt;
        slots[k].t = this.t;
        return this.t < 0.9;
      },
    };
  };
  const extra: Happening[] = [];

  /** 跳ねる生き物（魚・イルカ）。p = 0〜1 で弧を描いて海に戻る */
  const jumper = (sprite: string, env: Env, x0: number, v: number, dir: number, dist: number, height: number, dur: number, delay: number, scale: number): Happening | null => {
    const k = take();
    if (k < 0) return null;
    const y0 = seaY(env, v);
    Object.assign(slots[k], { sprite, kind: KIND.sprite, scale, water: y0, flip: dir < 0 ? 1 : -1, alpha: 0 });
    let landed = false;
    return {
      name: sprite,
      t: -delay,
      slots: [k],
      step(dt, e) {
        this.t += dt;
        const s = slots[k];
        if (this.t < 0) return true;
        const p = Math.min(1, this.t / dur);
        if (!s.alpha) world.splash(x0, y0, 0.5 * scale);
        s.alpha = 1;
        s.x = x0 + (dir * dist * scale * p) / e.w;
        s.y = y0 + (height * scale * 4 * p * (1 - p)) / e.h;
        const dy = height * 4 * (1 - 2 * p);
        s.rot = Math.atan2(dir < 0 ? -dy : dy, dist);
        s.size = ranges[sprite].step * 1.5;
        if (p >= 1 && !landed) {
          landed = true;
          const sp = splashAt(s.x, y0, scale, 1.4 * scale);
          if (sp) extra.push(sp);
        }
        return p < 1;
      },
    };
  };

  const MAKERS: Record<string, { weight: number; ok: (e: Env) => boolean; make: (e: Env) => Happening[] }> = {
    ship: {
      weight: 2,
      ok: () => !running('ship'),
      make: (e) => {
        const k = take();
        if (k < 0) return [];
        const scale = e.wide ? 1 : 0.55;
        Object.assign(slots[k], { sprite: 'ship', kind: KIND.sprite, scale, alpha: 1, x: 1.1 + (112 * scale) / e.w, size: 1.5 });
        return [
          {
            name: 'ship',
            t: 0,
            slots: [k],
            step(dt, env) {
              this.t += dt;
              const s = slots[k];
              s.x -= dt * (env.wide ? 0.024 : 0.04);
              s.y = env.horizon;
              s.water = env.horizon - 1 / env.h;
              return s.x > -0.1 - (112 * scale) / env.w;
            },
          },
        ];
      },
    },
    sailboat: {
      weight: 1.2,
      ok: () => !running('sailboat'),
      make: (e) => {
        const k = take();
        if (k < 0) return [];
        const scale = e.wide ? 0.9 : 0.6;
        const v = rand(0.04, 0.09);
        Object.assign(slots[k], { sprite: 'sailboat', kind: KIND.sprite, scale, alpha: 1, x: -0.05, size: 1.1 });
        return [
          {
            name: 'sailboat',
            t: 0,
            slots: [k],
            step(dt, env) {
              this.t += dt;
              const s = slots[k];
              s.x += dt * 0.016;
              s.y = seaY(env, v);
              s.water = s.y - 1.5 / env.h;
              s.rot = Math.sin(this.t * 1.3) * 0.05;
              return s.x < 1.08;
            },
          },
        ];
      },
    },
    fish: {
      weight: 3,
      ok: () => true,
      make: (e) => {
        const v = rand(0.35, 0.7);
        const x = e.wide ? rand(0.6, 0.94) : rand(0.15, 0.85);
        const h = jumper('fish', e, x, v, Math.random() < 0.5 ? -1 : 1, 42, 30, 0.85, 0, (0.45 + 1.2 * v) * (e.wide ? 1 : 0.8));
        return h ? [h] : [];
      },
    },
    dolphins: {
      weight: 1.5,
      ok: () => !running('dolphin'),
      make: (e) => {
        const v = rand(0.3, 0.5);
        const dir = Math.random() < 0.5 ? -1 : 1;
        const x = e.wide ? rand(0.66, 0.86) : rand(0.3, 0.7);
        const scale = (0.45 + 1.1 * v) * (e.wide ? 1 : 0.75);
        const out: Happening[] = [];
        for (let i = 0; i < 3; i++) {
          const h = jumper('dolphin', e, x + (dir * i * 34 * scale) / e.w, v + i * 0.015, dir, 80, 34, 1.25, i * 0.45, scale);
          if (h) out.push(h);
        }
        return out;
      },
    },
    whale: {
      weight: 1.2,
      ok: () => !running('whale'),
      make: (e) => {
        const v = rand(0.2, 0.35);
        const x = e.wide ? rand(0.68, 0.9) : rand(0.25, 0.75);
        const y0 = seaY(e, v);
        const scale = (0.6 + 1.2 * v) * (e.wide ? 1 : 0.75);
        const spout = take();
        const tail = take();
        if (spout < 0 || tail < 0) {
          free(spout);
          free(tail);
          return [];
        }
        Object.assign(slots[spout], { kind: KIND.spout, x, y: y0, scale, alpha: 1, water: y0 });
        Object.assign(slots[tail], { sprite: 'whale', kind: KIND.sprite, x: x + (30 * scale) / e.w, y: y0, scale, alpha: 0, water: y0, size: 1.2 });
        let splashed = false;
        return [
          {
            name: 'whale',
            t: 0,
            slots: [spout, tail],
            step(dt) {
              this.t += dt;
              slots[spout].t = this.t;
              const q = (this.t - 1.6) / 4;
              const s = slots[tail];
              if (q > 0 && q < 1) {
                s.alpha = 1;
                s.y = y0 + ((-38 + 40 * Math.sin(q * Math.PI)) * scale) / e.h;
                s.rot = Math.sin(q * Math.PI) * 0.12 - 0.06;
              } else s.alpha = 0;
              if (q > 0.85 && !splashed) {
                splashed = true;
                const sp = splashAt(s.x, y0, scale * 1.4, 2);
                if (sp) extra.push(sp);
              }
              return q < 1.1;
            },
          },
        ];
      },
    },
    lanterns: {
      weight: 1.2,
      ok: () => !running('lanterns'),
      make: (e) => {
        const k = take();
        if (k < 0) return [];
        const x = e.wide ? 0.8 : 0.5;
        Object.assign(slots[k], { kind: KIND.lanterns, x, y: seaY(e, 0.35), scale: e.wide ? 1 : 0.7, alpha: 1 });
        return [
          {
            name: 'lanterns',
            t: 0,
            slots: [k],
            step(dt) {
              this.t += dt;
              slots[k].t = this.t;
              return this.t < 23;
            },
          },
        ];
      },
    },
    gulls: {
      weight: 1.5,
      ok: (e) => e.rise > 0.4 && !running('gulls'),
      make: (e) => {
        const k = take();
        if (k < 0) return [];
        const y = e.wide ? rand(0.6, 0.8) : rand(0.86, 0.94);
        Object.assign(slots[k], { kind: KIND.gulls, x: 1.08, y, scale: e.wide ? 1 : 0.75, alpha: 1 });
        return [
          {
            name: 'gulls',
            t: 0,
            slots: [k],
            step(dt, env) {
              this.t += dt;
              const s = slots[k];
              s.x -= dt * 0.045;
              s.y = y + Math.sin(this.t * 0.9) * 0.01;
              // 横長の画面では本文の列にかかる前に遠ざかって消える
              s.alpha = env.wide ? Math.min(1, Math.max(0, (s.x - 0.5) / 0.12)) : 1;
              return env.wide ? s.x > 0.5 : s.x > -0.2;
            },
          },
        ];
      },
    },
    balloon: {
      weight: 1,
      ok: (e) => e.rise > 0.4 && !running('balloon'),
      make: (e) => {
        const k = take();
        if (k < 0) return [];
        const scale = e.wide ? 1 : 0.65;
        Object.assign(slots[k], { sprite: 'balloon', kind: KIND.sprite, scale, alpha: 0, x: e.wide ? 1.04 : 1.08, y: e.wide ? 0.68 : 0.9, size: 1.05 });
        return [
          {
            name: 'balloon',
            t: 0,
            slots: [k],
            step(dt, env) {
              this.t += dt;
              const s = slots[k];
              s.x -= dt * (env.wide ? 0.009 : 0.03);
              s.y += dt * (env.wide ? 0.004 : 0);
              s.rot = Math.sin(this.t * 0.7) * 0.05;
              s.alpha = Math.min(1, this.t / 2) * (env.wide ? Math.min(1, Math.max(0, (s.x - 0.6) / 0.06)) : 1);
              return env.wide ? s.x > 0.6 : s.x > -0.1;
            },
          },
        ];
      },
    },
    girl: {
      weight: 2.5,
      ok: (e) => e.wide && e.rise > 0.5 && e.gutter >= 128 && !running('girl'),
      make: (e) => {
        const k = take();
        if (k < 0) return [];
        const stay = rand(28, 40);
        Object.assign(slots[k], { sprite: 'girl', kind: KIND.sprite, scale: 1, alpha: 0, size: 1.25 });
        return [
          {
            name: 'girl',
            t: 0,
            slots: [k],
            step(dt, env) {
              this.t += dt;
              const s = slots[k];
              s.x = 1 - (62 + 6) / env.w;
              s.y = 0;
              // 夜明けの間だけそこにいる（ページの最後から離れたら帰る）
              const out = this.t > stay || env.rise < 0.3 || env.gutter < 128;
              if (out) s.alpha = Math.max(0, s.alpha - dt / 2);
              else s.alpha = Math.min(1, s.alpha + dt / 2);
              return !(out && s.alpha <= 0);
            },
          },
        ];
      },
    },
  };

  const active: Happening[] = [];
  const running = (name: string) => active.some((h) => h.name === name || h.name.startsWith(name));
  const params = new URLSearchParams(location.search);
  const debug = params.has('sea');
  const forced = params.get('sea') || '';
  let next = 0;
  let clock = 0;

  const spawn = (env: Env) => {
    const names = forced && MAKERS[forced] ? [forced] : Object.keys(MAKERS).filter((n) => MAKERS[n].ok(env));
    if (!names.length) return;
    const total = names.reduce((s, n) => s + MAKERS[n].weight, 0);
    let r = Math.random() * total;
    const name = names.find((n) => (r -= MAKERS[n].weight) <= 0) ?? names[0];
    const made = MAKERS[name].make(env);
    active.push(...made);
    if (debug && made.length) document.documentElement.dataset.seaEvent = name;
  };

  // 右の余白（フッターの本文の列の右端から画面の右端まで）。レイアウトはリサイズのときだけ測る
  const footer = document.querySelector<HTMLElement>('.site-footer .container');
  let gutter = 0;
  const measure = () => {
    if (!footer) return;
    const r = footer.getBoundingClientRect();
    gutter = innerWidth - (r.right - parseFloat(getComputedStyle(footer).paddingRight || '0'));
  };
  measure();
  const ro = new ResizeObserver(measure);
  if (footer) ro.observe(footer);
  const clear = () => {
    active.splice(0).forEach((h) => h.slots.forEach(free));
    extra.splice(0).forEach((h) => h.slots.forEach(free));
  };

  return {
    update(f: FrameState, cssW: number, cssH: number) {
      if (f.snap || f.horizon < 0.04) {
        if (active.length) clear();
        next = 0;
        return;
      }
      const env: Env = {
        w: cssW,
        h: cssH,
        horizon: f.horizon,
        rise: f.sunrise,
        wide: cssW / cssH > 1,
        gutter,
      };
      clock += f.dt;
      if (!next) next = clock + (debug ? 1 : 2.5);
      // 同時に起きるのは 3 つまで（長い出来事が続いていても、ほかが起きる余地を残す）
      if (clock >= next) {
        next = clock + (debug ? rand(1.5, 3) : rand(4, 10));
        if (active.length < 3 || debug) spawn(env);
      }
      for (const list of [active, extra]) {
        for (let i = list.length - 1; i >= 0; i--) {
          if (!list[i].step(f.dt, env, slots)) {
            list[i].slots.forEach(free);
            list.splice(i, 1);
          }
        }
      }
      for (let k = 0; k < SLOTS; k++) {
        if (!used[k]) continue;
        const s = slots[k];
        data.set([s.x, s.y, s.scale, s.alpha, s.rot, s.flip, s.kind, s.t, s.water, s.size, s.seed, 0, cssW, cssH, f.time, f.sunrise]);
        device.queue.writeBuffer(slotBufs[k], 0, data);
      }
    },
    draw(rp: GPURenderPassEncoder) {
      let set = false;
      for (let k = 0; k < SLOTS; k++) {
        const s = slots[k];
        if (!used[k] || s.alpha <= 0) continue;
        if (!set) {
          rp.setPipeline(pipe);
          set = true;
        }
        rp.setBindGroup(0, groups[k]);
        if (s.kind === KIND.sprite && s.sprite) {
          const r = ranges[s.sprite];
          rp.draw(4, r.count, 0, r.first);
        } else rp.draw(4, PROC_COUNT[s.kind] ?? 0);
      }
    },
    destroy() {
      ro.disconnect();
      clear();
      [ptsBuf, colsBuf, ...slotBufs].forEach((b) => b.destroy());
    },
  };
}
