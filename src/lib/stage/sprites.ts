/**
 * Canvas 2D に描いた図形を粒に分解する部品（seaside.ts の海辺の絵と mascots.ts の技術のマスコットが共有）。
 */

import { linear } from './scene';

/** 粒の種類: 0 ふつう / 1 灯り（明るく瞬く）/ 2 風になびく */
export type Layer = { color: string; cls?: number; draw: (c: OffscreenCanvasRenderingContext2D) => void };
/** w, h は絵の大きさ（CSS px）、ox, oy は原点（Canvas の座標。y は下向き）、step は粒の間隔 */
export type SpriteDef = { w: number; h: number; ox: number; oy: number; step: number; layers: Layer[] };

export const poly = (c: OffscreenCanvasRenderingContext2D, pts: number[], dx = 0, dy = 0) => {
  c.beginPath();
  c.moveTo(pts[0] + dx, pts[1] + dy);
  for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i] + dx, pts[i + 1] + dy);
  c.closePath();
  c.fill();
};
export const rects = (c: OffscreenCanvasRenderingContext2D, list: number[][]) => list.forEach(([x, y, w, h]) => c.fillRect(x, y, w, h));
export const line = (c: OffscreenCanvasRenderingContext2D, width: number, f: () => void) => {
  c.lineWidth = width;
  c.lineCap = 'round';
  c.beginPath();
  f();
  c.stroke();
};
export const ellipse = (c: OffscreenCanvasRenderingContext2D, x: number, y: number, rx: number, ry: number) => {
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  c.fill();
};

/** 絵を粒にする。戻り値は [x, y（上向き）, 種類, 0] と [r, g, b, a]（リニア）の並び */
export function rasterize(def: SpriteDef): { pts: number[]; cols: number[] } {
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
