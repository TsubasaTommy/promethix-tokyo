/**
 * 形 3「夜の地球」の点の表（public/stage/earth.bin。scripts/generate-earth.mjs が生成）を読み込む。
 *
 * 返すのは EARTH_N × 4 の Float32Array（xyz = 単位ベクトル、w = kind + bright * 0.999。
 * kind は 0 陸 / 1 街明かり / 2 東京の芯）。並びは陸 → 街明かり → 東京の芯（geo.ts の EARTH_*）。
 * 取れなかったとき・形式が違うとき・URL に ?earth=off があるとき（確認用）は null を返し、
 * 呼び出し側は数式の球のまま描き続ける。例外は投げない。
 */

import { EARTH_N } from './geo';

export async function loadEarth(): Promise<Float32Array | null> {
  try {
    if (new URLSearchParams(location.search).get('earth') === 'off') return null;
    const res = await fetch('/stage/earth.bin');
    if (!res.ok) return null;
    const buf = await res.arrayBuffer();
    if (buf.byteLength !== EARTH_N * 8) return null;
    const src = new Int16Array(buf);
    const out = new Float32Array(EARTH_N * 4);
    for (let i = 0; i < EARTH_N; i++) {
      out[i * 4] = src[i * 4] / 32767;
      out[i * 4 + 1] = src[i * 4 + 1] / 32767;
      out[i * 4 + 2] = src[i * 4 + 2] / 32767;
      const w = src[i * 4 + 3];
      const kind = Math.floor(w / 10000);
      out[i * 4 + 3] = kind + ((w - kind * 10000) / 9999) * 0.999;
    }
    return out;
  } catch {
    return null;
  }
}
