/**
 * 群れの絵を、別スレッドで用意する。明るさ1つの絵から r 明るさ / g 縁 / b 光る所（目・松明） に分け、
 * 半分ずつ小さくした並びにして返す。1画素ずつ見るので、画面と同じスレッドで行うと、その間ゲームが止まる
 */
export async function sorted(url: string, steps: number): Promise<ImageBitmap[]> {
  const res = await fetch(url); if (!res.ok) throw new Error(`${url}: ${res.status}`);
  const img = await createImageBitmap(await res.blob()), W = img.width, H = img.height, mk = (w: number, h: number) => new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true })!, g = mk(W, H), b = mk(W, H);
  g.drawImage(img, 0, 0); b.filter = 'blur(3px)'; b.drawImage(img, 2, 3); b.filter = 'none';
  const I = g.getImageData(0, 0, W, H), d = I.data, S = b.getImageData(0, 0, W, H).data;
  for (let i = 0; i < d.length; i += 4) { const v = d[i], a = d[i + 3]; d[i] = Math.min(255, v * 1.25); d[i + 1] = a > 100 ? 255 * Math.min(1, Math.max(0, (0.7 - S[i + 3] / 255) * 2.2)) : 0; d[i + 2] = a > 100 ? Math.max(0, Math.min(255, (v - 208) * 6)) : 0; }
  const out = [await createImageBitmap(I, { premultiplyAlpha: 'none' })];
  while (out.length < steps) { const p = out.at(-1)!, x = mk(p.width >> 1, p.height >> 1); x.imageSmoothingQuality = 'high'; x.drawImage(p, 0, 0, x.canvas.width, x.canvas.height); out.push(await createImageBitmap(x.canvas)); }
  return out;
}
if (typeof document === 'undefined') addEventListener('message', async (e: MessageEvent<{ url: string; steps: number }>) => {
  try { const out = await sorted(e.data.url, e.data.steps); postMessage({ out }, { transfer: out }); } catch (x) { postMessage({ error: String(x) }); }
});
