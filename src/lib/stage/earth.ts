/**
 * 形 3「網の地球」の表（public/stage/earth-mesh.bin。scripts/generate-earth.mjs が生成）を読み込む。
 *
 * 返すのは EARTH_N × 4 の Float32Array。並びは geo.ts の EARTH_*:
 *   網の頂点（xyz = 単位ベクトル、w = 1 陸 / 0 海 / 2 東京）→ 網の辺（x, y = 両端の頂点の番号、w = 陸の端の数 0〜2）
 *   → 陸の点（xyz = 単位ベクトル、w = 街明かりの強さ 0〜1）
 * 取れなかったとき・形式が違うとき・URL に ?earth=off があるとき（確認用）は null を返し、
 * 呼び出し側は数式の球のまま描き続ける。例外は投げない。
 */

import { EARTH_E, EARTH_N, EARTH_V } from './geo';

export async function loadEarth(): Promise<Float32Array | null> {
  try {
    if (new URLSearchParams(location.search).get('earth') === 'off') return null;
    const res = await fetch('/stage/earth-mesh.bin');
    if (!res.ok) return null;
    const buf = await res.arrayBuffer();
    if (buf.byteLength !== EARTH_N * 8) return null;
    const src = new Int16Array(buf);
    const out = new Float32Array(EARTH_N * 4);
    for (let i = 0; i < EARTH_N; i++) {
      const edge = i >= EARTH_V && i < EARTH_V + EARTH_E;
      const k = edge ? 1 : 1 / 32767;
      out[i * 4] = src[i * 4] * k;
      out[i * 4 + 1] = src[i * 4 + 1] * k;
      out[i * 4 + 2] = src[i * 4 + 2] * k;
      out[i * 4 + 3] = i < EARTH_V + EARTH_E ? src[i * 4 + 3] : src[i * 4 + 3] / 9999;
    }
    return out;
  } catch {
    return null;
  }
}
