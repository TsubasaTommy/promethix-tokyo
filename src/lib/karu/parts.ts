/**
 * 異形の部品。姿が進むと、人の形に翼・尾・腕が増えていく。絵は public/karu/part/、どれも「付け根が右、先が左」の向き。
 * 同じ姿の間も、転生するたび（と、器「抜け殻の体」の翼を伸ばすたび）に大きくなる。
 */
import { load, type P } from './art';
import { clamp01 } from '../env';

type Name = 'demonwing' | 'whitewing' | 'blackwing' | 'dragontail' | 'wolftail' | 'bonearm' | 'spikes' | 'starwing' | 'shadowarm' | 'bladewing' | 'kingwing';
/** 付け根の場所（絵の幅・高さに対する割合） */
const ROOT: Record<Name, [number, number]> = { demonwing: [0.94, 0.84], whitewing: [0.93, 0.86], blackwing: [0.94, 0.72], dragontail: [0.96, 0.26], wolftail: [0.95, 0.55], bonearm: [0.97, 0.12], spikes: [0.5, 0.98], starwing: [0.93, 0.86], shadowarm: [0.97, 0.12], bladewing: [0.93, 0.86], kingwing: [0.94, 0.72] };
interface Part { n: Name; hip?: boolean; /** 体の高さを1とした長さ */ size: number; rot: number; /** しなり, 速さ, ずれ */ flap: [number, number, number]; far?: boolean; dx?: number; /** 同じ姿の中で、どこまで進んだら生えるか */ from?: number }
const w = (n: Name, size: number, rot: number, far = false, from = 0, phase = 0): Part => ({ n, size, rot, flap: [0.16, 2.1, phase], far, from });
const tail = (n: Name, size: number, rot: number, from = 0, phase = 0): Part => ({ n, hip: true, size, rot, flap: [0.2, 2.6, phase], from });
const arm = (n: Name, size: number, rot: number, far: boolean, from: number, phase: number): Part => ({ n, size, rot, flap: [0.1, 1.5, phase], far, from });
/** 姿ごとの、体から生えているもの */
export const GROWN: Part[][] = [
  [], [],
  [tail('dragontail', 0.8, 0.5)],
  [{ n: 'spikes', size: 0.66, rot: -0.75, flap: [0.01, 1.2, 0] }, { n: 'spikes', size: 0.55, rot: -1.35, flap: [0.01, 1.2, 2], far: true, from: 0.45, dx: 0.06 }],
  [tail('wolftail', 0.95, 0.12), { n: 'spikes', size: 0.4, rot: -0.9, flap: [0.02, 2, 0], from: 0.5 }],
  [arm('bonearm', 0.85, 0.75, true, 0, 0), arm('bonearm', 0.95, 0.3, false, 0.25, 2), arm('bonearm', 0.8, -0.25, true, 0.6, 4)],
  [w('demonwing', 1.15, 0.05), tail('dragontail', 0.75, 0.5, 0.3), w('demonwing', 0.7, 0.45, true, 0.7, 1)],
  [w('demonwing', 1.25, 0.32, true, 0, 0.7), w('bladewing', 0.95, -0.35, true, 0.4, 1.4), w('demonwing', 1.3, 0.02), tail('dragontail', 0.9, 0.5, 0.2)],
  [w('blackwing', 1.25, 0.42, true, 0, 0.6), w('blackwing', 0.95, -0.4, true, 0.5, 1.2), w('whitewing', 1.22, 0.02), w('whitewing', 0.9, -0.55, false, 0.35, 1.7)],
  [w('starwing', 1.12, 0.5, true, 0, 0.6), w('starwing', 1.22, 0.02), arm('shadowarm', 1.1, -0.35, true, 0.3, 1), w('starwing', 1, -0.6, false, 0.5, 1.6), tail('dragontail', 0.95, 0.5, 0.15)],
  [w('kingwing', 1.4, 0.45, true, 0, 0.7), w('kingwing', 1.05, -0.45, true, 0.3, 1.4), w('kingwing', 1.42, 0.04)], // 話の結びの絵と同じ、黒と赤の翼
];

export function createParts(K: number) {
  const art = new Map<Name, { near: ImageBitmap; far: HTMLCanvasElement }>(), asked = new Set<Name>();
  const want = (form: number) => { for (const { n } of GROWN[form] ?? []) if (!asked.has(n)) { asked.add(n); void load(`part/${n}`).then((near) => { const far = document.createElement('canvas'); far.width = near.width; far.height = near.height; const g = far.getContext('2d')!; g.drawImage(near, 0, 0); g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(5,7,14,.5)'; g.fillRect(0, 0, far.width, far.height); art.set(n, { near, far }); }).catch((e) => { asked.delete(n); console.warn('[karu]', e); }); } };
  return {
    want,
    /** far: 体の向こう側にあるものだけを描く。ripe はこの姿の進み（0〜1）、big は大きさ、spread は開き具合（0 で畳む、1 で広げる。羽ばたきでは 1 を超える） */
    draw(g: CanvasRenderingContext2D, form: number, far: boolean, back: P, hip: P, up: number, face: number, thin: number, time: number, ripe: number, big: number, spread: number) {
      want(form);
      for (const p of GROWN[form] ?? []) {
        const a = art.get(p.n), age = p.from ? clamp01((ripe - p.from) / 0.12) : 1; if (!a || !!p.far !== far || age <= 0) continue;
        const img = far ? a.far : a.near, [rx, ry] = [ROOT[p.n][0] * img.width, ROOT[p.n][1] * img.height], s = ((Math.min(1.5, p.size * big) * K) / img.width) * age /* 1.5 を超えると、絵の枠からはみ出す */ * (p.hip ? 1 : 0.35 + 0.65 * Math.min(1.12, spread)), [amp, sp, ph] = p.flap, at = p.hip ? hip : back;
        g.save(); g.translate(at[0] + (p.dx ?? 0) * K * face, at[1]); g.scale(face * s * thin, s); g.rotate((face > 0 ? up + 1.5708 : -(up + 1.5708)) * 0.6 + p.rot + (p.hip ? 0 : (1 - Math.min(1, spread)) * -0.9) + Math.sin(time * sp + ph) * amp * 0.45 * (p.hip ? 1 : 0.6 + spread * 0.6));
        // 縦に細く切り、先ほど大きく、遅れてしならせる
        const st = 8; for (let x = 0; x < img.width; x += st) { const d = Math.max(0, (rx - x) / rx), y = Math.sin(time * sp + ph - d * 1.9) * amp * d * d * img.width * 0.55; g.drawImage(img, x, 0, Math.min(st + 1, img.width - x), img.height, x - rx, y - ry, st + 1, img.height); }
        g.restore();
      }
    },
  };
}
