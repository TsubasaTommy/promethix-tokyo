/** 絵の読み込みと、Canvas 2D の小さな道具。絵は public/karu/（design/yoru/art/ から作る） */
import { sorted } from './crowd-worker';
export type P = [number, number];
/** public/karu/ の絵。読めなければ1回だけ取り直す */
export async function load(name: string, premultiplyAlpha: PremultiplyAlpha = 'default'): Promise<ImageBitmap> {
  for (let i = 0; ; i++) { try { const r = await fetch(`/karu/${name}.webp`); if (!r.ok) throw new Error(`${name}: ${r.status}`); return await createImageBitmap(await r.blob(), { premultiplyAlpha }); } catch (e) { if (i) throw e; } }
}
/** 同じ番号からは、いつも同じ値（0〜1） */
export const rnd = (n: number) => { const v = Math.sin(n * 91.7 + 3.1) * 43758.5453; return v - Math.floor(v); };
/** 灰色の絵（4×4、1マス256）を1マスずつ切り出し、それぞれの色を掛ける */
export async function tinted(name: string, tints: string[], size = 128): Promise<HTMLCanvasElement[]> {
  const sheet = await load(name), cells = tints.map((tint, i) => {
    const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d')!; g.imageSmoothingQuality = 'high'; const cut = () => g.drawImage(sheet, (i % 4) * 256, Math.floor(i / 4) * 256, 256, 256, 0, 0, size, size);
    cut(); g.globalCompositeOperation = 'multiply'; g.fillStyle = tint; g.fillRect(0, 0, size, size); g.globalCompositeOperation = 'destination-in'; cut(); return c;
  });
  sheet.close(); return cells;
}
/** 群れの絵（r 明るさ / g 縁 / b 光る所）を、半分ずつ小さくした並びで。別スレッドが使えなければ、その場で作る */
export function crowd(set = 0, steps = 6): Promise<ImageBitmap[]> {
  const url = new URL(`/karu/foes${set || ''}.webp`, location.href).href;
  return new Promise<ImageBitmap[]>((done, fail) => {
    const w = new Worker(new URL('./crowd-worker.ts', import.meta.url), { type: 'module' });
    w.onmessage = (e: MessageEvent<{ out?: ImageBitmap[]; error?: string }>) => { w.terminate(); if (e.data.out) done(e.data.out); else fail(new Error(e.data.error)); };
    w.onerror = () => { w.terminate(); fail(new Error('worker')); }; w.postMessage({ url, steps });
  }).catch(() => sorted(url, steps));
}
export const limb = (g: CanvasRenderingContext2D, pts: P[], w0: number, w1: number) => {
  for (let i = 0; i + 1 < pts.length; i++) {
    const [a, b] = [pts[i], pts[i + 1]], n = pts.length - 1, r0 = w0 + (w1 - w0) * (i / n), r1 = w0 + (w1 - w0) * ((i + 1) / n), t = Math.atan2(b[1] - a[1], b[0] - a[0]);
    g.beginPath(); g.arc(a[0], a[1], r0, t + 1.571, t - 1.571); g.arc(b[0], b[1], r1, t - 1.571, t + 1.571); g.fill();
  }
};
export const poly = (g: CanvasRenderingContext2D, pts: P[]) => { g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p))); g.closePath(); g.fill(); };
