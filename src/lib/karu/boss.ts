/** 大きな相手の絵。1体1枚（public/karu/boss/）。半分を割ると、ひびから灯の色が漏れる */
import { load } from './art';
export const BOSS = 1024;
export function createBoss() {
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = BOSS; const g = canvas.getContext('2d')!, have = new Map<number, Promise<ImageBitmap | null>>();
  const get = (i: number) => { let p = have.get(i); if (!p) { p = load(`boss/${String(i).padStart(2, '0')}`).catch((e) => { console.warn('[karu]', e); have.delete(i); return null; }); have.set(i, p); for (const k of have.keys()) if (have.size > 3 && k !== i) have.delete(k); } return p; };
  return {
    canvas,
    /** 先に読み込んでおく */
    want: (i: number) => void get(i),
    /** i 番目の相手を canvas に描く。broken: 0 無傷 1 ひび割れ。hue: 光る所の色 */
    async draw(i: number, broken: number, hue: string) {
      const img = await get(i); g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, BOSS, BOSS); if (!img) return; g.drawImage(img, 0, 0, BOSS, BOSS);
      if (!broken) return; const R = (n: number) => { const x = Math.sin((i + 1) * 31.7 + n * 91.3) * 43758.5; return x - Math.floor(x); };
      g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(6,4,8,.28)'; g.fillRect(0, 0, BOSS, BOSS); g.lineJoin = 'round';
      for (const [w, c, blur] of [[9, 'rgba(0,0,0,.7)', 0], [3.4, hue, 22]] as const) { g.lineWidth = w; g.strokeStyle = c; g.shadowColor = hue; g.shadowBlur = blur; for (let k = 0; k < 9; k++) { let x = 400 + R(k) * 230, y = 200 + R(k + 20) * 460, a = R(k + 40) * 6.28; g.beginPath(); g.moveTo(x, y); for (let j = 0; j < 7; j++) { a += (R(k * 7 + j) - 0.5) * 1.5; const l = 18 + R(k * 5 + j) * 40; x += Math.cos(a) * l; y += Math.sin(a) * l; g.lineTo(x, y); } g.stroke(); } } g.shadowBlur = 0;
    },
  };
}
