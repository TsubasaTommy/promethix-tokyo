/**
 * Canvas 2D に描いた図形を、描画側に渡せる形にする部品。
 *   - 粒に分解する（createPoints）… mascots.ts の、飛んで集まる技術のマスコット
 *   - 1枚の画像にまとめる（createAtlas）… seaside.ts の、海に浮かぶ絵
 */

import { linear, type Frame } from './frame';

export type Ctx = OffscreenCanvasRenderingContext2D;
/** 種類: 0 ふつう / 1 灯り（明るく瞬く）/ 2 風になびく / 3 回る軌道 */
export type Part = { color: string; cls?: number; draw: (c: Ctx) => void };
/** w, h は絵の大きさ（CSS px）、ox, oy は原点（Canvas の座標。y は下向き） */
export type PrintDef = { w: number; h: number; ox: number; oy: number; layers: Part[] };
/** step は粒の間隔 */
export type SpriteDef = PrintDef & { step: number };

export const poly = (c: Ctx, pts: number[], dx = 0, dy = 0) => {
  c.beginPath();
  c.moveTo(pts[0] + dx, pts[1] + dy);
  for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i] + dx, pts[i + 1] + dy);
  c.closePath();
  c.fill();
};
export const rects = (c: Ctx, list: number[][]) => list.forEach(([x, y, w, h]) => c.fillRect(x, y, w, h));
export const line = (c: Ctx, width: number, f: () => void) => {
  c.lineWidth = width;
  c.lineCap = 'round';
  c.beginPath();
  f();
  c.stroke();
};
export const ellipse = (c: Ctx, x: number, y: number, rx: number, ry: number) => {
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  c.fill();
};

/** 絵を粒にして out へ足す。1粒 = [x, y（上向き）, 種類, 0] と [r, g, b, a]（リニア） */
function rasterize(def: SpriteDef, out: number[]): void {
  const pad = 4;
  const canvas = new OffscreenCanvas(Math.ceil(def.w + pad * 2), Math.ceil(def.h + pad * 2));
  const c = canvas.getContext('2d', { willReadFrequently: true });
  if (!c) return;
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
        out.push(jx - pad - def.ox, def.oy - (jy - pad), layer.cls ?? 0, 0, r, g, b, 1);
      }
    }
  }
}

export interface Range {
  first: number;
  count: number;
  step: number;
}
export type Points = ReturnType<typeof createPoints>;
/** 絵の粒を1本の表に並べる。足すたびに send で描画側へ渡し直す */
export function createPoints(send: (data: Frame) => void) {
  const rows: number[] = [];
  const ranges = new Map<string, Range>();
  const add = (name: string, def: SpriteDef) => {
    if (ranges.has(name)) return;
    const first = rows.length / 8;
    rasterize(def, rows);
    ranges.set(name, { first, count: rows.length / 8 - first, step: def.step });
  };
  return {
    get: (name: string): Range | undefined => ranges.get(name),
    /** 手の空いたときに1つずつ足し、そろったら渡す */
    async addLater(defs: Record<string, SpriteDef>): Promise<void> {
      for (const [name, def] of Object.entries(defs)) {
        await new Promise<void>((done) => ('requestIdleCallback' in window ? requestIdleCallback(() => done(), { timeout: 1500 }) : setTimeout(done, 40)));
        add(name, def);
      }
      send(new Float32Array(rows));
    },
  };
}

/* ── 1枚の画像にまとめる ── */
/** 画像の大きさと、CSS px あたりの画素。上半分が絵、下半分に同じ並びで「灯り」か「風になびく部分」を描く */
export const ATLAS = { size: 1024, scale: 2 };
/** まわりの余白（画素）。縮小した段で隣の絵がにじまない幅 */
const MARGIN = 8;
export interface Print {
  /** 幅, 高さ, 原点 x, y（CSS px） */
  box: [number, number, number, number];
  /** 画像の中の左上 u, v と大きさ */
  rect: [number, number, number, number];
  /** 下半分の意味: 0 なし / 1 灯り / 2 風になびく */
  extra: number;
}
export function createAtlas(defs: Record<string, PrintDef>): { image: OffscreenCanvas; prints: Map<string, Print> } {
  const { size, scale } = ATLAS;
  const image = new OffscreenCanvas(size, size);
  const prints = new Map<string, Print>();
  const c = image.getContext('2d');
  // 背の高い順に、空いている所のうちいちばん上へ詰める。上半分からはみ出すと、別の絵の下半分に写り込む
  const taken: [number, number, number, number][] = [];
  const place = (w: number, h: number): [number, number] => {
    const xs = [0, ...taken.map((r) => r[0] + r[2])];
    const ys = [0, ...taken.map((r) => r[1] + r[3])].sort((a, b) => a - b);
    for (const y of ys) {
      for (const x of xs) {
        const inside = x + w <= size && y + h <= size / 2;
        if (inside && taken.every((r) => x >= r[0] + r[2] || x + w <= r[0] || y >= r[1] + r[3] || y + h <= r[1])) return [x, y];
      }
    }
    throw new Error('[stage] 海の絵が画像に収まりません（sprites.ts の ATLAS）');
  };
  for (const [name, def] of Object.entries(defs).sort(([, p], [, q]) => q.h - p.h)) {
    const w = def.w * scale + MARGIN * 2;
    const h = def.h * scale + MARGIN * 2;
    const [x, y] = place(w, h);
    taken.push([x, y, w, h]);
    prints.set(name, {
      box: [w / scale, h / scale, def.ox + MARGIN / scale, def.oy + MARGIN / scale],
      rect: [x / size, y / size, w / size, h / size],
      extra: Math.max(0, ...def.layers.map((l) => l.cls ?? 0)),
    });
    for (const layer of c ? def.layers : []) {
      c!.setTransform(scale, 0, 0, scale, x + MARGIN, y + MARGIN + (layer.cls ? size / 2 : 0));
      c!.fillStyle = c!.strokeStyle = layer.color;
      layer.draw(c!);
    }
  }
  return { image, prints };
}
