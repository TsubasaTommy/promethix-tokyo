/**
 * 彫った形（石像と、灯を持つ左手）。public/depths/figures.bin を読む。
 * 作り方は scripts/generate-figures.mjs、形は design/depths/figures.mjs。
 */
export interface Figure {
  /** 位置と法線（xyz の並び）・くぼみの暗さ（0〜1）・三角形 */
  positions: Float32Array;
  normals: Float32Array;
  shade: Float32Array;
  faces: Uint16Array;
}
export type FigureId = 'mourner' | 'mourner2' | 'shino' | 'ban' | 'kuga' | 'hand' | 'sleeve'
  | 'boyBody' | 'boyCollar' | 'boyHands' | 'boyFace' | 'boyEyes' | 'boyHair' | 'boyCap' | 'boyBand';

const figures = new Map<string, Figure>();
/** 読み込めなかったときは undefined。台座だけが残り、物語は進められる */
export const figure = (id: FigureId): Figure | undefined => figures.get(id);

export async function loadFigures(): Promise<void> {
  if (figures.size) return;
  const res = await fetch('/depths/figures.bin');
  if (!res.ok) return;
  const bytes = await res.arrayBuffer();
  const v = new DataView(bytes);
  const count = v.getUint32(0, true);
  let o = 4 + count * 40;
  for (let k = 0; k < count; k++) {
    const h = 4 + k * 40;
    const name = String.fromCharCode(...new Uint8Array(bytes, h, 16)).replace(/\0+$/, '');
    const n = v.getUint32(h + 16, true);
    const f = v.getUint32(h + 20, true);
    const min = [0, 1, 2].map((i) => v.getFloat32(h + 24 + i * 4, true));
    const wide = v.getFloat32(h + 36, true) / 65535;
    const positions = new Float32Array(n * 3);
    const normals = new Float32Array(n * 3);
    const shade = new Float32Array(n);
    for (let i = 0; i < n; i++, o += 10) {
      for (let c = 0; c < 3; c++) {
        positions[i * 3 + c] = min[c] + v.getUint16(o + c * 2, true) * wide;
        normals[i * 3 + c] = v.getInt8(o + 6 + c) / 127;
      }
      shade[i] = v.getUint8(o + 9) / 255;
    }
    const faces = new Uint16Array(bytes.slice(o, o + f * 2));
    o += f * 2;
    o += o % 4;
    figures.set(name, { positions, normals, shade, faces });
  }
}
