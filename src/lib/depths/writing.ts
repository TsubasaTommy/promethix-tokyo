/** 壁の字・紙の字・薔薇窓を、1枚の画像にまとめる。どこに貼るかも、ここで決める */
import { floorAt, placeOf, type Level, type Thing } from './levels';
import { seeded, type V3 } from './mesh';
import { KANA, WRITING } from './story';

const ATLAS = 2048;
/** decal の種類（shaders.ts の DECAL_FS の vK） */
const KIND = { carved: 0, glow: 1, ink: 2, rose: 3, dial: 4 } as const;

interface Region { x: number; y: number; w: number; h: number }
export interface Writings {
  image: HTMLCanvasElement;
  /** 位置 3・uv 2・種類 1 の頂点（三角形2つずつ） */
  data: Float32Array;
  /** 名前の輪の字。いまの番号から頂点を作り直す */
  dial(index: number[]): Float32Array;
}

/** 長い字は、空きのところで2〜3行に分ける */
const lines = (text: string): string[] => {
  if (text.length <= 11) return [text];
  const out: string[] = [''];
  for (const w of text.split(' ')) {
    if (out[out.length - 1].length + w.length > 11 && out[out.length - 1]) out.push('');
    out[out.length - 1] += (out[out.length - 1] ? ' ' : '') + w;
  }
  return out;
};

export function drawWritings(level: Level, hidden: (t: Thing) => boolean): Writings {
  const image = Object.assign(document.createElement('canvas'), { width: ATLAS, height: ATLAS });
  const c = image.getContext('2d')!;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.lineCap = 'round';
  let x = 4;
  let y = 4;
  let row = 0;
  const reserve = (w: number, h: number): Region => {
    if (x + w + 4 > ATLAS) {
      x = 4;
      y += row + 6;
      row = 0;
    }
    const r = { x, y, w, h };
    x += w + 6;
    row = Math.max(row, h);
    return r;
  };
  const data: number[] = [];
  const quad = (r: Region, center: V3, right: V3, up: V3, w: number, h: number, kind: number, out: number[] = data) => {
    const at = (a: number, b: number): number[] => [
      ...[0, 1, 2].map((i) => center[i] + right[i] * a * w * 0.5 + up[i] * b * h * 0.5),
      (r.x + r.w * (a * 0.5 + 0.5)) / ATLAS, (r.y + r.h * (0.5 - b * 0.5)) / ATLAS, kind,
    ];
    const [p, q, s, t] = [at(-1, -1), at(1, -1), at(1, 1), at(-1, 1)];
    out.push(...p, ...q, ...s, ...p, ...s, ...t);
  };

  // 紙の上の字（遠目に、書いてあると分かるだけの線）
  const scribble = reserve(128, 176);
  const rand = seeded(9);
  c.strokeStyle = '#000';
  for (let i = 0; i < 8; i++) {
    const cx = scribble.x + 118 - i * 14;
    const end = 150 - (i === 7 ? 80 : rand() * 30);
    for (let yy = 14; yy < end; yy += 9) {
      c.lineWidth = 1.3 + rand();
      c.beginPath();
      c.moveTo(cx - 3 + rand() * 2, scribble.y + yy + rand() * 3);
      c.lineTo(cx + 3, scribble.y + yy + 2 + rand() * 4);
      c.moveTo(cx + rand() * 2, scribble.y + yy);
      c.lineTo(cx - rand() * 2, scribble.y + yy + 7);
      c.stroke();
    }
  }

  for (const t of level.things) {
    if (hidden(t)) continue;
    const p = placeOf(t);
    const floor = floorAt(level, p.x + p.nx * 0.5, p.z + p.nz * 0.5);
    if (t.kind === 'note') {
      if (t.side) quad(scribble, [p.x + p.nx * 0.05, t.y!, p.z + p.nz * 0.05], [p.nz, 0, -p.nx], [0, 1, 0], 0.22, 0.32, KIND.ink);
      continue;
    }
    if (t.kind !== 'carved' && t.kind !== 'glow' && t.kind !== 'letter') continue;
    const text = (WRITING as Record<string, string>)[t.text!] ?? t.text!;
    const child = t.kind !== 'carved';
    const px = text.length === 1 ? 300 : child ? 92 : 112;
    const ls = lines(text);
    const w = Math.max(...ls.map((l) => l.length)) * px * 1.02 + px * 0.6;
    const h = ls.length * px * 1.34 + px * 0.3;
    const r = reserve(Math.min(ATLAS - 8, w), h);
    const squeeze = r.w / w;
    const rnd = seeded(text.length * 77 + t.at[0] * 13 + t.at[1]);
    ls.forEach((l, i) => [...l].forEach((ch, j) => {
      const cx = r.x + squeeze * (w / 2 + (j - (l.length - 1) / 2) * px * 1.02);
      const cy = r.y + px * 0.82 + i * px * 1.34;
      c.save();
      if (child) {
        // 子どもの字。1文字ずつ、傾きと大きさがそろわない
        const k = 0.86 + rnd() * 0.3;
        c.translate(cx + (rnd() - 0.5) * px * 0.12, cy + (rnd() - 0.5) * px * 0.2);
        c.transform(k * squeeze, (rnd() - 0.5) * 0.24, (rnd() - 0.5) * 0.28, k * (0.92 + rnd() * 0.2), 0, 0);
        c.font = `400 ${px}px "Zen Kaku Gothic New", sans-serif`;
        c.fillStyle = '#fff';
        c.strokeStyle = '#fff';
        c.shadowColor = 'rgba(255,255,255,0.55)';
        c.shadowBlur = px * 0.14;
        c.lineWidth = px * 0.035;
        c.lineJoin = 'round';
        c.strokeText(ch, 0, 0);
        c.fillText(ch, 0, 0);
      } else {
        c.translate(cx, cy);
        c.scale(squeeze, 1);
        c.font = `700 ${px}px "Zen Old Mincho", serif`;
        c.fillStyle = '#fff';
        c.fillText(ch, 0, 0);
      }
      c.restore();
    }));
    const size = t.size! / px;
    quad(r, [p.x + p.nx * 0.03, floor + t.y!, p.z + p.nz * 0.03], [p.nz, 0, -p.nx], [0, 1, 0], r.w * size, r.h * size, child ? KIND.glow : KIND.carved);
  }

  // 聖堂の奥の薔薇窓
  if (level.id === 'church') {
    const r = reserve(560, 560);
    const [cx, cy] = [r.x + 280, r.y + 280];
    const blue = ['#1f4f8a', '#163a70', '#2c6f96', '#1a5a7a'];
    const warm = ['#a8281f', '#7d1a1c', '#c9772a', '#b8862f'];
    c.fillStyle = '#000';
    c.beginPath();
    c.arc(cx, cy, 276, 0, 7);
    c.fill();
    /** ガラス1枚。中心から外へ、少しずつ暗くする。ところどころ、割れて抜けている */
    const glass = (a: number, d: number, w: number, h: number, colors: string[]) => {
      c.save();
      c.translate(cx + Math.sin(a) * d, cy - Math.cos(a) * d);
      c.rotate(a);
      if (rand() < 0.14) c.globalAlpha = 0.05;
      const g = c.createRadialGradient(0, h * 0.2, 2, 0, 0, h);
      const color = colors[Math.floor(rand() * colors.length)];
      g.addColorStop(0, '#fff2d0');
      g.addColorStop(0.22 + rand() * 0.2, color);
      g.addColorStop(1, '#05070c');
      c.fillStyle = g;
      // 上がとがった、細長い窓の形
      c.beginPath();
      c.moveTo(0, -h);
      c.quadraticCurveTo(w, -h * 0.5, w, h * 0.1);
      c.quadraticCurveTo(w * 0.8, h * 0.8, 0, h);
      c.quadraticCurveTo(-w * 0.8, h * 0.8, -w, h * 0.1);
      c.quadraticCurveTo(-w, -h * 0.5, 0, -h);
      c.fill();
      // 鉛の線
      c.globalAlpha = 1;
      c.strokeStyle = '#000';
      c.lineWidth = 3;
      for (const y of [-0.45, 0, 0.42]) {
        c.beginPath();
        c.moveTo(-w, h * (y + (rand() - 0.5) * 0.2));
        c.lineTo(w, h * (y + (rand() - 0.5) * 0.2));
        c.stroke();
      }
      c.beginPath();
      c.moveTo(0, -h);
      c.lineTo(0, h);
      c.stroke();
      c.restore();
    };
    for (let i = 0; i < 24; i++) glass(((i + 0.5) / 24) * Math.PI * 2, 242, 24, 25, blue);
    for (let i = 0; i < 12; i++) glass((i / 12) * Math.PI * 2, 156, 33, 54, i % 2 ? blue : warm);
    for (let i = 0; i < 12; i++) glass(((i + 0.5) / 12) * Math.PI * 2, 190, 11, 22, warm);
    for (let i = 0; i < 6; i++) glass(((i + 0.5) / 6) * Math.PI * 2, 66, 24, 30, warm);
    glass(0, 0, 24, 24, ['#d8a444']);
    quad(r, [19, 6.05, 10.3], [1, 0, 0], [0, 1, 0], 3.3, 3.3, KIND.rose);
  }

  // 名前の輪の字
  const kana = level.id === 'church' ? KANA.map((k) => {
    const r = reserve(150, 150);
    c.font = '700 130px "Zen Old Mincho", serif';
    c.fillStyle = '#fff';
    c.fillText(k, r.x + 75, r.y + 78);
    return r;
  }) : [];
  const wheels = level.things.filter((t) => t.kind === 'wheel').map(placeOf);
  return {
    image,
    data: new Float32Array(data),
    dial(index) {
      const out: number[] = [];
      // 輪は手前へ傾いている（props.ts の altar と同じ傾き）
      wheels.forEach((p, i) => kana[index[i]] && quad(kana[index[i]], [p.x, 1.255, p.z + 0.13], [1, 0, 0], [0, 0.865, -0.5], 0.36, 0.36, KIND.dial, out));
      return new Float32Array(out);
    },
  };
}
